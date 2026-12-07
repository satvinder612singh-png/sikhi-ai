import { NextRequest, NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  getVerifiedUserWithRole,
  serializeTimestamp,
  writeServerModerationLog,
} from "@/lib/firebase/admin";
import {
  addCacheEpochBumpToBatch,
  clearLocalPublicContentCache,
} from "@/lib/public-content-cache";
import { sanitizeSafeExternalUrl } from "@/lib/citations";
import {
  DEFAULT_PURATAN_WORKS,
  normalizeLibraryCategory,
  normalizeLicensingStatus,
  normalizeSourceKind,
  sanitizeArchiveEmbedUrl,
  sanitizeEditionsList,
  stripPrivateLibraryFields,
  type LibraryReviewKind,
  type LibraryWorkStatus,
  type PuratanEditionRecord,
  type PuratanLibraryWorkRecord,
  type PuratanPendingRevision,
} from "@/lib/puratan-library";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function loadWorkById(
  db: FirebaseFirestore.Firestore | null,
  id: string
): Promise<{
  work: PuratanLibraryWorkRecord | null;
  fromFirestore: boolean;
}> {
  if (db) {
    const snap = await db.collection("puratan_library").doc(id).get();
    if (snap.exists) {
      const data = (snap.data() || {}) as Record<string, unknown>;
      const st = String(data.status || "approved");
      const status: LibraryWorkStatus =
        st === "pending_review" || st === "hidden" ? st : "approved";
      return {
        fromFirestore: true,
        work: {
          id: snap.id,
          slug: String(data.slug || snap.id),
          numeral: typeof data.numeral === "string" ? data.numeral : undefined,
          status,
          category: normalizeLibraryCategory(data.category),
          title_english: String(data.title_english || "Untitled"),
          title_gurmukhi: String(data.title_gurmukhi || ""),
          author: String(data.author || ""),
          composition_date: String(data.composition_date || ""),
          edition_publication_date: String(data.edition_publication_date || ""),
          publisher: String(data.publisher || ""),
          language_script: String(data.language_script || ""),
          manuscript_archive_ref: String(data.manuscript_archive_ref || ""),
          source_url: sanitizeSafeExternalUrl(data.source_url),
          source_kind: normalizeSourceKind(data.source_kind),
          licensing_status: normalizeLicensingStatus(data.licensing_status),
          summary: String(data.summary || ""),
          historical_context: String(data.historical_context || ""),
          scholarly_notes: String(data.scholarly_notes || ""),
          disputed_notes: String(data.disputed_notes || ""),
          editions: sanitizeEditionsList(data.editions),
          chapters: Array.isArray(data.chapters)
            ? (data.chapters as PuratanLibraryWorkRecord["chapters"])
            : [],
          submitted_by_uid:
            typeof data.submitted_by_uid === "string"
              ? data.submitted_by_uid
              : null,
          submitted_by_name:
            typeof data.submitted_by_name === "string"
              ? data.submitted_by_name
              : null,
          reviewed_by_uid:
            typeof data.reviewed_by_uid === "string" ? data.reviewed_by_uid : null,
          reviewed_by_name:
            typeof data.reviewed_by_name === "string"
              ? data.reviewed_by_name
              : null,
          reviewed_at: data.reviewed_at
            ? serializeTimestamp(data.reviewed_at)
            : null,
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
        },
      };
    }
  }
  const seeded = DEFAULT_PURATAN_WORKS.find((w) => w.id === id || w.slug === id);
  return { work: seeded || null, fromFirestore: false };
}

/**
 * GET /api/library/[id]
 * Returns a single approved Puratan Library work (404 for hidden/pending works to ordinary users).
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const auth = await getVerifiedUserWithRole(req);
  const { db } = getSafeAdminDb();

  const { work } = await loadWorkById(db, id);
  if (!work) {
    return NextResponse.json(
      { ok: false, error: "Library work not found." },
      { status: 404 }
    );
  }
  if (work.status === "hidden" && !auth.isModerator && !auth.isAdmin) {
    return NextResponse.json(
      { ok: false, error: "Library work not found." },
      { status: 404 }
    );
  }
  if (
    work.status === "pending_review" &&
    !auth.canReviewEditorial &&
    work.submitted_by_uid !== auth.user?.id
  ) {
    return NextResponse.json(
      { ok: false, error: "Library work not found." },
      { status: 404 }
    );
  }

  const canSeePendingRevision =
    auth.canReviewEditorial ||
    (Boolean(auth.user?.id) &&
      work.pending_revision?.submitted_by_uid === auth.user?.id);

  return NextResponse.json(
    {
      ok: true,
      work: canSeePendingRevision ? work : stripPrivateLibraryFields(work),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

/**
 * PATCH /api/library/[id]
 * Supports:
 * - action: "approve" (editorial reviewers ONLY, NEVER self-approval!)
 * - action: "add_edition" (Verified Scholar or Founder — adds another edition/translation; Scholar edits trigger pending_review)
 * - action: "update_metadata" (Verified Scholar or Founder — significant Scholar metadata edits require editorial re-approval)
 * - action: "hide" | "restore" (Sevadars & Founders ONLY, reversible + audit log)
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }

  const rl = rateLimit(`library_patch:${auth.user.id}`, 20, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many updates. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error }, { status: 500 });
  }

  const { id } = await context.params;
  const { work } = await loadWorkById(db, id);
  if (!work) {
    return NextResponse.json(
      { ok: false, error: "Library work not found." },
      { status: 404 }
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

  const action = String(body.action || "").trim();
  const actorName = auth.user.email?.split("@")[0] || "Staff";
  const nowTs = Timestamp.now();
  const docRef = db.collection("puratan_library").doc(work.id);

  // 1. Editorial Approval (new entry OR pending revision on an already-approved work)
  // - Non-Founder submitters are strictly blocked from self-approving (403).
  // - Founder self-approval records `administrative_publication` (`independently_reviewed: false`),
  //   NEVER `independent_scholarly_review`.
  if (action === "approve" || action === "approve_revision") {
    if (!auth.canReviewEditorial) {
      return NextResponse.json(
        { ok: false, error: "Forbidden: Editorial review privileges required." },
        { status: 403 }
      );
    }

    // Case A: Approving a pending revision while the approved work stayed live
    if (work.status === "approved" && work.pending_revision) {
      const rev = work.pending_revision;
      const isSelfApproval =
        Boolean(rev.submitted_by_uid) && rev.submitted_by_uid === auth.user.id;
      if (isSelfApproval && !auth.isAdmin) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "Forbidden: Submitters cannot approve their own pending library revision.",
          },
          { status: 403 }
        );
      }

      const reviewKind: LibraryReviewKind = isSelfApproval
        ? "administrative_publication"
        : "independent_scholarly_review";
      const independentlyReviewed = reviewKind === "independent_scholarly_review";

      let mergedWork: PuratanLibraryWorkRecord = { ...work };
      if (rev.kind === "add_edition" && rev.proposed_edition) {
        mergedWork = {
          ...mergedWork,
          editions: [...mergedWork.editions, rev.proposed_edition].slice(0, 15),
        };
      } else if (rev.kind === "update_metadata" && rev.proposed_metadata) {
        mergedWork = {
          ...mergedWork,
          ...rev.proposed_metadata,
        };
      }

      const finalizedWork: PuratanLibraryWorkRecord = {
        ...mergedWork,
        status: "approved",
        pending_revision: null,
        reviewed_by_uid: auth.user.id,
        reviewed_by_name: actorName,
        reviewed_at: nowTs.toDate().toISOString(),
        review_kind: reviewKind,
        independently_reviewed: independentlyReviewed,
        updated_at: nowTs.toDate().toISOString(),
      };

      const batch = db.batch();
      batch.set(
        docRef,
        {
          ...finalizedWork,
          reviewed_at: nowTs,
          updated_at: nowTs,
        },
        { merge: true }
      );
      addCacheEpochBumpToBatch(db, batch, "library", "universal_search");
      await batch.commit();
      clearLocalPublicContentCache("library", "universal_search");

      await writeServerModerationLog({
        action: "library_approve_revision",
        targetType: "puratan_library",
        targetId: work.id,
        reason: `Approved pending ${rev.kind} revision for "${work.title_english}" (${reviewKind})`,
        moderatorUid: auth.user.id,
        moderatorName: actorName,
        moderatorRole: auth.role,
        reversible: true,
      });

      return NextResponse.json({ ok: true, work: finalizedWork });
    }

    // Case B: Approving a brand-new pending_review submission
    const isSelfApproval =
      Boolean(work.submitted_by_uid) && work.submitted_by_uid === auth.user.id;
    if (isSelfApproval && !auth.isAdmin) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Forbidden: Submitters cannot approve their own library entry.",
        },
        { status: 403 }
      );
    }

    const reviewKind: LibraryReviewKind = isSelfApproval
      ? "administrative_publication"
      : "independent_scholarly_review";
    const independentlyReviewed = reviewKind === "independent_scholarly_review";

    const batch = db.batch();
    batch.set(
      docRef,
      {
        ...work,
        status: "approved",
        pending_revision: null,
        reviewed_by_uid: auth.user.id,
        reviewed_by_name: actorName,
        reviewed_at: nowTs,
        review_kind: reviewKind,
        independently_reviewed: independentlyReviewed,
        updated_at: nowTs,
      },
      { merge: true }
    );
    addCacheEpochBumpToBatch(db, batch, "library", "universal_search");
    await batch.commit();
    clearLocalPublicContentCache("library", "universal_search");

    await writeServerModerationLog({
      action: "library_approve_work",
      targetType: "puratan_library",
      targetId: work.id,
      reason: `Approved library entry "${work.title_english}" (${reviewKind})`,
      moderatorUid: auth.user.id,
      moderatorName: actorName,
      moderatorRole: auth.role,
      reversible: true,
    });

    return NextResponse.json({
      ok: true,
      work: {
        ...work,
        status: "approved",
        pending_revision: null,
        reviewed_by_uid: auth.user.id,
        reviewed_by_name: actorName,
        reviewed_at: nowTs.toDate().toISOString(),
        review_kind: reviewKind,
        independently_reviewed: independentlyReviewed,
      },
    });
  }

  // 1b. Reject Pending Revision without affecting the live approved work
  if (action === "reject_revision") {
    if (!auth.canReviewEditorial) {
      return NextResponse.json(
        { ok: false, error: "Forbidden: Editorial review privileges required." },
        { status: 403 }
      );
    }
    const reason = String(body.reason || "Revision declined during editorial review")
      .trim()
      .slice(0, 400);

    const batch = db.batch();
    batch.set(
      docRef,
      {
        ...work,
        pending_revision: null,
        updated_at: nowTs,
      },
      { merge: true }
    );
    addCacheEpochBumpToBatch(db, batch, "library", "universal_search");
    await batch.commit();
    clearLocalPublicContentCache("library", "universal_search");

    await writeServerModerationLog({
      action: "library_reject_revision",
      targetType: "puratan_library",
      targetId: work.id,
      reason,
      moderatorUid: auth.user.id,
      moderatorName: actorName,
      moderatorRole: auth.role,
      reversible: true,
    });

    return NextResponse.json({
      ok: true,
      work: { ...work, pending_revision: null },
    });
  }

  // 2. Reversible Moderator Hiding / Restoring (Sevadars & Founders ONLY — NOT Scholars!)
  if (action === "hide" || action === "restore") {
    if (!auth.isModerator) {
      return NextResponse.json(
        {
          ok: false,
          error: "Forbidden: Only Sevadars or Founders can hide or restore library entries.",
        },
        { status: 403 }
      );
    }
    const reason = String(body.reason || "Community moderation").trim().slice(0, 400);
    const nextStatus: LibraryWorkStatus = action === "hide" ? "hidden" : "approved";

    const batch = db.batch();
    batch.set(
      docRef,
      {
        ...work,
        status: nextStatus,
        updated_at: nowTs,
      },
      { merge: true }
    );
    addCacheEpochBumpToBatch(db, batch, "library", "universal_search");
    await batch.commit();
    clearLocalPublicContentCache("library", "universal_search");

    await writeServerModerationLog({
      action: action === "hide" ? "library_hide_work" : "library_restore_work",
      targetType: "puratan_library",
      targetId: work.id,
      reason,
      moderatorUid: auth.user.id,
      moderatorName: actorName,
      moderatorRole: auth.role,
      reversible: true,
    });

    return NextResponse.json({
      ok: true,
      work: { ...work, status: nextStatus },
      reversible: true,
    });
  }

  // 3. Add Additional Edition / Translation (Verified Scholar or Founder)
  if (action === "add_edition") {
    if (!auth.isScholar && !auth.isAdmin) {
      return NextResponse.json(
        {
          ok: false,
          error: "Forbidden: Only Verified Scholars or Founders can add editions.",
        },
        { status: 403 }
      );
    }
    const edRaw = (body.edition || body) as Record<string, unknown>;
    const label = String(edRaw.label || "").trim().slice(0, 180);
    const sourceUrl = sanitizeSafeExternalUrl(edRaw.source_url);
    if (!label || !sourceUrl) {
      return NextResponse.json(
        { ok: false, error: "Edition label and valid http(s) source_url are required." },
        { status: 400 }
      );
    }

    const newEdition: PuratanEditionRecord = {
      id: `ed_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      label,
      source_kind: normalizeSourceKind(edRaw.source_kind),
      edition_date:
        typeof edRaw.edition_date === "string" && edRaw.edition_date.trim()
          ? edRaw.edition_date.trim().slice(0, 80)
          : null,
      publisher:
        typeof edRaw.publisher === "string" && edRaw.publisher.trim()
          ? edRaw.publisher.trim().slice(0, 160)
          : null,
      language_script:
        typeof edRaw.language_script === "string" && edRaw.language_script.trim()
          ? edRaw.language_script.trim().slice(0, 120)
          : null,
      translator_or_editor:
        typeof edRaw.translator_or_editor === "string" &&
        edRaw.translator_or_editor.trim()
          ? edRaw.translator_or_editor.trim().slice(0, 160)
          : null,
      archive_reference:
        typeof edRaw.archive_reference === "string" &&
        edRaw.archive_reference.trim()
          ? edRaw.archive_reference.trim().slice(0, 180)
          : null,
      source_url: sourceUrl,
      embed_url: sanitizeArchiveEmbedUrl(edRaw.embed_url),
      licensing_status: normalizeLicensingStatus(edRaw.licensing_status),
      notes:
        typeof edRaw.notes === "string" && edRaw.notes.trim()
          ? edRaw.notes.trim().slice(0, 400)
          : null,
    };

    // If the work is already approved, keep it LIVE and store the proposed edition
    // in `pending_revision` so published resources are never interrupted while awaiting review.
    if (work.status === "approved") {
      const pendingRevision: PuratanPendingRevision = {
        id: `rev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        kind: "add_edition",
        proposed_edition: newEdition,
        proposed_metadata: null,
        change_note:
          typeof body.change_note === "string" && body.change_note.trim()
            ? body.change_note.trim().slice(0, 300)
            : `Proposed additional edition: ${label}`,
        submitted_by_uid: auth.user.id,
        submitted_by_name: actorName,
        submitted_at: nowTs.toDate().toISOString(),
      };

      const batch = db.batch();
      batch.set(
        docRef,
        {
          ...work,
          status: "approved",
          pending_revision: pendingRevision,
          updated_at: nowTs,
        },
        { merge: true }
      );
      addCacheEpochBumpToBatch(db, batch, "library", "universal_search");
      await batch.commit();
      clearLocalPublicContentCache("library", "universal_search");

      await writeServerModerationLog({
        action: "library_propose_edition",
        targetType: "puratan_library",
        targetId: work.id,
        reason: `Proposed edition "${label}" (stored as pending_revision; live work preserved)`,
        moderatorUid: auth.user.id,
        moderatorName: actorName,
        moderatorRole: auth.role,
        reversible: true,
      });

      return NextResponse.json({
        ok: true,
        work: {
          ...work,
          status: "approved",
          pending_revision: pendingRevision,
        },
      });
    }

    // For a not-yet-published pending_review work, append directly to editions
    const nextEditions = [...work.editions, newEdition].slice(0, 15);
    const batch = db.batch();
    batch.set(
      docRef,
      {
        ...work,
        editions: nextEditions,
        status: work.status,
        submitted_by_uid: auth.user.id,
        submitted_by_name: actorName,
        updated_at: nowTs,
      },
      { merge: true }
    );
    addCacheEpochBumpToBatch(db, batch, "library", "universal_search");
    await batch.commit();
    clearLocalPublicContentCache("library", "universal_search");

    await writeServerModerationLog({
      action: "library_add_edition",
      targetType: "puratan_library",
      targetId: work.id,
      reason: `Added edition "${label}" to draft (${work.status})`,
      moderatorUid: auth.user.id,
      moderatorName: actorName,
      moderatorRole: auth.role,
      reversible: true,
    });

    return NextResponse.json({
      ok: true,
      work: { ...work, editions: nextEditions, status: work.status },
    });
  }

  // 4. Update Bibliographic Metadata / Disputed Authorship & Dating Notes
  if (action === "update_metadata") {
    if (!auth.isScholar && !auth.isAdmin) {
      return NextResponse.json(
        {
          ok: false,
          error: "Forbidden: Only Verified Scholars or Founders can update library metadata.",
        },
        { status: 403 }
      );
    }

    const proposedMetadata: NonNullable<PuratanPendingRevision["proposed_metadata"]> = {};
    if (typeof body.title_english === "string" && body.title_english.trim()) {
      proposedMetadata.title_english = body.title_english.trim().slice(0, 220);
    }
    if (typeof body.title_gurmukhi === "string") {
      proposedMetadata.title_gurmukhi = body.title_gurmukhi.trim().slice(0, 220);
    }
    if (typeof body.author === "string" && body.author.trim()) {
      proposedMetadata.author = body.author.trim().slice(0, 180);
    }
    if (typeof body.category === "string" && body.category.trim()) {
      proposedMetadata.category = normalizeLibraryCategory(body.category);
    }
    if (typeof body.composition_date === "string") {
      proposedMetadata.composition_date = body.composition_date.trim().slice(0, 120);
    }
    if (typeof body.edition_publication_date === "string") {
      proposedMetadata.edition_publication_date = body.edition_publication_date
        .trim()
        .slice(0, 120);
    }
    if (typeof body.publisher === "string") {
      proposedMetadata.publisher = body.publisher.trim().slice(0, 180);
    }
    if (typeof body.language_script === "string") {
      proposedMetadata.language_script = body.language_script.trim().slice(0, 140);
    }
    if (typeof body.manuscript_archive_ref === "string") {
      proposedMetadata.manuscript_archive_ref = body.manuscript_archive_ref
        .trim()
        .slice(0, 220);
    }
    if (body.source_url !== undefined) {
      proposedMetadata.source_url = sanitizeSafeExternalUrl(body.source_url);
    }
    if (body.source_kind) {
      proposedMetadata.source_kind = normalizeSourceKind(body.source_kind);
    }
    if (body.licensing_status) {
      proposedMetadata.licensing_status = normalizeLicensingStatus(
        body.licensing_status
      );
    }
    if (typeof body.summary === "string" && body.summary.trim()) {
      proposedMetadata.summary = body.summary.trim().slice(0, 1200);
    }
    if (typeof body.historical_context === "string") {
      proposedMetadata.historical_context = body.historical_context
        .trim()
        .slice(0, 1500);
    }
    if (typeof body.scholarly_notes === "string") {
      proposedMetadata.scholarly_notes = body.scholarly_notes
        .trim()
        .slice(0, 1500);
    }
    if (typeof body.disputed_notes === "string") {
      proposedMetadata.disputed_notes = body.disputed_notes.trim().slice(0, 1500);
    }

    // Keep already-approved works LIVE and store metadata proposals in `pending_revision`
    if (work.status === "approved") {
      const pendingRevision: PuratanPendingRevision = {
        id: `rev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        kind: "update_metadata",
        proposed_edition: null,
        proposed_metadata: proposedMetadata,
        change_note:
          typeof body.change_note === "string" && body.change_note.trim()
            ? body.change_note.trim().slice(0, 300)
            : "Proposed bibliographic metadata update",
        submitted_by_uid: auth.user.id,
        submitted_by_name: actorName,
        submitted_at: nowTs.toDate().toISOString(),
      };

      const batch = db.batch();
      batch.set(
        docRef,
        {
          ...work,
          status: "approved",
          pending_revision: pendingRevision,
          updated_at: nowTs,
        },
        { merge: true }
      );
      addCacheEpochBumpToBatch(db, batch, "library", "universal_search");
      await batch.commit();
      clearLocalPublicContentCache("library", "universal_search");

      await writeServerModerationLog({
        action: "library_propose_metadata_update",
        targetType: "puratan_library",
        targetId: work.id,
        reason: `Proposed metadata revision (stored as pending_revision; live work preserved)`,
        moderatorUid: auth.user.id,
        moderatorName: actorName,
        moderatorRole: auth.role,
        reversible: true,
      });

      return NextResponse.json({
        ok: true,
        work: {
          ...work,
          status: "approved",
          pending_revision: pendingRevision,
        },
      });
    }

    const nextWork: PuratanLibraryWorkRecord = {
      ...work,
      ...proposedMetadata,
      submitted_by_uid: auth.user.id,
      submitted_by_name: actorName,
      updated_at: nowTs.toDate().toISOString(),
    };

    const batch = db.batch();
    batch.set(
      docRef,
      {
        ...nextWork,
        updated_at: nowTs,
      },
      { merge: true }
    );
    addCacheEpochBumpToBatch(db, batch, "library", "universal_search");
    await batch.commit();
    clearLocalPublicContentCache("library", "universal_search");

    await writeServerModerationLog({
      action: "library_update_metadata",
      targetType: "puratan_library",
      targetId: work.id,
      reason: `Updated draft bibliographic metadata (${nextWork.status})`,
      moderatorUid: auth.user.id,
      moderatorName: actorName,
      moderatorRole: auth.role,
      reversible: true,
    });

    return NextResponse.json({ ok: true, work: nextWork });
  }

  return NextResponse.json(
    { ok: false, error: "Unsupported action." },
    { status: 400 }
  );
}
