"use client";

import dynamic from "next/dynamic";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";

const UniversalDigitalLibrary = dynamic(
  () =>
    import("@/components/library/universal-digital-library").then(
      (m) => m.UniversalDigitalLibrary
    ),
  {
    ssr: false,
    loading: () => (
      <div
        style={{ backgroundColor: "var(--theme-bg)", color: "var(--theme-text)" }}
        className="min-h-screen flex flex-col"
      >
        <Header />
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-10 space-y-4">
          <div className="h-8 w-72 rounded-xl bg-black/10 dark:bg-white/10 animate-pulse" />
          <div className="h-24 w-full rounded-2xl bg-black/10 dark:bg-white/10 animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="h-72 rounded-2xl bg-black/10 dark:bg-white/10 animate-pulse" />
            <div className="h-72 rounded-2xl bg-black/10 dark:bg-white/10 animate-pulse" />
          </div>
        </main>
        <Footer />
      </div>
    ),
  }
);

export function UniversalLibraryLazy() {
  return <UniversalDigitalLibrary />;
}
