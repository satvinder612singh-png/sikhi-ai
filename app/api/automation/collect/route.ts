import { getSafeAdminDb } from "@/lib/firebase/admin";
import { automationFailure, automationResponse } from "@/lib/automation-http";
import { AutomationError } from "@/lib/automation-input";
import { collectPublisherFeeds } from "@/lib/feed-collector";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const bearer = /^Bearer (lsdraft_[a-f0-9]{24}_[a-f0-9]{64}\.[a-f0-9]{64})$/.exec(req.headers.get("authorization") || "");
    if (!bearer) throw new AutomationError("A scoped feed scheduler credential is required.", 401);
    const { db } = getSafeAdminDb();
    if (!db) throw new AutomationError("Automation Centre is temporarily unavailable.", 503);
    return automationResponse(await collectPublisherFeeds(db, { token: bearer[1] }));
  } catch (error) {
    return automationFailure(error);
  }
}
