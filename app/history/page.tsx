import type { Metadata } from "next";
import { InteractiveHistoryExplorer } from "@/components/history/interactive-history-explorer";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Interactive Sikh History — Timeline, People & Primary Sources",
  description:
    "Explore chronological Sikh historical milestones, Guru Sahibaan, personalities, places, connected manuscripts, and historiographical interpretations.",
};

export default function SikhHistoryPage() {
  return <InteractiveHistoryExplorer />;
}
