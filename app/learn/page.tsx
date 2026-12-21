import { KhojPaths } from "@/components/discover/khoj-paths";
import type { Metadata } from "next";
import { LearnHub } from "@/components/learn/learn-hub";
import { LearnPageIntro } from "@/components/learn/learn-page-intro";
import { PageShell } from "@/components/layout/page-shell";

export const metadata: Metadata = {
  title: "Learn | LearnSikhi",
  description: "Start with the foundations of Sikhi, learn to read Gurmukhi, and practise with reviewed lessons, flashcards and quizzes.",
};

export default function LearnPage() {
  return (
    <PageShell width="reading">
      <div className="space-y-12">
        <LearnPageIntro />
        <KhojPaths section="learn" />
        <LearnHub />
      </div>
    </PageShell>
  );
}
