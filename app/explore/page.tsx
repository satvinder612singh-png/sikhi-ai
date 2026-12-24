import type { Metadata } from "next";
import { ExploreHub } from "@/components/explore/explore-hub";

export const metadata: Metadata = {
  title: "Explore | LearnSikhi",
  description: "Browse every research, education, publishing and collaboration section of LearnSikhi.",
};

export default function ExplorePage() {
  return <ExploreHub />;
}
