import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Not Found",
  robots: { index: false, follow: false },
};

/** Public access removed for the research-first release; Foundations code stays preserved in components/foundations/ and lib/foundations/. */
export default function FoundationsRemovedPage(): never {
  notFound();
}
