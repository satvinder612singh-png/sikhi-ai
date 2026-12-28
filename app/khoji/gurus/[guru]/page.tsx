import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { KhojiFrame } from "@/components/khoji/one/frame";
import { guruBySlug } from "@/lib/khoji-one/curated";
import { isFounder, mayOpen, readOne } from "@/lib/khoji-one/store";

type Props = { params: Promise<{ guru: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { const g = guruBySlug((await params).guru); return g && (await readOne()).open ? { title: `${g.label} | Khoji`, description: g.sum, alternates: { canonical: `/khoji/gurus/${g.slug}` }, robots: { index: false, follow: true } } : { title: "Khoji", robots: { index: false, follow: false } }; }
/** One workspace for each Guru: life, map, timeline, people, sakhis, debates and sources, all from the shared records. */
export default async function GuruSpace({ params }: Props) {
  const { guru } = await params, g = guruBySlug(guru), founder = await isFounder(); if (!g || !(await mayOpen(founder))) notFound();
  if (guru !== g.slug) redirect(`/khoji/gurus/${g.slug}`); const { open } = await readOne();
  return <KhojiFrame base={open ? "/khoji" : "/khoji/preview"} guru={g.id} preview={!open} />;
}
