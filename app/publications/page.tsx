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
      <PublicationsFeed />
    </PageShell>
  );
}
