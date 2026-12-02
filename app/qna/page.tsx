import React, { Suspense } from "react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { SangatQnaHub } from "@/components/sangat/sangat-qna-hub";

export const metadata = {
  title: "Sangat & Scholar Q&A",
  description:
    "Human-led Sikh questions and answers from the Sangat and Verified Scholars.",
};

export default function SangatQnaPage() {
  return (
    <div
      style={{
        backgroundColor: "transparent",
        color: "var(--text-primary)",
      }}
      className="min-h-screen flex flex-col"
    >
      <Header solid />
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 pb-24">
        <Suspense
          fallback={
            <p className="text-xs opacity-70 py-12 text-center">
              Loading Sangat Q&amp;A…
            </p>
          }
        >
          <SangatQnaHub />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}
