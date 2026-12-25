import { founderOnly, readJson, Refused, reply } from "@/lib/founder/access";
import { addResearchFile, listResearch } from "@/lib/founder/research";
import { checkResearchPackage } from "@/lib/khoji/research-package";
import { importResearch } from "@/lib/khoji/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Every research file, whatever its status. */
export const GET = (req: Request) => founderOnly(req, async ({ db }) => reply({ ok: true, files: await listResearch(db) }));

/** Adds a research package, or a single text. Nothing in either can arrive approved or published. */
export const POST = (req: Request) => founderOnly(req, async (founder) => {
  const body = await readJson(req, 8 * 1024 * 1024);
  if (typeof body.markdown === "string") return reply({ ok: true, id: await addResearchFile(founder.db, founder, { title: String(body.title ?? ""), markdown: body.markdown }) }, 201);
  const checked = checkResearchPackage(body);
  if (!checked.ok) throw new Refused("This file did not pass its checks. Nothing was added.", 400, { details: checked.errors });
  return reply({ ok: true, counts: checked.counts, result: await importResearch(founder.db, checked.items, founder.uid) });
});
