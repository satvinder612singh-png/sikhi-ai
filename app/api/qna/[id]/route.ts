import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  getVerifiedUserWithRole,
  serializeTimestamp,
  writeServerModerationLog,
} from "@/lib/firebase/admin";
import {
  addCacheEpochBumpToBatch,
  clearLocalPublicContentCache,
} from "@/lib/public-content-cache";
import {
  sanitizeCitationsList,
  type StructuredCitation,
} from "@/lib/citations";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface ScholarEndorsement {
  scholar_uid: string;
  scholar_name: string;
  note: string | null;
  endorsed_at: string;
}

export interface SangatAnswerRecord {
  id: string;
  question_id: string;
  parent_answer_id: string | null;
  body: string;
  citations: StructuredCitation[];
  author_uid: string;
  author_name: string;
  author_role: string;
  source_type: "scholar" | "community";
  upvotes: number;
  scholar_endorsements: ScholarEndorsement[];
  is_hidden?: boolean;
  created_at: string;
}

function docToAnswer(
  id: string,
  questionId: string,
  data: Record<string, unknown>
): SangatAnswerRecord {
  const role = String(data.author_role || "member");
  const rawEndorsements = Array.isArray(data.scholar_endorsements)
    ? data.scholar_endorsements
    : [];
  const endorsements: ScholarEndorsement[] = rawEndorsements
    .filter((e) => e && typeof e === "object")
    .map((e) => {
      const rec = e as Record<string, unknown>;
      return {
        scholar_uid: String(rec.scholar_uid || ""),
        scholar_name: String(rec.scholar_name || "Verified Scholar"),
        note: typeof rec.note === "string" ? rec.note : null,
        endorsed_at: serializeTimestamp(rec.endorsed_at),
      };
    });

  return {
    id: String(data.id || id),
    question_id: String(data.question_id || questionId),
    parent_answer_id:
      typeof data.parent_answer_id === "string" ? data.parent_answer_id : null,
    body: String(data.body || ""),
    citations: sanitizeCitationsList(data.citations, 10),
    author_uid: String(data.author_uid || ""),
    author_name: String(data.author_name || "Sangat Member"),
    author_role: role,
    source_type: role === "scholar" ? "scholar" : "community",
    upvotes: Math.max(0, Number(data.upvotes || 0)),
    scholar_endorsements: endorsements,
    is_hidden: data.is_hidden === true,
    created_at: serializeTimestamp(data.created_at),
  };
}

/**
 * GET /api/qna/[id]
 * Returns a single question + its non-hidden threaded answers + caller bookmark status.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const auth = await getVerifiedUserWithRole(req);
  const { db } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: "Database unavailable." },
      { status: 500 }
    );
  }

  try {
    const qRef = db.collection("sangat_questions").doc(id);
    const qSnap = await qRef.get();
    if (!qSnap.exists) {
      return NextResponse.json(
        { ok: false, error: "Question not found." },
        { status: 404 }
      );
    }

    const qData = (qSnap.data() || {}) as Record<string, unknown>;
    if (qData.is_hidden === true && !auth.isModerator && !auth.isAdmin) {
      return NextResponse.json(
        { ok: false, error: "Question not found." },
        { status: 404 }
      );
    }
    if (qData.is_hidden === true && !auth.isModerator && !auth.isAdmin) {
      return NextResponse.json(
        { ok: false, error: "Question not found." },
        { status: 404 }
      );
    }

    const [answersSnap, bmSnap] = await Promise.all([
      qRef
        .collection("answers")
        .orderBy("created_at", "asc")
        .limit(100)
        .get(),
      auth.user
        ? db
            .collection("qna_bookmarks")
            .doc(`${auth.user.id}_${id}`)
            .get()
        : Promise.resolve(null),
    ]);

    const answers = answersSnap.docs
      .map((d) => docToAnswer(d.id, id, d.data() as Record<string, unknown>))
      .filter((a) => !a.is_hidden);

    return NextResponse.json(
      {
        ok: true,
        question: {
          id: qSnap.id,
          title: String(qData.title || ""),
          body: String(qData.body || ""),
          category: String(qData.category || "Gurbani & Meaning"),
          tags: Array.isArray(qData.tags) ? qData.tags.map(String) : [],
          citations: sanitizeCitationsList(qData.citations, 10),
          author_uid: String(qData.author_uid || ""),
          author_name: String(qData.author_name || "Sangat Member"),
          author_role: String(qData.author_role || "member"),
          answers_count: Math.max(0, Number(qData.answers_count || 0)),
          has_scholar_answer: qData.has_scholar_answer === true,
          helpful_answer_id:
            typeof qData.helpful_answer_id === "string"
              ? qData.helpful_answer_id
              : null,
          is_hidden: qData.is_hidden === true,
          created_at: serializeTimestamp(qData.created_at),
          updated_at: serializeTimestamp(qData.updated_at || qData.created_at),
        },
        answers,
        bookmarked: Boolean(bmSnap && bmSnap.exists),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Could not load question.",
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/qna/[id]
 * Post an answer or threaded reply (`parent_answer_id`) to a question.
 * Author role & scholar badge are stamped authoritatively server-side.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in to post an answer." },
      { status: 401 }
    );
  }
  if (auth.isRestricted && !auth.isAdmin) {
    return NextResponse.json(
      { ok: false, error: "Account is currently restricted from posting." },
      { status: 403 }
    );
  }

  const rl = rateLimit(`qna_answer:${auth.user.id}`, 12, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many replies. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } }
    );
  }

  const { id } = await context.params;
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

  const answerBody = String(body.body || "").trim().slice(0, 5000);
  const parentAnswerId =
    typeof body.parent_answer_id === "string" && body.parent_answer_id.trim()
      ? body.parent_answer_id.trim().slice(0, 80)
      : null;
  const citations = sanitizeCitationsList(body.citations, 10);

  if (answerBody.length < 5) {
    return NextResponse.json(
      { ok: false, error: "Answer must be at least 5 characters." },
      { status: 400 }
    );
  }

  try {
    const qRef = db.collection("sangat_questions").doc(id);
    const qSnap = await qRef.get();
    if (!qSnap.exists || qSnap.data()?.is_hidden === true) {
      return NextResponse.json(
        { ok: false, error: "Question not found." },
        { status: 404 }
      );
    }

    let authorName = auth.user.email?.split("@")[0] || "Sangat Member";
    const profSnap = await db.collection("profiles").doc(auth.user.id).get();
    if (profSnap.exists && typeof profSnap.data()?.display_name === "string") {
      authorName =
        String(profSnap.data()?.display_name).trim().slice(0, 80) || authorName;
    }

    const answerId = `ans_${crypto.randomUUID().slice(0, 12)}`;
    const nowTs = Timestamp.now();
    const record: SangatAnswerRecord = {
      id: answerId,
      question_id: id,
      parent_answer_id: parentAnswerId,
      body: answerBody,
      citations,
      author_uid: auth.user.id,
      author_name: authorName,
      author_role: auth.role,
      source_type: auth.isScholar ? "scholar" : "community",
      upvotes: 0,
      scholar_endorsements: [],
      is_hidden: false,
      created_at: nowTs.toDate().toISOString(),
    };

    const batch = db.batch();
    batch.create(qRef.collection("answers").doc(answerId), {
      ...record,
      created_at: nowTs,
    });
    batch.set(
      qRef,
      {
        answers_count: FieldValue.increment(1),
        ...(auth.isScholar ? { has_scholar_answer: true } : {}),
        updated_at: nowTs,
      },
      { merge: true }
    );
    addCacheEpochBumpToBatch(db, batch, "qna", "universal_search");
    await batch.commit();
    clearLocalPublicContentCache("qna", "universal_search");

    return NextResponse.json(
      { ok: true, answer: record },
      { status: 201, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Could not post answer.",
      },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/qna/[id]
 * Supports:
 * - action: "mark_helpful" (question author only; does not imply universal consensus)
 * - action: "endorse_answer" (Verified Scholar or Founder, NEVER own answer!)
 * - action: "vote_answer" (atomic server-side per-user deduplicated upvote toggle)
 * - action: "toggle_bookmark" (per-user private bookmark)
 * - action: "hide_question" | "restore_question" | "hide_answer" | "restore_answer" (Moderator only, reversible + audit log)
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }

  const rl = rateLimit(`qna_patch:${auth.user.id}`, 30, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many actions. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } }
    );
  }

  const { id } = await context.params;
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

  const action = String(body.action || "").trim();
  const answerId = String(body.answerId || "").trim();
  const qRef = db.collection("sangat_questions").doc(id);

  try {
    const qSnap = await qRef.get();
    if (!qSnap.exists) {
      return NextResponse.json(
        { ok: false, error: "Question not found." },
        { status: 404 }
      );
    }
    const qData = (qSnap.data() || {}) as Record<string, unknown>;
    if (qData.is_hidden === true && !auth.isModerator && !auth.isAdmin) {
      return NextResponse.json(
        { ok: false, error: "Question not found." },
        { status: 404 }
      );
    }

    // 1. Toggle private bookmark
    if (action === "toggle_bookmark") {
      const bmRef = db.collection("qna_bookmarks").doc(`${auth.user.id}_${id}`);
      const bmSnap = await bmRef.get();
      if (bmSnap.exists) {
        await bmRef.delete();
        return NextResponse.json(
          { ok: true, bookmarked: false },
          { headers: { "Cache-Control": "private, no-store, max-age=0" } }
        );
      }
      await bmRef.create({
        user_id: auth.user.id,
        question_id: id,
        created_at: Timestamp.now(),
      });
      return NextResponse.json(
        { ok: true, bookmarked: true },
        { headers: { "Cache-Control": "private, no-store, max-age=0" } }
      );
    }

    // 2. Question author marks helpful answer
    if (action === "mark_helpful") {
      if (qData.author_uid !== auth.user.id && !auth.isAdmin) {
        return NextResponse.json(
          {
            ok: false,
            error: "Only the question author can mark a helpful answer.",
          },
          { status: 403 }
        );
      }
      const nextHelpful =
        answerId && qData.helpful_answer_id !== answerId ? answerId : null;
      const batch = db.batch();
      batch.set(
        qRef,
        { helpful_answer_id: nextHelpful, updated_at: Timestamp.now() },
        { merge: true }
      );
      addCacheEpochBumpToBatch(db, batch, "qna", "universal_search");
      await batch.commit();
      clearLocalPublicContentCache("qna", "universal_search");
      return NextResponse.json({ ok: true, helpful_answer_id: nextHelpful });
    }

    // 3. Server-side per-user deduplicated vote on an answer
    if (action === "vote_answer") {
      if (!answerId) {
        return NextResponse.json(
          { ok: false, error: "answerId is required." },
          { status: 400 }
        );
      }
      const ansRef = qRef.collection("answers").doc(answerId);
      const voteRef = db
        .collection("qna_votes")
        .doc(`${answerId}_${auth.user.id}`);

      const res = await db.runTransaction(async (tx) => {
        const [ansSnap, voteSnap] = await Promise.all([
          tx.get(ansRef),
          tx.get(voteRef),
        ]);
        if (!ansSnap.exists) return null;
        const base = Math.max(0, Number(ansSnap.data()?.upvotes || 0));
        if (voteSnap.exists) {
          const nextVotes = Math.max(0, base - 1);
          tx.delete(voteRef);
          tx.set(ansRef, { upvotes: nextVotes }, { merge: true });
          return { upvotes: nextVotes, voted: false };
        }
        const nextVotes = base + 1;
        tx.create(voteRef, {
          answer_id: answerId,
          question_id: id,
          user_id: auth.user!.id,
          created_at: Timestamp.now(),
        });
        tx.set(ansRef, { upvotes: nextVotes }, { merge: true });
        return { upvotes: nextVotes, voted: true };
      });

      if (!res) {
        return NextResponse.json(
          { ok: false, error: "Answer not found." },
          { status: 404 }
        );
      }
      return NextResponse.json({ ok: true, ...res });
    }

    // 4. Verified Scholar endorsement of another user's answer (NEVER self-endorse!)
    if (action === "endorse_answer") {
      if (!auth.isScholar && !auth.isAdmin) {
        return NextResponse.json(
          {
            ok: false,
            error: "Only Verified Scholars or Founders can endorse answers.",
          },
          { status: 403 }
        );
      }
      if (!answerId) {
        return NextResponse.json(
          { ok: false, error: "answerId is required." },
          { status: 400 }
        );
      }
      const ansRef = qRef.collection("answers").doc(answerId);
      const ansSnap = await ansRef.get();
      if (!ansSnap.exists || ansSnap.data()?.is_hidden === true) {
        return NextResponse.json(
          { ok: false, error: "Answer not found." },
          { status: 404 }
        );
      }
      if (ansSnap.data()?.author_uid === auth.user.id) {
        return NextResponse.json(
          {
            ok: false,
            error: "Forbidden: Scholars cannot endorse their own answer.",
          },
          { status: 403 }
        );
      }

      let scholarName = auth.user.email?.split("@")[0] || "Verified Scholar";
      const profSnap = await db.collection("profiles").doc(auth.user.id).get();
      if (profSnap.exists && typeof profSnap.data()?.display_name === "string") {
        scholarName =
          String(profSnap.data()?.display_name).trim().slice(0, 80) ||
          scholarName;
      }

      const existingEndorsements = Array.isArray(
        ansSnap.data()?.scholar_endorsements
      )
        ? (ansSnap.data()?.scholar_endorsements as ScholarEndorsement[])
        : [];
      const already = existingEndorsements.some(
        (e) => e.scholar_uid === auth.user!.id
      );
      if (already) {
        return NextResponse.json(
          { ok: true, endorsements: existingEndorsements, alreadyEndorsed: true }
        );
      }

      const nextEndorsement: ScholarEndorsement = {
        scholar_uid: auth.user.id,
        scholar_name: scholarName,
        note:
          typeof body.note === "string" && body.note.trim()
            ? body.note.trim().slice(0, 300)
            : null,
        endorsed_at: new Date().toISOString(),
      };
      const updatedEndorsements = [...existingEndorsements, nextEndorsement];
      await ansRef.set(
        { scholar_endorsements: updatedEndorsements },
        { merge: true }
      );
      return NextResponse.json({ ok: true, endorsements: updatedEndorsements });
    }

    // 5. Reversible moderator hiding / restoring (Sevadars & Founders ONLY)
    if (
      action === "hide_question" ||
      action === "restore_question" ||
      action === "hide_answer" ||
      action === "restore_answer"
    ) {
      if (!auth.isModerator) {
        return NextResponse.json(
          {
            ok: false,
            error: "Forbidden: Only Sevadars or Founders can hide/restore Q&A content.",
          },
          { status: 403 }
        );
      }
      const reason = String(body.reason || "Community moderation").trim().slice(0, 400);
      const isRestore = action.startsWith("restore_");
      const batch = db.batch();

      if (action === "hide_question" || action === "restore_question") {
        batch.set(
          qRef,
          isRestore
            ? { is_hidden: false, hidden_reason: null, hidden_by: null, hidden_at: null }
            : {
                is_hidden: true,
                hidden_reason: reason,
                hidden_by: auth.user.id,
                hidden_at: Timestamp.now(),
              },
          { merge: true }
        );
      } else {
        if (!answerId) {
          return NextResponse.json(
            { ok: false, error: "answerId is required." },
            { status: 400 }
          );
        }
        const ansRef = qRef.collection("answers").doc(answerId);
        batch.set(
          ansRef,
          isRestore
            ? { is_hidden: false, hidden_reason: null, hidden_by: null, hidden_at: null }
            : {
                is_hidden: true,
                hidden_reason: reason,
                hidden_by: auth.user.id,
                hidden_at: Timestamp.now(),
              },
          { merge: true }
        );
        batch.set(
          qRef,
          { answers_count: FieldValue.increment(isRestore ? 1 : -1) },
          { merge: true }
        );
      }

      addCacheEpochBumpToBatch(db, batch, "qna", "universal_search");
      await batch.commit();
      clearLocalPublicContentCache("qna", "universal_search");

      await writeServerModerationLog({
        action,
        targetType: action.includes("question") ? "qna_question" : "qna_answer",
        targetId: action.includes("question") ? id : answerId,
        reason,
        moderatorUid: auth.user.id,
        moderatorName: auth.user.email?.split("@")[0] || "Moderator",
        moderatorRole: auth.role,
        reversible: true,
      });

      return NextResponse.json({ ok: true, action, reversible: true });
    }

    return NextResponse.json(
      { ok: false, error: "Unsupported action." },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Could not update Q&A.",
      },
      { status: 500 }
    );
  }
}
