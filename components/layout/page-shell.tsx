import type { ReactNode } from "react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";

/**
 * Shared page frame: header, main landmark, footer, background, width and
 * vertical rhythm. New and migrated pages use this so Founder design tokens
 * (content width, spacing, colours) apply identically everywhere.
 * `width`: "reading" (≈46rem) for text, "content" (max-w-6xl) for grids, "wide" (max-w-7xl).
 */
export function PageShell({
  children,
  width = "content",
  solidHeader = true,
  mainId,
  className = "",
}: {
  children: ReactNode;
  width?: "reading" | "content" | "wide";
  solidHeader?: boolean;
  mainId?: string;
  className?: string;
}) {
  const max = width === "reading" ? "max-w-3xl" : width === "wide" ? "max-w-7xl" : "max-w-6xl";
  return (
    <div className="flex min-h-screen flex-col" style={{ background: "var(--bg-primary)", color: "var(--text-primary)" }}>
      <Header solid={solidHeader} />
      <main id={mainId} className={`mx-auto w-full ${max} flex-1 px-4 py-10 pb-24 sm:px-6 lg:px-8 ${className}`}>
        {children}
      </main>
      <Footer />
    </div>
  );
}
