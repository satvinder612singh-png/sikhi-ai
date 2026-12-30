import { founderOnly, readJson, Refused, reply } from "@/lib/founder/access";
import { copyDesk, PLACES, readPlace } from "@/lib/desk/keep";
import { everyAnswer, everyDraft, history, readContent } from "@/lib/desk/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What the button “Download all my research” collects, a part at a time, and the copy that the desk makes of itself. */
export const POST = (req: Request) => founderOnly(req, async ({ db }) => {
  const body = await readJson(req, 1_000_000), list = Array.isArray(body.list) ? body.list.map(String).slice(0, 1000) : [];
  switch (body.do) {
    case "words": { const out: Record<string, unknown> = {}; let size = 0; for (let i = 0; i < list.length && size < 5_000_000; i += 8) for (const [sha, c] of await Promise.all(list.slice(i, i + 8).map(async (s) => [s, await readContent(db, s)] as const))) { out[sha] = c; size += JSON.stringify(c).length; } return reply({ ok: true, words: out }); }
    case "past": return reply({ ok: true, past: await history(db, list) });
    case "own": return reply({ ok: true, drafts: await everyDraft(db), answers: await everyAnswer(db), places: PLACES });
    case "place": return reply({ ok: true, ...(await readPlace(db, String(body.place), Number(body.from) || 0)) });
    case "copy": return reply({ ok: true, ...(await copyDesk(db)) });
    default: throw new Refused("That is not a step.");
  }
});
