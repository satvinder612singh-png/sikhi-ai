import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  getVerifiedUserWithRole,
  writeServerModerationLog,
} from "@/lib/firebase/admin";
import {
  addCacheEpochBumpToBatch,
  clearLocalPublicContentCache,
} from "@/lib/public-content-cache";
import { sanitizeSafeExternalUrl } from "@/lib/citations";
import {
  computeLibraryDuplicateKey,
  derivePermittedReaderEmbedUrl,
  detectExternalHostType,
  normalizeLibraryCategory,
  normalizeLicensingStatus,
  normalizeSourceKind,
  sanitizeKnowledgeNodeIds,
  type LibraryWorkStatus,
  type PuratanLibraryWorkRecord,
} from "@/lib/puratan-library";
import {
  collectExistingDuplicateKeys,
  slugifyLibraryTitle,
} from "@/lib/puratan-library-server";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IMPORT_ITEMS = 50;

interface ImportRowAssessment {
  index: number;
  title_english: string;
  author: string;
  source_url: string | null;
  external_host_type: string;
  duplicate: boolean;
  duplicate_reason?: string;
  copyright_reviewed: boolean;
  valid: boolean;
  validation_error?: string;
  planned_status?: LibraryWorkStatus;
  work?: PuratanLibraryWorkRecord;
}

/**
 * POST /api/library/import
 * Metadata-only single and bulk importer for Admin Studio and Verified Scholars.
 * Supports external Google Drive PDFs, Internet Archive works, and archival URLs
 * without ever downloading or mirroring binary archives.
 */
export async function POST(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }
  if (!auth.isAdmin && !auth.isModerator && !auth.isScholar) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Forbidden: Only Administrators, Moderators, or Verified Scholars can import library metadata.",
      },
      { status: 403 }
    );
  }

  const rl = rateLimit(`library_import:${auth.user.id}`, 10, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many import batches. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const rawItems = Array.isArray(body.items)
    ? body.items
    : body.item && typeof body.item === "object"
      ? [body.item]
      : [];

  if (rawItems.length === 0 || rawItems.length > MAX_IMPORT_ITEMS) {
    return NextResponse.json(
      {
        ok: false,
        error: `Provide 1 to ${MAX_IMPORT_ITEMS} metadata items per import batch.`,
      },
      { status: 400 }
    );
  }

  const dryRun = body.dry_run === true;
  const wantsImmediatePublish = body.publish_immediately === true;
  const canImmediatePublish = auth.isAdmin || auth.isModerator;

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error }, { status: 500 });
  }

  let actorName = auth.user.email?.split("@")[0] || "Authorised Importer";
  try {
    const profSnap = await db.collection("profiles").doc(auth.user.id).get();
    if (profSnap.exists && typeof profSnap.data()?.display_name === "string") {
      actorName =
        String(profSnap.data()?.display_name).trim().slice(0, 80) || actorName;
    }
  } catch {
    // non-fatal
  }

  const { exactKeys, urlKeys } = await collectExistingDuplicateKeys(db);
  const nowTs = Timestamp.now();
  const nowIso = nowTs.toDate().toISOString();

  const assessments: ImportRowAssessment[] = [];
  const toCommit: PuratanLibraryWorkRecord[] = [];

  for (let idx = 0; idx < rawItems.length; idx += 1) {
    const raw = (rawItems[idx] || {}) as Record<string, unknown>;
    const titleEnglish = String(raw.title_english || "").trim().slice(0, 220);
    const titleGurmukhi = String(raw.title_gurmukhi || "").trim().slice(0, 220);
    const author = String(raw.author || "").trim().slice(0, 180);
    const summary = String(raw.summary || "").trim().slice(0, 1200);
    const sourceUrl = sanitizeSafeExternalUrl(raw.source_url);
    const licensingStatus = normalizeLicensingStatus(raw.licensing_status);
    const copyrightReviewed = raw.copyright_reviewed === true;
    const hostType = detectExternalHostType(sourceUrl);

    if (raw.source_url && !sourceUrl) {
      assessments.push({
        index: idx,
        title_english: titleEnglish || "(Invalid URL)",
        author,
        source_url: null,
        external_host_type: hostType,
        duplicate: false,
        copyright_reviewed: copyrightReviewed,
        valid: false,
        validation_error: "source_url must be a safe http:// or https:// URL.",
      });
      continue;
    }

    if (titleEnglish.length < 3 || author.length < 2 || summary.length < 10) {
      assessments.push({
        index: idx,
        title_english: titleEnglish || "(Missing title)",
        author,
        source_url: sourceUrl,
        external_host_type: hostType,
        duplicate: false,
        copyright_reviewed: copyrightReviewed,
        valid: false,
        validation_error:
          "title_english (3+ chars), author (2+ chars), and summary (10+ chars) are required.",
      });
      continue;
    }

    const dupKey = computeLibraryDuplicateKey(titleEnglish, author, sourceUrl);
    const cleanUrlKey = (sourceUrl || "")
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/\/+$/, "");

    const isDup =
      exactKeys.has(dupKey) || (Boolean(cleanUrlKey) && urlKeys.has(cleanUrlKey));

    if (isDup) {
      assessments.push({
        index: idx,
        title_english: titleEnglish,
        author,
        source_url: sourceUrl,
        external_host_type: hostType,
        duplicate: true,
        duplicate_reason:
          "Matches existing catalogue title/author or identical external archive URL.",
        copyright_reviewed: copyrightReviewed,
        valid: false,
        validation_error: "Duplicate record skipped.",
      });
      continue;
    }

    // Reserve within current batch to detect intra-batch duplicates
    exactKeys.add(dupKey);
    if (cleanUrlKey) urlKeys.add(cleanUrlKey);

    // Publication approval & copyright review gate:
    // Direct approval requires admin/moderator authority AND explicit copyright review.
    const plannedStatus: LibraryWorkStatus =
      wantsImmediatePublish && canImmediatePublish && copyrightReviewed
        ? "approved"
        : "pending_review";

    const id = `lib_${crypto.randomUUID().slice(0, 12)}`;
    const slug = `${slugifyLibraryTitle(titleEnglish)}-${id.slice(-4)}`;
    const pdfEmbedUrl = derivePermittedReaderEmbedUrl(
      sourceUrl,
      licensingStatus,
      typeof raw.pdf_embed_url === "string" ? raw.pdf_embed_url : null
    );
    const transcriptionPermitted =
      raw.transcription_permitted === true &&
      licensingStatus !== "external_reference_only";

    const work: PuratanLibraryWorkRecord = {
      id,
      slug,
      status: plannedStatus,
      category: normalizeLibraryCategory(raw.category),
      title_english: titleEnglish,
      title_gurmukhi: titleGurmukhi,
      author,
      composition_date: String(raw.composition_date || "Date uncertain")
        .trim()
        .slice(0, 120),
      edition_publication_date: String(raw.edition_publication_date || "")
        .trim()
        .slice(0, 120),
      publisher: String(raw.publisher || "").trim().slice(0, 180),
      language_script: String(raw.language_script || "Gurmukhi")
        .trim()
        .slice(0, 140),
      manuscript_archive_ref: String(raw.manuscript_archive_ref || "")
        .trim()
        .slice(0, 220),
      source_url: sourceUrl,
      external_host_type: hostType,
      pdf_embed_url: pdfEmbedUrl,
      preview_image_url: sanitizeSafeExternalUrl(raw.preview_image_url),
      transcription_permitted: transcriptionPermitted,
      digitisation_folio_id:
        typeof raw.digitisation_folio_id === "string"
          ? raw.digitisation_folio_id.trim().slice(0, 80)
          : null,
      knowledge_node_ids: sanitizeKnowledgeNodeIds(raw.knowledge_node_ids),
      page_count:
        Number.isInteger(Number(raw.page_count)) && Number(raw.page_count) > 0
          ? Number(raw.page_count)
          : null,
      isbn_or_oclc:
        typeof raw.isbn_or_oclc === "string" && raw.isbn_or_oclc.trim()
          ? raw.isbn_or_oclc.trim().slice(0, 80)
          : null,
      copyright_reviewed: copyrightReviewed,
      copyright_review_note:
        typeof raw.copyright_review_note === "string" &&
        raw.copyright_review_note.trim()
          ? raw.copyright_review_note.trim().slice(0, 300)
          : null,
      source_kind: normalizeSourceKind(raw.source_kind),
      licensing_status: licensingStatus,
      summary,
      historical_context: String(raw.historical_context || "")
        .trim()
        .slice(0, 1500),
      scholarly_notes: String(raw.scholarly_notes || "").trim().slice(0, 1500),
      disputed_notes: String(raw.disputed_notes || "").trim().slice(0, 1500),
      editions: [],
      chapters: [],
      submitted_by_uid: auth.user.id,
      submitted_by_name: actorName,
      reviewed_by_uid: plannedStatus === "approved" ? auth.user.id : null,
      reviewed_by_name: plannedStatus === "approved" ? actorName : null,
      reviewed_at: plannedStatus === "approved" ? nowIso : null,
      review_kind:
        plannedStatus === "approved" ? "administrative_publication" : null,
      independently_reviewed: false,
      pending_revision: null,
      created_at: nowIso,
      updated_at: nowIso,
    };

    toCommit.push(work);
    assessments.push({
      index: idx,
      title_english: titleEnglish,
      author,
      source_url: sourceUrl,
      external_host_type: hostType,
      duplicate: false,
      copyright_reviewed: copyrightReviewed,
      valid: true,
      planned_status: plannedStatus,
      work: dryRun ? undefined : work,
    });
  }

  if (dryRun) {
    return NextResponse.json({
      ok: true,
      dry_run: true,
      total_received: rawItems.length,
      valid_count: toCommit.length,
      duplicate_count: assessments.filter((a) => a.duplicate).length,
      invalid_count: assessments.filter((a) => !a.valid && !a.duplicate).length,
      assessments,
    });
  }

  if (toCommit.length === 0) {
    return NextResponse.json(
      {
        ok: false,
        error: "No valid non-duplicate records to import.",
        assessments,
      },
      { status: 400 }
    );
  }

  try {
    const batch = db.batch();
    let approvedCount = 0;
    for (const item of toCommit) {
      if (item.status === "approved") approvedCount += 1;
      batch.create(db.collection("puratan_library").doc(item.id), {
        ...item,
        created_at: nowTs,
        updated_at: nowTs,
        ...(item.status === "approved" ? { reviewed_at: nowTs } : {}),
      });
    }
    if (approvedCount > 0) {
      addCacheEpochBumpToBatch(db, batch, "library", "universal_search");
    }
    await batch.commit();
    if (approvedCount > 0) {
      clearLocalPublicContentCache("library", "universal_search");
    }

    await writeServerModerationLog({
      action: "library_bulk_metadata_import",
      targetType: "puratan_library",
      targetId: toCommit[0].id,
      reason: `Metadata-only import: ${toCommit.length} item(s) saved (${approvedCount} approved, ${toCommit.length - approvedCount} pending review)`,
      moderatorUid: auth.user.id,
      moderatorName: actorName,
      moderatorRole: auth.role,
      reversible: true,
    });

    return NextResponse.json(
      {
        ok: true,
        dry_run: false,
        imported_count: toCommit.length,
        approved_count: approvedCount,
        pending_count: toCommit.length - approvedCount,
        duplicate_count: assessments.filter((a) => a.duplicate).length,
        works: toCommit,
        assessments,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Failed to commit metadata import.",
      },
      { status: 500 }
    );
  }
}
