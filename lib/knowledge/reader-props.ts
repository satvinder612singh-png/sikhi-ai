import "server-only";

import type { ReaderProps, ReaderPart, ReaderSource } from "@/components/khoji/preview/reader";
import { chapterHtml } from "@/lib/knowledge/chapter-html";
import { flowFigure } from "@/lib/knowledge/flow-svg";
import { reviewedCopy } from "@/lib/knowledge/editorial-state";
import { blocksOf, parts } from "@/lib/khoji-one/ease";
import type { KnowledgeDataset, ResearchDocumentRecord, ResearchLevelSection } from "@/lib/knowledge/schema";
import { documentCard, readingText } from "@/lib/knowledge/views";

/** Very long paragraphs are shown in parts. No word is changed. */
const easier = (text: string) => blocksOf(text).map((b) => parts(b.text).join("\n\n") + b.gap).join("");
const LEVEL_NAMES: Record<number, string> = { 1: "Quick discovery", 2: "Understand the story", 3: "Explore deeply", 4: "Research desk", 5: "Become a Khoji" };

/** A chapter as visitors read it at first, before anyone changed it on the website. */
export const firstText = (full: string) => readingText(full).replace(/^#\s+.+\n/, "").replace(/^## Quick discovery *$/gim, "").replace(/^## Understand the story *$/gim, "## Context").replace(/^## Explore deeply *$/gim, "## A closer look").replace(/^## Become a Khoji *$/gim, "## Questions to explore");

/** Everything one chapter page shows. Working notes stay out unless the complete file is asked for. */
export function buildReaderProps(doc: ResearchDocumentRecord, data: KnowledgeDataset, version: ReaderProps["version"], find: string | null, /** A text of the Founder that stands in for the first one. */ written?: string): ReaderProps {
  const cited = data.sources.flatMap((s) => (s.citations ?? []).filter((c) => c.documentSlug === doc.slug).map((c) => ({ s, c })));
  const sources: ReaderSource[] = cited.map(({ s, c }) => ({ n: 0, ref: c.ref, title: c.title ?? s.title, author: (c.title ? c.author : s.author) ?? null, locator: c.locator, urls: c.urls, establishes: c.establishes, inspection: c.inspection }))
    .sort((a, b) => a.ref.localeCompare(b.ref, "en", { numeric: true })).map((s, i) => ({ ...s, n: i + 1 }));
  const own = data.corrections?.filter((c) => c.documentSlug === doc.slug) ?? [], copy = reviewedCopy(doc.fullMarkdown, own);
  const numbers = Object.fromEntries(sources.map((s) => [s.ref, s.n])), staged = data.stagingCopies?.find((s) => s.documentSlug === doc.slug) ?? null, full = version === "reviewed" ? copy.markdown : version === "staged" && staged ? staged.markdown : doc.fullMarkdown;

  const drawings = (data.diagrams ?? []).filter((d) => d.documentSlug === doc.slug).sort((a, b) => a.order - b.order).map(flowFigure);
  const pieces: ReaderPart[] = [];
  if (version === "original" && doc.levels.length) {
    const have = new Set(doc.levels.map((l) => l.level)), extra: { l: ResearchLevelSection; from: { slug: string; title: string } }[] = [];
    // A level that was written as a separate file is read here, in its place, with a line saying where it comes from.
    for (const slug of doc.expansionSlugs ?? []) { const d = data.documents.find((x) => x.slug === slug); if (d && d.levels.length === 1 && !have.has(d.levels[0].level)) { have.add(d.levels[0].level); extra.push({ l: d.levels[0], from: { slug, title: d.title } }); } }
    for (const { l, from } of [...doc.levels.map((l) => ({ l, from: null })), ...extra].sort((a, b) => a.l.level - b.l.level)) {
      const label = /levels? 2 & 3/i.test(l.title) ? (l.level === 2 ? "Understand and explore" : "Evidence and debates") : LEVEL_NAMES[l.level];
      pieces.push({ key: `level-${l.level}`, label, from, ...chapterHtml(readingText(l.markdown), `l${l.level}`, numbers, drawings) });
    }
  }
  let whole = version === "file" || doc.isAudit || doc.registerOnly ? full : version === "original" ? firstText(full) : readingText(full).replace(/^#\s+.+\n/, "");
  if (written) whole = written;
  else if (version !== "file" && !doc.isAudit && !doc.registerOnly) whole = easier(whole);
  pieces.push({ key: "whole", label: version === "file" ? "Complete file" : "Whole chapter", ...(version === "file" ? chapterHtml(whole.replace(/^```mermaid/gm, "```text"), "w", numbers) : chapterHtml(whole, "w", numbers, drawings)) });

  if (version === "staged" && staged) {
    // Each line stands on its own, so a table row is shown as its cells and not as a broken table.
    const lines = (list: string[]) => list.map((l) => `- ${l.replace(/^(?:[-*]|\d+\.|#+|>)\s+/, "").replace(/^\||\|$/g, "").replace(/\s*\|\s*/g, " · ")}`).join("\n");
    pieces.unshift({ key: "changes", label: "What changed", ...chapterHtml(`## Taken out\n\n${lines(staged.changed.removed)}\n\n## Put in\n\n${lines(staged.changed.added)}`, "c") });
  }

  const entity = new Map(data.entities.map((e) => [e.id, e])), mine = data.entities.find((e) => e.id === `doc-${doc.slug}`) ?? data.entities.find((e) => e.href?.endsWith(`/research/${doc.slug}`) && e.tags.includes("udasi-research"));
  const linked = mine ? data.relations.filter((r) => r.sourceId === mine.id || r.targetId === mine.id).map((r) => ({ e: entity.get(r.sourceId === mine.id ? r.targetId : r.sourceId)!, label: r.label })).filter((x) => x.e) : [];
  const seen = new Set<string>(), unique = linked.filter((x) => !seen.has(x.e.id) && seen.add(x.e.id));
  const record = ({ e, label }: (typeof unique)[number]) => ({ id: e.id, label: e.label, hasPlace: Boolean(e.coordinates), relation: label });
  const isPlace = (x: (typeof unique)[number]) => x.e.kind === "place" || x.e.kind === "site";
  const places = [...(mine && (mine.kind === "place") ? [{ e: mine, label: "" }] : []), ...unique.filter(isPlace)];

  const title = (slug: string) => data.documents.find((d) => d.slug === slug)?.title ?? slug, related: ReaderProps["related"] = [];
  for (const s of doc.extendsSlugs ?? []) related.push({ slug: s, title: title(s), why: "The chapter this adds to" });
  for (const s of doc.expansionSlugs ?? []) related.push({ slug: s, title: title(s), why: "Adds to this chapter" });
  const cards = data.documents.map(documentCard), here = new Set(doc.sourceIds), angs = new Set(doc.gurbaniReferences.map((g) => g.ang));
  const near = cards.filter((d) => d.slug !== doc.slug && !d.isAudit && !d.registerOnly && !related.some((r) => r.slug === d.slug)).map((d) => { const s = d.sourceIds.filter((x) => here.has(x)).length, a = d.angs.filter((x) => angs.has(x)).length; return { d, s, a, score: s + a * 2 }; }).filter((x) => x.score > 1).sort((a, b) => b.score - a.score);
  for (const { d, s, a } of near.slice(0, 5)) related.push({ slug: d.slug, title: d.title, why: [a && `${a} shared Gurbani ${a === 1 ? "reference" : "references"}`, s && `${s} shared ${s === 1 ? "source" : "sources"}`].filter(Boolean).join(", ") });
  if (!doc.isAudit) for (const s of doc.auditSlugs ?? []) related.push({ slug: s, title: title(s), why: "Independent audit" });
  if (doc.auditsSlug) related.unshift({ slug: doc.auditsSlug, title: title(doc.auditsSlug), why: "The chapter this audit checks" });

  return {
    staged: staged && { awaiting: staged.awaitingApproval, corrections: staged.correctionIds, removed: staged.changed.removed.length, added: staged.changed.added.length },
    document: { ...documentCard(doc), originalTitle: doc.originalTitle ?? null }, parts: pieces, sources, version, find,
    claims: data.claims.filter((c) => c.sourceDocumentSlug === doc.slug).map((c) => ({ id: c.id, ref: c.sourceClaimRef ?? null, assertion: c.assertion, evidence: c.evidenceClassification, note: c.uncertaintyNote ?? null })),
    places: places.map(record), records: unique.filter((x) => !isPlace(x) && !x.e.id.startsWith("doc-")).map(record), visuals: (data.visualAssets ?? []).filter((v) => v.documentSlug === doc.slug), related,
    accepted: { placed: copy.placed, byHand: copy.byHand }, proposed: own.filter((c) => (c.decision ?? "proposed") === "proposed").length,
  };
}
