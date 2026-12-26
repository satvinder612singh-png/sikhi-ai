import type { KnowledgeDataset, ResearchDocumentRecord } from "@/lib/knowledge/schema";

/** A chapter without its text. Pages that do not show the text never carry it. */
export type DocumentCard = Pick<ResearchDocumentRecord, "slug" | "filename" | "batch" | "title" | "summary" | "wordCount" | "isAudit" | "registerOnly" | "editorialApproval" | "verificationStatus" | "hasErratum" | "sourceIds" | "claimIds" | "provenanceNote" | "extendsSlugs" | "expansionSlugs" | "auditsSlug" | "auditSlugs" | "supersededBy" | "topicId"> & { levelNumbers: number[]; angs: number[] };

export const documentCard = (d: ResearchDocumentRecord): DocumentCard => ({
  slug: d.slug, filename: d.filename, batch: d.batch, title: d.title, summary: d.summary, wordCount: d.wordCount, isAudit: d.isAudit, registerOnly: Boolean(d.registerOnly), editorialApproval: d.editorialApproval, verificationStatus: d.verificationStatus, hasErratum: d.hasErratum,
  sourceIds: d.sourceIds, claimIds: d.claimIds, provenanceNote: d.provenanceNote ?? null, extendsSlugs: d.extendsSlugs ?? [], expansionSlugs: d.expansionSlugs ?? [], auditsSlug: d.auditsSlug ?? null, auditSlugs: d.auditSlugs ?? [], supersededBy: d.supersededBy ?? null, topicId: d.topicId,
  levelNumbers: d.levels.map((l) => l.level), angs: Array.from(new Set(d.gurbaniReferences.map((g) => g.ang).filter((n): n is number => Boolean(n)))),
});

export const recordData = (d: KnowledgeDataset) => ({ entities: d.entities, relations: d.relations, claims: d.claims.map((c) => ({ ...c, reviewerNotes: null, revisionHistory: [] })), sources: d.sources, documents: d.documents.map(documentCard) });

/** Heading words of working notes. They stay in the original file and never appear in the reading view. */
const WORKING = /metadata|checkpoint|continuation|status note|capability check|document access|progress|website readiness|readiness (verdict|recommendation)|research methodology|knowledge graph (connections|visual)|ingest/i;

/** The chapter as a reader sees it: working notes, file headers and import instructions are left out. */
export function readingText(markdown: string): string {
  const out: string[] = [];
  let skip = 0;
  for (const line of markdown.split(/\r?\n/)) {
    const h = line.match(/^(#{1,6})\s+(.+)$/);
    if (h) { if (skip && h[1].length > skip) continue; skip = WORKING.test(h[2]) ? h[1].length : 0; if (skip) continue; }
    if (skip) continue;
    if (/^>?\s*\**(provenance status|editorial status|research id|filename|project|batch|scope|preservation note|version & preservation)\b/i.test(line.replace(/^>\s*/, ""))) continue;
    if (/^>?\s*\*\*(PROVENANCE|EDITORIAL|RESEARCH ID|FILENAME|PROJECT|BATCH|SCOPE)/.test(line)) continue;
    out.push(line);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").replace(/^(\s*---\s*\n)+/, "").trim();
}
