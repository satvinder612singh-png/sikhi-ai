"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";

function DigitisationLoadingSkeleton() {
  return (
    <div
      style={{ backgroundColor: "var(--theme-bg)", color: "var(--theme-text)" }}
      className="min-h-screen flex flex-col"
    >
      <Header />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-10 space-y-4">
        <div className="h-8 w-72 rounded-xl bg-black/10 dark:bg-white/10 animate-pulse" />
        <div className="h-20 w-full rounded-2xl bg-black/10 dark:bg-white/10 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="h-[440px] rounded-2xl bg-black/10 dark:bg-white/10 animate-pulse" />
          <div className="h-[440px] rounded-2xl bg-black/10 dark:bg-white/10 animate-pulse" />
        </div>
      </main>
      <Footer />
    </div>
  );
}

const ManuscriptDigitisationStudio = dynamic(
  () =>
    import("@/components/digitisation/manuscript-digitisation-studio").then(
      (m) => m.ManuscriptDigitisationStudio
    ),
  {
    ssr: false,
    loading: () => <DigitisationLoadingSkeleton />,
  }
);

export function DigitisationStudioLazy() {
  return (
    <Suspense fallback={<DigitisationLoadingSkeleton />}>
      <ManuscriptDigitisationStudio />
    </Suspense>
  );
}
