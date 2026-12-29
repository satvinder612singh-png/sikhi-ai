import { flushSync } from "react-dom";

/** Has this person asked for less movement, on this device or in the site’s own settings? */
export function calm(): boolean {
  if (typeof window === "undefined") return true; const h = document.documentElement;
  return h.getAttribute("data-reduced-motion") === "true" || h.getAttribute("data-page-transition") === "none" || h.hasAttribute("data-ls-still") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
export const GLIDE = "cubic-bezier(0.22, 1, 0.36, 1)";
type Moves = Document & { startViewTransition?: (f: () => void) => { finished: Promise<void> } };
let going = 0;
/** Changes part of a page so that the old view slides out and the new one slides in. Where a browser cannot do this, it simply changes. */
export function glide(way: "next" | "prev" | "fade", change: () => void): void {
  const d = document as Moves; if (calm() || !d.startViewTransition || document.visibilityState !== "visible") { change(); return; }
  const h = document.documentElement, mine = (going += 1); h.dataset.glide = way;
  const end = () => { if (mine === going) delete h.dataset.glide; };
  try { d.startViewTransition(() => flushSync(change)).finished.then(end, end); } catch { end(); change(); }
}
