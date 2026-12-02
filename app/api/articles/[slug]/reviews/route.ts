import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import {
  getArticleBySlug,
  listArticleRevisions,
} from "@/lib/articles-store";
import {
  getSafeAdminDb,
  getVerifiedUserWithRole,
  serializeTimestamp,
  writeServerModerationLog,
} from "@/lib/firebase/admin";
import {
  sanitizeCitationsList,
  type StructuredCitation,
} from "@/lib/citations";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type ScholarReviewType =
  | "source_verification"
  | "historical_context"
  | "alternative_interpretation"
  | "suggested_correction";

export interface ScholarReviewNoteRecord {
  id: string;
  article_id: string;
  reviewer_uid: string;
  reviewer_name: string;
  reviewer_role: string;
  review_type: ScholarReviewType;
  note: string;
  citations: StructuredCitation[];
  reviewed_revision_number: number;
  matches_current_revision: boolean;
  created_at: string;
}

const VALID_REVIEW_TYPES = new Set<ScholarReviewType>([
  "source_verification",
  "historical_context",
  "alternative_interpretation",
  "suggested_correction",
]);

function docToReview(
  id: string,
  articleId: string,
  currentRevision: number,
  data: Record<string, unknown>
): ScholarReviewNoteRecord {
  const rawType = String(data.review_type || "historical_context");
  const review_type: ScholarReviewType = VALID_REVIEW_TYPES.has(
    rawType as ScholarReviewType
  )
    ? (rawType as ScholarReviewType)
    : "historical_context";
  const revNum = Math.max(1, Number(data.reviewed_revision_number || 1));

  return {
    id: String(data.id || id),
    article_id: String(data.article_id || articleId),
    reviewer_uid: String(data.reviewer_uid || ""),
    reviewer_name: String(data.reviewer_name || "Verified Scholar"),
    reviewer_role: String(data.reviewer_role || "scholar"),
    review_type,
    note: String(data.note || ""),
    citations: sanitizeCitationsList(data.citations, 10),
    reviewed_revision_number: revNum,
    matches_current_revision: revNum === currentRevision,
    created_at: serializeTimestamp(data.created_at),
  };
}

/**
 * GET /api/articles/[slug]/reviews
 * Returns all non-hidden independent scholarly review notes + lightweight
 * revision history for a published article.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const auth = await getVerifiedUserWithRole(req);
  const article = await getArticleBySlug(slug, auth.canReviewEditorial);

  if (!article) {
    return NextResponse.json(
      { ok: false, error: "Article not found." },
      { status: 404 }
    );
  }
  if (article.status === "hidden" && !auth.isModerator && !auth.isAdmin) {
    return NextResponse.json(
      { ok: false, error: "Article not found." },
      { status: 404 }
    );
  }

  const currentRevision = article.current_revision_number || 1;
  const { db } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: true, currentRevision, reviews: [], revisions: [] },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  try {
    const [reviewsSnap, revisions] = await Promise.all([
      db
        .collection("articles")
        .doc(article.id)
        .collection("scholar_reviews")
        .orderBy("created_at", "desc")
        .limit(40)
        .get(),
      listArticleRevisions(article.id, 15),
    ]);

    const reviews = reviewsSnap.docs
      .filter((d) => (d.data() as Record<string, unknown>)?.is_hidden !== true)
      .map((d) =>
        docToReview(
          d.id,
          article.id,
          currentRevision,
          d.data() as Record<string, unknown>
        )
      );

    return NextResponse.json(
      { ok: true, currentRevision, reviews, revisions },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Could not load scholarly reviews.",
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/articles/[slug]/reviews
 * Allows Verified Scholars (or Founders) to attach an independent review note,
 * historical context, alternative interpretation, or suggested correction
 * tied to the article's current revision.
 *
 * - Strictly blocks authors from reviewing their own work (403).
 * - Multiple scholars' perspectives coexist respectfully.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }
  if (!auth.isScholar && !auth.isAdmin) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Forbidden: Only Verified Scholars or Founders can publish scholarly review notes.",
      },
      { status: 403 }
    );
  }

  const rl = rateLimit(`scholar_review:${auth.user.id}`, 10, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many review submissions. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } }
    );
  }

  const { slug } = await context.params;
  const article = await getArticleBySlug(slug, true);
  if (!article || article.status === "hidden") {
    return NextResponse.json(
      { ok: false, error: "Article not found." },
      { status: 404 }
    );
  }

  if (article.author_id && article.author_id === auth.user.id) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Forbidden: Authors cannot attach an independent scholarly review to their own work.",
      },
      { status: 403 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error }, { status: 500 });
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

  const rawType = String(body.review_type || "historical_context").trim().toLowerCase();
  const reviewType: ScholarReviewType = VALID_REVIEW_TYPES.has(
    rawType as ScholarReviewType
  )
    ? (rawType as ScholarReviewType)
    : "historical_context";
  const note = String(body.note || "").trim().slice(0, 2500);
  if (note.length < 10) {
    return NextResponse.json(
      {
        ok: false,
        error: "Scholarly review note must be at least 10 characters.",
      },
      { status: 400 }
    );
  }

  const citations = sanitizeCitationsList(body.citations, 10);
  const currentRevision = article.current_revision_number || 1;
  const reviewerName = auth.user.email?.split("@")[0] || "Verified Scholar";
  const nowTs = Timestamp.now();
  const id = `revnote_${crypto.randomUUID().slice(0, 12)}`;

  try {
    // Look up authoritative display_name from profiles/{uid} if available
    let displayName = reviewerName;
    const profSnap = await db.collection("profiles").doc(auth.user.id).get();
    if (profSnap.exists && typeof profSnap.data()?.display_name === "string") {
      displayName = String(profSnap.data()?.display_name).trim().slice(0, 80) || reviewerName;
    }

    const record: ScholarReviewNoteRecord = {
      id,
      article_id: article.id,
      reviewer_uid: auth.user.id,
      reviewer_name: displayName,
      reviewer_role: auth.role,
      review_type: reviewType,
      note,
      citations,
      reviewed_revision_number: currentRevision,
      matches_current_revision: true,
      created_at: nowTs.toDate().toISOString(),
    };

    await db
      .collection("articles")
      .doc(article.id)
      .collection("scholar_reviews")
      .doc(id)
      .create({
        ...record,
        is_hidden: false,
        created_at: nowTs,
      });

    await writeServerModerationLog({
      action: `scholar_review_${reviewType}`,
      targetType: "sikhstacks",
      targetId: article.id,
      reason: `Attached ${reviewType} note for revision #${currentRevision}`,
      moderatorUid: auth.user.id,
      moderatorName: displayName,
      moderatorRole: auth.role,
      reversible: true,
    });

    return NextResponse.json(
      { ok: true, review: record },
      { status: 201, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Could not save scholarly review note.",
      },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/articles/[slug]/reviews?reviewId=...
 * Allows the reviewer to withdraw their own note, or a Moderator to reversibly hide it.
 */
export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }

  const reviewId = (req.nextUrl.searchParams.get("reviewId") || "").trim();
  const reason = (
    req.nextUrl.searchParams.get("reason") || "Hidden by community moderation"
  )
    .trim()
    .slice(0, 400);
  if (!reviewId) {
    return NextResponse.json(
      { ok: false, error: "reviewId query parameter is required." },
      { status: 400 }
    );
  }

  const { slug } = await context.params;
  const article = await getArticleBySlug(slug, true);
  if (!article) {
    return NextResponse.json(
      { ok: false, error: "Article not found." },
      { status: 404 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error }, { status: 500 });
  }

  try {
    const ref = db
      .collection("articles")
      .doc(article.id)
      .collection("scholar_reviews")
      .doc(reviewId);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json(
        { ok: false, error: "Review note not found." },
        { status: 404 }
      );
    }

    const data = (snap.data() || {}) as Record<string, unknown>;
    const isOwner = data.reviewer_uid === auth.user.id;
    if (!isOwner && !auth.isModerator) {
      return NextResponse.json(
        { ok: false, error: "Forbidden." },
        { status: 403 }
      );
    }

    if (auth.isModerator && !isOwner) {
      await ref.set(
        {
          is_hidden: true,
          hidden_reason: reason,
          hidden_by: auth.user.id,
          hidden_at: Timestamp.now(),
        },
        { merge: true }
      );
      await writeServerModerationLog({
        action: "hide_scholar_review",
        targetType: "scholar_review",
        targetId: reviewId,
        reason,
        moderatorUid: auth.user.id,
        moderatorName: auth.user.email?.split("@")[0] || "Moderator",
        moderatorRole: auth.role,
        reversible: true,
      });
    } else {
      await ref.delete();
    }

    return NextResponse.json(
      { ok: true, reviewId },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Could not remove review note.",
      },
      { status: 500 }
    );
  }
}
