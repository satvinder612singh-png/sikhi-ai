import "server-only";

import type { EconomicsView } from "@/components/khoji/preview/economics";
import type { LongEvent } from "@/components/khoji/preview/long-timeline";
import { flowFigure } from "@/lib/knowledge/flow-svg";
import { readEconomicsPlan } from "@/lib/knowledge/private-studies";
import type { KnowledgeDataset } from "@/lib/knowledge/schema";

/** A summary that was cut short ends at its last full sentence. */
const wholeSentences = (s: string) => (/…$|\.\.\.$/.test(s) ? s.replace(/([.!?])\s[^.!?]*(…|\.\.\.)$/, "$1") : s);

/** The economics page is the chapter’s own flows and claims, set in an order that is easy to read. No text is added. */
export function economicsView(data: KnowledgeDataset, plan: ReturnType<typeof readEconomicsPlan> = readEconomicsPlan()): EconomicsView {
  const doc = data.documents.find((d) => d.slug === plan?.documentSlug);
  if (!plan || !doc) return { chapter: null, earlier: null, flows: [], groups: [] };
  const earlier = data.documents.find((d) => d.slug === plan.earlierSlug), claims = new Map(data.claims.filter((c) => c.sourceDocumentSlug === doc.slug).map((c) => [c.sourceClaimRef, c])), source = new Map(data.sources.map((s) => [s.id, s]));
  return {
    chapter: { slug: doc.slug, title: doc.title, summary: wholeSentences(doc.summary) }, earlier: earlier ? { slug: earlier.slug, title: earlier.title } : null,
    flows: (data.diagrams ?? []).filter((d) => d.documentSlug === doc.slug).sort((a, b) => a.order - b.order).map((d) => ({ id: d.id, name: d.name, html: flowFigure(d) })),
    groups: plan.groups.map((g) => ({ title: g.title, caution: Boolean(g.caution), claims: g.claims.flatMap((ref) => { const c = claims.get(ref); return c ? [{ ref, text: c.assertion, evidence: c.evidenceClassification, sources: c.supportingSourceIds.flatMap((id) => { const s = source.get(id); return s ? [{ title: s.title, url: s.url ?? null }] : []; }) }] : []; }) })).filter((g) => g.claims.length),
  };
}

/** Every dated event and dated record, from 1469 on. Nothing is dated here that the records do not date. */
export function longEvents(data: KnowledgeDataset): LongEvent[] {
  const chapters = new Set(data.documents.map((d) => d.slug));
  return data.entities.filter((e) => e.kind === "event" && e.startYear !== null && e.startYear !== undefined && e.startYear >= 1469).map((e) => ({
    id: e.id, title: e.label, titlePa: e.labelPa ?? null, year: e.startYear!, label: e.eraOrDate ?? String(e.startYear), summary: e.summary, place: e.modernSiteName ?? e.coordinates?.modernName ?? null,
    evidence: e.evidenceClassification, world: e.tags.includes("parallel-world-history") || (e.id.startsWith("event-") && e.editorialApproval !== "approved"), chapter: e.documentSlugs.find((s) => chapters.has(s)) ?? null, draft: e.editorialApproval !== "approved",
  })).sort((a, b) => a.year - b.year || a.title.localeCompare(b.title));
}
