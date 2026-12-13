import { getSafeAdminDb, getAdminStorage } from "@/lib/firebase/admin";
import {
  addCacheEpochBumpToBatch,
  clearLocalPublicContentCache,
} from "@/lib/public-content-cache";
import { resolveManagedStoragePath } from "@/lib/storage-safety";

/**
 * Unified recycle bin for content that lives outside the visual CMS state
 * (articles and images). Pages and navigation are recycled inside the CMS
 * document itself (lib/cms-pages.ts). Kirtan tracks and library works keep
 * their own hide -> confirmed-delete lifecycle and are listed read-only.
 */
export const RECYCLE_COLLECTION = "recycle_bin";
export const RECYCLE_STORAGE_PREFIX = "recycle-bin/";
export const PURGE_CONFIRMATION = "DELETE-FOREVER";
const MANAGED_IMAGE_PREFIXES = ["site-media/", "sikhstacks/"] as const;

export type RecycleKind = "article" | "image";

export interface RecycleEntry {
  id: string;
  kind: RecycleKind;
  title: string;
  deletedAt: number;
  deletedBy: string;
  /** Article: full document snapshot. Image: unused. */
  snapshot?: Record<string, unknown>;
  slug?: string;
  /** Image: original and recycled object paths. */
  originalPath?: string;
  recycledPath?: string;
  /**
   * Image operations are two-step (Storage + Firestore), so every one is first
   * written down as a durable record. A crash or error between the steps leaves
   * a record that reconcileRecycleOps() finishes or safely rolls back.
   *  - "pending":   about to move original -> recycle area
   *  - "recycled":  fully done (the normal resting state)
   *  - "restoring": about to move recycle area -> original
   *  - "purging":   about to delete the recycled object for good
   */
  state?: "pending" | "recycled" | "restoring" | "purging";
}

const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;
export function isSafeRecycleId(id: unknown): id is string {
  return typeof id === "string" && SAFE_ID.test(id);
}

function rid(prefix: string, seed: string) {
  const clean = seed.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 60) || "item";
  return `${prefix}_${clean}_${Date.now().toString(36)}`;
}

/** Build the recycle snapshot written in the same batch as an article delete. */
export function articleRecycleEntry(
  article: { id: string; slug?: string; title?: string } & Record<string, unknown>,
  deletedBy: string,
  nowMs = Date.now()
): RecycleEntry {
  return {
    id: `article_${article.id.replace(/[^A-Za-z0-9_-]/g, "")}_${nowMs.toString(36)}`,
    kind: "article",
    title: String(article.title || article.slug || article.id).slice(0, 200),
    deletedAt: nowMs,
    deletedBy,
    slug: article.slug,
    snapshot: JSON.parse(JSON.stringify(article)),
  };
}

export async function listRecycleEntries(): Promise<RecycleEntry[]> {
  const { db } = getSafeAdminDb();
  if (!db) return [];
  const snap = await db
    .collection(RECYCLE_COLLECTION)
    .orderBy("deletedAt", "desc")
    .limit(200)
    .get();
  return snap.docs.map((d: { id: string; data: () => unknown }) => ({
    ...(d.data() as RecycleEntry),
    id: d.id,
  }));
}

/**
 * True when a live article, or another article in the bin, still uses this
 * Storage OBJECT as its cover. Comparison is by canonical object path, never by
 * URL text: the same object has many URLs (token or no token, firebasestorage
 * vs storage.googleapis.com vs bucket-subdomain, encoded or plain slashes).
 * Founder-only and rare, so a bounded scan is acceptable.
 */
async function coverStillInUse(
  db: FirebaseFirestore.Firestore,
  url: unknown,
  ignoreEntryId?: string
): Promise<boolean> {
  const bucketName = getAdminStorage().bucket().name;
  const target = resolveManagedStoragePath(url, bucketName);
  if (!target) {
    // Not a managed object: exact-text comparison is the best available.
    if (typeof url !== "string" || !url) return false;
    const live = await db.collection("articles").where("cover_image_url", "==", url).limit(1).get();
    return !live.empty;
  }
  const same = (candidate: unknown) => resolveManagedStoragePath(candidate, bucketName) === target;
  const live = await db.collection("articles").limit(5000).get();
  if (live.docs.some((d: { data: () => Record<string, unknown> }) => same(d.data().cover_image_url))) return true;
  const bin = await db.collection(RECYCLE_COLLECTION).where("kind", "==", "article").limit(500).get();
  return bin.docs.some(
    (d: { id: string; data: () => unknown }) =>
      d.id !== ignoreEntryId && same((d.data() as RecycleEntry).snapshot?.cover_image_url)
  );
}

async function objectExists(path: string): Promise<boolean> {
  const [e] = await getAdminStorage().bucket().file(path).exists();
  return Boolean(e);
}

/**
 * Finishes (or safely rolls back) image operations that were interrupted.
 * Safe to run any number of times, and from several requests at once: each
 * step checks where the object really is before acting.
 */
export async function reconcileRecycleOps(): Promise<{ fixed: number; failed: number }> {
  const { db } = getSafeAdminDb();
  if (!db) return { fixed: 0, failed: 0 };
  const snap = await db.collection(RECYCLE_COLLECTION).where("kind", "==", "image").limit(200).get();
  let fixed = 0;
  let failed = 0;
  const bucket = getAdminStorage().bucket();
  for (const d of snap.docs) {
    const e = { ...(d.data() as RecycleEntry), id: d.id };
    const state = e.state ?? "recycled";
    if (state === "recycled" || !e.originalPath || !e.recycledPath) continue;
    try {
      const atOriginal = await objectExists(e.originalPath);
      const atBin = await objectExists(e.recycledPath);
      if (state === "pending") {
        if (atBin) await d.ref.set({ ...e, state: "recycled" });
        else if (atOriginal) {
          await bucket.file(e.originalPath).move(e.recycledPath);
          await d.ref.set({ ...e, state: "recycled" });
        } else await d.ref.delete(); // object gone entirely: nothing to track
      } else if (state === "restoring") {
        if (atBin && !atOriginal) await bucket.file(e.recycledPath).move(e.originalPath);
        if (atOriginal || atBin) {
          if (atBin && atOriginal) {
            // Both exist: never overwrite. Keep the bin copy and tell the Founder.
            await d.ref.set({ ...e, state: "recycled" });
            failed++;
            continue;
          }
          await d.ref.delete();
        } else await d.ref.delete();
      } else if (state === "purging") {
        await bucket.file(e.recycledPath).delete({ ignoreNotFound: true });
        await d.ref.delete();
      }
      fixed++;
    } catch {
      failed++;
    }
  }
  return { fixed, failed };
}

/**
 * Move a managed image into the recycle area (never deletes it).
 * Idempotent: asking again for the same image resumes the earlier operation.
 */
export async function recycleImage(
  rawUrl: string,
  deletedBy: string
): Promise<{ ok: boolean; error?: string; id?: string }> {
  const { db } = getSafeAdminDb();
  if (!db) return { ok: false, error: "unavailable" };
  try {
    const bucket = getAdminStorage().bucket();
    const path = resolveManagedStoragePath(rawUrl, bucket.name);
    if (!path || !MANAGED_IMAGE_PREFIXES.some((p) => path.startsWith(p))) {
      return { ok: false, error: "not-managed" };
    }
    if (await coverStillInUse(db, rawUrl)) return { ok: false, error: "in-use" };
    // Resume an earlier attempt for this very image instead of starting another.
    const prior = await db.collection(RECYCLE_COLLECTION).where("originalPath", "==", path).limit(5).get();
    let entry: RecycleEntry | null = null;
    for (const d of prior.docs) {
      const e = { ...(d.data() as RecycleEntry), id: d.id };
      if ((e.state ?? "recycled") === "pending") entry = e;
      else if ((e.state ?? "recycled") === "recycled") return { ok: true, id: e.id };
    }
    if (!entry) {
      if (!(await objectExists(path))) return { ok: false, error: "missing" };
      const id = rid("image", path.split("/").pop() || "image");
      entry = {
        id,
        kind: "image",
        title: path.split("/").pop() || path,
        deletedAt: Date.now(),
        deletedBy,
        originalPath: path,
        recycledPath: `${RECYCLE_STORAGE_PREFIX}${id}/${path.split("/").pop()}`,
        state: "pending",
      };
      // 1) write the intent down first...
      await db.collection(RECYCLE_COLLECTION).doc(id).set(entry);
    }
    // 2) ...then move the object, 3) then mark complete. Any failure leaves a
    // "pending" record that reconcileRecycleOps() finishes safely.
    const dest = entry.recycledPath!;
    if (!(await objectExists(dest)) && (await objectExists(path))) {
      await bucket.file(path).move(dest);
    }
    await db.collection(RECYCLE_COLLECTION).doc(entry.id).set({ ...entry, state: "recycled" });
    return { ok: true, id: entry.id };
  } catch {
    return { ok: false, error: "incomplete-will-retry" };
  }
}

export type RestoreResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

export async function restoreRecycled(id: string): Promise<RestoreResult> {
  const { db } = getSafeAdminDb();
  if (!db) return { ok: false, status: 503, error: "unavailable" };
  const ref = db.collection(RECYCLE_COLLECTION).doc(id);
  const doc = await ref.get();
  if (!doc.exists) return { ok: false, status: 404, error: "not-found" };
  const entry = doc.data() as RecycleEntry;
  try {
    if (entry.kind === "article" && entry.snapshot) {
      const articleId = String(entry.snapshot.id || "");
      if (!isSafeRecycleId(articleId)) return { ok: false, status: 400, error: "bad-snapshot" };
      const slug = typeof entry.slug === "string" ? entry.slug : "";
      if (slug) {
        const owner = await db.collection("article_slugs").doc(slug).get();
        if (owner.exists) {
          return { ok: false, status: 409, error: "slug-in-use" };
        }
      }
      const existing = await db.collection("articles").doc(articleId).get();
      if (existing.exists) return { ok: false, status: 409, error: "id-in-use" };
      const batch = db.batch();
      batch.set(db.collection("articles").doc(articleId), entry.snapshot);
      if (slug) batch.set(db.collection("article_slugs").doc(slug), { articleId });
      batch.delete(ref);
      addCacheEpochBumpToBatch(db, batch, "articles", "comments_counts");
      await batch.commit();
      clearLocalPublicContentCache("articles", "comments_counts");
      return { ok: true };
    }
    if (entry.kind === "image" && entry.originalPath && entry.recycledPath) {
      if (
        !MANAGED_IMAGE_PREFIXES.some((p) => entry.originalPath!.startsWith(p)) ||
        !entry.recycledPath.startsWith(RECYCLE_STORAGE_PREFIX)
      ) {
        return { ok: false, status: 400, error: "bad-entry" };
      }
      if ((entry.state ?? "recycled") !== "recycled") {
        await reconcileRecycleOps();
        const again = await ref.get();
        if (!again.exists) return { ok: true }; // reconciliation finished the job
        if (((again.data() as RecycleEntry).state ?? "recycled") !== "recycled") {
          return { ok: false, status: 409, error: "busy-retry" };
        }
      }
      if (await objectExists(entry.originalPath)) return { ok: false, status: 409, error: "path-in-use" };
      // Record the intent, move, then drop the record. Interrupted? reconcile finishes it.
      await ref.set({ ...entry, state: "restoring" });
      await getAdminStorage().bucket().file(entry.recycledPath).move(entry.originalPath);
      await ref.delete();
      return { ok: true };
    }
    return { ok: false, status: 400, error: "unsupported" };
  } catch {
    return { ok: false, status: 500, error: "error" };
  }
}

export async function purgeRecycled(id: string): Promise<RestoreResult> {
  const { db } = getSafeAdminDb();
  if (!db) return { ok: false, status: 503, error: "unavailable" };
  const ref = db.collection(RECYCLE_COLLECTION).doc(id);
  const doc = await ref.get();
  if (!doc.exists) return { ok: false, status: 404, error: "not-found" };
  const entry = doc.data() as RecycleEntry;
  try {
    if (entry.kind === "image" && entry.recycledPath?.startsWith(RECYCLE_STORAGE_PREFIX)) {
      // Intent first, so an interruption between the two steps is finished later.
      await ref.set({ ...entry, state: "purging" });
      await getAdminStorage()
        .bucket()
        .file(entry.recycledPath)
        .delete({ ignoreNotFound: true });
    }
    if (entry.kind === "article") {
      // The cover image was left in place on delete; remove it with the article.
      const cover = entry.snapshot?.cover_image_url;
      const bucket = getAdminStorage().bucket();
      const path = resolveManagedStoragePath(cover, bucket.name);
      if (
        path &&
        MANAGED_IMAGE_PREFIXES.some((p) => path.startsWith(p)) &&
        !(await coverStillInUse(db, cover, id))
      ) {
        await bucket.file(path).delete({ ignoreNotFound: true });
      }
    }
    await ref.delete();
    return { ok: true };
  } catch {
    return { ok: false, status: 500, error: "error" };
  }
}
