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

export type CitationSourceClassification = "primary" | "secondary" | "tertiary";

export type CitationClaimStatus =
  | "verified_fact"
  | "scholarly_interpretation"
  | "disputed_account"
  | "ai_assisted";

export const SOURCE_CLASSIFICATION_LABELS: Record<
  CitationSourceClassification,
  string
> = {
  primary: "Primary Historical / Scriptural Source",
  secondary: "Secondary Academic Analysis",
  tertiary: "Tertiary Encyclopaedia / Compendium",
};

export const CLAIM_STATUS_LABELS: Record<CitationClaimStatus, string> = {
  verified_fact: "Verified Historical / Scriptural Record",
  scholarly_interpretation: "Scholarly Interpretation",
  disputed_account: "Disputed / Multiple Accounts",
  ai_assisted: "AI-Assisted Discovery (Human Review Pending)",
};

export interface StructuredCitation {
  id: string;
  type: CitationSourceType;
  verification_source?: CitationVerificationSource;
  title: string;
  author?: string | null;
  publisher?: string | null;
  edition?: string | null;
  year?: string | null;
  page?: string | null;
  chapter?: string | null;
  chhand?: string | null;
  doi?: string | null;
  isbn?: string | null;
  ang?: number | null;
  shabad_id?: number | null;
  gurmukhi_quote?: string | null;
  translation?: string | null;
  url?: string | null;
  source_classification?: CitationSourceClassification | null;
  copyright_status?: string | null;
  claim_status?: CitationClaimStatus | null;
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

const VALID_CLASSIFICATIONS = new Set<CitationSourceClassification>([
  "primary",
  "secondary",
  "tertiary",
]);

const VALID_CLAIM_STATUSES = new Set<CitationClaimStatus>([
  "verified_fact",
  "scholarly_interpretation",
  "disputed_account",
  "ai_assisted",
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
      publisher:
        typeof rec.publisher === "string" && rec.publisher.trim()
          ? rec.publisher.trim().slice(0, 160)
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
      chapter:
        typeof rec.chapter === "string" && rec.chapter.trim()
          ? rec.chapter.trim().slice(0, 100)
          : null,
      chhand:
        typeof rec.chhand === "string" && rec.chhand.trim()
          ? rec.chhand.trim().slice(0, 80)
          : null,
      doi:
        typeof rec.doi === "string" && rec.doi.trim()
          ? rec.doi.trim().slice(0, 120)
          : null,
      isbn:
        typeof rec.isbn === "string" && rec.isbn.trim()
          ? rec.isbn.trim().slice(0, 40)
          : null,
      ang: angVal,
      shabad_id: shabadVal,
      gurmukhi_quote: quoteVal,
      translation:
        typeof rec.translation === "string" && rec.translation.trim()
          ? rec.translation.trim().slice(0, 800)
          : null,
      url: sanitizeSafeExternalUrl(rec.url),
      source_classification: VALID_CLASSIFICATIONS.has(
        String(rec.source_classification || "") as CitationSourceClassification
      )
        ? (String(rec.source_classification) as CitationSourceClassification)
        : null,
      copyright_status:
        typeof rec.copyright_status === "string" && rec.copyright_status.trim()
          ? rec.copyright_status.trim().slice(0, 120)
          : null,
      claim_status: VALID_CLAIM_STATUSES.has(
        String(rec.claim_status || "") as CitationClaimStatus
      )
        ? (String(rec.claim_status) as CitationClaimStatus)
        : null,
      notes:
        typeof rec.notes === "string" && rec.notes.trim()
          ? rec.notes.trim().slice(0, 400)
          : null,
    });
  }

  return out;
}

function buildLocatorSuffix(c: StructuredCitation): string[] {
  const parts: string[] = [];
  if (c.ang) parts.push(`Ang ${c.ang}`);
  if (c.chapter) parts.push(`ch. ${c.chapter}`);
  if (c.chhand) parts.push(`Chhand ${c.chhand}`);
  if (c.page) parts.push(`p. ${c.page}`);
  return parts;
}

/**
 * Deterministic Harvard formatting (never invents missing metadata).
 */
export function formatCitationHarvard(c: StructuredCitation): string {
  const parts: string[] = [];
  if (c.author) {
    parts.push(c.year ? `${c.author} (${c.year})` : c.author);
  } else if (c.year) {
    parts.push(`(${c.year})`);
  }
  parts.push(c.title);
  if (c.edition) parts.push(c.edition);
  if (c.publisher) parts.push(c.publisher);
  const locators = buildLocatorSuffix(c);
  if (locators.length > 0) parts.push(locators.join(", "));
  if (c.doi) parts.push(`doi:${c.doi}`);
  else if (c.isbn) parts.push(`ISBN ${c.isbn}`);
  if (c.url) parts.push(`Available at: ${c.url}`);
  return `${parts.join(". ")}.`;
}

/**
 * Deterministic Chicago (Notes & Bibliography) formatting.
 */
export function formatCitationChicago(c: StructuredCitation): string {
  const lead = c.author ? `${c.author}. ` : "";
  const pubBits = [c.edition, c.publisher, c.year].filter(Boolean).join(", ");
  const locators = buildLocatorSuffix(c).join(", ");
  const extras = [
    c.doi ? `https://doi.org/${c.doi.replace(/^https?:\/\/doi\.org\//i, "")}` : null,
    !c.doi && c.url ? c.url : null,
  ]
    .filter(Boolean)
    .join(". ");

  return [
    `${lead}${c.title}`,
    pubBits || null,
    locators || null,
    extras || null,
  ]
    .filter(Boolean)
    .join(". ")
    .replace(/\.\.+/g, ".");
}

/**
 * Deterministic MLA formatting.
 */
export function formatCitationMla(c: StructuredCitation): string {
  const segments: string[] = [];
  if (c.author) segments.push(c.author);
  segments.push(c.title);
  if (c.edition) segments.push(c.edition);
  if (c.publisher) segments.push(c.publisher);
  if (c.year) segments.push(c.year);
  const locators = buildLocatorSuffix(c);
  if (locators.length > 0) segments.push(locators.join(", "));
  if (c.doi) segments.push(`doi:${c.doi}`);
  else if (c.url) segments.push(c.url);
  return `${segments.join(", ")}.`;
}

function cleanBibValue(val: string): string {
  return val
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[\\{}]/g, "")
    .trim();
}

function cleanRisValue(val: string): string {
  return val.replace(/[\r\n\t]+/g, " ").trim();
}

export function exportCitationsBibTeX(citations: StructuredCitation[]): string {
  return citations
    .map((c, idx) => {
      const bibType =
        c.type === "journal_article"
          ? "article"
          : c.type === "academic_book" || c.type === "puratan_granth"
            ? "book"
            : c.type === "manuscript"
              ? "unpublished"
              : "misc";
      const keyBase = (c.author || c.title)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "")
        .slice(0, 16) || "ref";
      const citeKey = `${keyBase}${c.year || ""}_${idx + 1}`;
      const lines: string[] = [`@${bibType}{${citeKey},`, `  title = {${cleanBibValue(c.title)}}`];
      if (c.author) lines.push(`  author = {${cleanBibValue(c.author)}}`);
      if (c.publisher) lines.push(`  publisher = {${cleanBibValue(c.publisher)}}`);
      if (c.edition) lines.push(`  edition = {${cleanBibValue(c.edition)}}`);
      if (c.year) lines.push(`  year = {${cleanBibValue(c.year)}}`);
      if (c.chapter) lines.push(`  chapter = {${cleanBibValue(c.chapter)}}`);
      if (c.page || c.ang) {
        const pg = c.ang ? `Ang ${c.ang}${c.page ? `, ${c.page}` : ""}` : String(c.page);
        lines.push(`  pages = {${cleanBibValue(pg)}}`);
      }
      if (c.doi) lines.push(`  doi = {${cleanBibValue(c.doi)}}`);
      if (c.isbn) lines.push(`  isbn = {${cleanBibValue(c.isbn)}}`);
      if (c.url) lines.push(`  url = {${cleanBibValue(c.url)}}`);
      if (c.notes) lines.push(`  note = {${cleanBibValue(c.notes)}}`);
      return `${lines.join(",\n")}\n}`;
    })
    .join("\n\n");
}

export function exportCitationsRIS(citations: StructuredCitation[]): string {
  return citations
    .map((c) => {
      const ty =
        c.type === "journal_article"
          ? "JOUR"
          : c.type === "academic_book" || c.type === "puratan_granth"
            ? "BOOK"
            : c.type === "manuscript"
              ? "MANSCPT"
              : "GEN";
      const lines: string[] = [`TY  - ${ty}`, `TI  - ${cleanRisValue(c.title)}`];
      if (c.author) lines.push(`AU  - ${cleanRisValue(c.author)}`);
      if (c.publisher) lines.push(`PB  - ${cleanRisValue(c.publisher)}`);
      if (c.edition) lines.push(`ET  - ${cleanRisValue(c.edition)}`);
      if (c.year) lines.push(`PY  - ${cleanRisValue(c.year)}`);
      if (c.page) lines.push(`SP  - ${cleanRisValue(c.page)}`);
      if (c.ang) lines.push(`N1  - Ang ${c.ang}${c.chhand ? `, Chhand ${cleanRisValue(c.chhand)}` : ""}`);
      if (c.doi) lines.push(`DO  - ${cleanRisValue(c.doi)}`);
      if (c.isbn) lines.push(`SN  - ${cleanRisValue(c.isbn)}`);
      if (c.url) lines.push(`UR  - ${cleanRisValue(c.url)}`);
      if (c.notes) lines.push(`AB  - ${cleanRisValue(c.notes)}`);
      lines.push("ER  - ");
      return lines.join("\n");
    })
    .join("\n\n");
}
