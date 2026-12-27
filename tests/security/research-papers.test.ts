/** Research papers: approved one at a time, and nothing unresolved can get into one. Synthetic text only. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, jsonRequest, resetState, signInAs, state, type TestSession } from "./helpers/mock-admin";

const SECRET = "The synthetic wall was built by giants", LINE = "ਪਰਖ ਪੰਕਤੀ", TEST_LINE = "Synthetic line on Ang 9999";
const doc = (slug: string, more: object = {}) => ({
  slug, title: "The synthetic village", summary: "A village.", fullMarkdown: `text of ${slug}`, sourceIds: [], expansionSlugs: [],
  levels: [
    { level: 1, title: "L1", markdown: "A small village stood by a river." },
    { level: 3, title: "L3", markdown: `### A. The river\n\nThe river moved west, as Smith (*A History of the Synthetic River*, 1950) shows.\n\n### B. The wall\n\n${SECRET}, some farmers said.\n\n### C. The song\n\n> ${TEST_LINE}\n> ${LINE}\n\n### D. The bridge\n\nThe bridge was finished in the yeer of rain.` },
    { level: 4, title: "L4", markdown: "REGISTER-WORDS only for the desk." },
  ], ...more,
});
const data = {
  documents: [doc("village"), doc("plain-only", { levels: [{ level: 1, title: "L1", markdown: "Short." }] })],
  sources: [{ id: "s1", title: "A History of the Synthetic River", author: "Ann Smith", url: "https://books.example/river", citations: [{ ref: "V-S001", title: "A History of the Synthetic River", author: "Ann Smith (1950)", documentSlug: "village", locator: "Chapter 2", urls: ["https://books.example/river"], establishes: "PRIVATE-ESTABLISHES", inspection: "PRIVATE-INSPECTION" }] }],
  entities: [
    { id: "p-village", kind: "place", label: "Village", aliases: [], documentSlugs: ["village"], coordinates: { lat: 1, lng: 2 } },
    { id: "e-flood", kind: "event", label: "The flood", aliases: [], documentSlugs: [], startYear: 1500, eraOrDate: "1500" },
    { id: "doc-village", kind: "publication", label: "Village", aliases: [], documentSlugs: ["village"] },
  ],
};
vi.mock("server-only", () => ({}));
vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => ({ ...(await (await import("./helpers/mock-admin")).publicContentCacheFactory()), addCacheEpochBumpToBatch: () => {}, clearLocalPublicContentCache: () => 0, getEpochValidatedPublicCache: async () => ({ hit: undefined, epoch: null }), setEpochValidatedPublicCache: () => {} }));
vi.mock("@/lib/knowledge/public-khoji", () => ({ readPublicKhoji: () => ({ data }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import * as one from "@/app/api/founder/papers/[slug]/route";
import * as all from "@/app/api/founder/papers/route";
import * as cite from "@/app/sikhstacks/papers/[slug]/cite/route";
import * as pdf from "@/app/sikhstacks/papers/[slug]/pdf/route";
import { digest } from "@/lib/papers/rules";
import { livePaper, livePapers } from "@/lib/papers/public";
import type { OpenPaper, OpenPoints } from "@/lib/papers/store";

const URL_ = "https://site.test/api/founder/papers", params = (slug: string) => ({ params: Promise.resolve({ slug }) });
const founder = () => signInAs({ uid: "founder", email: FOUNDER_EMAIL });
const json = async (res: Response) => ({ status: res.status, ...(await res.json()) });
const open = async (slug = "village") => (await json(await one.GET(jsonRequest(`${URL_}/${slug}`, { method: "GET" }), params(slug)))).paper as OpenPaper;
const act = async (body: Record<string, unknown>, slug = "village") => json(await one.POST(jsonRequest(`${URL_}/${slug}`, { body: { rev: (await open(slug)).rev, ...body } }), params(slug)));
const claim = { id: "c1", ref: "V-C001", text: `${SECRET}.`, settled: false, held: true, note: "PRIVATE-NOTE" };
const gurbani = { id: "FIX-1", gurbani: true, critical: false, severity: "critical", finding: "PRIVATE-FINDING about the line", change: "PRIVATE-CHANGE", replacement: null, passages: [TEST_LINE] };
const typo = { id: "FIX-2", gurbani: false, critical: false, severity: "low", finding: "PRIVATE-SPELLING", change: "year", replacement: "in the year of rain", passages: ["in the yeer of rain"] };
const list = (more: object = {}, general: object[] = []) => ({ format: "learnsikhi-paper-checks", version: 2, general, claims: [], chapters: [{ slug: "village", text: digest("text of village"), withheld: [], corrections: [gurbani, typo], claims: [claim], ...more }] });
const point = { id: "ALL-1", scope: "papers", chapters: [], severity: "P1", status: "OPEN", finding: "PRIVATE-GENERAL", change: "", gurbani: false };
const openList = async () => (await json(await all.GET(jsonRequest(`${URL_}?open`, { method: "GET" })))).open as OpenPoints;
const settle = async (body: object) => json(await all.POST(jsonRequest(URL_, { body: { action: "general", rev: (await openList()).rev, ...body } })));
const load = (body: unknown = list()) => all.POST(jsonRequest(URL_, { body }));
const part = (p: OpenPaper, heading: string) => p.assessment!.sections.find((s) => s.heading === heading)!;
const take = async (heading: string, more: object = {}) => { const s = part(await open(), heading); return act({ action: "section", id: s.id, choice: "in", hash: s.hash, ...more }); };
const prepare = async () => { await load(); await take("In brief"); await take("The river"); await act({ action: "references", hash: (await open()).assessment!.references.hash }); };
const approve = (more: object = {}) => act({ action: "approve", approved: true, ...more });
const everythingPublic = async () => JSON.stringify([await livePapers(), await livePaper("village"), await livePaper("village", 2)]);

beforeEach(() => { resetState(); founder(); });

describe("who can reach this", () => {
  const outsiders: [string, TestSession | null, number][] = [["a visitor", null, 401], ["a member", { uid: "m", email: "m@example.test" }, 403], ["a scholar", { uid: "s", email: "s@example.test", role: "scholar" }, 403], ["a sevadar", { uid: "v", email: "v@example.test", role: "sevadar" }, 403], ["the Founder by cookie alone", { uid: "founder", email: FOUNDER_EMAIL, viaCookie: true }, 401]];
  it.each(outsiders)("%s cannot see the private list, decide, or approve", async (_n, who, status) => {
    await prepare(); const before = JSON.stringify([...state.db.docs]); signInAs(who);
    for (const res of [await all.GET(jsonRequest(URL_, { method: "GET" })), await all.GET(jsonRequest(`${URL_}?open`, { method: "GET" })), await all.POST(jsonRequest(URL_, { body: { action: "general", id: "ALL-1", rev: 0, note: "long enough" } })), await load(), await one.GET(jsonRequest(`${URL_}/village`, { method: "GET" }), params("village")), await one.POST(jsonRequest(`${URL_}/village`, { body: { action: "approve", rev: 3, approved: true } }), params("village"))]) { expect(res.status).toBe(status); expect(await res.text()).not.toMatch(/PRIVATE|giants/); }
    expect(JSON.stringify([...state.db.docs])).toBe(before);
  });
});

describe("what holds a paper back", () => {
  it("nothing can be approved without the private list, or with one made for another text", async () => {
    expect((await open()).problem).toMatch(/Add the private list/); expect((await approve()).status).toBe(409);
    await load(list({ text: "of-another-text" })); expect((await open()).problem).toMatch(/earlier text/); expect((await approve()).status).toBe(409);
    expect(await livePapers()).toEqual([]);
  });
  it("holds each part an open correction or an unresolved claim touches, and refuses to take it in", async () => {
    await load(); const p = await open();
    expect(p.assessment!.sections.map((s) => [s.heading, s.state])).toEqual([["In brief", "unread"], ["The river", "unread"], ["The wall", "held"], ["The song", "held"], ["The bridge", "held"]]);
    for (const h of ["The wall", "The song", "The bridge"]) expect((await take(h, { gurbani: true })).status).toBe(409);
  });
  it("a correction that fits no single part holds the whole paper", async () => {
    await prepare(); await load(list({ corrections: [gurbani, typo, { ...typo, id: "FIX-3", passages: [] }] }));
    expect((await open()).blocked.join()).toMatch(/chapter as a whole/); expect((await approve()).status).toBe(422);
  });
  it("Gurbani needs its own confirmation each time", async () => {
    await load();
    expect(await act({ action: "correction", id: "FIX-1", choice: "keep" })).toMatchObject({ status: 409, needs: "gurbani" });
    expect((await act({ action: "correction", id: "FIX-1", choice: "keep", gurbani: true })).status).toBe(200);
    expect(await take("The song")).toMatchObject({ status: 409, needs: "gurbani" });
    expect((await take("The song", { gurbani: true })).status).toBe(200);
  });
  it("a correction with no exact wording cannot be applied, and one with it is", async () => {
    await load();
    expect((await act({ action: "correction", id: "FIX-1", choice: "use", gurbani: true })).status).toBe(400);
    await act({ action: "correction", id: "FIX-2", choice: "use" });
    expect(part(await open(), "The bridge")).toMatchObject({ state: "unread", markdown: "The bridge was finished in the year of rain." });
  });
  it("a claim needs the source it was checked in", async () => {
    await load(); expect((await act({ action: "claim", id: "c1", basis: "yes" })).status).toBe(400);
    await act({ action: "claim", id: "c1", basis: "Smith 1950, page 12" }); expect(part(await open(), "The wall").state).toBe("unread");
  });
  it("a changed correction or claim makes an earlier decision void", async () => {
    await load(); await act({ action: "claim", id: "c1", basis: "Smith 1950, page 12" }); await take("The wall"); expect(part(await open(), "The wall").state).toBe("ready");
    await load(list({ claims: [{ ...claim, text: `${SECRET}, in one night.` }] })); expect(part(await open(), "The wall").state).toBe("held");
  });
  it("needs a plain summary, an academic part and references", async () => {
    await load(); expect((await approve()).blocked).toEqual(["Approve at least one part in plain words.", "Approve at least one academic part.", "Check the reference list."]);
    await load({ ...list(), chapters: [{ slug: "plain-only", text: digest("text of plain-only"), withheld: [], corrections: [], claims: [] }] });
    expect((await open("plain-only")).blocked.join()).toMatch(/no academic part/);
  });
  it("refuses a decision made on an older state", async () => {
    await load(); const { rev } = await open(); await take("In brief");
    expect((await one.POST(jsonRequest(`${URL_}/village`, { body: { action: "details", title: "x", rev } }), params("village"))).status).toBe(409);
  });
  it("a critical correction to Gurbani needs a named person and a printed copy as well", async () => {
    await load(list({ corrections: [{ ...gurbani, critical: true }, typo] }));
    expect(await act({ action: "correction", id: "FIX-1", choice: "keep", gurbani: true })).toMatchObject({ status: 409, needs: "witness" }); expect(part(await open(), "The song").state).toBe("held");
    expect((await act({ action: "correction", id: "FIX-1", choice: "keep", gurbani: true, witness: "A named reader, printed Bir" })).status).toBe(200); expect(part(await open(), "The song").state).toBe("unread");
  });
  it("a general correction holds the papers it is about, until it is decided once", async () => {
    await prepare(); const scopes = [point, { ...point, id: "ALL-2", scope: "chapters", chapters: ["village"] }, { ...point, id: "ALL-3", scope: "chapters", chapters: ["elsewhere"] }, { ...point, id: "ALL-4", scope: "gurbani", gurbani: true }, { ...point, id: "ALL-5", scope: "records" }];
    await load(list({}, scopes)); expect((await open()).general.map((g) => g.id)).toEqual(["ALL-1", "ALL-2"]); expect((await approve()).status).toBe(422);
    expect((await openList()).general).toHaveLength(5);
    expect((await settle({ id: "ALL-1", note: "short" })).status).toBe(400); expect((await settle({ id: "ALL-1", note: "Checked by hand" })).status).toBe(200); await settle({ id: "ALL-2", note: "Checked by hand" });
    expect(await settle({ id: "ALL-4", note: "Checked by hand" })).toMatchObject({ status: 409, needs: "gurbani" });
    await act({ action: "correction", id: "FIX-1", choice: "keep", gurbani: true }); await take("The song", { gurbani: true }); expect((await open()).general.map((g) => g.id)).toEqual(["ALL-4"]);
    await settle({ id: "ALL-4", note: "Checked by hand", gurbani: true }); expect((await approve()).status).toBe(200); expect(await everythingPublic()).not.toMatch(/PRIVATE|ALL-\d/);
    await load(list({}, [{ ...point, finding: "PRIVATE-GENERAL, reworded" }])); expect((await open()).general).toHaveLength(1);
  });
  it("gives the Founder back the passages the public chapter leaves out, still held", async () => {
    const level = data.documents[0].levels[0], before = level.markdown; level.markdown = "A small village.\n\n[A passage is left out here until it has been checked.]";
    try { await load(list({ withheld: [`WITHHELD words, ${TEST_LINE}.`] })); expect(part(await open(), "In brief")).toMatchObject({ state: "held", markdown: `A small village.\n\nWITHHELD words, ${TEST_LINE}.` }); } finally { level.markdown = before; }
  });
  it("a paper laid out beforehand is a starting point with nothing approved, and never replaces the Founder's own work", async () => {
    const prepared = [{ slug: "village", title: "Laid out", with: ["plain-only"], out: ["l3-2"], added: ["e-flood"], removed: [] }], both = { ...list(), prepared, chapters: [list().chapters[0], { slug: "plain-only", text: digest("text of plain-only"), withheld: [], corrections: [], claims: [] }] };
    await load(both); const p = await open(); expect([p.title, p.with, p.ready]).toEqual(["Laid out", ["plain-only"], 0]); expect(p.assessment!.sections.map((s) => s.state)).toEqual(["unread", "unread", "out", "held", "held"]);
    await act({ action: "details", title: "My own title" }); await load(both); expect((await open()).title).toBe("My own title");
    expect((await load({ ...both, prepared: [{ ...prepared[0], with: ["unknown"] }] })).status).toBe(400);
  });
  it("takes academic parts from another chapter, with everything that is open about them", async () => {
    await load({ ...list(), chapters: [list().chapters[0], { slug: "plain-only", text: digest("text of plain-only"), withheld: [], corrections: [], claims: [] }] });
    await act({ action: "details", with: ["village"] }, "plain-only"); const p = await open("plain-only");
    expect(p.assessment!.sections.map((s) => s.heading)).toEqual(["In brief", "The river", "The wall", "The song", "The bridge"]); expect(part(p, "The wall").state).toBe("held");
  });
  it("a refused list changes nothing", async () => {
    await load(); const before = JSON.stringify([...state.db.docs]);
    for (const bad of [{}, { ...list(), format: "other" }, list({ slug: "unknown" }), list({ claims: [{ id: "x" }] })]) expect((await load(bad)).status).toBe(400);
    expect(JSON.stringify([...state.db.docs])).toBe(before);
  });
});

describe("publishing", () => {
  it("needs the Founder's tick, then publishes only the approved parts", async () => {
    await prepare(); expect(await act({ action: "approve" })).toMatchObject({ status: 409, needs: "approval" }); expect(await livePapers()).toEqual([]);
    expect((await approve()).status).toBe(200);
    const { version: v, card } = (await livePaper("village"))!;
    expect([v.plain.map((s) => s.heading), v.academic.map((s) => s.heading), v.left_out, card.current]).toEqual([["In brief"], ["The river"], 3, 1]);
    expect(v.academic[0].markdown).toContain("1950)\uE0101\uE011"); expect(v.references).toHaveLength(1); expect(v.records.map((r) => r.id)).toEqual(["p-village"]);
    expect(await everythingPublic()).not.toMatch(/PRIVATE|giants|FIX-|V-C001|V-S001|REGISTER|9999|yeer|founder/);
  });
  it("keeps every version as it was, and asks what changed", async () => {
    await prepare(); await approve(); const first = JSON.stringify((await livePaper("village", 1))!.version);
    expect((await approve({ note: "Nothing really" })).status).toBe(409);
    await act({ action: "correction", id: "FIX-2", choice: "use" }); await take("The bridge"); expect((await open()).changed).toBe(true);
    expect(await approve()).toMatchObject({ status: 409, needs: "note" }); expect((await approve({ note: "Added the part about the bridge" })).status).toBe(200);
    expect(JSON.stringify((await livePaper("village", 1))!.version)).toBe(first);
    expect((await livePaper("village"))!.card.versions.map((v) => [v.n, v.note])).toEqual([[1, "First published"], [2, "Added the part about the bridge"]]);
    await act({ action: "version", n: 1, on: false }); expect(await livePaper("village", 1)).toBeNull(); expect(await livePaper("village")).not.toBeNull();
    expect((await act({ action: "version", n: 2, on: false })).status).toBe(400);
  });
  it("comes off the website at once, with its PDF and citations, and goes back only while nothing is open", async () => {
    await prepare(); await approve(); const ask = { params: Promise.resolve({ slug: "village" }) }, req = new Request("https://site.test/x");
    expect((await cite.GET(req, ask)).status).toBe(200);
    await act({ action: "live", on: false }); expect(await livePaper("village")).toBeNull();
    expect((await pdf.GET(req, ask)).status).toBe(404); expect((await cite.GET(req, ask)).status).toBe(404);
    await act({ action: "live", on: true }); expect(await livePaper("village")).not.toBeNull();
    await act({ action: "live", on: false }); await load(list({ corrections: [gurbani, typo, { ...gurbani, id: "FIX-9", passages: ["The river moved west"] }] }));
    expect((await act({ action: "live", on: true })).status).toBe(409); expect(await livePaper("village")).toBeNull();
  });
  it("warns the Founder when a new correction touches the published text, without telling readers", async () => {
    await prepare(); await approve(); await load(list({ corrections: [gurbani, typo, { ...typo, id: "FIX-9", passages: ["The river moved west"], replacement: null }] }));
    expect((await open()).alerts.join()).toMatch(/FIX-9/); expect(await everythingPublic()).not.toMatch(/FIX-9|PRIVATE/);
  });
  it("a summary the Founder writes is held to the same rules", async () => {
    await prepare(); await act({ action: "details", plain: `${SECRET}, they say.` });
    expect((await open()).assessment!.sections[0]).toMatchObject({ id: "own-1", state: "held" });
  });
  it("connects to records the Founder adds, such as an event on the Timeline", async () => {
    await prepare(); await act({ action: "record", id: "e-flood", on: true }); expect((await act({ action: "record", id: "nothing", on: true })).status).toBe(404); await approve();
    expect((await livePaper("village"))!.version.records.at(-1)).toMatchObject({ id: "e-flood", onTimeline: true, when: "1500" }); expect((await livePapers())[0].records).toContain("e-flood");
  });
  it("makes a PDF of the version, with its text and nothing private", async () => {
    await prepare(); await approve(); const res = await pdf.GET(new Request("https://site.test/x?version=1"), { params: Promise.resolve({ slug: "village" }) }), file = Buffer.from(await res.arrayBuffer());
    expect([res.status, res.headers.get("content-type"), file.subarray(0, 5).toString()]).toEqual([200, "application/pdf", "%PDF-"]);
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs"); const read = await getDocument({ data: new Uint8Array(file) }).promise; let text = "";
    for (let i = 1; i <= read.numPages; i += 1) text += (await (await read.getPage(i)).getTextContent()).items.map((x) => ("str" in x ? x.str : "")).join(" ");
    for (const w of ["The synthetic village", "The river moved west", "References", "Revision history", "First published"]) expect(text.replace(/\s+/g, " ")).toContain(w);
    expect(text).not.toMatch(/PRIVATE|giants|FIX-|yeer/);
  });
});
