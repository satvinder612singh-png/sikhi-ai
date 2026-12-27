import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { additiveMerge, integrityFaults, notPreserved, possibleDuplicates, type IncomingEdge, type IncomingGraph, type IncomingNode } from "@/lib/knowledge/additive-merge";
import type { CanonicalEntity, KnowledgeRelation } from "@/lib/knowledge/schema";

vi.mock("server-only", () => ({}));

const entity = (id: string, over: Partial<CanonicalEntity> = {}): CanonicalEntity => ({ id, kind: "place", label: id, aliases: [], summary: "Held words.", startYear: null, endYear: null, coordinates: null, evidenceClassification: "traditional_account", verificationStatus: "unreviewed", editorialApproval: "draft", sourceIds: [], documentSlugs: ["one"], tags: [], ...over });
const link = (id: string, sourceId: string, targetId: string, relation: KnowledgeRelation["relation"]): KnowledgeRelation => ({ id, sourceId, targetId, relation, label: "held", evidenceClassification: "traditional_account", verificationStatus: "unreviewed", editorialApproval: "draft", sourceIds: [], impliesInfluence: false });
const at = (lat: number, lon: number) => ({ lat, lon, precision: "approximate_region" as const });
const node = (ref: string, recordId: string, over: Partial<IncomingNode> = {}): IncomingNode => ({ ref, title: ref, recordId, isNew: false, coordinates: null, documentSlugs: ["two"], entity: null, ...over });
const edge = (ref: string, from: string, to: string, over: Partial<IncomingEdge> = {}): IncomingEdge => ({ ref, from, to, relation: "associated-with", label: ref, evidence: "traditional_account", researchType: "related-to", sourceRef: null, parallelClass: null, ...over });
const graph = (nodes: IncomingNode[], edges: IncomingEdge[] = []): IncomingGraph => ({ id: "new", label: "New", file: "new.json", nodes, edges, patches: [] });
const held = { entities: [entity("a", { coordinates: at(31, 75), labelPa: "ੳ" }), entity("b"), entity("c")], relations: [link("r1", "a", "b", "visited-tradition")] };

describe("adding a whole graph", () => {
  it("never changes a held record, and fills a position only where there was none", () => {
    const m = additiveMerge(held, [graph([node("A", "a", { coordinates: at(32, 75), evidence: "contemporary_evidence" }), node("B", "b", { coordinates: at(30, 70) })])]), a = m.entities.find((e) => e.id === "a")!, b = m.entities.find((e) => e.id === "b")!;
    expect(a.coordinates).toEqual(at(31, 75)); expect(a.evidenceClassification).toBe("traditional_account"); expect(a.documentSlugs).toEqual(["one", "two"]); expect(b.coordinates).toEqual(at(30, 70));
    expect(notPreserved(held, m)).toEqual([]);
    expect(m.ledger.differences.map((d) => d.field)).toEqual(["position", "evidence"]); expect(m.ledger.sets[0].records).toEqual({ added: 0, matched: 1, "gained-position": 1 });
  });
  it("does not add a link that is already there, in either direction, but adds a more exact one", () => {
    const m = additiveMerge(held, [graph([node("A", "a"), node("B", "b"), node("C", "c"), node("A2", "a")], [edge("same", "B", "A", { relation: "visited-tradition" }), edge("vaguer", "A", "B"), edge("exact", "A", "B", { relation: "lived-at" }), edge("fresh", "A", "C"), edge("again", "C", "A"), edge("self", "A", "A2")])]);
    expect(m.ledger.links.map((l) => l.outcome)).toEqual(["already-held", "already-held", "added", "added", "already-held", "inside-one-record"]);
    expect(m.relations).toHaveLength(3); expect(m.ledger.links[4].relationId).toBe("rel-new-fresh");
  });
  it("brings everything in as a draft that claims no influence, whatever the file says", () => {
    const m = additiveMerge(held, [graph([node("A", "a"), node("N", "n", { isNew: true, entity: entity("n", { editorialApproval: "approved", verificationStatus: "verified" }) })], [edge("e", "A", "N", { proposedClass: "A" })])]), n = m.entities.find((e) => e.id === "n")!, r = m.relations.at(-1)!;
    expect([n.editorialApproval, n.verificationStatus, r.editorialApproval, r.impliesInfluence, r.parallelClass]).toEqual(["draft", "unreviewed", "draft", false, undefined]); expect(r.disputeNote).toContain("An editor decides");
  });
  it("stops when a match points at nothing, so no record is dropped quietly", () => {
    expect(() => additiveMerge(held, [graph([node("X", "missing")])])).toThrow("does not exist"); expect(() => additiveMerge(held, [graph([node("A", "a")], [edge("e", "A", "Z")])])).toThrow("not there");
  });
  it("notices a lost record, a moved place and a changed link", () => {
    const after = { entities: [entity("a", { coordinates: at(31.5, 75), labelPa: "ੳ" }), entity("b")], relations: [{ ...held.relations[0], label: "other" }] };
    expect(notPreserved(held, after)).toEqual(["record a: position changed", "record c is missing", "link r1 changed"]);
  });
  it("finds likely duplicates and broken links", () => {
    expect(possibleDuplicates([entity("x", { label: "Gurdwara Ber Sahib" }), entity("y", { kind: "site", label: "Ber" }), entity("z", { label: "Bersama" })])).toEqual([]);
    expect(possibleDuplicates([entity("x", { label: "Goindwal Sahib" }), entity("y", { kind: "site", label: "Goindwal (Baoli)" })])).toHaveLength(1);
    expect(integrityFaults({ entities: [entity("a"), entity("a")], relations: [link("r", "a", "q", "lived-at")] })).toEqual(["record id twice: a", "link to nothing: r"]);
  });
});

describe("reading the consolidated files", async () => {
  // @ts-expect-error a plain script without types
  const { changedLines, expandGroups, patchGraph, readCsvRows } = await import("@/lib/knowledge/import/synthesis.mjs");
  it("writes a range of groups out in full", () => {
    expect(expandGroups("REC-002..REC-013")).toHaveLength(12); expect(expandGroups("REC-002..REC-013").at(-1)).toBe("REC-013"); expect(expandGroups("REC-007")).toEqual(["REC-007"]); expect(expandGroups("several")).toEqual([]);
  });
  it("patches a copy, and refuses a patch that does not fit", () => {
    const g = { nodes: [{ id: "p", coordinates: { lat: 1, lng: 2 }, summary_en: "6 quantitative models" }], edges: [] }, m = (p: object) => ({ deterministic_ingestion_patches_for_antigravity: { knowledge_graph_patches: [p] } });
    expect(patchGraph(g, m({ patch_id: "P", target_node: "p", field: "coordinates", old_value: { lat: 1, lng: 2 }, new_value: { lat: 1, lng: 3 } })).graph.nodes[0].coordinates.lng).toBe(3); expect(g.nodes[0].coordinates.lng).toBe(2);
    expect(() => patchGraph(g, m({ patch_id: "P", target_node: "p", field: "coordinates", old_value: { lat: 9, lng: 9 }, new_value: {} }))).toThrow("old value"); expect(() => patchGraph(g, m({ patch_id: "P", target_node: "q", field: "x", replace_substring: "a" }))).toThrow("not in the graph");
  });
  it("reads quoted cells and shows only the lines that really differ", () => {
    expect(readCsvRows('a,b\r\n"x, ""y""","1\n2"\r\n')).toEqual([{ a: 'x, "y"', b: "1\n2" }]);
    expect(changedLines("One\n\nTwo\n| a | \n| ----- |", "One\nTwo!\n| a |\n| :--- |")).toEqual({ removed: ["Two"], added: ["Two!"] });
  });
});

const dir = process.env.KHOJI_PRIVATE_CORPUS_DIR;
const hasResearch = Boolean(dir && fs.existsSync(path.join(dir, "raw/Integration/synthesis_map.json")));
describe("the private research after the v23 merge", async () => {
  if (!hasResearch) { it.skip("needs the private research folder", () => {}); return; }
  const { getPreviewKnowledgeDataset } = await import("@/lib/knowledge/server-repository"), { publicEdition } = await import("@/lib/knowledge/public-export"), { exportGraph } = await import("@/lib/knowledge/graph-export");
  const d = getPreviewKnowledgeDataset(), ledger = d.mergeLedger!, items = d.corrections!.filter((c) => !c.partOf && c.registerSlug !== "founder");
  it("accounts for every incoming record and link", () => {
    const of = (id: string) => ledger.sets.find((s) => s.id === id)!, sum = (o: object) => Object.values(o).reduce((a: number, b) => a + (b as number), 0);
    expect([sum(of("snapshot-242").records), sum(of("snapshot-242").links), sum(of("batch-06b").records), sum(of("batch-06b").links), of("batch-06a").rows]).toEqual([242, 341, 108, 131, 48]);
    expect(integrityFaults(d)).toEqual([]); expect(new Set(ledger.records.map((r) => r.recordId)).size).toBeGreaterThan(0); for (const r of ledger.records) expect(d.entities.some((e) => e.id === r.recordId), r.ref).toBe(true);
  });
  it("adds no record that looks like one already held", () => {
    const added = new Set(ledger.records.filter((r) => r.outcome === "added").map((r) => r.recordId));
    expect(possibleDuplicates(d.entities).filter((x) => added.has(x.a) || added.has(x.b))).toEqual([]);
  });
  it("holds 111 corrections in 35 groups, and none is approved", () => {
    expect(items).toHaveLength(111); expect(new Set(items.map((c) => c.id)).size).toBe(111); expect(d.correctionGroups).toHaveLength(35); expect(d.correctionGroups!.every((g) => g.itemIds.length)).toBe(true); expect(items.some((c) => c.consolidated!.humanApproved)).toBe(false);
    const range = items.find((c) => c.id === "AUD06C-007")!.expansion!, inRange = range.flatMap((g) => g.items);
    expect(range.map((g) => g.groupId)).toEqual(Array.from({ length: 12 }, (_, i) => `REC-${String(i + 2).padStart(3, "0")}`)); expect(inRange.map((i) => i.id)).toEqual(Array.from({ length: 21 }, (_, i) => `H08A-M${String(i + 1).padStart(3, "0")}`));
    expect(new Set(inRange.map((i) => i.documentSlug!.slice(0, 13)))).toEqual(new Set("abcdefgh".split("").map((l) => `batch-03b-05${l}`)));
  });
  it("keeps the three critical Gurbani corrections waiting, and the originals untouched", () => {
    const wait = items.filter((c) => c.awaitingHumanApproval);
    expect(wait.map((c) => c.id).sort()).toEqual(["AUD06C-001", "H08A-M001", "H08A-M002"]); for (const c of wait) { expect(c.touchesGurbani).toBe(true); expect(c.priority).toBe("P0"); if (!c.history?.length) expect(c.decision).toBe("proposed"); }
    expect(d.stagingCopies).toHaveLength(2); for (const s of d.stagingCopies!) { const doc = d.documents.find((x) => x.slug === s.documentSlug)!; expect(doc.sha256).toBe(s.originalSha256); expect(doc.fullMarkdown).not.toContain("STAGING"); expect(d.documents.some((x) => x.filename === s.filename)).toBe(false); }
  });
  it("lets none of it into the public edition", () => {
    const text = JSON.stringify(publicEdition(d, { population: [], economics: null }, "2026-12-26"));
    for (const word of ["mergeLedger", "stagingCopies", "correctionGroups", "STAGING", "REC-0", "OPTB-", "\"origin\"", "researchType", "sourceRef", "awaitingHumanApproval", "synthesis_map"]) expect(text.includes(word), word).toBe(false);
  });
  it.runIf(process.env.KHOJI_GRAPH_OUT)("writes the graph for an independent check", () => {
    const file = process.env.KHOJI_GRAPH_BASELINE, b = file ? JSON.parse(fs.readFileSync(file, "utf8")) : null, out = exportGraph(d, b && { entities: b.ents, relations: b.rels, label: b.label ?? "The private preview before the merge: 141 places and 760 connections" });
    if (b) { expect(out.baseline!.changedOrLost).toEqual([]); expect(out.baseline!.preservedEdges).toBe(b.rels.length); }
    fs.writeFileSync(process.env.KHOJI_GRAPH_OUT!, JSON.stringify(out, null, 1));
  });
});
