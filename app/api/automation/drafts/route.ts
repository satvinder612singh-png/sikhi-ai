import { getSafeAdminDb } from "@/lib/firebase/admin";
import { automationFailure, automationJson, automationResponse } from "@/lib/automation-http";
import { AutomationError, parseAutomationReport } from "@/lib/automation-input";
import { submitAutomationDrafts } from "@/lib/automation-store";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const bearer = /^Bearer (lsdraft_[a-f0-9]{24}_[a-f0-9]{64}\.[a-f0-9]{64})$/.exec(req.headers.get("authorization") || "");
    if (!bearer) throw new AutomationError("A scoped automation credential is required.", 401);
    const body = await automationJson(req);
    if (typeof body === "string") throw new AutomationError("Send a JSON items array.");
    const drafts = parseAutomationReport(body);
    const { db } = getSafeAdminDb();
    if (!db) throw new AutomationError("Automation Centre is temporarily unavailable.", 503);
    const result = await submitAutomationDrafts(db, drafts, { token: bearer[1] });
    // A submitted agent can count accepted rows but cannot discover existing draft IDs.
    return automationResponse({ accepted: result.created.length, duplicates: result.duplicates }, result.created.length ? 201 : 200);
  } catch (error) {
    return automationFailure(error);
  }
}
