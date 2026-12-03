import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  getVerifiedUserWithRole,
  serializeTimestamp,
  writeServerModerationLog,
} from "@/lib/firebase/admin";
import {
  addCacheEpochBumpToBatch,
  clearLocalPublicContentCache,
  getEpochValidatedPublicCache,
  setEpochValidatedPublicCache,
} from "@/lib/public-content-cache";
import {
  classifyKirtanTrack,
  type BaniDbShabadCandidate,
  type KirtanMatchConfidence,
} from "@/lib/kirtan-classifier";
import { sanitizeSafeExternalUrl } from "@/lib/citations";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface KirtanCatalogTrackRecord {
  id: string;
  title: string;
  gurmukhi_title?: string | null;
  artist: string;
  source_kind: "firebase_storage" | "google_drive" | "external_approved";
  audio_url: string;
  storage_path?: string | null;
  file_name?: string | null;
  mime_type?: string | null;
  file_size_bytes?: number | null;
  duration_seconds?: number | null;
  playlist?: string | null;
  status: "published" | "hidden";
  // BaniDB & Raag metadata (clearly distinguishing prescribed vs performed Raag)
  shabad_id?: number | null;
  shabad_title?: string | null;
  gurmukhi_text?: string | null;
  ang?: number | null;
  prescribed_raag?: string | null;
  performed_raag?: string | null;
  writer?: string | null;
  scripture_source?: string | null;
  is_multi_shabad?: boolean;
  match_confidence: KirtanMatchConfidence;
  match_evidence?: string | null;
  match_candidates?: BaniDbShabadCandidate[];
  manually_confirmed?: boolean;
  rights_confirmed?: boolean;
  fingerprint?: string;
  uploaded_by_uid?: string | null;
  uploaded_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

const APPROVED_AUDIO_HOST_RE =
  /(^|\.)(firebasestorage\.googleapis\.com|storage\.googleapis\.com|drive\.google\.com|archive\.org|gurmatveechar\.com|sikhnet\.com|upload\.wikimedia\.org)$/i;

function isAllowedAudioUrl(url: string): boolean {
  if (url.startsWith("/api/kirtan-stream/") || url.startsWith("/audio/")) {
    return true;
  }
  const emuHost = (process.env.FIREBASE_STORAGE_EMULATOR_HOST || "").trim();
  if (emuHost) {
    try {
      const parsedEmu = new URL(url);
      if (
        (parsedEmu.hostname === "127.0.0.1" || parsedEmu.hostname === "localhost") &&
        `${parsedEmu.hostname}:${parsedEmu.port}` === emuHost
      ) {
        return true;
      }
    } catch {
      // fall through
    }
  }
  const safe = sanitizeSafeExternalUrl(url);
  if (!safe) return false;
  try {
    const parsed = new URL(safe);
    return parsed.protocol === "https:" && APPROVED_AUDIO_HOST_RE.test(parsed.hostname);
  } catch {
    return false;
  }
}

function computeTrackFingerprint(
  title: string,
  artist: string,
  audioUrl: string,
  storagePath?: string | null
): string {
  const raw = `${title.trim().toLowerCase()}|${artist.trim().toLowerCase()}|${(storagePath || audioUrl).trim().toLowerCase()}`;
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 24);
}

function docToTrack(
  id: string,
  data: Record<string, unknown>
): KirtanCatalogTrackRecord {
  const status = data.status === "hidden" ? "hidden" : "published";
  const sk = String(data.source_kind || "firebase_storage");
  const source_kind: KirtanCatalogTrackRecord["source_kind"] =
    sk === "google_drive" || sk === "external_approved"
      ? sk
      : "firebase_storage";

  return {
    id,
    title: String(data.title || "Untitled Kirtan"),
    gurmukhi_title:
      typeof data.gurmukhi_title === "string" ? data.gurmukhi_title : null,
    artist: String(data.artist || "Sangat Raagi"),
    source_kind,
    audio_url: String(data.audio_url || ""),
    storage_path:
      typeof data.storage_path === "string" ? data.storage_path : null,
    file_name: typeof data.file_name === "string" ? data.file_name : null,
    mime_type: typeof data.mime_type === "string" ? data.mime_type : null,
    file_size_bytes:
      typeof data.file_size_bytes === "number" ? data.file_size_bytes : null,
    duration_seconds:
      typeof data.duration_seconds === "number" ? data.duration_seconds : null,
    playlist: typeof data.playlist === "string" ? data.playlist : null,
    status,
    shabad_id: typeof data.shabad_id === "number" ? data.shabad_id : null,
    shabad_title:
      typeof data.shabad_title === "string" ? data.shabad_title : null,
    gurmukhi_text:
      typeof data.gurmukhi_text === "string" ? data.gurmukhi_text : null,
    ang: typeof data.ang === "number" ? data.ang : null,
    prescribed_raag:
      typeof data.prescribed_raag === "string" ? data.prescribed_raag : null,
    performed_raag:
      typeof data.performed_raag === "string" ? data.performed_raag : null,
    writer: typeof data.writer === "string" ? data.writer : null,
    scripture_source:
      typeof data.scripture_source === "string" ? data.scripture_source : null,
    is_multi_shabad: Boolean(data.is_multi_shabad),
    match_confidence: (data.match_confidence as KirtanMatchConfidence) || "unmatched",
    match_evidence:
      typeof data.match_evidence === "string" ? data.match_evidence : null,
    match_candidates: Array.isArray(data.match_candidates)
      ? (data.match_candidates as BaniDbShabadCandidate[])
      : [],
    manually_confirmed: Boolean(data.manually_confirmed),
    rights_confirmed: Boolean(data.rights_confirmed),
    fingerprint: typeof data.fingerprint === "string" ? data.fingerprint : undefined,
    uploaded_by_uid:
      typeof data.uploaded_by_uid === "string" ? data.uploaded_by_uid : null,
    uploaded_by_name:
      typeof data.uploaded_by_name === "string" ? data.uploaded_by_name : null,
    created_at: serializeTimestamp(data.created_at),
    updated_at: serializeTimestamp(data.updated_at || data.created_at),
  };
}

/**
 * GET /api/kirtan-tracks
 * Returns Firestore-backed Kirtan catalogue tracks (epoch-validated public cache
 * for published tracks; staff can query `?scope=all|hidden|unmatched`).
 */
export async function GET(req: NextRequest) {
  const scope = (req.nextUrl.searchParams.get("scope") || "published").trim();
  const wantsStaff = scope === "all" || scope === "hidden" || scope === "unmatched";

  let isStaff = false;
  if (wantsStaff) {
    const auth = await getVerifiedUserWithRole(req);
    isStaff = auth.isAdmin || auth.isModerator;
  }

  if (!wantsStaff || !isStaff) {
    const { hit, epoch } = await getEpochValidatedPublicCache<
      KirtanCatalogTrackRecord[]
    >("kirtan", "published_tracks");
    if (hit) {
      return NextResponse.json(
        { ok: true, tracks: hit },
        { headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }

    const { db } = getSafeAdminDb();
    if (!db) {
      return NextResponse.json({ ok: true, tracks: [] });
    }
    try {
      const snap = await db
        .collection("kirtan_tracks")
        .where("status", "==", "published")
        .limit(200)
        .get();
      const tracks = snap.docs
        .map((d) => docToTrack(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
      setEpochValidatedPublicCache(
        "kirtan",
        "published_tracks",
        tracks,
        epoch,
        180_000
      );
      return NextResponse.json(
        { ok: true, tracks },
        { headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    } catch {
      return NextResponse.json({ ok: true, tracks: [] });
    }
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error }, { status: 503 });
  }
  const snap = await db
    .collection("kirtan_tracks")
    .orderBy("created_at", "desc")
    .limit(250)
    .get();
  let tracks = snap.docs.map((d) =>
    docToTrack(d.id, d.data() as Record<string, unknown>)
  );
  if (scope === "hidden") {
    tracks = tracks.filter((t) => t.status === "hidden");
  } else if (scope === "unmatched") {
    tracks = tracks.filter(
      (t) =>
        !t.manually_confirmed &&
        (t.match_confidence === "unmatched" ||
          t.match_confidence === "low" ||
          t.match_confidence === "medium")
    );
  }
  return NextResponse.json(
    { ok: true, tracks },
    { headers: { "Cache-Control": "private, no-store, max-age=0" } }
  );
}

/**
 * POST /api/kirtan-tracks
 * Creates a Kirtan track record after direct resumable Firebase Storage upload
 * OR approved Google Drive / external audio URL registration.
 * Runs Stage A/B BaniDB auto-matching, enforces duplicate protection, verifies
 * Firestore read-back, bumps cache epoch, and records an audit trail.
 */
export async function POST(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }
  if (!auth.isAdmin && !auth.isModerator) {
    return NextResponse.json(
      {
        ok: false,
        error: "Forbidden: Only verified Founders or Sevadars can manage Kirtan recordings.",
      },
      { status: 403 }
    );
  }

  const rl = rateLimit(`kirtan_create:${auth.user.id}`, 30, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many Kirtan uploads. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error }, { status: 503 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const audioUrl = String(body.audio_url || "").trim().slice(0, 1000);
  if (!audioUrl || !isAllowedAudioUrl(audioUrl)) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Audio URL must point to Firebase Storage, Google Drive, or an approved audio archive (HTTPS).",
      },
      { status: 400 }
    );
  }

  if (body.rights_confirmed !== true) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Please confirm that Learn Sikhi has permission to distribute this recording.",
      },
      { status: 400 }
    );
  }

  const rawFileName = String(body.file_name || body.title || "kirtan.mp3").trim();
  const explicitTitle =
    typeof body.title === "string" && body.title.trim()
      ? body.title.trim().slice(0, 200)
      : undefined;
  const explicitArtist =
    typeof body.artist === "string" && body.artist.trim()
      ? body.artist.trim().slice(0, 140)
      : undefined;

  const storagePath =
    typeof body.storage_path === "string" && body.storage_path.trim()
      ? body.storage_path.trim().slice(0, 400)
      : null;

  // Stage A + B automatic BaniDB Shabad & Raag identification
  const classification = await classifyKirtanTrack({
    fileName: rawFileName,
    title: explicitTitle,
    artist: explicitArtist,
  });

  const finalTitle = explicitTitle || classification.normalizedTitle;
  const finalArtist =
    explicitArtist || classification.detectedArtist || "Sangat Raagi";
  const fingerprint = computeTrackFingerprint(
    finalTitle,
    finalArtist,
    audioUrl,
    storagePath
  );

  // Duplicate prevention
  const dupSnap = await db
    .collection("kirtan_tracks")
    .where("fingerprint", "==", fingerprint)
    .limit(1)
    .get();
  if (!dupSnap.empty) {
    return NextResponse.json(
      {
        ok: false,
        duplicate: true,
        existingId: dupSnap.docs[0].id,
        error: `A recording matching "${finalTitle}" by ${finalArtist} already exists in the Kirtan library.`,
      },
      { status: 409 }
    );
  }

  const id = `kirtan_${crypto.randomUUID().slice(0, 12)}`;
  const nowTs = Timestamp.now();
  const actorName = auth.user.email || auth.user.id;
  const sourceKindRaw = String(body.source_kind || "firebase_storage");
  const sourceKind: KirtanCatalogTrackRecord["source_kind"] =
    sourceKindRaw === "google_drive" || sourceKindRaw === "external_approved"
      ? sourceKindRaw
      : "firebase_storage";

  const recordData = {
    id,
    title: finalTitle,
    gurmukhi_title:
      typeof body.gurmukhi_title === "string" && body.gurmukhi_title.trim()
        ? body.gurmukhi_title.trim().slice(0, 220)
        : classification.gurmukhiText,
    artist: finalArtist,
    source_kind: sourceKind,
    audio_url: audioUrl,
    storage_path: storagePath,
    file_name: rawFileName.slice(0, 240),
    mime_type:
      typeof body.mime_type === "string" ? body.mime_type.slice(0, 80) : null,
    file_size_bytes:
      typeof body.file_size_bytes === "number" ? body.file_size_bytes : null,
    playlist:
      typeof body.playlist === "string" && body.playlist.trim()
        ? body.playlist.trim().slice(0, 100)
        : "Sanctuary Kirtan",
    status: "published" as const,
    shabad_id: classification.shabadId,
    shabad_title: classification.shabadTitle,
    gurmukhi_text: classification.gurmukhiText,
    ang: classification.ang,
    prescribed_raag: classification.prescribedRaag,
    performed_raag:
      typeof body.performed_raag === "string" && body.performed_raag.trim()
        ? body.performed_raag.trim().slice(0, 100)
        : classification.performedRaagHint,
    writer: classification.writer,
    scripture_source: classification.scriptureSource,
    is_multi_shabad: classification.isMultiShabad,
    match_confidence: classification.confidence,
    match_evidence: classification.evidence,
    match_candidates: classification.candidates,
    manually_confirmed: false,
    rights_confirmed: true,
    fingerprint,
    uploaded_by_uid: auth.user.id,
    uploaded_by_name: actorName,
    created_at: nowTs,
    updated_at: nowTs,
  };

  try {
    const docRef = db.collection("kirtan_tracks").doc(id);
    const batch = db.batch();
    batch.create(docRef, recordData);
    addCacheEpochBumpToBatch(db, batch, "kirtan");
    await batch.commit();
    clearLocalPublicContentCache("kirtan");

    // Read-back verification
    const verifySnap = await docRef.get();
    if (!verifySnap.exists) {
      return NextResponse.json(
        {
          ok: false,
          error: "Could not verify saved Kirtan track metadata in Firestore.",
        },
        { status: 503 }
      );
    }

    await writeServerModerationLog({
      action: "kirtan_track_create",
      targetType: "kirtan_tracks",
      targetId: id,
      reason: `Published Kirtan track "${finalTitle}" (match=${classification.confidence})`,
      moderatorUid: auth.user.id,
      moderatorName: actorName,
      moderatorRole: auth.role,
      reversible: true,
    });

    return NextResponse.json(
      {
        ok: true,
        verified: true,
        track: docToTrack(id, verifySnap.data() as Record<string, unknown>),
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? `Failed to save Kirtan track: ${err.message}`
            : "Failed to persist Kirtan track.",
      },
      { status: 503 }
    );
  }
}

/**
 * PATCH /api/kirtan-tracks
 * Supports editing title/artist/performed_raag/playlist, 1-click confirming a BaniDB
 * candidate match, or reversibly hiding/restoring tracks.
 */
export async function PATCH(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }
  if (!auth.isAdmin && !auth.isModerator) {
    return NextResponse.json(
      {
        ok: false,
        error: "Forbidden: Only verified Founders or Sevadars can edit Kirtan recordings.",
      },
      { status: 403 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error }, { status: 503 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const id = String(body.id || "").trim();
  if (!id) {
    return NextResponse.json(
      { ok: false, error: "Track id is required." },
      { status: 400 }
    );
  }

  const docRef = db.collection("kirtan_tracks").doc(id);
  const existingSnap = await docRef.get();
  if (!existingSnap.exists) {
    return NextResponse.json(
      { ok: false, error: "Kirtan track not found." },
      { status: 404 }
    );
  }

  const action = String(body.action || "update").trim();
  const nowTs = Timestamp.now();
  const actorName = auth.user.email || auth.user.id;
  const patch: Record<string, unknown> = { updated_at: nowTs };

  if (action === "hide") {
    patch.status = "hidden";
  } else if (action === "restore") {
    patch.status = "published";
  } else if (action === "confirm_candidate" && body.candidate && typeof body.candidate === "object") {
    const c = body.candidate as Partial<BaniDbShabadCandidate>;
    patch.shabad_id = typeof c.shabadId === "number" ? c.shabadId : null;
    patch.shabad_title = typeof c.title === "string" ? c.title.slice(0, 220) : null;
    patch.gurmukhi_text = typeof c.gurmukhi === "string" ? c.gurmukhi.slice(0, 300) : null;
    patch.gurmukhi_title = typeof c.gurmukhi === "string" ? c.gurmukhi.slice(0, 220) : null;
    patch.ang = typeof c.ang === "number" ? c.ang : null;
    patch.prescribed_raag =
      typeof c.prescribedRaag === "string" ? c.prescribedRaag.slice(0, 100) : null;
    patch.writer = typeof c.writer === "string" ? c.writer.slice(0, 120) : null;
    patch.scripture_source =
      typeof c.scriptureSource === "string" ? c.scriptureSource.slice(0, 120) : null;
    patch.match_confidence = "confirmed";
    patch.match_evidence = `Confirmed by ${actorName} from BaniDB candidate`;
    patch.manually_confirmed = true;
  } else {
    if (typeof body.title === "string" && body.title.trim()) {
      patch.title = body.title.trim().slice(0, 200);
    }
    if (typeof body.artist === "string" && body.artist.trim()) {
      patch.artist = body.artist.trim().slice(0, 140);
    }
    if (typeof body.performed_raag === "string") {
      patch.performed_raag = body.performed_raag.trim().slice(0, 100) || null;
    }
    if (typeof body.playlist === "string") {
      patch.playlist = body.playlist.trim().slice(0, 100) || "Sanctuary Kirtan";
    }
    if (typeof body.is_multi_shabad === "boolean") {
      patch.is_multi_shabad = body.is_multi_shabad;
      if (body.is_multi_shabad) {
        patch.match_confidence = "multi_shabad";
        patch.manually_confirmed = true;
      }
    }
  }

  const batch = db.batch();
  batch.set(docRef, patch, { merge: true });
  addCacheEpochBumpToBatch(db, batch, "kirtan");
  await batch.commit();
  clearLocalPublicContentCache("kirtan");

  const updatedSnap = await docRef.get();
  await writeServerModerationLog({
    action: `kirtan_track_${action}`,
    targetType: "kirtan_tracks",
    targetId: id,
    reason: `Updated Kirtan track (${action})`,
    moderatorUid: auth.user.id,
    moderatorName: actorName,
    moderatorRole: auth.role,
    reversible: true,
  });

  return NextResponse.json({
    ok: true,
    verified: true,
    track: docToTrack(id, updatedSnap.data() as Record<string, unknown>),
  });
}
