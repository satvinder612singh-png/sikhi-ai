/**
 * One reading of article text, shared by the editor and every page that shows an article, so readers see exactly
 * what the editor showed. Text is Markdown: headings, lists, tables, quotations, pictures and footnotes.
 * HTML in the text is never interpreted, and letters are never changed (no smart quotes, no replacements).
 */
import MarkdownIt from "markdown-it";
import type Token from "markdown-it/lib/token.mjs";
import { lookOf } from "../reading-look";

export type { Token };
type Notes = Map<string, string>;
const NOTE_DEFINITION = /^ {0,3}\[\^([^\]\s]{1,40})\]:[ \t]?(.*)$/;
const LIST_ITEM = /^(\s*)([-*+]|\d{1,9}[.)])(\s+)(?=\S)/;
const FENCE = /^\s*(`{3,}|~{3,})/;

/** Runs `change` on every line outside code blocks. Returning null removes the line. */
function eachLine(source: string, change: (line: string, index: number, all: string[]) => string | null): string {
  let fence: string | null = null;
  const lines = source.split("\n");
  return lines
    .map((line, i) => {
      const mark = FENCE.exec(line)?.[1];
      if (mark && (!fence || mark.startsWith(fence))) { fence = fence ? null : mark; return line; }
      return fence ? line : change(line, i, lines);
    })
    .filter((line): line is string => line !== null)
    .join("\n");
}

/** Accepts loosely written lists: “•” bullets, and sub-points indented by fewer spaces than strict Markdown wants. */
function tidyLists(source: string): string {
  let open: { from: number; to: number }[] = [];
  let blank = false;
  return eachLine(source, (raw) => {
    const line = raw.replace(/\t/g, "    ").replace(/^(\s*)•\s+/, "$1- ");
    if (!line.trim()) { blank = true; return line; }
    const indent = line.length - line.trimStart().length;
    const item = LIST_ITEM.exec(line);
    if (item) {
      open = open.filter((x) => x.from < indent);
      const to = Math.max(indent, open.length ? open[open.length - 1].to : indent);
      open.push({ from: indent, to: to + item[2].length + 1 });
      blank = false;
      return " ".repeat(to) + item[2] + " " + line.slice(item[0].length);
    }
    const parents = open.filter((x) => x.from < indent);
    if (blank && !parents.length) open = [];
    blank = false;
    return parents.length ? " ".repeat(Math.max(indent, parents[parents.length - 1].to)) + line.trimStart() : line;
  });
}

function takeNotes(source: string): { body: string; notes: Notes } {
  const notes: Notes = new Map();
  let last: string | null = null;
  const body = eachLine(source, (line) => {
    const found = NOTE_DEFINITION.exec(line);
    if (found && !notes.has(found[1])) { last = found[1]; notes.set(last, found[2].trim()); return null; }
    if (last && /^(\s{2,}|\t)\S/.test(line)) { notes.set(last, `${notes.get(last)} ${line.trim()}`.trim()); return null; }
    last = null;
    return line;
  });
  return { body, notes };
}

const md = new MarkdownIt("commonmark", { html: false, breaks: false }).enable(["table", "strikethrough"]);
// “Text” above a line of dashes is a paragraph and a divider, and indented text is ordinary text.
md.disable(["lheading", "code", "html_block", "html_inline"]);
md.inline.ruler.before("autolink", "line_break", (state, silent) => {
  const found = /^<br\s*\/?>/i.exec(state.src.slice(state.pos, state.pos + 8));
  if (!found) return false;
  if (!silent) state.push("hardbreak", "br", 0);
  state.pos += found[0].length;
  return true;
});
md.inline.ruler.before("link", "note", (state, silent) => {
  const found = /^\[\^([^\]\s]{1,40})\]/.exec(state.src.slice(state.pos, state.pos + 44));
  if (!found) return false;
  if (!silent) state.push("note", "", 0).meta = { id: found[1], text: (state.env.notes as Notes | undefined)?.get(found[1]) ?? "" };
  state.pos += found[0].length;
  return true;
});
/** A note written in place: ^[words]. */
md.inline.ruler.before("link", "note_here", (state, silent) => {
  if (state.src.charCodeAt(state.pos) !== 94 || state.src.charCodeAt(state.pos + 1) !== 91) return false;
  const end = state.md.helpers.parseLinkLabel(state, state.pos + 1); if (end < 0) return false;
  const text = state.src.slice(state.pos + 2, end).trim(); if (!text) return false;
  if (!silent) state.push("note", "", 0).meta = { id: `here-${text.slice(0, 60)}`, text };
  state.pos = end + 1; return true;
});
/** Words with a font or a size of their own: [words]{font=lora size=large}. Only names from the lists count; anything else stays plain text. */
export const lookRule: Parameters<MarkdownIt["inline"]["ruler"]["before"]>[2] = (state, silent) => {
  if (state.src.charCodeAt(state.pos) !== 91) return false;
  const end = state.md.helpers.parseLinkLabel(state, state.pos); if (end < 0) return false;
  const found = /^\{((?:font|size)=[a-z-]+(?: (?:font|size)=[a-z-]+)?)\}/.exec(state.src.slice(end + 1, end + 60)), look = found && lookOf(found[1]); if (!found || !look || (!look.font && !look.size)) return false;
  if (!silent) { const max = state.posMax, from = state.pos; state.push("look_open", "span", 1).meta = look; state.pos = from + 1; state.posMax = end; state.md.inline.tokenize(state); state.push("look_close", "span", -1); state.posMax = max; }
  state.pos = end + 1 + found[0].length; return true;
};
md.inline.ruler.before("link", "look", lookRule);
md.core.ruler.push("figures_and_verse", (state) => {
  const out: Token[] = [];
  let quote = 0;
  for (let i = 0; i < state.tokens.length; i++) {
    const token = state.tokens[i];
    if (token.type === "blockquote_open") quote++;
    if (token.type === "blockquote_close") quote--;
    // Each line of a quotation is kept as its own line, as verses are written.
    if (quote && token.type === "inline") for (const child of token.children ?? []) if (child.type === "softbreak") child.type = "hardbreak";
    const inline = state.tokens[i + 1];
    if (token.type === "paragraph_open" && inline?.children?.some((c) => c.type === "image") && inline.children.every((c) => c.type === "image" || c.type.endsWith("break") || (c.type === "text" && !c.content.trim()))) {
      for (const child of inline.children) {
        if (child.type !== "image") continue;
        const figure = new state.Token("figure", "figure", 0);
        figure.block = true;
        figure.meta = pictureOf(child);
        out.push(figure);
      }
      i += 2;
      continue;
    }
    out.push(token);
  }
  state.tokens = out;
});

export type Picture = { src: string; alt: string; caption: string; credit: string };
const CREDIT = /^([\s\S]*?)\s*\(Credit: ([^()]*(?:\([^()]*\)[^()]*)*)\)$/;
export const pictureOf = (token: Token): Picture => {
  const title = String(token.attrGet("title") ?? ""), parts = CREDIT.exec(title);
  return { src: String(token.attrGet("src") ?? ""), alt: token.content, caption: (parts ? parts[1] : title).trim(), credit: (parts?.[2] ?? "").trim() };
};
export const pictureTitle = ({ caption, credit }: Pick<Picture, "caption" | "credit">) => [caption.trim(), credit.trim() && `(Credit: ${credit.trim()})`].filter(Boolean).join(" ");

export function parseMarkdown(source: string): { tokens: Token[]; notes: Notes } {
  const { body, notes } = takeNotes(source.replace(/\r\n?/g, "\n"));
  return { tokens: md.parse(tidyLists(body), { notes }), notes };
}
/** One line of text with bold, italics and links, as used inside a footnote or a caption. */
export const parseInline = (text: string): Token[] => md.parseInline(text, {})[0]?.children ?? [];

const plainOf = (tokens: Token[]): string => tokens.map((t) => (t.type === "softbreak" || t.type === "hardbreak" ? " " : t.type === "image" || t.type === "note" ? "" : t.children?.length ? plainOf(t.children) : t.content)).join("");

export type Heading = { id: string; level: number; text: string };
export const headingId = (text: string, used: Set<string>): string => {
  const base = text.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}\p{M}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "section";
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  used.add(id);
  return id;
};
export function headingsOf(tokens: Token[]): Heading[] {
  const used = new Set<string>();
  return tokens.flatMap((t, i) => {
    if (t.type !== "heading_open") return [];
    const text = plainOf(tokens[i + 1].children ?? []).trim();
    return [{ id: headingId(text, used), level: Number(t.tag.slice(1)), text }];
  });
}

/** The words only, one block per line, for counting, summaries and searching. */
export function plainText(source: string): string {
  return parseMarkdown(source).tokens.filter((t) => t.type === "inline" || t.type === "fence").map((t) => (t.children ? plainOf(t.children) : t.content).trim()).filter(Boolean).join("\n");
}
export const countWords = (source: string): number => plainText(source).match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’-]*/gu)?.length ?? 0;

export const GURMUKHI = /[\u0A00-\u0A7F]/;
/** True when most of the letters are Gurmukhi, so the whole line is set as Gurmukhi. */
export const mostlyGurmukhi = (text: string): boolean => {
  const letters = text.match(/\p{L}/gu)?.length ?? 0, gurmukhi = text.match(/[\u0A05-\u0A39\u0A59-\u0A5E\u0A72-\u0A74]/g)?.length ?? 0;
  return gurmukhi > 0 && gurmukhi / Math.max(letters, 1) > 0.6;
};
export { plainOf };
