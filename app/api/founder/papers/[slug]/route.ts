import { revalidatePath } from "next/cache";
import { founderOnly, readJson, Refused, reply } from "@/lib/founder/access";
import { approvePaper, changeVisibility, decide, openPaper, previewPaper } from "@/lib/papers/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ slug: string }> };
const renew = (slug: string) => { for (const path of ["/sikhstacks/papers", `/sikhstacks/papers/${slug}`, "/sitemap.xml"]) try { revalidatePath(path); } catch { /* these pages are also made fresh on each visit */ } };

/** A paper being prepared, with everything still open about it (?preview for what readers would see). */
export const GET = (req: Request, { params }: Context) => founderOnly(req, async ({ db }) => {
  const { slug } = await params;
  return reply({ ok: true, ...(new URL(req.url).searchParams.has("preview") ? { version: await previewPaper(db, slug) } : { paper: await openPaper(db, slug) }) });
});

/** One decision, an approval, or taking the paper off the website. */
export const POST = (req: Request, { params }: Context) => founderOnly(req, async (founder) => {
  const { slug } = await params, body = await readJson(req, 200_000), rev = () => { if (!Number.isInteger(body.rev)) throw new Refused("Open the paper again, then retry."); return body.rev as number; };
  if (body.action === "approve") { await approvePaper(founder.db, founder, slug, rev(), { approved: body.approved === true, note: typeof body.note === "string" ? body.note : "" }); renew(slug); }
  else if (body.action === "live") { await changeVisibility(founder.db, founder, slug, { live: body.on === true }); renew(slug); }
  else if (body.action === "version") { await changeVisibility(founder.db, founder, slug, { version: Number(body.n), readable: body.on === true }); renew(slug); }
  else await decide(founder.db, founder, slug, rev(), body);
  return reply({ ok: true, paper: await openPaper(founder.db, slug) });
});
