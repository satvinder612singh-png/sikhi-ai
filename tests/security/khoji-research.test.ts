/** Who can reach Khoji research, and what can ever become public. Synthetic records only. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, jsonRequest, resetState, signInAs, state, type TestSession } from "./helpers/mock-admin";

vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());

import { NextRequest } from "next/server";
import * as library from "@/app/api/khoji/library/route";
import * as levels from "@/app/api/khoji/levels/route";
import * as research from "@/app/api/khoji/research/route";
import * as text from "@/app/api/khoji/research/text/route";
import { checkResearchPackage, extractLevels, publicLevels } from "@/lib/khoji/research-package";
import { clearPublicKhojiCache } from "@/lib/khoji/store";

const BASE = "https://site.test/api/khoji";
const FILE = "# Private heading\nSECRET-INTRO\n\n## LEVEL 1 — QUICK DISCOVERY\nOpen text [H05F-S005]\n\n---\n\n## LEVEL 2 — UNDERSTAND THE STORY\nStory text (`ASSAM-S001`, `ASSAM-S002`).\n### A part of the story\nMore story\n\n## F. PRIVATE REGISTER\nSECRET-REGISTER\n\n## LEVEL 4 — RESEARCH DESK\nSECRET-DESK\n\n## LEVEL 5 — BECOME A KHOJI\nA question\n";
const record = (id: string, extra: Record<string, unknown> = {}) => ({ id, kind: "place", title: `Title ${id}`, summary: `SUMMARY-${id}`, evidence: "tradition", status: "pending", sourceIds: ["s1"], blockers: [], ...extra });
const pack = (extra: Record<string, unknown> = {}) => ({
  format: "learnsikhi-khoji-research", version: 1,
  records: [record("one", { docId: "file-a", docRole: "main", lat: 31, lon: 75 }), record("two", { status: "held", blockers: ["c1"] }), record("bare", { sourceIds: [], docId: "file-b" })],
  links: [{ id: "one--two", from: "one", to: "two", label: "Synthetic", cls: "literary", cite: "PRIVATE-CITE", status: "pending" }],
  sources: [{ id: "s1", title: "Source one", url: "https://example.test/a", inspection: "PRIVATE-INSPECTION" }, { id: "s2", title: "PRIVATE-SOURCE" }],
  claims: [{ id: "HC-1", claim: "PRIVATE-CLAIM", docId: "file-a" }],
  corrections: [{ id: "c1", where: "Somewhere", severity: "critical", finding: "PRIVATE-FINDING", correction: "Fix", docId: "file-b" }],
  visuals: [{ id: "v1", title: "PRIVATE-VISUAL", rights: "C", status: "pending" }], gaps: [{ id: "g1", kind: "research", title: "PRIVATE-GAP" }],
  documents: [{ id: "file-a", title: "File A", batch: "1", status: "pending", markdown: FILE }, { id: "file-b", title: "File B", batch: "1", status: "pending", markdown: FILE }, { id: "audit-1", title: "Audit", batch: "Audit", status: "review", markdown: FILE }],
  ...extra,
});
const founder = () => signInAs({ uid: "founder", email: FOUNDER_EMAIL });
const req = (path: string, method = "GET", body?: unknown) => new NextRequest(jsonRequest(BASE + path, { method, body }));
const post = (body: unknown) => research.POST(req("/research", "POST", body));
const move = async (type: string, ids: string[], status: string) => (await research.PATCH(req("/research", "PATCH", { action: "status", type, ids, status }))).json();
const visitor = async () => { clearPublicKhojiCache(); const res = await library.GET(); return { status: res.status, raw: await res.clone().text(), body: await res.json() }; };

beforeEach(() => { resetState(); clearPublicKhojiCache(); });

describe("access", () => {
  const outsiders: [string, TestSession | null, number][] = [
    ["a visitor", null, 401], ["a member", { uid: "m", email: "m@example.test" }, 403], ["a page editor", { uid: "e", email: "e@example.test", role: "page_editor" }, 403],
    ["a scholar", { uid: "s", email: "s@example.test", role: "scholar" }, 403], ["a sevadar", { uid: "v", email: "v@example.test", role: "sevadar" }, 403],
    ["an unverified Founder address", { uid: "x", email: FOUNDER_EMAIL, emailVerified: false }, 403], ["the Founder by cookie alone", { uid: "founder", email: FOUNDER_EMAIL, viaCookie: true }, 401],
  ];
  it.each(outsiders)("%s cannot read, add or change research", async (_name, session, status) => {
    founder();
    expect((await post(pack())).status).toBe(200);
    const before = JSON.stringify([...state.db.docs]);
    signInAs(session);
    for (const res of [await research.GET(req("/research")), await text.GET(req("/research/text?id=file-a")), await post(pack()), await research.PATCH(req("/research", "PATCH", { action: "status", type: "record", ids: ["one"], status: "approved" }))]) {
      expect(res.status).toBe(status);
      expect(await res.text()).not.toMatch(/SUMMARY|SECRET|PRIVATE/);
    }
    expect(JSON.stringify([...state.db.docs])).toBe(before);
  });
  it("the Founder can read everything, and answers are never stored by a cache", async () => {
    founder();
    await post(pack());
    const res = await research.GET(req("/research"));
    expect(res.headers.get("cache-control")).toContain("no-store");
    const { research: all } = await res.json();
    expect([all.records.length, all.links.length, all.corrections.length, all.gaps.length, all.documents.length]).toEqual([3, 1, 1, 1, 3]);
    expect(JSON.stringify(all.documents)).not.toContain("SECRET");
    expect((await (await text.GET(req("/research/text?id=file-a"))).json()).markdown).toBe(FILE);
  });
});

describe("importing", () => {
  it("cannot arrive approved or published", async () => {
    founder();
    for (const status of ["approved", "published", "live"]) {
      const res = await post(pack({ records: [record("one", { status })] }));
      expect(res.status).toBe(400);
    }
    expect(state.db.docs.size).toBe(0);
  });
  it("refuses broken links, unknown sources, bad positions, unsafe addresses and other files", () => {
    const bad = (extra: Record<string, unknown>) => expect(checkResearchPackage(pack(extra)).ok, JSON.stringify(extra).slice(0, 90)).toBe(false);
    bad({ links: [{ id: "x", from: "one", to: "gone", label: "l", cls: "literary", status: "pending" }] });
    bad({ records: [record("one", { sourceIds: ["nope"] })], links: [] });
    bad({ records: [record("one", { lat: 95, lon: 10 })], links: [] });
    bad({ records: [record("one", { lat: 10 })], links: [] });
    bad({ records: [record("one", { evidence: "symbolic", lat: 31, lon: 81 })], links: [] });
    bad({ sources: [{ id: "s1", title: "x", url: "javascript:alert(1)" }] });
    bad({ records: [record("one"), record("one")], links: [] });
    expect(checkResearchPackage({ hello: 1 }).ok).toBe(false);
    expect(checkResearchPackage(pack()).ok).toBe(true);
  });
  it("adding the same package twice changes nothing, and never overwrites an edit or a decision", async () => {
    founder();
    await post(pack());
    expect((await (await post(pack())).json()).result).toMatchObject({ added: 0, updated: 0, unchanged: 13 });
    await move("record", ["one"], "approved");
    expect((await research.PATCH(req("/research", "PATCH", { action: "edit", id: "bare", fields: { summary: "Edited here" } }))).status).toBe(200);
    const next = pack({ records: [record("one", { summary: "NEW", docId: "file-a" }), record("two", { status: "held", blockers: ["c1"], summary: "NEW TWO" }), record("bare", { sourceIds: [], docId: "file-b", summary: "NEW" })] });
    const { result } = await (await post(next)).json();
    expect(result.kept).toEqual(["record one", "record bare"]);
    expect(state.db.read("khoji_items/record--one")).toMatchObject({ status: "approved", data: { summary: "SUMMARY-one" } });
    expect(state.db.read("khoji_items/record--bare")).toMatchObject({ status: "review", data: { summary: "Edited here" } });
    expect(state.db.read("khoji_items/record--two")).toMatchObject({ status: "held", data: { summary: "NEW TWO" } });
  });
});

describe("publishing", () => {
  it("shows visitors nothing until the Founder approves and then publishes", async () => {
    founder();
    await post(pack());
    expect((await visitor()).body).toMatchObject({ ok: true, records: [], links: [], sources: [], documents: [] });
    expect((await move("record", ["one"], "published")).refused).toEqual([{ id: "one", reason: "Approve it before publishing." }]);
    await move("record", ["one"], "approved");
    expect((await visitor()).body.records).toEqual([]);
    expect((await move("record", ["one"], "published")).changed).toEqual(["one"]);
    const { body, raw } = await visitor();
    expect(body.records.map((r: { id: string }) => r.id)).toEqual(["one"]);
    expect(body.sources).toEqual([{ id: "s1", title: "Source one", url: "https://example.test/a" }]);
    expect(raw).not.toMatch(/PRIVATE|SECRET|file-a|blockers/);
    await move("record", ["one"], "held");
    expect((await visitor()).body.records).toEqual([]);
  });
  it("keeps back records with an open correction or no source", async () => {
    founder();
    await post(pack());
    const first = await move("record", ["two", "bare"], "approved");
    expect(first.changed).toEqual([]);
    expect(first.refused).toEqual([{ id: "two", reason: "Resolve c1 first." }, { id: "bare", reason: "It has no source." }]);
    await move("correction", ["c1"], "resolved");
    expect((await move("record", ["two"], "approved")).changed).toEqual(["two"]);
  });
  it("shows a connection only when both of its records are published", async () => {
    founder();
    await post(pack());
    await move("correction", ["c1"], "resolved");
    await move("record", ["one", "two"], "approved"); await move("record", ["one"], "published"); await move("link", ["one--two"], "approved");
    expect((await move("link", ["one--two"], "published")).refused[0].reason).toBe("Publish both of its records first.");
    await move("record", ["two"], "published"); await move("link", ["one--two"], "published");
    const both = await visitor();
    expect(both.body.links).toHaveLength(1);
    expect(both.raw).not.toContain("PRIVATE-CITE");
    await move("record", ["two"], "review");
    expect((await visitor()).body.links).toEqual([]);
  });
  it("never publishes claims, corrections, image notes, gaps or audit files", async () => {
    founder();
    await post(pack());
    for (const [type, id] of [["claim", "HC-1"], ["source", "s2"], ["correction", "c1"], ["gap", "g1"], ["visual", "v1"], ["document", "audit-1"]]) {
      await move(type, [id], "approved");
      expect((await move(type, [id], "published")).changed, `${type} ${id}`).toEqual([]);
    }
    expect((await visitor()).raw).not.toMatch(/PRIVATE|SECRET/);
  });
  it("gives visitors only the reading levels of a published file", async () => {
    founder();
    await post(pack());
    expect((await levels.GET(req("/levels?id=file-a"))).status).toBe(404);
    expect((await move("document", ["file-b"], "approved")).refused[0].reason).toBe("Resolve c1 first.");
    await move("document", ["file-a"], "approved"); await move("document", ["file-a"], "published");
    signInAs(null);
    const res = await levels.GET(req("/levels?id=file-a"));
    const raw = await res.clone().text();
    expect((await res.json()).levels).toEqual({ 1: "Open text", 2: "Story text.\n### A part of the story\nMore story", 5: "A question" });
    expect(raw).not.toMatch(/SECRET|H05F|ASSAM/);
    expect((await levels.GET(req("/levels?id=../x"))).status).toBe(400);
  });
  it("an edit to published wording goes back for review", async () => {
    founder();
    await post(pack());
    await move("record", ["one"], "approved"); await move("record", ["one"], "published");
    await research.PATCH(req("/research", "PATCH", { action: "edit", id: "one", fields: { summary: "Changed" } }));
    expect((await visitor()).body.records).toEqual([]);
    for (const fields of [{ summary: "" }, { evidence: "certain" }, { status: "published" }, {}]) expect((await research.PATCH(req("/research", "PATCH", { action: "edit", id: "one", fields }))).status).toBe(400);
  });
  it("records who made each change", async () => {
    founder();
    await post(pack());
    await move("record", ["one"], "approved");
    const log = [...state.db.docs].filter(([k]) => k.startsWith("khoji_log/")).map(([, v]) => v);
    expect(log).toEqual(expect.arrayContaining([expect.objectContaining({ action: "import", by: "founder" }), expect.objectContaining({ action: "status", to: "approved", ids: ["one"], by: "founder" })]));
  });
});

describe("reading levels", () => {
  it("takes only the five levels from a file and leaves the research desk out of the visitor's copy", () => {
    const found = extractLevels(FILE);
    expect(Object.keys(found)).toEqual(["1", "2", "4", "5"]);
    expect(Object.keys(publicLevels(found))).toEqual(["1", "2", "5"]);
  });
});
