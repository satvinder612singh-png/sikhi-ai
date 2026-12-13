/**
 * Policy for the guest-facing Google Drive audio proxy (`/api/kirtan-stream/[fileId]`).
 *
 * The proxy uses the server's Drive API key, so without a policy it would serve
 * ANY Drive file id (PDFs, documents, HTML) to anyone and burn bandwidth.
 * A Drive file is only streamable when ALL of these hold:
 *   1. Drive metadata says it is audio (audio/* mime, or a generic binary with an
 *      audio file extension).
 *   2. It is no larger than MAX_STREAM_BYTES.
 *   3. It is "approved": a direct child of the configured Kirtan Drive folder, OR
 *      referenced by a published Kirtan record the Founder/Sevadars registered.
 * The response Content-Type is derived from verified metadata (never copied from
 * upstream), so Drive can never cause HTML/script to be served from our origin.
 *
 * Nothing here ever writes to or deletes from Google Drive.
 */

export const MAX_STREAM_BYTES = 300 * 1024 * 1024; // 300 MiB per recording

export const VALID_DRIVE_ID_RE = /^[a-zA-Z0-9_-]{8,128}$/;

const AUDIO_EXT_TO_MIME: Record<string, string> = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  ogg: "audio/ogg",
  aac: "audio/aac",
  flac: "audio/flac",
  webm: "audio/webm",
};

export interface DriveFileMeta {
  id?: string;
  name?: string;
  mimeType?: string;
  size?: string | number;
  parents?: string[];
}

export type StreamDecision =
  | { ok: true; contentType: string }
  | { ok: false; status: 403 | 404 | 413; reason: string };

/** Resolves a safe `audio/*` Content-Type from Drive metadata, or null. */
export function resolveAudioContentType(meta: DriveFileMeta): string | null {
  const mime = (meta.mimeType || "").toLowerCase().split(";")[0].trim();
  if (/^audio\/[a-z0-9.+-]+$/.test(mime)) return mime;
  if (mime === "application/octet-stream" || mime === "video/webm" || mime === "video/mp4") {
    const ext = (meta.name || "").split(".").pop()?.toLowerCase() || "";
    if (AUDIO_EXT_TO_MIME[ext]) return AUDIO_EXT_TO_MIME[ext];
  }
  return null;
}

/** Extracts a Drive file id from a Drive/Docs share URL (pure, no deps). */
export function driveIdFromUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== "string") return null;
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    if (
      host !== "drive.google.com" &&
      host !== "docs.google.com" &&
      host !== "drive.usercontent.google.com"
    ) {
      return null;
    }
    const q = parsed.searchParams.get("id");
    if (q && VALID_DRIVE_ID_RE.test(q)) return q;
    const m = parsed.pathname.match(/\/(?:file\/d|d|open|uc)\/([a-zA-Z0-9_-]{8,128})/);
    return m?.[1] || null;
  } catch {
    return null;
  }
}

/** Also accepts our own `/api/kirtan-stream/<id>` form stored on records. */
export function driveIdFromRecordUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== "string") return null;
  const own = rawUrl.trim().match(/^\/api\/kirtan-stream\/([a-zA-Z0-9_-]{8,128})$/);
  return own ? own[1] : driveIdFromUrl(rawUrl);
}

export function decideStream(
  meta: DriveFileMeta | null,
  opts: { allowedFolderId: string; registeredIds: ReadonlySet<string>; fileId: string }
): StreamDecision {
  if (!meta) return { ok: false, status: 404, reason: "not-found" };
  const contentType = resolveAudioContentType(meta);
  if (!contentType) return { ok: false, status: 403, reason: "not-audio" };
  const size = Number(meta.size);
  if (Number.isFinite(size) && size > MAX_STREAM_BYTES) {
    return { ok: false, status: 413, reason: "too-large" };
  }
  const inFolder =
    Boolean(opts.allowedFolderId) &&
    Array.isArray(meta.parents) &&
    meta.parents.includes(opts.allowedFolderId);
  const registered = opts.registeredIds.has(opts.fileId);
  if (!inFolder && !registered) {
    return { ok: false, status: 403, reason: "not-approved" };
  }
  return { ok: true, contentType };
}

/** Only simple single byte ranges are forwarded upstream. */
export function sanitizeRangeHeader(raw: string | null): string | null {
  if (!raw) return null;
  const m = raw.trim().match(/^bytes=(\d{0,12})-(\d{0,12})$/);
  if (!m || (m[1] === "" && m[2] === "")) return null;
  return `bytes=${m[1]}-${m[2]}`;
}
