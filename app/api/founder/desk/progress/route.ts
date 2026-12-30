import { founderOnly, reply } from "@/lib/founder/access";
import { progress } from "@/lib/desk/progress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = (req: Request) => founderOnly(req, async ({ db }) => reply({ ok: true, ...(await progress(db)) }));
