import { serializeTimestamp } from "@/lib/firebase/admin";
import { sanitizeSafeExternalUrl } from "@/lib/citations";
import {
  DEFAULT_PURATAN_WORKS,
  computeLibraryDuplicateKey,
  derivePermittedReaderEmbedUrl,
  detectExternalHostType,
  normalizeLibraryCategory,
  normalizeLicensingStatus,
  normalizeSourceKind,
  sanitizeEditionsList,
  sanitizeKnowledgeNodeIds,
  type LibraryReviewKind,
  type LibraryWorkStatus,
  type PuratanLibraryWorkRecord,
  type PuratanPendingRevision,
} from "@/lib/puratan-library";

export function docToLibraryWork(
  id: string,
  data: Record<string, unknown>
): PuratanLibraryWorkRecord {
  const stRaw = String(data.status || "approved");
  const status: LibraryWorkStatus =
    stRaw === "pending_review" || stRaw === "hidden" ? stRaw : "approved";
  const licensingStatus = normalizeLicensingStatus(data.licensing_status);
  const sourceUrl = sanitizeSafeExternalUrl(data.source_url);
  const explicitEmbed =
    typeof data.pdf_embed_url === "string" ? data.pdf_embed_url : null;

  return {
    id: String(data.id || id),
    slug: String(data.slug || id),
    numeral: typeof data.numeral === "string" ? data.numeral : undefined,
    status,
    category: normalizeLibraryCategory(data.category),
    title_english: String(data.title_english || "Untitled Historical Work"),
    title_gurmukhi: String(data.title_gurmukhi || ""),
    author: String(data.author || "Unknown / Traditional Attribution"),
    composition_date: String(data.composition_date || "Date uncertain"),
    edition_publication_date: String(data.edition_publication_date || ""),
    publisher: String(data.publisher || ""),
    language_script: String(data.language_script || "Gurmukhi"),
    manuscript_archive_ref: String(data.manuscript_archive_ref || ""),
    source_url: sourceUrl,
    external_host_type: detectExternalHostType(sourceUrl),
    pdf_embed_url: derivePermittedReaderEmbedUrl(
      sourceUrl,
      licensingStatus,
      explicitEmbed
    ),
    preview_image_url: sanitizeSafeExternalUrl(data.preview_image_url),
    transcription_permitted:
      data.transcription_permitted === true ||
      licensingStatus === "public_domain",
    digitisation_folio_id:
      typeof data.digitisation_folio_id === "string"
        ? data.digitisation_folio_id
        : null,
    knowledge_node_ids: sanitizeKnowledgeNodeIds(data.knowledge_node_ids),
    page_count:
      Number.isInteger(Number(data.page_count)) && Number(data.page_count) > 0
        ? Number(data.page_count)
        : null,
    isbn_or_oclc:
      typeof data.isbn_or_oclc === "string" && data.isbn_or_oclc.trim()
        ? data.isbn_or_oclc.trim().slice(0, 80)
        : null,
    copyright_reviewed: data.copyright_reviewed === true,
    copyright_review_note:
      typeof data.copyright_review_note === "string" &&
      data.copyright_review_note.trim()
        ? data.copyright_review_note.trim().slice(0, 300)
        : null,
    source_kind: normalizeSourceKind(data.source_kind),
    licensing_status: licensingStatus,
    summary: String(data.summary || ""),
    historical_context: String(data.historical_context || ""),
    scholarly_notes: String(data.scholarly_notes || ""),
    disputed_notes: String(data.disputed_notes || ""),
    volumes_count:
      typeof data.volumes_count === "string" ? data.volumes_count : undefined,
    supports_live_ang_reader: data.supports_live_ang_reader === true,
    default_ang:
      Number.isInteger(Number(data.default_ang)) &&
      Number(data.default_ang) >= 1 &&
      Number(data.default_ang) <= 1430
        ? Number(data.default_ang)
        : undefined,
    gurmat_veechar_url: sanitizeSafeExternalUrl(data.gurmat_veechar_url),
    editions: sanitizeEditionsList(data.editions),
    chapters: Array.isArray(data.chapters)
      ? (data.chapters as PuratanLibraryWorkRecord["chapters"])
      : [],
    submitted_by_uid:
      typeof data.submitted_by_uid === "string" ? data.submitted_by_uid : null,
    submitted_by_name:
      typeof data.submitted_by_name === "string" ? data.submitted_by_name : null,
    reviewed_by_uid:
      typeof data.reviewed_by_uid === "string" ? data.reviewed_by_uid : null,
    reviewed_by_name:
      typeof data.reviewed_by_name === "string" ? data.reviewed_by_name : null,
    reviewed_at: data.reviewed_at ? serializeTimestamp(data.reviewed_at) : null,
    review_kind:
      data.review_kind === "independent_scholarly_review" ||
      data.review_kind === "administrative_publication"
        ? (data.review_kind as LibraryReviewKind)
        : null,
    independently_reviewed:
      data.review_kind === "independent_scholarly_review" ||
      data.independently_reviewed === true,
    pending_revision:
      data.pending_revision && typeof data.pending_revision === "object"
        ? (data.pending_revision as PuratanPendingRevision)
        : null,
    created_at: serializeTimestamp(data.created_at),
    updated_at: serializeTimestamp(data.updated_at || data.created_at),
  };
}

export async function collectExistingDuplicateKeys(
  db: FirebaseFirestore.Firestore
): Promise<{ exactKeys: Set<string>; urlKeys: Set<string> }> {
  const exactKeys = new Set<string>();
  const urlKeys = new Set<string>();

  const register = (title: string, author: string, url?: string | null) => {
    exactKeys.add(computeLibraryDuplicateKey(title, author, url));
    const cleanUrl = (url || "")
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/\/+$/, "");
    if (cleanUrl) urlKeys.add(cleanUrl);
  };

  for (const w of DEFAULT_PURATAN_WORKS) {
    register(w.title_english, w.author, w.source_url);
  }

  try {
    const snap = await db.collection("puratan_library").limit(300).get();
    for (const d of snap.docs) {
      const data = d.data() as Record<string, unknown>;
      register(
        String(data.title_english || ""),
        String(data.author || ""),
        typeof data.source_url === "string" ? data.source_url : null
      );
    }
  } catch {
    // non-fatal
  }

  return { exactKeys, urlKeys };
}

export function slugifyLibraryTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 64);
  return base || `work-${Date.now().toString(36)}`;
}
