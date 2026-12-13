import type { Metadata } from "next";
import { CommunityHub } from "@/components/community/community-hub";

export const metadata: Metadata = {
  title: "Sangat | LearnSikhi",
  description: "Community conversation and shared art.",
};

export default function SangatPage() {
  return <CommunityHub variant="sangat" />;
}
