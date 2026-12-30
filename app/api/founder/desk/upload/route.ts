import { founderOnly, readJson, Refused, reply } from "@/lib/founder/access";
import { checkUpload, finishUpload, reportOf, takeTexts } from "@/lib/desk/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The report of an earlier upload. */
export const GET = (req: Request) => founderOnly(req, async ({ db }) => reply({ ok: true, report: await reportOf(db, new URL(req.url).searchParams.get("id") ?? "") }));
/** Look first, then send the words that are missing, then finish. Every step can be done again without harm. */
export const POST = (req: Request) => founderOnly(req, async ({ db }) => {
  const body = await readJson(req, 28_000_000), id = String(body.id ?? "");
  switch (body.do) {
    case "check": return reply({ ok: true, ...(await checkUpload(db, body)) });
    case "words": return reply({ ok: true, taken: await takeTexts(db, id, body.words) });
    case "finish": { const from = Number(body.from) || 0; if (from < 0) throw new Refused("That is not a step."); return reply({ ok: true, ...(await finishUpload(db, id, from)) }); }
    default: throw new Refused("That is not a step.");
  }
});
