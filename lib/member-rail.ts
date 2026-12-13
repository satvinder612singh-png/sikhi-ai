/** Routes where the Sangat Directory rail is part of the page's purpose. */
const SOCIAL_PREFIXES = ["/sangat", "/circles", "/u/", "/profile"];

export function isSocialRoute(pathname: string | null | undefined): boolean {
  const p = (pathname || "").split("?")[0];
  if (p === "/" || p === "") return true;
  return SOCIAL_PREFIXES.some((x) => p === x.replace(/\/$/, "") || p.startsWith(x.endsWith("/") ? x : x + "/"));
}

/**
 * Whether the rail starts open. Unrelated pages (reading, Kirtan, learning...)
 * always start collapsed so it never covers content or controls; on social
 * routes a saved choice wins, else it opens on wide screens only.
 */
export function railInitiallyOpen(opts: { pathname: string | null | undefined; saved: string | null; viewportWidth: number }): boolean {
  if (!isSocialRoute(opts.pathname)) return false;
  if (opts.saved === "open") return true;
  if (opts.saved === "closed") return false;
  // The homepage is an editorial front door: the directory starts tucked away there.
  if ((opts.pathname || "").split("?")[0] === "/") return false;
  return opts.viewportWidth >= 1280;
}
