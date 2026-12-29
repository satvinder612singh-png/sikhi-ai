/** What someone marked while reading. The words themselves are kept with a little of what stands around them, so that the place is found again even when the page was edited. */
export const HL_COLOURS = [{ id: "y", name: "Yellow" }, { id: "g", name: "Green" }, { id: "b", name: "Blue" }, { id: "p", name: "Pink" }] as const;
export type HlColour = (typeof HL_COLOURS)[number]["id"];
export type Highlight = { id: string; /** The address of the page. */ page: string; title: string; quote: string; before: string; after: string; colour: HlColour; at: string };
export const HL_MOST = 1000, HL_LONG = 1500, HL_KEY = "learn_sikhi_highlights_v1", HL_EVENT = "learnsikhi-highlights-changed", HL_GO = "learn_sikhi_highlight_go";

const clean = (x: unknown, n: number) => (typeof x === "string" ? x.replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, n) : "");
/** Only a page of this website, never another address. */
export const isPage = (s: string) => /^\/(?!\/)[A-Za-z0-9/_.?=&%:~+-]{0,239}$/.test(s) && !/^\/(?:api|admin|login|auth)(?:\/|$|\?)/.test(s);
export function cleanHighlight(x: unknown): Highlight | null {
  const h = (x && typeof x === "object" ? x : {}) as Record<string, unknown>, id = clean(h.id, 40), page = clean(h.page, 240), quote = clean(h.quote, HL_LONG), at = clean(h.at, 30);
  if (!/^[a-z0-9-]{6,40}$/i.test(id) || !isPage(page) || !quote || !HL_COLOURS.some((c) => c.id === h.colour)) return null;
  return { id, page, quote, title: clean(h.title, 200) || "A page", before: clean(h.before, 40), after: clean(h.after, 40), colour: h.colour as HlColour, at: Number.isFinite(Date.parse(at)) ? new Date(at).toISOString() : new Date().toISOString() };
}
export const cleanList = (x: unknown): Highlight[] => { const seen = new Set<string>(); return (Array.isArray(x) ? x : []).map(cleanHighlight).filter((h): h is Highlight => Boolean(h) && !seen.has(h!.id) && Boolean(seen.add(h!.id))); };

/** Letters without the spaces between them: two pages that break their lines differently still match. */
export const bare = (s: string) => s.replace(/\s+/g, "");
/** Where the marked words stand in a text without spaces. When they stand there more than once, what is around them decides. */
export function findQuote(text: string, h: Pick<Highlight, "quote" | "before" | "after">): [number, number] | null {
  const q = bare(h.quote), b = bare(h.before), a = bare(h.after); if (!q) return null; let best: [number, number] | null = null, top = -1;
  for (let i = text.indexOf(q); i >= 0; i = text.indexOf(q, i + 1)) {
    let n = 0; for (let k = 1; k <= b.length && text[i - k] === b[b.length - k]; k += 1) n += 1; for (let k = 0; k < a.length && text[i + q.length + k] === a[k]; k += 1) n += 1; if (n > top) { top = n; best = [i, i + q.length]; }
  }
  return best;
}
