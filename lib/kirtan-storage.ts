import crypto from "node:crypto";
import { getDownloadURL, getStorage } from "firebase-admin/storage";
import { getFirebaseAdminApp } from "@/lib/firebase/admin";

export const KIRTAN_MAX_FILE_BYTES =
  Math.max(5, Number(process.env.KIRTAN_MAX_FILE_MB || 80)) * 1024 * 1024;
export const KIRTAN_MAX_BATCH_BYTES =
  Math.max(20, Number(process.env.KIRTAN_MAX_BATCH_MB || 250)) * 1024 * 1024;
export const KIRTAN_SERVER_PROXY_MAX_BYTES =
  Math.max(5, Number(process.env.KIRTAN_SERVER_PROXY_MAX_MB || 28)) * 1024 * 1024;

export const ALLOWED_AUDIO_EXTS = new Set([
  "mp3",
  "m4a",
  "wav",
  "ogg",
  "flac",
  "aac",
  "webm",
]);

export const EXT_TO_MIME: Record<string, string> = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  ogg: "audio/ogg",
  flac: "audio/flac",
  aac: "audio/aac",
  webm: "audio/webm",
};

export function sanitizeAudioSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/\.[^/.]+$/, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64) || "kirtan-shabad"
  );
}

/**
 * Verifies actual leading bytes match a supported audio container signature
 * (prevents renamed executables, HTML, or text files from masquerading as audio).
 */
export function hasValidAudioMagicBytes(head: Buffer): boolean {
  if (!head || head.length < 4) return false;
  // MP3 with ID3v2 tag ("ID3")
  if (head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33) return true;
  // MP3 / ADTS AAC frame sync (0xFF followed by 0xE0..0xFF)
  if (head[0] === 0xff && (head[1] & 0xe0) === 0xe0) return true;
  // WAV / RIFF ("RIFF")
  if (
    head[0] === 0x52 &&
    head[1] === 0x49 &&
    head[2] === 0x46 &&
    head[3] === 0x46
  ) {
    return true;
  }
  // OGG ("OggS")
  if (
    head[0] === 0x4f &&
    head[1] === 0x67 &&
    head[2] === 0x67 &&
    head[3] === 0x53
  ) {
    return true;
  }
  // FLAC ("fLaC")
  if (
    head[0] === 0x66 &&
    head[1] === 0x4c &&
    head[2] === 0x61 &&
    head[3] === 0x43
  ) {
    return true;
  }
  // WebM / Matroska EBML header (0x1A 0x45 0xDF 0xA3)
  if (
    head[0] === 0x1a &&
    head[1] === 0x45 &&
    head[2] === 0xdf &&
    head[3] === 0xa3
  ) {
    return true;
  }
  // M4A / MP4 ISO Base Media ("ftyp" at offset 4)
  if (
    head.length >= 8 &&
    head[4] === 0x66 &&
    head[5] === 0x74 &&
    head[6] === 0x79 &&
    head[7] === 0x70
  ) {
    return true;
  }
  return false;
}

export function getKirtanStorageBucket() {
  const configuredBucket = (
    process.env.FIREBASE_STORAGE_BUCKET ||
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
    ""
  ).trim();
  const storage = getStorage(getFirebaseAdminApp());
  return configuredBucket && !configuredBucket.startsWith("REPLACE_WITH_")
    ? storage.bucket(configuredBucket)
    : storage.bucket();
}

export function computeBufferSha256(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

async function buildPublicDownloadUrl(
  bucketName: string,
  storagePath: string,
  downloadToken: string
): Promise<string> {
  const emuHost = (process.env.FIREBASE_STORAGE_EMULATOR_HOST || "").trim();
  const encodedPath = encodeURIComponent(storagePath);
  if (emuHost) {
    return `http://${emuHost}/v0/b/${bucketName}/o/${encodedPath}?alt=media&token=${downloadToken}`;
  }
  try {
    const bucket = getKirtanStorageBucket();
    return await getDownloadURL(bucket.file(storagePath));
  } catch {
    return `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodedPath}?alt=media&token=${downloadToken}`;
  }
}

export interface VerifiedStagedAudio {
  stagingPath: string;
  actualSizeBytes: number;
  contentType: string;
  ext: string;
  contentSha256: string;
  ownerUid: string | null;
}

/**
 * Validates a private `/kirtan-staging/{uid}/{file}` object server-side:
 * checks path safety, ownership, existence, actual size, MIME, magic bytes,
 * and computes the authoritative server-side SHA-256 content hash.
 */
export async function verifyStagedKirtanObject(
  stagingPath: string,
  expectedOwnerUid: string
): Promise<VerifiedStagedAudio> {
  const normalized = stagingPath.trim().replace(/^\/+/, "");
  if (
    !normalized.startsWith(`kirtan-staging/${expectedOwnerUid}/`) ||
    normalized.includes("..")
  ) {
    throw new Error("Invalid or unauthorized staging path.");
  }

  const bucket = getKirtanStorageBucket();
  const stagedFile = bucket.file(normalized);
  const [exists] = await stagedFile.exists();
  if (!exists) {
    throw new Error("Staged audio file was not found in storage. Please re-upload.");
  }

  const [meta] = await stagedFile.getMetadata();
  const actualSizeBytes = Number(meta.size || 0);
  if (!Number.isFinite(actualSizeBytes) || actualSizeBytes <= 0) {
    throw new Error("Staged audio file is empty.");
  }
  if (actualSizeBytes > KIRTAN_MAX_FILE_BYTES) {
    throw new Error(
      `Staged audio file (${(actualSizeBytes / (1024 * 1024)).toFixed(1)} MB) exceeds the ${Math.round(KIRTAN_MAX_FILE_BYTES / (1024 * 1024))} MB limit.`
    );
  }

  const customMeta = (meta.metadata || {}) as Record<string, string | undefined>;
  const ownerUid = customMeta.ownerUid || null;
  if (ownerUid !== expectedOwnerUid) {
    throw new Error("Staging object ownership mismatch.");
  }

  const extMatch = normalized.match(/\.([a-z0-9]+)$/i);
  const ext = extMatch ? extMatch[1].toLowerCase() : "";
  const contentType = String(meta.contentType || EXT_TO_MIME[ext] || "");
  if (!ALLOWED_AUDIO_EXTS.has(ext) && !contentType.startsWith("audio/")) {
    throw new Error("Unsupported staged audio file format.");
  }

  // Stream staged file to verify magic bytes & compute authoritative SHA-256
  const { contentSha256, headerBuf } = await new Promise<{
    contentSha256: string;
    headerBuf: Buffer;
  }>((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    let head = Buffer.alloc(0);
    const stream = stagedFile.createReadStream();
    stream.on("data", (chunk: Buffer) => {
      if (head.length < 16) {
        head = Buffer.concat([head, chunk.subarray(0, 16 - head.length)]);
      }
      hash.update(chunk);
    });
    stream.on("error", reject);
    stream.on("end", () => {
      resolve({ contentSha256: hash.digest("hex"), headerBuf: head });
    });
  });

  if (!hasValidAudioMagicBytes(headerBuf)) {
    // Immediately delete spoofed/corrupt staging file
    await stagedFile.delete({ ignoreNotFound: true }).catch(() => {});
    throw new Error(
      "File content does not match a valid audio format (MP3, M4A, WAV, OGG, FLAC, AAC, or WebM)."
    );
  }

  return {
    stagingPath: normalized,
    actualSizeBytes,
    contentType: contentType || EXT_TO_MIME[ext] || "audio/mpeg",
    ext: ALLOWED_AUDIO_EXTS.has(ext) ? ext : "mp3",
    contentSha256,
    ownerUid,
  };
}

/**
 * Promotes a verified private staged file into `/kirtan-audio/{id}-{slug}.{ext}`
 * with a fresh download token and bounded cache-control header.
 */
export async function promoteStagedKirtanObject(params: {
  stagingPath: string;
  trackId: string;
  slug: string;
  ext: string;
  contentType: string;
  objectId?: string;
  hidden?: boolean;
}): Promise<{ publicPath: string; publicUrl: string; downloadToken: string }> {
  const bucket = getKirtanStorageBucket();
  const srcFile = bucket.file(params.stagingPath);
  const folder = params.hidden ? "kirtan-hidden" : "kirtan-audio";
  const publicPath = `${folder}/${params.objectId || params.trackId}-${params.slug}.${params.ext}`;
  const dstFile = bucket.file(publicPath);
  const downloadToken = crypto.randomUUID();

  try {
    await srcFile.copy(dstFile, {
      contentType: params.contentType,
      cacheControl: params.hidden ? "no-store" : "public, max-age=0, must-revalidate",
      metadata: {
        firebaseStorageDownloadTokens: params.hidden ? "" : downloadToken,
        trackId: params.trackId,
      },
    });
  } catch (error) {
    await deleteStorageObjectQuietly(publicPath);
    throw error;
  }

  const publicUrl = params.hidden ? "" : await buildPublicDownloadUrl(
    bucket.name,
    publicPath,
    downloadToken
  );
  return { publicPath, publicUrl, downloadToken };
}

export async function deleteStorageObjectQuietly(storagePath: string): Promise<void> {
  if (!storagePath) return;
  try {
    const bucket = getKirtanStorageBucket();
    await bucket.file(storagePath).delete({ ignoreNotFound: true });
  } catch {
    // best effort cleanup
  }
}

/**
 * Moves a published managed Kirtan file from `/kirtan-audio/{file}` into
 * private `/kirtan-hidden/{file}`, stripping download tokens so the previous
 * Learn Sikhi Storage URL can no longer serve the file.
 */
export async function hideManagedKirtanObject(
  currentPublicPath: string,
  originalHiddenPath?: string
): Promise<{ hiddenPath: string } | null> {
  const normalized = currentPublicPath.trim().replace(/^\/+/, "");
  if (!normalized.startsWith("kirtan-audio/")) return null;
  const filePart = normalized.slice("kirtan-audio/".length);
  if (!filePart || filePart.includes("..")) return null;

  const bucket = getKirtanStorageBucket();
  const srcFile = bucket.file(normalized);
  const [exists] = await srcFile.exists();
  if (!exists) return null;

  const hiddenPath = originalHiddenPath || `kirtan-hidden/${filePart}`;
  const dstFile = bucket.file(hiddenPath);
  const [srcMeta] = await srcFile.getMetadata();

  try {
    await srcFile.copy(dstFile);
    await dstFile.setMetadata({
      contentType: srcMeta.contentType || "audio/mpeg",
      cacheControl: "no-store",
      metadata: {
        firebaseStorageDownloadTokens: "",
        hiddenAt: new Date().toISOString(),
      },
    });
    await srcFile.delete({ ignoreNotFound: true });
  } catch (error) {
    await deleteStorageObjectQuietly(hiddenPath);
    throw error;
  }
  return { hiddenPath };
}

/**
 * Restores a hidden managed Kirtan file from `/kirtan-hidden/{file}` back to
 * `/kirtan-audio/{file}` with a brand-new download token.
 */
export async function restoreManagedKirtanObject(
  currentHiddenPath: string,
  rollback?: { publicPath: string; downloadToken?: string }
): Promise<{ publicPath: string; publicUrl: string } | null> {
  const normalized = currentHiddenPath.trim().replace(/^\/+/, "");
  if (!normalized.startsWith("kirtan-hidden/")) return null;
  const filePart = normalized.slice("kirtan-hidden/".length);
  if (!filePart || filePart.includes("..")) return null;

  const bucket = getKirtanStorageBucket();
  const srcFile = bucket.file(normalized);
  const [exists] = await srcFile.exists();
  if (!exists) return null;

  const extension = filePart.match(/\.[a-z0-9]+$/i)?.[0] || ".mp3";
  const publicPath = rollback?.publicPath || `kirtan-audio/${crypto.randomUUID()}${extension}`;
  const dstFile = bucket.file(publicPath);
  const [srcMeta] = await srcFile.getMetadata();
  const freshToken = rollback?.downloadToken || crypto.randomUUID();

  try {
    await srcFile.copy(dstFile);
    await dstFile.setMetadata({
      contentType: srcMeta.contentType || "audio/mpeg",
      cacheControl: "public, max-age=0, must-revalidate",
      metadata: {
        firebaseStorageDownloadTokens: freshToken,
      },
    });
    await srcFile.delete({ ignoreNotFound: true });
  } catch (error) {
    await deleteStorageObjectQuietly(publicPath);
    throw error;
  }

  const publicUrl = await buildPublicDownloadUrl(
    bucket.name,
    publicPath,
    freshToken
  );
  return { publicPath, publicUrl };
}

/**
 * On-demand cleanup of orphaned/abandoned files under `/kirtan-staging/**`.
 * Requires zero scheduled jobs or extra GCP services.
 */
export async function cleanupOrphanedKirtanStaging(
  maxAgeMs = 60 * 60 * 1000
): Promise<{ deletedCount: number; reclaimedBytes: number }> {
  const bucket = getKirtanStorageBucket();
  const [files] = await bucket.getFiles({ prefix: "kirtan-staging/" });
  const cutoff = Date.now() - Math.max(0, maxAgeMs);
  let deletedCount = 0;
  let reclaimedBytes = 0;

  for (const f of files) {
    const [meta] = await f.getMetadata().catch(() => [null]);
    const updatedMs = meta?.updated ? Date.parse(String(meta.updated)) : 0;
    if (maxAgeMs === 0 || (updatedMs > 0 && updatedMs < cutoff)) {
      const sz = Number(meta?.size || 0);
      await f.delete({ ignoreNotFound: true }).catch(() => {});
      deletedCount += 1;
      if (Number.isFinite(sz) && sz > 0) reclaimedBytes += sz;
    }
  }
  return { deletedCount, reclaimedBytes };
}
