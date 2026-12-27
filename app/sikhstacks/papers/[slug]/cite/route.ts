import { exportCitationsBibTeX, exportCitationsRIS } from "@/lib/citations";
import { isClosedHref } from "@/lib/page-visibility";
import { readHiddenPages } from "@/lib/page-visibility-server";
import { asCitation, referenceCitation } from "@/lib/papers/cite";
import { livePaper } from "@/lib/papers/public";

export const dynamic = "force-dynamic";

/** The paper, or its reference list, for a reference manager. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, q = new URL(req.url).searchParams, asked = q.get("version"), ris = q.get("as") === "ris", refs = q.get("of") === "references";
  const found = isClosedHref("/sikhstacks", await readHiddenPages()) ? null : await livePaper(slug, asked && /^\d{1,4}$/.test(asked) ? Number(asked) : undefined);
  if (!found) return new Response("This paper is not available.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  const list = refs ? found.version.references.map(referenceCitation) : [asCitation(found.version)];
  return new Response(ris ? exportCitationsRIS(list) : exportCitationsBibTeX(list), { headers: { "Content-Type": `${ris ? "application/x-research-info-systems" : "application/x-bibtex"}; charset=utf-8`, "Content-Disposition": `attachment; filename="learnsikhi-${slug}${refs ? "-references" : ""}.${ris ? "ris" : "bib"}"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
