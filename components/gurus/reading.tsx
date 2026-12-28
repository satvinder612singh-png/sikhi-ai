"use client";

import { useState } from "react";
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
export function Reading({ text }: { text: string }) {
  const { levels, full, sources } = split(text), [at, setAt] = useState(0);
  if (!levels.length) return <div className="gr-text"><Markdown text={full} /></div>;
  const parts = [...levels, full, ...(sources ? [sources] : [])], names = [...NAMES, "Full research", ...(sources ? ["Sources"] : [])];
  return (
    <>
      <div className="wd-levels gr-levels" role="tablist" aria-label="Choose how deep to read" onKeyDown={(e) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!d) return; e.preventDefault(); const n = (at + d + parts.length) % parts.length; setAt(n); (e.currentTarget.children[n] as HTMLElement).focus(); }}>
        {names.map((n, i) => <button key={n} type="button" role="tab" id={`tab-${i}`} aria-selected={i === at} aria-controls="reading" tabIndex={i === at ? 0 : -1} aria-pressed={undefined} onClick={() => setAt(i)}>{n}</button>)}
      </div>
      <div id="reading" role="tabpanel" aria-labelledby={`tab-${at}`} className="gr-text"><Markdown text={parts[at]} /></div>
    </>
  );
}
