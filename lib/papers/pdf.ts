import "server-only";

import path from "node:path";
import PDFDocument from "pdfkit";
import { mostlyGurmukhi, parseMarkdown, plainOf, type Token } from "@/lib/rich-text/markdown";
import { GRADES, gradesIn } from "./grades";
import { CITE_CLOSE, CITE_OPEN } from "./rules";
import { citeAs, longDate, paperUrl } from "./cite";
import type { PaperCard, PaperVersion } from "./types";

/**
 * A paper as a PDF. It is made from the stored version and nothing else, so the same version always gives the same
 * pages. Gurmukhi is set with its own font and joined properly, so vowel signs sit where they belong.
 */
const FONTS = path.join(process.cwd(), "assets", "paper-fonts");
const FILES = { r: "NotoSerif_400Regular", b: "NotoSerif_700Bold", i: "NotoSerif_400Regular_Italic", bi: "NotoSerif_700Bold_Italic", pa: "NotoSerifGurmukhi_400Regular", pab: "NotoSerifGurmukhi_700Bold", ar: "NotoNaskhArabic_400Regular" } as const;
type Face = keyof typeof FILES;
type Style = { bold?: boolean; italic?: boolean; link?: string; goTo?: string; raise?: boolean; color?: string };
type Run = { text: string; style: Style } | "break";
type Piece = { text: string; face: Face; size: number; width: number; style: Style; space: boolean };
const INK = "#1f1b16", QUIET = "#655d52", LINK = "#7a3d00", RULE = "#cfc6b6";
const faceOf = (ch: string, before: Face | null): "pa" | "ar" | "latin" => (/[\u0A00-\u0A7F]/.test(ch) ? "pa" : /[।॥]/.test(ch) ? "pa" : /[\u0600-\u06FF]/.test(ch) ? "ar" : /[\u200c\u200d]/.test(ch) && before === "pa" ? "pa" : "latin");
function runsOf(tokens: Token[], base: Style = {}): Run[] {
  const out: Run[] = [], stack: Style[] = [base];
  for (const t of tokens) {
    const now = stack[stack.length - 1];
    if (t.nesting === 1) { stack.push({ ...now, ...(t.type === "strong_open" ? { bold: true } : t.type === "em_open" ? { italic: true } : t.type === "link_open" && /^https?:/i.test(String(t.attrGet("href"))) ? { link: String(t.attrGet("href")), color: LINK } : {}) }); continue; }
    if (t.nesting === -1) { stack.pop(); continue; }
    if (t.type === "softbreak") out.push({ text: " ", style: now }); else if (t.type === "hardbreak") out.push("break");
    else if (t.type === "text" || t.type === "code_inline") for (const [i, part] of t.content.split(new RegExp(`${CITE_OPEN}(\\d+)${CITE_CLOSE}`)).entries()) { if (part) out.push(i % 2 ? { text: `[${part}]`, style: { raise: true, goTo: `ref-${part}`, color: LINK } } : { text: part, style: now }); }
  }
  return out;
}

export function paperPdf(card: PaperCard, v: PaperVersion): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margins: { top: 72, bottom: 72, left: 72, right: 72 }, bufferPages: true, lang: "en-GB", displayTitle: true, font: path.join(FONTS, `${FILES.r}.ttf`), info: { Title: v.title, Author: v.byline, Subject: `LearnSikhi research paper, version ${v.n}`, Creator: "LearnSikhi", CreationDate: new Date(v.approved_at), ModDate: new Date(v.approved_at) } } as PDFKit.PDFDocumentOptions);
  const chunks: Buffer[] = [], done = new Promise<Buffer>((resolve, reject) => { doc.on("data", (c: Buffer) => chunks.push(c)); doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject); });
  for (const [k, f] of Object.entries(FILES)) doc.registerFont(k, path.join(FONTS, `${f}.ttf`));
  // The same words come up again and again, so each is measured once.
  const measured = new Map<string, number>();
  const widthOf = (face: Face, size: number, text: string) => { const key = face + text; let w = measured.get(key); if (w === undefined) { w = doc.font(face).fontSize(100).widthOfString(text); measured.set(key, w); } return (w * size) / 100; };
  const L = 72, R = doc.page.width - 72, bottom = doc.page.height - 72;
  let y = 72;
  const room = (h: number) => { if (y + h > bottom) { doc.addPage(); y = 72; } };

  /** Splits runs into words, each in the font its letters need. */
  function pieces(runs: Run[], size: number): (Piece | "break")[] {
    const out: (Piece | "break")[] = [];
    let space = false;
    for (const run of runs) {
      if (run === "break") { out.push("break"); space = false; continue; }
      for (const word of run.text.split(/(\s+)/)) {
        if (!word) continue;
        if (/^\s+$/.test(word)) { space = true; continue; }
        let text = "", kind: ReturnType<typeof faceOf> | null = null;
        const push = () => {
          if (!text || !kind) return;
          const { bold, italic, raise } = run.style, face: Face = kind === "pa" ? (bold ? "pab" : "pa") : kind === "ar" ? "ar" : bold ? (italic ? "bi" : "b") : italic ? "i" : "r", s = raise ? size * 0.68 : kind === "pa" ? size * 1.06 : size;
          out.push({ text, face, size: s, width: widthOf(face, s, text), style: run.style, space }); space = false; text = "";
        };
        for (const ch of word) { const k = faceOf(ch, kind === "pa" ? "pa" : null); if (k !== kind) { push(); kind = k; } text += ch; }
        push();
      }
    }
    return out;
  }
  /** Breaks runs into lines that fit. */
  function layout(runs: Run[], width: number, size: number): { lines: Piece[][]; gap: number } {
    const gap = widthOf("r", size, " "), lines: Piece[][] = [[]], all = pieces(runs, size);
    let used = 0;
    for (let i = 0; i < all.length; i += 1) {
      const p = all[i], line = lines[lines.length - 1];
      if (p === "break") { lines.push([]); used = 0; continue; }
      // Pieces with no space between them are one word, so they stay together.
      let whole = p.width; if (p.space || !line.length) for (let j = i + 1; j < all.length; j += 1) { const q = all[j]; if (q === "break" || q.space) break; whole += q.width; }
      const before = p.space && line.length ? gap : 0;
      if (used + before + Math.min(whole, width) > width && line.length && (p.space || used + p.width > width)) { lines.push([]); used = 0; }
      if (p.width > width) { // a very long word, such as a web address
        let part = "";
        for (const ch of p.text) { if (part && widthOf(p.face, p.size, part + ch) > width) { lines[lines.length - 1].push({ ...p, text: part, width: widthOf(p.face, p.size, part), space: false }); lines.push([]); part = ""; } part += ch; }
        const w = widthOf(p.face, p.size, part); lines[lines.length - 1].push({ ...p, text: part, width: w, space: false }); used = w; continue;
      }
      used += (lines[lines.length - 1].length ? before : 0) + p.width; lines[lines.length - 1].push(p);
    }
    return { lines, gap };
  }
  function paragraph(runs: Run[], { x = L, width = R - L, size = 10.5, lead = 1.55, after = 7, keep = 2 } = {}): void {
    const { lines, gap } = layout(runs, width, size), lh = size * lead;
    room(lh * Math.min(keep, lines.length));
    for (const line of lines) {
      room(lh);
      const base = y + size * 1.12;
      let at = x;
      // Neighbouring words in the same style are written as one piece, so text copied from the PDF keeps its spaces.
      for (let i = 0; i < line.length;) {
        const p = line[i];
        let text = p.text, w = p.width, j = i + 1;
        if (i && p.space) at += gap;
        while (j < line.length && line[j].face === p.face && line[j].size === p.size && line[j].style === p.style) { text += (line[j].space ? " " : "") + line[j].text; w += (line[j].space ? widthOf(p.face, p.size, " ") : 0) + line[j].width; j += 1; }
        // Joined Gurmukhi is drawn in a different order from how it is written. The written form goes with it, for copying and screen readers.
        const marked = p.face === "pa" || p.face === "pab" || p.face === "ar"; if (marked) doc.markContent("Span", { actual: text } as PDFKit.Mixins.MarkingOptions);
        doc.font(p.face).fontSize(p.size).fillColor(p.style.color ?? INK).text(text, at, base - (p.style.raise ? size * 0.32 : 0), { lineBreak: false, baseline: "alphabetic" });
        if (marked) doc.endMarkedContent();
        if (p.style.link) doc.link(at, y, w, lh, p.style.link);
        if (p.style.goTo) doc.goTo(at, y, w, lh, p.style.goTo);
        at += w; i = j;
      }
      y += lh;
    }
    y += after;
  }
  const plain = (text: string, style: Style = {}): Run[] => [{ text, style }];
  const heading = (text: string, size: number, before: number, dest?: string) => { if (y > 80) y += before; room(size * 1.4 + 40); if (dest) doc.addNamedDestination(dest, "XYZ", null, y, null); paragraph(plain(text, { bold: true }), { size, lead: 1.35, after: size * 0.4 }); };

  function table(rows: { head: boolean; cells: Token[][] }[], x: number, width: number) {
    const n = Math.max(...rows.map((r) => r.cells.length)), size = 8.5, pad = 4, long = Array.from({ length: n }, (_, c) => Math.min(60, Math.max(8, ...rows.map((r) => plainOf(r.cells[c] ?? []).length)))), sum = long.reduce((a, b) => a + b, 0), widths = long.map((l) => (0.35 / n + 0.65 * (l / sum)) * width);
    for (const row of rows) {
      const cells = row.cells.map((c) => runsOf(c, row.head ? { bold: true } : {})), height = Math.max(...cells.map((c, k) => layout(c, widths[k] - pad * 2, size).lines.length)) * size * 1.4 + pad * 2;
      room(Math.min(height, bottom - 72));
      const top = y; let x0 = x;
      cells.forEach((c, k) => { y = top + pad; paragraph(c, { x: x0 + pad, width: widths[k] - pad * 2, size, lead: 1.4, after: 0 }); x0 += widths[k]; });
      y = top + height; doc.moveTo(x, y).lineTo(x + width, y).lineWidth(0.5).strokeColor(RULE).stroke();
    }
    y += 10;
  }
  function body(markdown: string) {
    const { tokens } = parseMarkdown(markdown), lists: { n: number | null }[] = [];
    let quote = 0, marker = "", title = false, rows: { head: boolean; cells: Token[][] }[] | null = null, head = false;
    tokens.forEach((t) => {
      const x = L + lists.length * 16 + quote * 16, width = R - x;
      switch (t.type) {
        case "bullet_list_open": lists.push({ n: null }); break;
        case "ordered_list_open": lists.push({ n: Number(t.attrGet("start") ?? 1) }); break;
        case "bullet_list_close": case "ordered_list_close": lists.pop(); break;
        case "list_item_open": { const l = lists.at(-1)!; marker = l.n === null ? "•" : `${l.n++}.`; break; }
        case "blockquote_open": quote += 1; break; case "blockquote_close": quote -= 1; break;
        case "table_open": rows = []; break; case "table_close": table(rows!, x, width); rows = null; break;
        case "thead_open": head = true; break; case "thead_close": head = false; break;
        case "tr_open": rows!.push({ head, cells: [] }); break;
        case "heading_open": title = true; break; case "heading_close": title = false; break;
        case "hr": y += 6; break;
        case "fence": paragraph(plain(t.content), { x, width, size: 9 }); break;
        case "inline": {
          const own = t.children ?? [];
          if (rows) { rows.at(-1)!.cells.push(own); break; }
          if (marker) { room(33); doc.font("r").fontSize(10.5).fillColor(INK).text(marker, x - 16, y + 10.5 * 1.12, { lineBreak: false, baseline: "alphabetic" }); marker = ""; }
          paragraph(runsOf(own, title ? { bold: true } : {}), { x, width, size: quote && mostlyGurmukhi(plainOf(own)) ? 12.5 : 10.5, after: lists.length ? 4 : 7 }); break;
        }
        default:
      }
    });
  }

  paragraph(plain("LearnSikhi · SikhStacks research paper", { color: QUIET }), { size: 9, after: 16 });
  paragraph(plain(v.title, { bold: true }), { size: 23, lead: 1.25, after: 10 });
  paragraph(plain(v.byline), { size: 12, after: 3 });
  paragraph(plain(`Version ${v.n}, approved ${longDate(v.approved_at)}`, { color: QUIET }), { size: 10, after: 3 });
  paragraph([{ text: paperUrl(v.slug, v.n), style: { link: paperUrl(v.slug, v.n), color: LINK } }], { size: 9, after: 10 });
  if (v.left_out) paragraph(plain(`${v.left_out} ${v.left_out === 1 ? "part of this chapter is" : "parts of this chapter are"} not included, because ${v.left_out === 1 ? "it has" : "they have"} not been approved.`, { color: QUIET }), { size: 9.5, after: 10 });
  doc.moveTo(L, y).lineTo(R, y).lineWidth(0.7).strokeColor(RULE).stroke(); y += 14;
  heading("In plain words", 17, 0);
  for (const s of v.plain) { heading(s.heading, 12.5, 4); body(s.markdown); }
  heading("The research", 17, 18);
  for (const s of v.academic) { heading(s.heading, 12.5, 8); body(s.markdown); }
  const grades = gradesIn([...v.plain, ...v.academic]);
  if (grades.length) { heading("What the evidence grades mean", 12.5, 12); for (const g of grades) paragraph([{ text: `${g}  `, style: { bold: true } }, { text: ` ${GRADES[g]}`, style: {} }], { after: 2 }); }
  heading("References", 17, 18);
  for (const r of v.references) { room(30); doc.addNamedDestination(`ref-${r.n}`, "XYZ", null, y, null); paragraph([{ text: `[${r.n}] `, style: { bold: true } }, { text: ` ${[r.author, r.title, r.locator].filter(Boolean).map((p) => String(p).replace(/\.$/, "")).join(". ")}. `, style: {} }, ...(r.url ? [{ text: ` ${r.url}`, style: { link: r.url, color: LINK } }] : [])], { size: 9.5, lead: 1.5, after: 5 }); }
  heading("Revision history", 17, 18);
  for (const e of card.versions.filter((x) => x.n <= v.n)) paragraph([{ text: `Version ${e.n}, ${longDate(e.approved_at)}. `, style: { bold: true } }, { text: ` ${e.note}`, style: {} }], { after: 4 });
  heading("How to cite this paper", 12.5, 12); paragraph(plain(citeAs(v)), { size: 9.5 });

  const { count } = doc.bufferedPageRange();
  for (let i = 0; i < count; i += 1) {
    doc.switchToPage(i); doc.page.margins.bottom = 0;
    doc.font("r").fontSize(8).fillColor(QUIET).text(`learnsikhi.com · version ${v.n}`, L, doc.page.height - 44, { lineBreak: false });
    const label = `${i + 1} of ${count}`; doc.text(label, R - doc.widthOfString(label), doc.page.height - 44, { lineBreak: false });
  }
  doc.end();
  return done;
}
