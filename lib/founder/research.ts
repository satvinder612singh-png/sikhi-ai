/** Private reading of the research files, whatever their editorial status. The files themselves are never changed here. */
import type { Firestore } from "firebase-admin/firestore";
import { invalidDocument } from "./research-files";
import { serializeTimestamp } from "@/lib/firebase/admin";
import { importResearch, KHOJI_ITEMS, readResearchText } from "@/lib/khoji/store";
import { countWords } from "@/lib/rich-text/markdown";
import type { StructuredCitation } from "@/lib/citations";
import { Refused, type Founder } from "./access";
import { FOUNDER_ARTICLES } from "./articles-store";

type Item = { id: string; type: string; status: string; data: Record<string, unknown>; has_levels?: boolean; words?: number; updated_at?: unknown };
export type ResearchFile = { id: string; title: string; batch: string; status: string; words: number | null; hasLevels: boolean; corrections: { serious: number; other: number }; articles: { id: string; title: string; live: boolean }[]; updated_at: string };
export type ResearchDetail = {
  id: string; title: string; status: string; markdown: string; hasLevels: boolean;
  corrections: { id: string; where: string; severity: string; status: string; finding: string; correction: string }[];
  sources: { id: string; title: string; creator: string; locator: string; url: string; inspection: string; establishes: string; limits: string }[];
  claims: { id: string; claim: string; basis: string; classification: string; assessment: string }[];
};
const text = (v: unknown) => (typeof v === "string" ? v : "");
const ofType = async (db: Firestore, type: string) => (await db.collection(KHOJI_ITEMS).where("type", "==", type).get()).docs.map((d) => d.data() as Item);

export async function listResearch(db: Firestore): Promise<ResearchFile[]> {
  const [documents, corrections, drafts, live, texts] = await Promise.all([
    ofType(db, "document"), ofType(db, "correction"), db.collection(FOUNDER_ARTICLES).select("title", "origin", "archived").get(), db.collection("articles").where("status", "==", "published").select("status").get(),
    db.collection("khoji_texts").select("words").get(),
  ]);
  const published = new Set(live.docs.map((d) => d.id)), words = new Map(texts.docs.map((d) => [d.id, d.get("words") as number | undefined]));
  // Counting words needs the text, so the count is kept with it the first time.
  await Promise.all(documents.filter((d) => words.has(d.id) && words.get(d.id) === undefined).map(async (d) => { const n = countWords((await readResearchText(db, d.id)) ?? ""); words.set(d.id, n); await db.collection("khoji_texts").doc(d.id).set({ words: n }, { merge: true }); }));
  return documents.map((d) => {
    const open = corrections.filter((c) => c.data.docId === d.id && c.status !== "resolved"), serious = open.filter((c) => c.data.severity === "critical" || c.data.severity === "high").length;
    return {
      id: d.id, title: text(d.data.title) || d.id, batch: text(d.data.batch), status: d.status, words: words.get(d.id) ?? null, hasLevels: d.has_levels === true, corrections: { serious, other: open.length - serious },
      articles: drafts.docs.filter((x) => x.get("origin")?.id === d.id && x.get("archived") !== true).map((x) => ({ id: x.id, title: text(x.get("title")) || "Untitled", live: published.has(x.id) })), updated_at: d.updated_at ? serializeTimestamp(d.updated_at, "") : "",
    };
  }).sort((a, b) => a.title.localeCompare(b.title));
}

const own = (items: Item[], id: string) => items.filter((x) => x.data.docId === id);
export async function readResearchFile(db: Firestore, id: string): Promise<ResearchDetail> {
  const item = /^[A-Za-z0-9_-]{1,120}$/.test(id) ? ((await db.collection(KHOJI_ITEMS).doc(`document--${id}`).get()).data() as Item | undefined) : undefined;
  if (!item) throw new Refused("That research file was not found.", 404);
  const [markdown, corrections, sources, claims] = await Promise.all([readResearchText(db, id), ofType(db, "correction"), ofType(db, "source"), ofType(db, "claim")]);
  return {
    id, title: text(item.data.title) || id, status: item.status, markdown: markdown ?? "", hasLevels: item.has_levels === true,
    corrections: own(corrections, id).map((c) => ({ id: c.id, where: text(c.data.where), severity: text(c.data.severity), status: c.status, finding: text(c.data.finding), correction: text(c.data.correction) })),
    sources: own(sources, id).map((s) => ({ id: s.id, title: text(s.data.title), creator: text(s.data.creator), locator: text(s.data.locator), url: text(s.data.url), inspection: text(s.data.inspection), establishes: text(s.data.establishes), limits: text(s.data.limits) })),
    claims: own(claims, id).map((c) => ({ id: c.id, claim: text(c.data.claim), basis: text(c.data.basis), classification: text(c.data.classification), assessment: text(c.data.assessment) })),
  };
}
/** A file's sources, ready to be listed under an article. Notes about how each was inspected stay private. */
export async function sourcesForArticle(db: Firestore, id: string): Promise<StructuredCitation[]> {
  return own(await ofType(db, "source"), id).map((s) => ({ id: s.id.slice(0, 64), type: "historical_archive", title: text(s.data.title), author: text(s.data.creator) || null, page: null, chapter: null, edition: text(s.data.locator) || null, url: text(s.data.url) || null }));
}

/** Adds one Markdown or text file as a private research file. */
export async function addResearchFile(db: Firestore, founder: Founder, input: { title: string; markdown: string }): Promise<string> {
  const problem = invalidDocument(input);
  if (problem) throw new Refused(problem);
  const base = input.title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "file";
  let id = base;
  for (let n = 2; (await db.collection(KHOJI_ITEMS).doc(`document--${id}`).get()).exists; n++) id = `${base}-${n}`;
  await importResearch(db, [{ type: "document", id, status: "pending", data: { title: input.title.trim(), batch: "Added here" }, text: input.markdown }], founder.uid);
  return id;
}
