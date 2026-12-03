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
import {
  cleanupOrphanedKirtanStaging,
  deleteStorageObjectQuietly,
  hideManagedKirtanObject,
  KIRTAN_MAX_BATCH_BYTES,
  KIRTAN_MAX_FILE_BYTES,
  promoteStagedKirtanObject,
  restoreManagedKirtanObject,
  sanitizeAudioSlug,
  verifyStagedKirtanObject,
} from "@/lib/kirtan-storage";
import { sanitizeSafeExternalUrl } from "@/lib/citations";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type KirtanTrackLifecycleStatus =
  | "pending_publication"
  | "published"
  | "hidden"
  | "failed";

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
  status: KirtanTrackLifecycleStatus;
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
  content_sha256?: string | null;
  idempotency_key?: string | null;
  token_revoked_at?: string | null;
  uploaded_by_uid?: string | null;
  uploaded_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface KirtanStorageSummary {
  managedTrackCount: number;
  totalManagedBytes: number;
  publishedCount: number;
  hiddenCount: number;
  pendingOrFailedCount: number;
  externalCount: number;
  maxFileBytes: number;
  maxBatchBytes: number;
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
  const rawStatus = String(data.status || "published");
  const status: KirtanTrackLifecycleStatus =
    rawStatus === "hidden" ||
    rawStatus === "pending_publication" ||
    rawStatus === "failed"
      ? rawStatus
      : "published";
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
    audio_url: status === "published" ? String(data.audio_url || "") : "",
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
    match_confidence:
      (data.match_confidence as KirtanMatchConfidence) || "unmatched",
    match_evidence:
      typeof data.match_evidence === "string" ? data.match_evidence : null,
    match_candidates: Array.isArray(data.match_candidates)
      ? (data.match_candidates as BaniDbShabadCandidate[])
      : [],
    manually_confirmed: Boolean(data.manually_confirmed),
    rights_confirmed: Boolean(data.rights_confirmed),
    fingerprint:
      typeof data.fingerprint === "string" ? data.fingerprint : undefined,
    content_sha256:
      typeof data.content_sha256 === "string" ? data.content_sha256 : null,
    idempotency_key:
      typeof data.idempotency_key === "string" ? data.idempotency_key : null,
    token_revoked_at: data.token_revoked_at
      ? serializeTimestamp(data.token_revoked_at)
      : null,
    uploaded_by_uid:
      typeof data.uploaded_by_uid === "string" ? data.uploaded_by_uid : null,
    uploaded_by_name:
      typeof data.uploaded_by_name === "string" ? data.uploaded_by_name : null,
    created_at: serializeTimestamp(data.created_at),
    updated_at: serializeTimestamp(data.updated_at || data.created_at),
  };
}

function summarizeStorage(tracks: KirtanCatalogTrackRecord[]): KirtanStorageSummary {
  let managedTrackCount = 0;
  let totalManagedBytes = 0;
  let publishedCount = 0;
  let hiddenCount = 0;
  let pendingOrFailedCount = 0;
  let externalCount = 0;

  for (const t of tracks) {
    if (t.status === "published") publishedCount += 1;
    else if (t.status === "hidden") hiddenCount += 1;
    else pendingOrFailedCount += 1;

    if (t.source_kind === "firebase_storage") {
      managedTrackCount += 1;
      if (typeof t.file_size_bytes === "number" && t.file_size_bytes > 0) {
        totalManagedBytes += t.file_size_bytes;
      }
    } else {
      externalCount += 1;
    }
  }

  return {
    managedTrackCount,
    totalManagedBytes,
    publishedCount,
    hiddenCount,
    pendingOrFailedCount,
    externalCount,
    maxFileBytes: KIRTAN_MAX_FILE_BYTES,
    maxBatchBytes: KIRTAN_MAX_BATCH_BYTES,
  };
}

/**
 * GET /api/kirtan-tracks
 * Public requests return ONLY published tracks (epoch-cached, paginated).
 * Staff requests (`?scope=all|hidden|unmatched`) return full lifecycle metadata
 * plus estimated managed audio storage usage.
 */
export async function GET(req: NextRequest) {
  const scope = (req.nextUrl.searchParams.get("scope") || "published").trim();
  const limitParam = Math.min(
    200,
    Math.max(1, Number(req.nextUrl.searchParams.get("limit") || 100) || 100)
  );
  const offsetParam = Math.max(
    0,
    Number(req.nextUrl.searchParams.get("offset") || 0) || 0
  );
  const wantsStaff =
    scope === "all" || scope === "hidden" || scope === "unmatched";

  let isStaff = false;
  if (wantsStaff) {
    const auth = await getVerifiedUserWithRole(req);
    isStaff = auth.isAdmin || auth.isModerator;
  }

  if (!wantsStaff || !isStaff) {
    const { hit, epoch } = await getEpochValidatedPublicCache<
      KirtanCatalogTrackRecord[]
    >("kirtan", "published_tracks");

    let allPublished = hit;
    if (!allPublished) {
      const { db } = getSafeAdminDb();
      if (!db) {
        return NextResponse.json({
          ok: true,
          tracks: [],
          total: 0,
          hasMore: false,
        });
      }
      const snap = await db
        .collection("kirtan_tracks")
        .where("status", "==", "published")
        .limit(200)
        .get();
      allPublished = snap.docs
        .map((d) => docToTrack(d.id, d.data() as Record<string, unknown>))
        .filter((t) => t.status === "published" && Boolean(t.audio_url))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      setEpochValidatedPublicCache("kirtan", "published_tracks", allPublished, epoch);
    }

    const paged = allPublished.slice(offsetParam, offsetParam + limitParam);
    return NextResponse.json(
      {
        ok: true,
        tracks: paged,
        total: allPublished.length,
        hasMore: offsetParam + paged.length < allPublished.length,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error }, { status: 503 });
  }

  const snap = await db.collection("kirtan_tracks").limit(250).get();
  const allTracks = snap.docs
    .map((d) => docToTrack(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const storageSummary = summarizeStorage(allTracks);

  let filtered = allTracks;
  if (scope === "hidden") {
    filtered = allTracks.filter((t) => t.status === "hidden");
  } else if (scope === "unmatched") {
    filtered = allTracks.filter(
      (t) =>
        !t.manually_confirmed &&
        (t.match_confidence === "unmatched" ||
          t.match_confidence === "low" ||
          t.match_confidence === "multi_shabad")
    );
  }

  const paged = filtered.slice(offsetParam, offsetParam + limitParam);
  return NextResponse.json(
    {
      ok: true,
      tracks: paged,
      total: filtered.length,
      hasMore: offsetParam + paged.length < filtered.length,
      storageSummary,
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

/**
 * POST /api/kirtan-tracks
 * Explicit publication workflow for:
 *  A) Private staged Storage uploads (`staging_path: "kirtan-staging/{uid}/{file}"`):
 *     - Server verifies ownership, existence, actual size, MIME & magic bytes
 *     - Server computes authoritative SHA-256 content hash (`content_sha256`)
 *     - Rejects true content duplicates (409) & deletes duplicate staged file
 *     - Two-phase publish: writes `pending_publication` Firestore record -> promotes
 *       staged file into `/kirtan-audio/` with fresh token -> marks `published` &
 *       deletes staging file. Compensating rollback removes any promoted object if
 *       Firestore publication fails so unfinished uploads never remain public.
 *  B) Approved external archive / Google Drive streaming URLs.
 * Supports `idempotency_key` for safe retries.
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
        error:
          "Forbidden: Only verified Founders or Sevadars can publish Kirtan recordings.",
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

  if (body.rights_confirmed !== true) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Please confirm that Learn Sikhi has permission to share this recording.",
      },
      { status: 400 }
    );
  }

  const idempotencyKey =
    typeof body.idempotency_key === "string" && body.idempotency_key.trim()
      ? body.idempotency_key.trim().slice(0, 120)
      : null;

  // Idempotent retry check: return existing published track if already completed
  if (idempotencyKey) {
    const existingIdemp = await db
      .collection("kirtan_tracks")
      .where("idempotency_key", "==", idempotencyKey)
      .limit(1)
      .get();
    if (!existingIdemp.empty) {
      const existingData = existingIdemp.docs[0].data() as Record<string, unknown>;
      if (existingData.status === "published") {
        return NextResponse.json(
          {
            ok: true,
            idempotent: true,
            verified: true,
            track: docToTrack(existingIdemp.docs[0].id, existingData),
          },
          { status: 200 }
        );
      }
    }
  }

  const stagingPath =
    typeof body.staging_path === "string" && body.staging_path.trim()
      ? body.staging_path.trim()
      : null;
  const rawFileName = String(body.file_name || body.title || "kirtan.mp3").trim();
  const explicitTitle =
    typeof body.title === "string" && body.title.trim()
      ? body.title.trim().slice(0, 200)
      : undefined;
  const explicitArtist =
    typeof body.artist === "string" && body.artist.trim()
      ? body.artist.trim().slice(0, 140)
      : undefined;
  const explicitGurmukhi =
    typeof body.gurmukhi_title === "string" && body.gurmukhi_title.trim()
      ? body.gurmukhi_title.trim().slice(0, 220)
      : null;
  const explicitPerformedRaag =
    typeof body.performed_raag === "string" && body.performed_raag.trim()
      ? body.performed_raag.trim().slice(0, 100)
      : null;
  const explicitPlaylist =
    typeof body.playlist === "string" && body.playlist.trim()
      ? body.playlist.trim().slice(0, 100)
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
  const id = `kirtan_${crypto.randomUUID().slice(0, 12)}`;
  const nowTs = Timestamp.now();
  const actorName = auth.user.email || auth.user.id;

  // Path A: Verified promotion from private `/kirtan-staging/{uid}/{file}`
  if (stagingPath) {
    let verifiedStaged;
    try {
      verifiedStaged = await verifyStagedKirtanObject(stagingPath, auth.user.id);
    } catch (err) {
      return NextResponse.json(
        {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Staged audio verification failed.",
        },
        { status: 400 }
      );
    }

    // Server-side content SHA-256 duplicate protection (never trusts client hash)
    const dupHashSnap = await db
      .collection("kirtan_tracks")
      .where("content_sha256", "==", verifiedStaged.contentSha256)
      .limit(1)
      .get();
    if (!dupHashSnap.empty) {
      await deleteStorageObjectQuietly(verifiedStaged.stagingPath);
      return NextResponse.json(
        {
          ok: false,
          duplicate: true,
          existingId: dupHashSnap.docs[0].id,
          error:
            "An identical audio recording (matching server SHA-256 content fingerprint) already exists in the Kirtan library.",
        },
        { status: 409 }
      );
    }

    const docRef = db.collection("kirtan_tracks").doc(id);
    const pendingData = {
      id,
      title: finalTitle,
      gurmukhi_title: explicitGurmukhi || classification.gurmukhiText || null,
      artist: finalArtist,
      source_kind: "firebase_storage" as const,
      audio_url: "",
      storage_path: verifiedStaged.stagingPath,
      file_name: rawFileName.slice(0, 220),
      mime_type: verifiedStaged.contentType,
      file_size_bytes: verifiedStaged.actualSizeBytes,
      duration_seconds:
        typeof body.duration_seconds === "number" &&
        Number.isFinite(body.duration_seconds)
          ? Math.max(0, Math.round(body.duration_seconds))
          : null,
      playlist: explicitPlaylist,
      status: "pending_publication" as const,
      shabad_id: classification.shabadId,
      shabad_title: classification.shabadTitle,
      gurmukhi_text: classification.gurmukhiText,
      ang: classification.ang,
      prescribed_raag: classification.prescribedRaag,
      performed_raag: explicitPerformedRaag || null,
      performed_raag_hint: classification.performedRaagHint || null,
      writer: classification.writer,
      scripture_source: classification.scriptureSource,
      is_multi_shabad: classification.isMultiShabad,
      match_confidence: classification.confidence,
      match_evidence: classification.evidence,
      match_candidates: classification.candidates,
      manually_confirmed: false,
      rights_confirmed: true,
      content_sha256: verifiedStaged.contentSha256,
      idempotency_key: idempotencyKey,
      uploaded_by_uid: auth.user.id,
      uploaded_by_name: actorName,
      created_at: nowTs,
      updated_at: nowTs,
    };

    let promotedPath: string | null = null;
    try {
      // Phase 1: Create private pending_publication metadata record
      await docRef.create(pendingData);

      // Phase 2: Promote verified audio into published `/kirtan-audio/`
      const promoted = await promoteStagedKirtanObject({
        stagingPath: verifiedStaged.stagingPath,
        trackId: id,
        slug: sanitizeAudioSlug(finalTitle || rawFileName),
        ext: verifiedStaged.ext,
        contentType: verifiedStaged.contentType,
      });
      promotedPath = promoted.publicPath;

      const fingerprint = computeTrackFingerprint(
        finalTitle,
        finalArtist,
        promoted.publicUrl,
        promoted.publicPath
      );

      // Phase 3: Explicitly flip Firestore record to published + bump epoch
      const batch = db.batch();
      batch.set(
        docRef,
        {
          status: "published",
          audio_url: promoted.publicUrl,
          storage_path: promoted.publicPath,
          fingerprint,
          updated_at: Timestamp.now(),
        },
        { merge: true }
      );
      addCacheEpochBumpToBatch(db, batch, "kirtan");
      await batch.commit();
      clearLocalPublicContentCache("kirtan");

      // Phase 4: Read-back verification + staging cleanup
      const verifySnap = await docRef.get();
      if (!verifySnap.exists || verifySnap.data()?.status !== "published") {
        throw new Error("Could not confirm published state in Firestore.");
      }

      await deleteStorageObjectQuietly(verifiedStaged.stagingPath);

      await writeServerModerationLog({
        action: "kirtan_track_publish_staged",
        targetType: "kirtan_tracks",
        targetId: id,
        reason: `Verified & published staged Kirtan "${finalTitle}" (${verifiedStaged.actualSizeBytes} bytes, match=${classification.confidence})`,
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
          classification,
        },
        { status: 201 }
      );
    } catch (err) {
      // Compensating cleanup: never leave an orphaned public object behind
      if (promotedPath) {
        await deleteStorageObjectQuietly(promotedPath);
      }
      await docRef
        .set(
          {
            status: "failed",
            audio_url: "",
            updated_at: Timestamp.now(),
          },
          { merge: true }
        )
        .catch(() => {});

      return NextResponse.json(
        {
          ok: false,
          error:
            err instanceof Error
              ? `Publication failed and was safely rolled back: ${err.message}`
              : "Publication failed and was safely rolled back.",
        },
        { status: 503 }
      );
    }
  }

  // Path B: Approved External Archive or Google Drive streaming URL
  const audioUrl = String(body.audio_url || "").trim().slice(0, 1000);
  if (!audioUrl || !isAllowedAudioUrl(audioUrl)) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Provide a private staging upload path or an approved HTTPS streaming audio URL (Google Drive, Archive.org, GurmatVeechar, SikhNet).",
      },
      { status: 400 }
    );
  }

  const fingerprint = computeTrackFingerprint(finalTitle, finalArtist, audioUrl, null);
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

  const sourceKindRaw = String(body.source_kind || "external_approved");
  const sourceKind: KirtanCatalogTrackRecord["source_kind"] =
    sourceKindRaw === "google_drive" ? "google_drive" : "external_approved";

  const recordData = {
    id,
    title: finalTitle,
    gurmukhi_title: explicitGurmukhi || classification.gurmukhiText || null,
    artist: finalArtist,
    source_kind: sourceKind,
    audio_url: audioUrl,
    storage_path: null,
    file_name: rawFileName.slice(0, 220),
    mime_type:
      typeof body.mime_type === "string" ? body.mime_type.slice(0, 80) : null,
    file_size_bytes: null,
    duration_seconds:
      typeof body.duration_seconds === "number" &&
      Number.isFinite(body.duration_seconds)
        ? Math.max(0, Math.round(body.duration_seconds))
        : null,
    playlist: explicitPlaylist,
    status: "published" as const,
    shabad_id: classification.shabadId,
    shabad_title: classification.shabadTitle,
    gurmukhi_text: classification.gurmukhiText,
    ang: classification.ang,
    prescribed_raag: classification.prescribedRaag,
    performed_raag: explicitPerformedRaag || null,
    performed_raag_hint: classification.performedRaagHint || null,
    writer: classification.writer,
    scripture_source: classification.scriptureSource,
    is_multi_shabad: classification.isMultiShabad,
    match_confidence: classification.confidence,
    match_evidence: classification.evidence,
    match_candidates: classification.candidates,
    manually_confirmed: false,
    rights_confirmed: true,
    fingerprint,
    content_sha256: null,
    idempotency_key: idempotencyKey,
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
        classification,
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
 * - `hide`: For managed Storage files, moves object into private `/kirtan-hidden/`
 *   and revokes its download token so future access via the old Learn Sikhi URL fails.
 * - `restore`: Restores hidden managed object back into `/kirtan-audio/` with a fresh token.
 * - `confirm_candidate`: 1-click BaniDB candidate confirmation.
 * - `update`: Inline metadata edits (preserving prescribed vs performed Raag separation).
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
        error:
          "Forbidden: Only verified Founders or Sevadars can edit Kirtan recordings.",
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

  const existingData = existingSnap.data() as Record<string, unknown>;
  const action = String(body.action || "update").trim();
  const nowTs = Timestamp.now();
  const actorName = auth.user.email || auth.user.id;
  const patch: Record<string, unknown> = { updated_at: nowTs };
  let deliveryNote: string | null = null;

  if (action === "hide") {
    patch.status = "hidden";
    const curPath =
      typeof existingData.storage_path === "string"
        ? existingData.storage_path
        : "";
    if (curPath.startsWith("kirtan-audio/")) {
      const moved = await hideManagedKirtanObject(curPath);
      if (moved) {
        patch.storage_path = moved.hiddenPath;
        patch.previous_audio_url = existingData.audio_url || null;
        patch.audio_url = "";
        patch.token_revoked_at = nowTs;
        deliveryNote =
          "Moved audio into private hidden vault and revoked its Learn Sikhi Storage download token.";
      }
    } else {
      patch.previous_audio_url = existingData.audio_url || null;
      deliveryNote =
        "Hidden from Learn Sikhi catalogue and APIs. Note: independent external archive URLs remain governed by their external host.";
    }
  } else if (action === "restore") {
    patch.status = "published";
    const curPath =
      typeof existingData.storage_path === "string"
        ? existingData.storage_path
        : "";
    if (curPath.startsWith("kirtan-hidden/")) {
      const restored = await restoreManagedKirtanObject(curPath);
      if (!restored) {
        return NextResponse.json(
          {
            ok: false,
            error: "Could not locate hidden audio file in storage to restore.",
          },
          { status: 500 }
        );
      }
      patch.storage_path = restored.publicPath;
      patch.audio_url = restored.publicUrl;
      patch.token_revoked_at = null;
      deliveryNote =
        "Restored audio to published delivery with a fresh download token.";
    } else if (
      !existingData.audio_url &&
      typeof existingData.previous_audio_url === "string"
    ) {
      patch.audio_url = existingData.previous_audio_url;
    }
  } else if (
    action === "confirm_candidate" &&
    body.candidate &&
    typeof body.candidate === "object"
  ) {
    const c = body.candidate as Partial<BaniDbShabadCandidate>;
    patch.shabad_id = typeof c.shabadId === "number" ? c.shabadId : null;
    patch.shabad_title =
      typeof c.title === "string" ? c.title.slice(0, 220) : null;
    patch.gurmukhi_text =
      typeof c.gurmukhi === "string" ? c.gurmukhi.slice(0, 300) : null;
    patch.gurmukhi_title =
      typeof c.gurmukhi === "string" ? c.gurmukhi.slice(0, 220) : null;
    patch.ang = typeof c.ang === "number" ? c.ang : null;
    patch.prescribed_raag =
      typeof c.prescribedRaag === "string"
        ? c.prescribedRaag.slice(0, 100)
        : null;
    patch.writer = typeof c.writer === "string" ? c.writer.slice(0, 120) : null;
    patch.scripture_source =
      typeof c.scriptureSource === "string"
        ? c.scriptureSource.slice(0, 120)
        : null;
    patch.match_confidence = "confirmed";
    patch.match_evidence = `Confirmed by ${actorName} from BaniDB candidate`;
    patch.manually_confirmed = true;
  } else {
    if (typeof body.title === "string" && body.title.trim()) {
      patch.title = body.title.trim().slice(0, 200);
    }
    if (typeof body.gurmukhi_title === "string") {
      patch.gurmukhi_title = body.gurmukhi_title.trim().slice(0, 220) || null;
    }
    if (typeof body.artist === "string" && body.artist.trim()) {
      patch.artist = body.artist.trim().slice(0, 140);
    }
    if (typeof body.performed_raag === "string") {
      patch.performed_raag = body.performed_raag.trim().slice(0, 100) || null;
    }
    if (typeof body.prescribed_raag === "string") {
      patch.prescribed_raag = body.prescribed_raag.trim().slice(0, 100) || null;
    }
    if (body.ang === null || (typeof body.ang === "number" && body.ang >= 1 && body.ang <= 1430)) {
      patch.ang = body.ang;
    }
    if (typeof body.playlist === "string") {
      patch.playlist = body.playlist.trim().slice(0, 100) || null;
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
    reason: `Updated Kirtan track (${action})${deliveryNote ? ` — ${deliveryNote}` : ""}`,
    moderatorUid: auth.user.id,
    moderatorName: actorName,
    moderatorRole: auth.role,
    reversible: true,
  });

  return NextResponse.json({
    ok: true,
    verified: true,
    deliveryNote,
    track: docToTrack(id, updatedSnap.data() as Record<string, unknown>),
  });
}

/**
 * DELETE /api/kirtan-tracks?cleanup=staging[&force=1]
 * On-demand staff cleanup of abandoned/orphaned objects in `/kirtan-staging/**`
 * and stale `pending_publication` Firestore records (zero scheduled billing).
 */
export async function DELETE(req: NextRequest) {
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
        error: "Forbidden: Only verified Founders or Sevadars can clean up staging uploads.",
      },
      { status: 403 }
    );
  }

  const cleanup = req.nextUrl.searchParams.get("cleanup");
  if (cleanup !== "staging") {
    return NextResponse.json(
      { ok: false, error: "Use ?cleanup=staging to clean orphaned staging uploads." },
      { status: 400 }
    );
  }

  const force = req.nextUrl.searchParams.get("force") === "1";
  const maxAgeMs = force ? 0 : 60 * 60 * 1000;

  try {
    const result = await cleanupOrphanedKirtanStaging(maxAgeMs);

    const { db } = getSafeAdminDb();
    let markedFailed = 0;
    if (db) {
      const pendingSnap = await db
        .collection("kirtan_tracks")
        .where("status", "==", "pending_publication")
        .limit(50)
        .get();
      const cutoffMs = Date.now() - maxAgeMs;
      for (const docSnap of pendingSnap.docs) {
        const createdMs = Date.parse(serializeTimestamp(docSnap.data().created_at));
        if (force || (Number.isFinite(createdMs) && createdMs < cutoffMs)) {
          await docSnap.ref.set(
            { status: "failed", updated_at: Timestamp.now() },
            { merge: true }
          );
          markedFailed += 1;
        }
      }
    }

    return NextResponse.json({
      ok: true,
      deletedStagingFiles: result.deletedCount,
      reclaimedBytes: result.reclaimedBytes,
      markedFailedRecords: markedFailed,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? `Staging cleanup failed: ${err.message}`
            : "Staging cleanup failed.",
      },
      { status: 500 }
    );
  }
}
