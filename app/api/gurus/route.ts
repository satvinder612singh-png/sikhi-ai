import { NextResponse } from "next/server";
import { isFounder, move, progress, readSettings, records, Refused, saveEdit, uploadPack, type Step } from "@/lib/gurus/store";
import { KINDS, type Kind } from "@/lib/gurus/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store, max-age=0", Vary: "Cookie, Authorization", "X-Robots-Tag": "noindex, nofollow" } });
const fromElsewhere = (req: Request) => { const site = req.headers.get("sec-fetch-site"); return Boolean(site && site !== "same-origin" && site !== "none"); };
const failed = (e: unknown) => json({ ok: false, error: e instanceof Refused ? e.message : "That did not work. Try again." }, e instanceof Refused ? 422 : 500);
const nothing = () => json({ ok: false, error: "Not found." }, 404);

/** This whole address belongs to the Founder. For everyone else there is nothing here, also after publishing: visitors read the pages. */
export async function GET(req: Request) {
  if (!(await isFounder(req))) return nothing();
  const p = new URL(req.url).searchParams, guru = p.get("guru"), kind = p.get("kind") as Kind;
  try { return guru ? (KINDS.includes(kind) ? json({ ok: true, records: await records(true, guru, kind) }) : nothing()) : json({ ok: true, settings: await readSettings(), progress: await progress(true) }); } catch (e) { return failed(e); }
}
/** Corrects the words of one record. */
export async function PUT(req: Request) {
  if (fromElsewhere(req)) return json({ ok: false, error: "This request came from another site." }, 403);
  if (!(await isFounder(req))) return nothing();
  try { const b = (await req.json()) as { id?: string; set?: Record<string, unknown> }; return json({ ok: true, entry: await saveEdit(true, String(b.id ?? ""), b.set ?? {}) }); } catch (e) { return failed(e); }
}
/** Moves, hides or publishes records, or takes a new research file. */
export async function POST(req: Request) {
  if (fromElsewhere(req)) return json({ ok: false, error: "This request came from another site." }, 403);
  if (!(await isFounder(req))) return nothing();
  try {
    if (req.headers.get("content-type")?.includes("application/json")) { const r = await move(true, (await req.json()) as Step); return json({ ok: true, ...r, progress: await progress(true) }); }
    if (Number(req.headers.get("content-length")) > 20_000_000) throw new Refused("This file is too large.");
    return json({ ok: true, ...(await uploadPack(true, Buffer.from(await req.arrayBuffer()))), progress: await progress(true) });
  } catch (e) { return failed(e); }
}
