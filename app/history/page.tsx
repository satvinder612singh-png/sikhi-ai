import { publicPath } from "@/lib/khoji-one/public-path";
import type { Metadata } from "next";
import { InteractiveHistoryExplorer } from "@/components/history/interactive-history-explorer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sikh history | LearnSikhi",
  description:
    "Explore chronological Sikh historical milestones, Guru Sahibaan, personalities, places, connected manuscripts, and historiographical interpretations.",
};

export default async function SikhHistoryPage({ searchParams }: { searchParams: Promise<Record<string,string|string[]|undefined>> }) {
  const query = await searchParams;
  if (!Object.keys(query).length) await publicPath("/history","/khoji?view=timeline");
  return <InteractiveHistoryExplorer />;
}
