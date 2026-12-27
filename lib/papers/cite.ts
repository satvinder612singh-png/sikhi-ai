import type { StructuredCitation } from "@/lib/citations";
import { SITE_URL } from "@/lib/site-url";
import type { PaperReference, PaperVersion } from "./types";

export const longDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
export const paperUrl = (slug: string, n?: number) => `${SITE_URL}/sikhstacks/papers/${slug}${n ? `?version=${n}` : ""}`;
const yearOf = (v: PaperVersion) => String(new Date(v.approved_at).getUTCFullYear());
export const citeAs = (v: PaperVersion) => `${v.byline} (${yearOf(v)}). ${v.title}. LearnSikhi, SikhStacks research paper, version ${v.n}. ${paperUrl(v.slug, v.n)}`;
/** The paper itself, for a reference manager. */
export const asCitation = (v: PaperVersion): StructuredCitation => ({ id: v.slug, type: "historical_archive", title: v.title, author: v.byline, publisher: "LearnSikhi", edition: `Version ${v.n}`, year: yearOf(v), url: paperUrl(v.slug, v.n) });
/** A reference as the research gives it. A year or page is never worked out, only passed on in the notes. */
export const referenceCitation = (r: PaperReference): StructuredCitation => ({ id: `ref-${r.n}`, type: /guru granth sahib/i.test(r.title) ? "gurbani" : "historical_archive", title: r.title, author: r.author, url: r.url, notes: r.locator });
