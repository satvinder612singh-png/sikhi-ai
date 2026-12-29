"use client";

import { createElement, Fragment, useId, useMemo, type ReactNode } from "react";
import { sanitizeMarkdownHref } from "@/lib/citations";
import { isLocalPicture } from "@/lib/local-picture";
import { lookClass } from "@/lib/reading-look";
import { GURMUKHI, headingsOf, mostlyGurmukhi, parseInline, parseMarkdown, pictureOf, plainOf, type Heading, type Picture, type Token } from "@/lib/rich-text/markdown";
import "./rich-text.css";

/** Only pictures from this site or over https are shown. */
export const safePicture = (src: string): string | null => {
  if (/^\/(?!\/)[^\\]*$/.test(src) || /^https:\/\/[^\s"'<>]+$/i.test(src)) return src;
  return isLocalPicture(src) ? src : null;
};

/** A numbered citation in a research paper points to the reference list on the same page. */
const CITED = /\uE010(\d{1,4})\uE011/;
function letters(text: string, key: string): ReactNode {
  if (CITED.test(text)) return text.split(CITED).map((part, i) => (i % 2 ? <sup key={`${key}c${i}`} className="rt-noteref"><a href={`#ref-${part}`} aria-label={`Reference ${part}`}>[{part}]</a></sup> : part ? <Fragment key={`${key}c${i}`}>{letters(part, `${key}c${i}`)}</Fragment> : null));
  if (!GURMUKHI.test(text)) return text;
  return text.split(/([\u0A00-\u0A7F।॥][\u0A00-\u0A7F।॥\s,;:]*[\u0A00-\u0A7F।॥]|[\u0A00-\u0A7F])/g).map((part, i) => (GURMUKHI.test(part) ? <span key={`${key}${i}`} lang="pa" className="rt-pa">{part}</span> : part));
}

type Notes = { prefix: string; numbers: Map<string, { n: number; text: string }> };
const TAG: Record<string, string> = { strong: "strong", em: "em", s: "s" };

function inline(tokens: Token[], notes: Notes | null, key = "i"): ReactNode[] {
  const stack: { type: string; token: Token | null; children: ReactNode[] }[] = [{ type: "root", token: null, children: [] }];
  tokens.forEach((t, i) => {
    const top = stack[stack.length - 1], k = `${key}-${i}`;
    if (t.nesting === 1) { stack.push({ type: t.type.replace("_open", ""), token: t, children: [] }); return; }
    if (t.nesting === -1) {
      const done = stack.pop()!, parent = stack[stack.length - 1];
      if (done.type === "link") {
        const href = sanitizeMarkdownHref(String(done.token?.attrGet("href") ?? "").startsWith("#") ? "" : String(done.token?.attrGet("href") ?? ""));
        const out = href && /^https?:/i.test(href);
        parent.children.push(href ? <a key={k} href={href} {...(out ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}>{done.children}</a> : <span key={k}>{done.children}</span>);
      } else if (done.type === "look") { const l = done.token?.meta as { font: string | null; size: string | null }; parent.children.push(<span key={k} className={lookClass([l.font && `font=${l.font}`, l.size && `size=${l.size}`].filter(Boolean).join(" "))}>{done.children}</span>); }
      else parent.children.push(createElement(TAG[done.type] ?? "span", { key: k }, ...done.children));
      return;
    }
    if (t.type === "text") top.children.push(letters(t.content, k));
    else if (t.type === "softbreak") top.children.push(" ");
    else if (t.type === "hardbreak") top.children.push(<br key={k} />);
    else if (t.type === "code_inline") top.children.push(GURMUKHI.test(t.content) ? <span key={k} lang="pa" className="rt-pa">{t.content}</span> : <code key={k}>{t.content}</code>);
    else if (t.type === "image") { const p = pictureOf(t), src = safePicture(p.src); if (src) top.children.push(<img key={k} src={src} alt={p.alt} loading="lazy" />); }
    else if (t.type === "note") {
      const id = String(t.meta?.id ?? "");
      if (notes && t.meta?.text) {
        const first = !notes.numbers.has(id);
        if (first) notes.numbers.set(id, { n: notes.numbers.size + 1, text: String(t.meta.text) });
        const { n } = notes.numbers.get(id)!;
        top.children.push(<sup key={k} className="rt-noteref"><a href={`#${notes.prefix}n${n}`} id={first ? `${notes.prefix}r${n}` : undefined} aria-label={`Note ${n}`}>{n}</a></sup>);
      } else top.children.push(<sup key={k}>[{id}]</sup>);
    } else if (t.content) top.children.push(t.content);
  });
  return stack[0].children;
}

/** The lines of a quotation: Gurmukhi lines are set larger, and what follows them as their gloss. */
function verse(tokens: Token[], notes: Notes, key: string): ReactNode[] {
  const lines: Token[][] = [[]];
  let depth = 0;
  for (const t of tokens) {
    depth += t.nesting;
    if (t.type === "hardbreak" && depth === 0) lines.push([]); else lines[lines.length - 1].push(t);
  }
  return lines.filter((l) => l.length).map((l, i) => {
    const pa = mostlyGurmukhi(plainOf(l));
    return <span key={`${key}${i}`} className={pa ? "rt-line rt-verse" : "rt-line rt-gloss"} lang={pa ? "pa" : undefined}>{inline(l, notes, `${key}${i}`)}</span>;
  });
}

export function Figure({ picture }: { picture: Picture }) {
  const src = safePicture(picture.src);
  if (!src) return null;
  return <figure><img src={src} alt={picture.alt} loading="lazy" />{(picture.caption || picture.credit) && <figcaption>{picture.caption && <span>{inline(parseInline(picture.caption), null)}</span>}{picture.credit && <small>Credit: {picture.credit}</small>}</figcaption>}</figure>;
}

function blocks(tokens: Token[], headings: Heading[], notes: Notes): ReactNode[] {
  type Open = { token: Token; children: ReactNode[]; quoted: boolean };
  const root: Open = { token: null as unknown as Token, children: [], quoted: false };
  const stack: Open[] = [root];
  let heading = 0;
  // The page title is the first-level heading, so the largest heading in the text is the second level.
  const shift = 2 - Math.min(2, ...headings.map((h) => h.level));
  tokens.forEach((t, i) => {
    const top = stack[stack.length - 1], key = `b${i}`;
    if (t.nesting === 1) { stack.push({ token: t, children: [], quoted: top.quoted || t.type === "blockquote_open" }); return; }
    if (t.nesting === -1) {
      const { token, children } = stack.pop()!, parent = stack[stack.length - 1].children;
      const align = /text-align:\s*(left|center|right)/.exec(String(token.attrGet("style") ?? ""))?.[1] as "left" | "center" | "right" | undefined;
      switch (token.type) {
        case "paragraph_open": if (token.hidden) parent.push(...children); else parent.push(createElement("p", { key }, ...children)); break;
        case "heading_open": { const h = headings[heading++]; parent.push(createElement(`h${Math.min(6, Number(token.tag.slice(1)) + shift)}`, { key, id: notes.prefix + (h?.id ?? "") }, ...children)); break; }
        case "table_open": parent.push(<div key={key} className="rt-table" role="region" aria-label="Table" tabIndex={0}><table>{children}</table></div>); break;
        case "th_open": parent.push(createElement("th", { key, scope: "col", style: align ? { textAlign: align } : undefined }, ...children)); break;
        case "td_open": parent.push(createElement("td", { key, style: align ? { textAlign: align } : undefined }, ...children)); break;
        case "ordered_list_open": parent.push(createElement("ol", { key, start: Number(token.attrGet("start") ?? 1) }, ...children)); break;
        default: parent.push(createElement(token.tag, { key }, ...children));
      }
      return;
    }
    if (t.type === "inline") {
      const own = t.children ?? [], text = plainOf(own);
      if (top.quoted && GURMUKHI.test(text)) top.children.push(...verse(own, notes, key));
      else if (top.token?.type === "paragraph_open" && mostlyGurmukhi(text)) top.children.push(<span key={key} lang="pa" className="rt-pa rt-pa-block">{inline(own, notes, key)}</span>);
      else top.children.push(...inline(own, notes, key));
    } else if (t.type === "figure") top.children.push(<Figure key={key} picture={t.meta as Picture} />);
    else if (t.type === "hr") top.children.push(<hr key={key} />);
    else if (t.type === "fence" || t.type === "code_block") top.children.push(<pre key={key}><code>{t.content.replace(/\n$/, "")}</code></pre>);
  });
  return root.children;
}

/** Shows article text. `contents` adds a list of sections to long articles. */
export function RichText({ source, contents = false, className = "" }: { source: string; contents?: boolean; className?: string }) {
  const prefix = `t${useId().replace(/[^a-zA-Z0-9]/g, "")}-`;
  const { body, notes, sections } = useMemo(() => {
    const { tokens } = parseMarkdown(source || "");
    const headings = headingsOf(tokens), found: Notes = { prefix, numbers: new Map() };
    const top = Math.min(...headings.map((h) => h.level));
    return { body: blocks(tokens, headings, found), notes: [...found.numbers.values()], sections: headings.filter((h) => h.level <= top + 1) };
  }, [source, prefix]);
  return (
    <div className={`rt ${className}`}>
      {contents && sections.length > 3 && (
        <details className="rt-contents"><summary>In this article</summary>
          <ol>{sections.map((h) => <li key={h.id} data-level={h.level - Math.min(...sections.map((x) => x.level))}><a href={`#${prefix}${h.id}`}>{h.text}</a></li>)}</ol></details>
      )}
      {body}
      {notes.length > 0 && (
        <section className="rt-notes" aria-label="Notes"><h2>Notes</h2>
          <ol>{notes.map(({ n, text }) => <li key={n} id={`${prefix}n${n}`}>{inline(parseInline(text), null, `n${n}`)} <a href={`#${prefix}r${n}`} aria-label={`Back to the text of note ${n}`}>↩</a></li>)}</ol></section>
      )}
    </div>
  );
}
