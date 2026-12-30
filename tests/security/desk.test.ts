/** My Research Desk: only the Founder gets in, uploads never lose, double or publish anything, and Gurbani stays as it is. Made-up texts only. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { strToU8, unzipSync, strFromU8, zipSync } from "fflate";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, resetState, signInAs, state } from "./helpers/mock-admin";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());
vi.mock("firebase-admin/storage", async () => { const m = await import("./helpers/mock-admin"); return { getStorage: () => ({ bucket: () => m.state.bucket }) }; });

import * as backup from "@/app/api/founder/desk/backup/route";
import * as lists from "@/app/api/founder/desk/check/route";
import * as file from "@/app/api/founder/desk/file/route";
import * as item from "@/app/api/founder/desk/item/route";
import * as progress from "@/app/api/founder/desk/progress/route";
import * as desk from "@/app/api/founder/desk/route";
import * as search from "@/app/api/founder/desk/search/route";
import * as upload from "@/app/api/founder/desk/upload/route";
import { GUIDE, PROMPT } from "@/lib/desk/format";
import { csvRows, docxText, fromName, guruOf, openZip, readUpload, safePath, tableOf, writePackage, type Rec, type Upload } from "@/lib/desk/pack";
import { compare, contentSha, shaOf, type Content, type Desk, type Item, type Report, type Version } from "@/lib/desk/types";

type Any = Record<string, any>;
const U = "https://site.test/api/founder/desk", founder = () => signInAs({ uid: "f", email: FOUNDER_EMAIL });
const read = async (r: Response) => ({ status: r.status, body: (await r.json()) as Any });
const post = async (m: { POST: (r: Request) => Promise<Response> }, body: unknown) => read(await m.POST(new Request(U, { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer t" }, body: JSON.stringify(body) })));
const get = async (m: { GET: (r: Request) => Promise<Response> }, q = "") => read(await m.GET(new Request(`${U}?${q}`, { headers: { authorization: "Bearer t" } })));
const all = async () => (await get(desk)).body as Desk & Any, one = async (id: string) => (await get(item, `id=${id}`)).body as { item: Item; content: Content; versions: Version[]; draft: Any | null };
const send = async (name: string, data: Uint8Array, sha = createHash("sha256").update(data).digest("hex")) => read(await file.POST(new Request(U, { method: "POST", headers: { authorization: "Bearer t", "x-file-name": encodeURIComponent(name), "x-file-sha": sha }, body: data as BodyInit })));
const LONG = Array.from({ length: 60 }, (_, i) => `river${i}`).join(" ");
const pkg = (records: object[], files: Record<string, string> = {}, more: object = {}) => zipSync({ "manifest.json": strToU8(JSON.stringify({ format: "learnsikhi-research", version: 1, name: "Test pack", by: "Tester", records, ...more })), ...Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])) });
/** What the page does: read, look, send what is missing, finish. */
async function bring(data: Uint8Array, name = "pack.zip", change?: (u: Upload) => Upload) {
  let u = await readUpload([{ path: name, data }]); if (change) u = change(u); const c = await post(upload, { do: "check", name: u.name, by: u.by, recs: u.recs.map((r) => r.told) }); if (c.status !== 200) return { c, u, report: null };
  const need = new Set<string>(c.body.need), words = u.recs.flatMap((r) => [[r.told.sha, r.content] as const, ...r.older.map((o) => [o.sha, o.content] as const)]).filter(([s]) => need.delete(s)).map(([, w]) => w);
  for (const r of u.recs) if (r.original && c.body.needFiles.includes(r.told.file!.sha)) expect((await send(r.told.file!.name, r.original)).status).toBe(200);
  if (words.length) expect((await post(upload, { do: "words", id: c.body.report.id, words })).status).toBe(200);
  if (c.body.report.state === "done") return { c, u, report: c.body.report as Report }; let from: number | null = 0, report: Report | null = null; while (from !== null) { const r: { status: number; body: Any } = await post(upload, { do: "finish", id: c.body.report.id, from }); expect(r.status, JSON.stringify(r.body)).toBe(200); from = r.body.next; report = r.body.report ?? null; }
  return { c, u, report };
}
const FIRST = () => pkg([{ id: "F014-B01", kind: "chapter", title: "The first chapter", guru: "guru-ram-das", batch: "01", state: "draft", years: [1534, 1540], file: "records/F014-B01.md" }, { id: "F014-B01-C01", kind: "claim", title: "A small claim", guru: "guru-ram-das", batch: "01", facts: [["Source", "A book"], ["Limits", "Not known"]] }], { "records/F014-B01.md": `# The first chapter\n\n${LONG}\n\nThe market at Goindval stood here.` });

beforeEach(() => {
  resetState(); founder();
  // The real database refuses all of these, so the test does as well.
  const put = state.db.applySet.bind(state.db); state.db.applySet = (path, data, opts) => { if (path.startsWith("research_")) { const look = (v: unknown, inList = false): void => { if (v === undefined) throw new Error(`undefined in ${path}`); if (Array.isArray(v)) { if (inList) throw new Error(`a list in a list in ${path}`); v.forEach((x) => look(x, true)); } else if (v && typeof v === "object") Object.values(v).forEach((x) => look(x)); }; look(data); if (JSON.stringify(data).length > 1_048_000) throw new Error(`${path} is too large`); } put(path, data, opts); };
});

describe("who may come in", () => {
  const calls: [string, () => Promise<Response>][] = [["list", () => desk.GET(new Request(U))], ["site list", () => desk.GET(new Request(`${U}?site=1`))], ["read", () => item.GET(new Request(`${U}?id=F014-B01`))], ["search", () => search.GET(new Request(`${U}?q=river`))], ["progress", () => progress.GET(new Request(U))], ["report", () => upload.GET(new Request(`${U}?id=x`))], ["answers", () => lists.GET(new Request(`${U}?id=x`))], ["file", () => file.GET(new Request(`${U}?sha=${"a".repeat(64)}`))],
    ...([["change", desk], ["write", item], ["upload", upload], ["file up", file], ["tidy", search], ["backup", backup], ["answer", lists]] as const).map(([n, m]) => [n, () => m.POST(new Request(U, { method: "POST", body: "{}" }))] as [string, () => Promise<Response>])];
  it.each([["a visitor", null, 401], ["a member", { uid: "m", email: "m@example.test" }, 403], ["a scholar", { uid: "s", email: "s@example.test", role: "scholar" as const }, 403], ["a page editor", { uid: "e", email: "e@example.test", role: "page_editor" as const }, 403]])("keeps out %s", async (_n, who, status) => {
    await bring(FIRST()); signInAs(who); for (const [n, f] of calls) { const r = await f(), t = await r.text(); expect(r.status, n).toBe(status); expect(t).not.toMatch(/river|first chapter|F014/i); expect(r.headers.get("cache-control")).toContain("no-store"); }
  });
  it("needs a fresh sign-in, so a cookie alone cannot change anything", async () => { signInAs({ uid: "f", email: FOUNDER_EMAIL, viaCookie: true }); for (const [n, f] of calls) if (n !== "file") expect((await f()).status, n).toBe(401); });
  it("is closed to browsers by the database and storage rules", () => {
    const db = readFileSync("firestore.rules", "utf8"), st = readFileSync("storage.rules", "utf8"); expect(db).not.toMatch(/research_(desk|bytes|items|drafts|imports|answers)/); expect(st).not.toMatch(/research-private/); expect(st).toMatch(/match \/\{allPaths=\*\*\} \{\s*allow read, write: if false;/);
  });
});

describe("bringing research in", () => {
  it("shows first, changes nothing, then brings everything in as private", async () => {
    const u = await readUpload([{ path: "p.zip", data: FIRST() }]), c = await post(upload, { do: "check", name: u.name, recs: u.recs.map((r) => r.told) }); expect(c.body.report.counts).toEqual({ new: 2 }); expect(c.body.need).toHaveLength(2); expect((await all()).items).toEqual([]);
    const { report } = await bring(FIRST()); expect(report).toMatchObject({ state: "done", name: "Test pack", counts: { new: 2 } }); const d = await all(); expect(d.items.map((i) => [i.id, i.s, i.n, i.g, i.b, i.kind])).toEqual([["F014-B01", "draft", 1, "guru-ram-das", "01", "chapter"], ["F014-B01-C01", "draft", 1, "guru-ram-das", "01", "claim"]]);
    expect((await one("F014-B01")).content.text).toContain("The market at Goindval"); expect((await one("F014-B01-C01")).content.facts).toEqual([["Source", "A book"], ["Limits", "Not known"]]);
  });
  it("adds nothing when the same package comes twice, even under another name", async () => {
    await bring(FIRST()); const docs = state.db.docs.size, before = await all(), r = await bring(FIRST(), "other.zip"); expect(r.report).toMatchObject({ state: "done", counts: { same: 2 } }); expect(r.c.body.need).toEqual([]); expect(state.db.docs.size).toBe(docs); expect(await all()).toEqual(before);
  });
  it("keeps every older version, and never takes away what a package leaves out", async () => {
    await bring(FIRST()); const next = pkg([{ id: "F014-B01", kind: "chapter", title: "The first chapter, better", guru: "guru-ram-das", batch: "01", text: `${LONG} and more` }]), r = await bring(next); expect(r.report!.counts).toEqual({ changed: 1 }); expect((await all()).items).toHaveLength(2);
    const x = await one("F014-B01"); expect(x.item).toMatchObject({ n: 2, t: "The first chapter, better" }); expect(x.versions.map((v) => v.n)).toEqual([2, 1]); expect((await get(item, `id=F014-B01&sha=${x.versions[1].sha}`)).body.content.text).toContain("Goindval");
    expect((await bring(FIRST())).report!.counts).toEqual({ older: 1, same: 1 }); expect((await one("F014-B01")).item.n).toBe(2);
  });
  it("asks when the Founder changed the same record, and remembers the answer", async () => {
    await bring(FIRST()); const s = await post(item, { do: "save", id: "F014-B01", base: 1, t: "Mine", text: "My own words" }); expect(s.body.item).toMatchObject({ n: 2, me: true }); const next = pkg([{ id: "F014-B01", kind: "chapter", title: "Theirs", guru: "guru-ram-das", text: `${LONG} theirs` }]);
    expect((await bring(next)).report!.counts).toEqual({ ask: 1 }); let x = await one("F014-B01"); expect(x.content.text).toBe("My own words"); expect(x.item.ask).toMatchObject({ from: "Test pack", t: "Theirs" }); expect((await bring(next)).report!.counts).toEqual({ same: 1 });
    await post(item, { do: "answer", id: "F014-B01", use: "mine" }); x = await one("F014-B01"); expect(x.item.ask).toBeUndefined(); expect(x.content.text).toBe("My own words"); expect((await bring(next)).report!.counts).toEqual({ answered: 1 });
    const third = pkg([{ id: "F014-B01", kind: "chapter", title: "Third", guru: "guru-ram-das", text: `${LONG} third` }]); await bring(third); await post(item, { do: "answer", id: "F014-B01", use: "new" }); x = await one("F014-B01"); expect(x.content.text).toBe(`${LONG} third`); expect(x.versions.map((v) => v.n)).toEqual([3, 2, 1]); expect(x.item.me).toBeUndefined();
  });
  it("never lets a file approve or publish anything", async () => {
    await bring(pkg(["approved", "published", "review", "completed", "nonsense"].map((state, i) => ({ id: `X-00${i}`, title: `T${i}`, state, text: `words ${i}` })))); expect((await all()).items.map((i) => i.s)).toEqual(["verify", "verify", "verify", "completed", "draft"]);
    await bring(FIRST()); expect((await post(desk, { ids: ["F014-B01"], set: { s: "approved" } })).status).toBe(400); await post(desk, { ids: ["F014-B01"], set: { s: "approved", sure: true } }); expect((await one("F014-B01")).item.s).toBe("approved");
    await bring(pkg([{ id: "F014-B01", kind: "chapter", title: "New words", guru: "guru-ram-das", text: `${LONG} changed` }])); expect((await one("F014-B01")).item.s).toBe("verify"); expect((await post(desk, { ids: ["F014-B01"], set: { s: "published" } })).status).toBe(400);
  });
  it("finds the same words under two numbers", async () => {
    await bring(FIRST()); const text = (await one("F014-B01")).content.text, r = await bring(pkg([{ id: "OTHER-1", title: "Copy", text }, { id: "OTHER-2", title: "Short", text: "short" }, { id: "OTHER-3", title: "Short too", text: "short" }])); expect(r.report!.counts).toEqual({ twice: 1, new: 2 }); expect(r.report!.lines![0]).toMatchObject({ fate: "twice", with: "F014-B01" }); expect((await all()).items.find((i) => i.id === "F014-B01")!.also).toEqual(["OTHER-1"]);
    // A second number that is known already leads to the same record, even with other words.
    expect((await bring(pkg([{ id: "OTHER-1", title: "Copy", text: "quite different" }]))).report!.lines![0]).toMatchObject({ fate: "twice", with: "F014-B01" }); await bring(pkg([{ id: "Z-1", title: "Z", text: "zz", also: ["Z-9", "bad id"] }])); expect((await one("Z-1")).item.also).toEqual(["Z-9"]); expect((await one("Z-9")).item.id).toBe("Z-1");
  });
  it("shows nothing until it is finished, and can be carried on after it stopped", async () => {
    await bring(FIRST()); const many = pkg([{ id: "F014-B01", kind: "chapter", title: "Second words", guru: "guru-ram-das", text: `${LONG} second` }, ...Array.from({ length: 450 }, (_, i) => ({ id: `M-${1000 + i}`, title: `Record ${i}`, text: `words of record ${i}` }))]), u = await readUpload([{ path: "m.zip", data: many }]), c = await post(upload, { do: "check", name: "m", recs: u.recs.map((r) => r.told) }), id = c.body.report.id, before = await all();
    expect((await post(upload, { do: "finish", id, from: 0 })).body).toMatchObject({ again: true }); await post(upload, { do: "words", id, words: u.recs.slice(0, 300).map((r) => r.content) }); expect((await post(upload, { do: "finish", id, from: 0 })).body.next).toBe(200); expect((await post(upload, { do: "finish", id, from: 200 })).status).toBe(409);
    expect((await all()).items).toEqual(before.items); expect((await one("F014-B01")).versions.map((v) => v.n)).toEqual([1]);
    // The Founder goes on writing in the meantime. Nothing of that is lost.
    await post(item, { do: "save", id: "F014-B01", base: 1, t: "Mine", text: "Mine in between" }); expect((await one("F014-B01")).versions.map((v) => [v.n, v.by])).toEqual([[2, "you"], [1, "upload"]]);
    const again = await bring(many, "m.zip"); expect(again.c.body.need).toHaveLength(151); expect(again.report!.counts).toEqual({ new: 450, ask: 1 }); expect((await all()).items).toHaveLength(452); expect((await one("F014-B01")).content.text).toBe("Mine in between");
  }, 30_000);
  it("starts again when the desk changed while the upload was coming in", async () => {
    await bring(FIRST()); const next = pkg([{ id: "F014-B01", kind: "chapter", title: "Theirs", guru: "guru-ram-das", text: `${LONG} theirs` }]), u = await readUpload([{ path: "n.zip", data: next }]), c = await post(upload, { do: "check", name: "n", recs: u.recs.map((r) => r.told) }), id = c.body.report.id; await post(upload, { do: "words", id, words: u.recs.map((r) => r.content) }); await post(upload, { do: "finish", id, from: 0 });
    await post(item, { do: "save", id: "F014-B01", base: 1, t: "Mine", text: "Mine" }); const r = await post(upload, { do: "finish", id, from: 1 }); expect(r).toMatchObject({ status: 409, body: { again: true } }); expect((await one("F014-B01")).content.text).toBe("Mine");
  });
  it("refuses words that changed on the way, and words that belong to nothing", async () => { const u = await readUpload([{ path: "p.zip", data: FIRST() }]), c = await post(upload, { do: "check", name: "x", recs: u.recs.map((r) => r.told) }); expect((await post(upload, { do: "words", id: c.body.report.id, words: [{ text: "something else" }] })).status).toBe(400); expect((await post(upload, { do: "words", id: "0".repeat(20), words: [] })).status).toBe(404); });
  it("brings older versions in their order", async () => {
    const data = pkg([{ id: "OLD-1", title: "Doc", file: "records/a.md", older: [{ file: "older/a1.md", at: "2026-01-01", say: "First" }, { file: "older/a2.md", at: "2026-02-01" }] }], { "records/a.md": "three", "older/a1.md": "one", "older/a2.md": "two" }); await bring(data); const x = await one("OLD-1"); expect(x.versions.map((v) => [v.n, v.say])).toEqual([[3, "From Test pack"], [2, "An older version"], [1, "First"]]); expect(x.item.n).toBe(3);
    expect((await bring(data)).report!.counts).toEqual({ same: 1 }); const more = pkg([{ id: "OLD-1", title: "Doc", text: "three", older: [{ file: "older/z.md" }] }], { "older/z.md": "zero" }); expect((await bring(more)).report!.counts).toEqual({ history: 1 }); expect((await one("OLD-1")).versions).toHaveLength(4); expect((await one("OLD-1")).content.text).toBe("three"); expect((await bring(more)).report!.counts).toEqual({ same: 1 });
  });
});

describe("files", () => {
  const PDF = strToU8("%PDF-1.4\nsome bytes"), PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 1, 2]);
  it("keeps an original once, and gives back the same bytes", async () => {
    const a = await send("A book.pdf", PDF); expect(a.body.file).toMatchObject({ name: "A book.pdf", type: "application/pdf", size: PDF.length }); await send("other name.pdf", PDF); expect([...state.bucket.objects.keys()].filter((k) => k.startsWith("research-private/files/"))).toHaveLength(1);
    const r = await file.GET(new Request(`${U}?sha=${a.body.file.sha}&name=A%20book.pdf`, { headers: { authorization: "Bearer t" } })); expect(new Uint8Array(await r.arrayBuffer())).toEqual(PDF); expect(r.headers.get("content-disposition")).toMatch(/^attachment/); expect(r.headers.get("x-content-type-options")).toBe("nosniff"); expect(r.headers.get("cache-control")).toContain("no-store");
  });
  it("shows a picture to the Founder inside a page, and to nobody else", async () => {
    const { sha } = (await send("p.png", PNG)).body.file, ask = () => file.GET(new Request(`${U}?sha=${sha}&name=p.png`)); signInAs({ uid: "f", email: FOUNDER_EMAIL, viaCookie: true }); const ok = await ask(); expect(ok.status).toBe(200); expect(ok.headers.get("content-disposition")).toMatch(/^inline/); signInAs({ uid: "m", email: "m@example.test", viaCookie: true }); expect((await ask()).status).toBe(401); signInAs(null); expect((await ask()).status).toBe(401);
  });
  it.each([["run.exe", "MZ1234"], ["a.html", "<script>"], ["a.svg", "<svg>"], ["fake.pdf", "MZ1234"], ["fake.png", "GIF89a"], ["a.txt", "MZ program"], ["b.md", "a\u0000b"]])("refuses %s", async (name, body) => { expect((await send(name, strToU8(body))).status).toBe(400); });
  it("refuses a file that changed on the way", async () => { expect((await send("a.pdf", PDF, "0".repeat(64))).status).toBe(400); expect(state.bucket.objects.size).toBe(0); });
  it("keeps a loose Word file with the words that were read from it", async () => {
    const w = "xmlns:w='x'", docx = zipSync({ "word/document.xml": strToU8(`<w:document ${w}><w:body><w:p><w:pPr><w:pStyle w:val="H1"/></w:pPr><w:r><w:t>My &amp; title</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">Plain </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>bold</w:t></w:r><w:r><w:footnoteReference w:id="2"/></w:r></w:p><w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>One</w:t></w:r></w:p><w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Two</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>A</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>B</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>1</w:t></w:r></w:p></w:tc><w:tc><w:p/></w:tc></w:tr></w:tbl></w:body></w:document>`), "word/styles.xml": strToU8(`<w:styles><w:style w:styleId="H1"><w:name w:val="heading 1"/></w:style></w:styles>`), "word/footnotes.xml": strToU8(`<w:footnotes><w:footnote w:id="2"><w:p><w:r><w:t>A note</w:t></w:r></w:p></w:footnote></w:footnotes>`) });
    expect(docxText(docx)).toBe("# My & title\n\nPlain **bold**[^2]\n\n- One\n- Two\n\n| A | B |\n| --- | --- |\n| 1 |   |\n\n[^2]: A note"); await bring(docx, "F01.4_B02_notes.docx"); const [i] = (await all()).items; expect(i).toMatchObject({ g: "guru-ram-das", b: "02", t: "My & title", kind: "document", file: { name: "F01.4_B02_notes.docx" } }); expect(state.bucket.objects.has(`research-private/files/${i.file!.sha}`)).toBe(true);
  });
});

describe("reading what was chosen", () => {
  it("refuses unsafe paths and archives that grow too large", () => {
    for (const p of ["../a.md", "a/../../b.md", "/etc/x", "C:\\x.md", "a\u0000.md", ""]) expect(safePath(p), p).toBeNull(); expect(safePath("a\\b.md")).toBe("a/b.md"); expect(() => openZip(zipSync({ "../../evil.md": strToU8("x") }))).toThrow(/unsafe path/); expect(() => openZip(strToU8("PK not a zip"))).toThrow(/damaged/); expect(() => openZip(zipSync({ "big.txt": new Uint8Array(30 * 1024 * 1024) }, { level: 9 }))).toThrow(/far too large/);
  });
  it("tells what is wrong with a package, and takes none of it", async () => {
    const bad = (r: object[], f = {}, m = {}) => readUpload([{ path: "p.zip", data: pkg(r, f, m) }]); await expect(bad([{ id: "../x", title: "a" }])).rejects.toThrow(/proper number/); await expect(bad([{ id: "A-1", title: "" }])).rejects.toThrow(/no title/); await expect(bad([{ id: "A-1", title: "a", file: "records/gone.md" }])).rejects.toThrow(/not in the package/); await expect(bad([{ id: "A-1", title: "a", text: "x", sha256: "0".repeat(64) }])).rejects.toThrow(/checksum/);
    await expect(bad([{ id: "A-1", title: "a", text: "x" }, { id: "A-1", title: "b", text: "y" }])).rejects.toThrow(/twice/); await expect(bad([], {}, { version: 2 })).rejects.toThrow(/newer/); expect((await post(upload, { do: "check", recs: [{ id: "a b", sha: "x" }] })).status).toBe(400);
  });
  it("reads an older LearnSikhi research file", async () => {
    const { gzipSync } = await import("node:zlib"), f = gzipSync(JSON.stringify({ format: "learnsikhi-guru-research", version: 1, made: "", gurus: [], entries: [{ id: "F013-B01-S01", guru: "guru-amar-das", kind: "story", batch: "01", n: 3, title: "A story", f: [["When", "1500"]], ev: "E4", s: "published" }] })), u = await readUpload([{ path: "x.gz", data: new Uint8Array(f) }]); expect(u.recs[0]).toMatchObject({ told: { id: "F013-B01-S01", kind: "sakhi", g: "guru-amar-das", s: "verify" }, content: { facts: [["When", "1500"]], data: { n: 3, ev: "E4" } } });
  });
  it("knows the Guru and the batch from a name", () => { expect(fromName("F01.2_B06G_economics.md")).toEqual({ g: "guru-angad", b: "06G" }); expect(fromName("x/F013-B07-C01.csv")).toEqual({ g: "guru-amar-das", b: "07" }); expect(fromName("batch_03b_05.md")).toEqual({ b: "03B" }); expect(fromName("notes.md")).toEqual({}); expect(guruOf("Guru Ram Das Ji")).toBe("guru-ram-das"); expect(guruOf("guru-angad-dev")).toBe("guru-angad"); expect(guruOf("Sri Guru Nanak Dev Ji")).toBe("guru-nanak"); expect(guruOf("nobody")).toBe("general"); });
  it("keeps plain files letter for letter, with their own checksum", async () => { const t = "\uFEFFa,b\r\n1,\"x, y\"\r\n", u = await readUpload([{ path: "list.csv", data: strToU8(t) }]); expect(u.recs[0].content.text).toBe(t); expect(u.recs[0].told.sha).toBe(createHash("sha256").update(t).digest("hex")); expect(csvRows(t)).toEqual([["a", "b"], ["1", "x, y"]]); });
  it("names what it leaves out and still takes the rest", async () => { const u = await readUpload([{ path: "a.zip", data: zipSync({ "good.md": strToU8("# Good\n\nwords"), "run.exe": strToU8("MZ") }) }]); expect(u.recs.map((r) => r.told.t)).toEqual(["Good"]); expect(u.notes[0]).toMatch(/run\.exe was left out/); });
  it("gives the assistants a guide whose own example works", async () => { const j = JSON.parse(/\{\n  "format"[\s\S]*?\n\}\n/.exec(GUIDE)![0]) as { records: Any[] }; const u = await readUpload([{ path: "p.zip", data: zipSync({ "manifest.json": strToU8(JSON.stringify(j)), "records/F014-B01.md": strToU8("# x") }) }]); expect(u.recs).toHaveLength(2); expect(PROMPT).toContain("Never write Gurbani from memory"); });
});

describe("writing", () => {
  it("keeps a private draft, saves a version, and brings an old one back", async () => {
    const { id } = (await post(item, { do: "new", t: "Notes", text: "one", g: "guru-ram-das" })).body; await post(item, { do: "draft", id, text: "one two", t: "Notes", base: 1 }); let x = await one(id); expect(x.content.text).toBe("one"); expect(x.draft).toMatchObject({ text: "one two", base: 1 }); expect((await all()).items[0]).toMatchObject({ id, n: 1, s: "draft" });
    await post(item, { do: "save", id, base: 1, t: "Notes", text: "one two" }); x = await one(id); expect(x.draft).toBeNull(); expect(x.item.n).toBe(2); await post(item, { do: "restore", id, n: 1 }); x = await one(id); expect(x.content.text).toBe("one"); expect(x.versions.map((v) => v.say)).toEqual(["Went back to version 1", "Changed by you", "Started"]);
    expect((await post(item, { do: "save", id, base: 1, t: "Late", text: "late" })).body).toMatchObject({ stale: true }); expect((await one(id)).content.text).toBe("one");
  });
  it("does not let Gurbani change, and asks before other Punjabi words go", async () => {
    await bring(pkg([{ id: "G-001", kind: "gurbani", title: "Ang 1", text: "ਕਖਗ ਘਙ", facts: [["Ang", "1"]] }, { id: "D-001", title: "Doc", text: "Some ਕਖਗ words" }])); expect((await post(item, { do: "save", id: "G-001", base: 1, t: "Ang 1", text: "ਕਖ", punjabi: true })).status).toBe(400); expect((await one("G-001")).content.text).toBe("ਕਖਗ ਘਙ");
    const r = await post(item, { do: "save", id: "D-001", base: 1, t: "Doc", text: "Some words" }); expect(r).toMatchObject({ status: 409, body: { punjabi: true } }); expect((await post(item, { do: "save", id: "D-001", base: 1, t: "Doc", text: "Some words", punjabi: true })).body.item.n).toBe(2); await post(desk, { ids: ["G-001"], set: { kind: "document" } }); expect((await one("G-001")).item.kind).toBe("gurbani");
  });
  it("archives without deleting, and puts it back where it stood", async () => { await bring(FIRST()); await post(desk, { ids: ["F014-B01"], set: { s: "completed" } }); await post(desk, { ids: ["F014-B01"], set: { s: "archived" } }); expect((await one("F014-B01")).item).toMatchObject({ s: "archived", was: "completed" }); await post(desk, { ids: ["F014-B01"], set: { s: "back" } }); expect((await one("F014-B01")).item.s).toBe("completed"); });
  it("changes a title but never the number", async () => { await bring(FIRST()); await post(desk, { ids: ["F014-B01"], set: { t: "Another title", id: "HACK", sha: "x", n: 99, y: [1500, 1510] } }); expect((await one("F014-B01")).item).toMatchObject({ id: "F014-B01", t: "Another title", n: 1, y: [1500, 1510] }); });
  it("does two changes at one moment one after the other", async () => { await bring(FIRST()); await Promise.all([post(desk, { ids: ["F014-B01"], set: { sub: "A" } }), post(desk, { ids: ["F014-B01-C01"], set: { sub: "B" } }), post(item, { do: "new", t: "C", text: "c" })]); const d = await all(); expect(d.items).toHaveLength(3); expect(d.items.map((i) => i.sub)).toEqual(expect.arrayContaining(["A", "B"])); });
  it("writes down an answer to a proposed correction, and changes nothing else", async () => { await bring(pkg([{ id: "R-001", kind: "register", title: "Proposed", text: "id,old,new\nA1,x,y\nA2,p,q" }])); expect(tableOf({ text: "id,old,new\nA1,x,y" })).toEqual({ head: ["id", "old", "new"], rows: [{ key: "A1", cells: ["A1", "x", "y"] }] }); const before = [...state.db.docs.keys()].sort(); await post(lists, { id: "R-001", row: "A1", a: "yes", note: "Seen" }); expect((await get(lists, "id=R-001")).body.answers).toMatchObject({ A1: { a: "yes", note: "Seen" } }); expect([...state.db.docs.keys()].filter((k) => !before.includes(k))).toEqual(["research_answers/R-001"]); await post(lists, { id: "R-001", row: "A1", a: "none" }); expect((await get(lists, "id=R-001")).body.answers).toEqual({}); });
});

describe("finding", () => {
  it("finds English, Punjabi in English letters, Gurmukhi, exact words and numbers", async () => {
    await bring(FIRST()); await bring(pkg([{ id: "P-001", title: "Punjabi", text: "A line about ਖਡੂਰ and more" }, { id: "P-002", title: "Other", text: "the red house and the blue door" }])); const ids = async (q: string) => ((await get(search, `q=${encodeURIComponent(q)}`)).body.hits as { id: string; say?: string }[]).map((h) => h.id);
    expect(await ids("Goindwal")).toEqual(["F014-B01"]); expect(await ids("khadur")).toEqual(["P-001"]); expect(await ids("ਖਡੂਰ")).toEqual(["P-001"]); expect(await ids("blue house")).toEqual(["P-002"]); expect(await ids('"blue house"')).toEqual([]); expect(await ids('"red house"')).toEqual(["P-002"]); expect((await ids("F014-B01"))[0]).toBe("F014-B01"); expect(await ids("nothing-like-this")).toEqual([]); expect((await get(search, "q=goindval")).body.hits[0].say).toContain("market at Goindval");
    await post(item, { do: "save", id: "P-002", base: 1, t: "Other", text: "only green now" }); expect(await ids("red house")).toEqual([]); expect(await ids("green")).toEqual(["P-002"]); expect((await all()).tidy).toBe(true);
  });
});

describe("a copy that can be read again", () => {
  const whole = async (): Promise<Uint8Array> => { const d = await all(), list = d.items.map((i) => i.id), past = (await post(backup, { do: "past", list })).body.past as Record<string, Version[]>, shas = [...new Set([...d.items.map((i) => i.sha), ...Object.values(past).flat().map((v) => v.sha)])], words = new Map(Object.entries((await post(backup, { do: "words", list: shas })).body.words as Record<string, Content>)), originals = new Map<string, Uint8Array>(); for (const i of d.items) if (i.file) originals.set(i.file.sha, new Uint8Array(await (await file.GET(new Request(`${U}?sha=${i.file.sha}&name=x`, { headers: { authorization: "Bearer t" } }))).arrayBuffer())); return writePackage({ items: d.items, words, past, originals, name: "All" }); };
  it("has every word, version and original, with right checksums, and fills an empty desk again", async () => {
    await bring(FIRST()); await bring(strToU8("%PDF-1.4 hello"), "F01.4_B03 Scan.pdf"); await bring(strToU8('[{"id":"a","v":1}]'), "set.json"); await post(item, { do: "save", id: "F014-B01", base: 1, t: "The first chapter", text: "Second words" }); const before = await all(), zip = await whole(), files = unzipSync(zip);
    for (const l of strFromU8(files["SHA256SUMS.txt"]).trim().split("\n")) { const [sum, name] = [l.slice(0, 64), l.slice(66)]; expect(createHash("sha256").update(files[name]).digest("hex"), name).toBe(sum); } expect(Object.keys(files)).toEqual(expect.arrayContaining(["README.md", "INDEX.csv", "manifest.json", "records/guru-ram-das/F014-B01 The first chapter.md"]));
    resetState(); founder(); const r = await bring(zip, "backup.zip"); expect(r.u.notes).toEqual([]); expect(r.report!.counts).toEqual({ new: 4 }); const after = await all(), key = (d: Desk) => d.items.map((i) => [i.id, i.sha, i.n, i.t, i.kind, i.g, i.b, i.file?.sha]).sort(); expect(key(after)).toEqual(key(before)); expect((await one("F014-B01")).versions.map((v) => v.n)).toEqual([2, 1]); expect((await bring(zip, "backup.zip")).report!.counts).toEqual({ same: 4 });
  });
  it("copies itself to file storage, only what is new, and reads it back", async () => {
    await bring(FIRST()); expect((await post(backup, { do: "copy" })).body).toMatchObject({ left: 0 }); const n = () => [...state.bucket.objects.keys()].filter((k) => k.startsWith("research-private/backup/")); expect(n().filter((k) => k.includes("/words/"))).toHaveLength(2); expect(n().filter((k) => k.includes("/desk-"))).toHaveLength(1); expect((await all()).backup).toMatch(/^20/);
    for (let i = 0; i < 10; i += 1) { vi.setSystemTime(Date.now() + 60_000 * (i + 1)); await post(backup, { do: "copy" }); } vi.useRealTimers(); expect(n().filter((k) => k.includes("/desk-")).length).toBeLessThanOrEqual(8); expect(n().filter((k) => k.includes("/words/"))).toHaveLength(2);
  });
  it("gives the Founder the research from the other pages, and never the members", async () => { state.db.seed("guru_research_edits/F013-B01", { id: "F013-B01", set: { title: "Mine" }, history: [] }); state.db.seed("profiles/m", { email: "m@example.test" }); expect((await post(backup, { do: "place", place: "guru_research_edits" })).body).toMatchObject({ rows: [{ id: "F013-B01", data: { set: { title: "Mine" } } }], next: null }); expect((await post(backup, { do: "own" })).body.places).not.toContain("profiles"); for (const place of ["profiles", "users", "user_highlights", "research_bytes"]) expect((await post(backup, { do: "place", place })).status).toBe(400); });
});

describe("small things", () => {
  it("compares two texts", () => { expect(compare(["a", "b", "c"], ["a", "x", "c", "d"]).map((r) => `${r.how[0]}${r.x}`)).toEqual(["sa", "gb", "cx", "sc", "cd"]); expect(compare([], ["a"])).toEqual([{ how: "came", x: "a" }]); });
  it("gives plain words the checksum of their file", async () => { expect(await contentSha({ text: "abc" })).toBe(await shaOf("abc")); expect(await contentSha({ text: "abc", facts: [["a", "b"]] })).not.toBe(await shaOf("abc")); });
  it("counts drafts apart from what a person approved", async () => {
    await bring(FIRST()); const g = async () => ((await get(progress)).body.gurus as Any[]).find((x) => x.g === "guru-ram-das")!; expect(await g()).toMatchObject({ approvals: 0, desk: { chapter: 1, claim: 1 }, states: { draft: 2 }, batches: [{ b: "01", desk: 1, step: "draft", approved: false }] }); await post(desk, { ids: ["F014-B01"], set: { s: "approved", sure: true } }); expect(await g()).toMatchObject({ approvals: 1, batches: [{ approved: true }] });
    await post(desk, { plan: "guru-ram-das", count: 15 }); expect((await g()).planned).toBe(15); const third = ((await get(progress)).body.gurus as Any[]).find((x) => x.g === "guru-amar-das")!; expect(third.approvals).toBe(0); expect(third.batches.length).toBe(15); expect(third.batches.some((b: Any) => b.approved)).toBe(false);
  });
});
export type { Rec };
