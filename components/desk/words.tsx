"use client";

import { useMemo, useState } from "react";
import { Markdown } from "@/components/khoji/markdown";
import { safePicture } from "@/components/rich-text/rich-text";
import { blocksOf } from "@/lib/khoji-one/ease";
import { tableOf } from "@/lib/desk/pack";
import { compare, type Content } from "@/lib/desk/types";

const PICTURE = /^!\[([^\]]*)\]\((\S+?)(?:\s+"([^"]*)")?\)$/;
/** One paragraph, drawn the way visitors see a page in Khoji. A picture is shown as a picture. */
export function Words({ text }: { text: string }) { const m = PICTURE.exec(text.trim()), src = m && safePicture(m[2]); return m && src ? <figure className="ds-picture"><img src={src} alt={m[1]} loading="lazy" />{m[3] && <figcaption>{m[3]}</figcaption>}</figure> : <Markdown text={text} />; }

/** A long text is drawn a part at a time, so that opening it is quick on a phone too. */
export function Reading({ content }: { content: Content }) {
  const blocks = useMemo(() => blocksOf(content.text).filter((b) => b.text.trim()), [content.text]), table = useMemo(() => (/^\s*[[{]/.test(content.text) || (!/^#|\n\n/.test(content.text) && content.text.split("\n", 1)[0].includes(",")) ? tableOf(content) : null), [content]), [most, setMost] = useState(120), [rows, setRows] = useState(40), [raw, setRaw] = useState(false);
  return <>{(content.facts?.length ?? 0) > 0 && <dl className="ds-facts">{content.facts!.map(([a, b], i) => <div key={i}><dt>{a}</dt><dd><Markdown text={b} /></dd></div>)}</dl>}
    {table && !raw ? <><div className="ds-table" tabIndex={0} role="region" aria-label="Table"><table><thead><tr>{table.head.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead><tbody>{table.rows.slice(0, rows).map((r) => <tr key={r.key}>{r.cells.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody></table></div><div className="fa-row">{table.rows.length > rows ? <button type="button" onClick={() => setRows(rows + 100)}>Show more rows</button> : null}<span className="fa-quiet">{Math.min(rows, table.rows.length).toLocaleString("en-GB")} of {table.rows.length.toLocaleString("en-GB")} rows</span><button type="button" className="fa-link" onClick={() => setRaw(true)}>Show it as plain text</button></div></>
    : table || /^\s*[[{]/.test(content.text) ? <><pre className="ds-raw" tabIndex={0}>{content.text.slice(0, 200_000)}</pre>{table && <button type="button" className="fa-link" onClick={() => setRaw(false)}>Show it as a table</button>}</>
    : <><div className="gr-text ds-read">{blocks.slice(0, most).map((b, i) => <Words key={i} text={b.text} />)}</div>{blocks.length > most && <button type="button" className="ds-next" onClick={() => setMost(most + 300)}>Show the rest ({blocks.length - most} more paragraphs)</button>}</>}</>;
}

/** Words that changed next to each other are one piece. */
const joined = (l: { how: "same" | "gone" | "came"; x: string }[]) => { const out: typeof l = []; for (const kind of l) { const last = out[out.length - 1]; if (last?.how === kind.how) last.x += kind.x; else out.push({ ...kind }); } return out; };
/** Without the signs that only say how something looks. */
const bare = (s: string) => s.replace(/^\s*(?:>\s?|#{1,6}\s+)/gm, "").replace(/\*\*|__|(?<![\w*])\*(?=\S)|(?<=\S)\*(?![\w*])/g, "");
/** What went, what came, and what stayed. Changed words are marked inside their paragraph. */
export function Compare({ from, to, a, b }: { from: Content; to: Content; a: string; b: string }) {
  const rows = useMemo(() => { const flat = (c: Content) => [...(c.facts ?? []).map(([x, y]) => `${x}: ${y}`), ...blocksOf(c.text).map((x) => x.text).filter((x) => x.trim())], d = compare(flat(from), flat(to)), out: ({ how: "same"; n: number } | { how: "gone"; x: string } | { how: "came"; x: string } | { how: "both"; x: string; y: string })[] = [];
    for (let i = 0; i < d.length;) { if (d[i].how === "same") { let n = 0; while (d[i]?.how === "same") { n += 1; i += 1; } out.push({ how: "same", n }); continue; } const gone: string[] = [], came: string[] = []; while (d[i]?.how === "gone") gone.push(d[i++].x); while (d[i]?.how === "came") came.push(d[i++].x); while (d[i]?.how === "gone") gone.push(d[i++].x); if (gone.length === came.length) gone.forEach((x, k) => out.push({ how: "both", x, y: came[k] })); else { gone.forEach((x) => out.push({ how: "gone", x })); came.forEach((x) => out.push({ how: "came", x })); } } return out; }, [from, to]);
  return <div className="ds-diff" tabIndex={0} role="region" aria-label="The difference between the two texts"><p className="ds-key"><del>{a}</del> <ins>{b}</ins></p>{rows.every((r) => r.how === "same") && <p>The words are the same.</p>}{rows.map((r, i) => (r.how === "same" ? <p key={i} className="ds-same">{r.n} {r.n === 1 ? "paragraph is" : "paragraphs are"} the same</p> : r.how === "gone" ? <p key={i}><del>{bare(r.x)}</del></p> : r.how === "came" ? <p key={i}><ins>{bare(r.x)}</ins></p> : bare(r.x) === bare(r.y) ? <p key={i}>{bare(r.y)} <em className="ds-same">Only its look changed</em></p> : <p key={i}>{joined(compare(bare(r.x).split(/(\s+)/), bare(r.y).split(/(\s+)/))).map((w, k) => (w.how === "same" ? w.x : w.how === "gone" ? <del key={k}>{w.x}</del> : <ins key={k}>{w.x}</ins>))}</p>))}</div>;
}
