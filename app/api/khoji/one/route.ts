import { NextResponse } from "next/server";
import { detail, inChapters, isFounder, mayOpen, network } from "@/lib/khoji-one/store";
import { isClosedHref } from "@/lib/page-visibility";
import { readHiddenPages } from "@/lib/page-visibility-server";

export const dynamic = "force-dynamic";
const HEAD = { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" };

/** The records behind every view of Khoji. Visitors get only what is public; the Founder can also ask for the visitor’s view. */
export async function GET(req: Request) {
  const founder = await isFounder(req), url = new URL(req.url), no = () => NextResponse.json({ error: "Not found" }, { status: 404, headers: HEAD });
  if (!(await mayOpen(founder)) || (!founder && isClosedHref("/khoji", await readHiddenPages()))) return no();
  const all = founder && url.searchParams.get("as") !== "visitor", id = url.searchParams.get("id"), q = url.searchParams.get("q");
  try {
    if (id !== null) { const d = await detail(all, id.slice(0, 120)); return d ? NextResponse.json(d, { headers: HEAD }) : no(); }
    if (q !== null) return NextResponse.json({ found: await inChapters(all, q.slice(0, 120)) }, { headers: HEAD });
    return NextResponse.json({ ...(await network(all)), ...(founder ? { founder: true } : {}) }, { headers: HEAD });
  } catch (e) { console.error("khoji", e instanceof Error ? e.message : e); return NextResponse.json({ error: "Khoji could not be read just now. Please try again." }, { status: 503, headers: HEAD }); }
}
