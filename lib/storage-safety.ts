import { getAdminStorage } from "@/lib/firebase/admin";

/**
 * Safe handling of user-supplied image URLs and Cloud Storage object deletion.
 *
 * Why this exists: article cover images and community post images are plain URL
 * strings supplied by users. Older code extracted an object path from ANY url
 * (`/o/<path>` or `storage.googleapis.com/<anything>/<path>`) and deleted it from
 * the project bucket with Admin credentials, so an author could point a URL at
 * e.g. `kirtan-hidden/...` or `library/...` and have the server delete it.
 *
 * Rules enforced here:
 *  1. The URL must point at THIS project's bucket (not just look like one).
 *  2. The object must live under a user-upload prefix (never kirtan-*, library*,
 *     avatars of others, etc.).
 *  3. The requester must own the object (uploader uid recorded in object metadata
 *     or encoded in the path), unless a moderator/Founder is acting.
 *  4. No path traversal / control characters.
 * Original Google Drive files are never touched by any code in this module.
 */

/** Prefixes under which ordinary user uploads live and may be cleaned up. */
export const USER_DELETABLE_PREFIXES = ["site-media/", "sikhstacks/"] as const;

const MAX_URL_LENGTH = 1000;

/**
 * Validates a user-supplied image URL for storage in a document. Accepts
 * http(s) URLs and root-relative paths only. Returns null for anything else
 * (javascript:, data:, file:, protocol-relative, etc.).
 */
export function sanitizeImageUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//") || trimmed.includes("\\") || trimmed.includes("..")) {
      return null;
    }
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString().slice(0, MAX_URL_LENGTH);
  } catch {
    return null;
  }
}

/**
 * Resolves a URL to a Storage object path ONLY if it points at `bucketName` and
 * sits under a user-deletable prefix. Pure function (no I/O) so it can be unit
 * tested exhaustively.
 */
export function resolveManagedStoragePath(
  rawUrl: unknown,
  bucketName: string
): string | null {
  if (typeof rawUrl !== "string" || !bucketName) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2000) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;

  const host = parsed.hostname.toLowerCase();
  let encodedObjectPath: string | null = null;

  if (host === "firebasestorage.googleapis.com") {
    // /v0/b/<bucket>/o/<url-encoded object path>
    const m = parsed.pathname.match(/^\/v0\/b\/([^/]+)\/o\/(.+)$/);
    if (m && m[1] === bucketName) encodedObjectPath = m[2];
  } else if (host === "storage.googleapis.com") {
    // /<bucket>/<object path>
    const m = parsed.pathname.match(/^\/([^/]+)\/(.+)$/);
    if (m && m[1] === bucketName) encodedObjectPath = m[2];
  } else if (host === `${bucketName.toLowerCase()}.storage.googleapis.com`) {
    const m = parsed.pathname.match(/^\/(.+)$/);
    if (m) encodedObjectPath = m[1];
  }
  if (!encodedObjectPath) return null;

  let objectPath: string;
  try {
    objectPath = decodeURIComponent(encodedObjectPath);
  } catch {
    return null;
  }

  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(objectPath)) return null;
  if (objectPath.startsWith("/") || objectPath.endsWith("/")) return null;
  const segments = objectPath.split("/");
  if (segments.some((seg) => seg === "" || seg === "." || seg === "..")) return null;
  if (!USER_DELETABLE_PREFIXES.some((p) => objectPath.startsWith(p))) return null;
  return objectPath;
}

/** For `sikhstacks/<uid>/<file>` the owner is encoded in the path itself. */
export function pathEncodedOwnerUid(objectPath: string): string | null {
  const m = objectPath.match(/^sikhstacks\/([^/]+)\/[^/]+$/);
  return m ? m[1] : null;
}

export interface ImageDeleteActor {
  /** Firebase uid of the authenticated requester (null if none). */
  uid: string | null;
  /** True for a verified Founder/moderator acting on someone else's content. */
  privileged: boolean;
}

export type ImageDeleteResult =
  | { deleted: true; path: string }
  | { deleted: false; reason: string };

/**
 * Decides whether `actor` may delete the object. Exposed separately from the
 * I/O so tests can cover the ownership matrix without a Storage emulator.
 */
export function mayActorDeleteObject(
  objectPath: string,
  uploaderUidFromMetadata: string | null | undefined,
  actor: ImageDeleteActor
): boolean {
  if (actor.privileged) return true;
  if (!actor.uid) return false;
  const pathOwner = pathEncodedOwnerUid(objectPath);
  if (pathOwner) return pathOwner === actor.uid;
  return Boolean(uploaderUidFromMetadata) && uploaderUidFromMetadata === actor.uid;
}

/**
 * Best-effort cleanup of an image that was attached to content that is being
 * deleted. Never throws; never deletes outside the managed prefixes.
 */
export async function deleteManagedImage(
  rawUrl: unknown,
  actor: ImageDeleteActor
): Promise<ImageDeleteResult> {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    return { deleted: false, reason: "no-url" };
  }
  try {
    const bucket = getAdminStorage().bucket();
    const objectPath = resolveManagedStoragePath(rawUrl, bucket.name);
    if (!objectPath) return { deleted: false, reason: "not-managed" };

    const file = bucket.file(objectPath);
    let uploader: string | null = null;
    try {
      const [meta] = await file.getMetadata();
      const custom = (meta.metadata || {}) as Record<string, unknown>;
      uploader = typeof custom.ownerUid === "string" ? custom.ownerUid : null;
    } catch {
      // Object already gone or unreadable: nothing to delete.
      return { deleted: false, reason: "missing" };
    }
    if (!mayActorDeleteObject(objectPath, uploader, actor)) {
      return { deleted: false, reason: "not-owner" };
    }
    await file.delete({ ignoreNotFound: true });
    return { deleted: true, path: objectPath };
  } catch {
    return { deleted: false, reason: "error" };
  }
}
