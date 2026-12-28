import Link from "next/link";
import { isFounder, listGurus, guruPage } from "@/lib/gurus/store";
import { entryHref, Marks } from "./parts";

/** The Guru research inside SikhStacks. Visitors see only the chapters the Founder has published; with none, they see nothing. */
export async function GuruShelf() {
  try {
    const founder = await isFounder(), gurus = (await listGurus(founder)).filter((g) => g.open > 0 && !g.guru.href);
    const shelves = (await Promise.all(gurus.map(async ({ guru }) => ({ guru, chapters: (await guruPage(founder, guru.slug, ["chapter"]))?.items ?? [] })))).filter((s) => s.chapters.length);
    if (!shelves.length) return null;
    return (
      <section className="ss-shelf" aria-labelledby="guru-research">
        <h2 id="guru-research">Research on the Gurus</h2>
        {founder && <p>Only you can see this preview. Visitors see a chapter here once you publish it on <Link href="/gurus/manage">your research desk</Link>.</p>}
        <div>{shelves.map(({ guru, chapters }) => <article key={guru.slug}><h3><Link href={`/gurus/${guru.slug}`} prefetch={false}>{guru.name}</Link></h3><p>{guru.about}</p><ol>{chapters.slice(0, 4).map((e) => <li key={e.id}><Link href={entryHref(e)} prefetch={false}>{e.title}</Link> <Marks e={e} /></li>)}</ol>{chapters.length > 4 && <Link className="ss-more" href={`/gurus/${guru.slug}`} prefetch={false}>All {chapters.length} chapters</Link>}</article>)}</div>
      </section>
    );
  } catch { return null; }
}
