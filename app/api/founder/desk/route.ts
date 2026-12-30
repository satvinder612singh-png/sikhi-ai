import { founderOnly, readJson, reply } from "@/lib/founder/access";
import { sitePages } from "@/lib/desk/search";
import { readDesk, setItems, setPlan } from "@/lib/desk/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The list of everything on the desk. With `?site=1`, the pages of the website in short. */
export const GET = (req: Request) => founderOnly(req, async ({ db }) => (new URL(req.url).searchParams.get("site") ? reply({ ok: true, pages: await sitePages() }) : reply({ ok: true, ...(await readDesk(db)) })));
/** Changes the details or the standing of one or more records, or the number of planned batches. */
export const POST = (req: Request) => founderOnly(req, async ({ db }) => {
  const body = await readJson(req, 1_000_000); if (typeof body.plan === "string") { await setPlan(db, body.plan, Number(body.count)); return reply({ ok: true }); }
  return reply({ ok: true, done: await setItems(db, Array.isArray(body.ids) ? body.ids.map(String) : [], (body.set ?? {}) as Record<string, unknown>) });
});
