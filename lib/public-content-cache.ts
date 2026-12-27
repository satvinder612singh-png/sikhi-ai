import { FieldValue } from "firebase-admin/firestore";
import { BoundedTtlCache } from "@/lib/bounded-cache";
import { getSafeAdminDb } from "@/lib/firebase/admin";

/**
 * Bounded server-side cache strictly for PUBLIC, PUBLISHED-ONLY responses.
 * Never store private messages, drafts, authenticated user data, or personal AI responses here.
 *
 * Cross-instance consistency (zero paid infrastructure):
 * - For mutable community scopes (`articles`, `sikhinterest`, `sources`, `comments_counts`),
 *   mutations atomically increment an epoch counter in `site_state/public_cache_epochs`.
 * - Reads compare the 1-doc epoch against the cached entry's epoch, ensuring
 *   deleted, unpublished, or moderated content disappears IMMEDIATELY across ALL
 *   Cloud Run instances (0-second stale window) while avoiding 50-100 doc scans on hits.
 * - Immutable Gurbani scripture (`banidb`) uses direct bounded TTL caching.
 */

export type PublicCacheScope =
  | "articles"
  | "papers"
  | "sikhinterest"
  | "sources"
  | "directory"
  | "comments_counts"
  | "qna"
  | "library"
  | "appearance"
  | "visual_cms"
  | "kirtan"
  | "banidb"
  | "universal_search";

const EPOCH_DOC_ID = "public_cache_epochs";

interface EpochWrappedEntry<T> {
  epoch: number;
  value: T;
}

const publicCache = new BoundedTtlCache<unknown>({
  maxEntries: 120,
  defaultTtlMs: 60_000,
});

export function getPublicCached<T>(scope: PublicCacheScope, key: string): T | undefined {
  return publicCache.get(`${scope}:${key}`) as T | undefined;
}

export function setPublicCached<T>(
  scope: PublicCacheScope,
  key: string,
  value: T,
  ttlMs?: number
): void {
  publicCache.set(`${scope}:${key}`, value, ttlMs);
}

/**
 * Reads the current cross-instance cache epoch for a mutable community scope
 * (1 tiny Firestore document read; returns null if Firestore is unavailable).
 */
export async function readPublicCacheEpoch(
  scope: PublicCacheScope
): Promise<number | null> {
  const { db } = getSafeAdminDb();
  if (!db) return null;
  try {
    const snap = await db.collection("site_state").doc(EPOCH_DOC_ID).get();
    if (!snap.exists) return 0;
    return Number(snap.data()?.[scope] ?? 0);
  } catch {
    return null;
  }
}

/**
 * Cross-instance-safe cache read for mutable community content.
 * Returns cached value ONLY if Firestore's live epoch matches the cached entry's epoch.
 */
export async function getEpochValidatedPublicCache<T>(
  scope: PublicCacheScope,
  key: string
): Promise<{ hit: T | undefined; epoch: number | null }> {
  const epoch = await readPublicCacheEpoch(scope);
  if (epoch === null) {
    // If we cannot verify the live epoch, prioritize freshness/removal over caching
    return { hit: undefined, epoch: null };
  }
  const entry = publicCache.get(`${scope}:${key}`) as
    | EpochWrappedEntry<T>
    | undefined;
  if (entry && entry.epoch === epoch) {
    return { hit: entry.value, epoch };
  }
  return { hit: undefined, epoch };
}

export function setEpochValidatedPublicCache<T>(
  scope: PublicCacheScope,
  key: string,
  value: T,
  epoch: number | null,
  ttlMs = 60_000
): void {
  if (epoch === null) return;
  publicCache.set(`${scope}:${key}`, { epoch, value } satisfies EpochWrappedEntry<T>, ttlMs);
}

/**
 * Adds an atomic epoch increment into an existing Firestore WriteBatch so the
 * content mutation and cross-instance cache invalidation commit together.
 */
export function addCacheEpochBumpToBatch(
  db: FirebaseFirestore.Firestore,
  batch: FirebaseFirestore.WriteBatch,
  ...scopes: PublicCacheScope[]
): void {
  if (scopes.length === 0) return;
  const patch: Record<string, unknown> = {
    updated_at: FieldValue.serverTimestamp(),
  };
  for (const scope of scopes) {
    patch[scope] = FieldValue.increment(1);
  }
  batch.set(db.collection("site_state").doc(EPOCH_DOC_ID), patch, {
    merge: true,
  });
}

/**
 * Clears local in-memory cache entries for the specified scopes.
 * Pair with `addCacheEpochBumpToBatch` after committing an atomic WriteBatch.
 */
export function clearLocalPublicContentCache(
  ...scopes: PublicCacheScope[]
): number {
  let total = 0;
  for (const scope of scopes) {
    total += publicCache.deleteByPrefix(`${scope}:`);
  }
  return total;
}

/**
 * Immediately clears local memory cache AND atomically bumps the shared Firestore
 * epoch counter so every other Cloud Run instance invalidates on its next request.
 */
export async function invalidatePublicContentCache(
  ...scopes: PublicCacheScope[]
): Promise<number> {
  const total = clearLocalPublicContentCache(...scopes);

  const { db } = getSafeAdminDb();
  if (db && scopes.length > 0) {
    try {
      const patch: Record<string, unknown> = {
        updated_at: FieldValue.serverTimestamp(),
      };
      for (const scope of scopes) {
        patch[scope] = FieldValue.increment(1);
      }
      await db.collection("site_state").doc(EPOCH_DOC_ID).set(patch, { merge: true });
    } catch {
      // Non-fatal; local cache already cleared
    }
  }

  return total;
}

export function clearAllPublicContentCache(): void {
  publicCache.clear();
}

export function getPublicCacheStats() {
  return publicCache.stats();
}
