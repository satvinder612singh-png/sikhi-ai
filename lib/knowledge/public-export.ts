import type { KnowledgeDataset, ResearchDocumentRecord } from "@/lib/knowledge/schema";
import type { EconomicsPlan, PopulationPlace } from "@/lib/knowledge/private-studies";
import { readingText } from "@/lib/knowledge/views";
import { LEFT_OUT, PUBLIC_FINDINGS, WHOLE_CHAPTER, type EditionNotes } from "@/lib/knowledge/public-findings";
import { groupChapters, topicOf } from "@/lib/khoji-design/topics";

/**
 * Makes the public edition of the research, once the founder has decided to publish it. It only ever leaves things out:
 * audits, registers, decisions, reviewers’ notes and working notes stay behind, and no word is changed. Every chapter
 * stays a draft, and each passage the audits found to be wrong carries a mark saying so.
 *
 * Claims that nobody has approved are not in it: neither the records, nor the registers and open questions in the
 * chapters, nor a passage that states a claim on hold. A passage with a mistake in its Gurbani is left out whole. What
 * was left out is handed to `withheld`, for the Founder's private list.
 *
 * Run from a machine that has the private research; the result is `data/khoji-public/dataset.json`.
 */
export const WRONG_HERE = "\uE001", WRONG_GURBANI = "\uE002";
export interface PublicNote { found: string[]; gurbani: boolean; open: number; unopened: boolean; /** Passages are missing. The reader is told once, above the chapter. */ left?: boolean }
export interface PublicKhoji { version: 1; publishedAt: string; data: KnowledgeDataset; notes: Record<string, PublicNote>; studies: PublicStudies }
type PublicStudies = { population: PopulationPlace[]; economics: EconomicsPlan | null };

/** Words that only belong to the making of the research. */
export const INTERNAL = /\b(gemini|chatgpt|claude code|codex archives|notebooklm|antigravity)\b|google (doc|drive)|\b(this|the present|current) (session|assignment|conversation)\b|conversation record|web search (was|executed)|\blive (research|ingestion)|\b[\w-]+\.(md|json|csv|py)\b|\bBatch(?:es)?[ _]?0\d|\bfounder\b|\bKG:|knowledge graph|\bingest|export lines|website[- ]ready|editorial research|private editorial|LEARNSIKHI — KHOJI/i;
const LABEL = /^[>\s*_-]*\**\s*(companion datasets?|recovered from|status|reading levels?|intended archive filename|companion visuali[sz]ation|epistemic[^:*]{0,60}(notice|disclosure)|provenance( status)?|editorial status|research id|filename|project|batch|scope|preservation note|version)\b[^:]{0,60}:/i;

/** Brackets that only point to another chapter by its file number, such as “(Chapter 04B)”. */
const CHAPTER_CODE = /^[\s*`]*(?:(?:audited in|cross-linked to|see|analy[sz]ed in|verified in)\s+)?[*`]*Chapters?[\s*`]+0\d[A-Z][^()[\]]{0,40}$/i;
const inBrackets = (s: string) => { let out = s, last = ""; while (out !== last) { last = out; out = out.replace(/\s*[([]([^()[\]]*)[)\]](?!\()/g, (m, t: string) => (INTERNAL.test(t) || CHAPTER_CODE.test(t) ? "" : m)); } return out; };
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
/** A note about a correction that is still being checked is for the Founder. */
const PENDING = /\berratum\b|pending check|\bheld for\b/i;
const short = (raw: string | null | undefined, s = raw?.replace(/\s*\((?:open )?erratum\)/gi, "")) => (s && PENDING.test(s) ? s.split(/(?<=[.;])\s+/).filter((x) => !PENDING.test(x)).join(" ").replace(/;$/, ".") : s ? withoutNotes(s.replace(/\s*Association as recorded:[\s\S]*$/, "")).trim() : s ?? "");

/** Parts of a chapter that list claims or open questions, up to the next heading of the same size. */
const REGISTER = /claim register|unresolved|open questions|verification queue|held (claims|for)/i;
export function withoutRegisters(markdown: string): string {
  let level = 0;
  return markdown.split("\n").filter((line) => {
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h && (!level || h[1].length <= level)) level = REGISTER.test(h[2]) ? h[1].length : 0;
    return !level;
  }).join("\n");
}
/** The codes of the claim registers, which lead nowhere once the registers are gone. */
const withoutClaimCodes = (s: string) => s.replace(/\s*[[(]`?(?:[A-Z][A-Z0-9]{2,}-C\d{2,3}`?(?:\s*[,;–-]\s*`?)?)+`?[\])]/g, "").replace(/`?\b[A-Z][A-Z0-9]{2,}-C\d{2,3}\b`?/g, "");
const wordsOf = (s: string) => new Set((s.toLowerCase().replace(/['’]/g, "").match(/[\p{L}\p{M}\p{N}]{4,}/gu) ?? []).map((w) => w.slice(0, 7)));
/** True when a paragraph says what a claim on hold says. */
const states = (paragraph: string, claim: Set<string>) => { if (claim.size < 4) return false; const own = wordsOf(paragraph); return [...claim].filter((w) => own.has(w)).length / claim.size >= 0.6; };
export const settledClaim = (c: { editorialApproval?: string; verificationStatus?: string }) => c.editorialApproval === "approved" && c.verificationStatus !== "held";

export const linkKey = (r: { sourceId: string; targetId: string; label: string }) => `${r.sourceId}|${r.targetId}|${r.label}`;
const only = <T>(all: Record<string, T>, keep: Set<string>) => Object.fromEntries(Object.entries(all).filter(([k]) => keep.has(k)));

/** Finds a passage even where the chapter sets part of it in bold, italics or code marks. */
function looseMatch(passage: string): RegExp | null {
  const words = passage.replace(/\.{3}$|[*`"“”]/g, " ").trim().split(/\s+/).filter(Boolean);
  if (words.join("").length < 6) return null;
  return new RegExp(`${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\s*`\"“”]+")}[*\`"”]*`, "g");
}

export function publicEdition(data: KnowledgeDataset, studies: PublicStudies, publishedAt: string, aside: EditionNotes = { foundAt: {}, neverShow: [] }, withheld: Record<string, string[]> = {}): PublicKhoji {
  const chapters = data.documents.filter((d) => !d.isAudit && !d.registerOnly), slugs = new Set(chapters.map((d) => d.slug)), hidden = new Set(data.documents.filter((d) => !slugs.has(d.slug)).map((d) => d.slug));
  const notes: PublicKhoji["notes"] = {}, shownClaims = new Set(data.claims.filter(settledClaim).map((c) => c.id));
  const LEVEL_TITLES: Record<number, string> = { 1: "Quick discovery", 2: "Understand the story", 3: "Explore deeply", 5: "Become a Khoji" };
  const mark = (slug: string, text: string) => {
    let t = text;
    for (const c of data.corrections ?? []) {
      if (c.documentSlug !== slug || c.kind !== "error" || c.decision === "rejected" || WHOLE_CHAPTER.has(c.id)) continue;
      const flag = c.touchesGurbani ? WRONG_GURBANI : WRONG_HERE;
      for (const p of [...c.passages.map((x) => x.text), ...(aside.foundAt[c.id] ?? [])]) { const at = looseMatch(p); if (at) t = t.replace(at, (m, ...rest) => (String(rest.at(-1)).startsWith(flag, Number(rest.at(-2)) + m.length) ? m : m + flag)); }
    }
    // A mark inside a web address would break the link, so it moves to just after it.
    return t.replace(/(https?:\/\/[^\s)|`\]]*)([\uE001\uE002])([^\s)|`\]]*)([)`]*)/g, "$1$3$4$2");
  };
  /** Leaves out every paragraph that must wait, and remembers it for the Founder. Tables and lists keep their shape. */
  const holdBack = (slug: string, text: string): string => {
    const held = data.claims.filter((c) => c.sourceDocumentSlug === slug && (c.editorialApproval === "held" || c.verificationStatus === "held")).map((c) => wordsOf(c.assertion));
    return text.split("\n").map((line) => {
      if (!line.trim() || /^\s*#/.test(line) || !(line.includes(WRONG_GURBANI) || aside.neverShow.some((w) => line.includes(w)) || held.some((c) => states(line, c)))) return line;
      (withheld[slug] ??= []).push(line);
      const row = /^\s*\|/.test(line);
      return row ? `| ${LEFT_OUT} ${"| ".repeat(Math.max(1, line.split(/(?<!\\)\|/).length - 2))}` : `${/^\s*(?:>\s*)*(?:[-*]\s+|\d+\.\s+)?/.exec(line)![0]}${LEFT_OUT}`;
    }).join("\n");
  };
  const documents = chapters.map((d): ResearchDocumentRecord => {
    const own = (data.corrections ?? []).filter((c) => c.documentSlug === d.slug && c.decision !== "rejected" && c.decision !== "accepted");
    // Some chapters say of themselves that their sources were not opened while they were written. A reader is told so.
    const unopened = /web search\s+was\s+\**not\**\s+executed/i.test(d.fullMarkdown), wrong = own.filter((c) => c.kind === "error");
    if (own.length || unopened) { const told = wrong.filter((c) => !c.touchesGurbani); notes[d.slug] = { found: told.flatMap((c) => PUBLIC_FINDINGS[c.id] ?? []), gurbani: false, open: own.length - told.length, unopened }; }
    // Level 4 is the researcher's desk: registers of claims, sources and open questions. It stays private.
    const levels = d.levels.filter((l) => l.level !== 4).map((l) => ({ ...l, markdown: holdBack(d.slug, withoutClaimCodes(mark(d.slug, withoutRegisters(publicText(l.markdown))))).replace(/\n{3,}/g, "\n\n").trim() }));
    const text = [`# ${d.title}`, ...levels.map((l) => `## ${LEVEL_TITLES[l.level] ?? l.title}\n\n${l.markdown}`)].join("\n\n"), said = text.replace(/[*_`\s]+/g, " ");
    return {
      slug: d.slug, filename: "", batch: "", title: d.title, subtitle: d.subtitle, summary: short(d.summary), fullMarkdown: text, wordCount: text.split(/\s+/).length, levels,
      isAudit: false, registerOnly: false, editorialApproval: "draft", verificationStatus: "unverified", hasErratum: d.hasErratum, gurbaniReferences: d.gurbaniReferences.filter((g) => !g.excerpt || said.includes(g.excerpt.replace(/[*_`\s]+/g, " ").replace(/^- /, "").slice(0, 40))), claimIds: d.claimIds.filter((id) => shownClaims.has(id)), sourceIds: d.sourceIds, connectedEntityIds: d.connectedEntityIds, addedAt: d.addedAt, periodId: d.periodId, topicId: groupChapters([d])[0]?.id,
      extendsSlugs: d.extendsSlugs?.filter((s) => slugs.has(s)), expansionSlugs: d.expansionSlugs?.filter((s) => slugs.has(s)), toc: [], openFlags: [], investigationQuestions: [], relatedWorldHistory: [],
    } as unknown as ResearchDocumentRecord;
  });
  // A record on hold is left out. A person stays, with only the name and family link, because the hold is about the details.
  const onHold = (e: { editorialApproval?: string; verificationStatus?: string }) => e.editorialApproval === "held" || e.verificationStatus === "held";
  const may = (list: string[] | undefined) => { const own = list && new Set(list); return (id: string) => !own || own.has(id); }, mayRecord = may(aside.already?.records), isLink = may(aside.already?.links), maySource = may(aside.already?.sources), mayEvent = may(aside.already?.events);
  // A link whose wording was improved since is still the same link, so one link for each pair already shown is kept.
  const pair = (r: { sourceId: string; targetId: string }) => `${r.sourceId}|${r.targetId}`, pairs = aside.already && new Set(aside.already.links.map((l) => l.split("|").slice(0, 2).join("|"))), exact = new Set(data.relations.filter((r) => isLink(linkKey(r))).map(pair)), taken = new Set<string>();
  const mayLink = (r: { sourceId: string; targetId: string; label: string }) => { if (isLink(linkKey(r))) return true; const p = pair(r); if (!pairs?.has(p) || exact.has(p) || taken.has(p)) return false; taken.add(p); return true; };
  // A record that is only an unapproved claim under another name, or that repeats a wrong Ang, waits as well.
  const waiting = new Set(data.claims.filter((c) => !settledClaim(c)).map((c) => c.assertion)), wrongAngs = new Set((data.corrections ?? []).filter((c) => c.touchesGurbani).flatMap((c) => aside.foundAt[c.id] ?? []));
  const shows = (id: string, name: string) => mayRecord(id) && !waiting.has(name) && !wrongAngs.has(name);
  const entities = data.entities.filter((e) => shows(e.id, e.label)).filter((e) => !(e.id.startsWith("doc-") && hidden.has(e.id.slice(4))) && (!onHold(e) || e.kind === "person")).map((e) => (onHold(e) ? { ...e, summary: "", eraOrDate: null, startYear: null, endYear: null } : e)).map((e) => ({
    ...e, topicId: topicOf(e), tags: e.tags.filter((t) => !/^batch[_-]?\d/i.test(t)), summary: short(e.summary), aliases: e.aliases.filter((a) => !INTERNAL.test(a)), documentSlugs: e.documentSlugs.filter((s) => slugs.has(s)), href: e.href && !hidden.has(e.href.split("/research/")[1] ?? "") ? e.href.replace("/khoji-preview/", "/khoji/") : null, sectionLabel: INTERNAL.test(e.sectionLabel ?? "") ? null : e.sectionLabel ?? null,
    coordinates: e.coordinates ? { ...e.coordinates, uncertaintyNote: e.coordinates.uncertaintyNote ? short(e.coordinates.uncertaintyNote) || null : null } : e.coordinates,
  })) as KnowledgeDataset["entities"];
  const known = new Set(entities.map((e) => e.id));
  return cleanAddresses({
    version: 1, publishedAt, notes,
    // The economics page keeps its drawings. Its lists are made of claims, so they wait with the claims.
    studies: { ...studies, economics: studies.economics && { ...studies.economics, groups: [] } },
    data: {
      ...data, scope: "public", documents, entities,
      relations: data.relations.filter(mayLink).filter((r) => known.has(r.sourceId) && known.has(r.targetId) && (!onHold(r) || data.entities.some((e) => e.kind === "person" && onHold(e) && (e.id === r.sourceId || e.id === r.targetId)))).map((r) => ({ ...r, origin: undefined, researchType: undefined, sourceRef: undefined, label: short(r.label), disputeNote: r.disputeNote ? short(r.disputeNote) || null : null })),
      claims: data.claims.filter((c) => settledClaim(c)).filter((c) => !c.sourceDocumentSlug || slugs.has(c.sourceDocumentSlug)).map((c) => ({ ...c, assertion: short(c.assertion), uncertaintyNote: short((c.uncertaintyNote ?? "").replace(/The research's own class:[\s\S]*$/, "")) || null, reviewerNotes: null, revisionHistory: [] })).filter((c) => c.assertion),
      sources: data.sources.filter((s) => maySource(s.id)).map((s) => ({ ...s, provenanceNote: null, citations: (s.citations ?? []).filter((c) => slugs.has(c.documentSlug)).map((c) => ({ ...c, locator: c.locator && ![...wrongAngs].some((w) => c.locator!.includes(w)) ? short(c.locator) || null : null, establishes: c.establishes && !/\b(held|flagged|unresolved|pending)\b/i.test(c.establishes) ? short(c.establishes) || null : null, inspection: null })) })),
      parallelWorldHistory: data.parallelWorldHistory.filter((w) => mayEvent(w.id) && !waiting.has(w.title)).map((w) => ({ ...w, summary: short(w.summary), sourceNote: short(w.sourceNote), disputeNote: w.disputeNote ? short(w.disputeNote) || null : null, sourceDocumentSlug: w.sourceDocumentSlug && slugs.has(w.sourceDocumentSlug) ? w.sourceDocumentSlug : null })) as KnowledgeDataset["parallelWorldHistory"],
      historicalPolities: data.historicalPolities?.map((p) => ({ ...p, sourceNote: "" })), atlasRoutes: data.atlasRoutes?.map((r) => ({ ...r, uncertaintyNote: short(r.uncertaintyNote), citation: short(r.citation), sourceDocumentSlug: r.sourceDocumentSlug && slugs.has(r.sourceDocumentSlug) ? r.sourceDocumentSlug : null })),
      diagrams: data.diagrams?.filter((d) => slugs.has(d.documentSlug)).map((d) => ({ ...d, file: "" })), comparativeThemes: data.comparativeThemes, regionalEssays: [], parallelSources: [],
      corrections: [], correctionGroups: undefined, stagingCopies: undefined, mergeLedger: undefined, visualAssets: [], verificationQueue: [], missingResearch: [], periodCoverage: [], sikhStacksEssays: [], pendingVerificationFlags: [], inventoryStats: { draftDocuments: documents.length, draftBytes: 0, auditDocuments: 0, auditBytes: 0, duplicatePairs: 0, totalWordCount: documents.reduce((n, d) => n + d.wordCount, 0) },
      timeline: data.timeline && { claims: only(data.timeline.claims, shownClaims), entities: only(data.timeline.entities, known) },
    },
  }, chapters.map((d) => d.slug));
}

/** The public address of each chapter, from its file name. */
export function plainAddresses(slugs: string[]): Map<string, string> {
  const used = new Set<string>(), plain = new Map<string, string>();
  for (const s of [...slugs].sort()) { const base = s.replace(/^batch-\d+[a-z]?-(\d+[a-z]?-)?/, "").replace(/-level-3$/, "-in-depth").replace(/^targeted-expansions$/, /^batch-01/.test(s) ? "family-early-life-more" : "sultanpur-journeys-more") || s; let name = base; for (let i = 2; used.has(name); i += 1) name = `${base}-${i}`; used.add(name); plain.set(s, name); }
  return plain;
}
/** Chapters are filed by batch number. In public each has a plain address, such as /khoji/research/kashmir. */
export function cleanAddresses(edition: PublicKhoji, slugs: string[]): PublicKhoji {
  const plain = plainAddresses(slugs);
  let text = JSON.stringify(edition);
  for (const s of [...slugs].sort((a, b) => b.length - a.length)) text = text.replace(new RegExp(`(?<![a-z0-9])${s}(?![a-z0-9])`, "g"), plain.get(s)!);
  return JSON.parse(text) as PublicKhoji;
}
