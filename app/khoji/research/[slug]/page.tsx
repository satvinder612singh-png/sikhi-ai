import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Reader } from "@/components/khoji/preview/reader";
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
  return <PublicKhojiPage><Reader {...buildReaderProps(doc, data, "original", typeof find === "string" ? find.slice(0, 120) : null)} notice={notes[slug] ?? null} /></PublicKhojiPage>;
}
