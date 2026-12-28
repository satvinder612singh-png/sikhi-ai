/** Research on the Gurus: private until the Founder publishes it, one record at a time or together. Made-up records only. */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, resetState, signInAs, state } from "./helpers/mock-admin";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/gurus/edition", () => ({ edition: () => box.live }));
const box = vi.hoisted(() => ({ live: null as unknown }));
vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());

import * as api from "@/app/api/gurus/route";
import { spots } from "@/components/gurus/map";
import { split } from "@/components/gurus/reading";
import { entryPage, forgetGurus, guruPage, isFounder, listGurus, move, saveEdit } from "@/lib/gurus/store";
import { KINDS, type Debate } from "@/lib/gurus/types";

const U = "https://site.test/api/gurus", G = "guru-one";
const rec = (id: string, kind: string, batch: string, more: object = {}) => ({ id, guru: G, kind, batch, n: 0, title: `SECRET ${id}`, text: `SECRET text ${id}`, f: [["Source", `SECRET source ${id}`]], s: "complete", ...more });
const LIST = [rec("ch-1", "chapter", "01"), rec("st-1", "story", "01"), rec("gb-1", "gurbani", "01", { f: [["Plain sense", "SECRET sense"], ["Ang", "1"]] }), rec("qu-1", "question", "01"), rec("cl-1", "claim", "01"), rec("ch-2", "chapter", "02", { warn: "SECRET problem" }), rec("st-2", "story", "02")].map((e, n) => ({ ...e, n }));
const file = (entries: object[], format = "learnsikhi-guru-research") => gzipSync(JSON.stringify({ format, version: 1, made: "x", gurus: [{ slug: G, name: "Guru One", no: 2, years: "1", about: "a" }, { slug: "other", name: "Other", no: 1, years: "0", about: "b", href: "/khoji" }], entries }));
const founder = () => signInAs({ uid: "f", email: FOUNDER_EMAIL });
const OTHERS: [string, () => void][] = [["a visitor", () => signInAs(null)], ["a member", () => signInAs({ uid: "m", email: "m@example.test" })], ["a scholar", () => signInAs({ uid: "s", email: "s@example.test", role: "scholar" })], ["a page editor", () => signInAs({ uid: "e", email: "e@example.test", role: "page_editor" })], ["a restricted founder", () => signInAs({ uid: "r", email: FOUNDER_EMAIL, restricted: true })], ["an unverified founder address", () => signInAs({ uid: "x", email: FOUNDER_EMAIL, emailVerified: false })]];
const call = async (method: "GET" | "PUT" | "POST", body?: unknown, q = "", headers: Record<string, string> = {}) => { const raw = Buffer.isBuffer(body), r = await api[method](new Request(`${U}${q}`, { method, headers: { ...(body ? { "content-type": raw ? "application/gzip" : "application/json" } : {}), ...headers }, ...(body ? { body: raw ? new Uint8Array(body as Buffer) : JSON.stringify(body) } : {}) })); return { status: r.status, body: (await r.json()) as Record<string, any>, headers: r.headers }; };
const go = (step: object) => call("POST", { guru: G, ...step });
/** Everything an ordinary visitor could be shown. */
const seen = async () => { const f = await isFounder(); return JSON.stringify([await listGurus(f), await guruPage(f, G, KINDS), ...(await Promise.all(LIST.map((e) => entryPage(f, G, e.id))))]); };

beforeEach(async () => { resetState(); forgetGurus(); founder(); expect((await call("POST", file(LIST))).body).toMatchObject({ ok: true, added: 7 }); });

describe("private until published", () => {
  it.each(OTHERS)("gives nothing to %s", async (_n, who) => {
    who(); expect(await isFounder()).toBe(false); expect(await seen()).toBe(JSON.stringify([[], null, ...LIST.map(() => null)]));
    for (const r of [await call("GET"), await call("GET", undefined, `?guru=${G}&kind=story`), await go({ all: true, to: "published", override: true }), await call("PUT", { id: "ch-1", set: { title: "x" } }), await call("POST", file(LIST))]) { expect(r.status).toBe(404); expect(JSON.stringify(r.body)).not.toContain("SECRET"); expect(r.headers.get("cache-control")).toContain("no-store"); expect(r.headers.get("x-robots-tag")).toContain("noindex"); }
    expect(await seen()).not.toContain("SECRET");
  });
  it("refuses the tools themselves, not only their address", async () => { await expect(move(false, { guru: G, all: true, to: "published", override: true })).rejects.toThrow(/Founder/); await expect(saveEdit(false, "ch-1", { title: "x" })).rejects.toThrow(/Founder/); });
  it("keeps the whole address closed to visitors after publishing", async () => { await go({ ids: ["st-1"], to: "published", override: true }); signInAs(null); expect((await call("GET")).status).toBe(404); });
  it("refuses changes from another site", async () => { for (const m of ["PUT", "POST"] as const) expect((await call(m, { guru: G, all: true, to: "published" }, "", { "sec-fetch-site": "cross-site" })).status).toBe(403); });
  it("shows nothing when the database cannot be read", async () => { await go({ all: true, to: "published", override: true }); forgetGurus(); const c = state.db.collection; state.db.collection = () => { throw new Error("down"); }; signInAs(null); expect(await listGurus(false)).toEqual([]); expect(await entryPage(false, G, "st-1")).toBeNull(); state.db.collection = c; });
  it("checks on every page for itself, and is not in the sitemap", () => {
    const root = path.join(process.cwd(), "app/gurus"), pages = readdirSync(root, { recursive: true }).map(String).filter((f) => f.endsWith("page.tsx")); expect(pages).toHaveLength(4);
    for (const p of pages) expect(readFileSync(path.join(root, p), "utf8"), p).toMatch(/isFounder\(\)[\s\S]*notFound\(\)/); expect(readFileSync(path.join(process.cwd(), "app/sitemap.ts"), "utf8")).not.toContain("/gurus");
  });
});

describe("publishing", () => {
  it("needs approval, unless the Founder overrides it, and then visitors see a label", async () => {
    expect((await go({ ids: ["st-1"], to: "published" })).status).toBe(422); signInAs(null); expect(await entryPage(false, G, "st-1")).toBeNull();
    founder(); await go({ ids: ["st-1"], to: "published", override: true }); signInAs(null); const v = (await entryPage(false, G, "st-1"))!; expect(v.entry.draft).toBe(true); for (const k of ["status", "hidden", "warn", "history", "original", "labels", "s"]) expect(v.entry, k).not.toHaveProperty(k); expect(v.near).toEqual([]);
    founder(); await go({ ids: ["st-1"], to: "approved" }); signInAs(null); expect(await entryPage(false, G, "st-1")).toBeNull();
    founder(); await go({ ids: ["st-1"], to: "published" }); signInAs(null); expect((await entryPage(false, G, "st-1"))!.entry.draft).toBeUndefined();
  });
  it("needs the override for an approved record with a known problem, and never shows the problem", async () => {
    await go({ ids: ["ch-2"], to: "approved" }); expect((await go({ ids: ["ch-2"], to: "published" })).status).toBe(422); await go({ ids: ["ch-2"], to: "published", override: true }); signInAs(null); expect(await seen()).not.toContain("SECRET problem"); expect((await entryPage(false, G, "ch-2"))!.entry.draft).toBe(true);
  });
  it("publishes one chapter with its records, and leaves the working notes private", async () => {
    expect((await go({ chapter: "ch-1", to: "published", override: true })).body.done).toBe(3); signInAs(null); const all = await seen(); for (const id of ["ch-1", "st-1", "gb-1"]) expect(all).toContain(`text ${id}`); for (const id of ["qu-1", "cl-1", "ch-2", "st-2"]) expect(all).not.toContain(id);
  });
  it("publishes a whole Guru: only what is approved, or everything with the override", async () => {
    await go({ ids: ["st-1"], to: "approved" }); expect((await go({ all: true, to: "published" })).body).toMatchObject({ done: 1, skipped: 4 }); expect((await go({ all: true, to: "published", override: true })).body.done).toBe(5);
    signInAs(null); const all = await seen(); expect(all).not.toMatch(/qu-1|cl-1/); expect((await entryPage(false, G, "st-1"))!.entry.draft).toBeUndefined();
  });
  it("hides, shows again and makes everything private", async () => {
    await go({ all: true, to: "published", override: true }); await go({ ids: ["st-1"], hide: true }); signInAs(null); expect(await seen()).not.toContain("st-1");
    founder(); await go({ ids: ["st-1"], hide: false }); signInAs(null); expect(await seen()).toContain("st-1"); founder(); await go({ all: true, to: "review" }); signInAs(null); expect(await seen()).not.toContain("SECRET"); expect(await listGurus(false)).toEqual([]);
  });
  it("refuses steps that do not exist and choices that are empty", async () => { for (const s of [{ all: true, to: "live" }, { ids: ["st-1"] }, { to: "published" }, { ids: ["none"], to: "review" }, { chapter: "none", to: "review" }]) expect((await go(s)).status, JSON.stringify(s)).toBe(422); });
});

describe("the file and the Founder's words", () => {
  it("adds records, keeps choices, and sends changed public words back to review", async () => {
    await go({ ids: ["st-1", "st-2"], to: "published", override: true });
    expect((await call("POST", file([...LIST.map((e) => (e.id === "st-1" ? { ...e, text: "SECRET new" } : e)), rec("st-3", "story", "02")]))).body).toMatchObject({ added: 1 }); signInAs(null); const all = await seen(); expect(all).not.toContain("SECRET new"); expect(all).toContain("text st-2");
  });
  it("refuses a file that would lose records, approves itself or is something else", async () => {
    expect((await call("POST", file(LIST.slice(1)))).body.error).toMatch(/would lose 1 record/); for (const s of ["published", "approved"]) expect((await call("POST", file([...LIST, rec("x-1", "story", "01", { s })]))).body.error).toMatch(/Only you can approve/);
    for (const f of [Buffer.from("no"), file(LIST, "other"), file([...LIST, LIST[0]]), file([...LIST, rec("../x", "story", "01")])]) expect((await call("POST", f)).status).toBe(422);
  });
  it("keeps the first wording, the changes, and can put it back", async () => {
    const v = (await call("PUT", { id: "st-1", set: { text: "Mine", f0: "Better" } })).body.entry; expect(v).toMatchObject({ text: "Mine", f: [["Source", "Better"]], original: { text: "SECRET text st-1" } }); expect(v.history).toHaveLength(2);
    expect((await call("PUT", { id: "st-1", set: { text: null } })).body.entry.text).toBe("SECRET text st-1");
  });
  it("cannot change Gurbani, a status or an unknown field", async () => { for (const set of [{ text: "x" }, { title: "x" }, { f1: "2" }]) expect((await call("PUT", { id: "gb-1", set })).status).toBe(422); expect((await call("PUT", { id: "gb-1", set: { f0: "Sense" } })).status).toBe(200); for (const k of ["s", "status", "f9", "__proto__", "constructor", "id"]) expect((await call("PUT", { id: "st-1", set: JSON.parse(`{"${k}":"x"}`) })).status, k).toBe(422); });
});

it("splits a chapter into five levels, the research and its sources", () => {
  const t = "# Section 1: Five\n## Level 1: a\nA\n## **Level 2 — b**\nB\n## Level 3\nC\n## Level 4\nD\n## Level 5\nE\n# **SECTION 2: story**\nLong\n# Section 4: Bibliography\nBooks", r = split(t);
  expect(r.levels).toEqual(["A", "B", "C", "D", "E"]); expect(r.full).toContain("Long"); expect(r.sources).toContain("Books"); expect(split("Only text")).toEqual({ levels: [], full: "Only text", sources: "" });
});

describe("the map", () => {
  const at = (id: string, lat: number, lon: number, more: object = {}) => ({ id, guru: G, kind: "event", batch: "01", n: 0, title: id, f: [], con: "life", lat, lon, ...more }) as never;
  it("puts records that would touch under one mark, and leaves out what is outside the view", () => {
    const list = [at("a", 31.55, 74.34), at("b", 31.56, 74.35, { con: "world" }), at("c", 29.95, 78.16), at("far", 51.5, -0.1)], s = spots(list, "punjab", 800);
    expect(s.map((x) => x.items.map((e) => e.id))).toEqual([["a", "b"], ["c"]]); expect(s[0].con).toBe("life"); expect(s[1].x).toBeGreaterThan(s[0].x); expect(s[1].y).toBeGreaterThan(s[0].y); expect(spots(list, "world", 800).flatMap((x) => x.items)).toHaveLength(4);
  });
  it("holds only land and rivers in the public drawing", () => { const d = JSON.parse(readFileSync(path.join(process.cwd(), "public/maps/natural-earth.json"), "utf8")); expect(Object.keys(d).sort()).toEqual(["near", "rivers", "source", "world"]); for (const k of ["near", "rivers", "world"]) expect(d[k]).toMatch(/^[MLZ\d .-]+$/); });
});

describe("the public edition", () => {
  const real = JSON.parse(readFileSync(path.join(process.cwd(), "data/gurus-public/edition.json"), "utf8")) as { debates: Debate[]; gurus: { slug: string; href?: string }[]; entries: { id: string; kind: string; guru: string; s: string; title: string; text?: string; f: [string, string][]; warn?: string }[] };
  const OPEN = { gurus: [{ slug: G, name: "Guru One", no: 2, years: "1", about: "a" }], entries: [{ ...rec("ch-1", "chapter", "01"), n: 0, title: "Open", text: "OPEN words", f: [], s: "published" }] };
  beforeEach(() => { resetState(); forgetGurus(); box.live = OPEN; return () => { box.live = null; forgetGurus(); }; });
  it("is there for visitors as a draft, and the Founder can take it down and put it back", async () => {
    signInAs(null); expect((await entryPage(false, G, "ch-1"))!.entry).toMatchObject({ text: "OPEN words", draft: true });
    founder(); await go({ ids: ["ch-1"], hide: true }); signInAs(null); expect(await entryPage(false, G, "ch-1")).toBeNull(); expect(await listGurus(false)).toEqual([]);
    founder(); await go({ ids: ["ch-1"], hide: false }); await go({ all: true, to: "review" }); signInAs(null); expect(await listGurus(false)).toEqual([]);
  });
  it("keeps its own words after a private file is uploaded, and the file stays private", async () => {
    founder(); expect((await call("POST", file(LIST))).body.ok).toBe(true); signInAs(null); const all = await seen(); expect(all).toContain("OPEN words"); expect(all).not.toContain("SECRET");
  });
  it("shows nothing when the switches cannot be read", async () => { const c = state.db.collection; state.db.collection = () => { throw new Error("down"); }; signInAs(null); await expect(listGurus(false)).rejects.toThrow(); state.db.collection = c; });
  it("shows a debate only while its chapter is open", async () => {
    box.live = { ...OPEN, debates: [{ entry: "ch-1", title: "Two dates", label: "Date", statement: "ONE", groups: [], changes: [] }] }; signInAs(null); expect((await entryPage(false, G, "ch-1"))!.debate?.statement).toBe("ONE"); expect((await guruPage(false, G, KINDS))!.debates).toHaveLength(1);
    founder(); await go({ ids: ["ch-1"], hide: true }); signInAs(null); expect(await seen()).not.toContain("ONE");
  });
  it("gives the birth date of the third Guru in the wording the Founder approved, with every other date, source and correction", () => {
    const SAY = "5 May 1479 is the commonly accepted birth date of Sri Guru Amar Das Ji, supported by modern Sikh institutional and academic references. Earlier historical accounts differ, and the earliest surviving evidence for this date remains under investigation.";
    const [d] = real.debates, text = real.entries.find((e) => e.id === "F013-B02")!.text!; expect(d.entry).toBe("F013-B02"); expect(d.statement).toBe(SAY); expect(text.split(SAY)).toHaveLength(3); expect(text).not.toMatch(/best supported/i);
    for (const id of ["F013-B01-T06", "F013-B02-T01", "F013-B15-T01"]) expect(real.entries.find((e) => e.id === id)!.f).toContainEqual(["About this date", SAY]);
    expect(d.groups.map((g) => g.kind)).toEqual(["accepted", "established", "tradition", "disputed"]); for (const g of d.groups) for (const r of g.rows) { expect(r.source && r.written && r.how, r.date).toBeTruthy(); expect(["Direct", "Indirect"]).toContain(r.evidence); }
    for (const y of ["1467", "1474", "1469", "1509"]) expect(JSON.stringify(d.groups)).toContain(y); expect(d.changes[0].was).toBe("1479 is the best supported year.");
    expect(JSON.stringify(real.debates)).not.toMatch(/[\u0A00-\u0A7F]/); // No Gurmukhi here: nothing in it could be mistaken for checked Gurbani.
  });
  it("has both lives, no working notes and no quotation that is known to be wrong", () => {
    const of = (g: string) => real.entries.filter((e) => e.guru === g && e.kind === "chapter"); expect(of("guru-angad-dev")).toHaveLength(14); expect(of("guru-amar-das")).toHaveLength(15);
    for (const e of real.entries) { expect(["claim", "question", "picture", "paper"], e.id).not.toContain(e.kind); expect(e.warn, e.id).toBeUndefined(); expect(e.s).toBe("published"); expect(JSON.stringify([e.title, e.text ?? "", e.f]), e.id).not.toMatch(/gemini|chatgpt|google drive|\.json\b|\.csv\b|directly inspected|\bBatch \d/i); }
    for (const e of of("guru-angad-dev")) expect(split(e.text!).levels, e.id).toHaveLength(5);
  });
});
