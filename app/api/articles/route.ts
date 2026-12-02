import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import crypto from "node:crypto";
import {
  deleteArticleBySlugOrId,
  listArticles,
  slugifyArticleTitle,
  updateArticleFieldsByAuthor,
  upsertArticleRecord,
  verifyFounderAdminHeader,
  wipeAllArticlesAndFeeds,
  type ArticleRecord,
  type ArticleStatus,
} from "@/lib/articles-store";
import {
  getVerifiedSessionUser,
  getVerifiedUserWithRole,
} from "@/lib/firebase/admin";
import { checkUserPostingAllowed } from "@/lib/firebase/moderation-guard";
import {
  getEpochValidatedPublicCache,
  invalidatePublicContentCache,
  setEpochValidatedPublicCache,
} from "@/lib/public-content-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const statusParam = searchParams.get("status") as ArticleStatus | "all" | null;
  const authorId = searchParams.get("authorId");
  const limitParam = searchParams.get("limit");
  const cursorParam = searchParams.get("cursor");
  const { user: currentUser, isAdmin: isSessionAdmin } =
    await getVerifiedSessionUser(req);
  const isAdmin = isSessionAdmin || verifyFounderAdminHeader(req);
  const isOwnAuthorQuery = Boolean(
    authorId && currentUser && currentUser.id === authorId
  );

  const canViewNonPublished = isAdmin || isOwnAuthorQuery;
  const includeAllStatuses = statusParam === "all" && canViewNonPublished;
  const statusFilter: ArticleStatus | undefined =
    statusParam === "draft" ||
    statusParam === "pending_review" ||
    statusParam === "published"
      ? statusParam
      : undefined;

  // Non-admins querying without matching authenticated authorId only see published articles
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
  const { user: currentUser, isAdmin: isSessionAdmin } =
    await getVerifiedSessionUser(req);
  const isHeaderAdmin = verifyFounderAdminHeader(req);
  if (!currentUser && !isHeaderAdmin) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required to publish on SikhStacks." },
      { status: 401 }
    );
  }

  if (currentUser && !isSessionAdmin && !isHeaderAdmin) {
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

  const isAdmin = isHeaderAdmin || isSessionAdmin;
  const requestedStatus = String(body.status || "draft") as ArticleStatus;
  let finalStatus: ArticleStatus =
    requestedStatus === "draft" ||
    requestedStatus === "pending_review" ||
    requestedStatus === "published"
      ? requestedStatus
      : "draft";

  // Allow direct publishing for admins or signed-in writers when requested
  if (finalStatus === "published" && !isAdmin && body.requireReview === true) {
    finalStatus = "pending_review";
  }

  const now = new Date().toISOString();
  const existingId =
    typeof body.id === "string" && body.id.trim() ? body.id.trim() : null;
  const rawSlug =
    typeof body.slug === "string" && body.slug.trim()
      ? slugifyArticleTitle(body.slug)
      : `${slugifyArticleTitle(title)}-${Date.now().toString(36).slice(-4)}`;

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

  const record: ArticleRecord = {
    id: existingId || crypto.randomUUID(),
    slug: rawSlug,
    title,
    summary_short: summaryShort.slice(0, 420),
    content_markdown: contentMarkdown,
    cover_image_url:
      typeof body.cover_image_url === "string" && body.cover_image_url.trim()
        ? body.cover_image_url.trim()
        : null,
    author_id:
      currentUser?.id ||
      (typeof body.author_id === "string" && body.author_id.trim()
        ? body.author_id.trim()
        : null),
    author_name:
      String(body.author_name || "").trim() || "Learn Sikhi Contributor",
    source_name:
      String(body.source_name || "").trim() || "Learn Sikhi Original",
    source_url: validatedSourceUrl,
    category: String(body.category || "").trim() || "Gurbani Research",
    tags,
    status: finalStatus,
    created_at:
      typeof body.created_at === "string" && body.created_at
        ? body.created_at
        : now,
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
  await invalidatePublicContentCache("articles", "comments_counts");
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
