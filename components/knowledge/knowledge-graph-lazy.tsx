"use client";

import dynamic from "next/dynamic";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";

const SikhKnowledgeGraph = dynamic(
  () => import("@/components/knowledge/sikh-knowledge-graph").then((m) => m.SikhKnowledgeGraph),
  {
    ssr: false,
    loading: () => (
      <div
        style={{ backgroundColor: "var(--theme-bg)", color: "var(--theme-text)" }}
        className="min-h-screen flex flex-col"
      >
        <Header />
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-10 space-y-4">
          <div className="h-8 w-64 rounded-xl bg-black/10 dark:bg-white/10 animate-pulse" />
          <div className="h-24 w-full rounded-2xl bg-black/10 dark:bg-white/10 animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 h-96 rounded-2xl bg-black/10 dark:bg-white/10 animate-pulse" />
            <div className="lg:col-span-5 h-96 rounded-2xl bg-black/10 dark:bg-white/10 animate-pulse" />
          </div>
        </main>
        <Footer />
      </div>
    ),
  }
);

export function KnowledgeGraphLazy() {
  return <SikhKnowledgeGraph />;
}
