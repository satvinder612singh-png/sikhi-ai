import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { getDownloadURL, getStorage } from "firebase-admin/storage";
import {
  getFirebaseAdminApp,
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
import { sanitizeSafeExternalUrl } from "@/lib/citations";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const FOLDER_PREFIX = "kirtan-audio";
// Cloud Run enforces a 32 MiB incoming HTTP request limit; larger files use
// direct Firebase Storage resumable uploads in the Admin Kirtan Manager.
const MAX_SERVER_UPLOAD_BYTES = 28 * 1024 * 1024;
const ALLOWED_AUDIO_EXTS = new Set(["mp3", "m4a", "wav", "ogg", "flac", "aac", "webm"]);
const EXT_TO_MIME: Record<string, string> = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  ogg: "audio/ogg",
  flac: "audio/flac",
  aac: "audio/aac",
  webm: "audio/webm",
};

function sanitizeSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/\.[^/.]+$/, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64) || "kirtan-shabad"
  );
}

function computeFingerprint(
  title: string,
  artist: string,
  audioUrl: string,
  storagePath?: string | null
): string {
  const raw = `${title.trim().toLowerCase()}|${artist.trim().toLowerCase()}|${(storagePath || audioUrl).trim().toLowerCase()}`;
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 24);
}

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

  if (!rawTitle && !(file instanceof File)) {
    return NextResponse.json(
      {
        error:
          "Please attach an audio file or provide a Shabad title and streaming URL.",
      },
      { status: 400 }
    );
  }

  let publicUrl = "";
  let storagePath: string | null = null;
  let bucketName = FOLDER_PREFIX;
  let fileName: string | null = null;
  let mimeType: string | null = null;
  let fileSizeBytes: number | null = null;
  let sourceKind: "firebase_storage" | "external_approved" = "external_approved";

  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_SERVER_UPLOAD_BYTES) {
      return NextResponse.json(
        {
          error:
            "File exceeds the 28 MB server-proxy upload limit. Use the Admin Kirtan Manager direct resumable upload (supports up to 80 MB).",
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

    const safeExt = ALLOWED_AUDIO_EXTS.has(ext) ? ext : "mp3";
    fileName = file.name.slice(0, 180);
    mimeType = resolvedMime || "audio/mpeg";
    fileSizeBytes = file.size;
    sourceKind = "firebase_storage";

    try {
      const configuredBucket = (
        process.env.FIREBASE_STORAGE_BUCKET ||
        process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
        ""
      ).trim();
      const bucket =
        configuredBucket && !configuredBucket.startsWith("REPLACE_WITH_")
          ? getStorage(getFirebaseAdminApp()).bucket(configuredBucket)
          : getStorage(getFirebaseAdminApp()).bucket();
      bucketName = bucket.name;
      const slug = sanitizeSlug(rawTitle || file.name);
      storagePath = `${FOLDER_PREFIX}/${Date.now()}-${slug}.${safeExt}`;
      const downloadToken = crypto.randomUUID();

      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      const fileRef = bucket.file(storagePath);
      await fileRef.save(buffer, {
        resumable: false,
        metadata: {
          contentType: mimeType,
          cacheControl: "public, max-age=31536000",
          metadata: {
            firebaseStorageDownloadTokens: downloadToken,
          },
        },
      });

      try {
        publicUrl = await getDownloadURL(fileRef);
      } catch {
        const encodedPath = encodeURIComponent(storagePath);
        publicUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodedPath}?alt=media&token=${downloadToken}`;
      }
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? `Audio storage upload failed: ${err.message}`
              : "Failed to upload audio to storage.",
        },
        { status: 500 }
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
    publicUrl = safe;
  }

  if (!publicUrl) {
    return NextResponse.json(
      {
        error: "Please select an MP3/M4A file or paste a streaming audio URL.",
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

  const fingerprint = computeFingerprint(
    finalTitle,
    rawRagi,
    publicUrl,
    storagePath
  );

  try {
    const existingDup = await db
      .collection("kirtan_tracks")
      .where("fingerprint", "==", fingerprint)
      .limit(1)
      .get();
    if (!existingDup.empty) {
      return NextResponse.json(
        {
          error:
            "A Kirtan track with the same title, artist, and audio source already exists.",
          existingId: existingDup.docs[0].id,
        },
        { status: 409 }
      );
    }

    const classification = await classifyKirtanTrack({
      title: finalTitle,
      fileName: fileName || `${finalTitle}.mp3`,
      artist: rawRagi,
    });

    const id = `kirtan-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const now = Timestamp.now();
    const actorName = auth.user?.email || auth.user?.id || "Founder";

    const record = {
      title: finalTitle,
      gurmukhi_title: rawGurmukhi || classification.gurmukhiText || null,
      artist: rawRagi.slice(0, 120),
      source_kind: sourceKind,
      audio_url: publicUrl,
      storage_path: storagePath,
      file_name: fileName,
      mime_type: mimeType,
      file_size_bytes: fileSizeBytes,
      duration_seconds: null,
      playlist: rawPlaylist ? rawPlaylist.slice(0, 80) : null,
      status: "published" as const,
      shabad_id: classification.shabadId,
      shabad_title: classification.shabadTitle,
      gurmukhi_text: classification.gurmukhiText,
      ang: classification.ang,
      prescribed_raag: classification.prescribedRaag,
      performed_raag: rawRaag || classification.performedRaagHint || null,
      writer: classification.writer,
      scripture_source: classification.scriptureSource,
      is_multi_shabad: classification.isMultiShabad,
      match_confidence: classification.confidence,
      match_evidence: classification.evidence,
      match_candidates: classification.candidates,
      manually_confirmed: false,
      rights_confirmed: true,
      fingerprint,
      uploaded_by_uid: auth.user?.id || null,
      uploaded_by_name: actorName,
      created_at: now,
      updated_at: now,
    };

    const ref = db.collection("kirtan_tracks").doc(id);
    const batch = db.batch();
    batch.set(ref, record);
    addCacheEpochBumpToBatch(db, batch, "kirtan");
    await batch.commit();

    const verifiedSnap = await ref.get();
    if (!verifiedSnap.exists) {
      return NextResponse.json(
        {
          error:
            "Upload reached storage, but catalogue persistence verification failed. Please retry.",
        },
        { status: 503 }
      );
    }

    clearLocalPublicContentCache("kirtan");
    await writeServerModerationLog({
      action: "kirtan_track_uploaded",
      targetType: "kirtan_tracks",
      targetId: id,
      reason: `Uploaded "${finalTitle}" by ${rawRagi} (${classification.confidence} BaniDB match)`,
      moderatorUid: auth.user?.id || "header-admin",
      moderatorName: actorName,
      moderatorRole: auth.role || "founder",
      reversible: true,
    });

    return NextResponse.json(
      {
        ok: true,
        bucket: bucketName,
        url: publicUrl,
        publicUrl,
        track: {
          id,
          ...record,
          created_at: now.toDate().toISOString(),
          updated_at: now.toDate().toISOString(),
        },
        classification,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Failed to save Kirtan track to catalogue: ${err.message}`
            : "Failed to save Kirtan track to catalogue.",
      },
      { status: 503 }
    );
  }
}
