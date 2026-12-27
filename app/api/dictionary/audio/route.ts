import { mayOpen, readAudio, removeAudio, saveAudio, whoAsks } from "@/lib/words/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Only recordings that a named person has checked are kept, so whatever plays here has been checked. */
export async function GET(req: Request) {
  const who = await mayOpen(req), word = new URL(req.url).searchParams.get("word") ?? "", sound = who && (await readAudio(who, word).catch(() => null));
  return sound ? new Response(new Uint8Array(sound.data), { headers: { "Content-Type": sound.type, "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff", "Accept-Ranges": "none" } }) : json({ ok: false, error: "Not found." }, 404);
}
async function change(req: Request, action: "save" | "remove") {
  const site = req.headers.get("sec-fetch-site"), p = new URL(req.url).searchParams, word = p.get("word") ?? "";
  if (site && site !== "same-origin" && site !== "none") return json({ ok: false, error: "This request came from another site." }, 403);
  const who = await whoAsks(req);
  if (!who.editor) return json({ ok: false, error: "Sign in as a page editor first." }, 403);
  try {
    if (action === "remove") return json({ ok: true, view: await removeAudio(who, word) });
    if (Number(req.headers.get("content-length")) > 1_000_000) throw new Error("Use a short recording, under 700 KB.");
    return json({ ok: true, view: await saveAudio(who, word, req.headers.get("content-type") ?? "", p.get("by") ?? "", Buffer.from(await req.arrayBuffer())) });
  } catch (e) { return json({ ok: false, error: e instanceof Error ? e.message : "That did not work." }, 422); }
}
export const PUT = (req: Request) => change(req, "save");
export const DELETE = (req: Request) => change(req, "remove");
