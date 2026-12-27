import crypto from "node:crypto";
import { integrityFaults, notPreserved, possibleDuplicates, repeatedLinks } from "@/lib/knowledge/additive-merge";
import type { CanonicalEntity, KnowledgeDataset, KnowledgeRelation } from "@/lib/knowledge/schema";
import { collectionTotals } from "@/lib/knowledge/totals";

const sha = (v: unknown) => crypto.createHash("sha256").update(JSON.stringify(v)).digest("hex");
const tally = <T>(list: T[], key: (t: T) => string) => Object.fromEntries([...list.reduce((m, x) => m.set(key(x), (m.get(key(x)) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]));

/** The whole private graph in one file, so somebody else can check the merge without access to this program. It holds no chapter text. */
export function exportGraph(d: KnowledgeDataset, baseline: { entities: CanonicalEntity[]; relations: KnowledgeRelation[]; label: string } | null) {
  const addedBy = new Map((d.mergeLedger?.records ?? []).filter((r) => r.outcome === "added").map((r) => [r.recordId, r.set])), before = new Set(baseline?.entities.map((e) => e.id)), linkBefore = new Set(baseline?.relations.map((r) => r.id));
  const nodes = d.entities.map((e) => ({ ...e, origin: addedBy.get(e.id) ?? (baseline && !before.has(e.id) ? "later-chapters" : "held-before"), inBaseline: before.has(e.id) })).sort((a, b) => a.id.localeCompare(b.id));
  const edges = d.relations.map((r) => ({ ...r, origin: r.origin ?? (r.id.startsWith("rel-world-reg-w06a-") ? "batch-06a" : baseline && !linkBefore.has(r.id) ? "later-chapters" : "held-before"), inBaseline: linkBefore.has(r.id) })).sort((a, b) => a.id.localeCompare(b.id));
  const items = (d.corrections ?? []).filter((c) => !c.partOf && c.registerSlug !== "founder"), lost = baseline ? notPreserved(baseline, d) : [];
  const isPlace = (e: { kind: string }) => e.kind === "place" || e.kind === "site", placesNow = d.entities.filter((e) => e.kind === "place" || e.kind === "site");
  return {
    format: "learnsikhi-khoji-merged-graph", version: 1, generatedAt: new Date().toISOString(),
    governance: { visibility: "PRIVATE — not for publication", published: false, humanApproved: false, note: "Every record is a draft. No audit or AI check counts as a person’s approval." },
    howToCheck: [
      "nodes[] and edges[] are the complete merged graph, sorted by id. inBaseline marks what was there before the merge.",
      "mergeLedger.records and mergeLedger.links hold one line for every incoming record and link, with its outcome and the id it ended up as. The totals must equal the incoming files.",
      "“matched” means the record was already held under recordId. “gained-position” means it was matched and had no position before. “already-held” means the two records were already joined in that way; the incoming wording stays in the ledger.",
      "differences[] lists where an incoming value disagrees with the held one. The held value was kept every time.",
      "corrections[] holds 111 items. A row with partOf is one chapter’s part of an item and is not counted again.",
      "Checksums are SHA-256 of JSON.stringify(nodes) and JSON.stringify(edges) as they stand in this file.",
    ],
    statistics: {
      collection: collectionTotals(d), nodes: nodes.length, edges: edges.length, nodesByKind: tally(nodes, (n) => n.kind), nodesByOrigin: tally(nodes, (n) => n.origin), edgesByRelation: tally(edges, (r) => r.relation), edgesByOrigin: tally(edges, (r) => r.origin), edgesByEvidence: tally(edges, (r) => r.evidenceClassification),
      placeRecords: placesNow.length, placesWithPosition: placesNow.filter((e) => e.coordinates).length, worldEventRows: d.parallelWorldHistory.length, correctionItems: items.length, correctionGroups: d.correctionGroups?.length ?? 0, correctionsApprovedByAPerson: items.filter((c) => c.consolidated?.humanApproved || c.decision === "accepted").length, correctionsByKind: tally(items, (c) => c.kind),
      pictures: d.visualAssets?.length ?? 0, picturesByClearance: tally(d.visualAssets ?? [], (v) => v.clearance ?? "not rated"),
    },
    baseline: baseline && { label: baseline.label, nodes: baseline.entities.length, places: collectionTotals({ ...d, entities: baseline.entities, relations: baseline.relations }).places, edges: baseline.relations.length, preservedNodes: baseline.entities.filter((e) => nodes.some((n) => n.id === e.id)).length, preservedPlaceRecords: baseline.entities.filter((e) => isPlace(e) && nodes.some((n) => n.id === e.id)).length, preservedEdges: baseline.relations.filter((r) => edges.some((x) => x.id === r.id)).length, changedOrLost: lost },
    checks: { integrityFaults: integrityFaults(d), possibleDuplicates: possibleDuplicates(d.entities), linksWrittenTwiceByAChapter: repeatedLinks(d.relations) },
    checksums: { nodes: sha(nodes), edges: sha(edges) },
    nodes, edges, mergeLedger: d.mergeLedger ?? null, differences: d.mergeLedger?.differences ?? [],
    corrections: (d.corrections ?? []).filter((c) => c.registerSlug !== "founder").map(({ passages: _p, history: _h, ...c }) => c), correctionGroups: d.correctionGroups ?? [],
    stagingCopies: (d.stagingCopies ?? []).map(({ markdown: _m, ...s }) => s),
    worldEvents: d.parallelWorldHistory, claims: d.claims.map((c) => ({ ...c, revisionHistory: [] })), sources: d.sources, pictures: d.visualAssets ?? [], himalayanAndTradeRoutes: d.atlasRoutes ?? [],
    documents: d.documents.map((x) => ({ slug: x.slug, filename: x.filename, batch: x.batch, title: x.title, isAudit: x.isAudit, workingPaper: Boolean(x.registerOnly), bytes: x.byteCount, wordsBySpaces: x.whitespaceWordCount, sha256: x.sha256, approval: x.editorialApproval })),
  };
}
