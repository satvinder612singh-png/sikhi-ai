import { CmsSection } from "@/components/cms/editable-text";
import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { KhojiExplorer } from "@/components/khoji/khoji-explorer";

export const metadata: Metadata = {
  title: "Khoji: The Living History of Sikhi",
  description: "Explore the people, places, texts and events of Sikh history from Guru Nanak Dev Ji onwards, on a map, on a timeline and through their connections, with the sources behind each one.",
  alternates: { canonical: "/khoji" },
};

export default async function KhojiPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { view, record } = await searchParams;
  return (
    <PageShell width="wide" className="kj-page">
      <CmsSection sectionKey="khoji.explorer" label="Khoji" defaultOrder={0} locked={["hide", "remove"]} protectedReason="This is the main part of the page. Visitors would find the page empty without it.">
        <KhojiExplorer initialView={typeof view === "string" ? view : undefined} initialRecord={typeof record === "string" ? record : undefined} />
      </CmsSection>
    </PageShell>
  );
}
