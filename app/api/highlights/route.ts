import { NextResponse } from "next/server";
import { getSafeAdminDb, getVerifiedUserWithRole } from "@/lib/firebase/admin";
import { cleanHighlight, cleanList, HL_COLOURS, HL_MOST, type Highlight } from "@/lib/highlights";

export const dynamic = "force-dynamic";
const HEAD = { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" }, BOX = "user_highlights", FULL = 900_000;
const say = (error: string, status: number) => NextResponse.json({ error }, { status, headers: HEAD });
const listOf = (d: unknown): Highlight[] => { try { return cleanList(JSON.parse(String((d as { json?: string } | undefined)?.json ?? "[]"))); } catch { return []; } };

/** Everyone reads and changes only their own highlights. Whose they are comes from the sign-in, never from the request. */
async function me(req: Request) { const a = await getVerifiedUserWithRole(req); if (!a.user) return { no: say("Sign in to see your highlights.", 401) }; if (a.isRestricted) return { no: say("This account is currently restricted.", 403) }; const { db } = getSafeAdminDb(); return db ? { db, ref: db.collection(BOX).doc(a.user.id) } : { no: say("Your highlights could not be reached. Please try again.", 503) }; }

export async function GET(req: Request) {
  try { const m = await me(req); if (m.no) return m.no; const s = await m.ref.get(); return NextResponse.json({ list: s.exists ? listOf(s.data()) : [] }, { headers: HEAD }); } catch (e) { console.error("highlights", e instanceof Error ? e.message : e); return say("Your highlights could not be read just now.", 503); }
}
type Ask = { do?: string; item?: unknown; items?: unknown; id?: unknown; colour?: unknown };
export async function POST(req: Request) {
  const site = req.headers.get("sec-fetch-site"); if (site && site !== "same-origin") return say("This has to be done on the website itself.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > 1_000_000) return say("This is too much at once.", 413);
  let b: Ask; try { b = (await req.json()) as Ask; } catch { return say("This could not be read.", 400); }
  try {
    const m = await me(req); if (m.no) return m.no; const add = b.do === "add" ? [cleanHighlight(b.item)] : b.do === "merge" ? cleanList(b.items) : []; if (add.includes(null) || !["add", "merge", "remove", "colour"].includes(String(b.do)) || (b.do === "colour" && !HL_COLOURS.some((c) => c.id === b.colour))) return say("This could not be marked.", 422);
    const out = await m.db.runTransaction(async (tx) => {
      const s = await tx.get(m.ref); let l = s.exists ? listOf(s.data()) : [];
      if (b.do === "remove") l = l.filter((h) => h.id !== b.id); else if (b.do === "colour") l = l.map((h) => (h.id === b.id ? { ...h, colour: b.colour as Highlight["colour"] } : h)); else { const had = new Set(l.map((h) => h.id)); l = [...l, ...(add as Highlight[]).filter((h) => !had.has(h.id))]; }
      const json = JSON.stringify(l); if (add.length && (l.length > HL_MOST || json.length > FULL)) return null; tx.set(m.ref, { json, updated_at: new Date().toISOString() }); return l.length;
    });
    return out === null ? say(`You have ${HL_MOST} highlights, which is the most there can be. Take some away on your highlights page first.`, 422) : NextResponse.json({ ok: true, count: out }, { headers: HEAD });
  } catch (e) { console.error("highlights", e instanceof Error ? e.message : e); return say("This could not be saved just now. Please try again.", 503); }
}
/** Takes every highlight away. */
export async function DELETE(req: Request) { const site = req.headers.get("sec-fetch-site"); if (site && site !== "same-origin") return say("This has to be done on the website itself.", 403); try { const m = await me(req); if (m.no) return m.no; await m.ref.delete(); return NextResponse.json({ ok: true }, { headers: HEAD }); } catch { return say("This could not be done just now.", 503); } }
