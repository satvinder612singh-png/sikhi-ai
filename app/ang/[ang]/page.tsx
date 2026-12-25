import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageShell } from "@/components/layout/page-shell";
import { AngReference } from "@/components/reader/ang-reference";
import { parseAng } from "@/lib/ang-reference";

type Props = { params: Promise<{ ang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const ang = parseAng((await params).ang);
  return {
    title: ang ? `Ang ${ang}, Sri Guru Granth Sahib Ji` : "Not Found",
    // A citation tool, not a section of the site: it stays out of search engines, menus and the sitemap.
    robots: { index: false, follow: false },
  };
}

/** Opens the Ang behind a reference. It has no library, audio or book scans. */
export default async function AngReferencePage({ params }: Props) {
  const ang = parseAng((await params).ang);
  if (!ang) notFound();
  return (
    <PageShell>
      <AngReference ang={ang} />
    </PageShell>
  );
}
