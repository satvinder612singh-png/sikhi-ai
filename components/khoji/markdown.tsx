import { Fragment, type ReactNode } from "react";

/** A small renderer for research files. It builds React elements only, so no markup in a file can run in the page. */
function inline(text: string, key = ""): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /(`[^`]+`)|\[([^\]]+)\]\((https?:\/\/(?:[^()\s]|\([^()\s]*\))+)\)|(\*\*\*|___)(.+?)\4|(\*\*|__)(.+?)\6|(\*|(?<![\w])_)([^*_]+?)\8(?!\w)|(<br\s*\/?>)/g;
  let last = 0, n = 0;
  for (const m of text.matchAll(pattern)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    const k = `${key}${n++}`;
    if (m[1]) { const code = m[1].slice(1, -1); out.push(/[\u0A00-\u0A7F]/.test(code) ? <span key={k} lang="pa" className="kj-gurmukhi">{code}</span> : <code key={k}>{code}</code>); }
    else if (m[2]) out.push(<a key={k} href={m[3]} target="_blank" rel="noopener noreferrer">{inline(m[2], k)}</a>);
    else if (m[4]) out.push(<strong key={k}><em>{inline(m[5], k)}</em></strong>);
    else if (m[6]) out.push(<strong key={k}>{inline(m[7], k)}</strong>);
    else if (m[8]) out.push(<em key={k}>{inline(m[9], k)}</em>);
    else out.push(<br key={k} />);
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
const cells = (row: string) => row.trim().replace(/^\|/, "").replace(/\|\s*$/, "").replace(/\\\|/g, "\u0000").split("|").map((c) => c.replace(/\u0000/g, "|").trim());

type Item = { text: string; children: Item[] };
function List({ items, ordered }: { items: Item[]; ordered: boolean }) {
  const Tag = ordered ? "ol" : "ul";
  return <Tag>{items.map((it, i) => <li key={i}>{inline(it.text)}{it.children.length > 0 && <List items={it.children} ordered={false} />}</li>)}</Tag>;
}

export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  for (let i = 0; i < lines.length;) {
    const line = lines[i];
    if (!line.trim() || /^\s*(-{3,}|\*{3,})\s*$/.test(line)) { i++; continue; }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) { const Tag = heading[1].length <= 3 ? "h4" : "h5"; blocks.push(<Tag key={i}>{inline(heading[2])}</Tag>); i++; continue; }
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
      blocks.push(<blockquote key={at}><Markdown text={quote.join("\n")} /></blockquote>);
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
      blocks.push(<List key={at} items={root} ordered={ordered} />);
      continue;
    }
    const at = i, paragraph: string[] = [];
    for (; i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\s*>|\s*\|)/.test(lines[i]) && !(paragraph.length && bullet.test(lines[i])); i++) paragraph.push(lines[i].trim());
    if (!paragraph.length) { paragraph.push(lines[i]); i++; }
    blocks.push(<p key={at}>{inline(paragraph.join(" "))}</p>);
  }
  return <div className="kj-prose">{blocks.map((b, n) => <Fragment key={n}>{b}</Fragment>)}</div>;
}
