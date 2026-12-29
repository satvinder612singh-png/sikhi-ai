"use client";

import { Markdown } from "@/components/khoji/markdown";

const NAMES = ["Ages 8 to 12", "The story", "Explore deeply", "Research desk", "Questions"];
/** Splits a chapter into its five levels and the full research. A chapter written another way is shown whole. */
export function split(text: string): { levels: string[]; full: string; sources: string } {
  const lines = text.split("\n"), at = lines.map((l, i) => [i, /^#{1,4}\s+\**\s*Level\s+([1-5])\b/i.exec(l)?.[1]] as const).filter(([, n]) => n), seen = at.map(([, n]) => n).join("");
  if (seen !== "12345") return { levels: [], full: text, sources: "" };
  const top = /^#{1,2}\s+\**\s*Section\s+[2-9]/i, end = lines.findIndex((l, i) => i > at[4][0] && top.test(l)), stop = end < 0 ? lines.length : end, levels = at.map(([i], k) => lines.slice(i + 1, k < 4 ? at[k + 1][0] : stop).join("\n").trim());
  const rest = lines.slice(stop).join("\n"), s = rest.search(/^#{1,2}\s+\**\s*Section\s+\d+:[^\n]*bibliograph/im);
  return { levels, full: (s < 0 ? rest : rest.slice(0, s)).trim(), sources: s < 0 ? "" : rest.slice(s).trim() };
}
export function Reading({ text, books }: { text: string; books?: React.ReactNode }) {
  const { levels, full, sources } = split(text);
  if (!levels.length || !full) return <div className="gr-text"><Markdown text={text} /></div>;
  // Some imported English table headings have literal Markdown escape marks.
  const prose = full.replace(/^\|.*$/gm, row => row.replace(/\\\*\\\*([a-zA-Z0-9 /(),&.-]+)\\\*\\\*/g, "**$1**"));
  return <div className="gr-text">
    <Markdown text={prose.replace(/^#{1,2} +\**section 2: (?:narrative|the full research)\** *\r?\n/i, "")} />
    {sources && <details className="ls-study"><summary>Sources and bibliography</summary>{books}
      {sources.split(/^(?=- Well-established date from general reference knowledge\.)/m).map((block,i) => {
        if (!block.startsWith("- Well-established date from general reference knowledge.")) return <Markdown key={i} text={block} />;
        const [note,...rest] = block.split("\n");
        return <section key={i}><details><summary>Reference needed</summary><Markdown text={note}/></details><Markdown text={rest.join("\n")}/></section>;
      })}
    </details>}
    <details className="ls-study"><summary>Teaching notes and discussion questions</summary>
      {levels.map((body, i) => <section key={NAMES[i]}><h3>{NAMES[i]}</h3><Markdown text={body} /></section>)}
    </details>
  </div>;
}
