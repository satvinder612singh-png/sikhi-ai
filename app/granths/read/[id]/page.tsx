import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { angHref, parseAng } from "@/lib/ang-reference";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Not Found",
  robots: { index: false, follow: false },
};

const SGGS_WORKS = new Set(["sggs-darpan", "puratan-sggs-manuscript"]);

/** The book reader is closed (its code stays in components/reader/). Old links to an Ang of Sri Guru Granth Sahib Ji still work. */
export default async function GranthReaderRemovedPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<never> {
  const ang = SGGS_WORKS.has((await params).id) ? parseAng((await searchParams).ang) : null;
  if (ang) permanentRedirect(angHref(ang));
  notFound();
}
