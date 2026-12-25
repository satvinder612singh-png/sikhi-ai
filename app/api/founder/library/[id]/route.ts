import { founderOnly, readJson, Refused, reply } from "@/lib/founder/access";
import { openLibraryRecord, restoreLibraryRecord, saveLibraryRecord, showLibraryRecord } from "@/lib/founder/library";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

/** One record's details, and the details it had before. */
export const GET = (req: Request, { params }: Context) => founderOnly(req, async ({ db }) => reply({ ok: true, record: await openLibraryRecord(db, (await params).id) }));

/** Changes the details, hides or shows the record, or puts earlier details back. */
export const POST = (req: Request, { params }: Context) => founderOnly(req, async (founder) => {
  const { id } = await params, body = await readJson(req, 100_000), { db } = founder;
  switch (body.action) {
    case "save": if (typeof body.stamp !== "string") throw new Refused("Open the record again, then retry."); await saveLibraryRecord(db, founder, id, body.details, body.stamp); break;
    case "restore": await restoreLibraryRecord(db, founder, id, String(body.version ?? "")); break;
    case "hide": case "show": await showLibraryRecord(db, founder, id, body.action === "show"); break;
    default: throw new Refused("Unknown action.");
  }
  return reply({ ok: true, record: await openLibraryRecord(db, id) });
});
