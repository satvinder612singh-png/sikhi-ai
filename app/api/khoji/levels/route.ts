import { NextRequest, NextResponse } from "next/server";
import { getSafeAdminDb } from "@/lib/firebase/admin";
import { readPublishedLevels } from "@/lib/khoji/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The reading levels of one published location file. */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") || "";
  const headers = { "Cache-Control": "no-store" };
  if (!/^[a-z0-9-]{1,80}$/.test(id)) return NextResponse.json({ ok: false }, { status: 400, headers });
  const { db } = getSafeAdminDb();
  if (!db) return NextResponse.json({ ok: false }, { status: 503, headers });
  try {
    const levels = await readPublishedLevels(db, id);
    return levels ? NextResponse.json({ ok: true, levels }, { headers }) : NextResponse.json({ ok: false }, { status: 404, headers });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503, headers });
  }
}
