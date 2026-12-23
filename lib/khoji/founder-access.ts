import { NextResponse } from "next/server";
import type { Firestore } from "firebase-admin/firestore";
import { getSafeAdminDb, getVerifiedUserWithRole } from "@/lib/firebase/admin";

const headers = { "Cache-Control": "private, no-store, max-age=0", Vary: "Authorization" };
export const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });

/**
 * Runs a research action for the Founder only. The check happens here, on the server, for every request, using the
 * sign-in token rather than a cookie, so another site cannot trigger these actions in a signed-in browser.
 */
export async function asFounder(req: Request, action: (db: Firestore, uid: string) => Promise<Response>): Promise<Response> {
  const auth = await getVerifiedUserWithRole(req, true);
  if (!auth.user) return reply({ ok: false, error: "Sign in to continue." }, 401);
  if (!auth.isAdmin) return reply({ ok: false, error: "Only the Founder can open this." }, 403);
  const { db } = getSafeAdminDb();
  if (!db) return reply({ ok: false, error: "The research library is unavailable. Try again shortly." }, 503);
  try {
    return await action(db, auth.user.id);
  } catch (error) {
    console.error("Khoji research action failed", error instanceof Error ? error.name : "unknown");
    return reply({ ok: false, error: "That did not work. Nothing was published. Try again." }, 500);
  }
}
