import { BoundedTtlCache } from "@/lib/bounded-cache";

/**
 * Bounded server-side cache strictly for PUBLIC, PUBLISHED-ONLY responses.
 * Never store private messages, drafts, authenticated user data, or personal AI responses here.
 *
 * Mutations (create/update/delete/unpublish/moderate) immediately call
 * `invalidatePublicContentCache(scope)` so deleted or moderated items are never
 * served stale.
 */

export type PublicCacheScope =
  | "articles"
  | "sikhinterest"
  | "sources"
  | "directory"
  | "comments_counts"
  | "banidb";

const publicCache = new BoundedTtlCache<unknown>({
  maxEntries: 120,
  defaultTtlMs: 60_000, // 60s default for public community feeds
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

export function invalidatePublicContentCache(
  ...scopes: PublicCacheScope[]
): number {
  let total = 0;
  for (const scope of scopes) {
    total += publicCache.deleteByPrefix(`${scope}:`);
  }
  return total;
}

export function clearAllPublicContentCache(): void {
  publicCache.clear();
}

export function getPublicCacheStats() {
  return publicCache.stats();
}
