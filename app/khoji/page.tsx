import { CmsSection } from "@/components/cms/editable-text";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { KhojiFrame } from "@/components/khoji/one/frame";
import { readOne } from "@/lib/khoji-one/store";
import { PublicKhojiPage } from "@/components/khoji/public-page";
import { PageShell } from "@/components/layout/page-shell";
import { KhojiExplorer } from "@/components/khoji/khoji-explorer";
import { Overview } from "@/components/khoji/preview/overview";
import { readPublicKhoji } from "@/lib/knowledge/public-khoji";
import { collectionTotals } from "@/lib/knowledge/totals";
import { documentCard } from "@/lib/knowledge/views";

export const metadata: Metadata = {
  title: "Khoji: The Living History of Sikhi",
  description: "Explore the people, places, texts and events of Sikh history from Guru Nanak Dev Ji onwards, on a map, on a timeline and through their connections, with the sources behind each one.",
  alternates: { canonical: "/khoji" },
};

export default async function KhojiPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { view, record } = await searchParams;
  if ((await readOne()).open) {
    // Older saved links name a “record”. It opens in the new Khoji under the same number.
    if (typeof record === "string") redirect(`/khoji?id=${encodeURIComponent(record.slice(0, 120))}`);
    return <KhojiFrame base="/khoji" />;
  }
  // Saved links, search results and entries the founder has published still open in the earlier Khoji.
  if (typeof view === "string" || typeof record === "string") return (
    <PageShell width="wide" className="kj-page">
      <CmsSection sectionKey="khoji.explorer" label="Khoji" defaultOrder={0} locked={["hide", "remove"]} protectedReason="This is the main part of the page. Visitors would find the page empty without it.">
        <KhojiExplorer initialView={typeof view === "string" ? view : undefined} initialRecord={typeof record === "string" ? record : undefined} />
      </CmsSection>
    </PageShell>
  );
  const { data } = readPublicKhoji();
  const newest = [...data.documents].sort((a, b) => (b.addedAt ?? "").localeCompare(a.addedAt ?? "") || a.slug.localeCompare(b.slug)).slice(0, 6);
  return <PublicKhojiPage><Overview totals={collectionTotals(data)} latest={newest.map(documentCard)} waiting={0} /></PublicKhojiPage>;
}
