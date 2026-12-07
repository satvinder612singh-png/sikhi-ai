import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  getVerifiedUserWithRole,
  serializeTimestamp,
} from "@/lib/firebase/admin";
import {
  addCacheEpochBumpToBatch,
  clearLocalPublicContentCache,
  getEpochValidatedPublicCache,
  setEpochValidatedPublicCache,
} from "@/lib/public-content-cache";
import {
  QNA_CATEGORIES,
  sanitizeCitationsList,
  type StructuredCitation,
} from "@/lib/citations";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface SangatQuestionRecord {
  id: string;
  title: string;
  body: string;
  category: string;
  tags: string[];
  citations: StructuredCitation[];
  author_uid: string;
  author_name: string;
  author_role: string;
  answers_count: number;
  has_scholar_answer: boolean;
  helpful_answer_id: string | null;
  is_hidden?: boolean;
  created_at: string;
  updated_at: string;
}

function docToQuestion(
  id: string,
  data: Record<string, unknown>
): SangatQuestionRecord {
  return {
    id: String(data.id || id),
    title: String(data.title || "Untitled Question"),
    body: String(data.body || ""),
    category: String(data.category || QNA_CATEGORIES[0]),
    tags: Array.isArray(data.tags) ? data.tags.map(String).slice(0, 6) : [],
    citations: sanitizeCitationsList(data.citations, 10),
    author_uid: String(data.author_uid || ""),
    author_name: String(data.author_name || "Sangat Member"),
    author_role: String(data.author_role || "member"),
    answers_count: Math.max(0, Number(data.answers_count || 0)),
    has_scholar_answer: data.has_scholar_answer === true,
    helpful_answer_id:
      typeof data.helpful_answer_id === "string"
        ? data.helpful_answer_id
        : null,
    is_hidden: data.is_hidden === true,
    created_at: serializeTimestamp(data.created_at),
    updated_at: serializeTimestamp(data.updated_at || data.created_at),
  };
}

/**
 * GET /api/qna
 * Bounded, cursor-paginated list of public human-led Sangat Q&A questions.
 * Supports: limit (<=50), cursor, category, filter (all | unanswered | scholar_answered | bookmarked), q (search).
 */
export async function GET(req: NextRequest) {
  const { db } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: true, questions: [], nextCursor: null, hasMore: false },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  const limitParam = req.nextUrl.searchParams.get("limit");
  const cursorId = (req.nextUrl.searchParams.get("cursor") || "").trim();
  const category = (req.nextUrl.searchParams.get("category") || "").trim();
  const filter = (req.nextUrl.searchParams.get("filter") || "all").trim();
  const searchQ = (req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
  const pageSize = Math.min(50, Math.max(1, Math.floor(Number(limitParam) || 25)));

  // Bookmarked filter is strictly per-user private
  if (filter === "bookmarked") {
    const auth = await getVerifiedUserWithRole(req);
    if (!auth.user) {
      return NextResponse.json(
        { ok: false, error: "Sign in to view your bookmarked questions." },
        { status: 401 }
      );
    }
    try {
      const bmSnap = await db
        .collection("qna_bookmarks")
        .where("user_id", "==", auth.user.id)
        .limit(50)
        .get();
      const qIds = bmSnap.docs
        .map((d) => String(d.data()?.question_id || ""))
        .filter(Boolean);
      const questions: SangatQuestionRecord[] = [];
      for (const qid of qIds) {
        const snap = await db.collection("sangat_questions").doc(qid).get();
        if (snap.exists) {
          const rec = docToQuestion(
            snap.id,
            snap.data() as Record<string, unknown>
          );
          if (!rec.is_hidden) questions.push(rec);
        }
      }
      questions.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
      return NextResponse.json(
        { ok: true, questions, nextCursor: null, hasMore: false },
        { headers: { "Cache-Control": "private, no-store, max-age=0" } }
      );
    } catch {
      return NextResponse.json(
        { ok: true, questions: [], nextCursor: null, hasMore: false },
        { headers: { "Cache-Control": "private, no-store, max-age=0" } }
      );
    }
  }

  const isSimplePublicFeed = !category && filter === "all" && !searchQ;
  const cacheKey = `feed:${pageSize}:${cursorId || "start"}`;
  let cacheEpoch: number | null = null;

  if (isSimplePublicFeed) {
    const { hit, epoch } = await getEpochValidatedPublicCache<{
      ok: true;
      questions: SangatQuestionRecord[];
      nextCursor: string | null;
      hasMore: boolean;
    }>("qna", cacheKey);
    cacheEpoch = epoch;
    if (hit) {
      return NextResponse.json(hit, {
        headers: { "Cache-Control": "no-store, max-age=0" },
      });
    }
  }

  try {
    let query: FirebaseFirestore.Query = db
      .collection("sangat_questions")
      .orderBy("created_at", "desc");

    if (cursorId && isSimplePublicFeed) {
      const cursorSnap = await db
        .collection("sangat_questions")
        .doc(cursorId)
        .get();
      if (cursorSnap.exists) {
        query = query.startAfter(cursorSnap);
      }
    }

    // Fetch bounded window (max 100 docs when filtering client-side to avoid extra composite indexes)
    const fetchLimit = isSimplePublicFeed ? pageSize + 1 : 100;
    const snap = await query.limit(fetchLimit).get();

    let all = snap.docs
      .map((d) => docToQuestion(d.id, d.data() as Record<string, unknown>))
      .filter((q) => !q.is_hidden);

    if (category) {
      all = all.filter((q) => q.category === category);
    }
    if (filter === "unanswered") {
      all = all.filter((q) => q.answers_count === 0);
    } else if (filter === "scholar_answered") {
      all = all.filter((q) => q.has_scholar_answer);
    }
    if (searchQ) {
      all = all.filter(
        (q) =>
          q.title.toLowerCase().includes(searchQ) ||
          q.body.toLowerCase().includes(searchQ) ||
          q.tags.some((t) => t.toLowerCase().includes(searchQ))
      );
    }

    const hasMore = all.length > pageSize;
    const questions = hasMore ? all.slice(0, pageSize) : all;
    const nextCursor =
      hasMore && questions.length > 0 ? questions[questions.length - 1].id : null;

    const payload = {
      ok: true as const,
      questions,
      nextCursor,
      hasMore,
      searchScope: isSimplePublicFeed
        ? { mode: "full_cursor_paginated" as const, maxScanned: pageSize }
        : { mode: "recent_window" as const, maxScanned: 100 },
    };
    if (isSimplePublicFeed) {
      setEpochValidatedPublicCache("qna", cacheKey, payload, cacheEpoch, 60_000);
    }

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: true,
        questions: [],
        nextCursor: null,
        hasMore: false,
        warning:
          err instanceof Error ? err.message : "Could not load questions.",
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}

/**
 * POST /api/qna
 * Signed-in non-restricted member posts a question to the Sangat & Scholars.
 */
export async function POST(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in to ask a question." },
      { status: 401 }
    );
  }
  if (auth.isRestricted && !auth.isAdmin) {
    return NextResponse.json(
      { ok: false, error: "Account is currently restricted from posting." },
      { status: 403 }
    );
  }

  const rl = rateLimit(`qna_ask:${auth.user.id}`, 8, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "Please wait a moment before posting another question." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } }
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

  const title = String(body.title || "").trim().slice(0, 200);
  const questionBody = String(body.body || "").trim().slice(0, 4000);
  const rawCat = String(body.category || QNA_CATEGORIES[0]).trim();
  const category = (QNA_CATEGORIES as readonly string[]).includes(rawCat)
    ? rawCat
    : QNA_CATEGORIES[0];
  const tags = Array.isArray(body.tags)
    ? body.tags
        .map((t) => String(t || "").trim().slice(0, 32))
        .filter(Boolean)
        .slice(0, 6)
    : typeof body.tags === "string"
      ? body.tags
          .split(",")
          .map((t) => t.trim().slice(0, 32))
          .filter(Boolean)
          .slice(0, 6)
      : [];
  const citations = sanitizeCitationsList(body.citations, 10);

  if (title.length < 8) {
    return NextResponse.json(
      { ok: false, error: "Question title must be at least 8 characters." },
      { status: 400 }
    );
  }
  if (questionBody.length < 15) {
    return NextResponse.json(
      {
        ok: false,
        error: "Please include at least 15 characters of context for your question.",
      },
      { status: 400 }
    );
  }

  try {
    let authorName = auth.user.email?.split("@")[0] || "Sangat Member";
    const profSnap = await db.collection("profiles").doc(auth.user.id).get();
    if (profSnap.exists && typeof profSnap.data()?.display_name === "string") {
      authorName =
        String(profSnap.data()?.display_name).trim().slice(0, 80) || authorName;
    }

    const id = `q_${crypto.randomUUID().slice(0, 12)}`;
    const nowTs = Timestamp.now();
    const record: SangatQuestionRecord = {
      id,
      title,
      body: questionBody,
      category,
      tags,
      citations,
      author_uid: auth.user.id,
      author_name: authorName,
      author_role: auth.role,
      answers_count: 0,
      has_scholar_answer: false,
      helpful_answer_id: null,
      is_hidden: false,
      created_at: nowTs.toDate().toISOString(),
      updated_at: nowTs.toDate().toISOString(),
    };

    const batch = db.batch();
    batch.create(db.collection("sangat_questions").doc(id), {
      ...record,
      created_at: nowTs,
      updated_at: nowTs,
    });
    addCacheEpochBumpToBatch(db, batch, "qna", "universal_search");
    await batch.commit();
    clearLocalPublicContentCache("qna", "universal_search");

    return NextResponse.json(
      { ok: true, question: record },
      { status: 201, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Could not post question.",
      },
      { status: 500 }
    );
  }
}
