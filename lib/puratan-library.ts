import {
  sanitizeSafeExternalUrl,
  type CitationSourceType,
  type StructuredCitation,
} from "@/lib/citations";
import type { LibraryEditionRights } from "@/lib/library-rights";

/**
 * Shared types, safe URL validators, and seeded default catalogue for the
 * Firestore-backed Puratan Literature & Historical Research Library.
 */

export const LIBRARY_CATEGORIES = [
  "Scriptural Teeka & Manuscript",
  "Historical Chronicle",
  "Gurmat Musicology & Rehit",
  "Canonical Bani & Lexicon",
  "Janamsakhi & Hagiography",
  "Rehitnama & Hukamnama",
  "Modern Historical Scholarship",
] as const;

export type LibraryCategory = (typeof LIBRARY_CATEGORIES)[number];

export type LibrarySourceKind =
  | "original_manuscript"
  | "printed_edition"
  | "transcription"
  | "translation"
  | "modern_scholarship";

export const SOURCE_KIND_LABELS: Record<LibrarySourceKind, string> = {
  original_manuscript: "Original Manuscript / Bir",
  printed_edition: "Printed Edition",
  transcription: "Transcription",
  translation: "Translation",
  modern_scholarship: "Modern Scholarly Interpretation",
};

export type LicensingStatus =
  | "public_domain"
  | "open_access"
  | "external_reference_only"
  | "institutional_archive";

export const LICENSING_LABELS: Record<LicensingStatus, string> = {
  public_domain: "Public Domain",
  open_access: "Open Access / Creative Commons",
  external_reference_only: "External Reference Only (Copyrighted)",
  institutional_archive: "Institutional Archive Link",
};

export type LibraryWorkStatus = "approved" | "pending_review" | "hidden";

export type LibraryReviewKind =
  | "independent_scholarly_review"
  | "administrative_publication";

export interface PuratanPendingRevision {
  id: string;
  kind: "add_edition" | "update_metadata";
  proposed_edition?: PuratanEditionRecord | null;
  proposed_metadata?: {
    title_english?: string;
    title_gurmukhi?: string;
    author?: string;
    category?: LibraryCategory;
    composition_date?: string;
    edition_publication_date?: string;
    publisher?: string;
    language_script?: string;
    manuscript_archive_ref?: string;
    source_url?: string | null;
    source_kind?: LibrarySourceKind;
    licensing_status?: LicensingStatus;
    summary?: string;
    historical_context?: string;
    scholarly_notes?: string;
    disputed_notes?: string;
  } | null;
  change_note?: string | null;
  submitted_by_uid: string;
  submitted_by_name: string;
  submitted_at: string;
}

export interface PuratanChapterSample {
  title: string;
  reference: string;
  gurmukhi: string;
  transliteration: string;
  punjabiTeeka: string;
  englishTranslation: string;
  scholarlyNote: string;
}

export interface PuratanEditionRecord {
  id: string;
  label: string;
  source_kind: LibrarySourceKind;
  edition_date?: string | null;
  publisher?: string | null;
  language_script?: string | null;
  translator_or_editor?: string | null;
  archive_reference?: string | null;
  source_url: string;
  embed_url?: string | null;
  licensing_status: LicensingStatus;
  notes?: string | null;
  rights?: LibraryEditionRights;
  rights_restricted?: boolean;
  submitted_by_uid?: string;
}

export type ExternalHostType =
  | "google_drive"
  | "internet_archive"
  | "sikh_archive"
  | "wikimedia"
  | "institutional"
  | "other";

export const EXTERNAL_HOST_LABELS: Record<ExternalHostType, string> = {
  google_drive: "Google Drive PDF",
  internet_archive: "Internet Archive",
  sikh_archive: "Sikh Literature Archive",
  wikimedia: "Wikimedia Commons",
  institutional: "University / Museum Repository",
  other: "External Archive",
};

export interface PuratanLibraryWorkRecord {
  id: string;
  slug: string;
  numeral?: string;
  status: LibraryWorkStatus;
  category: LibraryCategory;
  title_english: string;
  title_gurmukhi: string;
  author: string;
  composition_date: string;
  edition_publication_date: string;
  publisher: string;
  language_script: string;
  manuscript_archive_ref: string;
  source_url: string | null;
  external_host_type?: ExternalHostType;
  pdf_embed_url?: string | null;
  preview_image_url?: string | null;
  transcription_permitted?: boolean;
  digitisation_folio_id?: string | null;
  knowledge_node_ids?: string[];
  page_count?: number | null;
  isbn_or_oclc?: string | null;
  copyright_reviewed?: boolean;
  copyright_review_note?: string | null;
  source_kind: LibrarySourceKind;
  licensing_status: LicensingStatus;
  summary: string;
  historical_context: string;
  scholarly_notes: string;
  disputed_notes: string;
  volumes_count?: string;
  supports_live_ang_reader?: boolean;
  default_ang?: number;
  gurmat_veechar_url?: string | null;
  editions: PuratanEditionRecord[];
  chapters: PuratanChapterSample[];
  submitted_by_uid?: string | null;
  submitted_by_name?: string | null;
  reviewed_by_uid?: string | null;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  review_kind?: LibraryReviewKind | null;
  independently_reviewed?: boolean;
  pending_revision?: PuratanPendingRevision | null;
  created_at: string;
  updated_at: string;
}

/**
 * Strips unapproved pending revisions before returning a library work on any
 * public endpoint, ensuring approved resources stay live without leaking
 * unreviewed edits.
 */
const DEFAULT_BASELINE_IDS = new Set([
  "sggs-darpan",
  "panth-prakash",
  "suraj-prakash",
  "puratan-sggs-manuscript",
  "pracheen-reet-ratnavli",
  "khalsa-dharam-shastar",
]);

export function stripPrivateLibraryFields(
  work: PuratanLibraryWorkRecord
): PuratanLibraryWorkRecord {
  const isPublicReadingBaseline =
    work.status === "approved" &&
    (work.licensing_status === "public_domain" || DEFAULT_BASELINE_IDS.has(work.id));
  return {
    ...work,
    editions: work.editions.map(({ submitted_by_uid: _submitter, ...edition }) => {
      const editionIsOpenPublic =
        isPublicReadingBaseline &&
        !edition.rights_restricted &&
        (edition.licensing_status === "public_domain" ||
          (DEFAULT_BASELINE_IDS.has(work.id) && edition.licensing_status === "institutional_archive"));
      return {
        ...edition,
        embed_url:
          !edition.rights_restricted && (edition.rights?.permissions.embed || (!edition.rights && editionIsOpenPublic))
            ? edition.embed_url
            : null,
        licensing_status: edition.rights_restricted
          ? "external_reference_only"
          : edition.rights
            ? edition.licensing_status
            : editionIsOpenPublic
              ? edition.licensing_status
              : "external_reference_only",
      };
    }),
    licensing_status: work.editions.some(edition => edition.rights) || isPublicReadingBaseline
      ? work.licensing_status
      : "external_reference_only",
    pdf_embed_url: null,
    preview_image_url: null,
    copyright_reviewed: work.editions.some(edition => edition.rights),
    transcription_permitted: work.editions.some(edition => edition.rights?.permissions.transcribe),
    pending_revision: null,
  };
}

const VALID_SOURCE_KINDS = new Set<LibrarySourceKind>([
  "original_manuscript",
  "printed_edition",
  "transcription",
  "translation",
  "modern_scholarship",
]);

const VALID_LICENSES = new Set<LicensingStatus>([
  "public_domain",
  "open_access",
  "external_reference_only",
  "institutional_archive",
]);

/**
 * Strictly restricts embedded reader iframes to Internet Archive's official
 * BookReader embed endpoint (`https://archive.org/embed/...`) to prevent
 * arbitrary iframe injection or unsafe embeds.
 */
export function sanitizeArchiveEmbedUrl(raw: unknown): string | null {
  const safe = sanitizeSafeExternalUrl(raw);
  if (!safe) return null;
  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase();
    if (
      parsed.protocol === "https:" &&
      host === "archive.org" &&
      parsed.pathname.startsWith("/embed/")
    ) {
      return parsed.toString().slice(0, 600);
    }
    if (
      parsed.protocol === "https:" &&
      (host === "drive.google.com" || host === "docs.google.com") &&
      /^\/file\/d\/[a-zA-Z0-9_-]{8,128}\/preview$/i.test(parsed.pathname)
    ) {
      return parsed.toString().slice(0, 600);
    }
  } catch {
    // invalid
  }
  return null;
}

export function detectExternalHostType(rawUrl?: string | null): ExternalHostType {
  if (!rawUrl) return "other";
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    if (
      host === "drive.google.com" ||
      host === "docs.google.com" ||
      host.endsWith(".googleusercontent.com")
    ) {
      return "google_drive";
    }
    if (host === "archive.org" || host.endsWith(".archive.org")) {
      return "internet_archive";
    }
    if (
      host.includes("gurmatveechar") ||
      host.includes("sikhi") ||
      host.includes("panjabdigilib") ||
      host.includes("srigranth") ||
      host.includes("khalsa")
    ) {
      return "sikh_archive";
    }
    if (host === "commons.wikimedia.org" || host.endsWith(".wikimedia.org")) {
      return "wikimedia";
    }
    if (
      host.endsWith(".edu") ||
      host.endsWith(".ac.uk") ||
      host.endsWith(".ac.in") ||
      host.endsWith(".gov") ||
      host.includes("bl.uk")
    ) {
      return "institutional";
    }
  } catch {
    return "other";
  }
  return "other";
}

export function derivePermittedReaderEmbedUrl(
  rawUrl: string | null | undefined,
  licensingStatus: LicensingStatus,
  explicitEmbedUrl?: string | null
): string | null {
  if (licensingStatus === "external_reference_only") return null;
  const cleanExplicit = sanitizeArchiveEmbedUrl(explicitEmbedUrl);
  if (cleanExplicit) return cleanExplicit;
  const safe = sanitizeSafeExternalUrl(rawUrl);
  if (!safe) return null;
  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase();
    if (host === "archive.org") {
      const m = parsed.pathname.match(/^\/(?:details|embed)\/([^/?#]+)/i);
      if (m?.[1]) {
        return `https://archive.org/embed/${encodeURIComponent(m[1])}`;
      }
    }
    if (host === "drive.google.com" || host === "docs.google.com") {
      const m = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{8,128})/i);
      const id = m?.[1] || parsed.searchParams.get("id");
      if (id && /^[a-zA-Z0-9_-]{8,128}$/.test(id)) {
        return `https://drive.google.com/file/d/${encodeURIComponent(id)}/preview`;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function computeLibraryDuplicateKey(
  titleEnglish: string,
  author: string,
  sourceUrl?: string | null
): string {
  const normUrl = (sourceUrl || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "");
  const normTitle = titleEnglish
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const normAuthor = author
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return `${normTitle}::${normAuthor}::${normUrl}`;
}

export function sanitizeKnowledgeNodeIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const clean = String(item || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "")
      .slice(0, 64);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= 12) break;
  }
  return out;
}

export function libraryWorkToStructuredCitation(
  work: PuratanLibraryWorkRecord
): StructuredCitation {
  const typeMap: Record<LibrarySourceKind, CitationSourceType> = {
    original_manuscript: "manuscript",
    printed_edition: "puratan_granth",
    transcription: "historical_archive",
    translation: "academic_book",
    modern_scholarship: "academic_book",
  };
  return {
    id: `cit-${work.id}`,
    type: typeMap[work.source_kind] || "puratan_granth",
    verification_source: "user_submitted",
    title: work.title_english,
    author: work.author,
    publisher: work.publisher || work.manuscript_archive_ref || null,
    edition: work.volumes_count || null,
    year: work.edition_publication_date || work.composition_date || null,
    isbn: work.isbn_or_oclc || null,
    url: work.source_url || null,
    source_classification:
      work.source_kind === "original_manuscript" ||
      work.source_kind === "printed_edition"
        ? "primary"
        : "secondary",
    copyright_status: LICENSING_LABELS[work.licensing_status],
    claim_status: work.disputed_notes
      ? "disputed_account"
      : "verified_fact",
    notes: work.manuscript_archive_ref || null,
  };
}

export function normalizeSourceKind(raw: unknown): LibrarySourceKind {
  const s = String(raw || "").trim().toLowerCase();
  return VALID_SOURCE_KINDS.has(s as LibrarySourceKind)
    ? (s as LibrarySourceKind)
    : "printed_edition";
}

export function normalizeLicensingStatus(raw: unknown): LicensingStatus {
  const s = String(raw || "").trim().toLowerCase();
  return VALID_LICENSES.has(s as LicensingStatus)
    ? (s as LicensingStatus)
    : "external_reference_only";
}

export function normalizeLibraryCategory(raw: unknown): LibraryCategory {
  const s = String(raw || "").trim();
  return (LIBRARY_CATEGORIES as readonly string[]).includes(s)
    ? (s as LibraryCategory)
    : "Historical Chronicle";
}

export function sanitizeEditionsList(
  raw: unknown,
  maxItems = 15,
  includeServerSubmitter = false
): PuratanEditionRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: PuratanEditionRecord[] = [];
  for (let i = 0; i < raw.length && out.length < maxItems; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const label = String(rec.label || "").trim().slice(0, 180);
    const sourceUrl = sanitizeSafeExternalUrl(
      rec.source_url || rec.archiveDetailsUrl
    );
    if (!label || !sourceUrl) continue;

    out.push({
      id:
        typeof rec.id === "string" && rec.id.trim()
          ? rec.id.trim().slice(0, 64)
          : `ed_${i + 1}`,
      label,
      ...(includeServerSubmitter && typeof rec.submitted_by_uid === "string" ?
        { submitted_by_uid: rec.submitted_by_uid } : {}),
      source_kind: normalizeSourceKind(rec.source_kind),
      edition_date:
        typeof rec.edition_date === "string" && rec.edition_date.trim()
          ? rec.edition_date.trim().slice(0, 80)
          : null,
      publisher:
        typeof rec.publisher === "string" && rec.publisher.trim()
          ? rec.publisher.trim().slice(0, 160)
          : null,
      language_script:
        typeof rec.language_script === "string" && rec.language_script.trim()
          ? rec.language_script.trim().slice(0, 120)
          : null,
      translator_or_editor:
        typeof rec.translator_or_editor === "string" &&
        rec.translator_or_editor.trim()
          ? rec.translator_or_editor.trim().slice(0, 160)
          : null,
      archive_reference:
        typeof rec.archive_reference === "string" && rec.archive_reference.trim()
          ? rec.archive_reference.trim().slice(0, 180)
          : null,
      source_url: sourceUrl,
      embed_url: sanitizeArchiveEmbedUrl(rec.embed_url || rec.embedUrl),
      licensing_status: normalizeLicensingStatus(rec.licensing_status),
      notes:
        typeof rec.notes === "string" && rec.notes.trim()
          ? rec.notes.trim().slice(0, 400)
          : null,
    });
  }
  return out;
}

/**
 * Seeded baseline preserving all 6 existing Puratan Granth works from `/granths`
 * with full Phase 3C bibliographic metadata, licensing, and scholarly context.
 */
export const DEFAULT_PURATAN_WORKS: PuratanLibraryWorkRecord[] = [
  {
    id: "sggs-darpan",
    slug: "sggs-darpan",
    numeral: "੧",
    status: "approved",
    category: "Scriptural Teeka & Manuscript",
    title_english: "Sri Guru Granth Sahib Ji Darpan (Prof. Sahib Singh Teeka)",
    title_gurmukhi: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਦਰਪਣ (ਪ੍ਰੋ. ਸਾਹਿਬ ਸਿੰਘ)",
    author: "Prof. Sahib Singh Ji (D.Litt.)",
    composition_date: "1962 – 1964 CE",
    edition_publication_date: "1962 – 1964 CE (10 Volumes)",
    publisher: "Raj Publishers, Jalandhar / Amritsar",
    language_script: "Punjabi (Gurmukhi script)",
    manuscript_archive_ref: "Internet Archive: GuruGranthDarpanPSS",
    source_url: "https://archive.org/details/GuruGranthDarpanPSS",
    external_host_type: "internet_archive",
    pdf_embed_url: "https://archive.org/embed/GuruGranthDarpanPSS",
    transcription_permitted: false,
    knowledge_node_ids: ["ms-damdama-bir", "pub-mahan-kosh"],
    copyright_reviewed: true,
    source_kind: "modern_scholarship",
    licensing_status: "institutional_archive",
    volumes_count: "Complete Ang 1 to 1430 Exegesis + Live Ang Reader",
    summary:
      "The foundational grammatical exegesis (Teeka) of Sri Guru Granth Sahib Ji, unlocking the morphological rules of Gurbani Viyakaran (vowel endings, case markers, and syntax).",
    historical_context:
      "Compiled in mid-20th century Punjab to provide a systematic grammatical reading of Gurbani alongside traditional Sampradai exegetical traditions.",
    scholarly_notes:
      "Use the Built-In Live Ang Reader (Ang 1–1430) to read any Ang with Prof. Sahib Singh's Punjabi Darpan Teeka and English translation, or flip through the 2-Up BookReader.",
    disputed_notes:
      "Represents the grammatical Viyakaran exegetical school; traditional Nirmala, Udasi, and Taksal Teekas (such as Fareedkot Wala Teeka) sometimes offer differing metaphysical or historical readings of specific verses.",
    supports_live_ang_reader: true,
    default_ang: 1,
    gurmat_veechar_url:
      "https://www.gurmatveechar.com/books/Punjabi_Books/Professor_Sahib_Singh/",
    editions: [
      {
        id: "darpan-ia-2up",
        label: "Darpan BookReader (2-Up Flipbook)",
        source_kind: "printed_edition",
        edition_date: "1962–1964 CE",
        publisher: "Raj Publishers",
        language_script: "Punjabi (Gurmukhi)",
        archive_reference: "archive.org/details/GuruGranthDarpanPSS",
        source_url: "https://archive.org/details/GuruGranthDarpanPSS",
        embed_url: "https://archive.org/embed/GuruGranthDarpanPSS?ui=embed#mode/2up",
        licensing_status: "institutional_archive",
      },
    ],
    chapters: [
      {
        title: "Mool Mantar Grammatical Analysis (Ang 1)",
        reference: "Sri Guru Granth Sahib Darpan, Vol. 1 • Ang 1",
        gurmukhi:
          "ੴ ਸਤਿ ਨਾਮੁ ਕਰਤਾ ਪੁਰਖੁ ਨਿਰਭਉ ਨਿਰਵੈਰੁ ਅਕਾਲ ਮੂਰਤਿ ਅਜੂਨੀ ਸੈਭੰ ਗੁਰ ਪ੍ਰਸਾਦਿ ॥",
        transliteration:
          "Ik Oankaar Sat Naamu Kartaa Purakhu Nirbhau Nirvairu Akaal Moorati Ajoonee Saibhang Gur Prasaadi ||",
        punjabiTeeka:
          "ਅਕਾਲ ਪੁਰਖ ਇੱਕ ਹੈ, ਜਿਸ ਦਾ ਨਾਮ 'ਹੋਂਦ ਵਾਲਾ' ਹੈ ਜੋ ਸ੍ਰਿਸ਼ਟੀ ਦਾ ਰਚਨਹਾਰ ਹੈ, ਜੋ ਸਭ ਵਿਚ ਵਿਆਪਕ ਹੈ, ਭੈ ਤੋਂ ਰਹਿਤ ਹੈ, ਵੈਰ-ਰਹਿਤ ਹੈ, ਜਿਸ ਦਾ ਸਰੂਪ ਕਾਲ ਤੋਂ ਪਰੇ ਹੈ, ਜੋ ਜੂਨਾਂ ਵਿਚ ਨਹੀਂ ਆਉਂਦਾ, ਜਿਸ ਦਾ ਪ੍ਰਕਾਸ਼ ਆਪਣੇ ਆਪ ਤੋਂ ਹੋਇਆ ਹੈ ਅਤੇ ਜੋ ਸਤਿਗੁਰੂ ਦੀ ਕਿਰਪਾ ਨਾਲ ਮਿਲਦਾ ਹੈ।",
        englishTranslation:
          "There is One Universal Creator whose Eternal Name is Truth, All-Pervading Doer, Without Fear, Without Enmity, Timeless Form, Unborn, Self-Illuminated, realized through the Guru's Grace.",
        scholarlyNote:
          "Prof. Sahib Singh demonstrates that the Aunkar (ੁ) beneath 'ਨਾਮੁ' and 'ਪੁਰਖੁ' marks the singular nominative subject, while the Sihari (ਿ) on 'ਪ੍ਰਸਾਦਿ' marks the instrumental case ('by means of Grace').",
      },
      {
        title: "Sovereign Equality of Women (Ang 473)",
        reference: "Sri Guru Granth Sahib Darpan, Vol. 3 • Ang 473 (Asa Di Vaar)",
        gurmukhi:
          "ਭੰਡਿ ਜੰਮੀਐ ਭੰਡਿ ਨਿੰਮੀਐ ਭੰਡਿ ਮੰਗਣੁ ਵੀਆਹੁ ॥ ... ਸੋ ਕਿਉ ਮੰਦਾ ਆਖੀਐ ਜਿਤੁ ਜੰਮਹਿ ਰਾਜਾਨ ॥",
        transliteration:
          "Bhandi jammeeai bhandi nimmeeai bhandi manganu veeaahu || ... So kiu mandaa aakheeai jitu jammeh raajaan ||",
        punjabiTeeka:
          "ਇਸਤ੍ਰੀ ਤੋਂ ਜਨਮ ਲਈਦਾ ਹੈ, ਇਸਤ੍ਰੀ ਦੇ ਪੇਟ ਵਿਚ ਹੀ ਪ੍ਰਾਣੀ ਦਾ ਸਰੀਰ ਬਣਦਾ ਹੈ... ਜਿਸ ਇਸਤ੍ਰੀ ਜਾਤੀ ਤੋਂ ਰਾਜੇ (ਅਤੇ ਮਹਾਂਪੁਰਖ) ਜੰਮਦੇ ਹਨ, ਉਸ ਨੂੰ ਮੰਦਾ ਕਿਉਂ ਆਖਿਆ ਜਾਵੇ?",
        englishTranslation:
          "From woman, man is born; within woman, man is conceived... Why call her inferior, from whom sovereigns and great souls are born?",
        scholarlyNote:
          "In Gurbani grammar, 'ਭੰਡਿ' (Bhandi) carries a locative/instrumental Sihari ('through/in woman'), while 'ਭੰਡਹੁ' (Bhandahu) carries the ablative suffix ('from woman').",
      },
    ],
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "panth-prakash",
    slug: "panth-prakash",
    numeral: "੨",
    status: "approved",
    category: "Historical Chronicle",
    title_english: "Sri Gur Panth Prakash (Rattan Singh Bhangu)",
    title_gurmukhi: "ਸ੍ਰੀ ਗੁਰ ਪੰਥ ਪ੍ਰਕਾਸ਼ (ਭਾਈ ਰਤਨ ਸਿੰਘ ਭੰਗੂ)",
    author: "Bhai Rattan Singh Bhangu",
    composition_date: "c. 1809 – 1841 CE",
    edition_publication_date: "1914 CE (Bhai Vir Singh ed.) / 2006 CE English tr.",
    publisher: "Khalsa Samachar, Amritsar / Institute of Sikh Studies",
    language_script: "Punjabi / Braj Bhasha (Gurmukhi script) & English translation",
    manuscript_archive_ref: "Internet Archive: SriGurPanthPrakash",
    source_url: "https://archive.org/details/SriGurPanthPrakash",
    external_host_type: "internet_archive",
    pdf_embed_url: "https://archive.org/embed/SriGurPanthPrakash",
    transcription_permitted: true,
    knowledge_node_ids: ["pers-bhai-mani-singh", "event-khalsa-1699"],
    copyright_reviewed: true,
    source_kind: "printed_edition",
    licensing_status: "public_domain",
    volumes_count: "Original Gurmukhi & English Translation (Episodes 1–81)",
    summary:
      "Primary 18th-century chronicle of the Khalsa's struggle for sovereignty, written by the grandson of Shaheed Bhai Mehtab Singh Ji.",
    historical_context:
      "Composed in Amritsar in response to British East India Company officer Captain Murray's inquiries into Sikh history and sovereignty.",
    scholarly_notes:
      "Records oral testimonies of surviving 18th-century Khalsa warriors on Misl-era history and Panthic self-rule.",
    disputed_notes:
      "Historians compare Bhangu's oral-history chronology with contemporary Persian chronicles (such as Tahmas Nama and Akhbarat-i-Darbar-i-Mualla); scholars also note textual differences between the 1914 Bhai Vir Singh edition and later critical editions (e.g., Balwant Singh Dhillon).",
    gurmat_veechar_url:
      "https://www.gurmatveechar.com/literature?q=f&f=%2FEnglish_Books",
    editions: [
      {
        id: "panth-prakash-gurmukhi",
        label: "Original Gurmukhi BookReader (2-Up)",
        source_kind: "printed_edition",
        edition_date: "1914 CE (Bhai Vir Singh ed.)",
        language_script: "Punjabi / Braj (Gurmukhi)",
        source_url: "https://archive.org/details/SriGurPanthPrakash",
        embed_url: "https://archive.org/embed/SriGurPanthPrakash?ui=embed#mode/2up",
        licensing_status: "public_domain",
      },
      {
        id: "panth-prakash-en-v1",
        label: "Vol. 1 English Translation (Episodes 1–81)",
        source_kind: "translation",
        edition_date: "2006 CE",
        language_script: "English (tr. Kulwant Singh)",
        translator_or_editor: "Prof. Kulwant Singh",
        source_url:
          "https://archive.org/details/SriGurPanthPrakashVolume1episodes1To81",
        embed_url:
          "https://archive.org/embed/SriGurPanthPrakashVolume1episodes1To81?ui=embed#mode/2up",
        licensing_status: "institutional_archive",
      },
    ],
    chapters: [
      {
        title: "Episode 15: The Sovereign Patshahi of the Khalsa",
        reference: "Sri Gur Panth Prakash • Dohra & Chaupai",
        gurmukhi: "ਸਿੰਘਨ ਕੀ ਪਾਤਸ਼ਾਹੀ ਸਾਚੀ । ਸਤਿਗੁਰਿ ਆਪੁ ਸਿੰਘਨ ਕਉ ਦੀਨੀ ॥",
        transliteration:
          "Singhan kee Paatshaahee saachee. Satigur aapu Singhan kau deenee ||",
        punjabiTeeka:
          "ਸਿੰਘਾਂ ਦੀ ਪਾਤਸ਼ਾਹੀ ਸੱਚੀ ਅਤੇ ਸਦੀਵੀ ਹੈ, ਕਿਉਂਕਿ ਸਤਿਗੁਰੂ ਜੀ ਨੇ ਆਪ ਇਹ ਪਾਤਸ਼ਾਹੀ ਖ਼ਾਲਸਾ ਪੰਥ ਨੂੰ ਬਖ਼ਸ਼ੀ ਹੈ।",
        englishTranslation:
          "True and eternal is the sovereignty of the Singhs; the True Guru Himself bestowed this sovereignty upon the Khalsa.",
        scholarlyNote:
          "Written in response to British East India Company Captain Murray's inquiry into by what right the Sikhs claimed sovereignty over Punjab.",
      },
      {
        title: "Episode 78: Bhai Bota Singh & Bhai Garja Singh's Sovereign Toll",
        reference: "Sri Gur Panth Prakash • Episode 78 (1739 CE)",
        gurmukhi:
          "ਚਿੱਠੀ ਲਿਖੀ ਸਿੰਘ ਬੋਤੇ ਹੱਥ । ਭਾਬੀ ਖਾਲਸਾ ਜੀਹਾਂ ਹੈ ਨੱਥ ॥ ਆਨਾ ਲਾਯਾ ਗੱਡੇ ਨੂੰ ਪੈਸਾ ਲਾਯਾ ਖੋਤੇ ॥",
        transliteration:
          "Chitthee likhee Singh Bote hatth. Bhaabee Khaalsaa jeehaan hai natth || Aanaa laayaa gadde noo paisaa laayaa khote ||",
        punjabiTeeka:
          "ਭਾਈ ਬੋਤਾ ਸਿੰਘ ਨੇ ਸਰਾਏ ਨੂਰਦੀਨ ਵਿਖੇ ਖੜ੍ਹੋ ਕੇ ਲਾਹੌਰ ਦੇ ਸੂਬੇਦਾਰ ਜ਼ਕਰੀਆ ਖ਼ਾਨ ਨੂੰ ਖ਼ਤ ਲਿਖਿਆ ਕਿ ਖ਼ਾਲਸਾ ਕਦੇ ਖ਼ਤਮ ਨਹੀਂ ਹੋਇਆ—ਅਸੀਂ ਸ਼ਾਹੀ ਸੜਕ ਉੱਤੇ ਗੱਡੇ ਉੱਤੇ ਆਨਾ ਅਤੇ ਖੋਤੇ ਉੱਤੇ ਪੈਸਾ ਜਜ਼ੀਆ ਲਾ ਕੇ ਪਾਤਸ਼ਾਹੀ ਪ੍ਰਗਟ ਕੀਤੀ ਹੈ।",
        englishTranslation:
          "Bhai Bota Singh wrote directly to the Mughal Governor of Lahore: 'The Khalsa stands sovereign on the Grand Trunk Road, levying one anna per cart and one paisa per donkey.'",
        scholarlyNote:
          "When Mughal officials claimed the Khalsa had been wiped out, Bhai Bota Singh and Bhai Garja Singh stood openly on the royal highway at Tarn Taran to proclaim Khalsa sovereignty unto martyrdom.",
      },
    ],
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "suraj-prakash",
    slug: "suraj-prakash",
    numeral: "੩",
    status: "approved",
    category: "Historical Chronicle",
    title_english: "Sri Gur Pratap Suraj Granth (Kavi Santokh Singh)",
    title_gurmukhi: "ਸ੍ਰੀ ਗੁਰ ਪ੍ਰਤਾਪ ਸੂਰਜ ਗ੍ਰੰਥ (ਮਹਾਂਕਵੀ ਸੰਤੋਖ ਸਿੰਘ)",
    author: "Mahakavi Bhai Santokh Singh Ji (1787 – 1843 CE)",
    composition_date: "Completed 1843 CE",
    edition_publication_date: "1927 – 1935 CE (14 Volumes, Bhai Vir Singh ed.)",
    publisher: "Khalsa Samachar, Amritsar",
    language_script: "Braj Bhasha (Gurmukhi script)",
    manuscript_archive_ref: "Internet Archive: SriGurPartapSurajGranth-Raas01",
    source_url: "https://archive.org/details/SriGurPartapSurajGranth-Raas01",
    source_kind: "printed_edition",
    licensing_status: "public_domain",
    volumes_count: "Sri Nanak Parkash & 12 Raas / 6 Rut",
    summary:
      "The monumental 51,829-verse Braj Bhasha historical epic of the Ten Sikh Gurus, recited and expounded daily in historical Gurdwaras during afternoon Katha.",
    historical_context:
      "Composed under the patronage of Bhai Udai Singh of Kaithal, synthesizing earlier Janamsakhi, Gurbilas, and oral traditions.",
    scholarly_notes:
      "Flip through both Raas 01 and Sri Nanak Parkash in the 2-Up BookReader theater or read key chapters in the Native Reader.",
    disputed_notes:
      "A poetic literary-historical work (Kavya) written 135+ years after Guru Gobind Singh Ji; historians distinguish between its core historical memory, poetic conventions, and miraculous motifs, and cross-check dates with earlier sources like Sri Gur Sobha (1711 CE).",
    gurmat_veechar_url:
      "https://www.gurmatveechar.com/books/Punjabi_Books/Bhai_Vir_Singh/",
    editions: [
      {
        id: "suraj-raas-01",
        label: "Suraj Granth — Raas 01 (2-Up Flipbook)",
        source_kind: "printed_edition",
        edition_date: "1927–1935 CE (Bhai Vir Singh ed.)",
        language_script: "Braj Bhasha (Gurmukhi)",
        source_url: "https://archive.org/details/SriGurPartapSurajGranth-Raas01",
        embed_url:
          "https://archive.org/embed/SriGurPartapSurajGranth-Raas01?ui=embed#mode/2up",
        licensing_status: "public_domain",
      },
      {
        id: "suraj-nanak-parkash-01",
        label: "Vol. 1: Sri Nanak Parkash (2-Up Flipbook)",
        source_kind: "printed_edition",
        edition_date: "1927 CE",
        language_script: "Braj Bhasha (Gurmukhi)",
        source_url:
          "https://archive.org/details/SriGuruPartapSurajGranth01SriNanakParkash1",
        embed_url:
          "https://archive.org/embed/SriGuruPartapSurajGranth01SriNanakParkash1?ui=embed#mode/2up",
        licensing_status: "public_domain",
      },
    ],
    chapters: [
      {
        title: "Manglacharan • Invocation to the Ten Sovereign Lights",
        reference: "Sri Gur Pratap Suraj Granth • Manglacharan",
        gurmukhi:
          "ਏਕੰਕਾਰਾ ਸਤਿਗੁਰੂ ਤਿਹ ਪ੍ਰਸਾਦਿ ਸਚੁ ਹੋਇ । ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ ਵਿਘਨ ਵਿਨਾਸਨ ਸੋਇ ॥",
        transliteration:
          "Ekankaaraa Satiguroo tih prasaadi sachu hoi. Vaahiguroo jee kee fatehi vighan vinaasan soi ||",
        punjabiTeeka:
          "ਇੱਕ ਅਕਾਲ ਪੁਰਖ ਸਤਿਗੁਰੂ ਦੀ ਕਿਰਪਾ ਨਾਲ ਸੱਚ ਦਾ ਪ੍ਰਕਾਸ਼ ਹੁੰਦਾ ਹੈ; ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ ਸਾਰੇ ਵਿਘਨਾਂ ਦਾ ਨਾਸ਼ ਕਰਨ ਵਾਲੀ ਹੈ।",
        englishTranslation:
          "By the Grace of the One Universal True Guru, Truth is realized; Victory belongs to Waheguru Ji, the Destroyer of all obstacles.",
        scholarlyNote:
          "Annotated across 14 volumes by Bhai Vir Singh Ji between 1927 and 1935 with extensive historical footnotes.",
      },
      {
        title: "Raas 1 • Installation of the Adi Granth at Sri Harmandir Sahib (1604)",
        reference: "Sri Gur Pratap Suraj Granth • Raas 1 (Guru Arjan Dev Ji)",
        gurmukhi:
          "ਸ੍ਰੀ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜਬ ਭਯੋ ਤਿਆਰ । ਧਰਯੋ ਹਰਿਮੰਦਰ ਮਧਿ ਉਦਾਰ ॥ ਬਾਬਾ ਬੁੱਢਾ ਜੀ ਗ੍ਰੰਥੀ ਥਾਪੇ । ਪ੍ਰਥਮ ਪ੍ਰਕਾਸ਼ ਕੀਨੋ ਗੁਰ ਆਪੇ ॥",
        transliteration:
          "Sri Granth Sahib jab bhayo tiaar. Dharyo Harimandar madhi udaar || Baabaa Buddhaa Jee Granthee thaape. Pratham prakaash keeno Gur aape ||",
        punjabiTeeka:
          "ਜਦੋਂ ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ ਦੀ ਪਾਵਨ ਬੀੜ ਸੰਪੂਰਨ ਹੋਈ, ਗੁਰੂ ਅਰਜਨ ਦੇਵ ਜੀ ਨੇ ਸ੍ਰੀ ਹਰਿਮੰਦਰ ਸਾਹਿਬ ਵਿਖੇ ਪ੍ਰਕਾਸ਼ ਕੀਤਾ ਅਤੇ ਬਾਬਾ ਬੁੱਢਾ ਜੀ ਨੂੰ ਪਹਿਲੇ ਮੁੱਖ ਗ੍ਰੰਥੀ ਥਾਪਿਆ।",
        englishTranslation:
          "When the sacred volume of Sri Guru Granth Sahib Ji was completed, Guru Arjan Dev Ji installed it inside Sri Harmandir Sahib and appointed Baba Buddha Ji as the first Head Granthi.",
        scholarlyNote:
          "Guru Arjan Dev Ji slept on the floor below the throne of the Granth to establish forever that the Sabad-Guru is supreme above all human forms.",
      },
    ],
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "puratan-sggs-manuscript",
    slug: "puratan-sggs-manuscript",
    numeral: "੪",
    status: "approved",
    category: "Scriptural Teeka & Manuscript",
    title_english: "Puratan Sri Guru Granth Sahib Ji Manuscript (Larivaar Bir)",
    title_gurmukhi: "ਪੁਰਾਤਨ ਹੱਥ-ਲਿਖਤ ਬੀੜ ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ",
    author: "Puratan Gurmukhi Scribal Tradition",
    composition_date: "17th – 18th Century CE (approx.)",
    edition_publication_date: "Digitised Manuscript Facsimile",
    publisher: "Community Digital Preservation / Internet Archive",
    language_script: "Gurmukhi (Larivaar continuous script)",
    manuscript_archive_ref: "Internet Archive: puratan-sri-guru-granth-sahib-ji",
    source_url: "https://archive.org/details/puratan-sri-guru-granth-sahib-ji",
    external_host_type: "internet_archive",
    pdf_embed_url: "https://archive.org/embed/puratan-sri-guru-granth-sahib-ji",
    preview_image_url:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Guru_Granth_Sahib_manuscript_with_superb_handwriting_and_expert_gold_illumination_held_at_Sri_Darbar_Sahib,_Amritsar_02.jpg?width=1200",
    transcription_permitted: true,
    digitisation_folio_id: "ex-kartarpur-folio",
    knowledge_node_ids: ["ms-kartarpur-bir", "pers-bhai-gurdas", "ex-kartarpur-folio"],
    copyright_reviewed: true,
    source_kind: "original_manuscript",
    licensing_status: "public_domain",
    volumes_count: "Complete Illuminated Manuscript + Live Larivaar Ang Reader",
    summary:
      "High-resolution preservation of a historical hand-inscribed Larivaar (continuous unbroken script) manuscript of Sri Guru Granth Sahib Ji.",
    historical_context:
      "Prior to 20th-century Pad-Chhed printing, Sikh scripture manuscripts were hand-copied in continuous Larivaar script by trained scribes.",
    scholarly_notes:
      "Examine original Puratan Gurmukhi calligraphy in the 2-Up BookReader or use the Live Ang Reader in Larivaar mode.",
    disputed_notes:
      "Exact provenance, scribe identity, and colophon dating of individual digitised Birs require paleographic and archival verification.",
    supports_live_ang_reader: true,
    default_ang: 1,
    gurmat_veechar_url: "https://www.gurmatveechar.com/literature",
    editions: [
      {
        id: "puratan-bir-2up",
        label: "Puratan Manuscript BookReader (2-Up)",
        source_kind: "original_manuscript",
        language_script: "Gurmukhi (Larivaar)",
        source_url:
          "https://archive.org/details/puratan-sri-guru-granth-sahib-ji",
        embed_url:
          "https://archive.org/embed/puratan-sri-guru-granth-sahib-ji?ui=embed#mode/2up",
        licensing_status: "public_domain",
      },
    ],
    chapters: [
      {
        title: "Opening Folio (Ang 1) • Larivaar Scribal Tradition",
        reference: "Puratan Bir • Opening Illuminated Folio (Nishan & Mool Mantar)",
        gurmukhi:
          "ੴਸਤਿਨਾਮੁਕਰਤਾਪੁਰਖੁਨਿਰਭਉਨਿਰਵੈਰੁਅਕਾਲਮੂਰਤਿਅਜੂਨੀਸੈਭੰਗੁਰਪ੍ਰਸਾਦਿ॥॥ਜਪੁ॥ਆਦਿਸਚੁਜੁਗਾਦਿਸਚੁ॥ਹੈਭੀਸਚੁਨਾਨਕਹੋਸੀਭੀਸਚੁ॥੧॥",
        transliteration:
          "IkOankaarSatNaamuKartaaPurakhuNirbhauNirvairuAkaalMooratiAjooneeSaibhangGurPrasaadi || ||Japu|| AadiSachuJugaadiSachu || HaiBheeSachuNanakHoseeBheeSachu ||1||",
        punjabiTeeka:
          "ਪੁਰਾਤਨ ਹੱਥ-ਲਿਖਤ ਬੀੜਾਂ ਵਿੱਚ ਸਾਰੀ ਬਾਣੀ ਲੜੀਵਾਰ (ਬਿਨਾਂ ਪਦ-ਛੇਦ ਦੇ) ਲਿਖੀ ਜਾਂਦੀ ਸੀ ਤਾਂ ਜੋ ਬਾਣੀ ਦੀ ਅਖੰਡਤਾ ਅਤੇ ਵਿਆਕਰਣਕ ਸ਼ੁੱਧਤਾ ਕਾਇਮ ਰਹੇ।",
        englishTranslation:
          "In historical Sikh manuscripts, the entire scripture was inscribed in unbroken Larivaar calligraphy, requiring Santhiya (oral grammatical training) to recite accurately.",
        scholarlyNote:
          "Use the Live Ang Reader below and toggle 'Larivaar Script' to inspect any Ang (1–1430) in unbroken Puratan format.",
      },
    ],
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "pracheen-reet-ratnavli",
    slug: "pracheen-reet-ratnavli",
    numeral: "੫",
    status: "approved",
    category: "Gurmat Musicology & Rehit",
    title_english: "Gurbani Sangeet Pracheen Reet Ratnavli (Bhai Avtar Singh Ji)",
    title_gurmukhi: "ਗੁਰਬਾਣੀ ਸੰਗੀਤ ਪ੍ਰਾਚੀਨ ਰੀਤ ਰਤਨਾਵਲੀ",
    author: "Bhai Avtar Singh Ji & Bhai Gurcharan Singh Ji Ragi",
    composition_date: "Compiled 1979 CE (transmitting 11-generation oral lineage)",
    edition_publication_date: "1979 CE (Parts I & II)",
    publisher: "Punjabi University, Patiala",
    language_script: "Punjabi (Gurmukhi script) & Bhatkhande Swar-Lipi notation",
    manuscript_archive_ref:
      "Internet Archive: gurbani-sangeet-pracheen-reet-ratnavli-pt-1",
    source_url:
      "https://archive.org/details/gurbani-sangeet-pracheen-reet-ratnavli-pt-1",
    source_kind: "printed_edition",
    licensing_status: "institutional_archive",
    volumes_count: "Part I & II • Complete Swar-Lipi Notation of Puratan Shabad Reets",
    summary:
      "The monumental musicological compendium preserving the exact Swar-lipi (musical notation), Raag forms, and Taals of nearly 500 centuries-old Puratan Gurbani compositions.",
    historical_context:
      "Documented by Bhai Avtar Singh Ji and Bhai Gurcharan Singh Ji to preserve traditional Rababi and Hazoori Ragi compositions in written notation.",
    scholarly_notes:
      "Pairs directly with the audio recordings of Bhai Avtar Singh Ji in Tab A (Puratan Kirtan & Raag Darbar).",
    disputed_notes:
      "Musicologists note regional variations in Raag chalan and Partaal structures across different traditional Ragi gharanas.",
    gurmat_veechar_url:
      "https://www.gurmatveechar.com/audio.php?q=f&f=%2FKirtan%2FBhai_Avtar_Singh_%28Delhi_Wale%29",
    editions: [
      {
        id: "ratnavli-pt1",
        label: "Pracheen Reet Ratnavli Pt. 1 (2-Up Flipbook)",
        source_kind: "printed_edition",
        edition_date: "1979 CE",
        publisher: "Punjabi University, Patiala",
        language_script: "Punjabi (Gurmukhi) & Swar-Lipi",
        source_url:
          "https://archive.org/details/gurbani-sangeet-pracheen-reet-ratnavli-pt-1",
        embed_url:
          "https://archive.org/embed/gurbani-sangeet-pracheen-reet-ratnavli-pt-1?ui=embed#mode/2up",
        licensing_status: "institutional_archive",
      },
    ],
    chapters: [
      {
        title: "Raag Sri Raag & Raag Asa — Puratan Guldasta Notation",
        reference: "Gurbani Sangeet Pracheen Reet Ratnavli • Part 1",
        gurmukhi:
          "ਰਾਗੁ ਸਿਰੀਰਾਗੁ ਮਹਲਾ ੧ ਘਰੁ ੧ ॥ ਮੋਤੀ ਤ ਮੰਦਰ ਊਸਰਹਿ ਰਤਨੀ ਤ ਹੋਹਿ ਜੜਾਉ ॥",
        transliteration:
          "Raagu Sireeraagu Mahalaa 1 Gharu 1 || Motee ta mandar oosarahi ratanee ta hohi jarhaau ||",
        punjabiTeeka:
          "ਇਸ ਗ੍ਰੰਥ ਵਿੱਚ ਹਰੇਕ ਸ਼ਬਦ ਦੇ ਘਰੁ, ਤਾਲ (ਪੜਤਾਲ, ਚਾਰਤਾਲ, ਧਮਾਰ) ਅਤੇ ਸੁਰ-ਲਿਪੀ ਨੂੰ ਗੁਰੂ-ਘਰ ਦੀ ਪੁਰਾਤਨ ਰਬਾਬੀ ਅਤੇ ਕੀਰਤਨੀ ਪਰੰਪਰਾ ਅਨੁਸਾਰ ਦਰਜ ਕੀਤਾ ਗਿਆ ਹੈ।",
        englishTranslation:
          "Even if palaces were built of pearls and inlaid with jewels—yet let me never forget You, O Beloved, nor let Your Name depart from my mind.",
        scholarlyNote:
          "Passed down from Baba Jwala Singh Ji and Bhai Desa Singh Ji across eleven generations of court Ragis.",
      },
    ],
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "khalsa-dharam-shastar",
    slug: "khalsa-dharam-shastar",
    numeral: "੬",
    status: "approved",
    category: "Gurmat Musicology & Rehit",
    title_english: "Khalsa Dharam Shastar (Puratan Khalsa Sanskars & Rehitnamas)",
    title_gurmukhi: "ਖ਼ਾਲਸਾ ਧਰਮ ਸ਼ਾਸਤ੍ਰ",
    author: "Bhai Avtar Singh Vahiria",
    composition_date: "1894 – 1914 CE",
    edition_publication_date: "1914 CE (Lahore)",
    publisher: "Lahore Press",
    language_script: "Punjabi (Gurmukhi script)",
    manuscript_archive_ref: "Internet Archive: khalsa_dharam_shastar",
    source_url: "https://archive.org/details/khalsa_dharam_shastar",
    source_kind: "printed_edition",
    licensing_status: "public_domain",
    volumes_count: "Complete Treatise on Khalsa Sanskars & Code of Conduct",
    summary:
      "Early 20th-century historical compilation of traditional Khalsa ceremonies (Sanskars), Amrit Sanchar injunctions, and Puratan Rehitnamas.",
    historical_context:
      "Compiled during the Singh Sabha reform period reflecting Amritsar Singh Sabha perspectives on Sikh liturgy and Rehit.",
    scholarly_notes:
      "Documents late-19th and early-20th century Panthic liturgical practices and classical Rehitnama traditions.",
    disputed_notes:
      "Reflects a specific late-19th-century Singh Sabha faction's compilation and differs in several respects from the later 1945 SGPC Sikh Rehat Maryada; historians study it as an important period document rather than a universally binding code.",
    gurmat_veechar_url:
      "https://www.gurmatveechar.com/literature?q=f&f=%2FPunjabi_Books",
    editions: [
      {
        id: "kds-1914",
        label: "Khalsa Dharam Shastar BookReader (2-Up)",
        source_kind: "printed_edition",
        edition_date: "1914 CE",
        publisher: "Lahore",
        language_script: "Punjabi (Gurmukhi)",
        source_url: "https://archive.org/details/khalsa_dharam_shastar",
        embed_url:
          "https://archive.org/embed/khalsa_dharam_shastar?ui=embed#mode/2up",
        licensing_status: "public_domain",
      },
    ],
    chapters: [
      {
        title: "Chapter I: Praises of Akal Purakh & Khalsa Rehit",
        reference: "Khalsa Dharam Shastar • Opening Invocation & Rehit",
        gurmukhi:
          "ਰਹਿਣੀ ਰਹੈ ਸੋਈ ਸਿਖ ਮੇਰਾ । ਉਹ ਸਾਹਿਬ ਮੈਂ ਉਸ ਕਾ ਚੇਰਾ ॥ ਰਹਿਤ ਬਿਨਾ ਨਹਿ ਸਿਖ ਕਹਾਵੈ । ਰਹਿਤ ਬਿਨਾ ਦਰ ਚੋਟਾਂ ਖਾਵੈ ॥",
        transliteration:
          "Rahinee rahai soee Sikh meraa. Uh Saahib main us kaa cheraa || Rahit binaa nahi Sikh kahaavai ||",
        punjabiTeeka:
          "ਗੁਰੂ ਗੋਬਿੰਦ ਸਿੰਘ ਜੀ ਦਾ ਬਚਨ ਹੈ ਕਿ ਜੋ ਸਿੱਖ ਗੁਰਮਤਿ ਰਹਿਣੀ ਵਿੱਚ ਰਹਿੰਦਾ ਹੈ, ਉਹੀ ਮੇਰਾ ਸਾਹਿਬ ਹੈ ਅਤੇ ਮੈਂ ਉਸ ਦਾ ਸੇਵਕ ਹਾਂ।",
        englishTranslation:
          "One who lives by the Guru's discipline (Rehit) is truly my Sikh; he is my Master, and I am his disciple.",
        scholarlyNote:
          "Synthesizes injunctions from Bhai Nand Lal Ji's Tankahnama, Bhai Prahlad Singh Ji, and Bhai Chaupa Singh Ji's Rehitnamas.",
      },
    ],
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
  },
];
