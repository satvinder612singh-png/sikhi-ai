/** Pure helpers for editing a chapter: used by the Editorial Studio and checked again on the server. */
export interface ChapterBlock { start: number; end: number; text: string; heading: string | null; gurbani: boolean; citation: boolean }

const GURMUKHI_RUN = /[\u0A00-\u0A7F][\u0A00-\u0A7F\s।॥.…]*/g;
/** Four words or more of Gurmukhi are treated as Gurbani or another quotation. Shorter runs are names and terms. */
export const quotedGurmukhi = (text: string): { text: string; at: number }[] =>
  [...text.matchAll(GURMUKHI_RUN)].map((m) => ({ text: m[0].trimEnd(), at: m.index! })).filter((r) => r.text.split(/[\s।॥.…]+/).filter((w) => /[\u0A05-\u0A39\u0A59-\u0A5E]/.test(w)).length >= 4);
/** Letters only, so spacing and end marks do not matter when two lines are compared. */
export const lettersOf = (text: string) => text.normalize("NFC").replace(/[^\u0A01-\u0A65\u0A70-\u0A75]/g, "");

export function chapterBlocks(markdown: string): ChapterBlock[] {
  const out: ChapterBlock[] = [];
  let heading: string | null = null, at = 0;
  for (const part of markdown.split(/(\n\s*\n)/)) {
    const start = at + (part.length - part.trimStart().length), text = part.trim(); at += part.length;
    if (!text) continue;
    const h = text.match(/^#{1,6}\s+(.+)/); if (h) heading = h[1].replace(/[*_`]/g, "").trim();
    // A long table is cut into its rows, so one source can be mended without touching the others.
    const rows = /^\|/.test(text) && text.length > 700 ? text.split("\n") : [text];
    let p = start;
    for (const row of rows) { if (row.trim() && !/^\|[\s:|-]+\|?$/.test(row)) out.push({ start: p, end: p + row.length, text: row, heading, gurbani: quotedGurmukhi(row).length > 0, citation: /https?:\/\/|\bAngs?\s*\d|\bVaar\s*\d|\bpp?\.\s*\d|\b[A-Z][A-Z0-9]*-S\d/.test(row) }); p += row.length + 1; }
  }
  return out;
}

/** The smallest stretch of whole words that differs, so two edits in one paragraph can stand side by side. */
export function changedStretch(before: string, after: string): { from: number; to: number; text: string } | null {
  if (before === after) return null;
  let a = 0; while (a < before.length && a < after.length && before[a] === after[a]) a += 1;
  let z = 0; while (z < before.length - a && z < after.length - a && before[before.length - 1 - z] === after[after.length - 1 - z]) z += 1;
  while (a > 0 && !/\s/.test(before[a - 1])) a -= 1;
  while (z > 0 && !/\s/.test(before[before.length - z])) z -= 1;
  if (!before.slice(a, before.length - z).trim()) { a = before.lastIndexOf(" ", Math.max(0, a - 2)) + 1; }
  return { from: a, to: before.length - z, text: after.slice(a, after.length - z) };
}
