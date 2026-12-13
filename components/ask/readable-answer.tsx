import React from "react";

/**
 * Renders an AI answer as readable text: paragraphs, short headings, bulleted
 * and numbered lists, and **bold** / *italic* emphasis. Everything is built as
 * React elements, never as HTML, so the model cannot inject markup.
 */
function inline(text: string, keyBase: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*/g;
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    out.push(m[1] ? <strong key={`${keyBase}-b${n++}`}>{m[1]}</strong> : <em key={`${keyBase}-i${n++}`}>{m[2]}</em>);
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function ReadableAnswer({ text }: { text: string }) {
  const blocks = text.replace(/\r/g, "").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className="space-y-4 text-base leading-7 sm:text-[17px] sm:leading-8">
      {blocks.map((block, i) => {
        const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
        const heading = /^#{1,4}\s+(.+)$/.exec(lines[0] ?? "");
        if (heading && lines.length === 1) {
          return <h3 key={i} className="pt-2 font-serif text-xl font-semibold">{inline(heading[1]!.replace(/\*\*/g, ""), `h${i}`)}</h3>;
        }
        if (lines.every((l) => /^[-*•]\s+/.test(l))) {
          return (
            <ul key={i} className="list-disc space-y-1.5 pl-6">
              {lines.map((l, j) => <li key={j}>{inline(l.replace(/^[-*•]\s+/, ""), `u${i}-${j}`)}</li>)}
            </ul>
          );
        }
        if (lines.every((l) => /^\d+[.)]\s+/.test(l))) {
          return (
            <ol key={i} className="list-decimal space-y-1.5 pl-6">
              {lines.map((l, j) => <li key={j}>{inline(l.replace(/^\d+[.)]\s+/, ""), `o${i}-${j}`)}</li>)}
            </ol>
          );
        }
        return (
          <p key={i}>
            {lines.map((l, j) => (
              <React.Fragment key={j}>
                {j > 0 && " "}
                {inline(l.replace(/^#{1,4}\s+/, ""), `p${i}-${j}`)}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
