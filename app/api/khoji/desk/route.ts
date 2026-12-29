import { NextResponse } from "next/server";
import { history, isFounder, proposals, readOne, Refused, step, type Step, waiting } from "@/lib/khoji-one/store";

export const dynamic = "force-dynamic";
const HEAD = { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" };
const no = () => NextResponse.json({ error: "Not found" }, { status: 404, headers: HEAD });

export async function GET(req: Request) {
  const founder = await isFounder(req); if (!founder) return no();
  const [one, pairs, log, wait] = await Promise.all([readOne(), proposals(founder), history(founder), waiting(founder)]); return NextResponse.json({ open: one.open, pairs, log, places: wait.places, questions: wait.open }, { headers: HEAD });
}
export async function POST(req: Request) {
  const founder = await isFounder(req); if (!founder) return no();
  const site = req.headers.get("sec-fetch-site"); if (site && site !== "same-origin") return NextResponse.json({ error: "This has to be done on the website itself." }, { status: 403, headers: HEAD });
  if (Number(req.headers.get("content-length") ?? 0) > 8_000_000) return NextResponse.json({ error: "This file is too large." }, { status: 413, headers: HEAD });
  let body: Step; try { body = (await req.json()) as Step; } catch { return NextResponse.json({ error: "This could not be read." }, { status: 400, headers: HEAD }); }
  try { return NextResponse.json({ ok: true, ...(await step(founder, body)) }, { headers: HEAD }); }
  catch (e) { if (e instanceof Refused) return NextResponse.json({ error: e.message }, { status: 422, headers: HEAD }); console.error("khoji desk", e instanceof Error ? e.message : e); return NextResponse.json({ error: "It could not be saved. Please try again." }, { status: 503, headers: HEAD }); }
}
