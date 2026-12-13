import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { HeritageHub } from "@/components/heritage/heritage-hub";

export const metadata: Metadata = {
  title: "Heritage | LearnSikhi",
  description: "History, people, books, manuscripts and sources, with one place to start.",
};

export default function HeritagePage() {
  return (
    <PageShell width="wide">
      <div className="space-y-14">
        <HeritageHub />
      </div>
    </PageShell>
  );
}
