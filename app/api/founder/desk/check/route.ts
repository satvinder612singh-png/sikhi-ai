import { founderOnly, readJson, reply } from "@/lib/founder/access";
import { answerRow, answersOf } from "@/lib/desk/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The Founder's answers to a list that has to be checked. They are only written down. Nothing else changes. */
export const GET = (req: Request) => founderOnly(req, async ({ db }) => reply({ ok: true, answers: await answersOf(db, (new URL(req.url).searchParams.get("id") ?? "").replace(/[^\w.-]/g, "") || "none") }));
export const POST = (req: Request) => founderOnly(req, async ({ db }) => { const b = await readJson(req, 20_000); return reply({ ok: true, answer: await answerRow(db, String(b.id), String(b.row), b.a, b.note) }); });
