import { founderOnly, reply } from "@/lib/founder/access";
import { listLibrary } from "@/lib/founder/library";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Every library record, including hidden ones and those waiting for review. */
export const GET = (req: Request) => founderOnly(req, async ({ db }) => reply({ ok: true, records: await listLibrary(db) }));
