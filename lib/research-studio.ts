import {
  sanitizeCitationsList,
  sanitizeSafeExternalUrl,
  type CitationClaimStatus,
  type CitationSourceClassification,
  type StructuredCitation,
} from "@/lib/citations";

export const RESEARCH_COLLECTIONS_COL = "research_collections";
export const RESEARCH_REFERENCES_COL = "research_references";
export const RESEARCH_CORRECTIONS_COL = "research_corrections";

export const MAX_COLLECTION_ITEMS = 100;
export const MAX_COLLECTIONS_PER_USER = 50;
export const MAX_REFERENCES_PER_USER = 200;
export const MAX_RESEARCH_DOC_BYTES = 500_000;

export type ResearchItemKind =
  | "manuscript"
  | "publication"
  | "granth"
  | "photograph"
  | "external_resource"
  | "note"
  | "quotation"
  | "source";

export const RESEARCH_ITEM_KIND_LABELS: Record<ResearchItemKind, string> = {
  manuscript: "Historical Manuscript",
  publication: "Academic Publication",
  granth: "Granth & Literature",
  photograph: "Photograph / Artwork",
  external_resource: "External Resource",
  note: "Personal Research Note",
  quotation: "Verified Quotation",
  source: "Primary / Secondary Source",
};

export interface ManuscriptAnnotation {
  id: string;
  pageLabel: string;
  xPercent: number;
  yPercent: number;
  note: string;
  gurmukhiExcerpt?: string | null;
  authorUid: string;
  authorName: string;
  createdAt: string;
}

export interface ResearchCollectionItem {
  id: string;
  kind: ResearchItemKind;
  title: string;
  folder: string;
  summary: string;
  gurmukhi_text?: string | null;
  translation?: string | null;
  transcription_note?: string | null;
  image_url?: string | null;
  source_url?: string | null;
  source_attribution: string;
  source_classification?: CitationSourceClassification | null;
  claim_status?: CitationClaimStatus | null;
  copyright_status: string;
  ocr_status?: "none" | "unverified_ocr" | "human_verified";
  tags: string[];
  citations: StructuredCitation[];
  annotations: ManuscriptAnnotation[];
  automation_draft_id?: string | null;
  added_at: string;
}

export interface ResearchCollection {
  id: string;
  slug: string;
  owner_uid: string;
  owner_name: string;
  owner_role: string;
  title: string;
  description: string;
  visibility: "private" | "public";
  folders: string[];
  tags: string[];
  items: ResearchCollectionItem[];
  item_count: number;
  created_at: string;
  updated_at: string;
}

export interface ResearchReferenceRecord {
  id: string;
  owner_uid: string;
  citation: StructuredCitation;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export type CorrectionTargetType = "article" | "page" | "collection_item" | "historical_claim";

export type CorrectionStatus = "pending" | "approved" | "rejected";

export interface ResearchCorrectionRecord {
  id: string;
  target_type: CorrectionTargetType;
  target_slug_or_id: string;
  target_title: string;
  claim_excerpt: string;
  proposed_correction: string;
  interpretation_type: CitationClaimStatus;
  citations: StructuredCitation[];
  submitted_by_uid: string;
  submitted_by_name: string;
  submitted_by_role: string;
  status: CorrectionStatus;
  reviewer_uid?: string | null;
  reviewer_name?: string | null;
  reviewer_note?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  updated_at: string;
}

const VALID_KINDS = new Set<ResearchItemKind>([
  "manuscript",
  "publication",
  "granth",
  "photograph",
  "external_resource",
  "note",
  "quotation",
  "source",
]);

const VALID_TARGET_TYPES = new Set<CorrectionTargetType>([
  "article",
  "page",
  "collection_item",
  "historical_claim",
]);

export function estimateUtf8Bytes(val: unknown): number {
  const json = JSON.stringify(val) || "";
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(json).byteLength;
  }
  return Buffer.byteLength(json, "utf8");
}

export function cleanPlainText(raw: unknown, maxLen = 1000): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLen);
}

export function slugifyCollectionTitle(title: string, suffix?: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const safeBase = base || "research-collection";
  return suffix ? `${safeBase}-${suffix}` : safeBase;
}

export function sanitizeTagsList(raw: unknown, maxTags = 12): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of raw) {
    if (out.length >= maxTags) break;
    const clean = cleanPlainText(String(t || ""), 36).toLowerCase();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

export function sanitizeMediaOrLocalPath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().slice(0, 1000);
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed.replace(/[\u0000-\u001F\u007F\s<>"]/g, "");
  }
  return sanitizeSafeExternalUrl(trimmed);
}

export function sanitizeManuscriptAnnotations(
  raw: unknown,
  fallbackUid: string,
  fallbackName: string
): ManuscriptAnnotation[] {
  if (!Array.isArray(raw)) return [];
  const out: ManuscriptAnnotation[] = [];
  for (let i = 0; i < raw.length && out.length < 40; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const note = cleanPlainText(rec.note, 600);
    if (!note) continue;
    const xRaw = Number(rec.xPercent);
    const yRaw = Number(rec.yPercent);
    out.push({
      id: cleanPlainText(rec.id, 48) || `ann_${i + 1}`,
      pageLabel: cleanPlainText(rec.pageLabel, 60) || "Folio 1",
      xPercent: Number.isFinite(xRaw) ? Math.max(0, Math.min(100, Math.round(xRaw * 10) / 10)) : 50,
      yPercent: Number.isFinite(yRaw) ? Math.max(0, Math.min(100, Math.round(yRaw * 10) / 10)) : 50,
      note,
      gurmukhiExcerpt: cleanPlainText(rec.gurmukhiExcerpt, 400) || null,
      authorUid: cleanPlainText(rec.authorUid, 80) || fallbackUid,
      authorName: cleanPlainText(rec.authorName, 80) || fallbackName,
      createdAt:
        typeof rec.createdAt === "string" && rec.createdAt
          ? rec.createdAt
          : new Date().toISOString(),
    });
  }
  return out;
}

export function sanitizeCollectionItems(
  raw: unknown,
  actorUid: string,
  actorName: string
): ResearchCollectionItem[] {
  if (!Array.isArray(raw)) return [];
  const out: ResearchCollectionItem[] = [];
  for (let i = 0; i < raw.length && out.length < MAX_COLLECTION_ITEMS; i += 1) {
    const entry = raw[i];
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const title = cleanPlainText(rec.title, 200);
    if (!title) continue;
    const rawKind = String(rec.kind || "source").trim().toLowerCase() as ResearchItemKind;
    const kind: ResearchItemKind = VALID_KINDS.has(rawKind) ? rawKind : "source";
    const ocrRaw = String(rec.ocr_status || "none");
    const ocr_status: ResearchCollectionItem["ocr_status"] =
      ocrRaw === "unverified_ocr" || ocrRaw === "human_verified" ? ocrRaw : "none";

    const rawClass = String(rec.source_classification || "");
    const source_classification: CitationSourceClassification | null =
      rawClass === "primary" || rawClass === "secondary" || rawClass === "tertiary"
        ? rawClass
        : null;

    const rawClaim = String(rec.claim_status || "");
    const claim_status: CitationClaimStatus | null =
      rawClaim === "verified_fact" ||
      rawClaim === "scholarly_interpretation" ||
      rawClaim === "disputed_account" ||
      rawClaim === "ai_assisted"
        ? rawClaim
        : null;

    out.push({
      id: cleanPlainText(rec.id, 64) || `item_${i + 1}`,
      kind,
      title,
      folder: cleanPlainText(rec.folder, 60) || "General",
      summary: cleanPlainText(rec.summary, 2500),
      gurmukhi_text: cleanPlainText(rec.gurmukhi_text, 1500) || null,
      translation: cleanPlainText(rec.translation, 1500) || null,
      transcription_note: cleanPlainText(rec.transcription_note, 1500) || null,
      image_url: sanitizeMediaOrLocalPath(rec.image_url),
      source_url: sanitizeSafeExternalUrl(rec.source_url),
      source_attribution: cleanPlainText(rec.source_attribution, 200) || "Unattributed Note",
      source_classification,
      claim_status,
      copyright_status: cleanPlainText(rec.copyright_status, 100) || "Verify Rights Before Reuse",
      ocr_status,
      tags: sanitizeTagsList(rec.tags, 10),
      citations: sanitizeCitationsList(rec.citations, 10),
      annotations: sanitizeManuscriptAnnotations(rec.annotations, actorUid, actorName),
      automation_draft_id: cleanPlainText(rec.automation_draft_id, 80) || null,
      added_at:
        typeof rec.added_at === "string" && rec.added_at
          ? rec.added_at
          : new Date().toISOString(),
    });
  }
  return out;
}

export function normalizeOrcidId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/^https?:\/\/orcid\.org\//i, "").toUpperCase();
  if (!cleaned) return null;
  return /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(cleaned) ? cleaned : null;
}

export function sanitizeCorrectionTargetType(raw: unknown): CorrectionTargetType {
  const s = String(raw || "").trim().toLowerCase() as CorrectionTargetType;
  return VALID_TARGET_TYPES.has(s) ? s : "historical_claim";
}
