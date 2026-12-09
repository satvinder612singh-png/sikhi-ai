import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { getSafeAdminDb, getVerifiedUserWithRole } from "@/lib/firebase/admin";
import { docToLibraryWork } from "@/lib/puratan-library-server";
import { synthesizeWorkEditions } from "@/lib/book-reader";
import { editionRightsRef } from "@/lib/library-rights-server";
import { validateEditionRights } from "@/lib/library-rights";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noCache = { "Cache-Control": "no-store" };
const fail = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status, headers: noCache });
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const validId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 160 && !v.includes("/") && v !== "." && v !== "..";
const validPage = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 1 && v <= 20000;
const validHash = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);

async function boundedBody(req: NextRequest): Promise<Record<string, unknown>> {
  const reader = req.body?.getReader();
  if (!reader) throw new Error("Missing request body.");
  let size = 0;
  let raw = "";
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 120000) { await reader.cancel(); throw new Error("Page payload exceeds 120 KB."); }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
  } finally { reader.releaseLock(); }
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Expected an object.");
  return parsed as Record<string, unknown>;
}
function pageRef(db: FirebaseFirestore.Firestore, workId: string, editionId: string, page: number) {
  return db.collection("library_ocr_pages").doc(hash(JSON.stringify([workId, editionId, page])));
}
async function loadEdition(tx: FirebaseFirestore.Transaction, db: FirebaseFirestore.Firestore, workId: string, editionId: string) {
  const [ws, rs] = await Promise.all([
    tx.get(db.collection("puratan_library").doc(workId)),
    tx.get(editionRightsRef(db, workId, editionId)),
  ]);
  if (!ws.exists) return null;
  const work = docToLibraryWork(ws.id, ws.data() || {});
  if (work.status !== "approved") return null;
  const edition = synthesizeWorkEditions(work).find(e => e.id === editionId);
  if (!edition) return null;
  const raw = rs.data();
  const rights = validateEditionRights(raw, edition.source_url);
  if (!rights || raw?.embed_url !== (edition.embed_url || null) || !rights.permissions.transcribe) return null;
  return { work, edition, rights };
}

export async function POST(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req, true);
  if (!auth.user?.emailVerified || auth.isRestricted || !auth.isAdmin) return fail("Verified Founder access required.", 403);
  const actor = auth.user.id;
  if (!rateLimit("library_ocr_ingest:" + actor, 120, 60000).ok) return fail("OCR intake rate limit reached; retry this page.", 429);
  let b: Record<string, unknown>;
  try { b = await boundedBody(req); } catch { return fail("Invalid or oversized OCR page.", 400); }
  const { work_id: workId, edition_id: editionId, page, source_sha256: sourceHash, source_url: sourceUrl, text, method } = b;
  if (!validId(workId) || !validId(editionId) || !validPage(page) || !validHash(sourceHash) ||
      typeof sourceUrl !== "string" || sourceUrl.length > 1500 || typeof text !== "string" || text.length > 30000 ||
      (method !== "embedded_text" && method !== "tesseract_pan" && method !== "tesseract_pan_fas_eng")) return fail("Invalid book, page, source or text.", 400);
  const { db } = getSafeAdminDb();
  if (!db) return fail("Database unavailable.", 503);
  return db.runTransaction(async tx => {
    const entry = await loadEdition(tx, db, workId, editionId);
    if (!entry || entry.edition.source_url !== sourceUrl) return fail("Approved edition and current transcription permission required.", 403);
    if (entry.work.page_count && page > entry.work.page_count) return fail("Page exceeds catalogue page count.", 400);
    const ref = pageRef(db, workId, editionId, page);
    const binding = db.collection("library_ocr_editions").doc(hash(JSON.stringify([workId, editionId])));
    const [existing, bound] = await Promise.all([tx.get(ref), tx.get(binding)]);
    if (bound.exists && (bound.data()?.source_sha256 !== sourceHash || bound.data()?.source_url !== sourceUrl)) return fail("A different source PDF is already bound to this edition.", 409);
    if (existing.exists && existing.data()?.status === "verified") return fail("Verified text cannot be overwritten by OCR.", 409);
    if (existing.exists && existing.data()?.source_sha256 !== sourceHash) return fail("This edition already has a different source file on record for this page.", 409);
    const candidateHash = hash(text);
    if (!bound.exists) tx.create(binding, { work_id: workId, edition_id: editionId, source_url: sourceUrl, source_sha256: sourceHash, created_at: Timestamp.now() });
    tx.set(ref, {
      work_id: workId, edition_id: editionId, page, source_url: sourceUrl,
      source_sha256: sourceHash, candidate_sha256: candidateHash,
      method, candidate_text: text, status: "unverified_ocr", uploaded_by_uid: actor,
      updated_at: Timestamp.now(),
    });
    return NextResponse.json({ ok: true, page, status: "unverified_ocr", candidate_sha256: candidateHash }, { headers: noCache });
  });
}

// Public reads never return machine candidates, reviewer identity, or source fingerprints.
export async function GET(req: NextRequest) {
  const workId = req.nextUrl.searchParams.get("work");
  const editionId = req.nextUrl.searchParams.get("edition");
  const page = Number(req.nextUrl.searchParams.get("page"));
  if (!validId(workId) || !validId(editionId) || !validPage(page)) return fail("Invalid page reference.", 400);
  const editorial = req.nextUrl.searchParams.get("editorial") === "1";
  if (editorial) {
    const auth = await getVerifiedUserWithRole(req, true);
    if (!auth.user?.emailVerified || auth.isRestricted || !auth.canReviewEditorial) return fail("Editorial access required.", 403);
  }
  const { db } = getSafeAdminDb();
  if (!db) return fail("Unavailable.", 503);
  return db.runTransaction(async tx => {
    const entry = await loadEdition(tx, db, workId, editionId);
    if (!entry || (!editorial && (!entry.rights.permissions.render || !entry.rights.permissions.export))) return fail("No published transcription.", 404);
    const snap = await tx.get(pageRef(db, workId, editionId, page));
    const data = snap.data();
    if (editorial && data && data.source_url === entry.edition.source_url) {
      return NextResponse.json({ ok: true, page, status: data.status, source_sha256: data.source_sha256, candidate_sha256: data.candidate_sha256, candidate_text: data.candidate_text, method: data.method }, { headers: noCache });
    }
    if (!data || data.status !== "verified" || data.source_url !== entry.edition.source_url ||
      typeof data.verified_text !== "string" || !data.verified_text.trim()) return fail("No published transcription.", 404);
    return NextResponse.json({ ok: true, page, text: data.verified_text, status: "verified" }, { headers: noCache });
  });
}

// Explicit editorial publication is separate from machine ingestion. The reviewer must
// compare the actual source and confirm the rights cover publishing the transcription.
export async function PATCH(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req, true);
  if (!auth.user?.emailVerified || auth.isRestricted || !auth.canReviewEditorial) return fail("Independent editorial reviewer required.", 403);
  const actor = auth.user.id;
  if (!rateLimit("library_ocr_publish:" + actor, 60, 60000).ok) return fail("Publication rate limit reached.", 429);
  let b: Record<string, unknown>;
  try { b = await boundedBody(req); } catch { return fail("Invalid or oversized publication request.", 400); }
  const { db } = getSafeAdminDb();
  if (!db) return fail("Database unavailable.", 503);
  if (b.action === "publish_edition") {
    const workId = b.work_id;
    const editionId = b.edition_id;
    if (!validId(workId) || !validId(editionId) || b.confirm_source_and_publication_rights !== true) {
      return fail("Valid book, edition, and explicit source/rights confirmation required.", 400);
    }

    const allWorkPages = await db.collection("library_ocr_pages").where("work_id", "==", workId).get();
    const candidateRefs = allWorkPages.docs
      .filter(d => {
        const row = d.data();
        return row.edition_id === editionId && row.status === "unverified_ocr";
      })
      .map(d => d.ref);

    const sliceRefs = candidateRefs.slice(0, 25);
    const txResult = await db.runTransaction(async tx => {
      const entry = await loadEdition(tx, db, workId, editionId);
      if (!entry || !entry.rights.permissions.render || !entry.rights.permissions.export) {
        return { error: "Current edition permissions do not allow this.", status: 403 as const };
      }
      if (entry.work.submitted_by_uid === actor || entry.edition.submitted_by_uid === actor) {
        return { error: "An independent reviewer is required.", status: 403 as const };
      }
      const bindingSnap = await tx.get(db.collection("library_ocr_editions").doc(hash(JSON.stringify([workId, editionId]))));
      const binding = bindingSnap.data();
      if (!binding || binding.source_url !== entry.edition.source_url || !validHash(binding.source_sha256)) {
        return { error: "No bound OCR source edition found.", status: 404 as const };
      }
      const bindingSha = String(binding.source_sha256);

      const pageSnaps = sliceRefs.length > 0 ? await tx.getAll(...sliceRefs) : [];
      const validatedUpdates: Array<{ ref: FirebaseFirestore.DocumentReference; verifiedText: string }> = [];

      // Validate every candidate before scheduling any Firestore writes.
      for (const snap of pageSnaps) {
        if (!snap.exists) continue;
        const row = snap.data() || {};
        if (row.uploaded_by_uid === actor) {
          return { error: "An independent reviewer who did not upload the OCR pages is required.", status: 403 as const };
        }
        if (
          row.status !== "unverified_ocr" ||
          row.work_id !== workId ||
          row.edition_id !== editionId ||
          row.source_url !== entry.edition.source_url ||
          row.source_sha256 !== bindingSha ||
          !validHash(row.candidate_sha256) ||
          typeof row.candidate_text !== "string" ||
          !row.candidate_text.trim() ||
          row.candidate_text.length > 30000 ||
          hash(row.candidate_text) !== row.candidate_sha256
        ) {
          return { error: "OCR candidate changed, failed integrity validation, or mismatched source PDF.", status: 409 as const };
        }
        validatedUpdates.push({ ref: snap.ref, verifiedText: row.candidate_text });
      }

      const now = Timestamp.now();
      for (const updateItem of validatedUpdates) {
        tx.update(updateItem.ref, {
          status: "verified",
          verified_text: updateItem.verifiedText,
          reviewed_by_uid: actor,
          reviewed_at: now,
        });
      }

      return {
        verifiedCount: validatedUpdates.length,
        remainingUnverified: Math.max(0, candidateRefs.length - sliceRefs.length),
      };
    });

    if (typeof txResult.error === "string") return fail(txResult.error, txResult.status);
    return NextResponse.json(
      {
        ok: true,
        verified_count: txResult.verifiedCount ?? 0,
        remaining_unverified: txResult.remainingUnverified ?? 0,
        status: "verified",
      },
      { headers: noCache }
    );
  }

  const { work_id: workId, edition_id: editionId, page, source_sha256: sourceHash, candidate_sha256: candidateHash, verified_text: text } = b;
  if (!validId(workId) || !validId(editionId) || !validPage(page) || !validHash(sourceHash) || !validHash(candidateHash) ||
      typeof text !== "string" || !text.trim() || text.length > 30000 || b.confirm_source_and_publication_rights !== true) return fail("Verified text and explicit source and rights confirmation required.", 400);
  return db.runTransaction(async tx => {
    const entry = await loadEdition(tx, db, workId, editionId);
    if (!entry || !entry.rights.permissions.render || !entry.rights.permissions.export) return fail("Current edition permissions do not allow this.", 403);
    const ref = pageRef(db, workId, editionId, page);
    const snap = await tx.get(ref);
    const row = snap.data();
    if (!row || row.status !== "unverified_ocr" || row.source_url !== entry.edition.source_url ||
      row.source_sha256 !== sourceHash || row.candidate_sha256 !== candidateHash) return fail("Candidate changed or was already published.", 409);
    if (row.uploaded_by_uid === actor || entry.work.submitted_by_uid === actor || entry.edition.submitted_by_uid === actor) return fail("An independent reviewer is required.", 403);
    tx.update(ref, { status: "verified", verified_text: text, reviewed_by_uid: actor, reviewed_at: Timestamp.now() });
    return NextResponse.json({ ok: true, page, status: "verified" }, { headers: noCache });
  });
}
