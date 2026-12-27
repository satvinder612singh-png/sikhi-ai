import "server-only";

import { readPublicKhoji } from "@/lib/knowledge/public-khoji";
import { LEFT_OUT } from "@/lib/knowledge/public-findings";
import type { CanonicalEntity, KnowledgeDataset, ResearchDocumentRecord } from "@/lib/knowledge/schema";
import { readingText } from "@/lib/knowledge/views";
import { digest, splitSections } from "./rules";
import type { PaperRecord, PaperReference, PaperSection, RecordKind } from "./types";

export type Chapter = { slug: string; title: string; summary: string; chapters: string[]; /** One fingerprint of the text for each chapter used. */ texts: Record<string, string>; sections: PaperSection[]; references: PaperReference[]; /** Numbers of the references that only a borrowed chapter has. */ borrowed: Set<number>; records: PaperRecord[] };
const FIRST: Record<number, string> = { 1: "In brief", 2: "The story", 3: "The evidence" };
/** A diagram is written as drawing code, which a paper cannot show. The reader is told where it is. */
const withoutDrawings = (markdown: string) => markdown.replace(/^```mermaid[\s\S]*?^```\s*$/gm, "*This part of the chapter has a diagram. It is shown in the draft chapter in Khoji.*");
export const textOf = (d: ResearchDocumentRecord) => digest(d.fullMarkdown);

const kindOf = (e: CanonicalEntity): RecordKind => (["guru", "person"].includes(e.kind) ? "person" : ["place", "site"].includes(e.kind) ? "place" : e.kind === "event" ? "event" : ["work", "publication"].includes(e.kind) ? "work" : "other");
export const recordOf = (e: CanonicalEntity): PaperRecord => ({ id: e.id, label: e.label, kind: kindOf(e), when: e.kind === "event" ? e.eraOrDate ?? (e.startYear ? String(e.startYear) : null) : null, onAtlas: Boolean(e.coordinates), onTimeline: e.kind === "event" && typeof e.startYear === "number" && e.startYear >= 1469 });

/** A chapter whose deeper reading level was written as a separate file is read together with it, as on the chapter’s own page. */
const companions = (d: ResearchDocumentRecord, data: KnowledgeDataset) => (d.levels.some((l) => l.level === 3) ? [] : (d.expansionSlugs ?? []).map((s) => data.documents.find((x) => x.slug === s)).filter((x): x is ResearchDocumentRecord => x?.levels.length === 1 && x.levels[0].level === 3).slice(0, 1));

/** Only the published research is used here. What is private about a chapter comes from the checks, on the server. */
export function readChapter(slug: string, withheld: Record<string, string[]> = {}, extra: string[] = [], data: KnowledgeDataset = readPublicKhoji().data): Chapter | null {
  const doc = data.documents.find((d) => d.slug === slug);
  if (!doc) return null;
  /** Puts back, for the Founder only, the passages the public chapter leaves out. */
  const complete = (d: ResearchDocumentRecord) => { const waiting = [...(withheld[d.slug] ?? [])]; return waiting.length ? { ...d, levels: d.levels.map((l) => ({ ...l, markdown: l.markdown.split("\n").map((line) => (line.includes(LEFT_OUT) ? waiting.shift() ?? line : line)).join("\n") })) } : d; };
  const mine = [doc, ...companions(doc, data)], added = extra.map((s) => data.documents.find((d) => d.slug === s)).filter((d): d is ResearchDocumentRecord => Boolean(d) && !mine.includes(d!));
  const docs = [...mine, ...added].map(complete), slugs = docs.map((d) => d.slug);
  const sections = docs.flatMap((d, k) => d.levels.filter((l) => (k < mine.length ? l.level <= 3 : l.level === 3)).sort((a, b) => a.level - b.level).flatMap((l) => splitSections(withoutDrawings(readingText(l.markdown)), l.level as 1 | 2 | 3, k < mine.length ? `l${l.level}${k ? "b" : ""}` : `x${k - mine.length + 1}`, FIRST[l.level])));
  const cited = data.sources.flatMap((s) => (s.citations ?? []).filter((c) => slugs.includes(c.documentSlug)).map((c) => ({ ref: `${slugs.indexOf(c.documentSlug)}${c.ref}`, title: c.title ?? s.title, author: (c.title ? c.author : s.author) ?? null, locator: c.locator ?? null, url: c.urls[0] ?? null, lent: slugs.indexOf(c.documentSlug) >= mine.length })));
  const own = new Set(docs.flatMap((d) => d.sourceIds)), first = new Set(docs.slice(0, mine.length).flatMap((d) => d.sourceIds)), plain = data.sources.filter((s) => own.has(s.id) && !(s.citations ?? []).some((c) => slugs.includes(c.documentSlug))).map((s) => ({ ref: `9${s.id}`, title: s.title, author: s.author ?? null, locator: null, url: s.url ?? null, lent: !first.has(s.id) }));
  const has = new Set(cited.map((c) => c.title)), listed = [...cited, ...plain.filter((x) => !has.has(x.title))].sort((a, b) => a.ref.localeCompare(b.ref, "en", { numeric: true })).map((r, i) => ({ ...r, n: i + 1 })), references = listed.map(({ n, title, author, locator, url }): PaperReference => ({ n, title, author, locator, url })), borrowed = new Set(listed.filter((r) => r.lent).map((r) => r.n));
  const records = data.entities.filter((e) => e.documentSlugs.some((s) => slugs.includes(s)) && !e.id.startsWith("doc-")).map(recordOf);
  return { slug, title: doc.title, summary: doc.summary, chapters: slugs, texts: Object.fromEntries(docs.map((d) => [d.slug, textOf(d)])), sections, references, borrowed, records };
}
export const chapterList = () => readPublicKhoji().data.documents.map((d) => ({ slug: d.slug, title: d.title }));
/** Every record a paper can be tied to by hand. */
export const recordList = () => readPublicKhoji().data.entities.filter((e) => !e.id.startsWith("doc-")).map(recordOf).filter((r) => ["person", "place", "event"].includes(r.kind)).sort((a, b) => a.label.localeCompare(b.label));
/** Names of people, places and events. A reference title that is only one of these is not evidence that it was cited. */
let names: Set<string> | null = null;
export const recordNames = () => (names ??= new Set(readPublicKhoji().data.entities.filter((e) => !["work", "publication"].includes(e.kind)).flatMap((e) => [e.label, e.label.replace(/\s*\(.*$/, ""), ...e.aliases]).map((n) => n.toLowerCase())));
