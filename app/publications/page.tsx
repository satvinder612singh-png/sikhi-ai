import { CmsSection } from "@/components/cms/editable-text";
import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { PublicationsFeed } from "@/components/publications/publications-feed";

export const metadata: Metadata = {
  title: "Publications | LearnSikhi",
  description: "Essays, research and book notes from the community.",
};

export default function PublicationsPage() {
  return (
    <PageShell width="wide">
      <CmsSection sectionKey="publications.feed" label="Publications" defaultOrder={0} locked={["hide", "remove"]} protectedReason="This is the main part of the page. Visitors would find the page empty without it."><PublicationsFeed /></CmsSection>
    </PageShell>
  );
}
