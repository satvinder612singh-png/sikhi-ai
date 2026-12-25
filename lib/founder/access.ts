import { NextResponse } from "next/server";
import type { Firestore } from "firebase-admin/firestore";
import { getSafeAdminDb, getVerifiedUserWithRole } from "@/lib/firebase/admin";

const headers = { "Cache-Control": "private, no-store, max-age=0", Vary: "Authorization" };
export const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
/** A refusal with a message meant for the person using the page. */
export class Refused extends Error {
  constructor(message: string, public status = 400, public extra: Record<string, unknown> = {}) { super(message); }
}
export type Founder = { db: Firestore; uid: string; name: string };

/**
 * Runs an action for the Founder only. The check happens here, on the server, for every request: the sign-in token
 * must be fresh, its email verified and on the Founder list, and the account not signed out elsewhere. Cookies are not
 * accepted, so another website cannot trigger these actions in a signed-in browser.
 */
export async function founderOnly(req: Request, action: (founder: Founder) => Promise<Response>): Promise<Response> {
  const auth = await getVerifiedUserWithRole(req, true);
  if (!auth.user) return reply({ ok: false, error: "Sign in again to continue." }, 401);
  if (!auth.isAdmin) return reply({ ok: false, error: "Only the Founder can open this." }, 403);
  const { db } = getSafeAdminDb();
  if (!db) return reply({ ok: false, error: "The database cannot be reached. Try again shortly." }, 503);
  try {
    return await action({ db, uid: auth.user.id, name: "Founder" });
  } catch (error) {
    if (error instanceof Refused) return reply({ ok: false, error: error.message, ...error.extra }, error.status);
    console.error("Founder action failed:", error instanceof Error ? error.message : "unknown");
    return reply({ ok: false, error: "That did not work, and nothing was changed. Try again." }, 500);
  }
}
export async function readJson(req: Request, limit = 2_000_000): Promise<Record<string, unknown>> {
  const raw = await req.text();
  if (raw.length > limit) throw new Refused("This is too large to save.", 413);
  try { const body = JSON.parse(raw) as unknown; if (body && typeof body === "object" && !Array.isArray(body)) return body as Record<string, unknown>; } catch { /* refused below */ }
  throw new Refused("The request could not be read.");
}
