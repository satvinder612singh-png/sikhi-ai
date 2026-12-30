import { founderOnly, reply } from "@/lib/founder/access";
import { search, tidy } from "@/lib/desk/search";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = (req: Request) => founderOnly(req, async ({ db }) => reply({ ok: true, ...(await search(db, new URL(req.url).searchParams.get("q") ?? "")) }));
/** Makes new research ready for searching, a part at a time. */
export const POST = (req: Request) => founderOnly(req, async ({ db }) => reply({ ok: true, left: await tidy(db) }));
