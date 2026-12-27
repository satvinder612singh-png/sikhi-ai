import { categoryOf } from "@/lib/khoji-design/settings";
import type { KnowledgeDataset } from "@/lib/knowledge/schema";
import { timelineItems } from "@/lib/knowledge/timeline";

/** The counts shown to the founder and printed in the import report. One place counts, so the two always agree. */
export function collectionTotals(d: KnowledgeDataset) {
  const kinds = d.entities.map(categoryOf);
  return {
    documents: d.documents.length, chapters: d.documents.filter((x) => !x.isAudit && !x.registerOnly && !x.extendsSlugs?.length).length, words: d.inventoryStats.totalWordCount,
    people: kinds.filter((k) => k === "person").length, places: kinds.filter((k) => k === "place").length, events: timelineItems(d).length, connections: d.relations.length, sources: d.sources.length, claims: d.claims.length,
    corrections: d.corrections?.filter((c) => !c.partOf).length ?? 0, toVerify: d.verificationQueue?.length ?? 0,
  };
}
