import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { KhojiDesk } from "@/components/khoji/khoji-desk";

export const metadata: Metadata = { title: "Research desk | Khoji", robots: { index: false, follow: false } };

/** Holds no research itself. Everything shown here is requested from routes that check the Founder on the server. */
export default function KhojiResearchPage() {
  return <PageShell width="wide" className="kj-page"><KhojiDesk /></PageShell>;
}
