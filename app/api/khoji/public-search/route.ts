import { NextResponse } from "next/server";
import { readPublicKhoji } from "@/lib/knowledge/public-khoji";
import { searchChapters } from "@/lib/knowledge/search";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Searches the published chapters only. */
export function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return NextResponse.json({ ok: true, results: searchChapters(readPublicKhoji().data.documents, q) }, { headers: { "Cache-Control": "public, max-age=300" } });
}
