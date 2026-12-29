import { publicPath } from "@/lib/khoji-one/public-path";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Cards, entryHref, evidence, Marks } from "@/components/gurus/parts";
import { GuruMap } from "@/components/gurus/map";
import { Timeline } from "@/components/gurus/timeline";
import { guruPage, isFounder } from "@/lib/gurus/store";
import type { Kind, Shown } from "@/lib/gurus/types";

const PARTS: [id: string, name: string, kinds: Kind[]][] = [["read", "Read", ["chapter"]], ["timeline", "Timeline", ["event"]], ["map", "Map", ["event", "place"]], ["people", "People", ["person", "relation"]], ["places", "Places", ["place"]], ["sakhis", "Sakhis", ["story"]], ["gurbani", "Gurbani", ["gurbani"]], ["sources", "Sources", ["source"]]];
/** The same person or place can be recorded in several chapters. The list shows each name once. */
const once = (list: Shown[]) => { const seen = new Set<string>(); return list.filter((e) => { const k = e.title.toLowerCase().split(/[,(]/)[0].trim(); return seen.has(k) ? false : Boolean(seen.add(k)); }); };

export default async function Page({ params, searchParams }: { params: Promise<{ guru: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const founder = await isFounder(), { guru: slug } = await params, { part } = await searchParams, all = PARTS.find(([id]) => id === part) ?? PARTS[0];
  let page = await guruPage(founder, slug, all[2]);
  if (!page) notFound();
  if (!founder && typeof part !== "object" && (!part || ["read","people","timeline","map","sakhis","gurbani","sources"].includes(part))) {
    await publicPath(`/gurus/${slug}`, `/khoji/gurus/${slug}${part ? "?tab=" + (part === "read" ? "life" : part) : ""}`);
  }
  const tabs = PARTS.filter(([, , kinds]) => kinds.some((k) => page!.counts[k]));
  let here = all;
  if (!page.items.length && !part && tabs.length) { here = tabs[0]; page = (await guruPage(founder, slug, here[2]))!; }
  const { guru, items, debates } = page, of = (k: Kind) => items.filter((e) => e.kind === k);
  return (
    <>
      <p className="dr-crumb"><Link href="/gurus">The Gurus</Link></p>
      <h1 className="dr-title">{guru.name}</h1><p className="dr-muted">{guru.years}. {guru.about}</p>
      {founder && <p className="wd-hidden">Preview: visitors only see what you publish. <Link className="wd-link" href="/gurus/manage">Your research desk</Link></p>}
      <p className="gr-note">Draft research, prepared with AI help. A scholar has not checked it yet. Dates and stories are given with their sources, so you can check them too.</p>
      {debates.map((d) => <p key={d.entry} className="gr-about"><b>{d.label}.</b> {d.statement} <Link className="wd-link" href={`/gurus/${slug}/${d.entry}#debate`}>See the other accounts</Link></p>)}
      <nav className="dr-tabs" aria-label={guru.name}>{tabs.map(([id, name]) => <Link key={id} href={id === "read" ? `/gurus/${slug}` : `/gurus/${slug}?part=${id}`} aria-current={id === here[0] ? "page" : undefined}>{name}</Link>)}</nav>
      {!items.length && <p>There is nothing here yet.</p>}
      {here[0] === "read" ? <ol className="gr-read">{items.map((e) => <li key={e.id}><Link href={entryHref(e)}><b>{e.title}</b><span>{e.f.find(([a]) => a === "In short")?.[1]}</span></Link><small><Marks e={e} /></small></li>)}</ol>
        : here[0] === "timeline" ? <Timeline items={items} />
        : here[0] === "map" ? <GuruMap items={[...of("event"), ...once(of("place"))]} />
        : here[0] === "people" ? <><Cards items={once(of("person"))} />{of("relation").length > 0 && <><h2 className="dr-end">Family and other ties</h2><ul className="gr-list">{of("relation").map((e) => <li key={e.id}>{e.title}<small>{evidence(e.ev)} <Marks e={e} /></small></li>)}</ul></>}</>
        : <Cards items={here[0] === "places" ? once(items) : items} />}
    </>
  );
}
