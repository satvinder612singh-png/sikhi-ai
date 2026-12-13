import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import {
  deleteArticleBySlugOrId,
  getArticleBySlug,
  hasSubstantiveArticleEdit,
  upsertArticleRecord,
  type ArticleStatus,
  type EditorialReviewStatus,
  type PublicationTier,
} from "@/lib/articles-store";
import {
  getVerifiedUserWithRole,
  writeServerModerationLog,
} from "@/lib/firebase/admin";
import { deleteManagedImage, sanitizeImageUrl } from "@/lib/storage-safety";
import { sanitizeCitationsList } from "@/lib/citations";
import { invalidatePublicContentCache } from "@/lib/public-content-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const auth = await getVerifiedUserWithRole(req);
  const currentUser = auth.user;
  const isAdmin = auth.isAdmin;
  const canReviewEditorial = auth.canReviewEditorial || isAdmin;
  const { searchParams } = new URL(req.url);
  const wantsPreview = searchParams.get("preview") === "true";

  const article = await getArticleBySlug(
    slug,
    canReviewEditorial || wantsPreview
  );
  if (!article) {
    return NextResponse.json(
      { ok: false, error: "Article not found." },
      { status: 404 }
    );
  }

  if (article.status !== "published") {
    const isAuthor = Boolean(
      currentUser?.id && article.author_id && currentUser.id === article.author_id
    );
    if (article.status === "hidden" && !auth.isModerator && !isAdmin) {
      return NextResponse.json(
        { ok: false, error: "Article not found." },
        { status: 404 }
      );
    }
    if (!canReviewEditorial && !isAuthor) {
      return NextResponse.json(
        { ok: false, error: "Article not found." },
        { status: 404 }
      );
    }
  }

  return NextResponse.json(
    { ok: true, article },
    {
      headers: { "Cache-Control": "no-store, max-age=0" },
    }
  );
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const auth = await getVerifiedUserWithRole(req);
  const currentUser = auth.user;
  const isAdmin = auth.isAdmin;
  const isModerator = auth.isModerator || isAdmin;
  const isScholar = auth.isScholar;
  const canReviewEditorial = auth.canReviewEditorial || isAdmin;

  if (!currentUser) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required to update articles." },
      { status: 401 }
    );
  }

  if (auth.isRestricted && !isAdmin) {
    return NextResponse.json(
      { ok: false, error: "Account restricted from editing articles." },
      { status: 403 }
    );
  }

  const { slug } = await context.params;
  const existing = await getArticleBySlug(slug, true);
  if (!existing) {
    return NextResponse.json(
      { ok: false, error: "Article not found." },
      { status: 404 }
    );
  }

  const isAuthor =
    Boolean(currentUser?.id) &&
    Boolean(existing.author_id) &&
    currentUser?.id === existing.author_id;

  if (!isAuthor && !canReviewEditorial) {
    return NextResponse.json(
      {
        ok: false,
        error: "Forbidden: Only the author, an editorial reviewer, or a moderator can update this article.",
      },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();
  const actorName = currentUser?.email?.split("@")[0] || "Staff";

  // 1. Reversible hiding / restoring (strictly Moderator / Founder — NOT Scholars or Authors)
  const requestedStatus =
    body.status === "draft" ||
    body.status === "pending_review" ||
    body.status === "published" ||
    body.status === "hidden"
      ? (body.status as ArticleStatus)
      : existing.status;

  // Lifecycle changes (publish / unpublish / back to draft) belong to the author
  // or a moderator. Editorial reviewers (Scholars) review but must not publish
  // someone else's draft.
  if (!isAuthor && !isModerator && requestedStatus !== existing.status) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Forbidden: Only the author, a Sevadar or the Founder can change an article's publication status.",
      },
      { status: 403 }
    );
  }

  if (requestedStatus === "hidden" && !isModerator) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: Only Sevadars or Founders can hide articles." },
      { status: 403 }
    );
  }
  if (existing.status === "hidden" && requestedStatus !== "hidden" && !isModerator) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: Only Sevadars or Founders can restore a hidden article." },
      { status: 403 }
    );
  }

  // 2. Featuring an article (strictly Moderator / Founder — preserves original author!)
  let nextIsFeatured = existing.is_featured ?? false;
  let nextTags = Array.isArray(body.tags) && (isAuthor || isAdmin)
    ? body.tags.map((t) => String(t || "").trim()).filter(Boolean)
    : [...existing.tags];

  if (typeof body.is_featured === "boolean") {
    if (!isModerator) {
      return NextResponse.json(
        { ok: false, error: "Forbidden: Only Moderators or Founders can feature articles." },
        { status: 403 }
      );
    }
    nextIsFeatured = body.is_featured;
    if (nextIsFeatured && !nextTags.includes("Featured")) {
      nextTags = ["Featured", ...nextTags];
    } else if (!nextIsFeatured) {
      nextTags = nextTags.filter((t) => t !== "Featured");
    }
  }

  // 3. Independent editorial review (strictly Scholar or Founder, NEVER self-review!)
  let nextReviewStatus: EditorialReviewStatus =
    existing.review_status ||
    (existing.status === "pending_review" ? "pending_review" : "unreviewed");
  let nextReviewedByUid = existing.reviewed_by_uid ?? null;
  let nextReviewedByName = existing.reviewed_by_name ?? null;
  let nextReviewedAt = existing.reviewed_at ?? null;
  let nextReviewNote = existing.review_note ?? null;

  if (
    body.review_status === "independently_reviewed" ||
    body.review_status === "unreviewed" ||
    body.review_status === "pending_review"
  ) {
    if (body.review_status === "independently_reviewed") {
      if (isAuthor) {
        return NextResponse.json(
          {
            ok: false,
            error: "Forbidden: Authors cannot independently review their own work.",
          },
          { status: 403 }
        );
      }
      if (!isScholar && !isAdmin) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "Forbidden: Only an independent Verified Scholar or Founder can mark an article as independently reviewed.",
          },
          { status: 403 }
        );
      }
      nextReviewStatus = "independently_reviewed";
      nextReviewedByUid = currentUser?.id || null;
      nextReviewedByName = actorName;
      nextReviewedAt = nowIso;
      nextReviewNote =
        typeof body.review_note === "string"
          ? body.review_note.trim().slice(0, 500)
          : nextReviewNote;
    } else {
      nextReviewStatus = body.review_status;
      if (typeof body.review_note === "string" && canReviewEditorial) {
        nextReviewNote = body.review_note.trim().slice(0, 500);
      }
    }
  } else if (typeof body.review_note === "string" && canReviewEditorial) {
    nextReviewNote = body.review_note.trim().slice(0, 500);
  }

  // Publication tier update (only Scholar/Founder on scholarly work)
  let nextTier: PublicationTier = existing.publication_tier || "community";
  if (
    (body.publication_tier === "community" || body.publication_tier === "scholarly") &&
    (isScholar || isAdmin)
  ) {
    nextTier = body.publication_tier;
  }

  // Non-author reviewers/moderators cannot rewrite the author's body/title
  const canEditContent = isAuthor || isAdmin;
  const nextTitle =
    canEditContent && typeof body.title === "string" && body.title.trim()
      ? body.title.trim()
      : existing.title;
  const nextSummary =
    canEditContent &&
    typeof body.summary_short === "string" &&
    body.summary_short.trim()
      ? body.summary_short.trim()
      : existing.summary_short;
  const nextContent =
    canEditContent &&
    typeof body.content_markdown === "string" &&
    body.content_markdown.trim()
      ? body.content_markdown.trim()
      : existing.content_markdown;
  const nextSourceName =
    canEditContent &&
    typeof body.source_name === "string" &&
    body.source_name.trim()
      ? body.source_name.trim()
      : existing.source_name;
  const nextSourceUrl =
    canEditContent && body.source_url !== undefined
      ? typeof body.source_url === "string" && body.source_url.trim()
        ? body.source_url.trim()
        : null
      : existing.source_url;
  const nextCitations =
    canEditContent && body.citations !== undefined
      ? sanitizeCitationsList(body.citations)
      : existing.citations || [];

  const substantiveChange = hasSubstantiveArticleEdit(existing, {
    title: nextTitle,
    summary_short: nextSummary,
    content_markdown: nextContent,
    source_name: nextSourceName,
    source_url: nextSourceUrl,
    citations: nextCitations,
  });
  const nextRevisionNumber =
    (existing.current_revision_number || 1) + (substantiveChange ? 1 : 0);

  // Substantive edits to an independently reviewed article ALWAYS invalidate
  // the prior independent review until another independent scholar reviews it.
  if (
    existing.review_status === "independently_reviewed" &&
    substantiveChange
  ) {
    nextReviewStatus = "unreviewed";
    nextReviewedByUid = null;
    nextReviewedByName = null;
    nextReviewedAt = null;
    nextReviewNote =
      "Previous independent review invalidated after substantive edit.";
  }

  let nextCoverImageUrl: string | null = null;
  if (
    canEditContent &&
    typeof body.cover_image_url === "string" &&
    body.cover_image_url.trim()
  ) {
    nextCoverImageUrl = sanitizeImageUrl(body.cover_image_url);
    if (!nextCoverImageUrl) {
      return NextResponse.json(
        { ok: false, error: "Cover image must be a valid http(s) image URL." },
        { status: 400 }
      );
    }
  }

  const updated = {
    ...existing,
    // Always preserve original authorship
    author_id: existing.author_id,
    author_name: existing.author_name,
    title: nextTitle,
    summary_short: nextSummary,
    content_markdown: nextContent,
    cover_image_url:
      canEditContent && body.cover_image_url !== undefined
        ? nextCoverImageUrl
        : existing.cover_image_url,
    source_name: nextSourceName,
    source_url: nextSourceUrl,
    citations: nextCitations,
    current_revision_number: nextRevisionNumber,
    category:
      canEditContent && typeof body.category === "string" && body.category.trim()
        ? body.category.trim()
        : existing.category,
    tags: nextTags,
    status: requestedStatus,
    publication_tier: nextTier,
    review_status:
      requestedStatus === "pending_review" ? "pending_review" : nextReviewStatus,
    reviewed_by_uid: nextReviewedByUid,
    reviewed_by_name: nextReviewedByName,
    reviewed_at: nextReviewedAt,
    review_note: nextReviewNote,
    is_featured: nextIsFeatured,
    hidden_reason:
      requestedStatus === "hidden"
        ? typeof body.hidden_reason === "string" && body.hidden_reason.trim()
          ? body.hidden_reason.trim().slice(0, 400)
          : "Hidden by community moderation"
        : requestedStatus === "published" && existing.status === "hidden"
          ? null
          : existing.hidden_reason ?? null,
    hidden_by:
      requestedStatus === "hidden"
        ? currentUser?.id || null
        : requestedStatus === "published" && existing.status === "hidden"
          ? null
          : existing.hidden_by ?? null,
    hidden_at:
      requestedStatus === "hidden"
        ? nowIso
        : requestedStatus === "published" && existing.status === "hidden"
          ? null
          : existing.hidden_at ?? null,
    updated_at: nowIso,
  };

  const result = await upsertArticleRecord(updated);
  if (!result.ok) {
    return NextResponse.json(
      result.errorCode === "slug_taken"
        ? { ok: false, error: "Article address is already in use.", code: "slug_taken" }
        : { ok: false, error: "Update failed. Please try again." },
      { status: result.errorCode === "slug_taken" ? 409 : 500 }
    );
  }

  // Append-only audit logging for moderation or editorial status changes
  if (currentUser && (isModerator || isScholar)) {
    let auditAction: string | null = null;
    let auditReason = "";
    if (requestedStatus === "hidden" && existing.status !== "hidden") {
      auditAction = "hide_article";
      auditReason = updated.hidden_reason || "Hidden by moderation";
    } else if (existing.status === "hidden" && requestedStatus === "published") {
      auditAction = "restore_article";
      auditReason = "Restored hidden article";
    } else if (
      body.review_status === "independently_reviewed" &&
      existing.review_status !== "independently_reviewed"
    ) {
      auditAction = "editorial_independent_review";
      auditReason = nextReviewNote || "Marked independently reviewed";
    } else if (
      existing.status === "pending_review" &&
      requestedStatus === "published"
    ) {
      auditAction = "editorial_approve_article";
      auditReason = nextReviewNote || "Approved pending publication";
    } else if (
      existing.status === "pending_review" &&
      requestedStatus === "draft"
    ) {
      auditAction = "editorial_request_revisions";
      auditReason = nextReviewNote || "Returned to draft for revisions";
    } else if (typeof body.is_featured === "boolean") {
      auditAction = body.is_featured ? "feature_article" : "unfeature_article";
      auditReason = body.is_featured ? "Featured article" : "Unfeatured article";
    }
    if (auditAction) {
      await writeServerModerationLog({
        action: auditAction,
        targetType: "sikhstacks",
        targetId: existing.id,
        reason: auditReason,
        moderatorUid: currentUser.id,
        moderatorName: actorName,
        moderatorRole: auth.role,
        reversible: true,
      });
    }
  }

  try {
    revalidatePath("/");
    revalidatePath("/sangat");
    revalidatePath(`/articles/${result.article.slug}`);
    revalidatePath("/admin");
  } catch {
    // ignore
  }

  await invalidatePublicContentCache("articles", "universal_search");

  return NextResponse.json(
    { ok: true, article: result.article },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const auth = await getVerifiedUserWithRole(req);
  const currentUser = auth.user;
  const isModerator = auth.isModerator;

  if (!currentUser) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required to delete articles." },
      { status: 401 }
    );
  }

  const { slug } = await context.params;
  const existing = await getArticleBySlug(slug, true);
  const isAuthor =
    Boolean(currentUser?.id) &&
    Boolean(existing?.author_id) &&
    currentUser?.id === existing?.author_id;

  if (!isModerator && !isAuthor) {
    return NextResponse.json(
      {
        ok: false,
        error: "Forbidden: Only the post author or a moderator can delete this article.",
      },
      { status: 403 }
    );
  }

  const result = await deleteArticleBySlugOrId(slug, currentUser.id);
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: "Could not delete article." },
      { status: 500 }
    );
  }

  if (currentUser && isModerator && !isAuthor && existing) {
    await writeServerModerationLog({
      action: "delete_article",
      targetType: "sikhstacks",
      targetId: existing.id,
      reason: "Article moved to the recycle bin by moderator",
      moderatorUid: currentUser.id,
      moderatorName: currentUser.email?.split("@")[0] || "Moderator",
      moderatorRole: auth.role,
      reversible: true,
    });
  }

  // The cover image stays in storage while the article is in the recycle bin;
  // it is removed only when the Founder purges the entry.

  try {
    revalidatePath("/");
    revalidatePath("/sangat");
    revalidatePath("/admin");
    if (existing?.slug) {
      revalidatePath(`/articles/${existing.slug}`);
    }
  } catch {
    // ignore
  }

  await invalidatePublicContentCache("articles", "universal_search");

  return NextResponse.json(
    { ok: true, deleted: slug },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
