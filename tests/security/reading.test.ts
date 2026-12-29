/** Reading like a book, writing on pages, and highlights: what people see changes, and no word of the research or of Gurbani does. Made-up Gurmukhi letters only. */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { FOUNDER_EMAIL, resetState, signInAs, state } from "./helpers/mock-admin";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());

import * as hl from "@/app/api/highlights/route";
import * as text from "@/app/api/khoji/text/route";
import { Markdown } from "@/components/khoji/markdown";
import { cleanHighlight, findQuote, isPage } from "@/lib/highlights";
import { blocksOf, isSource, joinBlocks, keepsGurmukhi, linksTo, locked, notesInPlace, parts } from "@/lib/khoji-one/ease";
import { forgetOne } from "@/lib/khoji-one/store";
import { edition } from "@/lib/gurus/edition";
import { readPublicKhoji } from "@/lib/knowledge/public-khoji";
import { chapterHtml } from "@/lib/knowledge/chapter-html";
import { LOOK_SCRIPT, lookClass, READ_FONTS } from "@/lib/reading-look";

const chapters = () => edition()!.entries.filter((e) => e.kind === "chapter" && e.text);
const html = (t: string, ease = true) => renderToStaticMarkup(createElement(Markdown, { text: t, ease }));
describe("reading like a book", () => {
  it("keeps every chapter letter for letter when it is taken apart and put together", () => { expect(chapters().length).toBeGreaterThan(20); for (const e of chapters()) expect(joinBlocks(blocksOf(e.text!))).toBe(e.text); });
  it("shows a long paragraph in parts without losing or changing a word", () => { let cut = 0; for (const e of chapters()) for (const b of blocksOf(e.text!)) { const p = parts(b.text); if (p.length > 1) { cut += 1; expect(p.join(" ").replace(/\s+/g, " ")).toBe(b.text.replace(/\s+/g, " ")); } } expect(cut).toBeGreaterThan(50); });
  it("never cuts inside brackets, bold words, a table, or a paragraph with Gurmukhi", () => { const s = "This is a sentence that is long enough to count. ".repeat(14).trim(); expect(parts(s).length).toBeGreaterThan(1); for (const x of [`(${s})`, `**${s}**`, `| ${s} |`, `> ${s}`, `${s} ਕਖਗ`, `# ${s}`]) expect(parts(x)).toHaveLength(1); });
  it("folds only brackets that are nothing but sources", () => {
    for (const s of ["Hambly, *Encyclopaedia Iranica*; Foundations 01.2, Chapter 1", "Macauliffe 1909, vol. 2, ch. 6", "Chapter 7", "https://example.org/a"]) expect(isSource(s)).toBe(true);
    for (const s of ["disputed", "born 1469", "October 1708: Dissolution", "*pavitrata*", "Ang 967", "recorded by Macauliffe from later chronicles", "1414–1451", "ਕਖਗ"]) expect(isSource(s)).toBe(false);
    expect(html("Delhi fell (Macauliffe 1909, vol. 2, ch. 6). It is (disputed).")).toMatch(/aria-label="Source: Macauliffe 1909[^>]+>.*It is \(disputed\)\./); expect(html("x (Chapter 7)", false)).toContain("(Chapter 7)");
  });
  it("accepts fonts, sizes, links and notes from the lists, and nothing else", () => {
    expect(html("[words]{font=lora size=large}")).toContain('<span class="rf-lora rs-large">words</span>'); expect(html("[a](/khoji?read=x) [b](https://x.test)")).toMatch(/<a href="\/khoji\?read=x">a<\/a> <a href="https:\/\/x\.test" target="_blank"/);
    for (const x of ["[w]{font=evil}", '[w]{style="x"}', "[w](javascript:alert(1))", "<script>x</script>"]) for (const out of [html(x), chapterHtml(x, "t").html]) expect(out).not.toMatch(/class="rf-evil|<span style|href="javascript|<script/);
    expect(html("[w](//evil.test)")).not.toContain("<a"); expect(chapterHtml("[w]{font=nunito size=small} ^[a note]", "t").html).toMatch(/rf-nunito rs-small.*Source: a note/); expect(lookClass("font=evil size=9")).toBeUndefined(); expect(html("a \\* b \\[c\\]")).toContain("a * b [c]");
  });
  it("turns footnotes into notes in place", () => expect(notesInPlace("One[^1] two.\n\n[^1]: A [book], 1909")).toBe("One^[A (book), 1909] two."));
  it("has every font and its licence in the code, and paints only names it knows", () => { const files = readdirSync(path.join(process.cwd(), "app/fonts/reading")); expect(files.filter((f) => f.endsWith("OFL.txt"))).toHaveLength(5); expect(files.filter((f) => f.endsWith(".woff2"))).toHaveLength(20); const css = readFileSync(path.join(process.cwd(), "app/reading-fonts.css"), "utf8"); for (const f of READ_FONTS) { expect(css).toContain(`--rf-${f.id}:`); expect(LOOK_SCRIPT).toContain(f.id); } expect(css).not.toMatch(/https?:\/\//); });
});
describe("Gurmukhi while writing", () => {
  it("must stay, in order, and more may be added", () => { expect(keepsGurmukhi("a ਕਖ b ਗਘ", "x ਕਖ y ਗਘ z ਙ")).toBe(true); for (const s of ["ਕਖ", "ਗਘ ਕਖ", "ਕ ਖ ਗਘ", ""]) expect(keepsGurmukhi("ਕਖ ਗਘ", s)).toBe(false); });
  it("closes verses and drawings", () => { expect(locked("ਕਖਗਘਙ ਚਛਜਝਞ ਟਠਡਢਣ ॥")).toBe("gurbani"); expect(locked("```mermaid\nx\n```")).toBe("drawing"); expect(locked("The word ਕਖ in a sentence of English words.")).toBeNull(); });
  it("finds links to records", () => expect(linksTo("[a](/khoji?read=doc-x) [b](/other) [c](/khoji?read=doc-x)")).toEqual(["doc-x"]));
});

const founder = () => signInAs({ uid: "f", email: FOUNDER_EMAIL }), scholar = (uid = "s") => signInAs({ uid, email: `${uid}@example.test`, role: "scholar" }), member = (uid = "m") => signInAs({ uid, email: `${uid}@example.test`, role: "member" }), visitor = () => signInAs(null);
const T = "https://site.test/api/khoji/text", H = "https://site.test/api/highlights";
const get = async (q: string) => { const r = await text.GET(new Request(`${T}?${q}`)); return { status: r.status, body: (await r.json()) as Record<string, any> }; };
const post = async (body: object, headers: Record<string, string> = {}) => { const r = await text.POST(new Request(T, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) })); return { status: r.status, body: (await r.json()) as Record<string, any> }; };
describe("writing on a page", () => {
  beforeEach(() => { resetState(); forgetOne(); });
  const ID = "doc-mecca", open = async () => (await get(`id=${ID}`)).body;
  it("is closed to visitors and members", async () => { for (const who of [visitor, member]) { who(); expect((await get(`id=${ID}`)).status).toBe(404); expect((await post({ do: "save", id: ID, text: "x" })).status).toBe(404); } });
  it("lets the Founder change a page, keeps every version, and puts the first text back", async () => {
    founder(); const a = await open(); expect(a.may).toBe("founder"); expect((await post({ do: "save", id: ID, base: a.base, text: `${a.text}\n\nOne more paragraph.` })).status).toBe(200); const b = await open(); expect(b.text).toContain("One more paragraph."); expect(b.old).toHaveLength(1);
    expect((await post({ do: "save", id: ID, base: a.base, text: "An old window" })).body.error).toMatch(/another window/); expect((await post({ do: "first", id: ID, base: b.base })).status).toBe(200); const c = await open(); expect(c.text).toBe(a.text); expect(c.old).toHaveLength(1); expect((await get(`id=${ID}&v=${c.old[0].v}`)).body.text).toContain("One more paragraph.");
  });
  it("keeps a draft for its writer alone", async () => { scholar(); const a = await open(); await post({ do: "draft", id: ID, base: a.base, text: `${a.text}\n\nMy draft.` }); expect((await open()).draft.text).toContain("My draft."); scholar("other"); expect((await open()).draft).toBeNull(); founder(); const f = await open(); expect(f.draft).toBeNull(); expect(f.sent).toEqual([]); });
  it("lets a scholar send, and only the Founder use it", async () => {
    scholar(); const a = await open(), next = `${a.text}\n\nFrom a scholar.`; expect((await post({ do: "save", id: ID, base: a.base, text: next })).body.error).toMatch(/Only the Founder/); expect((await post({ do: "first", id: ID, base: a.base })).status).toBe(422); await post({ do: "send", id: ID, base: a.base, text: next, note: "please" }); expect((await open()).text).toBe(a.text); expect((await get("sent=1")).body.sent).toEqual([]);
    founder(); const f = await open(); expect(f.sent[0]).toMatchObject({ note: "please", stale: false }); await post({ do: "save", id: ID, base: f.base, text: f.sent[0].text, from: f.sent[0].key }); expect((await open()).text).toContain("From a scholar."); expect((await get("sent=1")).body.sent).toEqual([]);
  });
  it("refuses a text in which Punjabi letters are gone, and requests from other sites", async () => {
    founder(); const e = readPublicKhoji().data.documents; let tried = 0; for (const { slug } of e) { const r = await get(`id=doc-${slug}`); if (r.status !== 200) continue; const t = r.body.text as string, i = t.search(/[\u0A00-\u0A7F]/); if (i < 0) continue; expect((await post({ do: "save", id: `doc-${slug}`, base: r.body.base, text: t.slice(0, i) + t.slice(i + 1) })).body.error).toMatch(/Punjabi letters/); if ((tried += 1) > 3) break; }
    expect(tried).toBeGreaterThan(0);
    expect((await post({ do: "save", id: ID, text: "x" }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
  });
});
describe("highlights", () => {
  beforeEach(() => resetState());
  const item = (id: string, more: object = {}) => ({ id, page: "/khoji?read=F013-B01", title: "A chapter", quote: "some words", before: "a", after: "b", colour: "y", at: "2026-12-29T10:00:00.000Z", ...more }), list = async () => ((await (await hl.GET(new Request(H))).json()) as { list?: { id: string; colour: string }[] }).list, send = async (b: object, h: Record<string, string> = {}) => (await hl.POST(new Request(H, { method: "POST", headers: h, body: JSON.stringify(b) }))).status;
  it("belong to one person, and nobody else reads or changes them", async () => { visitor(); expect((await hl.GET(new Request(H))).status).toBe(401); expect(await send({ do: "add", item: item("one-111") })).toBe(401); member("a"); expect(await send({ do: "add", item: item("one-111") })).toBe(200); member("b"); expect(await list()).toEqual([]); await send({ do: "remove", id: "one-111" }); member("a"); expect(await list()).toHaveLength(1); founder(); expect(await list()).toEqual([]); });
  it("can be coloured again, taken away, brought along once, and cleared", async () => { member("a"); await send({ do: "merge", items: [item("one-111"), item("two-222"), item("one-111")] }); await send({ do: "merge", items: [item("one-111")] }); expect(await list()).toHaveLength(2); await send({ do: "colour", id: "one-111", colour: "p" }); expect((await list())![0].colour).toBe("p"); await send({ do: "remove", id: "one-111" }); expect(await list()).toHaveLength(1); await hl.DELETE(new Request(H, { method: "DELETE" })); expect(await list()).toEqual([]); });
  it("refuse other addresses, other colours, other sites and too many", async () => { member("a"); for (const x of [{ page: "https://evil.test/" }, { page: "//evil.test" }, { page: "/api/x" }, { colour: "red" }, { quote: "" }]) expect(await send({ do: "add", item: item("bad-111", x) })).toBe(422); expect(await send({ do: "add", item: item("one-111") }, { "sec-fetch-site": "cross-site" })).toBe(403); expect(await send({ do: "merge", items: Array.from({ length: 1001 }, (_, i) => item(`many-${i}x`)) })).toBe(422); expect(await list()).toEqual([]); });
  it("find their place again, also when the words stand there twice", () => { expect(findQuote("aXYbcXYd", { quote: "X Y", before: "c", after: "d" })).toEqual([5, 7]); expect(findQuote("abc", { quote: "zz", before: "", after: "" })).toBeNull(); expect(isPage("/sikhstacks/a-story")).toBe(true); expect(cleanHighlight(item("x".repeat(3)))).toBeNull(); });
});
void state;
