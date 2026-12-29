import "server-only";

import MarkdownIt from "markdown-it";
import { lookClass } from "@/lib/reading-look";
import { lookRule } from "@/lib/rich-text/markdown";

/**
 * Turns a chapter into safe HTML for the reader. Raw HTML in a chapter is never passed through. Gurmukhi is marked so
 * it gets its own typeface and is read out correctly, and each register code becomes a citation the reader can open.
 */
const md = new MarkdownIt({ html: false, linkify: true, typographer: false });
md.linkify.set({ fuzzyLink: false, fuzzyEmail: false });

// Fonts, sizes and notes that a person added on the website.
md.inline.ruler.before("link", "look", lookRule);
md.renderer.rules.look_open = (tokens, i) => { const l = tokens[i].meta as { font: string | null; size: string | null }; return `<span class="${lookClass([l.font && `font=${l.font}`, l.size && `size=${l.size}`].filter(Boolean).join(" ")) ?? ""}">`; };
md.renderer.rules.look_close = () => "</span>";
md.inline.ruler.before("link", "note_here", (state, silent) => {
  if (state.src.charCodeAt(state.pos) !== 94 || state.src.charCodeAt(state.pos + 1) !== 91) return false;
  const end = state.md.helpers.parseLinkLabel(state, state.pos + 1); if (end < 0) return false;
  if (!silent) state.push("note", "", 0).content = state.src.slice(state.pos + 2, end).replace(/[*_`\\]/g, "").trim();
  state.pos = end + 1; return true;
});
md.renderer.rules.note = (tokens, i) => `<span class="ck"><button type="button" class="ck-n" data-note aria-expanded="false" aria-label="Source: ${esc(tokens[i].content)}"></button><span class="ck-say" hidden>${decorate(tokens[i].content)}</span></span>`;

const CODE = /\b(?:[A-Z][A-Z0-9]{2,}(?:-[A-Z]\d{2})?-(?:WS|OUT-|VF|[SCLVWARM])\d{2,3}|HC-U?\d{2})\b/g;
const GURMUKHI = /[\u0A00-\u0A7F][\u0A00-\u0A7F\s।॥,;:0-9()'’–-]*[\u0A00-\u0A7F।॥]|[\u0A00-\u0A7F]/g;
const esc = md.utils.escapeHtml;

let figures: string[] = [], figure = 0;
let numbers: Record<string, number> = {}; // set for one render at a time; rendering never pauses
const cite = (c: string) => `<button type="button" class="ks-cite" data-ref="${c}"${numbers[c] ? ` data-n="${numbers[c]}" aria-label="Source ${numbers[c]}, ${c}"` : ""}><span>${c}</span></button>`;
const decorate = (text: string) => esc(text).replace(GURMUKHI, (g) => `<span lang="pa">${g}</span>`).replace(CODE, cite)
  .replace(/\uE001/g, '<span class="ks-known">Known mistake</span>').replace(/\uE002/g, '<span class="ks-known">Known mistake in how this Gurbani is given</span>');

md.renderer.rules.text = (tokens, i) => decorate(tokens[i].content);
md.renderer.rules.code_inline = (tokens, i) => {
  const t = tokens[i].content.trim();
  if (/^https?:\/\/\S+$/.test(t)) { let host = "source"; try { host = new URL(t).hostname.replace(/^www\./, ""); } catch { return esc(t); } return `<a href="${esc(t)}" target="_blank" rel="noopener noreferrer">${esc(host)}</a>`; }
  // The research puts quoted Gurbani and register codes in code marks. Neither is computer code.
  return /[\u0A00-\u0A7F]/.test(t) || new RegExp(`^${CODE.source}$`).test(t) ? decorate(t) : `<span class="ks-quoted">${decorate(t)}</span>`;
};
md.renderer.rules.link_open = (tokens, i, options, _env, self) => { if (/^\/(?!\/)/.test(tokens[i].attrGet("href") ?? "")) return self.renderToken(tokens, i, options); tokens[i].attrSet("target", "_blank"); tokens[i].attrSet("rel", "noopener noreferrer"); return self.renderToken(tokens, i, options); };
// A diagram in a chapter is written as drawing code. The drawing itself comes from the chapter's dataset, in the same order.
const plainFence = md.renderer.rules.fence!;
md.renderer.rules.fence = (tokens, i, options, env, self) => {
  if (tokens[i].info.trim() !== "mermaid") return plainFence(tokens, i, options, env, self);
  return figures[figure++] ?? '<p class="ks-note">This chapter has a diagram here that this page cannot draw yet. </p>';
};
md.renderer.rules.table_open = () => '<div class="ks-table" tabindex="0"><table>';
md.renderer.rules.table_close = () => "</table></div>";

export interface ChapterPart { html: string; toc: { id: string; title: string; depth: number }[] }

export function chapterHtml(markdown: string, prefix: string, sourceNumbers: Record<string, number> = {}, drawings: string[] = []): ChapterPart {
  numbers = sourceNumbers; figures = drawings; figure = 0;
  const tokens = md.parse(markdown.replace(/^\s*---\s*$/gm, ""), {}), toc: ChapterPart["toc"] = [];
  let n = 0;
  tokens.forEach((t, i) => {
    if (t.type !== "heading_open" && t.type !== "heading_close") return;
    const level = Math.min(5, Math.max(3, Number(t.tag[1]) + 1));
    t.tag = `h${level}`;
    if (t.type !== "heading_open") return;
    const id = `${prefix}-${(n += 1)}`;
    t.attrSet("id", id);
    const title = tokens[i + 1].content.replace(/[*`]/g, "").replace(CODE, "").replace(/[\uE001\uE002]/g, "").replace(/\(\s*[–|,\s]*(E1–E7[^)]*)?\)/g, "").replace(/\s+/g, " ").trim();
    toc.push({ id, title, depth: level });
  });
  return { html: md.renderer.render(tokens, md.options, {}), toc };
}
