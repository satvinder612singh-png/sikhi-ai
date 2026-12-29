import { NextResponse } from "next/server";
import { built, detail, inChapters, isFounder, mayOpen, network, tells } from "@/lib/khoji-one/store";
import { writerOf } from "@/lib/khoji-one/texts";
import { isClosedHref } from "@/lib/page-visibility";
import { readHiddenPages } from "@/lib/page-visibility-server";

import { entryPage } from "@/lib/gurus/store";
import { publicDesign, readPublicKhoji } from "@/lib/knowledge/public-khoji";
import { buildReaderProps } from "@/lib/knowledge/reader-props";

export const dynamic = "force-dynamic";
const HEAD = { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" };

/** The records behind every view of Khoji. Visitors get only what is public; the Founder can also ask for the visitor’s view. */
export async function GET(req: Request) {
  const founder = await isFounder(req), url = new URL(req.url), no = () => NextResponse.json({ error: "Not found" }, { status: 404, headers: HEAD });
  if (!(await mayOpen(founder)) || (!founder && isClosedHref("/khoji", await readHiddenPages()))) return no();
  const all = founder && url.searchParams.get("as") !== "visitor", id = url.searchParams.get("id"), q = url.searchParams.get("q");
  try {
    const read = url.searchParams.get("read");
    if (read !== null) {
      // Resolve through both public gates, including for signed-in editors.
      const n = (await network(false)).nodes.find(x => x.kind === "chapter" && x.id === read && !x.priv && !x.hid);
      if (!n?.href || isClosedHref(n.href, await readHiddenPages())) return no();
      const { data, notes } = readPublicKhoji();
      const doc = data.documents.find(d => !d.isAudit && !d.registerOnly && read === `doc-${d.slug}` && n.href === `/khoji/research/${d.slug}`);
      if (doc) {
        const props = buildReaderProps(doc, data, "original", null, (await built(false)).input.own?.get(read));
        return NextResponse.json({ reader: { ...props, parts: props.parts.filter(p => p.key === "whole"), notice: notes[doc.slug] ?? null }, design: publicDesign() }, { headers: HEAD });
      }
      const [, root, slug, key] = n.href.split("/");
      if (root !== "gurus" || key !== read || !slug) return no();
      const page = await entryPage(false, slug, key);
      if (!page || page.entry.kind !== "chapter" || !page.entry.text) return no();
      return NextResponse.json({ text: page.entry.text, debate: page.debate }, { headers: HEAD });
    }
    const about = url.searchParams.get("tells");
    if (about !== null) { const l = await tells(all, about.slice(0, 120)), shut = await readHiddenPages(), net = l?.length ? await network(all) : null; if (!l) return no(); return NextResponse.json({ tells: l.filter((x) => { const c = net!.nodes.find((n) => n.id === x.id); return Boolean(c?.href && !c.priv && !c.hid && !isClosedHref(c.href, shut)); }) }, { headers: HEAD }); }
    if (id !== null) { const d = await detail(all, id.slice(0, 120)); return d ? NextResponse.json(d, { headers: HEAD }) : no(); }
    if (q !== null) return NextResponse.json({ found: await inChapters(all, q.slice(0, 120)) }, { headers: HEAD });
    return NextResponse.json({ ...(await network(all)), ...(founder ? { founder: true } : {}), ...(founder || (await writerOf(req)) ? { writer: true } : {}) }, { headers: HEAD });
  } catch (e) { console.error("khoji", e instanceof Error ? e.message : e); return NextResponse.json({ error: "Khoji could not be read just now. Please try again." }, { status: 503, headers: HEAD }); }
}
