import { NextRequest } from "next/server";
import { asFounder, reply } from "@/lib/khoji/founder-access";
import { extractLevels } from "@/lib/khoji/research-package";
import { readResearchText } from "@/lib/khoji/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** One research document in full, with its reading levels, for the Founder. */
export async function GET(req: NextRequest) {
  return asFounder(req, async (db) => {
    const id = req.nextUrl.searchParams.get("id") || "";
    if (!/^[a-z0-9-]{1,80}$/.test(id)) return reply({ ok: false, error: "Choose a document." }, 400);
    const markdown = await readResearchText(db, id);
    return markdown === null ? reply({ ok: false, error: "That document has no text here." }, 404) : reply({ ok: true, markdown, levels: extractLevels(markdown) });
  });
}
