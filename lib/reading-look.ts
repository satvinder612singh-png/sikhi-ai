/** The fonts and sizes a reader can choose, and a writer can put on some words. Only these names are ever accepted, so nothing else can reach a style. */
export const READ_FONTS = [
  { id: "literata", name: "Literata", say: "Like a printed book" },
  { id: "lora", name: "Lora", say: "Soft and warm" },
  { id: "source-serif", name: "Source Serif", say: "Clear and classic" },
  { id: "inter", name: "Inter", say: "Plain and modern" },
  { id: "nunito", name: "Nunito", say: "Round and friendly" },
  { id: "atkinson", name: "Atkinson", say: "Made for easy reading" },
] as const;
export type ReadFont = (typeof READ_FONTS)[number]["id"];
export const READ_SIZES = [{ id: "s", say: "Small" }, { id: "m", say: "Normal" }, { id: "l", say: "Large" }, { id: "xl", say: "Larger" }, { id: "xxl", say: "Largest" }] as const;
export type ReadSize = (typeof READ_SIZES)[number]["id"];
/** Sizes a writer can give to some words. */
export const WORD_SIZES = [{ id: "small", say: "Small" }, { id: "large", say: "Large" }, { id: "huge", say: "Very large" }] as const;
export type WordSize = (typeof WORD_SIZES)[number]["id"];

export const FONT_KEY = "learn_sikhi_read_font_v1", SIZE_KEY = "learn_sikhi_read_size_v1", LOOK_EVENT = "learnsikhi-reading-changed";
export const isFont = (x: unknown): x is ReadFont => READ_FONTS.some((f) => f.id === x);
export const isSize = (x: unknown): x is ReadSize => READ_SIZES.some((f) => f.id === x);
export const isWordSize = (x: unknown): x is WordSize => WORD_SIZES.some((f) => f.id === x);
export const fontFamily = (id: ReadFont) => `var(--rf-${id})`;

export type Look = { font: ReadFont | null; size: ReadSize };
export function readLook(): Look { try { const f = localStorage.getItem(FONT_KEY), s = localStorage.getItem(SIZE_KEY); return { font: isFont(f) ? f : null, size: isSize(s) ? s : "m" }; } catch { return { font: null, size: "m" }; } }
export function paintLook({ font, size }: Look): void {
  const r = document.documentElement; if (font) r.setAttribute("data-read-font", font); else r.removeAttribute("data-read-font"); if (size !== "m") r.setAttribute("data-read-size", size); else r.removeAttribute("data-read-size");
}
export function keepLook(look: Look): void {
  paintLook(look);
  try { if (look.font) localStorage.setItem(FONT_KEY, look.font); else localStorage.removeItem(FONT_KEY); if (look.size !== "m") localStorage.setItem(SIZE_KEY, look.size); else localStorage.removeItem(SIZE_KEY); } catch { /* a private window keeps it for this page only */ }
  window.dispatchEvent(new CustomEvent(LOOK_EVENT, { detail: look }));
}
/** The same choice, painted before the first letter is shown. It goes into the script at the top of every page. */
export const LOOK_SCRIPT = `try { var rf = window.localStorage.getItem("${FONT_KEY}"), rs = window.localStorage.getItem("${SIZE_KEY}"); if (${JSON.stringify(READ_FONTS.map((f) => f.id))}.indexOf(rf) >= 0) document.documentElement.setAttribute("data-read-font", rf); if (${JSON.stringify(READ_SIZES.filter((s) => s.id !== "m").map((s) => s.id))}.indexOf(rs) >= 0) document.documentElement.setAttribute("data-read-size", rs); } catch (e) {}`;

/** Reads “font=lora size=large”. A name that is not on the lists is left out. */
export function lookOf(s: string): { font: ReadFont | null; size: WordSize | null } { const f = /(?:^| )font=([a-z-]+)/.exec(s)?.[1], z = /(?:^| )size=([a-z-]+)/.exec(s)?.[1]; return { font: isFont(f) ? f : null, size: isWordSize(z) ? z : null }; }
export const lookClass = (s: string): string | undefined => { const { font, size } = lookOf(s); return [font && `rf-${font}`, size && `rs-${size}`].filter(Boolean).join(" ") || undefined; };
