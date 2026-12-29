/** What an article can contain, and how it is read from and written back to Markdown. Used only by the editor. */
import type MarkdownIt from "markdown-it";
import { Schema, Slice, type MarkSpec, type Node as Doc, type NodeSpec } from "prosemirror-model";
import { defaultMarkdownSerializer, MarkdownParser, MarkdownSerializer, type MarkdownSerializerState, schema as base } from "prosemirror-markdown";
import { tableNodes } from "prosemirror-tables";
import { isFont, isWordSize, lookClass } from "../reading-look";
import { parseMarkdown, pictureTitle, type Picture, type Token } from "./markdown";

const text = (v: unknown) => (typeof v === "string" ? v : "");
const cell = { align: { default: null as string | null, getFromDOM: (dom: HTMLElement) => dom.style.textAlign || null, setDOMAttr: (v: unknown, attrs: Record<string, unknown>) => { if (v) attrs.style = `${text(attrs.style)}text-align:${v}`; } } };
const b = base.spec.nodes;
const nodes: Record<string, NodeSpec> = {
  doc: { content: "block+" },
  paragraph: b.get("paragraph")!,
  blockquote: b.get("blockquote")!,
  horizontal_rule: b.get("horizontal_rule")!,
  heading: b.get("heading")!,
  code_block: b.get("code_block")!,
  // New and pasted lists sit close together. Lists written with blank lines between their items keep them.
  ordered_list: { ...b.get("ordered_list")!, attrs: { order: { default: 1 }, tight: { default: true } }, parseDOM: [{ tag: "ol", getAttrs: (d) => ({ order: Number(d.getAttribute("start")) || 1, tight: true }) }] },
  bullet_list: { ...b.get("bullet_list")!, attrs: { tight: { default: true } }, parseDOM: [{ tag: "ul", getAttrs: () => ({ tight: true }) }] },
  list_item: b.get("list_item")!,
  figure: {
    group: "block", atom: true, draggable: true, attrs: { src: { default: "" }, alt: { default: "" }, caption: { default: "" }, credit: { default: "" } },
    toDOM: (n) => ["figure", { "data-src": n.attrs.src, "data-alt": n.attrs.alt, "data-caption": n.attrs.caption, "data-credit": n.attrs.credit }, ["img", { src: n.attrs.src, alt: n.attrs.alt }], ["figcaption", n.attrs.caption]],
    parseDOM: [{ tag: "figure[data-src]", getAttrs: (d) => ({ src: d.dataset.src, alt: d.dataset.alt, caption: d.dataset.caption, credit: d.dataset.credit }) }],
  },
  ...tableNodes({ tableGroup: "block", cellContent: "paragraph", cellAttributes: cell }),
  text: { group: "inline" },
  // A picture in the middle of a line keeps its place. New pictures are always figures.
  image: { ...b.get("image")!, parseDOM: [] },
  hard_break: b.get("hard_break")!,
  note: {
    group: "inline", inline: true, atom: true, attrs: { id: { default: "" }, text: { default: "" } },
    toDOM: (n) => ["sup", { class: "rt-noteref", "data-note": n.attrs.text, "data-id": n.attrs.id, title: n.attrs.text || "Empty note" }, "*"],
    parseDOM: [{ tag: "sup[data-note]", getAttrs: (d) => ({ id: d.dataset.id ?? "", text: d.dataset.note ?? "" }) }],
  },
};
const marks: Record<string, MarkSpec> = {
  look: {
    attrs: { font: { default: null }, size: { default: null } },
    toDOM: (mark) => ["span", { class: lookClass([mark.attrs.font && `font=${mark.attrs.font}`, mark.attrs.size && `size=${mark.attrs.size}`].filter(Boolean).join(" ")) ?? "", "data-font": mark.attrs.font, "data-size": mark.attrs.size }, 0],
    parseDOM: [{ tag: "span[data-font], span[data-size]", getAttrs: (d) => { const font = d.getAttribute("data-font"), size = d.getAttribute("data-size"), a = { font: isFont(font) ? font : null, size: isWordSize(size) ? size : null }; return a.font || a.size ? a : false; } }],
  },
  link: base.spec.marks.get("link")!, strong: base.spec.marks.get("strong")!, em: base.spec.marks.get("em")!,
  strike: { parseDOM: [{ tag: "s" }, { tag: "del" }, { style: "text-decoration=line-through" }], toDOM: () => ["s", 0] },
  code: base.spec.marks.get("code")!,
};
export const schema = new Schema({ nodes, marks });

/** Italics inside italics say nothing more, and the editor has one italic: only the outer pair is kept. */
function flat(children: Token[]): Token[] {
  const depth: Record<string, number> = {};
  return children.filter((c) => {
    if (!/^(em|strong|s)_/.test(c.type)) return true;
    const mark = c.type.split("_")[0], before = depth[mark] ?? 0;
    depth[mark] = before + c.nesting;
    return c.nesting === 1 ? before === 0 : before === 1;
  });
}
/** Table cells hold one paragraph in the editor, which Markdown leaves unsaid. */
function forEditor(tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (const t of tokens) {
    if (t.children) t.children = flat(t.children);
    if (t.type === "inline" && /^t[hd]_open$/.test(out[out.length - 1]?.type ?? "")) {
      const make = (type: string, nesting: 1 | -1) => Object.assign(Object.create(Object.getPrototypeOf(t)) as Token, t, { type, tag: "p", nesting, children: null, content: "", attrs: null });
      out.push(make("paragraph_open", 1), t, make("paragraph_close", -1));
    } else out.push(t);
  }
  return out;
}
const tight = (tokens: Token[], i: number) => { while (++i < tokens.length) if (tokens[i].type !== "list_item_open") return tokens[i].hidden; return false; };
const align = (t: Token) => ({ align: /text-align:\s*(left|center|right)/.exec(text(t.attrGet("style")))?.[1] ?? null });
const parser = new MarkdownParser(schema, { parse: (source: string) => forEditor(parseMarkdown(source).tokens) } as unknown as MarkdownIt, {
  blockquote: { block: "blockquote" }, paragraph: { block: "paragraph" }, list_item: { block: "list_item" },
  bullet_list: { block: "bullet_list", getAttrs: (_, tokens, i) => ({ tight: tight(tokens, i) }) },
  ordered_list: { block: "ordered_list", getAttrs: (t, tokens, i) => ({ order: Number(t.attrGet("start")) || 1, tight: tight(tokens, i) }) },
  heading: { block: "heading", getAttrs: (t) => ({ level: Number(t.tag.slice(1)) }) },
  code_block: { block: "code_block", noCloseToken: true }, fence: { block: "code_block", getAttrs: (t) => ({ params: t.info || "" }), noCloseToken: true },
  hr: { node: "horizontal_rule" }, figure: { node: "figure", getAttrs: (t) => t.meta as Picture }, hardbreak: { node: "hard_break" },
  image: { node: "image", getAttrs: (t) => ({ src: t.attrGet("src"), title: t.attrGet("title") || null, alt: t.content || null }) },
  note: { node: "note", getAttrs: (t) => t.meta as { id: string; text: string } },
  table: { block: "table" }, thead: { ignore: true }, tbody: { ignore: true }, tr: { block: "table_row" }, th: { block: "table_header", getAttrs: align }, td: { block: "table_cell", getAttrs: align },
  look: { mark: "look", getAttrs: (t) => t.meta as { font: string | null; size: string | null } }, em: { mark: "em" }, strong: { mark: "strong" }, s: { mark: "strike" }, code_inline: { mark: "code", noCloseToken: true },
  link: { mark: "link", getAttrs: (t) => ({ href: t.attrGet("href"), title: t.attrGet("title") || null }) },
});

let inCell = false;
function cellText(state: MarkdownSerializerState, node: Doc): string {
  const s = state as unknown as { out: string; delim: string; closed: unknown };
  const keep = { out: s.out, delim: s.delim, closed: s.closed };
  Object.assign(s, { out: "", delim: "", closed: null });
  inCell = true;
  try { node.forEach((p, _, i) => { if (i) s.out += "<br>"; state.renderInline(p); }); return s.out.replace(/\\?\|/g, "\\|").replace(/\s*\n\s*/g, " ").trim(); }
  finally { inCell = false; Object.assign(s, keep); }
}
const { nodes: n, marks: m } = defaultMarkdownSerializer;
const writer = new MarkdownSerializer(
  {
    ...n,
    bullet_list: (state, node) => state.renderList(node, "  ", () => "- "),
    horizontal_rule: (state, node) => { state.write("---"); state.closeBlock(node); },
    // Items inside a line are added with text(), not write(): write() puts the gap that belongs before the paragraph
    // in the middle of it (prosemirror-markdown 1.14).
    text: (state, node, parent, index) => {
      const words = node.text ?? "", first = index > 0 ? parent.child(index - 1).type.name === "hard_break" : parent.type.name === "paragraph" && !node.marks.length && !inCell;
      if ((state as unknown as { inAutolink?: boolean }).inAutolink) return state.text(words, false);
      const safe = state.esc(words, first);
      state.text(first ? safe.replace(/^(\s*\d+)([.)])(?=\s|$)/, "$1\\$2").replace(/^\+(?=\s|$)/, "\\+") : safe, false);
    },
    hard_break: (state, node, parent, index) => {
      for (let i = index + 1; i < parent.childCount; i++) if (parent.child(i).type !== node.type) { state.text(inCell ? "<br>" : "\\\n", false); return; }
    },
    image: (state, node) => state.text(`![${state.esc(node.attrs.alt || "")}](${String(node.attrs.src).replace(/[()\s]/g, encodeURIComponent)}${node.attrs.title ? ` "${String(node.attrs.title).replace(/"/g, '\\"')}"` : ""})`, false),
    figure: (state, node) => {
      const title = pictureTitle(node.attrs as Picture).replace(/"/g, '\\"');
      if (node.attrs.src) { state.write(`![${state.esc(node.attrs.alt || "")}](${String(node.attrs.src).replace(/[()\s]/g, encodeURIComponent)}${title ? ` "${title}"` : ""})`); state.closeBlock(node); }
    },
    note: (state, node) => state.text(`\u0000${JSON.stringify([node.attrs.id, node.attrs.text])}\u0000`, false),
    table: (state, node) => {
      const rows: string[][] = [];
      node.forEach((row) => { const cells: string[] = []; row.forEach((c) => { cells.push(cellText(state, c)); for (let i = 1; i < (c.attrs.colspan ?? 1); i++) cells.push(""); }); rows.push(cells); });
      const width = Math.max(...rows.map((r) => r.length)), line = (r: string[]) => `| ${Array.from({ length: width }, (_, i) => r[i] || " ").join(" | ")} |`;
      const rule = Array.from({ length: width }, (_, i) => ({ left: ":---", center: ":---:", right: "---:" })[text(node.firstChild?.maybeChild(i)?.attrs.align)] ?? "---");
      [line(rows[0]), `| ${rule.join(" | ")} |`, ...rows.slice(1).map(line)].forEach((l) => { state.ensureNewLine(); state.write(l); });
      state.closeBlock(node);
    },
  },
  { ...m, look: { open: "[", close: (_s, mark) => `]{${[mark.attrs.font && `font=${mark.attrs.font}`, mark.attrs.size && `size=${mark.attrs.size}`].filter(Boolean).join(" ")}}`, expelEnclosingWhitespace: true }, strike: { open: "~~", close: "~~", mixable: true, expelEnclosingWhitespace: true } },
  { escapeExtraCharacters: /&(?=#?\w+;)|<(?=br\s*\/?>)/gi, strict: false },
);

export const fromMarkdown = (source: string): Doc => parser.parse(source || "") ?? schema.topNodeType.createAndFill()!;

/** Markdown as a piece that can be pasted or inserted: a single paragraph joins the line it lands in. */
export const sliceOf = (source: string): Slice => Slice.maxOpen(fromMarkdown(source).content);

/** Writes the document as Markdown. Footnotes are numbered in reading order and listed at the end. */
export function toMarkdown(doc: Doc): string {
  const notes = new Map<string, { n: number; text: string }>();
  const body = writer.serialize(doc).replace(/\u0000(\[.*?\])\u0000/g, (_, raw: string) => {
    const [id, value] = JSON.parse(raw) as [string, string];
    const key = id ? `${id}\n${value}` : `new-${notes.size}`;
    if (!notes.has(key)) notes.set(key, { n: notes.size + 1, text: value });
    return `[^${notes.get(key)!.n}]`;
  });
  const list = [...notes.values()].filter((x) => x.text.trim()).map((x) => `[^${x.n}]: ${x.text.replace(/\s*\n\s*/g, " ").trim()}`);
  return [body.trim(), list.join("\n")].filter(Boolean).join("\n\n");
}
