import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { getSafeAdminDb, getVerifiedUserWithRole, serializeTimestamp, type VerifiedUserWithRole } from "@/lib/firebase/admin";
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
  getKirtanStorageBucket,
  hideManagedKirtanObject,
  KIRTAN_MAX_BATCH_BYTES,
  KIRTAN_MAX_FILE_BYTES,
  promoteStagedKirtanObject,
  restoreManagedKirtanObject,
  sanitizeAudioSlug,
  verifyStagedKirtanObject,
} from "@/lib/kirtan-storage";
import { sanitizeSafeExternalUrl } from "@/lib/citations";
import { isPublicKirtanEnabled } from "@/lib/public-feature-gates";
import {
  addKirtanAudit,
  canDeleteKirtan,
  canManageKirtan,
  clearKirtanLock,
  isApprovedKirtanSource,
  KirtanActionError,
  lockKirtanTrack,
  releaseKirtanLock,
  reserveKirtanPublication,
} from "@/lib/kirtan-management";
import { rateLimit } from "@/lib/rate-limit";
import { toPublicKirtanTrack, type PublicKirtanTrack } from "@/lib/kirtan-public";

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

  if (wantsStaff) {
    const auth = await getVerifiedUserWithRole(req);
    if (!canManageKirtan(auth)) return kirtanDenied(auth);
  }

  if (!wantsStaff) {
    if (!isPublicKirtanEnabled()) {
      return NextResponse.json(
        { ok: false, error: "Kirtan Library is not publicly available." },
        { status: 404, headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }
    // Visitors receive only the public allowlist (lib/kirtan-public.ts): never
    // uploader identity, storage paths, file names or internal matching data.
    // The shared cache holds the same public projection.
    const { hit, epoch } = await getEpochValidatedPublicCache<
      PublicKirtanTrack[]
    >("kirtan", "published_tracks_public");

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
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map(toPublicKirtanTrack);
      setEpochValidatedPublicCache("kirtan", "published_tracks_public", allPublished, epoch);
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
  if (!canManageKirtan(auth)) return kirtanDenied(auth);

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
      if (existingData.status === "published" && existingData.uploaded_by_uid === auth.user.id) {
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
    let pendingCreated = false;
    let published = false;
    try {
      // Phase 1: Create private pending_publication metadata record
      await reserveKirtanPublication(docRef, pendingData);
      pendingCreated = true;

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

      // Phase 3: Recheck current permissions before publishing and auditing.
      const latest = await getVerifiedUserWithRole(req);
      if (!canManageKirtan(latest) || latest.user?.id !== auth.user.id) {
        throw new KirtanActionError("Your Kirtan management access has changed.", 403);
      }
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
      addKirtanAudit(db, batch, latest, "publish_staged", id, `Verified & published staged Kirtan "${finalTitle}" (${verifiedStaged.actualSizeBytes} bytes, match=${classification.confidence})`);
      addCacheEpochBumpToBatch(db, batch, "kirtan", "universal_search");
      await batch.commit();
      published = true;
      clearLocalPublicContentCache("kirtan", "universal_search");

      // Phase 4: Read-back verification + staging cleanup
      const verifySnap = await docRef.get();
      if (!verifySnap.exists || verifySnap.data()?.status !== "published") {
        throw new Error("Could not confirm published state in Firestore.");
      }

      await deleteStorageObjectQuietly(verifiedStaged.stagingPath);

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
      if (promotedPath && !published) {
        await deleteStorageObjectQuietly(promotedPath);
      }
      if (pendingCreated && !published) await docRef
        .set(
          {
            status: "failed",
            audio_url: "",
            updated_at: Timestamp.now(),
          },
          { merge: true }
        )
        .catch(() => {});

      if (err instanceof KirtanActionError) {
        await deleteStorageObjectQuietly(verifiedStaged.stagingPath);
        return actionFailure(err);
      }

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
  if (!audioUrl || !isApprovedKirtanSource(audioUrl)) {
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
    const latest = await getVerifiedUserWithRole(req);
    if (!canManageKirtan(latest) || latest.user?.id !== auth.user.id) return kirtanDenied(latest);
    const batch = db.batch();
    batch.create(docRef, recordData);
    addKirtanAudit(db, batch, latest, "create", id, `Published Kirtan track "${finalTitle}" (match=${classification.confidence})`);
    addCacheEpochBumpToBatch(db, batch, "kirtan", "universal_search");
    await batch.commit();
    clearLocalPublicContentCache("kirtan", "universal_search");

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

function kirtanDenied(auth: VerifiedUserWithRole) {
  return NextResponse.json(
    { ok: false, error: "Verified Kirtan management access required." },
    { status: auth.user ? 403 : 401 }
  );
}

function actionFailure(error: unknown) {
  if (error instanceof KirtanActionError) {
    return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
  }
  console.error("Kirtan catalogue mutation failed", error);
  return NextResponse.json({ ok: false, error: "The Kirtan change could not be completed. Please retry." }, { status: 503 });
}

function isTrackId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,160}$/.test(id);
}

function previousToken(url: unknown): string | undefined {
  try {
    return typeof url === "string" ? new URL(url).searchParams.get("token") || undefined : undefined;
  } catch {
    return undefined;
  }
}

function metadataPatch(body: Record<string, unknown>, existing: Record<string, unknown>) {
  const patch: Record<string, unknown> = {};
  const fields = [
    ["title", 200, false],
    ["gurmukhi_title", 220, true],
    ["artist", 140, false],
    ["performed_raag", 100, true],
    ["prescribed_raag", 100, true],
    ["playlist", 100, true],
  ] as const;
  for (const [field, limit, optional] of fields) {
    const input = body[field];
    if (typeof input !== "string") continue;
    const value = input.trim().slice(0, limit);
    if (!value && !optional) {
      throw new KirtanActionError("Track title and artist cannot be empty.", 400);
    }
    patch[field] = value || null;
  }
  if (body.ang !== undefined) {
    if (body.ang !== null && (typeof body.ang !== "number" || !Number.isInteger(body.ang) || body.ang < 1 || body.ang > 1430)) {
      throw new KirtanActionError("Ang must be between 1 and 1430.", 400);
    }
    patch.ang = body.ang;
  }
  if (typeof body.is_multi_shabad === "boolean") {
    patch.is_multi_shabad = body.is_multi_shabad;
    patch.match_confidence = body.is_multi_shabad ? "multi_shabad" : "unmatched";
    patch.manually_confirmed = false;
  }
  if (["ang", "prescribed_raag"].some((key) => key in patch && patch[key] !== (existing[key] ?? null))) {
    patch.manually_confirmed = false;
    patch.match_confidence = "unmatched";
    patch.match_evidence = "Scripture references edited manually; review the BaniDB match.";
    patch.shabad_id = null;
    patch.shabad_title = null;
    patch.gurmukhi_text = null;
    patch.writer = null;
    patch.scripture_source = null;
  }
  if (Object.keys(patch).length === 0) {
    throw new KirtanActionError("Provide track details to edit.", 400);
  }
  return patch;
}

function candidatePatch(body: Record<string, unknown>, stored: unknown, actor: string) {
  const submitted = body.candidate as Partial<BaniDbShabadCandidate> | undefined;
  const candidate = Array.isArray(stored)
    ? (stored as BaniDbShabadCandidate[]).find((entry) => entry.shabadId === submitted?.shabadId)
    : undefined;
  if (!candidate) throw new KirtanActionError("Choose a BaniDB match suggested for this recording.", 400);
  return {
    shabad_id: candidate.shabadId,
    shabad_title: candidate.title?.slice(0, 220) || null,
    gurmukhi_text: candidate.gurmukhi?.slice(0, 300) || null,
    gurmukhi_title: candidate.gurmukhi?.slice(0, 220) || null,
    ang: candidate.ang ?? null,
    prescribed_raag: candidate.prescribedRaag?.slice(0, 100) || null,
    writer: candidate.writer?.slice(0, 120) || null,
    scripture_source: candidate.scriptureSource?.slice(0, 120) || null,
    match_confidence: "confirmed",
    match_evidence: `Confirmed by ${actor} from BaniDB candidate`,
    manually_confirmed: true,
  };
}

/** Metadata and audio lifecycle changes for verified Kirtan managers. */
export async function PATCH(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user || !canManageKirtan(auth)) return kirtanDenied(auth);
  const { db, error } = getSafeAdminDb();
  if (!db) return NextResponse.json({ ok: false, error }, { status: 503 });
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  if (!body || !isTrackId(id)) {
    return actionFailure(new KirtanActionError("A valid track id is required.", 400));
  }
  const action = String(body.action || "update");
  if (!["update", "hide", "restore", "replace_audio", "confirm_candidate"].includes(action)) {
    return actionFailure(new KirtanActionError("Unknown Kirtan action.", 400));
  }
  if ((action === "hide" || action === "replace_audio") && body.confirmed !== true) {
    return actionFailure(new KirtanActionError("Confirm this change before continuing.", 400));
  }
  if (action === "replace_audio" && body.rights_confirmed !== true) {
    return actionFailure(new KirtanActionError("Confirm permission to share the replacement audio.", 400));
  }
  const limit = rateLimit(`kirtan_edit:${auth.user.id}`, 40, 60_000);
  if (!limit.ok) return actionFailure(new KirtanActionError("Too many changes. Please wait a moment.", 429));

  const ref = db.collection("kirtan_tracks").doc(id);
  const operationId = crypto.randomUUID();
  let locked = false;
  let committed = false;
  let stagedPath: string | undefined;
  let createdPath: string | undefined;
  let undoMove: (() => Promise<unknown>) | undefined;
  try {
    let staged: Awaited<ReturnType<typeof verifyStagedKirtanObject>> | undefined;
    if (action === "replace_audio") {
      try {
        staged = await verifyStagedKirtanObject(String(body.staging_path || ""), auth.user.id);
        stagedPath = staged.stagingPath;
      } catch (verifyError) {
        throw new KirtanActionError(
          verifyError instanceof Error ? verifyError.message : "Replacement audio could not be verified.",
          400
        );
      }
    }

    const existing = await lockKirtanTrack(ref, operationId, staged?.contentSha256);
    locked = true;
    const status = existing.status || "published";
    if (status !== "published" && status !== "hidden") {
      throw new KirtanActionError("Only published or hidden recordings can be edited.", 409);
    }
    const path = typeof existing.storage_path === "string" ? existing.storage_path : "";
    const actor = auth.user.email || auth.user.id;
    const title = String(existing.title || "Kirtan");
    const now = Timestamp.now();
    const patch: Record<string, unknown> = { updated_at: now };
    let deliveryNote: string | null = null;

    const moveToPrivate = async () => {
      if (!path.startsWith("kirtan-audio/")) return null;
      const moved = await hideManagedKirtanObject(path);
      if (!moved) throw new KirtanActionError("The published audio could not be found in Storage.", 409);
      undoMove = () => restoreManagedKirtanObject(moved.hiddenPath, {
        publicPath: path,
        downloadToken: previousToken(existing.audio_url),
      });
      return moved.hiddenPath;
    };

    if (action === "hide") {
      if (status !== "published") throw new KirtanActionError("This recording is already hidden.", 409);
      const hidden = await moveToPrivate();
      patch.status = "hidden";
      patch.audio_url = "";
      patch.previous_audio_url = hidden ? null : existing.audio_url || null;
      if (hidden) {
        patch.storage_path = hidden;
        patch.token_revoked_at = now;
      }
      deliveryNote = hidden
        ? "Removed the public copy and retained the recording in private storage."
        : "Removed from Learn Sikhi. Independent external copies remain with their source.";
    } else if (action === "restore") {
      if (status !== "hidden") throw new KirtanActionError("This recording is already public.", 409);
      patch.status = "published";
      patch.previous_audio_url = null;
      if (path.startsWith("kirtan-hidden/")) {
        const restored = await restoreManagedKirtanObject(path);
        if (!restored) throw new KirtanActionError("Hidden audio was not found in Storage.", 409);
        undoMove = () => hideManagedKirtanObject(restored.publicPath, path);
        patch.storage_path = restored.publicPath;
        patch.audio_url = restored.publicUrl;
        patch.token_revoked_at = null;
      } else {
        const url = existing.previous_audio_url || existing.audio_url;
        if (typeof url !== "string" || !isApprovedKirtanSource(url)) {
          throw new KirtanActionError("There is no approved audio source to restore.", 409);
        }
        patch.audio_url = url;
      }
      deliveryNote = "Restored to the public Kirtan Library.";
    } else if (staged) {
      const fileName = String(body.file_name || "kirtan." + staged.ext).trim().slice(0, 220);
      const classification = await classifyKirtanTrack({
        fileName,
        title,
        artist: String(existing.artist || ""),
      });
      const replacement = await promoteStagedKirtanObject({
        stagingPath: staged.stagingPath,
        trackId: id,
        objectId: `${id}-${operationId}`,
        slug: sanitizeAudioSlug(title),
        ext: staged.ext,
        contentType: staged.contentType,
        hidden: status === "hidden",
      });
      createdPath = replacement.publicPath;
      const retained = status === "hidden" && path.startsWith("kirtan-hidden/")
        ? path
        : await moveToPrivate();
      const oldPaths = Array.isArray(existing.previous_storage_paths)
        ? existing.previous_storage_paths : [];
      Object.assign(patch, {
        source_kind: "firebase_storage",
        storage_path: replacement.publicPath,
        audio_url: replacement.publicUrl,
        previous_audio_url: null,
        previous_storage_paths: retained ? [...new Set([...oldPaths, retained])] : oldPaths,
        file_name: fileName,
        mime_type: staged.contentType,
        file_size_bytes: staged.actualSizeBytes,
        duration_seconds: null,
        content_sha256: staged.contentSha256,
        fingerprint: computeTrackFingerprint(title, String(existing.artist || ""), replacement.publicUrl, replacement.publicPath),
        shabad_id: classification.shabadId,
        shabad_title: classification.shabadTitle,
        gurmukhi_text: classification.gurmukhiText,
        ang: classification.ang,
        prescribed_raag: classification.prescribedRaag,
        performed_raag_hint: classification.performedRaagHint,
        writer: classification.writer,
        scripture_source: classification.scriptureSource,
        is_multi_shabad: classification.isMultiShabad,
        match_confidence: classification.confidence,
        match_evidence: classification.evidence,
        match_candidates: classification.candidates,
        manually_confirmed: false,
        rights_confirmed: true,
        token_revoked_at: status === "hidden" ? now : null,
      });
      deliveryNote = "Verified replacement audio. Any previous managed audio was retained privately.";
    } else if (action === "confirm_candidate") {
      Object.assign(patch, candidatePatch(body, existing.match_candidates, actor));
    } else {
      Object.assign(patch, metadataPatch(body, existing));
    }

    const latest = await getVerifiedUserWithRole(req);
    if (!canManageKirtan(latest) || latest.user?.id !== auth.user.id) {
      throw new KirtanActionError("Your Kirtan management access has changed.", 403);
    }
    const lease = await ref.get();
    if (lease.data()?.operation_id !== operationId) throw new KirtanActionError("The editing session expired. Try again.", 409);
    const batch = db.batch();
    batch.update(ref, { ...patch, ...clearKirtanLock() }, { lastUpdateTime: lease.updateTime });
    addCacheEpochBumpToBatch(db, batch, "kirtan", "universal_search");
    addKirtanAudit(db, batch, latest, action, id, `${title}: ${deliveryNote || "Updated Kirtan catalogue information."}`);
    await batch.commit();
    committed = true;
    clearLocalPublicContentCache("kirtan", "universal_search");
    return NextResponse.json({
      ok: true,
      verified: true,
      deliveryNote,
      track: docToTrack(id, { ...existing, ...patch }),
    });
  } catch (mutationError) {
    if (undoMove && !committed) await undoMove().catch((rollbackError) => console.error("Kirtan storage rollback failed", rollbackError));
    if (createdPath && !committed) await deleteStorageObjectQuietly(createdPath);
    return actionFailure(mutationError);
  } finally {
    if (stagedPath) await deleteStorageObjectQuietly(stagedPath);
    if (locked && !committed) await releaseKirtanLock(ref, operationId).catch(console.error);
  }
}

async function deleteKirtanRecording(req: NextRequest, auth: VerifiedUserWithRole) {
  if (!canDeleteKirtan(auth)) {
    return actionFailure(new KirtanActionError("Only the verified Founder can permanently delete recordings.", 403));
  }
  const body = await req.json().catch(() => null) as { id?: string; confirmed?: boolean } | null;
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  if (!isTrackId(id) || body?.confirmed !== true) {
    return actionFailure(new KirtanActionError("A valid track id and permanent deletion confirmation are required.", 400));
  }
  const { db, error } = getSafeAdminDb();
  if (!db) return NextResponse.json({ ok: false, error }, { status: 503 });
  const ref = db.collection("kirtan_tracks").doc(id);
  const operationId = crypto.randomUUID();
  let locked = false;
  try {
    const track = await lockKirtanTrack(ref, operationId);
    locked = true;
    if (track.status !== "hidden" && track.status !== "failed") {
      throw new KirtanActionError("Remove this recording from public view before deleting it.", 409);
    }
    // Only the catalogue's own managed objects can be removed by this API.
    const archived = Array.isArray(track.previous_storage_paths) ? track.previous_storage_paths : [];
    const paths = [...new Set([track.storage_path, ...archived])].filter(
      (path): path is string => typeof path === "string" && /^kirtan-hidden\/[a-zA-Z0-9._-]+$/.test(path)
    );
    for (const path of paths) {
      await getKirtanStorageBucket().file(path).delete({ ignoreNotFound: true });
    }
    const lease = await ref.get();
    if (lease.data()?.operation_id !== operationId) throw new KirtanActionError("The editing session expired. Try again.", 409);
    const batch = db.batch();
    batch.delete(ref, { lastUpdateTime: lease.updateTime });
    addCacheEpochBumpToBatch(db, batch, "kirtan", "universal_search");
    addKirtanAudit(db, batch, auth, "delete", id, `Permanently deleted "${track.title || id}" and ${paths.length} managed audio version(s).`, false);
    await batch.commit();
    locked = false;
    clearLocalPublicContentCache("kirtan", "universal_search");
    return NextResponse.json({ ok: true });
  } catch (deleteError) {
    return actionFailure(deleteError);
  } finally {
    if (locked) await releaseKirtanLock(ref, operationId).catch(console.error);
  }
}

/** Staff staging cleanup and Founder-only catalogue deletion. */
export async function DELETE(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user || !canManageKirtan(auth)) return kirtanDenied(auth);
  if (req.nextUrl.searchParams.get("cleanup") !== "staging") {
    return deleteKirtanRecording(req, auth);
  }
  if (!auth.isAdmin && auth.role !== "sevadar") return kirtanDenied(auth);
  const { db, error } = getSafeAdminDb();
  if (!db) return NextResponse.json({ ok: false, error }, { status: 503 });
  const force = auth.isAdmin && req.nextUrl.searchParams.get("force") === "1";
  const maxAgeMs = force ? 0 : 60 * 60 * 1000;
  try {
    const result = await cleanupOrphanedKirtanStaging(maxAgeMs);
    const pending = await db.collection("kirtan_tracks")
      .where("status", "==", "pending_publication").limit(50).get();
    const cutoff = Date.now() - maxAgeMs;
    const stale = pending.docs.filter((track) => {
      const created = Date.parse(serializeTimestamp(track.data().created_at));
      return force || (Number.isFinite(created) && created < cutoff);
    });
    const expiredSessions = await db.collection("kirtan_upload_sessions")
      .where("expires_at", "<=", Timestamp.now()).limit(100).get();
    const batch = db.batch();
    for (const upload of expiredSessions.docs) batch.delete(upload.ref);
    for (const track of stale) {
      batch.update(track.ref, { status: "failed", updated_at: Timestamp.now() }, {
        lastUpdateTime: track.updateTime,
      });
    }
    addKirtanAudit(db, batch, auth, "cleanup", "staging", `Removed ${result.deletedCount} staging file(s); marked ${stale.length} incomplete track(s) failed.`, false);
    await batch.commit();
    return NextResponse.json({
      ok: true,
      deletedStagingFiles: result.deletedCount,
      reclaimedBytes: result.reclaimedBytes,
      markedFailedRecords: stale.length,
    });
  } catch (cleanupError) {
    return actionFailure(cleanupError);
  }
}
