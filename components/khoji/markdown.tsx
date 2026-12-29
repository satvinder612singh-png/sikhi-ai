import { Fragment, type ReactNode } from "react";
import { Cite } from "@/components/khoji/cite";
import { isSource, parts } from "@/lib/khoji-one/ease";
import { lookClass } from "@/lib/reading-look";

const PATTERN = new RegExp([
  /\\([\\`*_{}[\]()#+\-.!>~|<&])/, // 1 a letter that stands for itself
  /(`[^`]+`)/, // 2
  /\^\[((?:[^[\]]|\[[^\]]*\](?:\([^)]*\))?)+)\]/, // 3 a note in place
  /\[((?:[^[\]]|\[[^\]]*\]\([^)\s]*\))+)\]\{((?:font|size)=[a-z-]+(?: (?:font|size)=[a-z-]+)?)\}/, // 4, 5 words with a font or a size of their own
  /\[([^\]]+)\]\((https?:\/\/(?:[^()\s]|\([^()\s]*\))+|\/(?!\/)[^()\s\\]*)\)/, // 6, 7
  /(?<a>\*\*\*|___)(.+?)\k<a>/, // 8, 9
  /(?<b>\*\*|__)(.+?)\k<b>/, // 10, 11
  /(?<c>\*|(?<![\w])_)([^*_]+?)\k<c>(?!\w)/, // 12, 13
  /~~([^~]+)~~/, // 14
  /(<br\s*\/?>)/, // 15
  /\(((?:[^()]|\([^()]*\))+)\)/, // 16 a bracket
].map((r) => r.source).join("|"), "g");
/** A small renderer for research files. It builds React elements only, so no markup in a file can run in the page. */
function inline(text: string, key = "", ease = false): ReactNode[] {
  const out: ReactNode[] = [], more = (s: string, k: string) => inline(s, k, ease);
  let last = 0, n = 0;
  for (const m of text.matchAll(PATTERN)) {
    // A bracket that says something stays as it is; what stands inside it is still read for italics and links.
    if (m[16] !== undefined && !(ease && isSource(m[16]))) { if (!/[*_`[~\\<]/.test(m[16])) continue; if (m.index! > last) out.push(text.slice(last, m.index)); out.push("(", ...more(m[16], `${key}${n++}`), ")"); last = m.index! + m[0].length; continue; }
    let before = text.slice(last, m.index); if (m[16] !== undefined) before = before.replace(/\s+$/, ""); if (before) out.push(before);
    const k = `${key}${n++}`;
    if (m[1]) out.push(m[1]);
    else if (m[2]) { const code = m[2].slice(1, -1); out.push(/[\u0A00-\u0A7F]/.test(code) ? <span key={k} lang="pa" className="kj-gurmukhi">{code}</span> : <code key={k}>{code}</code>); }
    else if (m[3]) out.push(<Cite key={k} say={bare(m[3])}>{more(m[3], k)}</Cite>);
    else if (m[4]) out.push(<span key={k} className={lookClass(m[5])}>{more(m[4], k)}</span>);
    else if (m[6]) out.push(m[7].startsWith("/") ? <a key={k} href={m[7]}>{more(m[6], k)}</a> : <a key={k} href={m[7]} target="_blank" rel="noopener noreferrer">{more(m[6], k)}</a>);
    else if (m[8]) out.push(<strong key={k}><em>{more(m[9], k)}</em></strong>);
    else if (m[10]) out.push(<strong key={k}>{more(m[11], k)}</strong>);
    else if (m[12]) out.push(<em key={k}>{more(m[13], k)}</em>);
    else if (m[14]) out.push(<s key={k}>{more(m[14], k)}</s>);
    else if (m[15]) out.push(<br key={k} />);
    else out.push(<Cite key={k} say={bare(m[16])}>{inline(m[16], k)}</Cite>);
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
const bare = (s: string) => s.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_`]/g, "").trim();
const cells = (row: string) => row.trim().replace(/^\|/, "").replace(/\|\s*$/, "").replace(/\\\|/g, "\u0000").split("|").map((c) => c.replace(/\u0000/g, "|").trim());

type Item = { text: string; children: Item[] };
function List({ items, ordered, ease }: { items: Item[]; ordered: boolean; ease: boolean }) {
  const Tag = ordered ? "ol" : "ul";
  return <Tag>{items.map((it, i) => <li key={i}>{inline(it.text, "", ease)}{it.children.length > 0 && <List items={it.children} ordered={false} ease={ease} />}</li>)}</Tag>;
}

/** With `ease`, long paragraphs are shown in parts and lists of sources wait behind a number. No word is changed. */
export function Markdown({ text, ease = false }: { text: string; ease?: boolean }) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  for (let i = 0; i < lines.length;) {
    const line = lines[i];
    if (!line.trim() || /^\s*(-{3,}|\*{3,})\s*$/.test(line)) { i++; continue; }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) { const Tag = heading[1].length <= 3 ? "h4" : "h5"; blocks.push(<Tag key={i}>{inline(heading[2], "", ease)}</Tag>); i++; continue; }
    if (/^\s*\|/.test(line) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] ?? "")) {
      const head = cells(line), rows: string[][] = [], at = i;
      for (i += 2; i < lines.length && /^\s*\|/.test(lines[i]); i++) rows.push(cells(lines[i]));
      blocks.push(<div key={at} className="kj-table" tabIndex={0} role="region" aria-label="Table"><table><thead><tr>{head.map((c, n) => <th key={n} scope="col">{inline(c)}</th>)}</tr></thead>
        <tbody>{rows.map((r, n) => <tr key={n}>{r.map((c, m) => <td key={m}>{inline(c)}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }
    if (/^\s*>/.test(line)) {
      const at = i, quote: string[] = [];
      for (; i < lines.length && /^\s*>/.test(lines[i]); i++) quote.push(lines[i].replace(/^\s*>\s?/, ""));
      blocks.push(<blockquote key={at}><Markdown text={quote.join("\n")} ease={ease} /></blockquote>);
      continue;
    }
    const bullet = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
    if (bullet.test(line)) {
      const at = i, ordered = /^\s*\d/.test(line), root: Item[] = [], stack: { indent: number; list: Item[] }[] = [{ indent: -1, list: root }];
      for (; i < lines.length; i++) {
        const m = bullet.exec(lines[i]);
        if (m) {
          const indent = m[1].length;
          while (stack.length > 1 && stack[stack.length - 1].indent >= indent) stack.pop();
          const item: Item = { text: m[3], children: [] };
          stack[stack.length - 1].list.push(item);
          stack.push({ indent, list: item.children });
        } else if (lines[i].trim() && /^\s{2,}/.test(lines[i]) && !/^\s*\|/.test(lines[i])) {
          const parent = stack[stack.length - 2].list; parent[parent.length - 1].text += " " + lines[i].trim();
        } else if (!lines[i].trim() && bullet.test(lines[i + 1] ?? "")) continue;
        else break;
      }
      blocks.push(<List key={at} items={root} ordered={ordered} ease={ease} />);
      continue;
    }
    const at = i, paragraph: string[] = [];
    for (; i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\s*>|\s*\|)/.test(lines[i]) && !(paragraph.length && bullet.test(lines[i])); i++) paragraph.push(lines[i].trim().replace(/(?<!\\)\\$/, "<br>"));
    if (!paragraph.length) { paragraph.push(lines[i]); i++; }
    const whole = paragraph.join(" "); (ease ? parts(whole) : [whole]).forEach((p, n) => blocks.push(<p key={`${at}-${n}`}>{inline(p, "", ease)}</p>));
  }
  return <div className="kj-prose">{blocks.map((b, n) => <Fragment key={n}>{b}</Fragment>)}</div>;
}
