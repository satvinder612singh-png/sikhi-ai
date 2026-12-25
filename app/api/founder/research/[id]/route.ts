import { founderOnly, reply } from "@/lib/founder/access";
import { readResearchFile } from "@/lib/founder/research";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The complete text of one research file, with its corrections, sources and claims. */
export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) => founderOnly(req, async ({ db }) => reply({ ok: true, file: await readResearchFile(db, (await params).id) }));
