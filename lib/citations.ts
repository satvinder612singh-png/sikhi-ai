/**
 * Shared structured citation types & strict XSS-safe sanitization helpers
 * used by SikhStacks articles, Scholarly Review notes, and Sangat Q&A.
 */

export type CitationSourceType =
  | "gurbani"
  | "puratan_granth"
  | "manuscript"
  | "academic_book"
  | "journal_article"
  | "historical_archive";

export const QNA_CATEGORIES = [
  "Gurbani & Meaning",
  "Sikh History & Itihaas",
  "Rehat & Daily Practice",
  "Puratan Granths & Manuscripts",
  "Kirtan & Raags",
  "Beginner Questions",
] as const;

export const CITATION_TYPE_LABELS: Record<CitationSourceType, string> = {
  gurbani: "Gurbani (SGGS / BaniDB)",
  puratan_granth: "Puratan Granth",
  manuscript: "Manuscript / Bir",
  academic_book: "Academic Book",
  journal_article: "Journal Article",
  historical_archive: "Historical Archive",
};

export type CitationVerificationSource = "banidb_verified" | "user_submitted";

export interface StructuredCitation {
  id: string;
  type: CitationSourceType;
  verification_source?: CitationVerificationSource;
  title: string;
  author?: string | null;
  edition?: string | null;
  year?: string | null;
  page?: string | null;
  ang?: number | null;
  shabad_id?: number | null;
  gurmukhi_quote?: string | null;
  url?: string | null;
  notes?: string | null;
}

const VALID_TYPES = new Set<CitationSourceType>([
  "gurbani",
  "puratan_granth",
  "manuscript",
  "academic_book",
  "journal_article",
  "historical_archive",
]);

/**
 * Strictly validates external URLs against XSS / unsafe schemes.
 * Allows ONLY `http:` and `https:`.
 */
export function sanitizeSafeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const candidate = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : trimmed.startsWith("//")
        ? `https:${trimmed}`
        : trimmed;
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString().slice(0, 1000);
  } catch {
    return null;
  }
}

/**
 * Validates Markdown link hrefs: allows `http:`, `https:`, or safe relative
 * paths starting with `/` (never `//` protocol-relative or `javascript:`/`data:`).
 */
export function sanitizeMarkdownHref(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed.slice(0, 500);
  }
  return sanitizeSafeExternalUrl(trimmed);
}

export function sanitizeCitationsList(
  raw: unknown,
  maxItems = 25
): StructuredCitation[] {
  if (!Array.isArray(raw)) return [];
  const out: StructuredCitation[] = [];

  for (let i = 0; i < raw.length && out.length < maxItems; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const rawType = String(rec.type || "historical_archive").trim().toLowerCase();
    const type: CitationSourceType = VALID_TYPES.has(rawType as CitationSourceType)
      ? (rawType as CitationSourceType)
      : "historical_archive";
    const title = String(rec.title || "").trim().slice(0, 240);
    if (!title) continue;

    const angNum = Number(rec.ang);
    const shabadNum = Number(rec.shabad_id);

    const angVal =
      Number.isInteger(angNum) && angNum >= 1 && angNum <= 1430 ? angNum : null;
    const shabadVal =
      Number.isInteger(shabadNum) && shabadNum >= 1 && shabadNum <= 999999
        ? shabadNum
        : null;
    const quoteVal =
      typeof rec.gurmukhi_quote === "string" && rec.gurmukhi_quote.trim()
        ? rec.gurmukhi_quote.trim().slice(0, 600)
        : null;
    const isBaniDbVerified =
      rec.verification_source === "banidb_verified" &&
      type === "gurbani" &&
      Boolean(quoteVal) &&
      Boolean(angVal || shabadVal);

    out.push({
      id:
        typeof rec.id === "string" && rec.id.trim()
          ? rec.id.trim().slice(0, 64)
          : `cit_${i + 1}`,
      type,
      verification_source: isBaniDbVerified
        ? "banidb_verified"
        : "user_submitted",
      title,
      author:
        typeof rec.author === "string" && rec.author.trim()
          ? rec.author.trim().slice(0, 160)
          : null,
      edition:
        typeof rec.edition === "string" && rec.edition.trim()
          ? rec.edition.trim().slice(0, 120)
          : null,
      year:
        typeof rec.year === "string" && rec.year.trim()
          ? rec.year.trim().slice(0, 32)
          : typeof rec.year === "number" && Number.isFinite(rec.year)
            ? String(rec.year).slice(0, 16)
            : null,
      page:
        typeof rec.page === "string" && rec.page.trim()
          ? rec.page.trim().slice(0, 60)
          : null,
      ang: angVal,
      shabad_id: shabadVal,
      gurmukhi_quote: quoteVal,
      url: sanitizeSafeExternalUrl(rec.url),
      notes:
        typeof rec.notes === "string" && rec.notes.trim()
          ? rec.notes.trim().slice(0, 400)
          : null,
    });
  }

  return out;
}
