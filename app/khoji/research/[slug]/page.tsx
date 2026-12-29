import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { KeepPlace } from "@/components/khoji/one/keep-place";
import { Reader } from "@/components/khoji/preview/reader";
import { readOne } from "@/lib/khoji-one/store";
import { PublicKhojiPage } from "@/components/khoji/public-page";
import { readPublicKhoji } from "@/lib/knowledge/public-khoji";
import { buildReaderProps } from "@/lib/knowledge/reader-props";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const chapter = (slug: string) => readPublicKhoji().data.documents.find((d) => d.slug === slug);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const doc = chapter((await params).slug);
  return doc ? { title: `${doc.title} | Khoji research draft`, description: doc.summary.slice(0, 180), alternates: { canonical: `/khoji/research/${doc.slug}` }, robots: { index: false, follow: true } } : {};
}

export default async function PublicKhojiChapterPage({ params, searchParams }: Props) {
  const { slug } = await params, { find } = await searchParams, doc = chapter(slug);
  if (!doc) notFound();
  const { data, notes } = readPublicKhoji();
  const all = data.documents.filter(d => !d.registerOnly && !d.isAudit);
  const chapters = all.flatMap(d => {
    if (d.slug.endsWith("-in-depth") && all.some(x => x.slug === d.slug.slice(0,-9))) return [];
    const deeper = all.find(x => x.slug === d.slug+"-in-depth");
    return deeper ? [d,deeper] : [d];
  });
  const i = chapters.indexOf(doc);
  const link = (at: number) => i >= 0 && chapters[at] ? { slug: chapters[at].slug, title: chapters[at].title } : null;
  const { open } = await readOne();
  return <PublicKhojiPage chapter={open}><nav className="dr-crumb" aria-label="Breadcrumb"><Link href="/khoji">Khoji</Link> / <Link href="/khoji/gurus/guru-nanak-dev">Guru Nanak Dev Ji</Link>{i >= 0 && <> / Chapter {i + 1} of {chapters.length}</>}</nav><KeepPlace id={`doc-${slug}`} /><Reader key={slug} preceding={link(i - 1)} following={link(i + 1)} {...buildReaderProps(doc, data, "original", typeof find === "string" ? find.slice(0, 120) : null)} notice={notes[slug] ?? null} /></PublicKhojiPage>;
}
