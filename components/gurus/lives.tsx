import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { listGurus } from "@/lib/gurus/store";

/** The lives of the Gurus on the front page. It always asks as a visitor, so nothing private can appear here. */
export async function Lives() {
  const list = await listGurus(false).catch(() => []);
  if (!list.length) return null;
  return (
    <section className="dp-lives" aria-labelledby="lives">
      <h2 id="lives" className="font-serif text-2xl font-bold">The lives of the Gurus</h2>
      <ul>{list.map(({ guru: g }) => <li key={g.slug}><Link className="discover-focus-ring" href={g.href ?? `/gurus/${g.slug}`}><small>{g.years}</small><b>{g.name}</b><span>{g.href ? "The first Guru: his life and travels, on a map and a timeline." : g.about}</span><ArrowRight aria-hidden="true" className="dp-go" /></Link></li>)}</ul>
    </section>
  );
}
