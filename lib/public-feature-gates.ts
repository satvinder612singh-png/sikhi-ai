/**
 * Feature gates for public access to retired or archived sections.
 * All gates default to `false` (fail-closed) in production.
 */

export function isPublicKirtanEnabled(): boolean {
  return process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC === "1";
}

export function isPublicNewsEnabled(): boolean {
  return process.env.LEARNSIKHI_ENABLE_NEWS_PUBLIC === "1";
}

/**
 * Sangat Lounge, private messages and friend requests are archived. Off unless the build sets
 * NEXT_PUBLIC_SANGAT_CHAT=1. Members' records are untouched either way;
 * firestore.rules has its own switch, sangatChatOpen(), which stops direct writes.
 */
export const SANGAT_CHAT_ENABLED = process.env.NEXT_PUBLIC_SANGAT_CHAT === "1";

export const REMOVED_PUBLIC_ROUTE_PREFIXES = [
  "/granths",
  "/nitnem",
  "/foundations",
  "/news",
] as const;

export function isRemovedPublicHref(href?: string | null): boolean {
  if (!href || typeof href !== "string") return false;
  const normalized = href.trim().split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  return REMOVED_PUBLIC_ROUTE_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
  );
}
