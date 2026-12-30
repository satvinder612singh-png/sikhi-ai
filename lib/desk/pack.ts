import { gunzipSync, strFromU8, strToU8, unzipSync, zip, type AsyncZippable } from "fflate";
import { compare, contentSha, countWords, GURUS, ID, KINDS, safeState, sameWords, shaOf, type Content, type Fact, type FileInfo, type Item, type Kind, type Told, type Version } from "./types";

/**
 * Reads research in the browser before anything is sent: a LearnSikhi research package, an older LearnSikhi research file, any ZIP, or single files.
 * Nothing is changed in the words. The original of every Word, PDF or picture file is kept beside the words that were read from it.
 */
export const FORMAT = "learnsikhi-research";
export type Raw = { path: string; data: Uint8Array };
export type Rec = { told: Told; content: Content; older: { sha: string; content: Content }[]; /** The original file, where the words alone are not the whole of it. */ original?: Uint8Array; /** It came as a loose file, so its number was made from its name. */ loose?: true };
export type Upload = { name: string; by: string; recs: Rec[]; notes: string[] };
type Hints = { g?: string; b?: string; by?: string; pdf?: (data: Uint8Array) => Promise<string> };
export class Wrong extends Error {}
const MB = 1024 * 1024, ONE = 80 * MB, ALL = 600 * MB, MOST = 10_000;

/** Only plain paths inside the archive. Anything that points somewhere else is refused. */
export function safePath(p: string): string | null { const s = p.replace(/\\/g, "/").normalize("NFC"); return !s || s.length > 400 || /[\u0000-\u001f]/.test(s) || s.startsWith("/") || /^[A-Za-z]:/.test(s) || s.split("/").some((x) => x === ".." || x === ".") ? null : s; }
export function openZip(data: Uint8Array): Raw[] {
  let n = 0, all = 0; const bad: string[] = []; let out: Record<string, Uint8Array>;
  try {
    out = unzipSync(data, { filter: (f) => {
      if (f.name.endsWith("/") || /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)/.test(f.name)) return false; if (!safePath(f.name)) { bad.push(f.name); return false; }
      n += 1; all += f.originalSize; if (n > MOST) throw new Wrong("This archive has more than 10,000 files. Split it into smaller ones."); if (f.originalSize > ONE) throw new Wrong(`${f.name} is larger than 80 MB when it is opened.`); if (all > ALL || (f.originalSize > 20 * MB && f.originalSize > f.size * 300)) throw new Wrong("This archive becomes far too large when it is opened, so it was not opened."); return true; } });
  } catch (e) { if (e instanceof Wrong) throw e; throw new Wrong("This ZIP file is damaged. Download it again, or make it again."); }
  if (bad.length) throw new Wrong(`This archive has an unsafe path (${bad[0].slice(0, 60)}). It was not opened.`);
  return Object.entries(out).map(([path, d]) => ({ path: safePath(path)!, data: d }));
}
export function openGzip(data: Uint8Array): Uint8Array { const n = data.length, size = data[n - 4] | (data[n - 3] << 8) | (data[n - 2] << 16) | (data[n - 1] << 24); if (size < 0 || size > ONE) throw new Wrong("This file becomes far too large when it is opened."); try { return gunzipSync(data); } catch { throw new Wrong("This file is damaged."); } }
export function textOf(d: Uint8Array): string | null { try { const s = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(d); return s.includes("\u0000") ? null : s; } catch { return null; } }

const ext = (p: string) => /\.([a-z0-9]+)$/i.exec(p)?.[1].toLowerCase() ?? "", base = (p: string) => p.split("/").pop() ?? p, slug = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const TEXT = ["md", "markdown", "txt", "csv", "json", "geojson", "yaml", "yml"], KEPT = ["docx", "pdf", "xlsx", "png", "jpg", "jpeg", "webp", "gif", "zip", "gz"];
export const guruOf = (s: unknown): string => { const x = String(s ?? "").toLowerCase().trim(); if (!x) return "general"; const key = x.replace(/^sri[ -]/, "").replace(/[ _]+/g, "-").replace(/-ji$/, "").replace(/-(dev|sahib)$/, ""); return GURUS.find(([g, name]) => g === key || name.toLowerCase() === x || slug(name).toLowerCase().replace(/-ji$/, "").replace(/-(dev|sahib)$/, "") === key)?.[0] ?? "general"; };
/** “F01.2_B05…” and “F012-B05” both say which Guru and which batch it is. */
export function fromName(path: string): { g?: string; b?: string } {
  const m = /(?:^|[^A-Za-z0-9])F0?1[._-]?0?([1-9]|10)(?![0-9])/i.exec(path) ?? /(?:^|[^A-Za-z0-9])F01([1-9])(?=[-_ ]|$)/i.exec(path), g = m ? GURUS[Number(m[1]) - 1]?.[0] : GURUS.slice(0, 10).find(([, n]) => slug(path).toLowerCase().includes(slug(n).toLowerCase().replace(/-(dev|sahib)?-?ji$/, "")))?.[0], b = /(?:^|[^A-Za-z])(?:batch[-_ ]?|B)(\d{1,2}[A-Z]?)(?![0-9])/i.exec(path)?.[1].toUpperCase();
  return { ...(g ? { g } : {}), ...(b ? { b: b.length === 1 || /^\d[A-Z]$/.test(b) ? `0${b}` : b } : {}) };
}
export function frontMatter(text: string): { set: Record<string, string>; rest: string } { const m = /^\uFEFF?---\r?\n([\s\S]{1,4000}?)\r?\n---\r?\n(?:\r?\n)?/.exec(text); if (!m) return { set: {}, rest: text }; const set = Object.fromEntries(m[1].split(/\r?\n/).flatMap((l) => { const x = /^([A-Za-z_]+)\s*:\s*(.*)$/.exec(l); return x ? [[x[1].toLowerCase(), x[2].trim().replace(/^["'](.*)["']$/, "$1")]] : []; })); return set.id || set.title ? { set, rest: text.slice(m[0].length) } : { set: {}, rest: text }; }
const titleOf = (text: string, path: string) => (/^\uFEFF?(?:\s*\n)*#{1,2}\s+(.+)$/m.exec(text.slice(0, 3000))?.[1] ?? base(path).replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ")).replace(/[*_`]+/g, "").trim().slice(0, 300);
const span = (y: unknown): [number, number] | undefined => { const l = (Array.isArray(y) ? y : typeof y === "string" ? y.match(/\d{3,4}/g) ?? [] : typeof y === "number" ? [y] : []).map(Number).filter(Number.isInteger); return l.length ? [Math.min(...l), Math.max(...l)] : undefined; };

export async function makeRec(set: Omit<Partial<Told>, "sha" | "w" | "tn" | "old"> & { id: string; t: string }, content: Content, older: { content: Content; at?: string; say?: string }[] = [], original?: Uint8Array): Promise<Rec> {
  const olds = await Promise.all(older.map(async (o) => ({ sha: await contentSha(o.content), ...o }))), all = content.text || (content.facts ?? []).map((f) => f.join(" ")).join(" "), told: Told = {
    kind: "document", g: "general", s: "draft", ...Object.fromEntries(Object.entries(set).filter(([, v]) => v !== undefined && v !== "")), id: set.id, t: set.t, sha: await contentSha(content), w: countWords(all), tn: all.trim() ? await sameWords(all) : "", ...(olds.length ? { old: olds.map((o) => ({ sha: o.sha, ...(o.at ? { at: o.at } : {}), ...(o.say ? { say: o.say } : {}) })) } : {}) } as Told;
  return { told, content, older: olds.map((o) => ({ sha: o.sha, content: o.content })), ...(original ? { original } : {}) };
}

/* A Word document, turned into plain Markdown: headings, bold, italics, lists, tables and footnotes. */
type El = { n: string; a: Record<string, string>; c: (El | string)[] };
const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }, plain = (s: string) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => (e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e] ?? m));
export function xml(s: string): El { const root: El = { n: "", a: {}, c: [] }, up = [root]; for (const m of s.matchAll(/<!--[\s\S]*?-->|<[?!][^>]*>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g)) { if (m[5] !== undefined) up[up.length - 1].c.push(plain(m[5])); else if (!m[2]) continue; else if (m[1]) { if (up.length > 1) up.pop(); } else { const e: El = { n: m[2], a: Object.fromEntries([...m[3].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((x) => [x[1], plain(x[2] ?? x[3] ?? "")])), c: [] }; up[up.length - 1].c.push(e); if (!m[4]) up.push(e); } } return root; }
const kids = (e: El | undefined, n: string): El[] => (e?.c ?? []).filter((x): x is El => typeof x !== "string" && x.n === n), first = (e: El | undefined, n: string) => kids(e, n)[0], deep = (e: El, n: string): El[] => e.c.flatMap((x) => (typeof x === "string" ? [] : [...(x.n === n ? [x] : []), ...deep(x, n)]));
export function docxText(data: Uint8Array): string {
  const files = new Map(openZip(data).map((f) => [f.path, f.data])), get = (p: string) => { const d = files.get(p); return d ? xml(strFromU8(d)) : null; }, doc = get("word/document.xml"); if (!doc) throw new Wrong("This Word file could not be read.");
  const styles = new Map((get("word/styles.xml") ? deep(get("word/styles.xml")!, "w:style") : []).map((s) => [s.a["w:styleId"], first(s, "w:name")?.a["w:val"] ?? ""])), rels = new Map((get("word/_rels/document.xml.rels") ? deep(get("word/_rels/document.xml.rels")!, "Relationship") : []).map((r) => [r.a.Id, r.a.Target])), notes: string[] = [];
  const nums = get("word/numbering.xml"), formats = new Map((nums ? deep(nums, "w:abstractNum") : []).map((a) => [a.a["w:abstractNumId"], new Map(kids(a, "w:lvl").map((l) => [l.a["w:ilvl"], first(l, "w:numFmt")?.a["w:val"]]))])), numOf = new Map((nums ? deep(nums, "w:num") : []).map((n) => [n.a["w:numId"], formats.get(first(n, "w:abstractNumId")?.a["w:val"] ?? "")]));
  const on = (p: El | undefined, n: string) => { const e = first(p, n); return Boolean(e) && !["0", "false", "none"].includes(e!.a["w:val"] ?? ""); };
  const run = (r: El): string => { const p = first(r, "w:rPr"); let t = ""; for (const x of r.c) { if (typeof x === "string") continue; if (x.n === "w:t") t += x.c.filter((s) => typeof s === "string").join(""); else if (x.n === "w:tab") t += " "; else if (x.n === "w:br" || x.n === "w:cr") t += "  \n"; else if (x.n === "w:noBreakHyphen") t += "‑"; else if (x.n === "w:footnoteReference" || x.n === "w:endnoteReference") { const k = `${x.n === "w:footnoteReference" ? "" : "e"}${x.a["w:id"]}`; if (!notes.includes(k)) notes.push(k); t += `[^${k}]`; } }
    const mark = on(p, "w:b") && on(p, "w:i") ? "***" : on(p, "w:b") ? "**" : on(p, "w:i") ? "*" : "", m = /^(\s*)([\s\S]*?)(\s*)$/.exec(t)!; return mark && m[2] && !m[2].startsWith("[^") ? `${m[1]}${mark}${m[2]}${mark}${m[3]}` : t; };
  const inline = (e: El): string => e.c.map((x) => { if (typeof x === "string") return ""; if (x.n === "w:r") return run(x); if (x.n === "w:hyperlink") { const t = inline(x), to = rels.get(x.a["r:id"] ?? ""); return to && /^https?:\/\//.test(to) && t.trim() ? `[${t}](${to})` : t; } return ["w:ins", "w:smartTag", "w:sdt", "w:sdtContent"].includes(x.n) ? inline(x) : ""; }).join("").replace(/\*{4}(?=\S)|(?<=\S)\*{4}/g, "");
  const para = (p: El): { t: string; li: boolean } => { const pr = first(p, "w:pPr"), style = styles.get(first(pr, "w:pStyle")?.a["w:val"] ?? "") ?? first(pr, "w:pStyle")?.a["w:val"] ?? "", t = inline(p).trim(), h = /^heading ?([1-6])/i.exec(style); if (!t) return { t: "", li: false }; if (/^title$/i.test(style)) return { t: `# ${t.replace(/\*\*/g, "")}`, li: false }; if (h) return { t: `${"#".repeat(Number(h[1]))} ${t.replace(/\*\*/g, "")}`, li: false };
    const num = first(pr, "w:numPr"), id = first(num, "w:numId")?.a["w:val"], level = first(num, "w:ilvl")?.a["w:val"] ?? "0"; if (id && id !== "0") { const f = numOf.get(id)?.get(level); return { t: `${"   ".repeat(Number(level))}${f && f !== "bullet" ? "1." : "-"} ${t}`, li: true }; } return { t: /quote/i.test(style) ? `> ${t}` : t, li: false }; };
  const table = (t: El): string => { const rows = kids(t, "w:tr").map((r) => kids(r, "w:tc").map((c) => deep(c, "w:p").map((p) => inline(p).trim()).filter(Boolean).join("<br>").replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|"))), n = Math.max(0, ...rows.map((r) => r.length)); if (!n) return ""; const line = (r: string[]) => `| ${Array.from({ length: n }, (_, i) => r[i] || " ").join(" | ")} |`; return [line(rows[0]), `|${" --- |".repeat(n)}`, ...rows.slice(1).map(line)].join("\n"); };
  const out: string[] = []; let was = false; const walk = (e: El) => { for (const x of e.c) { if (typeof x === "string") continue; if (x.n === "w:p") { const { t, li } = para(x); if (!t) { was = false; continue; } if (li && was) out[out.length - 1] += `\n${t}`; else out.push(t); was = li; } else if (x.n === "w:tbl") { const t = table(x); if (t) out.push(t); was = false; } else if (x.n === "w:sdt" || x.n === "w:sdtContent") walk(x); } };
  const body = deep(doc, "w:body")[0]; if (!body) throw new Wrong("This Word file could not be read."); walk(body);
  const book = (p: string, tag: string) => { const d = get(p); return new Map((d ? deep(d, tag) : []).map((f) => [f.a["w:id"], deep(f, "w:p").map((x) => inline(x).trim()).join(" ").trim()])); }, foot = book("word/footnotes.xml", "w:footnote"), end = book("word/endnotes.xml", "w:endnote");
  for (const k of notes) { const t = k.startsWith("e") ? end.get(k.slice(1)) : foot.get(k); if (t) out.push(`[^${k}]: ${t}`); } return out.join("\n\n");
}

export function csvRows(s: string): string[][] { const rows: string[][] = [[""]]; let q = false; const t = s.replace(/^\uFEFF/, ""); for (let i = 0; i < t.length; i += 1) { const c = t[i], r = rows[rows.length - 1]; if (q) { if (c === '"') { if (t[i + 1] === '"') { r[r.length - 1] += '"'; i += 1; } else q = false; } else r[r.length - 1] += c; } else if (c === '"' && r[r.length - 1] === "") q = true; else if (c === ",") r.push(""); else if (c === "\n") rows.push([""]); else if (c !== "\r") r[r.length - 1] += c; } if (rows.length && rows[rows.length - 1].length === 1 && !rows[rows.length - 1][0]) rows.pop(); return rows; }
export const csvLine = (r: unknown[]) => r.map((x) => { const s = x === undefined || x === null ? "" : typeof x === "object" ? JSON.stringify(x) : String(x); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",");
export type Table = { head: string[]; rows: { key: string; cells: string[] }[] };
/** Shows CSV or JSON as a table, when it is one. */
export function tableOf(c: Content): Table | null {
  const t = c.text.trim(), show = (v: unknown): string => (v === null || v === undefined ? "" : typeof v === "object" ? (Array.isArray(v) && v.every((x) => typeof x !== "object") ? v.join(", ") : JSON.stringify(v)) : String(v)); let head: string[] = [], body: string[][] = [];
  if (/^[[{]/.test(t)) { let j: unknown; try { j = JSON.parse(t); } catch { return null; } const list = Array.isArray(j) ? j : Object.values(j as object).filter((v) => Array.isArray(v) && v.length && typeof v[0] === "object").sort((a, b) => (b as unknown[]).length - (a as unknown[]).length)[0]; if (!Array.isArray(list) || !list.length || typeof list[0] !== "object" || Array.isArray(list[0])) return null; head = [...new Set(list.slice(0, 200).flatMap((r) => Object.keys((r ?? {}) as object)))].slice(0, 24); body = list.map((r) => head.map((h) => show((r as Record<string, unknown>)?.[h]))); }
  else { const rows = csvRows(t); if (rows.length < 2 || rows[0].length < 2) return null; head = rows[0]; body = rows.slice(1); }
  const at = head.findIndex((h) => /(^|_)id$|^(id|no|number|ref)$/i.test(h.trim())), used = new Map<string, number>(); return { head, rows: body.map((cells, i) => { const k0 = ((at >= 0 && slug(cells[at] ?? "")) || `row-${i + 1}`).slice(0, 90), n = (used.get(k0) ?? 0) + 1; used.set(k0, n); return { key: n > 1 ? `${k0}.${n}` : k0, cells }; }) };
}

/** One file on its own. */
export async function readFile(f: Raw, hints: Hints = {}, named = ""): Promise<Rec> {
  const e = ext(f.path), info = fromName(f.path), name = base(f.path), g = info.g ?? hints.g ?? "general", b = info.b ?? (hints.g && info.g && hints.g !== info.g ? undefined : hints.b), dir = named || (f.path.includes("/") ? f.path.split("/").slice(0, -1).join(" / ").slice(0, 120) : undefined);
  const id = `LS-F-${slug(name.replace(/\.[^.]+$/, "")).slice(0, 60) || "file"}-${(await shaOf(`${name.toLowerCase()}`)).slice(0, 6)}`, common = { id, g, b, dir, by: hints.by };
  if (TEXT.includes(e)) {
    const raw = textOf(f.data); if (raw === null) throw new Wrong(`${name} is not plain text.`); const md = ["md", "markdown", "txt"].includes(e), { set, rest } = md ? frontMatter(raw) : { set: {} as Record<string, string>, rest: raw };
    const kind: Kind = set.kind && set.kind in KINDS ? (set.kind as Kind) : md ? (/(^|[_\- ])(B|batch|chapter)[_\- ]?\d/i.test(name) && countWords(rest) > 1500 ? "chapter" : "document") : /correct|unresolved|review|verif|decision|discrepan/i.test(name) && tableOf({ text: raw }) ? "register" : "data";
    return { ...(await makeRec({ ...common, ...(ID.test(set.id ?? "") ? { id: set.id } : {}), kind, t: set.title || (md ? titleOf(rest, f.path) : titleOf("", f.path)), ...(set.guru ? { g: guruOf(set.guru) } : {}), ...(set.batch ? { b: set.batch } : {}), ...(set.subject ? { sub: set.subject } : {}), ...(set.source ? { src: set.source } : {}), ...(set.researcher ? { by: set.researcher } : {}), ...(set.years ? { y: span(set.years) } : {}), ...(set.state || set.status ? { s: safeState(set.state ?? set.status) } : {}) }, { text: rest })), ...(ID.test(set.id ?? "") ? {} : { loose: true as const }) };
  }
  if (!KEPT.includes(e)) throw new Wrong(`${name} was left out. This kind of file cannot be kept here.`);
  if (f.data.length > 25 * MB) throw new Wrong(`${name} was left out. It is larger than 25 MB.`);
  let text = ""; if (e === "docx") text = docxText(f.data); else if (e === "pdf" && hints.pdf) text = await hints.pdf(f.data).catch(() => "");
  const file: FileInfo = { sha: await shaOf(f.data), name, type: "", size: f.data.length };
  return { ...(await makeRec({ ...common, kind: e === "docx" || e === "pdf" ? "document" : /^(png|jpe?g|webp|gif)$/.test(e) ? "picture" : "file", t: titleOf(e === "docx" ? text : "", f.path), file }, { text }, [], f.data)), loose: true };
}

type OldPack = { format: string; entries: { id: string; guru: string; kind: string; batch?: string; title: string; text?: string; f?: Fact[]; s?: string; y?: number }[] };
const OLD: Record<string, Kind> = { story: "sakhi", relation: "claim" };
async function readOldPack(p: OldPack): Promise<Rec[]> { return Promise.all(p.entries.map((e) => { const { id, guru, kind, batch, title, text, f, s, y, ...rest } = e; return makeRec({ id, t: title, g: guruOf(guru), kind: OLD[kind] ?? (kind in KINDS ? (kind as Kind) : "document"), b: batch, s: s === "complete" ? "completed" : safeState(s), ...(y ? { y: [y, y] as [number, number] } : {}) }, { text: text ?? "", ...(f?.length ? { facts: f } : {}), ...(Object.keys(rest).length ? { data: rest } : {}) }); })); }

type ManifestRecord = { id: string; kind?: string; title: string; guru?: string; batch?: string; state?: string; subject?: string; source?: string; researcher?: string; folder?: string; years?: unknown; file?: string; text?: string; facts?: Fact[]; data?: unknown; sha256?: string; original?: { path: string; name?: string }; /** Other numbers of the same text. */ also?: string[]; older?: { file: string; at?: string; say?: string; facts?: Fact[]; data?: unknown }[] };
export type Manifest = { format: string; version: number; name?: string; made?: string; by?: string; records: ManifestRecord[] };
const isFacts = (x: unknown): x is Fact[] => Array.isArray(x) && x.every((f) => Array.isArray(f) && f.length === 2 && f.every((s) => typeof s === "string"));
async function readManifest(m: Manifest, files: Raw[], root: string): Promise<{ recs: Rec[]; used: Set<string> }> {
  if (m.version !== 1) throw new Wrong("This package was made for a newer version of the desk."); if (!Array.isArray(m.records)) throw new Wrong("The package has no list of records.");
  const by = new Map(files.map((f) => [f.path, f.data])), used = new Set<string>([`${root}manifest.json`]), recs: Rec[] = [], find = (p: string, id: string) => { const s = safePath(p), d = s ? by.get(root + s) : undefined; if (!d) throw new Wrong(`${id}: the file ${String(p).slice(0, 80)} is not in the package.`); used.add(root + s!); return d; };
  const content = (r: { file?: string; text?: string; facts?: Fact[]; data?: unknown }, id: string): Content => { const raw = r.file ? textOf(find(r.file, id)) : r.text ?? ""; if (raw === null) throw new Wrong(`${id}: its words are not plain text.`); if (r.file?.startsWith("older/") && r.file.endsWith(".json")) { const c = JSON.parse(raw) as Content; return { text: String(c.text ?? ""), ...(isFacts(c.facts) ? { facts: c.facts } : {}), ...(c.data !== undefined ? { data: c.data } : {}) }; } return { text: raw, ...(r.facts?.length ? { facts: r.facts } : {}), ...(r.data !== undefined && r.data !== null ? { data: r.data } : {}) }; };
  for (const r of m.records) {
    const id = String(r?.id ?? ""); if (!ID.test(id) || id.includes("..")) throw new Wrong(`One record has no proper number: “${id.slice(0, 40)}”.`); if (typeof r.title !== "string" || !r.title.trim()) throw new Wrong(`${id} has no title.`); if (r.facts !== undefined && !isFacts(r.facts)) throw new Wrong(`${id}: its facts must be pairs of words.`);
    const o = r.original ? find(r.original.path, id) : undefined, rec = await makeRec({ id, t: r.title.trim(), kind: r.kind && r.kind in KINDS ? (r.kind as Kind) : "document", g: guruOf(r.guru), b: r.batch, s: safeState(r.state), sub: r.subject, src: r.source, by: r.researcher ?? m.by, dir: r.folder, y: span(r.years), ...(Array.isArray(r.also) && r.also.length ? { also: r.also.map(String) } : {}), ...(o ? { file: { sha: await shaOf(o), name: r.original!.name ?? base(r.original!.path), type: "", size: o.length } } : {}) }, content(r, id), (r.older ?? []).map((x) => ({ content: content(x, id), at: x.at, say: x.say })), o);
    if (r.sha256 && r.sha256 !== rec.told.sha) throw new Wrong(`${id}: its words do not match their checksum. The package is damaged.`); recs.push(rec);
  }
  return { recs, used };
}
/** Reads whatever was chosen. What cannot be kept is named, and the rest still comes in. */
export async function readUpload(chosen: Raw[], hints: Hints = {}, tell: (say: string) => void = () => {}): Promise<Upload> {
  const recs: Rec[] = [], notes: string[] = []; let name = chosen.length === 1 ? base(chosen[0].path) : `${chosen.length} files`, by = hints.by ?? "";
  const take = async (f: Raw, inZip: boolean) => { try { recs.push(await readFile(f, hints)); } catch (e) { if (!(e instanceof Wrong) || (!inZip && chosen.length === 1)) throw e; notes.push(e.message); } };
  for (const f0 of chosen) {
    let f = f0; tell(`Reading ${base(f.path)}…`); if (ext(f.path) === "gz") f = { path: f.path.replace(/\.gz$/i, ext(f.path.replace(/\.gz$/i, "")) ? "" : ".json"), data: openGzip(f.data) };
    if (ext(f.path) === "json" && f.data.length < ONE) { let j: unknown = null; try { j = JSON.parse(textOf(f.data) ?? ""); } catch { /* a data file that cannot be read as one list is still kept as it is */ } const o = j as Partial<OldPack & Manifest> | null; if (o?.format === "learnsikhi-guru-research" && Array.isArray(o.entries)) { recs.push(...await readOldPack(o as OldPack)); continue; } if (o?.format === FORMAT) { recs.push(...(await readManifest(o as Manifest, [], "")).recs); name = o.name || name; by = o.by || by; continue; } }
    if (ext(f.path) !== "zip") { await take(f, false); continue; }
    const files = openZip(f.data), top = files.filter((x) => base(x.path) === "manifest.json").sort((a, b) => a.path.length - b.path.length)[0]; let used = new Set<string>(), root = "";
    if (top) { let m: Manifest | null = null; try { m = JSON.parse(textOf(top.data) ?? "") as Manifest; } catch { /* some other manifest */ } if (m?.format === FORMAT) { root = top.path.slice(0, -"manifest.json".length); tell("Checking the package…"); const r = await readManifest(m, files, root); recs.push(...r.recs); used = r.used; name = m.name || name; by = m.by || by; } }
    // Notes for people and checksums belong to the package itself. Everything else in it is kept.
    for (const x of files) if (!used.has(x.path) && !(top && root === x.path.slice(0, root.length) && used.size && /^(README\.md|SHA256SUMS\.txt|INDEX\.csv|website\/|desk\/)/i.test(x.path.slice(root.length)))) await take(x, true);
  }
  const seen = new Map<string, Rec>(); for (const r of recs) { const had = seen.get(r.told.id); if (!had) { seen.set(r.told.id, r); continue; } if (had.told.sha === r.told.sha && had.told.file?.sha === r.told.file?.sha) continue; if (!r.loose) throw new Wrong(`${r.told.id} is in this upload twice, with different words.`); const id = `${r.told.id}-${r.told.sha.slice(0, 6)}`; r.told = { ...r.told, id }; seen.set(id, r); }
  return { name, by, recs: [...seen.values()], notes };
}

/* The other way round: everything on the desk as one package that the desk, or any person, can read again. */
export type Whole = { items: Item[]; words: Map<string, Content>; past: Record<string, Version[]>; originals: Map<string, Uint8Array>; name: string; extra?: Record<string, string> };
const clean = (s: string) => s.normalize("NFC").replace(/[^\p{L}\p{M}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60).replace(/[. ]+$/, "");
export async function writePackage(w: Whole): Promise<Uint8Array> {
  const files: Record<string, Uint8Array> = {}, records: ManifestRecord[] = [], need = (sha: string, id: string) => { const c = w.words.get(sha); if (!c) throw new Wrong(`The words of ${id} are missing, so the download was stopped. Try again.`); return c; };
  for (const i of w.items) {
    const c = need(i.sha, i.id), kind = /^\s*[[{]/.test(c.text) ? "json" : i.kind === "data" || i.kind === "register" ? "csv" : "md", path = `records/${i.g}/${i.id} ${clean(i.t)}.${kind}`.trim(); files[path] = strToU8(c.text);
    const older = (w.past[i.id] ?? []).filter((v) => v.sha !== i.sha), o = i.file ? w.originals.get(i.file.sha) : undefined; if (i.file && o) files[`files/${i.file.sha.slice(0, 12)}/${clean(i.file.name) || "file"}`] = o;
    for (const v of older) files[`older/${v.sha}.json`] ??= strToU8(JSON.stringify(need(v.sha, i.id)));
    records.push({ id: i.id, kind: i.kind, title: i.t, guru: i.g, ...(i.b ? { batch: i.b } : {}), state: i.s, ...(i.sub ? { subject: i.sub } : {}), ...(i.src ? { source: i.src } : {}), ...(i.by ? { researcher: i.by } : {}), ...(i.dir ? { folder: i.dir } : {}), ...(i.y ? { years: i.y } : {}), ...(i.also?.length ? { also: i.also } : {}), file: path, ...(c.facts ? { facts: c.facts } : {}), ...(c.data !== undefined ? { data: c.data } : {}), sha256: i.sha, ...(i.file && o ? { original: { path: `files/${i.file.sha.slice(0, 12)}/${clean(i.file.name) || "file"}`, name: i.file.name } } : {}), ...(older.length ? { older: [...new Map(older.map((v) => [v.sha, { file: `older/${v.sha}.json`, at: v.at, say: v.say }])).values()] } : {}) });
  }
  const m: Manifest = { format: FORMAT, version: 1, name: w.name, made: new Date().toISOString(), records }; files["manifest.json"] = strToU8(JSON.stringify(m, null, 1));
  files["INDEX.csv"] = strToU8([["number", "title", "kind", "guru", "batch", "standing", "subject", "source", "researcher", "folder", "words", "version", "changed", "sha256"], ...w.items.map((i) => [i.id, i.t, i.kind, i.g, i.b, i.s, i.sub, i.src, i.by, i.dir, i.w, i.n, i.at, i.sha])].map(csvLine).join("\n"));
  for (const [p, t] of Object.entries(w.extra ?? {})) files[p] = strToU8(t); files["README.md"] ??= strToU8(`# ${w.name}\n\nThis is private research from My Research Desk on LearnSikhi.\n\n- records/ has the text of every record. Open them with any text editor.\n- older/ has the earlier versions.\n- files/ has the original documents.\n- INDEX.csv is a list of everything. It opens in Excel.\n- SHA256SUMS.txt has a checksum for every file.\n\nTo put it all back, open My Research Desk, press Add research, and choose this ZIP file.\n`);
  const sums: string[] = []; for (const [p, d] of Object.entries(files)) sums.push(`${await shaOf(d)}  ${p}`); files["SHA256SUMS.txt"] = strToU8(`${sums.join("\n")}\n`);
  const packed = /\.(zip|gz|docx|xlsx|png|jpe?g|webp|gif|pdf)$/i, list: AsyncZippable = Object.fromEntries(Object.entries(files).map(([p, d]) => [p, [d, { level: packed.test(p) ? 0 : 6 }]])); return new Promise((ok, no) => zip(list, (e, d) => (e ? no(e) : ok(d))));
}
export { compare };
