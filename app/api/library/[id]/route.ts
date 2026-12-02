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
  type LibraryWorkStatus,
  type PuratanEditionRecord,
  type PuratanLibraryWorkRecord,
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

  return NextResponse.json(
    { ok: true, work },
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

  // 1. Editorial Approval (independent reviewer only — blocks self-approval!)
  if (action === "approve") {
    if (!auth.canReviewEditorial) {
      return NextResponse.json(
        { ok: false, error: "Forbidden: Editorial review privileges required." },
        { status: 403 }
      );
    }
    if (work.submitted_by_uid && work.submitted_by_uid === auth.user.id && !auth.isAdmin) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Forbidden: Submitters cannot approve their own library entry.",
        },
        { status: 403 }
      );
    }

    const batch = db.batch();
    batch.set(
      docRef,
      {
        ...work,
        status: "approved",
        reviewed_by_uid: auth.user.id,
        reviewed_by_name: actorName,
        reviewed_at: nowTs,
        updated_at: nowTs,
      },
      { merge: true }
    );
    addCacheEpochBumpToBatch(db, batch, "library");
    await batch.commit();
    clearLocalPublicContentCache("library");

    await writeServerModerationLog({
      action: "library_approve_work",
      targetType: "puratan_library",
      targetId: work.id,
      reason: `Approved library entry "${work.title_english}"`,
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
        reviewed_by_uid: auth.user.id,
        reviewed_by_name: actorName,
        reviewed_at: nowTs.toDate().toISOString(),
      },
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
    addCacheEpochBumpToBatch(db, batch, "library");
    await batch.commit();
    clearLocalPublicContentCache("library");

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

    const nextEditions = [...work.editions, newEdition].slice(0, 15);
    const nextStatus: LibraryWorkStatus = auth.isAdmin
      ? work.status
      : "pending_review";

    const batch = db.batch();
    batch.set(
      docRef,
      {
        ...work,
        editions: nextEditions,
        status: nextStatus,
        submitted_by_uid: auth.user.id,
        submitted_by_name: actorName,
        updated_at: nowTs,
      },
      { merge: true }
    );
    addCacheEpochBumpToBatch(db, batch, "library");
    await batch.commit();
    clearLocalPublicContentCache("library");

    await writeServerModerationLog({
      action: "library_add_edition",
      targetType: "puratan_library",
      targetId: work.id,
      reason: `Added edition "${label}" (${nextStatus})`,
      moderatorUid: auth.user.id,
      moderatorName: actorName,
      moderatorRole: auth.role,
      reversible: true,
    });

    return NextResponse.json({
      ok: true,
      work: { ...work, editions: nextEditions, status: nextStatus },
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

    const nextWork: PuratanLibraryWorkRecord = {
      ...work,
      title_english:
        typeof body.title_english === "string" && body.title_english.trim()
          ? body.title_english.trim().slice(0, 220)
          : work.title_english,
      title_gurmukhi:
        typeof body.title_gurmukhi === "string"
          ? body.title_gurmukhi.trim().slice(0, 220)
          : work.title_gurmukhi,
      author:
        typeof body.author === "string" && body.author.trim()
          ? body.author.trim().slice(0, 180)
          : work.author,
      composition_date:
        typeof body.composition_date === "string"
          ? body.composition_date.trim().slice(0, 120)
          : work.composition_date,
      edition_publication_date:
        typeof body.edition_publication_date === "string"
          ? body.edition_publication_date.trim().slice(0, 120)
          : work.edition_publication_date,
      publisher:
        typeof body.publisher === "string"
          ? body.publisher.trim().slice(0, 180)
          : work.publisher,
      language_script:
        typeof body.language_script === "string"
          ? body.language_script.trim().slice(0, 140)
          : work.language_script,
      manuscript_archive_ref:
        typeof body.manuscript_archive_ref === "string"
          ? body.manuscript_archive_ref.trim().slice(0, 220)
          : work.manuscript_archive_ref,
      source_url:
        body.source_url !== undefined
          ? sanitizeSafeExternalUrl(body.source_url)
          : work.source_url,
      source_kind: body.source_kind
        ? normalizeSourceKind(body.source_kind)
        : work.source_kind,
      licensing_status: body.licensing_status
        ? normalizeLicensingStatus(body.licensing_status)
        : work.licensing_status,
      historical_context:
        typeof body.historical_context === "string"
          ? body.historical_context.trim().slice(0, 1500)
          : work.historical_context,
      scholarly_notes:
        typeof body.scholarly_notes === "string"
          ? body.scholarly_notes.trim().slice(0, 1500)
          : work.scholarly_notes,
      disputed_notes:
        typeof body.disputed_notes === "string"
          ? body.disputed_notes.trim().slice(0, 1500)
          : work.disputed_notes,
      // Significant metadata changes by non-Founder scholars require editorial re-approval
      status: auth.isAdmin ? work.status : "pending_review",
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
    addCacheEpochBumpToBatch(db, batch, "library");
    await batch.commit();
    clearLocalPublicContentCache("library");

    await writeServerModerationLog({
      action: "library_update_metadata",
      targetType: "puratan_library",
      targetId: work.id,
      reason: `Updated bibliographic metadata (${nextWork.status})`,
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
