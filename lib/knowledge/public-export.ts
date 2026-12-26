import type { KnowledgeDataset, ResearchDocumentRecord } from "@/lib/knowledge/schema";
import type { EconomicsPlan, PopulationPlace } from "@/lib/knowledge/private-studies";
import { readingText } from "@/lib/knowledge/views";
import { FOUND_AT, HELD_GURBANI, PUBLIC_FINDINGS, WHOLE_CHAPTER } from "@/lib/knowledge/public-findings";
import { groupChapters, topicOf } from "@/lib/khoji-design/topics";

/**
 * Makes the public edition of the research, once the founder has decided to publish it. It only ever leaves things out:
 * audits, registers, decisions, reviewers’ notes and working notes stay behind, and no word is changed. Every chapter
 * stays a draft, and each passage the audits found to be wrong carries a mark saying so.
 *
 * Run from a machine that has the private research; the result is `data/khoji-public/dataset.json`.
 */
export const WRONG_HERE = "\uE001", WRONG_GURBANI = "\uE002";
export interface PublicNote { found: string[]; gurbani: boolean; open: number; unopened: boolean }
export interface PublicKhoji { version: 1; publishedAt: string; data: KnowledgeDataset; notes: Record<string, PublicNote>; studies: PublicStudies }
type PublicStudies = { population: PopulationPlace[]; economics: EconomicsPlan | null };

/** Words that only belong to the making of the research. */
export const INTERNAL = /\b(gemini|chatgpt|claude code|codex archives|notebooklm|antigravity)\b|google (doc|drive)|\b(this|the present|current) (session|assignment|conversation)\b|conversation record|web search (was|executed)|\blive (research|ingestion)|\b[\w-]+\.(md|json|csv|py)\b|\bBatch[ _]?0\d|\bfounder\b|\bKG:|knowledge graph|\bingest|export lines|website[- ]ready|editorial research|private editorial|LEARNSIKHI — KHOJI/i;
const LABEL = /^[>\s*_-]*\**\s*(recovered from|status|reading levels?|intended archive filename|companion visuali[sz]ation|epistemic[^:*]{0,60}(notice|disclosure)|provenance( status)?|editorial status|research id|filename|project|batch|scope|preservation note|version)\b[^:]{0,60}:/i;

const inBrackets = (s: string) => { let out = s, last = ""; while (out !== last) { last = out; out = out.replace(/\s*[([]([^()[\]]*)[)\]](?!\()/g, (m, t: string) => (INTERNAL.test(t) ? "" : m)); } return out; };
const sentences = (s: string) => s.split(/(?<=[.!?…][)"”’*_`]*)\s+(?=[A-Z“"*_(`‘ਅ-ਹ])/);
/** Leaves out each sentence that holds a working note. A table cell keeps its place even when it ends up empty. */
export function withoutNotes(text: string): string {
  if (!INTERNAL.test(text)) return text;
  const t = inBrackets(text).replace(/\s*\bKG:.*$/i, "").replace(/\bBATCH 0\d[A-Z]?(\.\d+)?( EXPANSIONS)?\s*[—–:-]\s*/gi, "");
  return INTERNAL.test(t) ? sentences(t).filter((x) => !INTERNAL.test(x)).join(" ") : t;
}

export function publicText(markdown: string): string {
  const out: string[] = [];
  let quiet = false; // inside a labelled note that runs over several lines
  for (const line of readingText(markdown).split(/\r?\n/)) {
    if (!line.trim()) { quiet = false; out.push(line); continue; }
    if (LABEL.test(line)) { quiet = /^\s*>/.test(line); continue; }
    if (quiet && /^\s*(>|\d+\.|[-*])/.test(line)) continue;
    quiet = false;
    if (/^\s*#{1,6}\s/.test(line)) { const h = withoutNotes(line.replace(/\s*\(private editorial note\)/i, "")); if (/^\s*#{1,6}\s*\S/.test(h)) out.push(h); continue; }
    if (/^\s*\|/.test(line)) { const cells = line.split(/(?<!\\)\|/).map(withoutNotes); if (cells.some((c) => /[\p{L}\d]/u.test(c)) || /^[\s|:-]+$/.test(line)) out.push(cells.join("|")); continue; }
    const kept = withoutNotes(line);
    if (/[\p{L}\d]/u.test(kept.replace(/^[\s>*_\d.-]+/, "")) || !/[\p{L}]/u.test(line)) out.push(kept);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
const short = (s: string | null | undefined) => (s ? withoutNotes(s.replace(/\s*Association as recorded:[\s\S]*$/, "")).trim() : s ?? "");

const only = <T>(all: Record<string, T>, keep: Set<string>) => Object.fromEntries(Object.entries(all).filter(([k]) => keep.has(k)));

/** Finds a passage even where the chapter sets part of it in bold, italics or code marks. */
function looseMatch(passage: string): RegExp | null {
  const words = passage.replace(/\.{3}$|[*`"“”]/g, " ").trim().split(/\s+/).filter(Boolean);
  if (words.join("").length < 6) return null;
  return new RegExp(`${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\s*`\"“”]+")}[*\`"”]*`, "g");
}

export function publicEdition(data: KnowledgeDataset, studies: PublicStudies, publishedAt: string): PublicKhoji {
  const chapters = data.documents.filter((d) => !d.isAudit && !d.registerOnly), slugs = new Set(chapters.map((d) => d.slug)), hidden = new Set(data.documents.filter((d) => !slugs.has(d.slug)).map((d) => d.slug));
  const notes: PublicKhoji["notes"] = {};
  const mark = (slug: string, text: string) => {
    let t = text;
    for (const c of data.corrections ?? []) {
      if (c.documentSlug !== slug || c.kind !== "error" || c.decision === "rejected" || WHOLE_CHAPTER.has(c.id)) continue;
      const flag = c.touchesGurbani ? WRONG_GURBANI : WRONG_HERE;
      for (const p of [...c.passages.map((x) => x.text), ...(FOUND_AT[c.id] ?? [])]) { const at = looseMatch(p); if (at) t = t.replace(at, (m, ...rest) => (String(rest.at(-1)).startsWith(flag, Number(rest.at(-2)) + m.length) ? m : m + flag)); }
    }
    // A mark inside a web address would break the link, so it moves to just after it.
    return t.replace(/(https?:\/\/[^\s)|`\]]*)([\uE001\uE002])([^\s)|`\]]*)([)`]*)/g, "$1$3$4$2");
  };
  const documents = chapters.map((d): ResearchDocumentRecord => {
    const own = (data.corrections ?? []).filter((c) => c.documentSlug === d.slug && c.decision !== "rejected" && c.decision !== "accepted");
    // Some chapters say of themselves that their sources were not opened while they were written. A reader is told so.
    const unopened = /web search\s+was\s+\**not\**\s+executed/i.test(d.fullMarkdown), wrong = own.filter((c) => c.kind === "error");
    if (own.length || unopened) notes[d.slug] = { found: wrong.flatMap((c) => PUBLIC_FINDINGS[c.id] ?? []), gurbani: wrong.some((c) => c.touchesGurbani), open: own.length - wrong.length, unopened };
    const text = mark(d.slug, publicText(d.fullMarkdown));
    return {
      slug: d.slug, filename: "", batch: "", title: d.title, subtitle: d.subtitle, summary: short(d.summary), fullMarkdown: text, wordCount: text.split(/\s+/).length, levels: d.levels.map((l) => ({ ...l, markdown: mark(d.slug, publicText(l.markdown)) })),
      isAudit: false, registerOnly: false, editorialApproval: "draft", verificationStatus: "unverified", hasErratum: d.hasErratum, gurbaniReferences: d.gurbaniReferences, claimIds: d.claimIds, sourceIds: d.sourceIds, connectedEntityIds: d.connectedEntityIds, addedAt: d.addedAt, periodId: d.periodId, topicId: groupChapters([d])[0]?.id,
      extendsSlugs: d.extendsSlugs?.filter((s) => slugs.has(s)), expansionSlugs: d.expansionSlugs?.filter((s) => slugs.has(s)), toc: [], openFlags: [], investigationQuestions: [], relatedWorldHistory: [],
    } as unknown as ResearchDocumentRecord;
  });
  const entities = data.entities.filter((e) => !(e.id.startsWith("doc-") && hidden.has(e.id.slice(4)))).map((e) => ({
    ...e, topicId: topicOf(e), tags: e.tags.filter((t) => !/^batch[_-]?\d/i.test(t)), summary: short(e.summary), aliases: e.aliases.filter((a) => !INTERNAL.test(a)), documentSlugs: e.documentSlugs.filter((s) => slugs.has(s)), href: e.href && !hidden.has(e.href.split("/research/")[1] ?? "") ? e.href.replace("/khoji-preview/", "/khoji/") : null, sectionLabel: INTERNAL.test(e.sectionLabel ?? "") ? null : e.sectionLabel ?? null,
    coordinates: e.coordinates ? { ...e.coordinates, uncertaintyNote: e.coordinates.uncertaintyNote ? short(e.coordinates.uncertaintyNote) || null : null } : e.coordinates,
  })) as KnowledgeDataset["entities"];
  const known = new Set(entities.map((e) => e.id));
  return cleanAddresses({
    version: 1, publishedAt, notes, studies,
    data: {
      ...data, scope: "public", documents, entities,
      relations: data.relations.filter((r) => known.has(r.sourceId) && known.has(r.targetId)).map((r) => ({ ...r, label: short(r.label), disputeNote: r.disputeNote ? short(r.disputeNote) || null : null })),
      claims: data.claims.filter((c) => !c.sourceDocumentSlug || slugs.has(c.sourceDocumentSlug)).map((c) => ({ ...c, assertion: short(c.assertion), uncertaintyNote: short((c.uncertaintyNote ?? "").replace(/The research's own class:[\s\S]*$/, "")) || null, reviewerNotes: null, revisionHistory: [] })).filter((c) => c.assertion),
      sources: data.sources.map((s) => ({ ...s, provenanceNote: null, citations: (s.citations ?? []).filter((c) => slugs.has(c.documentSlug)).map((c) => ({ ...c, locator: c.locator ? short(c.locator) || null : null, establishes: c.establishes ? short(c.establishes) || null : null, inspection: null })) })),
      parallelWorldHistory: data.parallelWorldHistory.map((w) => ({ ...w, summary: short(w.summary), sourceNote: short(w.sourceNote), disputeNote: w.disputeNote ? short(w.disputeNote) || null : null, sourceDocumentSlug: w.sourceDocumentSlug && slugs.has(w.sourceDocumentSlug) ? w.sourceDocumentSlug : null })) as KnowledgeDataset["parallelWorldHistory"],
      historicalPolities: data.historicalPolities?.map((p) => ({ ...p, sourceNote: "" })), atlasRoutes: data.atlasRoutes?.map((r) => ({ ...r, uncertaintyNote: short(r.uncertaintyNote), citation: short(r.citation), sourceDocumentSlug: r.sourceDocumentSlug && slugs.has(r.sourceDocumentSlug) ? r.sourceDocumentSlug : null })),
      diagrams: data.diagrams?.filter((d) => slugs.has(d.documentSlug)).map((d) => ({ ...d, file: "" })), comparativeThemes: data.comparativeThemes, regionalEssays: [], parallelSources: [],
      corrections: [], visualAssets: [], verificationQueue: [], missingResearch: [], periodCoverage: [], sikhStacksEssays: [], pendingVerificationFlags: [], inventoryStats: { draftDocuments: documents.length, draftBytes: 0, auditDocuments: 0, auditBytes: 0, duplicatePairs: 0, totalWordCount: documents.reduce((n, d) => n + d.wordCount, 0) },
      timeline: data.timeline && { claims: only(data.timeline.claims, new Set(data.claims.filter((c) => !c.sourceDocumentSlug || slugs.has(c.sourceDocumentSlug)).map((c) => c.id))), entities: only(data.timeline.entities, known) },
    },
  }, chapters.map((d) => d.slug));
}

/** Leaves out the quotation that holds the misspelt word, from its first Gurmukhi letter to its last. */
const withoutMisspelt = (s: string) => s.replace(new RegExp(`(?:Ang 756: )?\`?[\u0A00-\u0A7F](?:[\u0A00-\u0A7F\\s।॥]*[\u0A00-\u0A7F।॥])?\`?`, "g"), (m) => (m.includes(HELD_GURBANI.misspelt) ? HELD_GURBANI.note : m));
/** Chapters are filed by batch number. In public each has a plain address, such as /khoji/research/kashmir. */
export function cleanAddresses(edition: PublicKhoji, slugs: string[]): PublicKhoji {
  const used = new Set<string>(), plain = new Map<string, string>();
  for (const s of [...slugs].sort()) { const base = s.replace(/^batch-\d+[a-z]?-(\d+[a-z]?-)?/, "").replace(/-level-3$/, "-in-depth").replace(/^targeted-expansions$/, /^batch-01/.test(s) ? "family-early-life-more" : "sultanpur-journeys-more") || s; let name = base; for (let i = 2; used.has(name); i += 1) name = `${base}-${i}`; used.add(name); plain.set(s, name); }
  let text = withoutMisspelt(JSON.stringify(edition));
  for (const s of [...slugs].sort((a, b) => b.length - a.length)) text = text.replace(new RegExp(`(?<![a-z0-9])${s}(?![a-z0-9])`, "g"), plain.get(s)!);
  return JSON.parse(text) as PublicKhoji;
}
