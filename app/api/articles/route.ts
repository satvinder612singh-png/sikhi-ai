import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import crypto from "node:crypto";
import {
  deleteArticleBySlugOrId,
  getArticleBySlug,
  hasSubstantiveArticleEdit,
  listArticles,
  slugifyArticleTitle,
  updateArticleFieldsByAuthor,
  upsertArticleRecord,
  verifyFounderAdminHeader,
  wipeAllArticlesAndFeeds,
  type ArticleRecord,
  type ArticleStatus,
  type EditorialReviewStatus,
  type PublicationTier,
} from "@/lib/articles-store";
import {
  getVerifiedSessionUser,
  getVerifiedUserWithRole,
  writeServerModerationLog,
} from "@/lib/firebase/admin";
import { checkUserPostingAllowed } from "@/lib/firebase/moderation-guard";
import {
  getEpochValidatedPublicCache,
  invalidatePublicContentCache,
  setEpochValidatedPublicCache,
} from "@/lib/public-content-cache";
import { sanitizeCitationsList } from "@/lib/citations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const statusParam = searchParams.get("status") as ArticleStatus | "all" | null;
  const authorId = searchParams.get("authorId");
  const limitParam = searchParams.get("limit");
  const cursorParam = searchParams.get("cursor");
  const auth = await getVerifiedUserWithRole(req);
  const currentUser = auth.user;
  const isAdmin = auth.isAdmin || verifyFounderAdminHeader(req);
  const canReviewEditorial = auth.canReviewEditorial || isAdmin;
  const isOwnAuthorQuery = Boolean(
    authorId && currentUser && currentUser.id === authorId
  );

  const canViewNonPublished = canReviewEditorial || isOwnAuthorQuery;
  const includeAllStatuses = statusParam === "all" && canViewNonPublished;
  const statusFilter: ArticleStatus | undefined =
    statusParam === "draft" ||
    statusParam === "pending_review" ||
    statusParam === "published" ||
    statusParam === "hidden"
      ? statusParam
      : undefined;

  // Non-reviewers querying without matching authenticated authorId only see published articles
  const safeStatus: ArticleStatus | undefined = !canViewNonPublished
    ? "published"
    : statusFilter;

  const isPublicPublishedQuery =
    !currentUser &&
    !isAdmin &&
    !authorId &&
    (!statusParam || statusParam === "published");
  const pageLimit = limitParam ? Number(limitParam) : 50;
  const cacheKey = `published:${pageLimit}:${cursorParam || "start"}`;

  let cacheEpoch: number | null = null;
  if (isPublicPublishedQuery) {
    const { hit, epoch } = await getEpochValidatedPublicCache<{
      ok: true;
      backend: "firestore";
      count: number;
      articles: ArticleRecord[];
      nextCursor: string | null;
      hasMore: boolean;
    }>("articles", cacheKey);
    cacheEpoch = epoch;
    if (hit) {
      return NextResponse.json(hit, {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      });
    }
  }

  const { articles, backend, nextCursor, hasMore } = await listArticles({
    includeAllStatuses,
    status: safeStatus,
    authorId: authorId || undefined,
    limit: pageLimit,
    cursor: cursorParam,
  });

  const payload = {
    ok: true as const,
    backend,
    count: articles.length,
    articles,
    nextCursor,
    hasMore,
  };

  if (isPublicPublishedQuery) {
    setEpochValidatedPublicCache("articles", cacheKey, payload, cacheEpoch, 60_000);
  }

  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": isPublicPublishedQuery
        ? "no-store, max-age=0"
        : "private, no-store, no-cache, must-revalidate",
    },
  });
}

export async function POST(req: Request) {
  const auth = await getVerifiedUserWithRole(req);
  const currentUser = auth.user;
  const isHeaderAdmin = verifyFounderAdminHeader(req);
  const isAdmin = auth.isAdmin || isHeaderAdmin;
  if (!currentUser && !isHeaderAdmin) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required to publish on SikhStacks." },
      { status: 401 }
    );
  }

  if (currentUser && !isAdmin) {
    const sanction = await checkUserPostingAllowed(currentUser.id);
    if (!sanction.allowed) {
      return NextResponse.json(
        { ok: false, error: sanction.reason || "Account restricted from publishing." },
        { status: 403 }
      );
    }
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400 }
    );
  }

  const title = String(body.title || "").trim();
  const summaryShort = String(body.summary_short || "").trim();
  const contentMarkdown = String(body.content_markdown || "").trim();

  if (!title || !summaryShort || !contentMarkdown) {
    return NextResponse.json(
      {
        ok: false,
        error: "Title, short summary (2–4 lines), and article content are required.",
      },
      { status: 400 }
    );
  }

  const requestedStatus = String(body.status || "draft") as ArticleStatus;
  let finalStatus: ArticleStatus =
    requestedStatus === "draft" ||
    requestedStatus === "pending_review" ||
    requestedStatus === "published"
      ? requestedStatus
      : "draft";

  if (finalStatus === "published" && !isAdmin && body.requireReview === true) {
    finalStatus = "pending_review";
  }

  const now = new Date().toISOString();
  const existingId =
    typeof body.id === "string" && body.id.trim() ? body.id.trim() : null;
  const existingArticle = existingId
    ? await getArticleBySlug(existingId, true)
    : null;

  if (existingArticle) {
    const isOwner = Boolean(
      currentUser?.id &&
        existingArticle.author_id &&
        existingArticle.author_id === currentUser.id
    );
    if (!isOwner && !isAdmin) {
      return NextResponse.json(
        { ok: false, error: "Forbidden: Only the original author can update this article." },
        { status: 403 }
      );
    }
    if (existingArticle.status === "hidden" && !isAdmin) {
      return NextResponse.json(
        { ok: false, error: "This article is currently hidden by moderation." },
        { status: 403 }
      );
    }
  }

  const rawSlug =
    existingArticle?.slug ||
    (typeof body.slug === "string" && body.slug.trim()
      ? slugifyArticleTitle(body.slug)
      : `${slugifyArticleTitle(title)}-${Date.now().toString(36).slice(-4)}`);

  const rawSourceUrl = String(body.source_url || "").trim();
  let validatedSourceUrl: string | null = null;
  if (rawSourceUrl) {
    try {
      const parsed = new URL(
        /^https?:\/\//i.test(rawSourceUrl)
          ? rawSourceUrl
          : `https://${rawSourceUrl}`
      );
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        validatedSourceUrl = parsed.toString();
      }
    } catch {
      validatedSourceUrl = null;
    }
  }

  const tags = Array.isArray(body.tags)
    ? body.tags
        .map((t) => String(t || "").trim())
        .filter(Boolean)
        .slice(0, 8)
    : typeof body.tags === "string"
      ? body.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 8)
      : [];

  // Publication tier: Verified Scholars or Founders may tag scholarly essays,
  // but NEVER automatically mark an article as `independently_reviewed`.
  const requestedTier = String(body.publication_tier || "").toLowerCase();
  const publicationTier: PublicationTier =
    existingArticle?.publication_tier ||
    (requestedTier === "scholarly" && (auth.isScholar || isAdmin)
      ? "scholarly"
      : "community");

  const nextSourceName =
    String(body.source_name || "").trim() || "Learn Sikhi Original";
  const nextCitations =
    body.citations !== undefined
      ? sanitizeCitationsList(body.citations)
      : existingArticle?.citations || [];
  const substantiveEdit = existingArticle
    ? hasSubstantiveArticleEdit(existingArticle, {
        title,
        summary_short: summaryShort.slice(0, 420),
        content_markdown: contentMarkdown,
        source_name: nextSourceName,
        source_url: validatedSourceUrl,
        citations: nextCitations,
      })
    : false;
  const reviewInvalidated = Boolean(
    existingArticle?.review_status === "independently_reviewed" && substantiveEdit
  );
  const nextRevisionNumber = existingArticle
    ? (existingArticle.current_revision_number || 1) + (substantiveEdit ? 1 : 0)
    : 1;

  const reviewStatus: EditorialReviewStatus =
    finalStatus === "pending_review"
      ? "pending_review"
      : existingArticle?.review_status === "independently_reviewed" &&
          !reviewInvalidated
        ? "independently_reviewed"
        : "unreviewed";

  const record: ArticleRecord = {
    id: existingArticle?.id || existingId || crypto.randomUUID(),
    slug: rawSlug,
    title,
    summary_short: summaryShort.slice(0, 420),
    content_markdown: contentMarkdown,
    cover_image_url:
      typeof body.cover_image_url === "string" && body.cover_image_url.trim()
        ? body.cover_image_url.trim()
        : null,
    // Always preserve original authorship when updating an existing article
    author_id:
      existingArticle?.author_id ??
      (currentUser?.id ||
        (typeof body.author_id === "string" && body.author_id.trim()
          ? body.author_id.trim()
          : null)),
    author_name:
      existingArticle?.author_name ||
      String(body.author_name || "").trim() ||
      "Learn Sikhi Contributor",
    source_name: nextSourceName,
    source_url: validatedSourceUrl,
    citations: nextCitations,
    current_revision_number: nextRevisionNumber,
    category: String(body.category || "").trim() || "Gurbani Research",
    tags,
    status: finalStatus,
    publication_tier: publicationTier,
    review_status: reviewStatus,
    reviewed_by_uid: reviewInvalidated
      ? null
      : (existingArticle?.reviewed_by_uid ?? null),
    reviewed_by_name: reviewInvalidated
      ? null
      : (existingArticle?.reviewed_by_name ?? null),
    reviewed_at: reviewInvalidated
      ? null
      : (existingArticle?.reviewed_at ?? null),
    review_note: reviewInvalidated
      ? "Previous independent review invalidated after substantive edit."
      : (existingArticle?.review_note ?? null),
    is_featured: existingArticle?.is_featured ?? false,
    hidden_reason: existingArticle?.hidden_reason ?? null,
    hidden_by: existingArticle?.hidden_by ?? null,
    hidden_at: existingArticle?.hidden_at ?? null,
    created_at:
      existingArticle?.created_at ||
      (typeof body.created_at === "string" && body.created_at
        ? body.created_at
        : now),
    updated_at: now,
  };

  const result = await upsertArticleRecord(record);
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error || "Could not save article." },
      { status: 500 }
    );
  }

  try {
    revalidatePath("/articles");
    revalidatePath(`/articles/${result.article.slug}`);
    revalidatePath("/sangat");
    revalidatePath("/studio");
  } catch {
    // ignore outside request context
  }

  await invalidatePublicContentCache("articles", "universal_search");

  return NextResponse.json(
    {
      ok: true,
      backend: result.backend,
      article: result.article,
    },
    {
      status: 201,
      headers: { "Cache-Control": "no-store, max-age=0" },
    }
  );
}

export async function PATCH(req: Request) {
  const { user: currentUser, isAdmin: isSessionAdmin } =
    await getVerifiedSessionUser(req);
  const isHeaderAdmin = verifyFounderAdminHeader(req);
  const isAdmin = isSessionAdmin || isHeaderAdmin;

  if (!currentUser && !isHeaderAdmin) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required to edit this article." },
      { status: 401 }
    );
  }

  if (currentUser && !isAdmin) {
    const sanction = await checkUserPostingAllowed(currentUser.id);
    if (!sanction.allowed) {
      return NextResponse.json(
        { ok: false, error: sanction.reason || "Account restricted from editing." },
        { status: 403 }
      );
    }
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400 }
    );
  }

  const id = String(body.id || "").trim();
  const title = String(body.title || "").trim();
  const contentMarkdown = String(body.content_markdown || "").trim();
  const rawSummary = String(body.summary_short || "").trim();
  const summaryShort = (
    rawSummary ||
    contentMarkdown.replace(/[#>*_`[\]()]/g, "").trim().slice(0, 200)
  ).slice(0, 500);

  if (!id) {
    return NextResponse.json(
      { ok: false, error: "Article ID is required." },
      { status: 400 }
    );
  }
  if (title.length < 3 || title.length > 180) {
    return NextResponse.json(
      { ok: false, error: "Title must be between 3 and 180 characters." },
      { status: 400 }
    );
  }
  if (contentMarkdown.length < 20) {
    return NextResponse.json(
      { ok: false, error: "Article body must be at least 20 characters." },
      { status: 400 }
    );
  }

  let coverImageUrl: string | null = null;
  if (typeof body.cover_image_url === "string" && body.cover_image_url.trim()) {
    const candidate = body.cover_image_url.trim();
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        coverImageUrl = parsed.toString().slice(0, 1000);
      }
    } catch {
      return NextResponse.json(
        { ok: false, error: "Cover image must be a valid URL." },
        { status: 400 }
      );
    }
  }

  const rawSourceUrl = String(body.source_url || "").trim();
  let validatedSourceUrl: string | null = null;
  if (rawSourceUrl) {
    try {
      const parsed = new URL(
        /^https?:\/\//i.test(rawSourceUrl)
          ? rawSourceUrl
          : `https://${rawSourceUrl}`
      );
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        validatedSourceUrl = parsed.toString();
      }
    } catch {
      validatedSourceUrl = null;
    }
  }

  const tags = Array.isArray(body.tags)
    ? body.tags
        .map((t) => String(t || "").trim())
        .filter(Boolean)
        .slice(0, 8)
    : typeof body.tags === "string"
      ? body.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 8)
      : [];

  const category = String(body.category || "").trim() || "Research & Essay";
  const sourceName =
    String(body.source_name || "").trim() || "SikhStacks Original";

  const result = await updateArticleFieldsByAuthor({
    id,
    requesterUid: currentUser?.id ?? null,
    isAdmin,
    patch: {
      title,
      summary_short: summaryShort,
      content_markdown: contentMarkdown,
      cover_image_url: coverImageUrl,
      source_name: sourceName,
      source_url: validatedSourceUrl,
      category,
      tags: tags.length > 0 ? tags : [category],
    },
  });

  if (!result.ok || !result.article) {
    return NextResponse.json(
      { ok: false, error: result.error || "Could not update article." },
      { status: result.status || 500 }
    );
  }

  try {
    revalidatePath("/articles");
    revalidatePath(`/articles/${result.article.slug}`);
    revalidatePath("/sangat");
    revalidatePath("/studio");
    revalidatePath("/");
  } catch {
    // ignore outside request context
  }

  await invalidatePublicContentCache("articles", "universal_search");

  return NextResponse.json(
    { ok: true, article: result.article },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const singleId = (searchParams.get("id") || "").trim();

  if (singleId) {
    const auth = await getVerifiedUserWithRole(req);
    const isAllowed =
      auth.isAdmin || auth.isModerator || verifyFounderAdminHeader(req);
    if (!isAllowed) {
      return NextResponse.json(
        { ok: false, error: "Moderator or Admin authentication required." },
        { status: 403 }
      );
    }
    const delRes = await deleteArticleBySlugOrId(singleId);
    if (delRes.ok) {
      await invalidatePublicContentCache("articles", "universal_search");
    }
    try {
      revalidatePath("/articles");
      revalidatePath("/sangat");
      revalidatePath("/admin");
    } catch {
      // ignore
    }
    return NextResponse.json(delRes, {
      status: delRes.ok ? 200 : 500,
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  }

  if (searchParams.get("wipe") !== "true") {
    return NextResponse.json(
      { ok: false, error: "Specify ?id=<id> or ?wipe=true to delete articles." },
      { status: 400 }
    );
  }
  const { isAdmin: isSessionAdmin } = await getVerifiedSessionUser(req);
  if (!isSessionAdmin && !verifyFounderAdminHeader(req)) {
    return NextResponse.json(
      { ok: false, error: "Founder Admin authentication required." },
      { status: 401 }
    );
  }

  const res = await wipeAllArticlesAndFeeds();
  await invalidatePublicContentCache("articles", "comments_counts", "universal_search");
  try {
    revalidatePath("/articles");
    revalidatePath("/sangat");
    revalidatePath("/news");
  } catch {
    // ignore
  }

  return NextResponse.json(res, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}
