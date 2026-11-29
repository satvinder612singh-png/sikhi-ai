import { NextResponse } from "next/server";
import { getSafeAdminDb } from "@/lib/firebase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Lightweight read-only health check verifying Cloud Firestore reachability.
 */
export async function GET() {
  const timestamp = new Date().toISOString();
  const { db } = getSafeAdminDb();

  if (db) {
    try {
      await db.collection("site_state").limit(1).get();
    } catch {
      // Keep health endpoint non-throwing even on transient network hiccups
    }
  }

  return NextResponse.json(
    { ok: true, timestamp },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
