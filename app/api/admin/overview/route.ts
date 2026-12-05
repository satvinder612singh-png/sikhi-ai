import { NextRequest, NextResponse } from "next/server";
import {
  getSafeAdminDb,
  getVerifiedUserWithRole,
} from "@/lib/firebase/admin";
import { canReviewAutomation } from "@/lib/automation-store";
import { canManageKirtan } from "@/lib/kirtan-management";
import { BoundedTtlCache } from "@/lib/bounded-cache";
import { DEFAULT_PURATAN_WORKS } from "@/lib/puratan-library";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface DashboardStatMetric {
  state: "ok" | "permission_denied" | "unavailable";
  count: number | null;
  error?: string;
}

export interface AdminOverviewStats {
  members: DashboardStatMetric;
  articles: DashboardStatMetric;
  publishedArticles: DashboardStatMetric;
  pendingArticles: DashboardStatMetric;
  flyers: DashboardStatMetric;
  pendingReports: DashboardStatMetric;
  qnaQuestions: DashboardStatMetric;
  libraryWorks: DashboardStatMetric;
  pendingRoleApps: DashboardStatMetric;
}

const overviewStatsCache = new BoundedTtlCache<AdminOverviewStats>({
  maxEntries: 16,
  defaultTtlMs: 30_000,
});

async function safeCount(
  queryPromise: Promise<FirebaseFirestore.AggregateQuerySnapshot<{ count: FirebaseFirestore.AggregateField<number> }>>
): Promise<DashboardStatMetric> {
  try {
    const snap = await queryPromise;
    return { state: "ok", count: Number(snap.data().count ?? 0) };
  } catch (err) {
    return {
      state: "unavailable",
      count: null,
      error: err instanceof Error ? err.message : "Query unavailable",
    };
  }
}

/**
 * GET /api/admin/overview
 * Returns authoritative server role/permission flags and accurate, role-authorized
 * Firestore `count()` aggregations (cached briefly per role tier, never exposing
 * unauthorized metrics).
 */
export async function GET(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }

  const hasStaffAccess =
    auth.isAdmin ||
    auth.isModerator ||
    auth.canReviewEditorial ||
    auth.isPageEditor ||
    auth.canManageFlyers;

  if (!hasStaffAccess) {
    return NextResponse.json(
      {
        ok: false,
        error: "Forbidden: Staff or editorial privileges required.",
        permissions: {
          role: auth.role,
          isFounder: auth.isAdmin,
          emailVerified: auth.user.emailVerified,
          canManageKirtan: canManageKirtan(auth),
          canReviewAutomation: canReviewAutomation(auth),
          canEditAppearance: false,
          canEditLayouts: false,
        },
      },
      { status: 403 }
    );
  }

  const forceFresh = req.nextUrl.searchParams.get("fresh") === "1";
  const cacheTier = auth.isAdmin
    ? "founder"
    : auth.isModerator
      ? "sevadar"
      : auth.isPageEditor
        ? "page_editor"
        : auth.canReviewEditorial
          ? "scholar"
          : "organizer";

  if (!forceFresh) {
    const cached = overviewStatsCache.get(cacheTier);
    if (cached) {
      return NextResponse.json(
        {
          ok: true,
          cached: true,
          permissions: {
            role: auth.role,
            isFounder: auth.isAdmin,
            isModerator: auth.isModerator,
            isScholar: auth.isScholar,
            isPageEditor: auth.isPageEditor,
            canReviewEditorial: auth.canReviewEditorial,
            canManageFlyers: auth.canManageFlyers,
            emailVerified: auth.user.emailVerified,
            canManageKirtan: canManageKirtan(auth),
            canReviewAutomation: canReviewAutomation(auth),
            canEditAppearance: auth.isAdmin,
            canEditLayouts: auth.isAdmin || auth.isPageEditor,
          },
          stats: cached,
        },
        { headers: { "Cache-Control": "private, no-store, max-age=0" } }
      );
    }
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    const unavail: DashboardStatMetric = {
      state: "unavailable",
      count: null,
      error: error || "Database unavailable",
    };
    return NextResponse.json(
      {
        ok: true,
        cached: false,
        permissions: {
          role: auth.role,
          isFounder: auth.isAdmin,
          isModerator: auth.isModerator,
          isScholar: auth.isScholar,
          isPageEditor: auth.isPageEditor,
          canReviewEditorial: auth.canReviewEditorial,
          canManageFlyers: auth.canManageFlyers,
          emailVerified: auth.user.emailVerified,
          canManageKirtan: canManageKirtan(auth),
          canReviewAutomation: canReviewAutomation(auth),
          canEditAppearance: auth.isAdmin,
          canEditLayouts: auth.isAdmin || auth.isPageEditor,
        },
        stats: {
          members: unavail,
          articles: unavail,
          publishedArticles: unavail,
          pendingArticles: unavail,
          flyers: unavail,
          pendingReports: unavail,
          qnaQuestions: unavail,
          libraryWorks: unavail,
          pendingRoleApps: unavail,
        },
      },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  }

  const denied: DashboardStatMetric = {
    state: "permission_denied",
    count: null,
    error: "Restricted to authorized roles",
  };

  const [
    members,
    articles,
    publishedArticles,
    pendingArticles,
    flyers,
    pendingReports,
    qnaQuestions,
    firestoreLibraryDocs,
    pendingRoleApps,
  ] = await Promise.all([
    auth.isModerator
      ? safeCount(db.collection("profiles").count().get())
      : Promise.resolve(denied),
    safeCount(db.collection("articles").count().get()),
    safeCount(
      db.collection("articles").where("status", "==", "published").count().get()
    ),
    safeCount(
      db
        .collection("articles")
        .where("status", "==", "pending_review")
        .count()
        .get()
    ),
    auth.canManageFlyers
      ? safeCount(db.collection("samagam_flyers").count().get())
      : Promise.resolve(denied),
    auth.isModerator
      ? safeCount(
          db
            .collection("moderation_reports")
            .where("status", "==", "pending")
            .count()
            .get()
        )
      : Promise.resolve(denied),
    safeCount(db.collection("sangat_questions").count().get()),
    safeCount(db.collection("puratan_library").count().get()),
    auth.isAdmin
      ? safeCount(
          db
            .collection("role_applications")
            .where("status", "==", "pending")
            .count()
            .get()
        )
      : Promise.resolve(denied),
  ]);

  // Puratan library merges Firestore entries over the 6 baseline works
  const libraryWorks: DashboardStatMetric =
    firestoreLibraryDocs.state === "ok"
      ? {
          state: "ok",
          count: Math.max(
            DEFAULT_PURATAN_WORKS.length,
            firestoreLibraryDocs.count ?? 0
          ),
        }
      : firestoreLibraryDocs;

  const stats: AdminOverviewStats = {
    members,
    articles,
    publishedArticles,
    pendingArticles,
    flyers,
    pendingReports,
    qnaQuestions,
    libraryWorks,
    pendingRoleApps,
  };

  overviewStatsCache.set(cacheTier, stats, 30_000);

  return NextResponse.json(
    {
      ok: true,
      cached: false,
      permissions: {
        role: auth.role,
        isFounder: auth.isAdmin,
        isModerator: auth.isModerator,
        isScholar: auth.isScholar,
        isPageEditor: auth.isPageEditor,
        canReviewEditorial: auth.canReviewEditorial,
        canManageFlyers: auth.canManageFlyers,
        emailVerified: auth.user.emailVerified,
        canManageKirtan: canManageKirtan(auth),
        canReviewAutomation: canReviewAutomation(auth),
        canEditAppearance: auth.isAdmin,
        canEditLayouts: auth.isAdmin || auth.isPageEditor,
      },
      stats,
    },
    { headers: { "Cache-Control": "private, no-store, max-age=0" } }
  );
}
