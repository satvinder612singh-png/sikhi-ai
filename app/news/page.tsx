import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Not Found",
  robots: { index: false, follow: false },
};

/** Public access archived for the research-first release; reusable News components stay preserved in components/news/. */
export default function NewsRemovedPage(): never {
  notFound();
}
