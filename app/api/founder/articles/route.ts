import { founderOnly, readJson, Refused, reply } from "@/lib/founder/access";
import { createArticle, listFounderArticles } from "@/lib/founder/articles-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Every article, with its state. Texts are not included. */
export const GET = (req: Request) => founderOnly(req, async ({ db, uid }) => reply({ ok: true, articles: await listFounderArticles(db, uid) }));

/** Starts an article: empty, or filled from a research file. Nothing is published. */
export const POST = (req: Request) => founderOnly(req, async (founder) => {
  const body = await readJson(req), from = body.from as { id?: unknown; part?: unknown } | undefined;
  if (from && (typeof from.id !== "string" || (from.part !== "full" && from.part !== "levels"))) throw new Refused("Choose a research file.");
  const made = await createArticle(founder.db, founder, { title: typeof body.title === "string" ? body.title : "", ...(from ? { from: from as { id: string; part: "full" | "levels" } } : {}) });
  return reply({ ok: true, id: made.id }, 201);
});
