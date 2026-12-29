import Link from "next/link";
import { notFound } from "next/navigation";
import { Cards, entryHref, Facts, Marks } from "@/components/gurus/parts";
import { DebateBox } from "@/components/gurus/debate";
import { Reading } from "@/components/gurus/reading";
import { KeepPlace } from "@/components/khoji/one/keep-place";
import { HighlightButton } from "@/components/reading/highlighter";
import { ReadingLook } from "@/components/reading/reading-look";
import { EntryTools } from "@/components/gurus/tools";
import { entryPage, isFounder } from "@/lib/gurus/store";
import { KIND_NAME, KINDS, NOTES } from "@/lib/gurus/types";

export default async function Page({ params }: { params: Promise<{ guru: string; id: string }> }) {
  const founder = await isFounder(), { guru: slug, id } = await params, page = await entryPage(founder, slug, id);
  if (!page) notFound();
  const { guru, debate, entry: e, near, before, after } = page, chapter = e.kind === "chapter";
  return (
    <>
      <nav className="dr-crumb" aria-label="Breadcrumb"><Link href="/khoji">Khoji</Link> / <Link href="/gurus">The Gurus</Link> / <Link href={`/gurus/${slug}`}>{guru.name}</Link></nav>
      <div className="gr-entry" {...(!e.hidden && e.status === "published" ? { "data-hl-page": chapter ? `/khoji?read=${encodeURIComponent(e.id)}` : entryHref(e), "data-hl-title": e.title } : {})}>
        <small className="gr-kind">{KIND_NAME[e.kind][0]}{e.date && `, ${e.date}`} <Marks e={e} /></small>
        {e.kind === "gurbani" ? <h1 lang="pa" className="font-gurmukhi gr-bani">{(e.text ?? e.title).split("\n").map((l, i) => <span key={i}>{l}</span>)}</h1> : <h1 className="dr-title">{e.title}</h1>}
        {e.draft && <p className="rd-note">Draft research, prepared with AI help. A scholar has not checked it yet. Dates and stories are given with their sources, so you can check them too.</p>}
        {founder && <EntryTools key={JSON.stringify([e.f, e.title, e.status, e.hidden])} e={e} />}
        {chapter && !e.hidden && <KeepPlace id={e.id} />}
        {chapter && <div className="read-tools"><HighlightButton /><ReadingLook /></div>}
        {chapter ? <Reading text={e.text ?? ""} /> : <>{e.text && e.kind !== "gurbani" && <div className="gr-text">{e.text.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>}<Facts e={e} skip={["When"].filter(() => Boolean(e.date))} />{e.lat !== undefined && e.lon !== undefined && <p><a className="dr-button" href={`https://www.openstreetmap.org/?mlat=${e.lat}&mlon=${e.lon}#map=12/${e.lat}/${e.lon}`} target="_blank" rel="noopener noreferrer">See it on a map</a></p>}</>}
      </div>
      {chapter && (before || after) && <nav className="ls-turn" aria-label="Chapters in order">
        {before && <Link rel="prev" href={entryHref(before)}><small>← Previous chapter</small>{before.title}</Link>}
        {after && <Link rel="next" href={entryHref(after)}><small>Next chapter →</small>{after.title}</Link>}
      </nav>}
      {debate && <DebateBox d={debate} />}
      {chapter ? KINDS.filter((k) => k !== "chapter" && near.some((y) => y.kind === k)).map((k) => <details key={k} className="dr-part"><summary><h3>{KIND_NAME[k][1]} ({near.filter((y) => y.kind === k).length}){NOTES.includes(k) && founder && " – your notes"}</h3></summary><div><Cards items={near.filter((y) => y.kind === k)} /></div></details>)
        : near.length > 0 && <section className="dr-end"><h2>Read the chapter</h2><Cards items={near} /></section>}
      {!chapter && <nav className="gr-next" aria-label="More">{before ? <Link href={entryHref(before)} prefetch={false}>← {before.title}</Link> : <span />}{after && <Link href={entryHref(after)} prefetch={false}>{after.title} →</Link>}</nav>}
    </>
  );
}
