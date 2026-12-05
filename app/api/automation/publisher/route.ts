import { getSafeAdminDb, getVerifiedUserWithRole } from "@/lib/firebase/admin";
import { automationFailure, automationJson, automationResponse } from "@/lib/automation-http";
import { AutomationError, parseAutomationReport } from "@/lib/automation-input";
import { requestAutomationSourceChange, submitAutomationDrafts } from "@/lib/automation-store";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const auth = await getVerifiedUserWithRole(req, true);
    if (!auth.user) throw new AutomationError("Firebase sign-in is required.", 401);
    if (auth.role !== "verified_organizer" || !auth.user.emailVerified || auth.isRestricted) {
      throw new AutomationError("A verified organiser account is required.", 403);
    }
    const payload = await automationJson(req);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new AutomationError("Expected an action object.");
    const input = payload as Record<string, unknown>;
    const { db } = getSafeAdminDb();
    if (!db) throw new AutomationError("Automation Centre is temporarily unavailable.", 503);
    if (input.action === "request_source_change") {
      return automationResponse(await requestAutomationSourceChange(db, auth.user.id, false, input), 201);
    }
    if (input.action !== "submit" || typeof input.publisherId !== "string") {
      throw new AutomationError("Choose an approved publisher and submit an items array.");
    }
    return automationResponse(await submitAutomationDrafts(db, parseAutomationReport(input.report), {
      organizer: auth.user.id, publisherId: input.publisherId,
    }), 201);
  } catch (error) {
    return automationFailure(error);
  }
}
