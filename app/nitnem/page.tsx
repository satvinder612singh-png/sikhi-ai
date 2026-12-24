import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Not Found",
  robots: { index: false, follow: false },
};

/** Public access removed for the research-first release; Nitnem code stays preserved in components/nitnem/ and lib/nitnem-scripture/. */
export default function NitnemRemovedPage(): never {
  notFound();
}
