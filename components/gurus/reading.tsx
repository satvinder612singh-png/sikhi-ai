"use client";

import { Markdown } from "@/components/khoji/markdown";
import { split } from "@/lib/khoji-one/levels";

export { split };
const NAMES = ["Ages 8 to 12", "The story", "Explore deeply", "Research desk", "Questions"];
/** Headings lose the number in front of them, unless the text itself sends the reader to a numbered part. */
const calm = (text: string) => (/\b(?:sections?|parts?) \d/i.test(text.replace(/^#.*$/gm, "")) ? text : text.replace(/^(#{1,6}\s+\**)\d+(?:\.\d+)*[.)]?\s+(?=\S)/gm, "$1"));
export function Reading({ text }: { text: string }) {
  const { levels, full, sources } = split(text);
  if (!levels.length || !full) return <div className="gr-text rd"><Markdown text={calm(text)} ease /></div>;
  // Some imported English table headings have literal Markdown escape marks.
  const prose = full.replace(/^\|.*$/gm, row => row.replace(/\\\*\\\*([a-zA-Z0-9 /(),&.-]+)\\\*\\\*/g, "**$1**")).replace(/^#{1,2} +\**section 2: (?:narrative|the full research)\** *\r?\n/i, "");
  return <div className="gr-text rd">
    <section className="rd-story" data-cap={/^[A-Z]/.test(levels[1]) || undefined} aria-label="The story in short"><Markdown text={levels[1]} ease /></section>
    <h3 className="rd-turn">The full story, with the evidence</h3>
    <Markdown text={calm(prose)} ease />
    {sources && <Markdown text={sources} />}
    <details className="ls-study"><summary>Teaching notes and discussion questions</summary>
      {levels.map((body, i) => i !== 1 && <section key={NAMES[i]}><h3>{NAMES[i]}</h3><Markdown text={body} /></section>)}
    </details>
  </div>;
}
