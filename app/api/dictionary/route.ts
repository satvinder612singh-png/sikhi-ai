import { NextResponse } from "next/server";
import { blanks, cards, everyLine, home, letterWords, mayOpen, readSettings, saveEdit, saveSettings, search, study, uploadPack, whoAsks, wordView } from "@/lib/words/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store, max-age=0", Vary: "Cookie, Authorization" } });
const fromElsewhere = (req: Request) => { const site = req.headers.get("sec-fetch-site"); return Boolean(site && site !== "same-origin" && site !== "none"); };
const failed = (e: unknown) => json({ ok: false, error: e instanceof Error ? e.message : "That did not work." }, 422);
const list = (s: string | null) => (s ?? "").split(",").map((w) => w.trim()).filter(Boolean).slice(0, 120);

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams, who = await mayOpen(req), word = p.get("word"), letter = p.get("letter");
  // Asked by the reader page for everyone, so "no" is an ordinary answer here.
  if (p.has("open")) return json({ ok: true, open: Boolean(who), editor: Boolean(who?.editor) });
  if (p.has("settings")) { const me = who ?? (await whoAsks(req)); return me.founder ? json({ ok: true, settings: await readSettings() }) : json({ ok: false, error: "Only the Founder can open this." }, 403); }
  if (!who) return json({ ok: false, error: "Not found." }, 404);
  try {
    if (p.has("q")) return json({ ok: true, ...(await search(who, p.get("q")!)) });
    if (p.has("lines")) { const lines = await everyLine(who, p.get("lines")!.normalize("NFC"), Number(p.get("page")) || 0); return lines ? json({ ok: true, lines }) : json({ ok: false, error: "This word is not in the dictionary yet." }, 200); }
    if (word) { const view = await wordView(who, word); return view ? json({ ok: true, view }) : json({ ok: false, missing: true, error: "This word is not in the dictionary yet." }, 200); }
    if (p.has("blanks")) return who.editor ? json({ ok: true, list: await blanks(who, Number(p.get("page")) || 0, p.get("letter")) }) : json({ ok: false, error: "Not found." }, 404);
    if (letter) return json({ ok: true, list: await letterWords(who, letter, Math.max(0, Number(p.get("page")) || 0), p.get("every") === "1") });
    if (p.has("study")) return json({ ok: true, cards: await study(who, p.get("study") ? list(p.get("study")) : null) });
    if (p.has("words")) return json({ ok: true, words: await cards(who, list(p.get("words"))) });
    return json({ ok: true, home: await home(who) });
  } catch (e) { return failed(e); }
}

/** Page editors and the Founder correct or hide one word. */
export async function PUT(req: Request) {
  if (fromElsewhere(req)) return json({ ok: false, error: "This request came from another site." }, 403);
  const who = await whoAsks(req);
  if (!who.editor) return json({ ok: false, error: "Sign in as a page editor first." }, 403);
  try { const b = (await req.json()) as { word?: string; set?: Record<string, unknown> }; return json({ ok: true, view: await saveEdit(who, String(b.word ?? ""), b.set ?? {}) }); } catch (e) { return failed(e); }
}

/** The Founder's switches, and the dictionary file. */
export async function POST(req: Request) {
  if (fromElsewhere(req)) return json({ ok: false, error: "This request came from another site." }, 403);
  const who = await whoAsks(req);
  if (!who.founder) return json({ ok: false, error: "Only the Founder can do this." }, 403);
  try {
    if (req.headers.get("content-type")?.includes("application/json")) return json({ ok: true, settings: await saveSettings(who, (await req.json()) as object) });
    if (Number(req.headers.get("content-length")) > 20_000_000) throw new Error("This file is too large.");
    return json({ ok: true, ...(await uploadPack(who, Buffer.from(await req.arrayBuffer()))) });
  } catch (e) { return failed(e); }
}
