import { NextResponse } from "next/server";
import { getSafeAdminDb } from "@/lib/firebase/admin";
import { readPublished } from "@/lib/khoji/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Research entries the Founder has published. Drafts and held records are never part of this answer. */
export async function GET() {
  const { db } = getSafeAdminDb();
  if (!db) return NextResponse.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  try {
    return NextResponse.json({ ok: true, ...(await readPublished(db)) }, { headers: { "Cache-Control": "public, max-age=30" } });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
