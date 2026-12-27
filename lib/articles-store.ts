import { RECYCLE_COLLECTION, articleRecycleEntry } from "@/lib/recycle-bin";
import { Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  serializeTimestamp,
} from "@/lib/firebase/admin";
import {
  addCacheEpochBumpToBatch,
  clearLocalPublicContentCache,
  invalidatePublicContentCache,
} from "@/lib/public-content-cache";
import {
  sanitizeCitationsList,
  type StructuredCitation,
} from "@/lib/citations";
import type { PublicationMode, Verification } from "@/lib/founder/article-types";

export type ArticleStatus = "draft" | "pending_review" | "published" | "hidden";
export type PublicationTier = "community" | "scholarly";
export type EditorialReviewStatus =
  | "unreviewed"
  | "pending_review"
  | "independently_reviewed";

export interface ArticleRecord {
  id: string;
  slug: string;
  title: string;
  summary_short: string;
  content_markdown: string;
  cover_image_url: string | null;
  author_id: string | null;
  author_name: string;
  source_name: string;
  source_url: string | null;
  citations?: StructuredCitation[];
  current_revision_number?: number;
  category: string;
  tags: string[];
  status: ArticleStatus;
  publication_tier?: PublicationTier;
  review_status?: EditorialReviewStatus;
  reviewed_by_uid?: string | null;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  review_note?: string | null;
  is_featured?: boolean;
  hidden_reason?: string | null;
  hidden_by?: string | null;
  hidden_at?: string | null;
  created_at: string;
  updated_at: string;
  edited_at?: string | null;
  /** How much of the article is public. Only the public part is ever stored in this record. */
  publication_mode?: PublicationMode;
  /** Set by the Founder when publishing. Never set automatically. Null for community articles. */
  verification?: Verification | null;
  reader_note?: string | null;
  cover_alt?: string | null;
  cover_credit?: string | null;
  /** Which saved state of the Founder's private working copy is live. */
  published_rev?: number | null;
}

export interface ApprovedSourceRecord {
  id: string;
  name: string;
  domain: string;
  url: string;
  rss_url: string | null;
  description: string;
  category: string;
  is_active: boolean;
  created_at: string;
}

/**
 * The websites that ship with LearnSikhi. An entry set to inactive is off the site, and the Founder can put it back in
 * Admin. Bunga Azaadi and Manglacharan were taken off at the Founder’s request on 26 December 2026.
 */
export const DEFAULT_APPROVED_SOURCES: ApprovedSourceRecord[] = [
  {
    id: "src-bunga-azaadi",
    name: "Bunga Azaadi",
    domain: "bungaazaadi.com",
    url: "https://bungaazaadi.com",
    rss_url: "https://bungaazaadi.com/feed",
    description:
      "In-depth Sikh political philosophy, sovereignty, colonial history, and Panthic discourse.",
    category: "Sikh Philosophy & Sovereignty",
    is_active: false,
    created_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "src-manglacharan",
    name: "Manglacharan",
    domain: "manglacharan.com",
    url: "https://www.manglacharan.com",
    rss_url: "https://www.manglacharan.com/feeds/posts/default?alt=rss",
    description:
      "Translations and scholarly commentary on classical Braj and Gurmukhi Sikh Granths.",
    category: "Classical Granth Translations",
    is_active: false,
    created_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "src-study-sikhi",
    name: "Study Sikhi",
    domain: "studysikhi.com",
    url: "https://studysikhi.com",
    rss_url: null,
    description:
      "Structured Gurmat study guides, Sikh history timelines, and educational curricula.",
    category: "Sikhi Education",
    is_active: true,
    created_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "src-sikh-education-council",
    name: "Sikh Education Council",
    domain: "sikheducationcouncil.org",
    url: "https://sikheducationcouncil.org",
    rss_url: null,
    description:
      "Dedicated academic and educational initiatives advancing authentic Sikh learning.",
    category: "Academic Education",
    is_active: true,
    created_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "src-discover-sikhi",
    name: "Discover Sikhi",
    domain: "discoversikhi.com",
    url: "https://www.discoversikhi.com",
    rss_url: "https://www.discoversikhi.com/feed",
    description:
      "Accessible, well-researched resources introducing Gurbani, Gurdwara heritage, and Sikh history.",
    category: "Foundational & Heritage Study",
    is_active: true,
    created_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "src-wso",
    name: "World Sikh Organization (WSO)",
    domain: "worldsikh.org",
    url: "https://www.worldsikh.org",
    rss_url: null,
    description:
      "Human rights, Sikh civic advocacy, community education, and global Sangat initiatives.",
    category: "Global Sangat & Advocacy",
    is_active: true,
    created_at: "2026-01-01T00:00:00.000Z",
  },
];

export interface ArticleRevisionRecord {
  id: string;
  revision_number: number;
  title: string;
  summary_short: string;
  source_name: string;
  source_url: string | null;
  citations_count: number;
  author_id: string | null;
  author_name: string;
  created_at: string;
}

export function hasSubstantiveArticleEdit(
  existing: Pick<
    ArticleRecord,
    | "title"
    | "summary_short"
    | "content_markdown"
    | "source_name"
    | "source_url"
    | "citations"
  >,
  next: Pick<
    ArticleRecord,
    | "title"
    | "summary_short"
    | "content_markdown"
    | "source_name"
    | "source_url"
    | "citations"
  >
): boolean {
  const prevCits = JSON.stringify(existing.citations || []);
  const nextCits = JSON.stringify(next.citations || []);
  return (
    existing.title.trim() !== next.title.trim() ||
    existing.summary_short.trim() !== next.summary_short.trim() ||
    existing.content_markdown.trim() !== next.content_markdown.trim() ||
    existing.source_name.trim() !== next.source_name.trim() ||
    (existing.source_url || "").trim() !== (next.source_url || "").trim() ||
    prevCits !== nextCits
  );
}

export function slugifyArticleTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 68);
  return base || `article-${Date.now()}`;
}

export function isDisallowedInstitutionalDomain(domainOrHost: string): boolean {
  const clean = normalizeDomain(domainOrHost).replace(/\.+$/, "");
  return /(?:^|\.)sgpc\.(?:net|org)$/i.test(clean);
}

export function normalizeDomain(rawUrlOrDomain: string): string {
  const trimmed = rawUrlOrDomain.trim().toLowerCase();
  if (!trimmed) return "";
  try {
    const withProto = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    return new URL(withProto).hostname.replace(/^www\./, "");
  } catch {
    return (
      trimmed.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0] ||
      ""
    );
  }
}

function docToArticle(
  id: string,
  data: Record<string, unknown>
): ArticleRecord {
  const statusRaw = String(data.status || "published");
  const status: ArticleStatus =
    statusRaw === "draft" ||
    statusRaw === "pending_review" ||
    statusRaw === "hidden"
      ? statusRaw
      : "published";
  const tierRaw = String(data.publication_tier || "community");
  const publication_tier: PublicationTier =
    tierRaw === "scholarly" ? "scholarly" : "community";
  const revRaw = String(data.review_status || "");
  const review_status: EditorialReviewStatus =
    revRaw === "independently_reviewed"
      ? "independently_reviewed"
      : revRaw === "pending_review" || status === "pending_review"
        ? "pending_review"
        : "unreviewed";
  const tags = Array.isArray(data.tags) ? data.tags.map(String) : [];

  return {
    id: String(data.id || id),
    slug: String(data.slug || id),
    title: String(data.title || "Untitled"),
    summary_short: String(data.summary_short || ""),
    content_markdown: String(data.content_markdown || ""),
    cover_image_url:
      typeof data.cover_image_url === "string" ? data.cover_image_url : null,
    author_id: typeof data.author_id === "string" ? data.author_id : null,
    author_name: String(data.author_name || "Sangat Contributor"),
    source_name: String(data.source_name || "SikhStacks Original"),
    source_url: typeof data.source_url === "string" ? data.source_url : null,
    citations: sanitizeCitationsList(data.citations, 200),
    current_revision_number:
      Number.isInteger(Number(data.current_revision_number)) &&
      Number(data.current_revision_number) >= 1
        ? Number(data.current_revision_number)
        : 1,
    category: String(data.category || "Research & Essay"),
    tags,
    status,
    publication_tier,
    review_status,
    reviewed_by_uid:
      typeof data.reviewed_by_uid === "string" ? data.reviewed_by_uid : null,
    reviewed_by_name:
      typeof data.reviewed_by_name === "string" ? data.reviewed_by_name : null,
    reviewed_at: data.reviewed_at ? serializeTimestamp(data.reviewed_at) : null,
    review_note: typeof data.review_note === "string" ? data.review_note : null,
    is_featured: data.is_featured === true || tags.includes("Featured"),
    hidden_reason:
      typeof data.hidden_reason === "string" ? data.hidden_reason : null,
    hidden_by: typeof data.hidden_by === "string" ? data.hidden_by : null,
    hidden_at: data.hidden_at ? serializeTimestamp(data.hidden_at) : null,
    created_at: serializeTimestamp(data.created_at),
    updated_at: serializeTimestamp(data.updated_at || data.created_at),
    edited_at: data.edited_at ? serializeTimestamp(data.edited_at) : null,
    publication_mode: data.publication_mode === "excerpt" || data.publication_mode === "reference" ? data.publication_mode : "full",
    verification: data.verification === "unverified" || data.verification === "sources_checked" ? data.verification : null,
    reader_note: typeof data.reader_note === "string" ? data.reader_note : null,
    cover_alt: typeof data.cover_alt === "string" ? data.cover_alt : null,
    cover_credit: typeof data.cover_credit === "string" ? data.cover_credit : null,
    published_rev: typeof data.published_rev === "number" ? data.published_rev : null,
  };
}

function docToSource(
  id: string,
  data: Record<string, unknown>
): ApprovedSourceRecord {
  return {
    id: String(data.id || id),
    name: String(data.name || ""),
    domain: String(data.domain || ""),
    url: String(data.url || ""),
    rss_url: typeof data.rss_url === "string" ? data.rss_url : null,
    description: String(data.description || ""),
    category: String(data.category || "Sikh Scholarship"),
    is_active: data.is_active !== false,
    created_at: serializeTimestamp(data.created_at),
  };
}

/* ============================================================================
   ARTICLES CRUD (Cloud Firestore `articles` + `article_slugs`)
============================================================================ */

export async function listArticles(options?: {
  includeAllStatuses?: boolean;
  status?: ArticleStatus;
  authorId?: string | null;
  limit?: number;
  cursor?: string | null;
}): Promise<{
  articles: ArticleRecord[];
  backend: "firestore";
  nextCursor: string | null;
  hasMore: boolean;
}> {
  const { db } = getSafeAdminDb();
  if (!db) {
    return { articles: [], backend: "firestore", nextCursor: null, hasMore: false };
  }

  const pageSize = Math.min(
    100,
    Math.max(1, Math.floor(Number(options?.limit) || 50))
  );
  const cursorId = (options?.cursor || "").trim();

  try {
    let query: FirebaseFirestore.Query = db.collection("articles");

    if (options?.authorId) {
      query = query
        .where("author_id", "==", options.authorId)
        .orderBy("created_at", "desc");
    } else if (options?.status) {
      query = query
        .where("status", "==", options.status)
        .orderBy("created_at", "desc");
    } else if (!options?.includeAllStatuses) {
      query = query
        .where("status", "==", "published")
        .orderBy("created_at", "desc");
    } else {
      query = query.orderBy("created_at", "desc");
    }

    if (cursorId) {
      const cursorSnap = await db.collection("articles").doc(cursorId).get();
      if (cursorSnap.exists) {
        query = query.startAfter(cursorSnap);
      }
    }

    const snap = await query.limit(pageSize + 1).get();
    const hasMore = snap.docs.length > pageSize;
    const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    const nextCursor =
      hasMore && pageDocs.length > 0 ? pageDocs[pageDocs.length - 1].id : null;

    let articles = pageDocs.map((doc) =>
      docToArticle(doc.id, doc.data() as Record<string, unknown>)
    );

    if (options?.authorId) {
      if (options.status) {
        articles = articles.filter((a) => a.status === options.status);
      } else if (!options.includeAllStatuses) {
        articles = articles.filter((a) => a.status === "published");
      }
    }

    return { articles, backend: "firestore", nextCursor, hasMore };
  } catch {
    // Fallback bounded scan if composite index is still building
    try {
      const snap = await db.collection("articles").limit(200).get();
      const sorted = snap.docs
        .map((doc) =>
          docToArticle(doc.id, doc.data() as Record<string, unknown>)
        )
        .filter((a) => {
          if (options?.status && a.status !== options.status) return false;
          if (
            !options?.status &&
            !options?.includeAllStatuses &&
            a.status !== "published"
          ) {
            return false;
          }
          if (options?.authorId && a.author_id !== options.authorId) {
            return false;
          }
          return true;
        })
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

      const startIdx = cursorId
        ? Math.max(0, sorted.findIndex((a) => a.id === cursorId) + 1)
        : 0;
      const slice = sorted.slice(startIdx, startIdx + pageSize + 1);
      const hasMore = slice.length > pageSize;
      const articles = hasMore ? slice.slice(0, pageSize) : slice;
      const nextCursor =
        hasMore && articles.length > 0 ? articles[articles.length - 1].id : null;

      return { articles, backend: "firestore", nextCursor, hasMore };
    } catch {
      return { articles: [], backend: "firestore", nextCursor: null, hasMore: false };
    }
  }
}

export async function getArticleBySlug(
  slugOrId: string,
  includeDrafts = false
): Promise<ArticleRecord | null> {
  const clean = decodeURIComponent(slugOrId).trim();
  if (!clean) return null;

  const { db } = getSafeAdminDb();
  if (!db) return null;

  try {
    // 1. Direct document ID lookup
    const byId = await db.collection("articles").doc(clean).get();
    if (byId.exists) {
      const record = docToArticle(
        byId.id,
        byId.data() as Record<string, unknown>
      );
      if (includeDrafts || record.status === "published") return record;
      return null;
    }

    // 2. O(1) lookup via article_slugs/{slug}
    const slugDoc = await db.collection("article_slugs").doc(clean).get();
    if (slugDoc.exists) {
      const articleId = String(slugDoc.data()?.article_id || "");
      if (articleId) {
        const artSnap = await db.collection("articles").doc(articleId).get();
        if (artSnap.exists) {
          const record = docToArticle(
            artSnap.id,
            artSnap.data() as Record<string, unknown>
          );
          if (includeDrafts || record.status === "published") return record;
          return null;
        }
      }
    }

    // 3. Query by slug field fallback
    const bySlug = await db
      .collection("articles")
      .where("slug", "==", clean)
      .limit(1)
      .get();
    if (!bySlug.empty) {
      const first = bySlug.docs[0];
      const record = docToArticle(
        first.id,
        first.data() as Record<string, unknown>
      );
      if (includeDrafts || record.status === "published") return record;
    }
  } catch {
    // ignore read error
  }

  return null;
}

export async function upsertArticleRecord(article: ArticleRecord): Promise<{
  ok: boolean;
  article: ArticleRecord;
  backend: "firestore";
  error?: string;
  /** Machine-readable failure reason (currently only `slug_taken`). */
  errorCode?: "slug_taken";
}> {
  const { db, error } = getSafeAdminDb();
  if (!db) {
    return {
      ok: false,
      article,
      backend: "firestore",
      error: error || "Firestore is not configured.",
    };
  }

  try {
    const docRef = db.collection("articles").doc(article.id);
    const slugRef = db.collection("article_slugs").doc(article.slug);
    const createdTs = Timestamp.fromDate(
      new Date(article.created_at || Date.now())
    );
    const updatedTs = Timestamp.fromDate(
      new Date(article.updated_at || Date.now())
    );

    const revNumber =
      Number.isInteger(Number(article.current_revision_number)) &&
      Number(article.current_revision_number) >= 1
        ? Number(article.current_revision_number)
        : 1;
    const safeCitations = sanitizeCitationsList(article.citations, 200);

    // Slug ownership: a slug may only ever point at ONE article. Without this
    // check, saving a new article with a victim's slug silently re-pointed
    // `article_slugs/{slug}` at the attacker's article (slug hijack).
    const existingSlugSnap = await slugRef.get();
    let slugIsFree = !existingSlugSnap.exists;
    if (existingSlugSnap.exists) {
      const ownerId = String(existingSlugSnap.data()?.article_id || "");
      if (ownerId === article.id) {
        slugIsFree = false; // our own slug: normal update path below
      } else {
        const ownerDoc = ownerId
          ? await db.collection("articles").doc(ownerId).get()
          : null;
        if (ownerDoc && ownerDoc.exists) {
          return {
            ok: false,
            article,
            backend: "firestore",
            error: "Article slug is already in use.",
            errorCode: "slug_taken",
          };
        }
        // Stale slug pointing at a deleted article: safe to reclaim.
      }
    }

    const batch = db.batch();
    batch.set(
      docRef,
      {
        id: article.id,
        slug: article.slug,
        title: article.title,
        summary_short: article.summary_short,
        content_markdown: article.content_markdown,
        cover_image_url: article.cover_image_url,
        author_id: article.author_id,
        author_ref: article.author_id
          ? db.collection("profiles").doc(article.author_id)
          : null,
        author_name: article.author_name,
        source_name: article.source_name,
        source_url: article.source_url,
        citations: safeCitations,
        current_revision_number: revNumber,
        category: article.category,
        tags: article.tags,
        status: article.status,
        publication_tier: article.publication_tier || "community",
        review_status:
          article.review_status ||
          (article.status === "pending_review" ? "pending_review" : "unreviewed"),
        reviewed_by_uid: article.reviewed_by_uid ?? null,
        reviewed_by_name: article.reviewed_by_name ?? null,
        reviewed_at: article.reviewed_at
          ? Timestamp.fromDate(new Date(article.reviewed_at))
          : null,
        review_note: article.review_note ?? null,
        is_featured: Boolean(article.is_featured),
        hidden_reason: article.hidden_reason ?? null,
        hidden_by: article.hidden_by ?? null,
        hidden_at: article.hidden_at
          ? Timestamp.fromDate(new Date(article.hidden_at))
          : null,
        created_at: createdTs,
        updated_at: updatedTs,
        ...Object.fromEntries((["publication_mode", "verification", "reader_note", "cover_alt", "cover_credit", "published_rev"] as const).filter((k) => article[k] !== undefined).map((k) => [k, article[k]])),
      },
      { merge: true }
    );
    const slugPayload = {
      slug: article.slug,
      article_id: article.id,
      article_ref: docRef,
    };
    if (slugIsFree) {
      // create() fails atomically if another request claimed the slug meanwhile.
      batch.create(slugRef, slugPayload);
    } else {
      batch.set(slugRef, slugPayload, { merge: true });
    }
    // Lightweight revision snapshot (preserves original authorship & citation trail)
    batch.set(
      docRef.collection("revisions").doc(`rev_${revNumber}`),
      {
        id: `rev_${revNumber}`,
        revision_number: revNumber,
        title: article.title,
        summary_short: article.summary_short,
        content_markdown: article.content_markdown,
        source_name: article.source_name,
        source_url: article.source_url,
        citations: safeCitations,
        citations_count: safeCitations.length,
        author_id: article.author_id,
        author_name: article.author_name,
        created_at: updatedTs,
      },
      { merge: true }
    );
    addCacheEpochBumpToBatch(db, batch, "articles", "comments_counts");
    await batch.commit();

    clearLocalPublicContentCache("articles", "comments_counts");
    return {
      ok: true,
      article: {
        ...article,
        citations: safeCitations,
        current_revision_number: revNumber,
      },
      backend: "firestore",
    };
  } catch (err) {
    const code = (err as { code?: unknown } | null)?.code;
    if (code === 6 || code === "already-exists") {
      return {
        ok: false,
        article,
        backend: "firestore",
        error: "Article slug is already in use.",
        errorCode: "slug_taken",
      };
    }
    return {
      ok: false,
      article,
      backend: "firestore",
      error: err instanceof Error ? err.message : "Failed to save article.",
    };
  }
}

export async function listArticleRevisions(
  articleId: string,
  maxItems = 15
): Promise<ArticleRevisionRecord[]> {
  const { db } = getSafeAdminDb();
  if (!db || !articleId) return [];
  try {
    const snap = await db
      .collection("articles")
      .doc(articleId)
      .collection("revisions")
      .orderBy("revision_number", "desc")
      .limit(Math.min(30, Math.max(1, maxItems)))
      .get();
    return snap.docs.map((d) => {
      const data = (d.data() || {}) as Record<string, unknown>;
      return {
        id: d.id,
        revision_number: Number(data.revision_number || 1),
        title: String(data.title || "Untitled"),
        summary_short: String(data.summary_short || ""),
        source_name: String(data.source_name || "SikhStacks Original"),
        source_url: typeof data.source_url === "string" ? data.source_url : null,
        citations_count: Number(data.citations_count || 0),
        author_id: typeof data.author_id === "string" ? data.author_id : null,
        author_name: String(data.author_name || "Sangat Contributor"),
        created_at: serializeTimestamp(data.created_at),
      };
    });
  } catch {
    return [];
  }
}

export async function updateArticleFieldsByAuthor(params: {
  id: string;
  requesterUid: string | null;
  isAdmin: boolean;
  patch: {
    title: string;
    summary_short: string;
    content_markdown: string;
    cover_image_url: string | null;
    source_name: string;
    source_url: string | null;
    category: string;
    tags: string[];
  };
}): Promise<{
  ok: boolean;
  status?: number;
  article?: ArticleRecord;
  error?: string;
}> {
  const { db, error } = getSafeAdminDb();
  if (!db) {
    return {
      ok: false,
      status: 500,
      error: error || "Firestore is not configured.",
    };
  }

  try {
    const docRef = db.collection("articles").doc(params.id);
    const snap = await docRef.get();
    if (!snap.exists) {
      return { ok: false, status: 404, error: "Article not found." };
    }

    const existing = docToArticle(
      snap.id,
      snap.data() as Record<string, unknown>
    );
    const matchesAuthor =
      Boolean(params.requesterUid) &&
      Boolean(existing.author_id) &&
      existing.author_id === params.requesterUid;

    if (!matchesAuthor && !params.isAdmin) {
      return {
        ok: false,
        status: 403,
        error: "Only the original author can edit this article.",
      };
    }

    const nowDate = new Date();
    const nowIso = nowDate.toISOString();
    const nowTs = Timestamp.fromDate(nowDate);
    const substantiveChange = hasSubstantiveArticleEdit(existing, params.patch);
    const shouldInvalidateReview =
      existing.review_status === "independently_reviewed" && substantiveChange;

    const batch = db.batch();
    batch.set(
      docRef,
      {
        title: params.patch.title,
        summary_short: params.patch.summary_short,
        content_markdown: params.patch.content_markdown,
        cover_image_url: params.patch.cover_image_url,
        source_name: params.patch.source_name,
        source_url: params.patch.source_url,
        category: params.patch.category,
        tags: params.patch.tags,
        ...(shouldInvalidateReview
          ? {
              review_status: "unreviewed",
              reviewed_by_uid: null,
              reviewed_by_name: null,
              reviewed_at: null,
              review_note:
                "Previous independent review invalidated after substantive edit.",
            }
          : {}),
        updated_at: nowTs,
        edited_at: nowTs,
      },
      { merge: true }
    );
    addCacheEpochBumpToBatch(db, batch, "articles", "comments_counts");
    await batch.commit();

    const updatedArticle: ArticleRecord = {
      ...existing,
      ...params.patch,
      ...(shouldInvalidateReview
        ? {
            review_status: "unreviewed" as const,
            reviewed_by_uid: null,
            reviewed_by_name: null,
            reviewed_at: null,
            review_note:
              "Previous independent review invalidated after substantive edit.",
          }
        : {}),
      updated_at: nowIso,
      edited_at: nowIso,
    };

    clearLocalPublicContentCache("articles", "comments_counts");
    return { ok: true, status: 200, article: updatedArticle };
  } catch (err) {
    return {
      ok: false,
      status: 500,
      error: err instanceof Error ? err.message : "Could not update article.",
    };
  }
}

export async function deleteArticleBySlugOrId(
  slugOrId: string,
  deletedBy?: string
): Promise<{ ok: boolean; error?: string }> {
  const clean = decodeURIComponent(slugOrId).trim();
  const { db, error } = getSafeAdminDb();
  if (!db) return { ok: false, error: error || "Firestore not configured" };

  try {
    const found = await getArticleBySlug(clean, true);
    if (!found) {
      return { ok: true };
    }
    // Soft delete: the full document is kept in the Founder recycle bin
    // (restorable) and removed from public collections in one atomic batch.
    const entry = articleRecycleEntry(
      found as unknown as { id: string; slug?: string; title?: string } & Record<string, unknown>,
      deletedBy || "unknown"
    );
    const batch = db.batch();
    batch.set(db.collection(RECYCLE_COLLECTION).doc(entry.id), entry);
    batch.delete(db.collection("articles").doc(found.id));
    if (found.slug) {
      batch.delete(db.collection("article_slugs").doc(found.slug));
    }
    addCacheEpochBumpToBatch(db, batch, "articles", "comments_counts");
    await batch.commit();
    clearLocalPublicContentCache("articles", "comments_counts");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Delete failed",
    };
  }
}

export async function wipeAllArticlesAndFeeds(): Promise<{
  ok: boolean;
  cleared: string[];
}> {
  const { db } = getSafeAdminDb();
  const cleared: string[] = [];
  if (!db) return { ok: false, cleared };

  for (const colName of ["articles", "article_slugs", "sangat_blogs"]) {
    try {
      const snap = await db.collection(colName).get();
      if (!snap.empty) {
        for (let i = 0; i < snap.docs.length; i += 450) {
          const batch = db.batch();
          snap.docs.slice(i, i + 450).forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      }
      cleared.push(colName);
    } catch {
      // ignore missing collections
    }
  }

  return { ok: true, cleared };
}

/* ============================================================================
   APPROVED SIKH SOURCES WHITELIST (Cloud Firestore `approved_sources`)
============================================================================ */

const isAllowedSource = (s: ApprovedSourceRecord) =>
  !isDisallowedInstitutionalDomain(s.domain) && !isDisallowedInstitutionalDomain(s.url) && (!s.rss_url || !isDisallowedInstitutionalDomain(s.rss_url));

/** Every outside website, on or off the site. A saved entry always wins over the built-in one with the same id. */
export async function listAllSources(): Promise<{ sources: ApprovedSourceRecord[]; backend: "approved_sources_collection" | "default" | "unavailable" }> {
  const { db } = getSafeAdminDb();
  if (!db) return { sources: DEFAULT_APPROVED_SOURCES, backend: "default" };
  try {
    const saved = (await db.collection("approved_sources").get()).docs.map((doc) => docToSource(doc.id, doc.data() as Record<string, unknown>)), ids = new Set(saved.map((s) => s.id));
    const sources = [...saved, ...DEFAULT_APPROVED_SOURCES.filter((s) => !ids.has(s.id))].filter(isAllowedSource).sort((x, y) => x.name.localeCompare(y.name));
    return { sources, backend: saved.length ? "approved_sources_collection" : "default" };
  } catch {
    // Without the saved list we cannot tell what was removed, so nothing is shown and nothing removed comes back.
    return { sources: [], backend: "unavailable" };
  }
}

export async function listApprovedSources() {
  const { sources, backend } = await listAllSources();
  return { sources: sources.filter((s) => s.is_active), backend };
}

export async function saveApprovedSource(
  source: ApprovedSourceRecord
): Promise<{ ok: boolean; source: ApprovedSourceRecord; error?: string }> {
  if (isDisallowedInstitutionalDomain(source.domain) || isDisallowedInstitutionalDomain(source.url) ||
      (source.rss_url && isDisallowedInstitutionalDomain(source.rss_url))) {
    return {
      ok: false,
      source,
      error: "Institutional authority domains (such as sgpc.net) are disabled on Learn Sikhi.",
    };
  }
  const { db, error } = getSafeAdminDb();
  if (!db) {
    return { ok: false, source, error: error || "Firestore not configured" };
  }

  try {
    const batch = db.batch();
    batch.set(
      db.collection("approved_sources").doc(source.id),
      {
        ...source,
        created_at: Timestamp.fromDate(
          new Date(source.created_at || Date.now())
        ),
      },
      { merge: true }
    );
    addCacheEpochBumpToBatch(db, batch, "sources");
    await batch.commit();
    clearLocalPublicContentCache("sources");
    return { ok: true, source };
  } catch (err) {
    return {
      ok: false,
      source,
      error: err instanceof Error ? err.message : "Failed to save source",
    };
  }
}

/** Takes a website off the site, or puts it back. The entry itself is kept, so a removal can always be undone. */
export async function setSourceActive(idOrDomain: string, active: boolean): Promise<{ ok: boolean; missing?: boolean; error?: string }> {
  const { db, error } = getSafeAdminDb();
  if (!db) return { ok: false, error: error || "Firestore not configured" };
  try {
    const { sources, backend } = await listAllSources();
    if (backend === "unavailable") return { ok: false, error: "The list could not be read. Try again in a moment." };
    const wanted = idOrDomain.trim(), found = sources.filter((s) => s.id === wanted || s.domain === wanted.toLowerCase());
    if (!found.length) return { ok: false, missing: true, error: "That website is not in the list." };
    const batch = db.batch();
    for (const s of found) batch.set(db.collection("approved_sources").doc(s.id), { ...s, is_active: active, created_at: Timestamp.fromDate(new Date(s.created_at || Date.now())) }, { merge: true });
    addCacheEpochBumpToBatch(db, batch, "sources");
    await batch.commit();
    clearLocalPublicContentCache("sources");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "The change could not be saved." };
  }
}
