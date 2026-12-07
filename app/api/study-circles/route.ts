import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  getVerifiedUserWithRole,
} from "@/lib/firebase/admin";
import {
  MAX_CIRCLES_PER_HOST,
  STUDY_CIRCLES_COL,
  VALID_STUDY_CIRCLE_CATEGORIES,
  cleanCircleText,
  sanitizeCircleTags,
  sanitizeSocietyProfile,
  toStudyCircleSummary,
  type StudyCircleCategory,
  type StudyCircleRecord,
} from "@/lib/study-circles";
import {
  docToStudyCircle,
  resolveActorDisplayName,
} from "@/lib/study-circles-server";
import { addCacheEpochBumpToBatch } from "@/lib/public-content-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Helpers moved to lib/study-circles-server.ts for Next.js route export hygiene.

/**
 * GET /api/study-circles
 * Bounded directory listing. Public circles are visible to all; private circles
 * appear ONLY when the verified authenticated caller is a host, member, or pending applicant.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const categoryParam = (searchParams.get("category") || "").trim();
  const qParam = (searchParams.get("q") || "").trim().toLowerCase();
  const mineOnly = searchParams.get("mine") === "true";
  const limitRaw = Number(searchParams.get("limit") || 24);
  const pageLimit = Math.min(40, Math.max(1, Number.isFinite(limitRaw) ? limitRaw : 24));

  const auth = await getVerifiedUserWithRole(req);
  const viewerUid = auth.isRestricted ? undefined : auth.user?.id;
  if (mineOnly && !viewerUid) {
    return NextResponse.json(
      { ok: false, error: "Sign in to view your Study Circles." },
      { status: 401 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: error || "Database unavailable." },
      { status: 503 }
    );
  }

  try {
    const collected = new Map<string, StudyCircleRecord>();

    if (!mineOnly) {
      const pubSnap = await db
        .collection(STUDY_CIRCLES_COL)
        .where("visibility", "==", "public")
        .limit(40)
        .get();
      for (const d of pubSnap.docs) {
        const parsed = docToStudyCircle(d.id, d.data() as Record<string, unknown>);
        collected.set(parsed.id, parsed);
      }
    }

    if (viewerUid) {
      const uid = viewerUid;
      const [memberSnap, pendingSnap] = await Promise.all([
        db
          .collection(STUDY_CIRCLES_COL)
          .where("member_uids", "array-contains", uid)
          .limit(30)
          .get(),
        db
          .collection(STUDY_CIRCLES_COL)
          .where("pending_uids", "array-contains", uid)
          .limit(20)
          .get(),
      ]);
      for (const d of [...memberSnap.docs, ...pendingSnap.docs]) {
        const parsed = docToStudyCircle(d.id, d.data() as Record<string, unknown>);
        collected.set(parsed.id, parsed);
      }
    }

    const filtered = Array.from(collected.values())
      .filter((c) => {
        if (mineOnly) {
          const uid = viewerUid || "";
          if (c.host_uid !== uid && !c.member_uids.includes(uid)) return false;
        }
        if (
          categoryParam &&
          categoryParam !== "all" &&
          c.category !== categoryParam
        ) {
          return false;
        }
        if (qParam) {
          const hay = `${c.title} ${c.description} ${c.host_name} ${c.tags.join(" ")} ${c.society_profile?.institution || ""} ${c.society_profile?.campus_city || ""}`.toLowerCase();
          if (!hay.includes(qParam)) return false;
        }
        return true;
      })
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .slice(0, pageLimit)
      .map((c) => toStudyCircleSummary(c, viewerUid));

    return NextResponse.json(
      { ok: true, circles: filtered, count: filtered.length },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to load Study Circles.",
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/study-circles
 * Allows verified non-restricted members or scholars to establish a public or private Study Circle.
 */
export async function POST(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Authentication required to create a Study Circle." },
      { status: 401 }
    );
  }
  if (auth.isRestricted) {
    return NextResponse.json(
      { ok: false, error: "This account is currently restricted." },
      { status: 403 }
    );
  }
  if (!auth.user.emailVerified) {
    return NextResponse.json(
      { ok: false, error: "Verify your email before creating a Study Circle." },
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

  const title = cleanCircleText(body.title, 120);
  const description = cleanCircleText(body.description, 1000);
  const categoryRaw = String(body.category || "gurbani_nitnem") as StudyCircleCategory;
  const category = VALID_STUDY_CIRCLE_CATEGORIES.has(categoryRaw)
    ? categoryRaw
    : "gurbani_nitnem";
  const visibility: "public" | "private" =
    body.visibility === "private" ? "private" : "public";
  const approvalRequired =
    visibility === "private" ? true : Boolean(body.approval_required);

  if (title.length < 3 || description.length < 10) {
    return NextResponse.json(
      {
        ok: false,
        error: "Please enter a title (3+ chars) and circle focus description (10+ chars).",
      },
      { status: 400 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: error || "Database unavailable." },
      { status: 503 }
    );
  }

  try {
    const ownedSnap = await db
      .collection(STUDY_CIRCLES_COL)
      .where("host_uid", "==", auth.user.id)
      .limit(MAX_CIRCLES_PER_HOST + 1)
      .get();

    if (ownedSnap.size >= MAX_CIRCLES_PER_HOST) {
      return NextResponse.json(
        {
          ok: false,
          error: `Limit reached: a host can create up to ${MAX_CIRCLES_PER_HOST} active Study Circles.`,
        },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const id = `circle_${crypto.randomUUID().slice(0, 12)}`;
    const hostName = await resolveActorDisplayName(
      db,
      auth.user.id,
      auth.user.email
    );
    const hostBadge =
      auth.role === "scholar"
        ? "Verified Scholar"
        : auth.role === "founder"
          ? "Founder"
          : undefined;

    const canVerifySociety = auth.isAdmin || auth.isModerator;
    const societyProfile =
      category === "university_society"
        ? sanitizeSocietyProfile(body.society_profile, canVerifySociety, false)
        : undefined;

    const record = {
      id,
      title,
      category,
      description,
      visibility,
      approval_required: approvalRequired,
      host_uid: auth.user.id,
      host_name: hostName,
      ...(hostBadge ? { host_badge: hostBadge } : {}),
      member_uids: [auth.user.id],
      members: [
        {
          uid: auth.user.id,
          display_name: hostName,
          role: auth.role,
          joined_at: nowIso,
        },
      ],
      pending_uids: [],
      pending_members: [],
      threads: [],
      reading_list: [],
      sessions: [],
      announcements: [],
      tags: sanitizeCircleTags(body.tags),
      ...(societyProfile ? { society_profile: societyProfile } : {}),
      created_at: Timestamp.now(),
      updated_at: Timestamp.now(),
    };

    const batch = db.batch();
    batch.set(db.collection(STUDY_CIRCLES_COL).doc(id), record);
    if (visibility === "public") {
      addCacheEpochBumpToBatch(db, batch, "universal_search");
    }
    await batch.commit();

    const normalized = docToStudyCircle(id, {
      ...record,
      created_at: nowIso,
      updated_at: nowIso,
    });

    return NextResponse.json(
      {
        ok: true,
        circle: normalized,
        summary: toStudyCircleSummary(normalized, auth.user.id),
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to create Study Circle.",
      },
      { status: 500 }
    );
  }
}
