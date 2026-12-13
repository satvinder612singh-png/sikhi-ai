import type { Metadata } from "next";
import { ExploreHub } from "@/components/explore/explore-hub";

export const metadata: Metadata = {
  title: "Explore | LearnSikhi",
  description: "Browse every part of LearnSikhi: scripture, Kirtan, history, language, learning and community news.",
};

export default function ExplorePage() {
  return <ExploreHub />;
}
