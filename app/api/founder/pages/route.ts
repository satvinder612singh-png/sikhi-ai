import { founderOnly, readJson, reply } from "@/lib/founder/access";
import { hiddenPages, setPageHidden } from "@/lib/founder/pages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Which whole pages visitors can open. */
export const GET = (req: Request) => founderOnly(req, async ({ db }) => reply({ ok: true, hidden: await hiddenPages(db) }));
export const POST = (req: Request) => founderOnly(req, async (founder) => { const body = await readJson(req, 2_000); return reply({ ok: true, hidden: await setPageHidden(founder, body.page, body.hide) }); });
