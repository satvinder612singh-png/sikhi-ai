import { BoundedTtlCache } from "@/lib/bounded-cache";
import { isClosedHref } from "@/lib/page-visibility";
import { readHiddenPages } from "@/lib/page-visibility-server";
import { paperPdf } from "@/lib/papers/pdf";
import { livePaper } from "@/lib/papers/public";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Making the pages takes a second or two, and a version never changes, so the last few are kept.
const made = new BoundedTtlCache<Buffer>({ maxEntries: 12, defaultTtlMs: 3_600_000 }), making = new Map<string, Promise<Buffer>>();

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, asked = new URL(req.url).searchParams.get("version"), n = asked && /^\d{1,4}$/.test(asked) ? Number(asked) : undefined;
  const found = isClosedHref("/sikhstacks", await readHiddenPages()) ? null : await livePaper(slug, n);
  if (!found) return new Response("This paper is not available.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  const { card, version } = found, key = `${slug}:${version.n}`;
  let file = made.get(key);
  if (!file) {
    const work = making.get(key) ?? paperPdf(card, version);
    making.set(key, work);
    try { file = await work; made.set(key, file); } catch { return new Response("The PDF could not be made. Please try again.", { status: 500, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } }); } finally { making.delete(key); }
  }
  // Not kept by browsers in between, so a paper that is taken down is gone at once.
  return new Response(new Uint8Array(file), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="learnsikhi-${slug}-v${version.n}.pdf"`, "Content-Length": String(file.length), "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
