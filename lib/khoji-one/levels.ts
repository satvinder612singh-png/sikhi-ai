/** Splits a chapter into its five levels and the full research. A chapter written another way is shown whole. */
export function split(text: string): { levels: string[]; full: string; sources: string } {
  const lines = text.split("\n"), at = lines.map((l, i) => [i, /^#{1,4}\s+\**\s*Level\s+([1-5])\b/i.exec(l)?.[1]] as const).filter(([, n]) => n), seen = at.map(([, n]) => n).join("");
  if (seen !== "12345") return { levels: [], full: text, sources: "" };
  const top = /^#{1,2}\s+\**\s*Section\s+[2-9]/i, end = lines.findIndex((l, i) => i > at[4][0] && top.test(l)), stop = end < 0 ? lines.length : end, levels = at.map(([i], k) => lines.slice(i + 1, k < 4 ? at[k + 1][0] : stop).join("\n").trim());
  const rest = lines.slice(stop).join("\n"), s = rest.search(/^#{1,2}\s+\**\s*Section\s+\d+:[^\n]*bibliograph/im);
  return { levels, full: (s < 0 ? rest : rest.slice(0, s)).trim(), sources: s < 0 ? "" : rest.slice(s).trim() };
}
