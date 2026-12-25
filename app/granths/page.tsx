import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { angHref, parseAng } from "@/lib/ang-reference";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Not Found",
  robots: { index: false, follow: false },
};

/** The section is closed. Old Ang references (`/granths?ang=967`) still open the Ang they name. */
export default async function GranthsRemovedPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<never> {
  const ang = parseAng((await searchParams).ang);
  if (ang) permanentRedirect(angHref(ang));
  notFound();
}
