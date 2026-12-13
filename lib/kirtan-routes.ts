/**
 * Pages that actually show or play Kirtan. Everywhere else the Kirtan catalogue,
 * local audio list and submissions are NOT fetched at startup (saves API calls
 * and Firestore reads). Once any such page is visited the data stays loaded.
 */
const KIRTAN_PREFIXES = ["/granths", "/nitnem", "/admin", "/workspace", "/profile", "/u/", "/sangat", "/library"];

export function routeNeedsKirtanData(pathname: string | null | undefined): boolean {
  const p = (pathname || "").split("?")[0];
  if (p === "/" || p === "") return true; // homepage shows "Kirtan of the day"
  return KIRTAN_PREFIXES.some((x) => {
    const base = x.replace(/\/$/, "");
    return p === base || p.startsWith(base + "/");
  });
}
