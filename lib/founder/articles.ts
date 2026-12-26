/**
 * The Founder's articles: how incoming fields are cleaned, and what is checked before one is published. These are pure
 * functions, so the rules can be tested without a database.
 */
import { sanitizeCitationsList, sanitizeSafeExternalUrl } from "@/lib/citations";
import { slugify, type ArticleFields, type ArticleOrigin, type Check, type OriginState } from "./article-types";
import { countWords, mostlyGurmukhi, parseMarkdown, plainOf, plainText } from "@/lib/rich-text/markdown";
import { isLocalPicture } from "@/lib/local-picture";
import { sanitizeImageUrl } from "@/lib/storage-safety";

const line = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : undefined);
export const MAX_BYTES = 880_000;
/** Keeps only known fields, each in a safe form. Fields that were not sent are left alone. */
export function cleanFields(input: Record<string, unknown>): Partial<ArticleFields> {
  const out: Partial<ArticleFields> = {};
  const put = <K extends keyof ArticleFields>(key: K, value: ArticleFields[K] | undefined) => { if (value !== undefined) out[key] = value; };
  if ("title" in input) put("title", line(input.title, 180));
  if ("slug" in input && typeof input.slug === "string") put("slug", slugify(input.slug));
  if ("summary" in input && typeof input.summary === "string") put("summary", input.summary.trim().slice(0, 600));
  for (const key of ["body", "excerpt"] as const) if (typeof input[key] === "string") put(key, (input[key] as string).replace(/\u0000/g, ""));
  if ("cover_image_url" in input) put("cover_image_url", input.cover_image_url ? (isLocalPicture(input.cover_image_url) ? String(input.cover_image_url) : sanitizeImageUrl(input.cover_image_url)) : null);
  if ("cover_alt" in input) put("cover_alt", line(input.cover_alt, 300));
  if ("cover_credit" in input) put("cover_credit", line(input.cover_credit, 300));
  if ("author_name" in input) put("author_name", line(input.author_name, 120));
  if ("category" in input) put("category", line(input.category, 80));
  if (Array.isArray(input.tags)) put("tags", [...new Set(input.tags.map((t) => line(t, 40) ?? "").filter(Boolean))].slice(0, 12));
  if ("citations" in input) put("citations", sanitizeCitationsList(input.citations, 200));
  if ("source_name" in input) put("source_name", line(input.source_name, 160));
  if ("source_url" in input) put("source_url", input.source_url ? sanitizeSafeExternalUrl(input.source_url) : null);
  if (input.mode === "full" || input.mode === "excerpt" || input.mode === "reference") put("mode", input.mode);
  if (input.verification === "unverified" || input.verification === "sources_checked") put("verification", input.verification);
  if ("reader_note" in input && typeof input.reader_note === "string") put("reader_note", input.reader_note.trim().slice(0, 600));
  if (Array.isArray(input.khoji_ids)) {
    put("khoji_ids", [...new Set(input.khoji_ids.map((id) => (typeof id === "string" ? id.trim() : "")).filter((id) => /^[A-Za-z0-9._-]{1,120}$/.test(id)))].slice(0, 24));
  }
  return out;
}

/** What visitors receive for each way of publishing. The rest never leaves the private working copy. */
export const publicText = (a: Pick<ArticleFields, "mode" | "body" | "excerpt">): string => (a.mode === "full" ? a.body : a.mode === "excerpt" ? a.excerpt : "").trim();

const INTERNAL: [RegExp, string][] = [
  [/\bLEVEL [1-5]\b\s*[—–-]/, "Reading-level headings, such as “LEVEL 4 — RESEARCH DESK”"],
  [/\b(?:H\d{2}[A-Z]-[A-Z0-9-]*\d{2,}|[A-Z]{3,}-S\d{3})\b/, "Internal reference codes, such as “H08A-P01-001”"],
  [/\b(?:batch_\w+|[\w-]+\.md)\b/i, "Names of research files"],
  [/drive\.google\.com|docs\.google\.com|[A-Z]:\\|\/home\//, "Private links or folder names"],
  [/private editorial|draft research record|working copy|not for publication|do not publish/i, "Editorial status notes"],
];

/**
 * Everything the Founder should know before publishing. “stop” cannot be published. “override” needs a written reason,
 * which is recorded. “warn” only needs to be read.
 */
export function publicationChecks(a: ArticleFields & { origin: ArticleOrigin | null }, origin: OriginState, independentlyReviewed = false): Check[] {
  const checks: Check[] = [], text = publicText(a);
  const add = (code: string, level: Check["level"], message: string, details?: string[]) => checks.push({ code, level, text: message, ...(details?.length ? { details } : {}) });
  if (a.title.length < 3) add("title", "stop", "Give the article a title.");
  if (a.summary.length < 10) add("summary", "stop", "Write a short summary. It is shown in lists and search results.");
  if (!a.slug) add("slug", "stop", "Give the article a web address.");
  if (a.mode === "full" && countWords(a.body) < 5) add("body", "stop", "The article has no text yet.");
  if (a.mode === "excerpt" && countWords(a.excerpt) < 5) add("excerpt", "stop", "Choose at least one passage to publish as an excerpt.");
  if (a.mode === "reference" && !a.citations.length && !a.source_url) add("reference", "stop", "Add at least one source, so readers have something to refer to.");

  const serious = (origin?.corrections ?? []).filter((c) => c.severity === "critical" || c.severity === "high");
  if (a.origin && a.verification === "sources_checked" && serious.length) add("claim", "stop", "“Sources checked by me” cannot be used while serious corrections are open. Settle them in Research, or choose “Not yet verified”.");
  if (a.origin && !independentlyReviewed) {
    if (serious.length) add("corrections", "override", `The research file has ${serious.length} serious ${serious.length === 1 ? "correction" : "corrections"} still open.`, serious.map((c) => `${c.where.replace(/[*`]/g, "")}: ${plainText(c.finding).slice(0, 220)}`));
    if (origin?.status === "held") add("held", "override", "The research file is marked “Held”, which means it was set aside until questions are settled.");
    if (a.verification === "unverified") add("unverified", "override", "This research has not been verified. Readers will see that on the article.");
  }
  if (a.mode !== "reference") {
    const notes = INTERNAL.filter(([pattern]) => pattern.test(text)).map(([, name]) => name);
    if (notes.length) add("internal", a.origin ? "override" : "warn", "The text still contains research notes that readers may not expect.", notes);
    const { tokens } = parseMarkdown(text);
    const pictures = tokens.filter((t) => t.type === "figure"), uncredited = pictures.filter((t) => !(t.meta as { credit?: string }).credit).length, undescribed = pictures.filter((t) => !(t.meta as { alt?: string }).alt).length;
    if (uncredited) add("credit", "warn", `${uncredited} ${uncredited === 1 ? "picture has" : "pictures have"} no credit or licence.`);
    if (undescribed) add("alt", "warn", `${undescribed} ${undescribed === 1 ? "picture has" : "pictures have"} no description for people who cannot see it.`);
    let quote = 0; const verses: string[] = [];
    for (const t of tokens) {
      if (t.type === "blockquote_open") quote++; if (t.type === "blockquote_close") quote--;
      const words = t.children ? plainOf(t.children) : "";
      if (t.type === "inline" && (quote ? /[\u0A00-\u0A7F]/.test(words) : mostlyGurmukhi(words) && /॥/.test(words)) && !/\b(?:Ang|p\.|Pauri|Vaar|Vār|Chhand)\b|ਅੰਗ|\d/i.test(words.replace(/॥[੦-੯]+॥/g, ""))) verses.push(words.slice(0, 90));
    }
    if (verses.length) add("ang", "warn", `${verses.length} ${verses.length === 1 ? "quotation in Gurmukhi has" : "quotations in Gurmukhi have"} no Ang or page beside ${verses.length === 1 ? "it" : "them"}.`, verses.slice(0, 5));
  }
  if (!a.citations.length && a.mode !== "reference") add("sources", "warn", "The article lists no sources.");
  if (a.cover_image_url && !a.cover_credit) add("cover", "warn", "The cover picture has no credit or licence.");
  return checks;
}

