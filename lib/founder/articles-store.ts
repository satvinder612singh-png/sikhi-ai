/**
 * The Founder's private working copies, their version history, and publishing. Working copies live in their own
 * collection, which no browser can read (the database refuses everything it has no rule for). A public article holds
 * only what is meant for readers, so an unpublished text, or the rest of an excerpted one, cannot leak.
 */
import crypto from "node:crypto";
import type { DocumentReference, Firestore } from "firebase-admin/firestore";
import { getArticleBySlug, hasSubstantiveArticleEdit, upsertArticleRecord, type ArticleRecord } from "@/lib/articles-store";
import { sanitizeCitationsList } from "@/lib/citations";
import { serializeTimestamp, writeServerModerationLog } from "@/lib/firebase/admin";
import { invalidatePublicContentCache } from "@/lib/public-content-cache";
import { extractLevels, publicLevels } from "@/lib/khoji/research-package";
import { clearPublicKhojiCache, KHOJI_ITEMS, readResearchText } from "@/lib/khoji/store";
import { countWords } from "@/lib/rich-text/markdown";
import { Refused, type Founder } from "./access";
import { needsReason, slugify, type ArticleFields, type ArticleOrigin, type Check, type OpenCorrection, type OriginState, type Version, type VersionKind, type WorkingCopy } from "./article-types";
import { MAX_BYTES, publicationChecks, publicText } from "./articles";

export const FOUNDER_ARTICLES = "founder_articles";
const AUTOSAVE_GAP = 5 * 60_000, KEPT_AUTOSAVES = 40;
const FIELDS = ["title", "slug", "summary", "body", "excerpt", "cover_image_url", "cover_alt", "cover_credit", "author_name", "category", "tags", "citations", "source_name", "source_url", "mode", "verification", "reader_note", "khoji_ids"] as const satisfies readonly (keyof ArticleFields)[];
type Stored = WorkingCopy & { words: number; versions: number; public_updated_at: string | null };
const blank: ArticleFields = { title: "", slug: "", summary: "", body: "", excerpt: "", cover_image_url: null, cover_alt: "", cover_credit: "", author_name: "", category: "", tags: [], citations: [], source_name: "", source_url: null, mode: "full", verification: "unverified", reader_note: "", khoji_ids: [] };
const fieldsOf = (a: ArticleFields): ArticleFields => Object.fromEntries(FIELDS.map((k) => [k, a[k] ?? blank[k]])) as ArticleFields;
const same = (a: ArticleFields, b: ArticleFields) => JSON.stringify(fieldsOf(a)) === JSON.stringify(fieldsOf(b));
const refOf = (db: Firestore, id: string) => db.collection(FOUNDER_ARTICLES).doc(id);
const isId = (id: string) => /^[A-Za-z0-9_-]{1,128}$/.test(id);
const now = () => new Date().toISOString();

function checkSize(copy: ArticleFields) {
  if (Buffer.byteLength(JSON.stringify(fieldsOf(copy))) > MAX_BYTES) throw new Refused("This article is too long to save as one piece (about 150,000 words). Split it into parts.", 413);
}
/** Adds an entry to the history. Entries are never changed; only old automatic saves are cleared away. */
function versionOf(copy: Stored, kind: VersionKind, note: string, uid: string, extra: Record<string, unknown> = {}) {
  const n = copy.versions + 1;
  return { id: `v${String(n).padStart(6, "0")}`, data: { n, kind, note: note.slice(0, 300), at: now(), by: uid, words: copy.words, title: copy.title, mode: copy.mode, rev: copy.rev, snapshot: fieldsOf(copy), ...extra } };
}
async function clearOldAutosaves(ref: DocumentReference) {
  const old = await ref.collection("versions").where("kind", "==", "autosave").select("n").get();
  const extra = old.docs.sort((a, b) => b.get("n") - a.get("n")).slice(KEPT_AUTOSAVES);
  if (extra.length) { const batch = ref.firestore.batch(); extra.slice(0, 400).forEach((d) => batch.delete(d.ref)); await batch.commit(); }
}

export type ArticleListItem = {
  id: string; title: string; slug: string; category: string; author_name: string; state: "draft" | "live" | "review" | "hidden" | "archived";
  mode: ArticleFields["mode"]; verification: ArticleFields["verification"] | null; reviewed: boolean; featured: boolean; changed: boolean; mine: boolean; words: number | null; origin: ArticleOrigin | null; updated_at: string;
};
/** Every article on the site: the Founder's working copies and everything contributors have written. */
export async function listFounderArticles(db: Firestore, uid: string): Promise<ArticleListItem[]> {
  const [copies, live] = await Promise.all([
    db.collection(FOUNDER_ARTICLES).select("title", "slug", "category", "author_name", "author_id", "mode", "verification", "archived", "origin", "updated_at", "rev", "words").get(),
    db.collection("articles").select("title", "slug", "category", "author_name", "author_id", "status", "review_status", "is_featured", "publication_mode", "verification", "published_rev", "updated_at").get(),
  ]);
  const out = new Map<string, ArticleListItem>();
  for (const d of live.docs) {
    const a = d.data(), status = String(a.status || "published");
    out.set(d.id, {
      id: d.id, title: String(a.title || "Untitled"), slug: String(a.slug || d.id), category: String(a.category || ""), author_name: String(a.author_name || ""),
      state: status === "published" ? "live" : status === "pending_review" ? "review" : status === "hidden" ? "hidden" : "draft",
      mode: a.publication_mode ?? "full", verification: a.verification ?? null, reviewed: a.review_status === "independently_reviewed", featured: a.is_featured === true, changed: false, mine: a.author_id === uid, words: null, origin: null, updated_at: serializeTimestamp(a.updated_at, ""),
    });
  }
  for (const d of copies.docs) {
    const c = d.data() as Stored, pub = out.get(d.id), publishedRev = live.docs.find((x) => x.id === d.id)?.get("published_rev");
    out.set(d.id, {
      id: d.id, title: c.title || "Untitled", slug: pub?.state === "live" ? pub.slug : c.slug, category: c.category, author_name: c.author_name, state: c.archived ? "archived" : pub?.state ?? "draft",
      mode: c.mode, verification: c.verification, reviewed: pub?.reviewed ?? false, featured: pub?.featured ?? false, changed: pub?.state === "live" && typeof publishedRev === "number" && c.rev > publishedRev, mine: !c.author_id || c.author_id === uid, words: c.words, origin: c.origin, updated_at: c.updated_at > (pub?.updated_at ?? "") ? c.updated_at : pub!.updated_at,
    });
  }
  return [...out.values()].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

const fromPublic = (a: ArticleRecord): ArticleFields => ({
  ...blank, title: a.title, slug: a.slug, summary: a.summary_short, body: a.publication_mode === "excerpt" ? "" : a.content_markdown, excerpt: a.publication_mode === "excerpt" ? a.content_markdown : "",
  cover_image_url: a.cover_image_url, cover_alt: a.cover_alt ?? "", cover_credit: a.cover_credit ?? "", author_name: a.author_name, category: a.category, tags: a.tags.filter((t) => t !== "Featured"), citations: a.citations ?? [],
  source_name: a.source_name, source_url: a.source_url, mode: a.publication_mode ?? "full", verification: a.verification ?? "unverified", reader_note: a.reader_note ?? "", khoji_ids: a.khoji_ids ?? [],
});

async function create(db: Firestore, founder: Founder, id: string, fields: ArticleFields, more: Partial<Stored>, note: string): Promise<Stored> {
  const at = now();
  const copy: Stored = { ...fields, id, rev: 1, author_id: founder.uid, origin: null, archived: false, created_at: at, updated_at: at, last_version_at: at, words: countWords(fields.body || fields.excerpt), versions: 0, public_updated_at: null, ...more };
  checkSize(copy);
  const version = versionOf(copy, "created", note, founder.uid);
  copy.versions = 1;
  const batch = db.batch();
  batch.create(refOf(db, id), copy);
  batch.create(refOf(db, id).collection("versions").doc(version.id), version.data);
  await batch.commit();
  return copy;
}

/** Turns a research file into an article draft. The file itself is not touched, and nothing is published. */
export function articleFromResearch(title: string, markdown: string, part: ArticleOrigin["part"]): { title: string; body: string } {
  const text = markdown.replace(/\r\n?/g, "\n").trim();
  if (part === "levels") {
    const levels = publicLevels(extractLevels(text)), names: Record<string, string> = { 1: "In brief", 2: "The story", 3: "The evidence", 5: "Questions to explore" };
    return { title, body: Object.entries(levels).filter(([, t]) => t).map(([n, t]) => `## ${names[n]}\n\n${(t as string).replace(/^(#{1,4}) /gm, (_, h: string) => `${"#".repeat(Math.min(6, Math.max(3, h.length + 1)))} `)}`).join("\n\n") };
  }
  // The file's own first heading becomes the article title instead of being repeated in the text.
  return { title, body: text.replace(/^# [^\n]*\n+/, "") };
}
export async function createArticle(db: Firestore, founder: Founder, input: { title?: string; from?: { id: string; part: ArticleOrigin["part"] }; import?: { title: string; body: string; summary?: string; khoji_ids?: string[] } }): Promise<Stored> {
  if (input.import) {
    const rawBody = input.import.body.replace(/\r\n?/g, "\n").replace(/\u0000/g, "").trim();
    const headingTitle = /^#\s+(.+)$/m.exec(rawBody)?.[1]?.replace(/[*_`]/g, "").trim();
    const title = (input.import.title || headingTitle || "Untitled article").trim().slice(0, 180);
    const body = rawBody.replace(/^#\s+[^\n]*\n+/, "").trim();
    const summary = (input.import.summary ?? "").trim().slice(0, 600);
    const khoji_ids = [...new Set((input.import.khoji_ids ?? []).map((x) => x.trim()).filter((x) => /^[A-Za-z0-9._-]{1,120}$/.test(x)))].slice(0, 24);
    if (!body) throw new Refused("The imported file has no text.");
    return create(db, founder, crypto.randomUUID(), { ...blank, title, slug: slugify(title), summary, body, khoji_ids }, {}, `Imported “${title}”`);
  }
  if (!input.from) {
    const title = (input.title ?? "").trim().slice(0, 180);
    // An article that was started and never written in is used again, so empty drafts do not pile up.
    const unused = title ? undefined : (await db.collection(FOUNDER_ARTICLES).where("title", "==", "").limit(20).get()).docs.map((d) => d.data() as Stored).find((c) => !c.archived && !c.origin && c.author_id === founder.uid && same(c, blank));
    return unused ?? create(db, founder, crypto.randomUUID(), { ...blank, title, slug: slugify(title) }, {}, "Started");
  }
  const { id, part } = input.from;
  const item = isId(id) ? (await db.collection(KHOJI_ITEMS).doc(`document--${id}`).get()).data() : undefined, markdown = item ? await readResearchText(db, id) : null;
  if (!item || !markdown) throw new Refused("That research file has no text.", 404);
  const name = String(item.data?.title || id), made = articleFromResearch(name, markdown, part);
  if (!made.body.trim()) throw new Refused("That research file has no reading levels. Use the complete text instead.");
  const relatedSnap = await db.collection(KHOJI_ITEMS).where("type", "==", "record").get().catch(() => null);
  const khojiIds = [...new Set((relatedSnap?.docs ?? []).map((d) => d.data()).filter((r) => r.data?.docId === id).flatMap((r) => [String(r.id), ...(typeof r.data?.sameAs === "string" && r.data.sameAs ? [r.data.sameAs] : [])]).filter((x) => /^[A-Za-z0-9._-]{1,120}$/.test(x)))].slice(0, 24);
  const { sourcesForArticle } = await import("./research");
  return create(db, founder, crypto.randomUUID(), { ...blank, ...made, slug: slugify(made.title), khoji_ids: khojiIds, citations: sanitizeCitationsList(await sourcesForArticle(db, id), 200) }, { origin: { id, title: name, part } }, `Started from the research file “${name}”`);
}

export type OpenArticle = {
  article: WorkingCopy & { words: number }; live: { slug: string; status: string; mode: string; published_at: string; changed: boolean; featured: boolean; reviewed: boolean; reviewed_by: string | null } | null;
  /** The author of a contributed article changed it after this copy was made. */
  changedElsewhere: string | null; versions: Version[];
};
const publicCopy = (s: Stored): WorkingCopy & { words: number } => { const { versions: _v, public_updated_at: _p, ...rest } = s; void _v; void _p; return { ...blank, ...rest }; };

async function load(db: Firestore, id: string): Promise<Stored> {
  const copy = isId(id) ? ((await refOf(db, id).get()).data() as Stored | undefined) : undefined;
  if (!copy) throw new Refused("This article was not found.", 404);
  return { ...copy, ...fieldsOf(copy) };
}
export async function openArticle(db: Firestore, founder: Founder, idOrSlug: string): Promise<OpenArticle> {
  let copy = isId(idOrSlug) ? ((await refOf(db, idOrSlug).get()).data() as Stored | undefined) : undefined;
  let pub = await getArticleBySlug(copy?.id ?? idOrSlug, true);
  if (!copy && pub) copy = (await refOf(db, pub.id).get()).data() as Stored | undefined;
  if (!copy) {
    if (!pub) throw new Refused("This article was not found.", 404);
    // First time the Founder opens an article written elsewhere: make a private copy of it. The live one is untouched.
    copy = await create(db, founder, pub.id, fromPublic(pub), { author_id: pub.author_id, created_at: pub.created_at, public_updated_at: pub.updated_at }, pub.status === "published" ? "Copied from the live article" : "Copied from the author’s draft");
    if (pub.status === "published" && !pub.published_rev) await db.collection("articles").doc(pub.id).set({ published_rev: 1 }, { merge: true });
    pub = await getArticleBySlug(pub.id, true);
  }
  const versions = await refOf(db, copy.id).collection("versions").orderBy("n", "desc").limit(100).select("n", "kind", "note", "at", "words", "title", "mode").get();
  return {
    article: publicCopy(copy),
    live: pub ? { slug: pub.slug, status: pub.status, mode: pub.publication_mode ?? "full", published_at: pub.created_at, changed: pub.status === "published" && copy.rev > (pub.published_rev ?? 0), featured: Boolean(pub.is_featured), reviewed: pub.review_status === "independently_reviewed", reviewed_by: pub.reviewed_by_name ?? null } : null,
    changedElsewhere: pub && copy.public_updated_at && pub.updated_at !== copy.public_updated_at ? pub.updated_at : null,
    versions: versions.docs.map((d) => ({ id: d.id, ...d.data() }) as Version),
  };
}

type SaveOptions = { rev: number; autosave?: boolean; note?: string; kind?: VersionKind };
/** Saves the working copy. A save made from an older state is refused, so two windows cannot overwrite each other. */
export async function saveArticle(db: Firestore, founder: Founder, id: string, fields: Partial<ArticleFields>, { rev, autosave = false, note = "", kind }: SaveOptions): Promise<{ rev: number; updated_at: string; words: number; versioned: boolean }> {
  if (!isId(id)) throw new Refused("This article was not found.", 404);
  const ref = refOf(db, id);
  const result = await db.runTransaction(async (t) => {
    const stored = (await t.get(ref)).data() as Stored | undefined;
    if (!stored) throw new Refused("This article was not found.", 404);
    if (stored.rev !== rev) throw new Refused("This article was changed in another window. Your text here has not been saved yet.", 409, { conflict: true, latest: { rev: stored.rev, updated_at: stored.updated_at } });
    const before = { ...stored, ...fieldsOf(stored) }, next: Stored = { ...before, ...fields, id };
    checkSize(next);
    const changed = !same(before, next), at = now();
    const due = !stored.last_version_at || Date.now() - Date.parse(stored.last_version_at) > AUTOSAVE_GAP;
    const versioned = kind !== undefined || !autosave || (changed && due);
    if (!changed && !versioned) return { rev: stored.rev, updated_at: stored.updated_at, words: stored.words, versioned: false };
    if (changed) { next.rev = stored.rev + 1; next.updated_at = at; next.words = countWords(next.body || next.excerpt); }
    if (versioned) {
      const version = versionOf(next, kind ?? (autosave ? "autosave" : "saved"), note, founder.uid);
      next.versions = stored.versions + 1; next.last_version_at = at;
      t.create(ref.collection("versions").doc(version.id), version.data);
    }
    t.set(ref, next);
    return { rev: next.rev, updated_at: next.updated_at, words: next.words, versioned };
  });
  if (autosave && result.versioned) await clearOldAutosaves(ref).catch(() => {});
  return result;
}

export async function readVersion(db: Firestore, id: string, versionId: string): Promise<ArticleFields> {
  const found = isId(id) && /^v\d{6}$/.test(versionId) ? (await refOf(db, id).collection("versions").doc(versionId).get()).data() : undefined;
  if (!found) throw new Refused("That version was not found.", 404);
  return fieldsOf(found.snapshot as ArticleFields);
}
/** Brings back an earlier version as the working copy. The current text is kept in the history first. */
export async function restoreVersion(db: Firestore, founder: Founder, id: string, versionId: string, rev: number) {
  const fields = await readVersion(db, id, versionId);
  const kept = await saveArticle(db, founder, id, {}, { rev, kind: "saved", note: "Kept before going back to an earlier version" });
  return saveArticle(db, founder, id, fields, { rev: kept.rev, kind: "restored", note: `Went back to version ${Number(versionId.slice(1))}` });
}

async function originState(db: Firestore, origin: ArticleOrigin | null): Promise<OriginState> {
  if (!origin) return null;
  const [item, corrections] = await Promise.all([db.collection(KHOJI_ITEMS).doc(`document--${origin.id}`).get(), db.collection(KHOJI_ITEMS).where("type", "==", "correction").get()]);
  return {
    status: String(item.data()?.status ?? "unknown"),
    corrections: corrections.docs.map((d) => d.data()).filter((c) => c.data?.docId === origin.id && c.status !== "resolved").map((c): OpenCorrection => ({ id: c.id, where: String(c.data.where ?? ""), severity: String(c.data.severity ?? ""), finding: String(c.data.finding ?? "") })),
  };
}
const refresh = () => { clearPublicKhojiCache(); return invalidatePublicContentCache("articles", "universal_search"); };
/** An independent review covers the text that was reviewed. It does not carry over to a changed text. */
function reviewKept(existing: ArticleRecord | null, copy: ArticleFields): boolean {
  return existing?.review_status === "independently_reviewed" && !hasSubstantiveArticleEdit(existing, { title: copy.title, summary_short: copy.summary, content_markdown: publicText(copy), source_name: copy.source_name || "LearnSikhi", source_url: copy.source_url, citations: copy.citations });
}
export async function checkArticle(db: Firestore, id: string): Promise<Check[]> {
  const copy = await load(db, id), existing = await getArticleBySlug(id, true);
  return publicationChecks({ ...copy, slug: copy.slug || slugify(copy.title) }, await originState(db, copy.origin), reviewKept(existing, copy));
}

export type Override = { confirmed: boolean; reason: string };
export async function publishArticle(db: Firestore, founder: Founder, id: string, rev: number, { confirmed, reason }: Override): Promise<{ slug: string; rev: number }> {
  const copy = await load(db, id);
  if (copy.rev !== rev) throw new Refused("This article was changed in another window. Look at the latest version before publishing.", 409, { conflict: true });
  if (copy.archived) throw new Refused("This article is archived. Restore it first.");
  const existing = await getArticleBySlug(id, true), reviewed = reviewKept(existing, copy);
  const slug = copy.slug || slugify(copy.title);
  const checks = publicationChecks({ ...copy, slug }, await originState(db, copy.origin), reviewed);
  if (checks.some((c) => c.level === "stop")) throw new Refused("The article is not ready to publish.", 422, { checks });
  if (checks.length && !confirmed) throw new Refused("Read the notes below, then confirm.", 409, { checks, needs: "confirmation" });
  if (needsReason(checks) && reason.trim().length < 10) throw new Refused("Write why you are publishing this now, in at least ten characters.", 409, { checks, needs: "reason" });

  const at = now(), text = publicText(copy);
  const changed = !existing || hasSubstantiveArticleEdit(existing, { title: copy.title, summary_short: copy.summary, content_markdown: text, source_name: copy.source_name || "LearnSikhi", source_url: copy.source_url, citations: copy.citations });
  const saved = await upsertArticleRecord({
    id, slug, title: copy.title, summary_short: copy.summary, content_markdown: text, cover_image_url: copy.cover_image_url, cover_alt: copy.cover_alt, cover_credit: copy.cover_credit,
    author_id: existing?.author_id ?? copy.author_id ?? founder.uid, author_name: copy.author_name || existing?.author_name || "LearnSikhi", source_name: copy.source_name || "LearnSikhi", source_url: copy.source_url, citations: copy.citations,
    current_revision_number: existing ? (existing.current_revision_number || 1) + (changed ? 1 : 0) : 1, category: copy.category || "Research", tags: existing?.is_featured ? ["Featured", ...copy.tags] : copy.tags, status: "published",
    publication_tier: existing?.publication_tier ?? (copy.origin || copy.citations.length ? "scholarly" : "community"), publication_mode: copy.mode, verification: copy.verification, reader_note: copy.reader_note || null, published_rev: copy.rev,
    review_status: reviewed ? "independently_reviewed" : "unreviewed", reviewed_by_uid: reviewed ? existing!.reviewed_by_uid : null, reviewed_by_name: reviewed ? existing!.reviewed_by_name : null, reviewed_at: reviewed ? existing!.reviewed_at : null, review_note: reviewed ? existing!.review_note : null,
    is_featured: existing?.is_featured ?? false, hidden_reason: null, hidden_by: null, hidden_at: null,
    khoji_ids: copy.khoji_ids ?? [], origin_doc_id: copy.origin?.id ?? existing?.origin_doc_id ?? null,
    // Lists are ordered by this date, so it is the day the article was first published, not the day it was started.
    created_at: existing && (existing.status === "published" || existing.published_rev) ? existing.created_at : at, updated_at: at,
  });
  if (!saved.ok) throw new Refused(saved.errorCode === "slug_taken" ? "Another article already uses this web address. Change it under Details." : "The article could not be published. Nothing was changed.", saved.errorCode === "slug_taken" ? 409 : 500);
  const overridden = needsReason(checks), names = { full: "the full article", excerpt: "selected excerpts", reference: "a reference only" };
  const version = versionOf(copy, "published", `Published ${names[copy.mode]}`, founder.uid, overridden ? { override: { reason: reason.trim(), checks, verification: copy.verification } } : {});
  const batch = db.batch();
  batch.set(refOf(db, id).collection("versions").doc(version.id), version.data);
  batch.update(refOf(db, id), { slug, versions: copy.versions + 1, last_version_at: at, public_updated_at: at });
  await batch.commit();
  await writeServerModerationLog({
    action: overridden ? "founder_publish_override" : "founder_publish", targetType: "article", targetId: id, moderatorUid: founder.uid, moderatorName: founder.name, moderatorRole: "founder", reversible: true,
    reason: overridden ? `${reason.trim()} [${checks.filter((c) => c.level === "override").map((c) => c.code).join(", ")}; shown as “${copy.verification === "sources_checked" ? "Sources checked by the editor" : "Not yet verified"}”]` : `Published ${names[copy.mode]}`,
  });
  await refresh();
  return { slug: saved.article.slug, rev: copy.rev };
}

async function takeDown(db: Firestore, founder: Founder, copy: Stored): Promise<boolean> {
  const existing = await getArticleBySlug(copy.id, true);
  if (!existing || existing.status !== "published") return false;
  const at = now(), result = await upsertArticleRecord({ ...existing, status: "draft", updated_at: at });
  if (!result.ok) throw new Refused("The article could not be taken down. It is still live.", 500);
  await refOf(db, copy.id).update({ public_updated_at: at });
  await writeServerModerationLog({ action: "founder_unpublish", targetType: "article", targetId: copy.id, reason: "Taken off the website by the Founder", moderatorUid: founder.uid, moderatorName: founder.name, moderatorRole: "founder", reversible: true });
  await refresh();
  return true;
}
/** Takes the article off the website. The text, its history and its comments are kept. */
export async function unpublishArticle(db: Firestore, founder: Founder, id: string): Promise<void> {
  const copy = await load(db, id);
  if (!(await takeDown(db, founder, copy))) throw new Refused("This article is not on the website.");
  await saveArticle(db, founder, id, {}, { rev: copy.rev, kind: "unpublished", note: "Taken off the website" });
}
export async function archiveArticle(db: Firestore, founder: Founder, id: string, archived: boolean): Promise<void> {
  const copy = await load(db, id);
  if (copy.archived === archived) return;
  if (archived) await takeDown(db, founder, copy);
  await saveArticle(db, founder, id, {}, { rev: copy.rev, kind: archived ? "archived" : "restored", note: archived ? "Moved to the archive" : "Brought back from the archive" });
  await refOf(db, id).update({ archived, updated_at: now() });
}
export async function featureArticle(id: string, on: boolean): Promise<void> {
  const existing = await getArticleBySlug(id, true);
  if (!existing || existing.status !== "published") throw new Refused("Publish the article before featuring it.");
  const result = await upsertArticleRecord({ ...existing, is_featured: on, tags: [...(on ? ["Featured"] : []), ...existing.tags.filter((t) => t !== "Featured")] });
  if (!result.ok) throw new Refused("That could not be changed. Try again.", 500);
  await refresh();
}
/** Loads the live text into the working copy, for when a contributor has changed their article since. */
export async function takeLiveText(db: Firestore, founder: Founder, id: string, rev: number) {
  const existing = await getArticleBySlug(id, true);
  if (!existing) throw new Refused("There is no live text to load.", 404);
  const kept = await saveArticle(db, founder, id, {}, { rev, kind: "saved", note: "Kept before loading the author’s newer text" });
  const result = await saveArticle(db, founder, id, fromPublic(existing), { rev: kept.rev, kind: "restored", note: "Loaded the author’s newer text" });
  await refOf(db, id).update({ public_updated_at: existing.updated_at });
  await db.collection("articles").doc(id).set({ published_rev: result.rev }, { merge: true });
  return result;
}
