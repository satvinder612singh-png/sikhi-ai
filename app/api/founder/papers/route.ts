import { founderOnly, readJson, reply } from "@/lib/founder/access";
import { decideGeneral, listPapers, loadChecks, openPoints } from "@/lib/papers/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Every chapter, and whether it is a paper yet; or every open point (?open). */
export const GET = (req: Request) => founderOnly(req, async ({ db }) => reply(new URL(req.url).searchParams.has("open") ? { ok: true, open: await openPoints(db) } : { ok: true, papers: await listPapers(db) }));

/** Adds the private list of open corrections and claims, or records a decision about a general one. Readers never see either. */
export const POST = (req: Request) => founderOnly(req, async (founder) => {
  const body = await readJson(req, 8_000_000);
  if (body.action !== "general") return reply({ ok: true, loaded: await loadChecks(founder.db, founder, body) });
  await decideGeneral(founder.db, founder, body);
  return reply({ ok: true, open: await openPoints(founder.db) });
});
