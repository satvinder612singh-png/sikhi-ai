import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, resetState, signInAs, state } from "../security/helpers/mock-admin";
import { _resetRateLimitBucketsForTests } from "@/lib/rate-limit";
import { clearLearningCache } from "@/lib/learning-public-cache";

vi.mock("@/lib/firebase/admin", async () => (await import("../security/helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("../security/helpers/mock-admin")).publicContentCacheFactory());

import * as api from "@/app/api/learning/route";
import { parseCsv, csvToRawItems } from "@/lib/learning-import";

const B = "https://site.test/api/learning";
const post = (body: unknown) => api.POST(new Request(B, { method: "POST", body: JSON.stringify(body) }));
const pub = async () => (await (await api.GET(new Request(B))).json());
const founder = () => signInAs({ uid: "f1", email: FOUNDER_EMAIL });

const src = { title: "Test source", url: "https://example.org/a", accessed: "2026-12-11", supports: "Synthetic fact." };
const quiz = (id: string, extra: Record<string, unknown> = {}) => ({
  id, kind: "quiz", category: "Test", difficulty: "beginner", language: "en",
  question: `Synthetic question number ${id}?`, options: ["Alpha", "Beta", "Gamma"], correctIndex: 1,
  explanation: "Synthetic explanation.", sources: [src],
  verification: { status: "unverified" }, published: false, ...extra,
});

beforeEach(() => { resetState(); _resetRateLimitBucketsForTests(); clearLearningCache(); });

describe("csv", () => {
  it("parses quotes, commas, doubled quotes and newlines", () => {
    expect(parseCsv('a,b\r\n"x, y","he said ""hi""\nthere"\n')).toEqual([["a", "b"], ["x, y", 'he said "hi"\nthere']]);
  });
  it("maps columns to items and always marks them unverified", () => {
    const csv = "id,kind,category,difficulty,language,question,option1,option2,correctIndex,explanation,source1_title,source1_url,source1_accessed,source1_supports\n" +
      'csv-item-one,quiz,Test,beginner,en,"Q one?",A,B,0,Because.,S,https://example.org/s,2026-12-11,Fact\n';
    const { items } = csvToRawItems(csv);
    expect(items[0]).toMatchObject({ id: "csv-item-one", options: ["A", "B"], correctIndex: 0, published: false });
  });
});

describe("access", () => {
  it("only the Founder can import or review; guests get 401", async () => {
    expect((await post({ action: "import_preview" })).status).toBe(401);
    signInAs({ uid: "s", email: "s@example.test", role: "sevadar" });
    expect((await post({ action: "import_preview", format: "json", content: "[]" })).status).toBe(403);
    expect((await api.GET(new Request(`${B}?mode=admin`))).status).toBe(403);
  });
});

describe("reads", () => {
  it("the admin listing checks the role before reading anything", async () => {
    const spy = vi.spyOn(state.db as any, "collection");
    expect((await api.GET(new Request(`${B}?mode=admin`))).status).toBe(401);
    signInAs({ uid: "m", email: "m@example.test", role: "member" });
    expect((await api.GET(new Request(`${B}?mode=admin`))).status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });
  it("the public catalogue never reads unpublished drafts", async () => {
    founder();
    await post({ action: "import_commit", format: "json", content: JSON.stringify({ items: [quiz("draft-only-1")] }) });
    signInAs(null);
    const proto = Object.getPrototypeOf((state.db as any).collection("learning_items"));
    const where = vi.spyOn(proto, "where");
    const get = vi.spyOn(proto, "get");
    expect((await pub()).items).toHaveLength(0);
    // Both public reads are queries filtered to published documents; no plain collection scan.
    expect(where.mock.calls).toEqual([["published", "==", true], ["published", "==", true]]);
    expect(get).not.toHaveBeenCalled();
  });
});

describe("import", () => {
  const importJson = (items: unknown[], pathways: unknown[] = [], action = "import_commit") =>
    post({ action, format: "json", content: JSON.stringify({ items, pathways }) });

  it("preview writes nothing; commit saves only valid rows and reports the rest", async () => {
    founder();
    const items = [quiz("good-item-1"), quiz("bad-item-1", { correctIndex: 9 })];
    const prev = await (await importJson(items, [], "import_preview")).json();
    expect(prev.dryRun).toBe(true);
    expect(state.db.read("learning_items/good-item-1")).toBeUndefined();
    const res = await (await importJson(items)).json();
    expect(res.imported).toBe(1);
    expect(res.skipped).toHaveLength(1);
    expect(state.db.read("learning_items/good-item-1")).toBeDefined();
    expect(state.db.read("learning_items/bad-item-1")).toBeUndefined();
  });

  it("a partial import names every pathway it leaves out and why", async () => {
    founder();
    const pw = (id: string, steps: string[]) => ({ id, title: id, description: "", language: "en", difficulty: "beginner", steps });
    const items = [quiz("good-item-2"), quiz("bad-item-2", { correctIndex: 9 })];
    const prev = await (await importJson(items, [pw("path-ok-one", ["good-item-2"]), pw("path-needs-bad", ["good-item-2", "bad-item-2"])], "import_preview")).json();
    expect(prev.report.pathwaysInFile).toBe(2);
    expect(prev.report.pathways).toBe(1);
    expect(prev.report.skippedPathways).toEqual([{ id: "path-needs-bad", reason: expect.stringContaining("bad-item-2") }]);
  });

  it("an import file cannot smuggle in approval, publication or verified quotes", async () => {
    founder();
    await importJson([quiz("sneaky-item-1", { published: true, verification: { status: "approved", reviewedBy: "x", reviewedAt: "2026-01-01" } })]);
    const saved = state.db.read("learning_items/sneaky-item-1") as any;
    expect(saved.published).toBe(false);
    expect(saved.verification.status).toBe("unverified");
    expect((await pub()).items).toHaveLength(0);
  });

  it("existing ids are never overwritten", async () => {
    founder();
    await importJson([quiz("same-id-item")]);
    const res = await (await importJson([quiz("same-id-item", { question: "Changed wording entirely here?" })])).json();
    expect(res.imported).toBe(0);
    expect((state.db.read("learning_items/same-id-item") as any).question).toContain("same-id-item");
  });
});

describe("review workflow", () => {
  const setup = async () => {
    founder();
    await post({ action: "import_commit", format: "json", content: JSON.stringify([quiz("review-item-1")]) });
  };
  it("approve publishes; schedule hides until the date; editing sends it back to review", async () => {
    await setup();
    expect((await post({ action: "approve", id: "review-item-1" })).status).toBe(200);
    expect((await pub()).items).toHaveLength(1);
    await post({ action: "schedule", id: "review-item-1", publishAt: "2999-01-01T00:00:00Z" });
    expect((await pub()).items).toHaveLength(0);
    await post({ action: "schedule", id: "review-item-1", publishAt: "" });
    expect((await pub()).items).toHaveLength(1);
    await post({ action: "edit", id: "review-item-1", patch: { explanation: "Reworded explanation text." } });
    expect((await pub()).items).toHaveLength(0);
    expect((state.db.read("learning_items/review-item-1") as any).verification.status).toBe("unverified");
  });
  it("public output carries no reviewer names or internal notes", async () => {
    await setup();
    await post({ action: "approve", id: "review-item-1" });
    const body = JSON.stringify(await pub());
    expect(body).not.toContain(FOUNDER_EMAIL);
    expect(body).not.toContain("verification");
  });
  it("recycle hides, restore returns it to review (not live), purge needs recycle + confirmation", async () => {
    await setup();
    await post({ action: "approve", id: "review-item-1" });
    await post({ action: "recycle", id: "review-item-1" });
    expect((await pub()).items).toHaveLength(0);
    expect((await post({ action: "purge", id: "review-item-1" })).status).toBe(400);
    await post({ action: "restore", id: "review-item-1" });
    expect((await pub()).items).toHaveLength(0);
    expect((await post({ action: "purge", id: "review-item-1", confirm: "DELETE-FOREVER" })).status).toBe(409);
    await post({ action: "recycle", id: "review-item-1" });
    expect((await post({ action: "purge", id: "review-item-1", confirm: "DELETE-FOREVER" })).status).toBe(200);
    expect(state.db.read("learning_items/review-item-1")).toBeUndefined();
  });
  it("a quote must be verified by a named person before the item can be approved", async () => {
    founder();
    const q = { text: "ਇਕ ਓਅੰਕਾਰ", reference: "SGGS Ang 1", ang: 1, sourceTitle: "Licensed text", sourceUrl: "https://example.org/sggs", licence: "Test licence" };
    await post({ action: "import_commit", format: "json", content: JSON.stringify([quiz("quote-item-1", { gurbaniQuotes: [q] })]) });
    expect((await post({ action: "approve", id: "quote-item-1" })).status).toBe(422);
    await post({ action: "verify_quote", id: "quote-item-1", index: 0 });
    expect((await post({ action: "approve", id: "quote-item-1" })).status).toBe(200);
  });
});

describe("pathways", () => {
  it("a pathway is only learner-visible when published and every step is live", async () => {
    founder();
    await post({ action: "import_commit", format: "json", content: JSON.stringify({ items: [quiz("step-item-one"), quiz("step-item-two", { question: "A completely different synthetic prompt?" })], pathways: [{ id: "intro-path", title: "Intro", description: "d", language: "en", difficulty: "beginner", steps: ["step-item-one", "step-item-two"], published: true }] }) });
    expect((state.db.read("learning_pathways/intro-path") as any).published).toBe(false);
    expect((await post({ action: "pathway_publish", id: "intro-path" })).status).toBe(409);
    await post({ action: "approve", id: "step-item-one" });
    await post({ action: "approve", id: "step-item-two" });
    expect((await post({ action: "pathway_publish", id: "intro-path" })).status).toBe(200);
    expect((await pub()).pathways).toHaveLength(1);
    await post({ action: "recycle", id: "step-item-two" });
    expect((await pub()).pathways).toHaveLength(0);
  });
  it("pathways with unknown step ids are rejected", async () => {
    founder();
    const res = await (await post({ action: "import_commit", format: "json", content: JSON.stringify({ pathways: [{ id: "ghost-path", title: "G", language: "en", difficulty: "beginner", steps: ["nope-item-x"] }] }) })).json();
    expect(res.errors.join(" ")).toContain("unknown item ids");
    expect(state.db.read("learning_pathways/ghost-path")).toBeUndefined();
  });
});

describe("release-blocker regressions (QA round)", () => {
  const imp = (obj: unknown, extra: Record<string, unknown> = {}) =>
    post({ action: "import_commit", format: "json", content: JSON.stringify(obj), ...extra });
  const pw = (over: Record<string, unknown> = {}) => ({ id: "keep-path", title: "Original title", description: "d", language: "en", difficulty: "beginner", steps: ["step-item-one"], ...over });

  it("concurrent disjoint edits to one item are both kept (no lost update)", async () => {
    founder();
    await imp({ items: [quiz("edit-item-one")] });
    const [a, b] = await Promise.all([
      post({ action: "edit", id: "edit-item-one", patch: { explanation: "Edited explanation A." } }),
      post({ action: "edit", id: "edit-item-one", patch: { category: "Category B" } }),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    const saved = state.db.read("learning_items/edit-item-one") as any;
    expect(saved.explanation).toBe("Edited explanation A.");
    expect(saved.category).toBe("Category B");
    expect(saved.rev).toBe(3);
  });

  it("an edit based on an old revision reports a conflict and changes nothing", async () => {
    founder();
    await imp({ items: [quiz("rev-item-one")] });
    expect((await post({ action: "edit", id: "rev-item-one", expectedRev: 1, patch: { explanation: "First change." } })).status).toBe(200);
    const stale = await post({ action: "edit", id: "rev-item-one", expectedRev: 1, patch: { explanation: "Stale change." } });
    expect(stale.status).toBe(409);
    expect((state.db.read("learning_items/rev-item-one") as any).explanation).toBe("First change.");
  });

  it("two concurrent approvals/recycles never lose each other's effect", async () => {
    founder();
    await imp({ items: [quiz("race-item-one")] });
    await Promise.all([
      post({ action: "schedule", id: "race-item-one", publishAt: "2999-01-01T00:00:00Z" }),
      post({ action: "set_review", id: "race-item-one", status: "in_review", notes: "check this" }),
    ]);
    const s = state.db.read("learning_items/race-item-one") as any;
    expect(s.publishAt).toBe("2999-01-01T00:00:00Z");
    expect(s.verification.notes).toBe("check this");
  });

  it("re-importing an existing pathway leaves it, its text and its published state untouched", async () => {
    founder();
    await imp({ items: [quiz("step-item-one")], pathways: [pw()] });
    await post({ action: "approve", id: "step-item-one" });
    await post({ action: "pathway_publish", id: "keep-path" });
    const res = await (await imp({ pathways: [pw({ title: "Hijacked title" })] })).json();
    expect(res.existingPathwaysLeftUnchanged).toEqual(["keep-path"]);
    const p = state.db.read("learning_pathways/keep-path") as any;
    expect(p.title).toBe("Original title");
    expect(p.published).toBe(true);
    expect((await pub()).pathways).toHaveLength(1);
  });

  it("the preview names existing pathways, and only an explicit choice updates them (published state kept)", async () => {
    founder();
    await imp({ items: [quiz("step-item-one")], pathways: [pw()] });
    await post({ action: "approve", id: "step-item-one" });
    await post({ action: "pathway_publish", id: "keep-path" });
    const prev = await (await post({ action: "import_preview", format: "json", content: JSON.stringify({ pathways: [pw({ title: "Better title" })] }) })).json();
    expect(prev.report.existingPathways).toEqual([{ id: "keep-path", title: "Better title" }]);
    const res = await (await imp({ pathways: [pw({ title: "Better title" })] }, { updatePathways: ["keep-path"] })).json();
    expect(res.pathwaysUpdated).toBe(1);
    const p = state.db.read("learning_pathways/keep-path") as any;
    expect(p.title).toBe("Better title");
    expect(p.published).toBe(true);
  });

  it("an update list cannot create a pathway that does not exist", async () => {
    founder();
    await imp({ items: [quiz("step-item-one")] });
    const res = await (await imp({ pathways: [pw({ id: "brand-new-path" })] }, { updatePathways: ["brand-new-path"] })).json();
    expect(res.pathways).toBe(1); // normal create, not an "update"
    expect((state.db.read("learning_pathways/brand-new-path") as any).published).toBe(false);
  });

  it("importing the same file twice at once creates each record once and overwrites nothing", async () => {
    founder();
    const file = { items: [quiz("dup-item-one")] };
    await Promise.all([imp(file), imp(file)]);
    await post({ action: "approve", id: "dup-item-one" });
    await imp(file); // a later re-import must not reset the approved item
    const s = state.db.read("learning_items/dup-item-one") as any;
    expect(s.published).toBe(true);
    expect(s.rev).toBe(2);
  });

  it("a recycled item that a pathway uses cannot be purged", async () => {
    founder();
    await imp({ items: [quiz("used-item-one")], pathways: [pw({ id: "uses-path", steps: ["used-item-one"] })] });
    await post({ action: "recycle", id: "used-item-one" });
    expect((await post({ action: "purge", id: "used-item-one", confirm: "DELETE-FOREVER" })).status).toBe(409);
    expect(state.db.read("learning_items/used-item-one")).toBeDefined();
  });
});
