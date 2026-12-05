import { getSafeAdminDb, getVerifiedUserWithRole } from "@/lib/firebase/admin";
import { automationFailure, automationJson, automationResponse } from "@/lib/automation-http";
import { AutomationError, parseAutomationDraft, parseAutomationReport } from "@/lib/automation-input";
import { automationQueue, canReviewAutomation, configureAutomation, requestAutomationSourceChange, reviewAutomationDraft, submitAutomationDrafts } from "@/lib/automation-store";
import { collectPublisherFeeds, configureFeedCollection } from "@/lib/feed-collector";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function staff(req: Request) {
  // Require the Studio's Firebase bearer token; do not accept cookie-only mutations.
  if (!/^Bearer [A-Za-z0-9_.-]{1,4096}$/.test(req.headers.get("authorization") || "")) {
    throw new AutomationError("Firebase sign-in is required.", 401);
  }
  const auth = await getVerifiedUserWithRole(req, true);
  if (!auth.user) throw new AutomationError("Firebase sign-in is required.", 401);
  if (!canReviewAutomation(auth)) throw new AutomationError("Verified editorial access is required.", 403);
  const { db } = getSafeAdminDb();
  if (!db) throw new AutomationError("Automation Centre is temporarily unavailable.", 503);
  return { db, founder: auth.isAdmin, uid: auth.user.id };
}

export async function GET(req: Request) {
  try {
    const { db, founder } = await staff(req);
    const params = new URL(req.url).searchParams;
    return automationResponse(await automationQueue(db, founder, params.get("cursor"), params.get("view")));
  } catch (error) {
    return automationFailure(error);
  }
}

export async function POST(req: Request) {
  try {
    const { db, founder, uid } = await staff(req);
    const payload = await automationJson(req);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new AutomationError("Expected an action object.");
    const input = payload as Record<string, unknown>;
    if (input.action === "import") {
      const origin = typeof input.report === "string" && !/^[{\[]/.test(input.report.trim()) ? "markdown" : "json";
      return automationResponse(await submitAutomationDrafts(db, parseAutomationReport(input.report), { editor: uid, origin }), 201);
    }
    if (input.action === "create") {
      return automationResponse(await submitAutomationDrafts(db, [parseAutomationDraft(input.draft)], { editor: uid }), 201);
    }
    if (input.action === "request_source_change") {
      return automationResponse(await requestAutomationSourceChange(db, uid, true, input), 201);
    }
    if (["collect_feeds", "configure_feed_collection", "issue_feed_scheduler", "issue", "revoke", "set_enabled",
      "set_scheduled_publishing", "set_limits", "save_publisher"].includes(String(input.action))) {
      if (!founder) throw new AutomationError("Only the Founder can manage automation credentials and ingestion.", 403);
      if (input.action === "collect_feeds") return automationResponse(await collectPublisherFeeds(db, { founder: uid }));
      if (input.action === "configure_feed_collection") return automationResponse(await configureFeedCollection(db, uid, input));
      return automationResponse(await configureAutomation(db, uid, input));
    }
    return automationResponse(await reviewAutomationDraft(db, uid, input));
  } catch (error) {
    return automationFailure(error);
  }
}
