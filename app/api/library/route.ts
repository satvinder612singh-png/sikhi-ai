import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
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
  getEpochValidatedPublicCache,
  setEpochValidatedPublicCache,
} from "@/lib/public-content-cache";
import { sanitizeSafeExternalUrl } from "@/lib/citations";
import {
  DEFAULT_PURATAN_WORKS,
  normalizeLibraryCategory,
  normalizeLicensingStatus,
  normalizeSourceKind,
  sanitizeEditionsList,
  type LibraryWorkStatus,
  type PuratanLibraryWorkRecord,
} from "@/lib/puratan-library";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function docToLibraryWork(
  id: string,
  data: Record<string, unknown>
): PuratanLibraryWorkRecord {
  const stRaw = String(data.status || "approved");
  const status: LibraryWorkStatus =
    stRaw === "pending_review" || stRaw === "hidden" ? stRaw : "approved";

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
    source_url: sanitizeSafeExternalUrl(data.source_url),
    source_kind: normalizeSourceKind(data.source_kind),
    licensing_status: normalizeLicensingStatus(data.licensing_status),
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
    created_at: serializeTimestamp(data.created_at),
    updated_at: serializeTimestamp(data.updated_at || data.created_at),
  };
}

function slugifyWorkTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 64);
  return base || `work-${Date.now().toString(36)}`;
}

/**
 * GET /api/library
 * Returns Firestore-backed Puratan works merged with the 6 seeded baseline works.
 * Supports: limit (<=50), cursor, category, author, sourceKind, q (search), status (reviewers only).
 */
export async function GET(req: NextRequest) {
  const limitParam = req.nextUrl.searchParams.get("limit");
  const cursorId = (req.nextUrl.searchParams.get("cursor") || "").trim();
  const category = (req.nextUrl.searchParams.get("category") || "").trim();
  const authorFilter = (req.nextUrl.searchParams.get("author") || "")
    .trim()
    .toLowerCase();
  const sourceKind = (req.nextUrl.searchParams.get("sourceKind") || "").trim();
  const searchQ = (req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
  const statusParam = (req.nextUrl.searchParams.get("status") || "").trim();
  const pageSize = Math.min(50, Math.max(1, Math.floor(Number(limitParam) || 24)));

  const wantsNonPublic =
    statusParam === "pending_review" ||
    statusParam === "all" ||
    statusParam === "hidden";

  let isEditorialReviewer = false;
  let isModerator = false;
  if (wantsNonPublic) {
    const auth = await getVerifiedUserWithRole(req);
    isEditorialReviewer = auth.canReviewEditorial;
    isModerator = auth.isModerator;
  }

  const isPublicDefault =
    !wantsNonPublic && !category && !authorFilter && !sourceKind && !searchQ;
  const cacheKey = `feed:${pageSize}:${cursorId || "start"}`;
  let cacheEpoch: number | null = null;

  if (isPublicDefault) {
    const { hit, epoch } = await getEpochValidatedPublicCache<{
      ok: true;
      works: PuratanLibraryWorkRecord[];
      authors: string[];
      nextCursor: string | null;
      hasMore: boolean;
    }>("library", cacheKey);
    cacheEpoch = epoch;
    if (hit) {
      return NextResponse.json(hit, {
        headers: { "Cache-Control": "no-store, max-age=0" },
      });
    }
  }

  // Merge seeded baseline works with Firestore `puratan_library` records
  const merged = new Map<string, PuratanLibraryWorkRecord>();
  for (const w of DEFAULT_PURATAN_WORKS) {
    merged.set(w.id, w);
  }

  const { db } = getSafeAdminDb();
  if (db) {
    try {
      const snap = await db
        .collection("puratan_library")
        .orderBy("created_at", "desc")
        .limit(200)
        .get();
      for (const doc of snap.docs) {
        const rec = docToLibraryWork(
          doc.id,
          doc.data() as Record<string, unknown>
        );
        merged.set(rec.id, rec);
      }
    } catch {
      // Fallback to seeded defaults if Firestore read fails
    }
  }

  let list = Array.from(merged.values());

  // Enforce status visibility
  if (statusParam === "pending_review" && isEditorialReviewer) {
    list = list.filter((w) => w.status === "pending_review");
  } else if (statusParam === "hidden" && isModerator) {
    list = list.filter((w) => w.status === "hidden");
  } else if (statusParam === "all" && isEditorialReviewer) {
    list = list.filter((w) => isModerator || w.status !== "hidden");
  } else {
    list = list.filter((w) => w.status === "approved");
  }

  const authors = Array.from(
    new Set(list.map((w) => w.author).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  if (category) {
    list = list.filter((w) => w.category === category);
  }
  if (authorFilter) {
    list = list.filter((w) => w.author.toLowerCase().includes(authorFilter));
  }
  if (sourceKind) {
    list = list.filter(
      (w) =>
        w.source_kind === sourceKind ||
        w.editions.some((e) => e.source_kind === sourceKind)
    );
  }
  if (searchQ) {
    list = list.filter(
      (w) =>
        w.title_english.toLowerCase().includes(searchQ) ||
        w.title_gurmukhi.toLowerCase().includes(searchQ) ||
        w.author.toLowerCase().includes(searchQ) ||
        w.summary.toLowerCase().includes(searchQ) ||
        w.historical_context.toLowerCase().includes(searchQ) ||
        w.manuscript_archive_ref.toLowerCase().includes(searchQ)
    );
  }

  // Deterministic ordering: newest approved submissions first, then seeded works in order
  list.sort((a, b) => {
    const diff = Date.parse(b.created_at) - Date.parse(a.created_at);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });

  const startIdx = cursorId
    ? Math.max(0, list.findIndex((w) => w.id === cursorId) + 1)
    : 0;
  const slice = list.slice(startIdx, startIdx + pageSize + 1);
  const hasMore = slice.length > pageSize;
  const works = hasMore ? slice.slice(0, pageSize) : slice;
  const nextCursor =
    hasMore && works.length > 0 ? works[works.length - 1].id : null;

  const payload = { ok: true as const, works, authors, nextCursor, hasMore };
  if (isPublicDefault) {
    setEpochValidatedPublicCache("library", cacheKey, payload, cacheEpoch, 60_000);
  }

  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": wantsNonPublic
        ? "private, no-store, max-age=0"
        : "no-store, max-age=0",
    },
  });
}

/**
 * POST /api/library
 * Allows Verified Scholars or Founders to submit a historical work, manuscript,
 * edition, translation, or scholarly resource to the Puratan Library.
 *
 * - Verified Scholar submissions ALWAYS enter `pending_review` for independent
 *   editorial approval before appearing publicly.
 * - Never allows arbitrary file uploads or unsafe external/iframe URLs.
 */
export async function POST(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }
  if (!auth.isScholar && !auth.isAdmin) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Forbidden: Only Verified Scholars or Founders can submit works to the Puratan Library.",
      },
      { status: 403 }
    );
  }

  const rl = rateLimit(`library_submit:${auth.user.id}`, 8, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many submissions. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error }, { status: 500 });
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

  const titleEnglish = String(body.title_english || "").trim().slice(0, 220);
  const titleGurmukhi = String(body.title_gurmukhi || "").trim().slice(0, 220);
  const author = String(body.author || "").trim().slice(0, 180);
  const summary = String(body.summary || "").trim().slice(0, 1200);
  const sourceUrl = sanitizeSafeExternalUrl(body.source_url);

  if (titleEnglish.length < 3 || author.length < 2 || summary.length < 15) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "English title (min 3 chars), author (min 2 chars), and summary (min 15 chars) are required.",
      },
      { status: 400 }
    );
  }

  if (body.source_url && !sourceUrl) {
    return NextResponse.json(
      { ok: false, error: "Source URL must be a valid http:// or https:// URL." },
      { status: 400 }
    );
  }

  const editions = sanitizeEditionsList(body.editions);
  const id = `lib_${crypto.randomUUID().slice(0, 12)}`;
  const slug = `${slugifyWorkTitle(titleEnglish)}-${id.slice(-4)}`;
  const nowTs = Timestamp.now();

  let submitterName = auth.user.email?.split("@")[0] || "Verified Scholar";
  try {
    const profSnap = await db.collection("profiles").doc(auth.user.id).get();
    if (profSnap.exists && typeof profSnap.data()?.display_name === "string") {
      submitterName =
        String(profSnap.data()?.display_name).trim().slice(0, 80) ||
        submitterName;
    }
  } catch {
    // non-fatal
  }

  // Verified Scholar submissions ALWAYS require independent editorial approval
  const initialStatus: LibraryWorkStatus =
    auth.isAdmin && body.status === "approved" ? "approved" : "pending_review";

  const record: PuratanLibraryWorkRecord = {
    id,
    slug,
    status: initialStatus,
    category: normalizeLibraryCategory(body.category),
    title_english: titleEnglish,
    title_gurmukhi: titleGurmukhi,
    author,
    composition_date: String(body.composition_date || "Date uncertain")
      .trim()
      .slice(0, 120),
    edition_publication_date: String(body.edition_publication_date || "")
      .trim()
      .slice(0, 120),
    publisher: String(body.publisher || "").trim().slice(0, 180),
    language_script: String(body.language_script || "Gurmukhi")
      .trim()
      .slice(0, 140),
    manuscript_archive_ref: String(body.manuscript_archive_ref || "")
      .trim()
      .slice(0, 220),
    source_url: sourceUrl,
    source_kind: normalizeSourceKind(body.source_kind),
    licensing_status: normalizeLicensingStatus(body.licensing_status),
    summary,
    historical_context: String(body.historical_context || "")
      .trim()
      .slice(0, 1500),
    scholarly_notes: String(body.scholarly_notes || "").trim().slice(0, 1500),
    disputed_notes: String(body.disputed_notes || "").trim().slice(0, 1500),
    editions,
    chapters: [],
    submitted_by_uid: auth.user.id,
    submitted_by_name: submitterName,
    reviewed_by_uid: initialStatus === "approved" ? auth.user.id : null,
    reviewed_by_name: initialStatus === "approved" ? submitterName : null,
    reviewed_at: initialStatus === "approved" ? nowTs.toDate().toISOString() : null,
    created_at: nowTs.toDate().toISOString(),
    updated_at: nowTs.toDate().toISOString(),
  };

  try {
    const batch = db.batch();
    batch.create(db.collection("puratan_library").doc(id), {
      ...record,
      created_at: nowTs,
      updated_at: nowTs,
      ...(initialStatus === "approved" ? { reviewed_at: nowTs } : {}),
    });
    addCacheEpochBumpToBatch(db, batch, "library");
    await batch.commit();
    clearLocalPublicContentCache("library");

    await writeServerModerationLog({
      action:
        initialStatus === "approved"
          ? "library_publish_work"
          : "library_submit_work",
      targetType: "puratan_library",
      targetId: id,
      reason: `Submitted "${titleEnglish}" (${initialStatus})`,
      moderatorUid: auth.user.id,
      moderatorName: submitterName,
      moderatorRole: auth.role,
      reversible: true,
    });

    return NextResponse.json(
      { ok: true, work: record },
      { status: 201, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Could not submit library work.",
      },
      { status: 500 }
    );
  }
}
