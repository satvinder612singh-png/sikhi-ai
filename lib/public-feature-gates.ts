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
