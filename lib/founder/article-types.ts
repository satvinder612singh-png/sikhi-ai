/** Shapes and wording shared by the Founder's editor, the server and the public article page. Safe to load in a browser. */
import type { StructuredCitation } from "@/lib/citations";

export type PublicationMode = "full" | "excerpt" | "reference";
/** Never set by the system. “Independently reviewed” is separate: it exists only when someone else has reviewed the article. */
export type Verification = "unverified" | "sources_checked";
export type ArticleOrigin = { id: string; title: string; part: "full" | "levels" };
export type ArticleFields = {
  title: string; slug: string; summary: string; body: string; excerpt: string;
  cover_image_url: string | null; cover_alt: string; cover_credit: string;
  author_name: string; category: string; tags: string[]; citations: StructuredCitation[];
  source_name: string; source_url: string | null;
  mode: PublicationMode; verification: Verification; reader_note: string;
  /** Optional Khoji entry IDs (events, places, people, journeys) this article connects to. */
  khoji_ids: string[];
};
export type WorkingCopy = ArticleFields & {
  id: string; rev: number; author_id: string | null; origin: ArticleOrigin | null; archived: boolean;
  created_at: string; updated_at: string; last_version_at: string | null;
};
export type VersionKind = "created" | "autosave" | "saved" | "published" | "unpublished" | "archived" | "restored";
export type Version = { id: string; n: number; kind: VersionKind; note: string; at: string; words: number; title: string; mode: PublicationMode };

export const MODES: Record<PublicationMode, { label: string; help: string }> = {
  full: { label: "Full article", help: "Readers get the complete text." },
  excerpt: { label: "Selected excerpts", help: "Readers get only the passages you choose. The full text stays private." },
  reference: { label: "Reference only", help: "Readers get the title, summary and sources, with no text." },
};
export const VERIFICATIONS: Record<Verification, { label: string; help: string }> = {
  unverified: { label: "Not yet verified", help: "Readers are told that the sources have not been checked independently." },
  sources_checked: { label: "Sources checked by me", help: "Choose this only if you have checked the sources against the editions you name." },
};
export const DEFAULT_CATEGORIES = ["Gurbani Research", "Sikh History & Itihaas", "Classical Granth Translation", "Gurmat Philosophy", "Raag & Gurmat Sangeet", "Sikh Women & Leadership"];

export type OpenCorrection = { id: string; where: string; severity: string; finding: string };
export type OriginState = { status: string; corrections: OpenCorrection[] } | null;
export type Check = { code: string; level: "stop" | "override" | "warn"; text: string; details?: string[] };

export const needsReason = (checks: Check[]) => checks.some((c) => c.level === "override");

export const slugify = (title: string) => title.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");


export type PublicLabel = { tone: "reviewed" | "checked" | "unverified" | "community"; label: string; text: string };
/** The words readers see about how far an article has been checked. */
export function readerLabel(a: { review_status?: string; reviewed_by_name?: string | null; verification?: Verification | null; publication_tier?: string }): PublicLabel {
  if (a.review_status === "independently_reviewed") return { tone: "reviewed", label: "Independently reviewed", text: a.reviewed_by_name ? `Reviewed by ${a.reviewed_by_name}, who did not write it.` : "Reviewed by someone who did not write it." };
  if (a.verification === "sources_checked") return { tone: "checked", label: "Sources checked by the editor", text: "The editor checked the sources. No one independent has reviewed the article yet." };
  if (a.verification === "unverified") return { tone: "unverified", label: "Not yet verified", text: "Published before its sources were checked independently. Details may change." };
  return { tone: "community", label: "Not independently reviewed", text: "Written by a member of the community. No one independent has reviewed it yet." };
}
