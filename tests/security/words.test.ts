/** The full dictionary: who can open it, the Founder's switches, corrections, and that nothing leaks while it is hidden. Made-up letters only. */
import { gzipSync } from "node:zlib";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, resetState, signInAs, state } from "./helpers/mock-admin";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());

import * as audio from "@/app/api/dictionary/audio/route";
import * as api from "@/app/api/dictionary/route";
import { forgetDictionary, isLive, study, whoAsks } from "@/lib/words/store";

const U = "https://site.test/api/dictionary";
const line = (t: string, id = 1) => ({ id, ang: 1, line: id, by: "Writer", raag: "", t, b: null, n: null });
const word = (w: string, en: string, more: object = {}) => ({ w, r: "Kakhag (short)", l: "kakka", n: 5, a: 2, en: [en], pa: ["ਅਰਥ"], g: { kind: "Noun" }, m: [{ id: "m-1", s: "computer", v: [line(`${w} ਘਙ ॥`)] }], sch: [{ t: "Book", x: "SCHOLAR-NOTE" }], ...more });
const TWO = word("ਚਛਜ", "River", { r: "Chachhaj", m: [{ id: "a", t: "River", x: "Water that runs", p: "ਪ", s: "computer", v: [line("ਚਛਜ ਕਖਗੁ ॥", 2)] }, { id: "b", t: "Road", x: "A way", p: "ਫ", s: "differ", v: [line("ਟਠਡ ਚਛਜ ॥", 3)] }] });
const file = (words: object[], format = "learnsikhi-dictionary-research") => gzipSync(JSON.stringify({ format, version: 1, made: "2026-01-01", words }));
const FIRST = [word("ਕਖਗੁ", "PRIVATE lamp"), TWO];
const founder = () => signInAs({ uid: "f", email: FOUNDER_EMAIL }), editor = () => signInAs({ uid: "e", email: "e@example.test", role: "page_editor" }), visitor = () => signInAs(null);
const get = async (q: string) => { const r = await api.GET(new Request(`${U}?${q}`)); return { status: r.status, body: (await r.json()) as Record<string, any>, headers: r.headers }; };
const send = async (method: "PUT" | "POST", body: unknown, headers: Record<string, string> = {}) => { const raw = Buffer.isBuffer(body), r = await api[method](new Request(U, { method, headers: { "content-type": raw ? "application/gzip" : "application/json", ...headers }, body: raw ? new Uint8Array(body) : JSON.stringify(body) })); return { status: r.status, body: (await r.json()) as Record<string, any> }; };
const edit = (set: object, w = "ਕਖਗੁ") => send("PUT", { word: w, set });

beforeEach(async () => { resetState(); forgetDictionary(); founder(); expect((await send("POST", file(FIRST))).body).toMatchObject({ ok: true, added: 2, settings: { live: false, scholars: false, words: 2, meanings: 3 } }); });

describe("hidden until the Founder shows it", () => {
  it.each([["a visitor", visitor], ["a member", () => signInAs({ uid: "m", email: "m@example.test" })], ["a scholar", () => signInAs({ uid: "s", email: "s@example.test", role: "scholar" })], ["a restricted editor", () => signInAs({ uid: "r", email: "r@example.test", role: "page_editor", restricted: true })], ["an unverified founder address", () => signInAs({ uid: "x", email: FOUNDER_EMAIL, emailVerified: false })]])("gives nothing to %s", async (_n, who) => {
    who(); expect((await get("open=1")).body).toEqual({ ok: true, open: false, editor: false });
    for (const q of ["", "q=lamp", "word=ਕਖਗੁ", "letter=kakka", "study=", "words=ਕਖਗੁ"]) { const r = await get(q); expect(r.status, q).toBe(404); expect(JSON.stringify(r.body)).not.toMatch(/PRIVATE|River|SCHOLAR/); expect(r.headers.get("cache-control")).toContain("no-store"); }
    for (const r of [await edit({ en: "x" }), await send("POST", { live: true }), await send("POST", file(FIRST))]) expect(r.status).toBe(403);
    expect(await isLive()).toBe(false); expect((await get("settings")).status).toBe(403);
  });
  it("opens for page editors, who cannot switch it on or replace the file", async () => {
    editor(); expect((await get("word=ਕਖਗੁ")).body.view.en).toEqual(["PRIVATE lamp"]);
    expect((await send("POST", { live: true })).status).toBe(403); expect((await send("POST", file(FIRST))).status).toBe(403); expect((await get("settings")).status).toBe(403);
  });
  it("shows and hides again with one switch, and the scholars’ notes with another", async () => {
    await send("POST", { live: true }); visitor(); let v = (await get("word=ਕਖਗੁ")).body.view; expect(v.en).toEqual(["PRIVATE lamp"]); expect(v.sch).toBeUndefined(); expect(v.edit).toBeUndefined(); expect(v.original).toBeUndefined();
    founder(); await send("POST", { scholars: true }); visitor(); v = (await get("word=ਕਖਗੁ")).body.view; expect(v.sch).toHaveLength(1);
    founder(); await send("POST", { live: false }); visitor(); expect((await get("word=ਕਖਗੁ")).status).toBe(404);
  });
  it("stays hidden if the database cannot be read", async () => { await send("POST", { live: true }); forgetDictionary(); const collection = state.db.collection; state.db.collection = () => { throw new Error("down"); }; visitor(); expect(await isLive()).toBe(false); expect((await get("q=lamp")).status).toBe(404); state.db.collection = collection; });
  it("refuses changes sent from another site", async () => { for (const m of ["PUT", "POST"] as const) expect((await send(m, { live: true }, { "sec-fetch-site": "cross-site" })).status).toBe(403); });
  it("checks on every page for itself", () => {
    const root = path.join(process.cwd(), "app/dictionary/words"), pages = readdirSync(root, { recursive: true }).map(String).filter((f) => f.endsWith("page.tsx"));
    expect(pages).toHaveLength(5); for (const p of pages) expect(readFileSync(path.join(root, p), "utf8"), p).toMatch(/(mayOpen|whoAsks)\(\)[\s\S]*notFound\(\)/);
  });
});

describe("the file", () => {
  it("adds words, keeps corrections, and refuses a file that would lose words or is not a dictionary", async () => {
    await edit({ en: "My lamp" });
    expect((await send("POST", file([...FIRST, word("ਟਠਡ", "Hill")]))).body).toMatchObject({ added: 1, settings: { words: 3 } }); expect((await get("word=ਕਖਗੁ")).body.view.en).toEqual(["My lamp"]);
    expect((await send("POST", file([FIRST[0]]))).body.error).toMatch(/would lose 2 words/); expect((await send("POST", Buffer.from("nothing"))).body.error).toMatch(/not a dictionary file/); expect((await send("POST", file(FIRST, "other"))).body.error).toMatch(/not a dictionary file/);
    expect((await send("POST", file([...FIRST, word("ਟਠਡ", "Hill", { m: [{ id: "m", s: "computer", v: [line("ਕਖ ॥")] }] })]))).body.error).toMatch(/does not have the word/); expect((await get("settings")).body.settings.words).toBe(3);
  });
  it("survives a new server, from the stored parts alone", async () => { forgetDictionary(); expect((await get("word=ਚਛਜ")).body.view.m).toHaveLength(2); });
  it("cannot be switched on before there is a file", async () => { resetState(); forgetDictionary(); founder(); expect((await send("POST", { live: true })).body.error).toMatch(/Upload/); });
});

describe("correcting and hiding", () => {
  it("keeps the record, records who changed what, and can put it back", async () => {
    editor(); const v = (await edit({ en: "Candle\nLamp" })).body.view; expect(v.en).toEqual(["Candle", "Lamp"]); expect(v.original.en).toBe("PRIVATE lamp"); expect(v.edit.history).toMatchObject([{ by: "Page editor", field: "en", before: null, after: "Candle\nLamp" }]);
    expect((await edit({ en: null })).body.view.en).toEqual(["PRIVATE lamp"]);
  });
  it("hides a word everywhere for visitors, and a single meaning", async () => {
    await send("POST", { live: true }); await edit({ hide: "yes" }); await edit({ "senses.b.hide": "yes" }, "ਚਛਜ"); visitor();
    expect((await get("word=ਕਖਗੁ")).body).toMatchObject({ ok: false, missing: true }); expect((await get("q=lamp")).body.hits).toEqual([]); expect((await get("letter=kakka")).body.list.total).toBe(1); expect((await get("study=ਕਖਗੁ")).body.cards).toEqual([]);
    const v = (await get("word=ਚਛਜ")).body.view; expect(v.en).toEqual(["River"]); expect(JSON.stringify(v)).not.toContain("Road");
  });
  it("cannot change the Gurbani, the spelling or a status", async () => { for (const f of ["w", "m", "senses.a.v", "senses.a.s", "senses.none.t", "history", "__proto__", "senses.__proto__.t"]) expect((await edit({ [f]: "x" }, "ਚਛਜ")).body.ok, f).toBe(false); });
  it("takes back “checked” when the wording changes afterwards", async () => { expect((await edit({ checked: "A. Person" })).body.view.checked).toBe("A. Person"); expect((await edit({ en: "Other" })).body.view.checked).toBeUndefined(); expect((await edit({ en: "Third", checked: "B. Person" })).body.view.checked).toBe("B. Person"); });
});

describe("learning and sound", () => {
  it("gives one card for each meaning, with its own line, and marks what is not sure", async () => expect((await study(await whoAsks(), ["ਚਛਜ"])).map((c) => [c.meaning, c.line!.t, c.sure])).toEqual([["River", "ਚਛਜ ਕਖਗੁ ॥", true], ["Road", "ਟਠਡ ਚਛਜ ॥", false]]));
  it("finds a word by spelling, sound and meaning", async () => { for (const q of ["ਕਖਗੁ", "ਕਖਗ", "kakhag", "lamp"]) expect((await get(new URLSearchParams({ q }).toString())).body.hits[0].w, q).toBe("ਕਖਗੁ"); });
  it("keeps a recording only with the name of the person who checked it", async () => {
    const put = (by: string, type = "audio/mpeg", size = 500) => audio.PUT(new Request(`${U}/audio?${new URLSearchParams({ word: "ਕਖਗੁ", by })}`, { method: "PUT", headers: { "content-type": type }, body: new Uint8Array(size) })), play = () => audio.GET(new Request(`${U}/audio?${new URLSearchParams({ word: "ਕਖਗੁ" })}`));
    expect((await put("")).status).toBe(422); expect((await put("A", "text/html")).status).toBe(422); expect((await put("A", "audio/mpeg", 800_000)).status).toBe(422); expect((await play()).status).toBe(404);
    expect((await put("A. Person")).status).toBe(200); expect((await get("word=ਕਖਗੁ")).body.view.audio).toEqual({ by: "A. Person" }); expect((await (await play()).arrayBuffer()).byteLength).toBe(500);
    visitor(); expect((await play()).status).toBe(404); expect((await put("A")).status).toBe(403);
  });
});
