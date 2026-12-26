/**
 * Server-side storage for Khoji research (Firebase Admin SDK only). Browser access to these collections is refused by
 * the default-deny Firestore rule, so the routes that call this file are the only way in.
 */
import { createHash } from "crypto";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { BoundedTtlCache } from "@/lib/bounded-cache";
import {
  extractLevels, publicLevels, PUBLISHABLE_TYPES, statusProblem, type KhojiItem, type KhojiItemType, type PublishContext,
} from "./research-package";
import type { KhojiArticleRef, KhojiLevels, KhojiLibrary, KhojiLink, KhojiRecord, KhojiResearch, KhojiSource } from "./types";

export const KHOJI_ITEMS = "khoji_items";
export const KHOJI_TEXTS = "khoji_texts";
export const KHOJI_LOG = "khoji_log";
const BATCH = 400;

type Stored = { type: KhojiItemType; id: string; status: string; data: Record<string, unknown>; hash?: string; edited?: boolean; has_levels?: boolean };
const keyOf = (type: string, id: string) => `${type}--${id}`;
const hashOf = (item: KhojiItem) => createHash("sha256").update(JSON.stringify([item.data, item.text ?? null])).digest("hex");
const flat = (s: Stored) => ({ ...s.data, id: s.id, status: s.status });

const publicCache = new BoundedTtlCache<KhojiLibrary & { documents: string[]; articles: KhojiArticleRef[] }>({ maxEntries: 1, defaultTtlMs: 60_000 });
export const clearPublicKhojiCache = () => publicCache.clear();

async function readAll(db: Firestore): Promise<Stored[]> {
  const snap = await db.collection(KHOJI_ITEMS).get();
  return snap.docs.map((d) => d.data() as Stored);
}
const contextOf = (all: Stored[]): PublishContext => ({
  corrections: all.filter((x) => x.type === "correction").map((x) => ({ id: x.id, docId: (x.data.docId as string) ?? null, severity: x.data.severity as "critical", status: x.status as "open" })),
  sources: all.filter((x) => x.type === "source").map((x) => ({ id: x.id, docId: (x.data.docId as string) ?? null })),
  recordStatus: new Map(all.filter((x) => x.type === "record").map((x) => [x.id, x.status])),
});

/** Everything in the collection, for the Founder only. */
export async function readResearch(db: Firestore): Promise<KhojiResearch> {
  const all = await readAll(db);
  const pick = <T,>(type: KhojiItemType) => all.filter((x) => x.type === type).map((x) => flat(x) as unknown as T);
  return {
    records: pick("record"), links: pick("link"), sources: pick("source"), claims: pick("claim"),
    corrections: pick("correction"), visuals: pick("visual"), gaps: pick("gap"), documents: pick("document"),
  };
}

export async function readResearchText(db: Firestore, id: string): Promise<string | null> {
  const snap = await db.collection(KHOJI_TEXTS).doc(id).get();
  const text = snap.data()?.markdown;
  return typeof text === "string" ? text : null;
}

const VISITOR_RECORD = ["kind", "title", "titlePa", "aka", "period", "yearStart", "yearEnd", "region", "summary", "evidence", "lat", "lon", "coordNote", "modern", "relation", "sourceIds", "note", "why", "sameAs", "ang", "zone", "docRole"];
const VISITOR_SOURCE = ["title", "creator", "locator", "url", "establishes", "limits"];
const only = (data: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.filter((k) => data[k] !== undefined).map((k) => [k, data[k]]));

/** What visitors may read: published entries only, with internal fields removed. */
export async function readPublished(db: Firestore): Promise<KhojiLibrary & { documents: string[]; articles: KhojiArticleRef[] }> {
  const cached = publicCache.get("all");
  if (cached) return cached;
  const [snap, articleSnap] = await Promise.all([
    db.collection(KHOJI_ITEMS).where("status", "==", "published").get(),
    db.collection("articles").where("status", "==", "published").select("slug", "title", "summary_short", "category", "publication_mode", "verification", "review_status", "khoji_ids", "origin_doc_id").get().catch(() => null),
  ]);
  const all = snap.docs.map((d) => d.data() as Stored).filter((x) => PUBLISHABLE_TYPES.has(x.type));
  const documents = all.filter((x) => x.type === "document").map((x) => x.id);
  const records = all.filter((x) => x.type === "record").map((x) => ({
    ...only(x.data, VISITOR_RECORD), id: x.id, status: "published",
    ...(documents.includes(String(x.data.docId)) ? { docId: x.data.docId } : {}),
  }) as unknown as KhojiRecord);
  const shown = new Set(records.map((r) => r.id));
  const links = all.filter((x) => x.type === "link" && shown.has(String(x.data.from)) && shown.has(String(x.data.to)))
    .map((x) => ({ ...only(x.data, ["from", "to", "label", "cls", "note"]), id: x.id, status: "published" }) as unknown as KhojiLink);
  const wanted = [...new Set(records.flatMap((r) => r.sourceIds ?? []))];
  const sources: KhojiSource[] = [];
  for (let i = 0; i < wanted.length; i += 300) {
    const found = await db.getAll(...wanted.slice(i, i + 300).map((id) => db.collection(KHOJI_ITEMS).doc(keyOf("source", id))));
    for (const d of found) if (d.exists) { const s = d.data() as Stored; sources.push({ ...only(s.data, VISITOR_SOURCE), id: s.id } as unknown as KhojiSource); }
  }
  const articles: KhojiArticleRef[] = [];
  for (const d of articleSnap?.docs ?? []) {
    const a = d.data() as Record<string, unknown>;
    const slug = typeof a.slug === "string" ? a.slug.trim() : "";
    const title = typeof a.title === "string" ? a.title.trim() : "";
    if (!slug || !title) continue;
    const khojiIds = Array.isArray(a.khoji_ids) ? a.khoji_ids.filter((x): x is string => typeof x === "string" && x.length > 0) : [];
    const originDocId = typeof a.origin_doc_id === "string" && a.origin_doc_id.trim() ? a.origin_doc_id.trim() : null;
    if (!khojiIds.length && !originDocId) continue;
    articles.push({
      id: d.id,
      slug,
      title,
      summary: typeof a.summary_short === "string" ? a.summary_short : "",
      ...(typeof a.category === "string" && a.category ? { category: a.category } : {}),
      publication_mode: a.publication_mode === "excerpt" || a.publication_mode === "reference" ? a.publication_mode : "full",
      verification: a.verification === "unverified" || a.verification === "sources_checked" ? a.verification : null,
      review_status: typeof a.review_status === "string" ? a.review_status : null,
      khojiIds,
      originDocId,
    });
  }
  const result = { records, links, sources, documents, articles };
  publicCache.set("all", result);
  return result;
}

/** The reading levels of a published location file. Returns null for anything that is not published. */
export async function readPublishedLevels(db: Firestore, id: string): Promise<KhojiLevels | null> {
  const item = (await db.collection(KHOJI_ITEMS).doc(keyOf("document", id)).get()).data() as Stored | undefined;
  if (!item || item.type !== "document" || item.status !== "published") return null;
  const text = await readResearchText(db, id);
  return text ? publicLevels(extractLevels(text)) : null;
}

export type ImportResult = { added: number; updated: number; unchanged: number; kept: string[] };

/**
 * Adds a checked package. Decisions already made on the site win: a status is never changed, and an entry that was
 * edited, approved or published here keeps its text. Nothing is deleted.
 */
export async function importResearch(db: Firestore, items: KhojiItem[], uid: string): Promise<ImportResult> {
  const before = new Map((await readAll(db)).map((x) => [keyOf(x.type, x.id), x]));
  const result: ImportResult = { added: 0, updated: 0, unchanged: 0, kept: [] };
  let batch = db.batch(), size = 0;
  const flush = async (force = false) => { if (size && (force || size >= BATCH)) { await batch.commit(); batch = db.batch(); size = 0; } };
  for (const item of items) {
    const key = keyOf(item.type, item.id), old = before.get(key), hash = hashOf(item);
    if (old?.hash === hash) { result.unchanged++; continue; }
    if (old && (old.edited || old.status === "approved" || old.status === "published")) { result.kept.push(`${item.type} ${item.id}`); continue; }
    const hasLevels = item.type === "document" && item.id !== "foundations" && !item.id.startsWith("audit") && Boolean(item.text && Object.keys(extractLevels(item.text)).length);
    batch.set(db.collection(KHOJI_ITEMS).doc(key), {
      type: item.type, id: item.id, status: old?.status ?? item.status, data: item.data, hash,
      ...(item.type === "document" ? { has_levels: hasLevels } : {}), updated_at: FieldValue.serverTimestamp(), updated_by: uid,
    });
    size++;
    if (item.text !== undefined) { batch.set(db.collection(KHOJI_TEXTS).doc(item.id), { markdown: item.text, updated_at: FieldValue.serverTimestamp() }); size++; }
    if (old) result.updated++; else result.added++;
    await flush();
  }
  batch.set(db.collection(KHOJI_LOG).doc(), { action: "import", added: result.added, updated: result.updated, by: uid, at: FieldValue.serverTimestamp() });
  size++;
  await flush(true);
  clearPublicKhojiCache();
  return result;
}

export type ChangeResult = { changed: string[]; refused: { id: string; reason: string }[] };

/** Moves entries to a new status. Every entry is checked on its own; the ones that fail are reported and left alone. */
export async function changeStatus(db: Firestore, type: KhojiItemType, ids: string[], next: string, uid: string): Promise<ChangeResult> {
  const all = await readAll(db);
  const ctx = contextOf(all);
  const byId = new Map(all.filter((x) => x.type === type).map((x) => [x.id, x]));
  const result: ChangeResult = { changed: [], refused: [] };
  const batch = db.batch();
  for (const id of new Set(ids)) {
    const item = byId.get(id);
    if (!item) { result.refused.push({ id, reason: "It was not found." }); continue; }
    const reason = statusProblem({ ...item, hasLevels: item.has_levels }, next, ctx);
    if (reason) { result.refused.push({ id, reason }); continue; }
    if (item.status === next) continue;
    batch.update(db.collection(KHOJI_ITEMS).doc(keyOf(type, id)), { status: next, updated_at: FieldValue.serverTimestamp(), updated_by: uid });
    result.changed.push(id);
  }
  if (result.changed.length) {
    batch.set(db.collection(KHOJI_LOG).doc(), { action: "status", type, ids: result.changed, to: next, by: uid, at: FieldValue.serverTimestamp() });
    await batch.commit();
    clearPublicKhojiCache();
  }
  return result;
}

export const EDITABLE = ["title", "summary", "period", "note", "evidence"] as const;
/** Changes a record's wording. The entry goes back to “Under review”, so new wording is never public without a decision. */
export async function editRecord(db: Firestore, id: string, fields: Partial<Record<(typeof EDITABLE)[number], string>>, uid: string): Promise<boolean> {
  const ref = db.collection(KHOJI_ITEMS).doc(keyOf("record", id));
  const done = await db.runTransaction(async (t) => {
    const item = (await t.get(ref)).data() as Stored | undefined;
    if (!item) return false;
    const status = item.status === "held" ? "held" : "review";
    t.update(ref, { data: { ...item.data, ...fields }, status, edited: true, updated_at: FieldValue.serverTimestamp(), updated_by: uid });
    t.set(db.collection(KHOJI_LOG).doc(), { action: "edit", type: "record", ids: [id], fields: Object.keys(fields), by: uid, at: FieldValue.serverTimestamp() });
    return true;
  });
  clearPublicKhojiCache();
  return done;
}
