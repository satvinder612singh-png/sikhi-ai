/**
 * Old addresses that moved when the site was simplified. The same rules are applied by next.config.mjs redirects
 * (for / and /sangat), by the /write and /auth server pages, and by a client fallback; this pure function is the
 * reference and is tested. Every query parameter is kept, in order, including repeated ones (?x=1&x=2).
 * Redirects are temporary (307) so the change stays reversible.
 *
 *   /write?…                       -> /studio?…
 *   /auth?…                        -> /login?…            (next defaults to /sangat, as /auth did)
 *   /?tab=lounge|sikhinterest&…    -> /sangat?tab=…&…     (the community moved off the homepage)
 *   / or /sangat ?tab=sikhstacks&… -> /sikhstacks?…
 *   / or /sangat ?article=x&…      -> /sikhstacks/x?…  (old article share links)
 */
const COMMUNITY_TABS = new Set(["lounge", "sikhinterest"]);

function withQuery(path: string, params: URLSearchParams): string {
  const q = params.toString();
  return q ? `${path}?${q}` : path;
}

export function legacyDestination(pathname: string, search: string): string | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);

  if (path === "/write") return withQuery("/studio", params);

  if (path === "/auth") {
    if (!params.has("next")) params.set("next", "/sangat");
    return withQuery("/login", params);
  }

  if (path === "/" || path === "/sangat") {
    const tabs = params.getAll("tab");
    const article = params.get("article");
    if (article) return withQuery(`/sikhstacks/${encodeURIComponent(article)}`, params);
    if (tabs.includes("sikhstacks")) return withQuery("/sikhstacks", params);
    if (path === "/" && tabs.some((t) => COMMUNITY_TABS.has(t))) return withQuery("/sangat", params);
  }
  return null;
}
