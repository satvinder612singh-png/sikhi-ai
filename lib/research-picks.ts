/** Chapters that a new reader may enjoy, in the order of the Gurus. Every day shows two from each life. */
export const PICKS: string[][] = [
  ["doc-bhai-mardana-rababi-heritage", "doc-political-power-lodis-babur-baburvani", "doc-economics-of-kartarpur", "doc-udasi-classifications", "doc-childhood-education", "doc-parallel-world-history-1469-1539"],
  ["F012-B06C", "F012-B03", "F012-B05D", "F012-B04A", "F012-B05B", "F012-B05C"],
  ["F013-B04", "F013-B11", "F013-B09", "F013-B08", "F013-B05", "F013-B06"],
];
/** Two of each list for this day. A chapter that is not public is passed over. */
export function picksFor(day: Date, open: (id: string) => boolean): string[] {
  const n = Math.floor(day.getTime() / 864e5), rows = PICKS.map((l) => { const ok = l.filter(open); return ok.length < 3 ? ok : [0, 1].map((i) => ok[(n * 2 + i) % ok.length]); });
  return [0, 1].flatMap((i) => rows.flatMap((r) => (r[i] ? [r[i]] : [])));
}
/** The chapter’s own first sentences, when it has no short text of its own. */
export function opening(text: string, most = 190): string {
  const p = text.split(/\n\s*\n/).map((x) => x.replace(/\s+/g, " ").trim()).find((x) => x.length > 120 && !/^[#|>*\-\d]/.test(x) && !/[\u0A00-\u0A7F]/.test(x)); if (!p) return "";
  const plain = p.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`]/g, ""); let out = ""; for (const s of plain.match(/[^.!?]+[.!?]+(?=\s|$)/g) ?? []) { if (out && (out + s).length > most) break; out += s; } return (out || plain).length > most + 120 ? `${(out || plain).slice(0, most).replace(/\s+\S*$/, "")}…` : (out || plain).trim();
}
