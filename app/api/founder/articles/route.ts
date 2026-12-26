import { founderOnly, readJson, Refused, reply } from "@/lib/founder/access";
import { createArticle, listFounderArticles } from "@/lib/founder/articles-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Every article, with its state. Texts are not included. */
export const GET = (req: Request) => founderOnly(req, async ({ db, uid }) => reply({ ok: true, articles: await listFounderArticles(db, uid) }));

/** Starts an article: empty, imported from a Markdown file, or filled from a research file. Nothing is published. */
export const POST = (req: Request) => founderOnly(req, async (founder) => {
  const body = await readJson(req);
  const from = body.from as { id?: unknown; part?: unknown } | undefined;
  const imported = body.import as { title?: unknown; body?: unknown; summary?: unknown; khoji_ids?: unknown } | undefined;
  if (from && (typeof from.id !== "string" || (from.part !== "full" && from.part !== "levels"))) throw new Refused("Choose a research file.");
  if (imported && typeof imported.body !== "string") throw new Refused("Choose a Markdown or text file.");
  const made = await createArticle(founder.db, founder, {
    title: typeof body.title === "string" ? body.title : "",
    ...(from ? { from: from as { id: string; part: "full" | "levels" } } : {}),
    ...(imported ? {
      import: {
        title: typeof imported.title === "string" ? imported.title : "",
        body: imported.body as string,
        summary: typeof imported.summary === "string" ? imported.summary : "",
        khoji_ids: Array.isArray(imported.khoji_ids) ? imported.khoji_ids.filter((x): x is string => typeof x === "string") : [],
      },
    } : {}),
  });
  return reply({ ok: true, id: made.id }, 201);
});
