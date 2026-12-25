import { revalidatePath } from "next/cache";
import { founderOnly, readJson, Refused, reply } from "@/lib/founder/access";
import { cleanFields } from "@/lib/founder/articles";
import { archiveArticle, checkArticle, featureArticle, openArticle, publishArticle, readVersion, restoreVersion, saveArticle, takeLiveText, unpublishArticle } from "@/lib/founder/articles-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
const revOf = (body: Record<string, unknown>) => { if (!Number.isInteger(body.rev)) throw new Refused("Open the article again, then retry."); return body.rev as number; };
/** Pages that list or show articles are rebuilt on their next visit. */
const renew = (slug?: string) => { for (const path of ["/articles", "/sikhstacks", "/", "/sitemap.xml", ...(slug ? [`/articles/${slug}`, `/sikhstacks/${slug}`] : [])]) try { revalidatePath(path); } catch { /* the pages also refresh on their own */ } };

/** The private working copy, one saved version of it (?version=), or what to know before publishing (?checks). */
export const GET = (req: Request, { params }: Context) => founderOnly(req, async (founder) => {
  const { id } = await params, query = new URL(req.url).searchParams, version = query.get("version");
  if (version) return reply({ ok: true, fields: await readVersion(founder.db, id, version) });
  if (query.has("checks")) return reply({ ok: true, checks: await checkArticle(founder.db, id) });
  return reply({ ok: true, ...(await openArticle(founder.db, founder, id)) });
});

/** Saves the working copy. The public article does not change. */
export const PATCH = (req: Request, { params }: Context) => founderOnly(req, async (founder) => {
  const { id } = await params, body = await readJson(req);
  if (!body.fields || typeof body.fields !== "object") throw new Refused("There is nothing to save.");
  const note = typeof body.note === "string" ? body.note.trim() : "";
  return reply({ ok: true, ...(await saveArticle(founder.db, founder, id, cleanFields(body.fields as Record<string, unknown>), { rev: revOf(body), autosave: body.autosave === true, note })) });
});

/** Publishing, taking down, archiving and going back to an earlier version. */
export const POST = (req: Request, { params }: Context) => founderOnly(req, async (founder) => {
  const { id } = await params, body = await readJson(req), { db } = founder;
  switch (body.action) {
    case "publish": {
      const done = await publishArticle(db, founder, id, revOf(body), { confirmed: body.confirmed === true, reason: typeof body.reason === "string" ? body.reason : "" });
      renew(done.slug);
      break;
    }
    case "unpublish": await unpublishArticle(db, founder, id); renew(); break;
    case "archive": await archiveArticle(db, founder, id, true); renew(); break;
    case "restore": await archiveArticle(db, founder, id, false); break;
    case "restore_version": await restoreVersion(db, founder, id, String(body.version ?? ""), revOf(body)); break;
    case "take_live": await takeLiveText(db, founder, id, revOf(body)); break;
    case "feature": await featureArticle(id, body.on === true); renew(); break;
    default: throw new Refused("Unknown action.");
  }
  return reply({ ok: true, ...(await openArticle(db, founder, id)) });
});
