import type { Metadata } from "next";
import { SikhInterest } from "@/components/discover/sikhinterest";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "SikhInterest | LearnSikhi",
  description: "Discover Sikh art and heritage, explore the sources and collect favourites on your own boards.",
};

export default function SikhInterestPage() {
  return <SikhInterest />;
}
