import type { Metadata } from "next";
import { Lives } from "@/components/gurus/lives";
import { DiscoverFeed } from "@/components/discover/discover-feed";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Discover | LearnSikhi",
  description: "Explore Sikhi together through art, stories, questions and Gurmukhi practice.",
};

export default function DiscoverPage() {
  return <DiscoverFeed lives={<Lives />} />;
}
