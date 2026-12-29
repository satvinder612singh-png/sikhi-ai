import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { entryPage } from "@/lib/gurus/store";
import { network } from "@/lib/khoji-one/store";
import { opening, picksFor } from "@/lib/research-picks";
import { isClosedHref } from "@/lib/page-visibility";
import { readHiddenPages } from "@/lib/page-visibility-server";

/** A few chapters of the research on the front page, six a day. It always asks as a visitor, so nothing private can appear here. */
export async function ResearchPicks() {
  const list = await load().catch(() => []); if (!list.length) return null;
  return (
    <section className="dp-research" aria-labelledby="from-research">
      <h2 id="from-research" className="font-serif text-2xl font-bold">Read from our research</h2>
      <ul>{list.map((c, i) => <li key={c.id}><Link className="discover-focus-ring" href={c.href} data-tone={["marigold", "lilac", "sage"][(i + Math.floor(i / 3)) % 3]}><small>{c.guru}</small><b>{c.label}</b>{c.sum && <span>{c.sum}</span>}<em>Read the article <ArrowRight aria-hidden="true" /></em></Link></li>)}</ul>
      <p>These are research drafts prepared with AI assistance. A scholar has yet to check them. <Link className="discover-focus-ring" href="/khoji?view=library">See all the research</Link></p>
    </section>
  );
}

async function load() {
  const [net, shut] = await Promise.all([network(false), readHiddenPages()]); if (isClosedHref("/khoji", shut)) return [];
  const open = new Map(net.nodes.filter((n) => n.kind === "chapter" && n.href && !n.priv && !n.hid && !isClosedHref(n.href, shut)).map((n) => [n.id, n])), name = new Map(net.nodes.map((n) => [n.id, n.label.replace(/^Sri /, "")]));
  return Promise.all(picksFor(new Date(), (id) => open.has(id)).map(async (id) => { const n = open.get(id)!; let sum = n.sum ?? ""; if (!sum) { const [, , slug, key] = n.href!.split("/"); sum = opening((await entryPage(false, slug, key))?.entry.text ?? ""); } return { id, href: n.href!, label: n.label, sum, guru: name.get(n.g?.[0] ?? "") ?? "Sikh history" }; }));
}
