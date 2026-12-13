import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  getVerifiedSessionUser,
  getVerifiedUserWithRole,
  serializeTimestamp,
  writeServerModerationLog,
} from "@/lib/firebase/admin";
import { checkUserPostingAllowed } from "@/lib/firebase/moderation-guard";
import { rateLimit } from "@/lib/rate-limit";
import { paginate, parsePageParams } from "@/lib/api-pagination";
import {
  addCacheEpochBumpToBatch,
  clearLocalPublicContentCache,
  getEpochValidatedPublicCache,
  setEpochValidatedPublicCache,
} from "@/lib/public-content-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface PostCommentRecord {
  id: string;
  post_id: string;
  parent_comment_id: string | null;
  author_id: string | null;
  author_name: string;
  body: string;
  upvotes: number;
  created_at: string;
  edited_at?: string | null;
}

function docToComment(
  id: string,
  data: Record<string, unknown>
): PostCommentRecord {
  return {
    id: String(data.id || id),
    post_id: String(data.post_id || ""),
    parent_comment_id:
      typeof data.parent_comment_id === "string"
        ? data.parent_comment_id
        : null,
    author_id: typeof data.author_id === "string" ? data.author_id : null,
    author_name: String(data.author_name || "Sangat Member"),
    body: String(data.body || ""),
    upvotes: Number(data.upvotes || 0),
    created_at: serializeTimestamp(data.created_at),
    edited_at: data.edited_at ? serializeTimestamp(data.edited_at) : null,
  };
}

async function resolveParentCollection(
  db: FirebaseFirestore.Firestore,
  postId: string
): Promise<"articles" | "sikhinterest_posts" | null> {
  const artSnap = await db.collection("articles").doc(postId).get();
  if (artSnap.exists) return "articles";
  const artPostSnap = await db
    .collection("sikhinterest_posts")
    .doc(postId)
    .get();
  if (artPostSnap.exists) return "sikhinterest_posts";
  return null;
}

export async function GET(req: NextRequest) {
  const countsOnly = req.nextUrl.searchParams.get("counts") === "true";
  const postId = req.nextUrl.searchParams.get("postId")?.trim() || "";
  const { db } = getSafeAdminDb();

  if (countsOnly) {
    const { hit: cachedCounts, epoch } = await getEpochValidatedPublicCache<
      Record<string, number>
    >("comments_counts", "all");
    if (cachedCounts) {
      return NextResponse.json(
        { ok: true, counts: cachedCounts },
        {
          headers: {
            "Cache-Control": "no-store, max-age=0",
          },
        }
      );
    }

    const counts: Record<string, number> = {};
    if (db) {
      try {
        // Bounded reads on recent published articles & SikhInterest posts
        const [articlesSnap, postsSnap] = await Promise.all([
          db
            .collection("articles")
            .orderBy("created_at", "desc")
            .limit(100)
            .select("comments_count")
            .get(),
          db
            .collection("sikhinterest_posts")
            .orderBy("created_at", "desc")
            .limit(100)
            .select("comments_count")
            .get(),
        ]);
        for (const doc of articlesSnap.docs) {
          const c = Number(doc.data()?.comments_count || 0);
          if (c > 0) counts[doc.id] = c;
        }
        for (const doc of postsSnap.docs) {
          const c = Number(doc.data()?.comments_count || 0);
          if (c > 0) counts[doc.id] = c;
        }
        setEpochValidatedPublicCache("comments_counts", "all", counts, epoch, 30_000);
      } catch {
        // Non-fatal
      }
    }
    return NextResponse.json(
      { ok: true, counts },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  }

  if (!postId) {
    return NextResponse.json(
      { ok: false, error: "Missing postId query parameter." },
      { status: 400 }
    );
  }

  if (!db) {
    return NextResponse.json({ ok: true, comments: [] });
  }

  try {
    const parentCol = await resolveParentCollection(db, postId);
    // Do not expose comments belonging to hidden or unpublished articles
    if (parentCol === "articles") {
      const artSnap = await db.collection("articles").doc(postId).get();
      const artStatus = String(artSnap.data()?.status || "published");
      if (artStatus !== "published") {
        const auth = await getVerifiedUserWithRole(req);
        if (!auth.isModerator && !auth.isAdmin) {
          return NextResponse.json(
            { ok: false, error: "Article not found." },
            { status: 404, headers: { "Cache-Control": "no-store, max-age=0" } }
          );
        }
      }
    }
    const { pageSize, cursor } = parsePageParams(req.nextUrl.searchParams, 100, 200);
    const baseCol = parentCol
      ? db.collection(parentCol).doc(postId).collection("comments")
      : db.collection("post_comments");
    // Subcollection: oldest first. Legacy flat collection: document-id order
    // (no composite index exists for post_id + created_at); each page is then
    // sorted by created_at below.
    let q: FirebaseFirestore.Query = parentCol
      ? baseCol.orderBy("created_at", "asc")
      : baseCol.where("post_id", "==", postId);
    if (cursor) {
      const cursorSnap = await baseCol.doc(cursor).get();
      if (!cursorSnap.exists) {
        // Cursor document is gone (deleted); restarting would repeat page 1.
        return NextResponse.json(
          { ok: true, comments: [], nextCursor: null },
          { headers: { "Cache-Control": "no-store, max-age=0" } }
        );
      }
      q = q.startAfter(cursorSnap);
    }
    const snap = await q.limit(pageSize + 1).get();
    const { items: pageDocs, nextCursor } = paginate(
      snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> })),
      pageSize
    );

    const comments = pageDocs
      .filter((d) => d.data?.is_hidden !== true)
      .map((d) => docToComment(d.id, d.data))
      .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));

    return NextResponse.json(
      { ok: true, comments, nextCursor },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: true,
        comments: [],
        warning:
          err instanceof Error ? err.message : "Could not load comments.",
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}

export async function POST(req: NextRequest) {
  const { user: currentUser } = await getVerifiedSessionUser(req);
  if (!currentUser) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Please sign in to post a comment." },
      { status: 401 }
    );
  }

  const sanction = await checkUserPostingAllowed(currentUser.id);
  if (!sanction.allowed) {
    return NextResponse.json(
      { ok: false, error: sanction.reason || "Account restricted from commenting." },
      { status: 403 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error }, { status: 500 });
  }

  try {
    const payload = await req.json();
    const postId = String(payload?.postId || "").trim();
    const parentCommentId = payload?.parentCommentId
      ? String(payload.parentCommentId).trim()
      : null;
    const authorName =
      String(
        payload?.authorName ||
          currentUser.email?.split("@")[0] ||
          "Sangat Member"
      )
        .trim()
        .slice(0, 80) || "Sangat Member";
    const body = String(payload?.body || "").trim().slice(0, 4000);

    if (!postId || body.length < 2) {
      return NextResponse.json(
        { ok: false, error: "Post ID and comment text are required." },
        { status: 400 }
      );
    }

    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const parentCol = await resolveParentCollection(db, postId);

    const commentRef = parentCol
      ? db.collection(parentCol).doc(postId).collection("comments").doc(id)
      : db.collection("post_comments").doc(id);

    const parentCommentRef =
      parentCommentId && parentCol
        ? db
            .collection(parentCol)
            .doc(postId)
            .collection("comments")
            .doc(parentCommentId)
        : parentCommentId
          ? db.collection("post_comments").doc(parentCommentId)
          : null;

    const record: PostCommentRecord = {
      id,
      post_id: postId,
      parent_comment_id: parentCommentId,
      author_id: currentUser.id,
      author_name: authorName,
      body,
      upvotes: 1,
      created_at: nowIso,
    };

    const batch = db.batch();
    batch.set(
      commentRef,
      {
        ...record,
        parent_collection: parentCol || "post_comments",
        parent_comment_ref: parentCommentRef,
        author_ref: db.collection("profiles").doc(currentUser.id),
        created_at: Timestamp.fromDate(new Date(nowIso)),
      },
      { merge: true }
    );
    if (parentCol) {
      batch.set(
        db.collection(parentCol).doc(postId),
        { comments_count: FieldValue.increment(1) },
        { merge: true }
      );
    }
    addCacheEpochBumpToBatch(db, batch, "comments_counts");
    await batch.commit();
    clearLocalPublicContentCache("comments_counts");

    return NextResponse.json({ ok: true, comment: record }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to post comment.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const { user: currentUser } = await getVerifiedSessionUser(req);
  if (!currentUser) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }

  const rl = rateLimit(`comment_patch:${currentUser.id}`, 30, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many requests. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error }, { status: 500 });
  }

  try {
    const payload = await req.json();
    const commentId = String(payload?.commentId || "").trim();
    const postId = String(payload?.postId || "").trim();
    const isBodyEdit = typeof payload?.body === "string";

    if (!commentId) {
      return NextResponse.json(
        { ok: false, error: "commentId is required." },
        { status: 400 }
      );
    }

    let targetSnap: FirebaseFirestore.DocumentSnapshot | null = null;

    if (postId) {
      const parentCol = await resolveParentCollection(db, postId);
      if (parentCol) {
        const snap = await db
          .collection(parentCol)
          .doc(postId)
          .collection("comments")
          .doc(commentId)
          .get();
        if (snap.exists) targetSnap = snap;
      }
    }

    if (!targetSnap) {
      const groupQuery = await db
        .collectionGroup("comments")
        .where("id", "==", commentId)
        .limit(1)
        .get();
      if (!groupQuery.empty) {
        targetSnap = groupQuery.docs[0];
      } else {
        const topSnap = await db
          .collection("post_comments")
          .doc(commentId)
          .get();
        if (topSnap.exists) targetSnap = topSnap;
      }
    }

    if (!targetSnap || !targetSnap.exists) {
      return NextResponse.json(
        { ok: false, error: "Comment not found." },
        { status: 404 }
      );
    }

    const currentData = (targetSnap.data() || {}) as Record<string, unknown>;

    if (isBodyEdit) {
      const sanction = await checkUserPostingAllowed(currentUser.id);
      if (!sanction.allowed) {
        return NextResponse.json(
          {
            ok: false,
            error: sanction.reason || "Account restricted from editing comments.",
          },
          { status: 403 }
        );
      }

      const ownerId =
        typeof currentData.author_id === "string" ? currentData.author_id : null;
      if (!ownerId || ownerId !== currentUser.id) {
        return NextResponse.json(
          { ok: false, error: "You can only edit your own comments." },
          { status: 403 }
        );
      }

      const trimmedBody = String(payload.body).trim().slice(0, 4000);
      if (trimmedBody.length < 2) {
        return NextResponse.json(
          { ok: false, error: "Comment must be at least 2 characters." },
          { status: 400 }
        );
      }

      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      await targetSnap.ref.set(
        {
          body: trimmedBody,
          edited_at: Timestamp.fromDate(nowDate),
        },
        { merge: true }
      );

      const updated = docToComment(targetSnap.id, {
        ...currentData,
        body: trimmedBody,
        edited_at: nowIso,
      });

      return NextResponse.json({ ok: true, comment: updated });
    }

    // Atomic server-side per-user vote deduplication (prevents duplicate/spoofed votes)
    const voteDocRef = db
      .collection("comment_votes")
      .doc(`${targetSnap.id}_${currentUser.id}`);

    const voteResult = await db.runTransaction(async (tx) => {
      const [commentFresh, voteSnap] = await Promise.all([
        tx.get(targetSnap!.ref),
        tx.get(voteDocRef),
      ]);
      const baseVotes = Math.max(
        0,
        Number(commentFresh.data()?.upvotes ?? currentData.upvotes ?? 0)
      );
      if (voteSnap.exists) {
        const nextVotes = Math.max(0, baseVotes - 1);
        tx.delete(voteDocRef);
        tx.set(targetSnap!.ref, { upvotes: nextVotes }, { merge: true });
        return { nextVotes, voted: false };
      }
      const nextVotes = baseVotes + 1;
      tx.create(voteDocRef, {
        comment_id: targetSnap!.id,
        user_id: currentUser.id,
        created_at: Timestamp.now(),
      });
      tx.set(targetSnap!.ref, { upvotes: nextVotes }, { merge: true });
      return { nextVotes, voted: true };
    });

    const updated = docToComment(targetSnap.id, {
      ...currentData,
      upvotes: voteResult.nextVotes,
    });

    return NextResponse.json({
      ok: true,
      voted: voteResult.voted,
      comment: updated,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to update comment.",
      },
      { status: 500 }
    );
  }
}

/**
 * Reversible comment hiding for Moderators (Sevadars / Founders),
 * or deletion by the original comment author.
 */
export async function DELETE(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error }, { status: 500 });
  }

  const commentId = (req.nextUrl.searchParams.get("commentId") || "").trim();
  const postId = (req.nextUrl.searchParams.get("postId") || "").trim();
  const reason = (
    req.nextUrl.searchParams.get("reason") || "Hidden by community moderation"
  )
    .trim()
    .slice(0, 400);
  const restore = req.nextUrl.searchParams.get("restore") === "true";

  if (!commentId) {
    return NextResponse.json(
      { ok: false, error: "commentId query parameter is required." },
      { status: 400 }
    );
  }

  try {
    let targetSnap: FirebaseFirestore.DocumentSnapshot | null = null;
    let resolvedParentCol: "articles" | "sikhinterest_posts" | null = null;

    if (postId) {
      resolvedParentCol = await resolveParentCollection(db, postId);
      if (resolvedParentCol) {
        const snap = await db
          .collection(resolvedParentCol)
          .doc(postId)
          .collection("comments")
          .doc(commentId)
          .get();
        if (snap.exists) targetSnap = snap;
      }
    }

    if (!targetSnap) {
      const groupQuery = await db
        .collectionGroup("comments")
        .where("id", "==", commentId)
        .limit(1)
        .get();
      if (!groupQuery.empty) {
        targetSnap = groupQuery.docs[0];
      } else {
        const topSnap = await db.collection("post_comments").doc(commentId).get();
        if (topSnap.exists) targetSnap = topSnap;
      }
    }

    if (!targetSnap || !targetSnap.exists) {
      return NextResponse.json(
        { ok: false, error: "Comment not found." },
        { status: 404 }
      );
    }

    const data = (targetSnap.data() || {}) as Record<string, unknown>;
    const isAuthor =
      typeof data.author_id === "string" && data.author_id === auth.user.id;

    if (!auth.isModerator && !isAuthor) {
      return NextResponse.json(
        { ok: false, error: "Forbidden: Only the author or a Sevadar can remove this comment." },
        { status: 403 }
      );
    }

    if (restore && !auth.isModerator) {
      return NextResponse.json(
        { ok: false, error: "Forbidden: Only a Sevadar or Founder can restore hidden comments." },
        { status: 403 }
      );
    }

    const parentPostId = String(data.post_id || postId || "");
    const parentCol =
      resolvedParentCol ||
      (data.parent_collection === "articles" ||
      data.parent_collection === "sikhinterest_posts"
        ? (data.parent_collection as "articles" | "sikhinterest_posts")
        : null);

    const batch = db.batch();
    if (auth.isModerator) {
      // Prefer reversible hiding over permanent deletion for moderators
      batch.set(
        targetSnap.ref,
        restore
          ? {
              is_hidden: false,
              hidden_reason: null,
              hidden_by: null,
              hidden_at: null,
            }
          : {
              is_hidden: true,
              hidden_reason: reason,
              hidden_by: auth.user.id,
              hidden_at: Timestamp.now(),
            },
        { merge: true }
      );
    } else {
      batch.delete(targetSnap.ref);
    }

    if (parentCol && parentPostId) {
      const wasHidden = data.is_hidden === true;
      const delta = restore ? (wasHidden ? 1 : 0) : wasHidden ? 0 : -1;
      if (delta !== 0) {
        batch.set(
          db.collection(parentCol).doc(parentPostId),
          { comments_count: FieldValue.increment(delta) },
          { merge: true }
        );
      }
    }
    addCacheEpochBumpToBatch(db, batch, "comments_counts");
    await batch.commit();
    clearLocalPublicContentCache("comments_counts");

    if (auth.isModerator) {
      await writeServerModerationLog({
        action: restore ? "restore_comment" : "hide_comment",
        targetType: "comment",
        targetId: commentId,
        reason,
        moderatorUid: auth.user.id,
        moderatorName: auth.user.email?.split("@")[0] || "Moderator",
        moderatorRole: auth.role,
        reversible: true,
      });
    }

    return NextResponse.json(
      { ok: true, commentId, hidden: !restore, reversible: auth.isModerator },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to remove comment.",
      },
      { status: 500 }
    );
  }
}
