import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const ROOT = process.cwd(), IMPORTER = path.join(ROOT, "scripts/import-khoji-research.mjs"), realEnv = process.env.KHOJI_PRIVATE_CORPUS_DIR;
const REAL = realEnv?.trim() || path.join(ROOT, "data/private/khoji-research");
const load = async (dir: string) => {
  process.env.KHOJI_PRIVATE_CORPUS_DIR = dir;
  vi.resetModules();
  return import("@/lib/knowledge/server-repository");
};
afterEach(() => { if (realEnv === undefined) delete process.env.KHOJI_PRIVATE_CORPUS_DIR; else process.env.KHOJI_PRIVATE_CORPUS_DIR = realEnv; });

/** Invented records only: this file is public, the research is not. */
describe("importing a recovered batch (synthetic data)", () => {
  let dir = "";
  const put = (file: string, value: unknown) => { const at = path.join(dir, file); mkdirSync(path.dirname(at), { recursive: true }); writeFileSync(at, typeof value === "string" ? value : JSON.stringify(value)); };
  const run = () => JSON.parse(execFileSync("node", [IMPORTER], { env: { ...process.env, KHOJI_PRIVATE_CORPUS_DIR: dir }, encoding: "utf8" }));
  const node = (id: string, more = {}) => ({ id, title: `Title ${id}`, alternativeNames: [], category: "place", historicalPeriod: "Invented", startYear: 1500, endYear: 1501, coordinates: null, shortIntroduction: `Short ${id}`, historicalDisagreements: `Sources differ about ${id}.`, sourceIds: ["src-one"], evidenceClassification: "attributed-tradition", reviewStatus: "draft", ...more });
  beforeAll(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), "khoji-"));
    const body = "An invented paragraph for this check, long enough to be used as the summary of the file.";
    put("raw/Batch_01/batch_01_01_synthetic.md", `# SYNTHETIC ONE\n\n**Status:** A note about where the file came from, which is not its summary at all.\n\n## LEVEL 1 — Quick Discovery\n\n${body}\n\n## LEVEL 2 & LEVEL 3 — Understand the Story & Explore Deeply\n\nਪੰਜਾਬੀ ਸ਼ਬਦ zzneedle\n\n## KHOJI QUESTIONS\n\n1. Is this invented?\n`);
    put("raw/Batch_01/registers/graph.json", { nodes: [node("known-place"), node("new-place", { coordinates: "29°30' N, 78°15' E", evidenceClassification: "documented" }), node("held-place", { reviewStatus: "held" })],
      edges: [{ id: "e1", from: "known-person", to: "new-place", relation: "traditionally-associated-with", label: "Said to have visited", evidenceClassification: "attributed-tradition", sourceIds: ["src-one"], reviewStatus: "draft" }, { id: "e2", from: "new-place", to: "event-new", relation: "contemporary-with", label: "Same year", evidenceClassification: "documented", sourceIds: [], reviewStatus: "draft" }] });
    put("raw/Batch_01/registers/timeline.json", { events: [{ id: "tl-1", nodeId: "new-place", startYear: 1500, endYear: 1500, datePrecision: "traditional-disputed", title: "An invented event", evidenceClassification: "attributed-tradition", sourceIds: ["src-one"] }] });
    const world = (id: string, connectionType: string) => ({ id, title: `World ${id}`, startYear: 1450, endYear: 1460, summary: "Invented.", connectionType, sourceIds: ["src-one"] });
    put("raw/Batch_01/registers/world.json", { worldEvents: [world("event-new", "documented-trade-corridor"), world("event-same", "none")] });
    put("raw/Batch_01/registers/unresolved.json", { batch01Unresolved: [{ id: "gap-1", item: "An invented gap", reason: "Not opened." }] });
    put("raw/Batch_01/registers/all_sources.json", [{ id: "src-one", title: "An invented book", creator: "Nobody", limitations: "Invented." }]);
    put("raw/Integration/batch_01_02_map.json", { aliases: { "known-person": "guru-nanak", "known-place": "loc-nankana" }, hubs: {}, sameWorldEvent: { "event-same": "h05g-w002" }, worldEvents: { "event-new": { region: "europe", domain: "science", modernLocation: "Nowhere", marker: null } }, periods: { "batch-01-01-synthetic": "period-1300-1469" }, documents: { "batch-01-01-synthetic": ["known-place", "new-place", "held-place"] } });
    // An old notes file, written while the batch was still missing.
    put("editorial-notes.json", { missingResearch: ["missing-batch-01", "missing-batch-02", "missing-batch-03b-01-gaya"].map((id) => ({ id, item: id, scope: "", status: "missing", locationsSearched: [], excludedUnrelatedArtefacts: [], supportingArtefactsFound: [], guidance: "" })) });
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("reports only what is really missing, on every run", async () => {
    expect(run().missing).toEqual(["Batch 02", "Batch 03B.1"]);
    expect(run().missing).toEqual(["Batch 02", "Batch 03B.1"]);
    const corpus = JSON.parse(readFileSync(path.join(dir, "imported-corpus.json"), "utf8"));
    expect(corpus.missingOriginals.map((m: { item: string }) => m.item)).toEqual(["Batch 02", "Batch 03B.1"]);
    expect(corpus.pendingVerificationFlags.join(" ")).not.toMatch(/unlocated: Batch 01/);
    const data = (await load(dir)).getPreviewKnowledgeDataset();
    expect(data.missingResearch?.map((m) => m.id)).toEqual(["missing-batch-02", "missing-batch-03b-01-gaya"]);
  });
  it("links to existing records without changing or repeating them", async () => {
    run();
    const repo = await load(dir), data = repo.getPreviewKnowledgeDataset(), known = data.entities.filter((e) => e.id === "loc-nankana"), before = repo.getPublicKnowledgeDataset().entities.find((e) => e.id === "loc-nankana")!;
    expect(known).toHaveLength(1);
    expect(known[0]).toMatchObject({ label: before.label, summary: before.summary, coordinates: before.coordinates, editorialApproval: "approved" });
    expect(known[0].documentSlugs).toContain("batch-01-01-synthetic");
    expect(data.parallelWorldHistory.map((w) => w.id)).toEqual(["b01-event-new"]);
    expect(new Set(data.entities.map((e) => e.id)).size).toBe(data.entities.length);
    expect(new Set(data.relations.map((r) => r.id)).size).toBe(data.relations.length);
  });
  it("brings everything in as draft or held, claims no influence and guesses no place", async () => {
    run();
    const data = (await load(dir)).getPreviewKnowledgeDataset(), at = (id: string) => data.entities.find((e) => e.id === id)!;
    expect(at("new-place")).toMatchObject({ editorialApproval: "draft", verificationStatus: "unreviewed", coordinates: { lat: 29.5, lon: 78.25, precision: "approximate_region" }, evidenceClassification: "later_historical_evidence" });
    expect(at("held-place")).toMatchObject({ editorialApproval: "held", verificationStatus: "held", coordinates: null });
    const added = data.claims.filter((c) => c.id.startsWith("claim-b01-"));
    expect(added.length).toBe(3);
    expect(added.every((c) => c.editorialApproval !== "approved" && c.verificationStatus !== "verified")).toBe(true);
    expect(data.relations.filter((r) => r.id.startsWith("rel-b01-")).map((r) => [r.sourceId, r.targetId, r.impliesInfluence])).toEqual([["guru-nanak", "new-place", false], ["new-place", "world-ev-b01-event-new", false]]);
    expect(data.parallelWorldHistory[0]).toMatchObject({ linkType: "chronological_coincidence", parallelClass: "E" });
    expect(data.verificationQueue?.find((v) => v.code === "B01-GAP-01")).toMatchObject({ workstream: "batches_01_02_open_gaps", inspectionStatus: "unresolved" });
    const doc = data.documents[0];
    expect(doc.levels.map((l) => l.level)).toEqual([1, 2, 5]);
    expect(doc.summary).toMatch(/^An invented paragraph/);
    expect(doc.investigationQuestions).toEqual(["Is this invented?"]);
  });
  it("keeps all of it out of the public dataset", async () => {
    run();
    const text = JSON.stringify((await load(dir)).getPublicKnowledgeDataset());
    for (const word of ["zzneedle", "new-place", "src-one", "An invented"]) expect(text).not.toContain(word);
  });
  it("writes nothing outside the private folder", () => {
    expect(readFileSync(IMPORTER, "utf8")).not.toMatch(/path\.join\(ROOT, "docs/);
    expect(existsSync(path.join(dir, "KHOJI_RESEARCH_IMPORT_REPORT.md"))).toBe(true);
  });
});

describe("the recovered research itself (only where the private corpus is present)", () => {
  const present = existsSync(path.join(REAL, "raw/Batch_02")) && existsSync(path.join(REAL, "imported-corpus.json"));
  it.skipIf(!present)("is complete, valid, linked and unapproved", async () => {
    const { validateKnowledgeDataset } = await import("@/lib/knowledge/schema");
    const data = (await load(REAL)).getPreviewKnowledgeDataset(), check = validateKnowledgeDataset(data);
    expect(check.errors).toEqual([]);
    const docs = data.documents.filter((d) => d.batch === "Batch_01" || d.batch === "Batch_02");
    expect(docs.filter((d) => d.batch === "Batch_01")).toHaveLength(6);
    expect(docs.filter((d) => d.batch === "Batch_02")).toHaveLength(12);
    expect(docs.every((d) => d.editorialApproval === "draft")).toBe(true);
    expect(data.missingResearch).toEqual([]);
    expect(data.documents.find((d) => d.slug === "batch-03b-01-gaya")?.provenanceNote).toMatch(/reconstructed/i);
    expect(data.documents.length).toBeGreaterThanOrEqual(58);
    // All 76 Himalayan corrections, once each, and the two later audits. Nothing is decided by the import.
    const corrections = data.corrections ?? [], master = corrections.filter((c) => /-M\d+$/.test(c.id));
    expect(new Set(master.map((c) => c.id)).size).toBe(76);
    // 88 from the first audits; the consolidated list of 26 December makes 111, with some written out chapter by chapter.
    expect(corrections.filter((c: { id: string }) => /^(H08A-M|GAYA-A|H1H-A)/.test(c.id))).toHaveLength(88);
    expect(corrections.every((c) => c.decision === "proposed" && !c.history?.length)).toBe(true);
    expect(data.documents.every((d) => d.editorialApproval === (d.isAudit ? "held" : "draft"))).toBe(true);
    expect(data.claims.filter((c) => c.sourceDocumentSlug && c.verificationStatus === "verified")).toEqual([]);
    const ids = new Set(data.entities.map((e) => e.id)), sources = new Set(data.sources.map((s) => s.id));
    const added = data.relations.filter((r) => /^rel-b0[12]-/.test(r.id));
    expect(added).toHaveLength(49);
    for (const r of added) { expect(ids.has(r.sourceId) && ids.has(r.targetId), r.id).toBe(true); for (const s of r.sourceIds) expect(sources.has(s), s).toBe(true); }
    for (const c of data.claims.filter((x) => /^claim-b0[12]-/.test(x.id))) { for (const e of c.entityIds) expect(ids.has(e), `${c.id} ${e}`).toBe(true); for (const s of c.supportingSourceIds) expect(sources.has(s), s).toBe(true); }
    expect(data.parallelWorldHistory.filter((w) => !w.id.startsWith("w06a-"))).toHaveLength(52);
  });
});
