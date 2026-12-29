import { NextResponse } from "next/server";
import { Refused } from "@/lib/gurus/store";
import { readOld, readText, sentTexts, writerOf, writeText, type Write } from "@/lib/khoji-one/texts";

export const dynamic = "force-dynamic";
const HEAD = { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" };
const no = () => NextResponse.json({ error: "Not found" }, { status: 404, headers: HEAD });
const failed = (e: unknown) => { if (e instanceof Refused) return NextResponse.json({ error: e.message }, { status: 422, headers: HEAD }); console.error("khoji text", e instanceof Error ? e.message : e); return NextResponse.json({ error: "This could not be done just now. Your words are still on this page. Please try again." }, { status: 503, headers: HEAD }); };

/** The text of a page, ready to be written on. Only for the Founder and people the Founder made scholars. */
export async function GET(req: Request) {
  const w = await writerOf(req); if (!w) return no(); const q = new URL(req.url).searchParams, id = q.get("id")?.slice(0, 160), v = q.get("v");
  try { if (q.has("sent")) return NextResponse.json({ sent: await sentTexts(w) }, { headers: HEAD }); if (!id) return no(); return NextResponse.json(v ? { text: await readOld(w, id, v) } : await readText(w, id), { headers: HEAD }); } catch (e) { return failed(e); }
}
export async function POST(req: Request) {
  const w = await writerOf(req); if (!w) return no(); const site = req.headers.get("sec-fetch-site"); if (site && site !== "same-origin") return NextResponse.json({ error: "This has to be done on the website itself." }, { status: 403, headers: HEAD });
  if (Number(req.headers.get("content-length") ?? 0) > 1_000_000) return NextResponse.json({ error: "This is too long to save." }, { status: 413, headers: HEAD });
  let body: Write; try { body = (await req.json()) as Write; } catch { return NextResponse.json({ error: "This could not be read." }, { status: 400, headers: HEAD }); }
  try { return NextResponse.json({ ok: true, ...(await writeText(w, body)) }, { headers: HEAD }); } catch (e) { return failed(e); }
}
