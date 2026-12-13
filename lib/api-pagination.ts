/**
 * Small shared helpers for cursor pagination on Firestore-backed API routes.
 * Cursors are document ids (opaque to clients); the route turns one into a
 * snapshot for `startAfter`. Pure functions, no Firebase imports.
 */

export interface PageParams {
  pageSize: number;
  cursor: string | null;
}

/** Document ids are limited to this shape; anything else is treated as "no cursor". */
const CURSOR_PATTERN = /^[A-Za-z0-9_\-:.]{1,200}$/;

export function parsePageParams(
  params: URLSearchParams,
  defaultSize: number,
  maxSize: number
): PageParams {
  const raw = Number.parseInt(params.get("limit") || "", 10);
  const pageSize = Number.isFinite(raw) && raw > 0 ? Math.min(raw, maxSize) : defaultSize;
  const c = (params.get("cursor") || "").trim();
  return { pageSize, cursor: c && CURSOR_PATTERN.test(c) && !c.includes("..") ? c : null };
}

/**
 * Given up to pageSize + 1 fetched items, returns the page and the cursor of
 * its last raw item when more remain. Fetch `pageSize + 1` from Firestore.
 */
export function paginate<T extends { id: string }>(
  fetched: T[],
  pageSize: number
): { items: T[]; nextCursor: string | null } {
  if (fetched.length <= pageSize) return { items: fetched, nextCursor: null };
  const items = fetched.slice(0, pageSize);
  return { items, nextCursor: items[items.length - 1].id };
}
