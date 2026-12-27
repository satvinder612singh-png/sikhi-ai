import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PaperPage } from "@/components/stories/papers";
import { isClosedHref } from "@/lib/page-visibility";
import { readHiddenPages } from "@/lib/page-visibility-server";
import { citeAs } from "@/lib/papers/cite";
import { livePaper } from "@/lib/papers/public";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const wanted = (v: unknown) => (typeof v === "string" && /^\d{1,4}$/.test(v) ? Number(v) : undefined);

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params, n = wanted((await searchParams).version), found = await livePaper(slug, n);
  if (!found) return { title: "Research paper", robots: { index: false } };
  const { card, version: v } = found;
  // Search engines keep only the current version.
  return { title: `${v.title} · SikhStacks`, description: card.summary, alternates: { canonical: `/sikhstacks/papers/${slug}` }, ...(v.n !== card.current ? { robots: { index: false } } : {}), openGraph: { type: "article", title: v.title, description: card.summary }, other: { citation_title: v.title, citation_author: v.byline, citation_publication_date: v.approved_at.slice(0, 10).replaceAll("-", "/"), citation_publisher: "LearnSikhi" } };
}

export default async function ResearchPaperPage({ params, searchParams }: Props) {
  const { slug } = await params, [found, hidden] = await Promise.all([searchParams.then((q) => livePaper(slug, wanted(q.version))), readHiddenPages()]);
  if (!found) notFound();
  return <PaperPage card={found.card} version={found.version} cite={citeAs(found.version)} links={!isClosedHref("/khoji", hidden)} />;
}
