import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { getDownloadURL } from "firebase-admin/storage";
import {
  getSafeAdminDb,
  getVerifiedUserWithRole,
  verifyFounderAdminHeader,
  writeServerModerationLog,
} from "@/lib/firebase/admin";
import {
  addCacheEpochBumpToBatch,
  clearLocalPublicContentCache,
} from "@/lib/public-content-cache";
import { classifyKirtanTrack } from "@/lib/kirtan-classifier";
import {
  ALLOWED_AUDIO_EXTS,
  computeBufferSha256,
  deleteStorageObjectQuietly,
  EXT_TO_MIME,
  getKirtanStorageBucket,
  hasValidAudioMagicBytes,
  KIRTAN_SERVER_PROXY_MAX_BYTES,
  sanitizeAudioSlug,
} from "@/lib/kirtan-storage";
import { sanitizeSafeExternalUrl } from "@/lib/citations";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

function computeFingerprint(
  title: string,
  artist: string,
  audioUrl: string,
  storagePath?: string | null
): string {
  const raw = `${title.trim().toLowerCase()}|${artist.trim().toLowerCase()}|${(storagePath || audioUrl).trim().toLowerCase()}`;
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 24);
}

/**
 * POST /api/kirtan-upload
 * Server-proxy upload fallback (up to 28 MiB due to Cloud Run's 32 MiB HTTP body limit).
 * Larger files (up to 80 MiB) use direct private-staged Firebase Storage resumable uploads
 * followed by verified server promotion via `POST /api/kirtan-tracks`.
 *
 * Uses a two-phase publication lifecycle (`pending_publication` -> verified upload ->
 * `published`) with compensating rollback deleting any newly created Storage object
 * if Firestore publication fails.
 */
export async function POST(req: Request) {
  const isHeaderAdmin = verifyFounderAdminHeader(req);
  const auth = await getVerifiedUserWithRole(req);
  const isAuthorized = isHeaderAdmin || auth.isAdmin || auth.isModerator;

  if (!isAuthorized) {
    return NextResponse.json(
      {
        error: auth.user
          ? "Only verified Founders and Sevadars can upload Kirtan tracks."
          : "Sign in with a verified Founder or Sevadar account to upload Kirtan.",
      },
      { status: auth.user ? 403 : 401 }
    );
  }

  const rl = rateLimit(
    `kirtan-upload:${auth.user?.id || "header"}`,
    25,
    10 * 60_000
  );
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Too many uploads in a short time. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } }
    );
  }

  const { db } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      {
        error:
          "Kirtan catalogue database is unavailable. Upload aborted so no orphaned track is created.",
      },
      { status: 503 }
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart/form-data payload" },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  const rawTitle = String(formData.get("title") || "").trim();
  const rawGurmukhi = String(formData.get("gurmukhi") || "").trim();
  const rawRagi =
    String(formData.get("ragi") || "").trim() || "Hazoori Ragi Jatha";
  const rawRaag = String(formData.get("raag") || "").trim();
  const rawPlaylist = String(formData.get("playlist") || "").trim();
  const directUrl = String(formData.get("sourceUrl") || "").trim();
  const idempotencyKey =
    String(formData.get("idempotencyKey") || "").trim().slice(0, 120) || null;
  const rightsConfirmedRaw = String(formData.get("rightsConfirmed") || "")
    .trim()
    .toLowerCase();

  if (rightsConfirmedRaw !== "true" && rightsConfirmedRaw !== "1") {
    return NextResponse.json(
      {
        error:
          "Please confirm you hold rights or permission to share this Kirtan recording before uploading.",
      },
      { status: 400 }
    );
  }

  if (idempotencyKey) {
    const existing = await db
      .collection("kirtan_tracks")
      .where("idempotency_key", "==", idempotencyKey)
      .limit(1)
      .get();
    if (!existing.empty && existing.docs[0].data()?.status === "published") {
      const d = existing.docs[0].data();
      return NextResponse.json({
        ok: true,
        idempotent: true,
        url: d.audio_url,
        publicUrl: d.audio_url,
        track: { id: existing.docs[0].id, ...d },
      });
    }
  }

  if (!rawTitle && !(file instanceof File)) {
    return NextResponse.json(
      {
        error:
          "Please attach an audio file or provide a Shabad title and streaming URL.",
      },
      { status: 400 }
    );
  }

  let fileBuffer: Buffer | null = null;
  let fileName: string | null = null;
  let mimeType: string | null = null;
  let fileSizeBytes: number | null = null;
  let safeExt = "mp3";
  let contentSha256: string | null = null;
  let sourceKind: "firebase_storage" | "external_approved" = "external_approved";
  let externalSafeUrl = "";

  if (file instanceof File && file.size > 0) {
    if (file.size > KIRTAN_SERVER_PROXY_MAX_BYTES) {
      return NextResponse.json(
        {
          error: `File exceeds the ${Math.round(KIRTAN_SERVER_PROXY_MAX_BYTES / (1024 * 1024))} MB server-proxy fallback limit. Use the Admin Kirtan Manager direct resumable upload (supports up to 80 MB).`,
        },
        { status: 413 }
      );
    }

    const extMatch = file.name.match(/\.([a-z0-9]+)$/i);
    const ext = extMatch ? extMatch[1].toLowerCase() : "";
    const resolvedMime =
      file.type && file.type.startsWith("audio/")
        ? file.type
        : EXT_TO_MIME[ext] || "";

    if (!ALLOWED_AUDIO_EXTS.has(ext) && !resolvedMime.startsWith("audio/")) {
      return NextResponse.json(
        {
          error:
            "Unsupported audio format. Please upload MP3, M4A, WAV, OGG, FLAC, AAC, or WebM.",
        },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    fileBuffer = Buffer.from(arrayBuffer);

    if (!hasValidAudioMagicBytes(fileBuffer)) {
      return NextResponse.json(
        {
          error:
            "File content does not match a supported audio format header (MP3, M4A, WAV, OGG, FLAC, AAC, or WebM).",
        },
        { status: 400 }
      );
    }

    contentSha256 = computeBufferSha256(fileBuffer);
    safeExt = ALLOWED_AUDIO_EXTS.has(ext) ? ext : "mp3";
    fileName = file.name.slice(0, 180);
    mimeType = resolvedMime || EXT_TO_MIME[safeExt] || "audio/mpeg";
    fileSizeBytes = fileBuffer.length;
    sourceKind = "firebase_storage";

    // Server-side content hash duplicate check before writing to Storage
    const existingHash = await db
      .collection("kirtan_tracks")
      .where("content_sha256", "==", contentSha256)
      .limit(1)
      .get();
    if (!existingHash.empty) {
      return NextResponse.json(
        {
          error:
            "An identical audio recording (matching server SHA-256 fingerprint) already exists in the Kirtan library.",
          existingId: existingHash.docs[0].id,
        },
        { status: 409 }
      );
    }
  } else if (directUrl) {
    const safe = sanitizeSafeExternalUrl(directUrl);
    if (!safe) {
      return NextResponse.json(
        { error: "Invalid streaming audio URL." },
        { status: 400 }
      );
    }
    externalSafeUrl = safe;
  } else {
    return NextResponse.json(
      {
        error: "Please select an audio file or paste a streaming audio URL.",
      },
      { status: 400 }
    );
  }

  const finalTitle = (
    rawTitle ||
    (file instanceof File
      ? file.name.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ").trim()
      : "Sacred Shabad Kirtan")
  ).slice(0, 160);

  const id = `kirtan-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const docRef = db.collection("kirtan_tracks").doc(id);
  const now = Timestamp.now();
  const actorName = auth.user?.email || auth.user?.id || "Founder";
  let uploadedStoragePath: string | null = null;
  let bucketName = "kirtan-audio";

  try {
    const classification = await classifyKirtanTrack({
      title: finalTitle,
      fileName: fileName || `${finalTitle}.mp3`,
      artist: rawRagi,
    });

    // Phase 1: Write pending_publication Firestore doc (invisible to public visitors)
    await docRef.create({
      id,
      title: finalTitle,
      gurmukhi_title: rawGurmukhi || classification.gurmukhiText || null,
      artist: rawRagi.slice(0, 120),
      source_kind: sourceKind,
      audio_url: "",
      storage_path: null,
      file_name: fileName,
      mime_type: mimeType,
      file_size_bytes: fileSizeBytes,
      duration_seconds: null,
      playlist: rawPlaylist ? rawPlaylist.slice(0, 80) : null,
      status: "pending_publication",
      shabad_id: classification.shabadId,
      shabad_title: classification.shabadTitle,
      gurmukhi_text: classification.gurmukhiText,
      ang: classification.ang,
      prescribed_raag: classification.prescribedRaag,
      performed_raag: rawRaag || null,
      performed_raag_hint: classification.performedRaagHint || null,
      writer: classification.writer,
      scripture_source: classification.scriptureSource,
      is_multi_shabad: classification.isMultiShabad,
      match_confidence: classification.confidence,
      match_evidence: classification.evidence,
      match_candidates: classification.candidates,
      manually_confirmed: false,
      rights_confirmed: true,
      content_sha256: contentSha256,
      idempotency_key: idempotencyKey,
      uploaded_by_uid: auth.user?.id || null,
      uploaded_by_name: actorName,
      created_at: now,
      updated_at: now,
    });

    // Phase 2: Persist verified bytes to Storage (if file upload)
    let publicUrl = externalSafeUrl;
    if (fileBuffer) {
      const bucket = getKirtanStorageBucket();
      bucketName = bucket.name;
      const slug = sanitizeAudioSlug(finalTitle);
      uploadedStoragePath = `kirtan-audio/${id}-${slug}.${safeExt}`;
      const downloadToken = crypto.randomUUID();
      const fileRef = bucket.file(uploadedStoragePath);

      await fileRef.save(fileBuffer, {
        resumable: false,
        metadata: {
          contentType: mimeType || "audio/mpeg",
          cacheControl: "public, max-age=3600",
          metadata: {
            firebaseStorageDownloadTokens: downloadToken,
            trackId: id,
          },
        },
      });

      const emuHost = (process.env.FIREBASE_STORAGE_EMULATOR_HOST || "").trim();
      if (emuHost) {
        publicUrl = `http://${emuHost}/v0/b/${bucket.name}/o/${encodeURIComponent(uploadedStoragePath)}?alt=media&token=${downloadToken}`;
      } else {
        try {
          publicUrl = await getDownloadURL(fileRef);
        } catch {
          publicUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(uploadedStoragePath)}?alt=media&token=${downloadToken}`;
        }
      }
    }

    // Phase 3: Explicitly transition Firestore record to `published` & bump epoch
    const fingerprint = computeFingerprint(
      finalTitle,
      rawRagi,
      publicUrl,
      uploadedStoragePath
    );
    const batch = db.batch();
    batch.set(
      docRef,
      {
        status: "published",
        audio_url: publicUrl,
        storage_path: uploadedStoragePath,
        fingerprint,
        updated_at: Timestamp.now(),
      },
      { merge: true }
    );
    addCacheEpochBumpToBatch(db, batch, "kirtan");
    await batch.commit();
    clearLocalPublicContentCache("kirtan");

    const verifiedSnap = await docRef.get();
    if (!verifiedSnap.exists || verifiedSnap.data()?.status !== "published") {
      throw new Error("Could not confirm published Kirtan track in Firestore.");
    }

    await writeServerModerationLog({
      action: "kirtan_track_uploaded",
      targetType: "kirtan_tracks",
      targetId: id,
      reason: `Uploaded & published "${finalTitle}" by ${rawRagi} (${classification.confidence} BaniDB match)`,
      moderatorUid: auth.user?.id || "header-admin",
      moderatorName: actorName,
      moderatorRole: auth.role || "founder",
      reversible: true,
    });

    const finalData = verifiedSnap.data() as Record<string, unknown>;
    return NextResponse.json(
      {
        ok: true,
        bucket: bucketName,
        url: publicUrl,
        publicUrl,
        track: {
          id,
          ...finalData,
          created_at: now.toDate().toISOString(),
          updated_at: new Date().toISOString(),
        },
        classification,
      },
      { status: 201 }
    );
  } catch (err) {
    // Compensating rollback: delete any public object created before failure
    if (uploadedStoragePath) {
      await deleteStorageObjectQuietly(uploadedStoragePath);
    }
    await docRef
      .set({ status: "failed", audio_url: "", updated_at: Timestamp.now() }, { merge: true })
      .catch(() => {});

    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Upload failed and was rolled back safely: ${err.message}`
            : "Upload failed and was rolled back safely.",
      },
      { status: 503 }
    );
  }
}
