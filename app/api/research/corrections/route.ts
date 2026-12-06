import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  getVerifiedUserWithRole,
  serializeTimestamp,
  writeServerModerationLog,
} from "@/lib/firebase/admin";
import { sanitizeCitationsList, type CitationClaimStatus } from "@/lib/citations";
import {
  RESEARCH_CORRECTIONS_COL,
  cleanPlainText,
  sanitizeCorrectionTargetType,
  type CorrectionStatus,
  type ResearchCorrectionRecord,
} from "@/lib/research-studio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_CLAIM_STATUSES = new Set<CitationClaimStatus>([
  "verified_fact",
  "scholarly_interpretation",
  "disputed_account",
  "ai_assisted",
]);

function docToCorrection(
  id: string,
  data: Record<string, unknown>
): ResearchCorrectionRecord {
  const statusRaw = String(data.status || "pending");
  const status: CorrectionStatus =
    statusRaw === "approved" || statusRaw === "rejected" ? statusRaw : "pending";
  const rawInterp = String(data.interpretation_type || "scholarly_interpretation");
  const interpretation_type: CitationClaimStatus = VALID_CLAIM_STATUSES.has(
    rawInterp as CitationClaimStatus
  )
    ? (rawInterp as CitationClaimStatus)
    : "scholarly_interpretation";

  return {
    id: String(data.id || id),
    target_type: sanitizeCorrectionTargetType(data.target_type),
    target_slug_or_id: cleanPlainText(data.target_slug_or_id, 120),
    target_title: cleanPlainText(data.target_title, 200),
    claim_excerpt: cleanPlainText(data.claim_excerpt, 800),
    proposed_correction: cleanPlainText(data.proposed_correction, 2400),
    interpretation_type,
    citations: sanitizeCitationsList(data.citations, 10),
    submitted_by_uid: String(data.submitted_by_uid || ""),
    submitted_by_name: String(data.submitted_by_name || "Researcher"),
    submitted_by_role: String(data.submitted_by_role || "member"),
    status,
    reviewer_uid:
      typeof data.reviewer_uid === "string" ? data.reviewer_uid : null,
    reviewer_name:
      typeof data.reviewer_name === "string" ? data.reviewer_name : null,
    reviewer_note:
      typeof data.reviewer_note === "string" ? data.reviewer_note : null,
    reviewed_at: data.reviewed_at ? serializeTimestamp(data.reviewed_at) : null,
    created_at: serializeTimestamp(data.created_at),
    updated_at: serializeTimestamp(data.updated_at || data.created_at),
  };
}

export async function GET(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  const canReview = Boolean(auth.isScholar || auth.isAdmin);
  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: error || "Firestore is unavailable." },
      { status: 503 }
    );
  }

  try {
    const colRef = db.collection(RESEARCH_CORRECTIONS_COL);
    const [approvedSnap, ownSnap, pendingSnap] = await Promise.all([
      colRef.where("status", "==", "approved").limit(40).get(),
      auth.user
        ? colRef.where("submitted_by_uid", "==", auth.user.id).limit(30).get()
        : Promise.resolve(null),
      canReview
        ? colRef.where("status", "==", "pending").limit(40).get()
        : Promise.resolve(null),
    ]);

    const merged = new Map<string, ResearchCorrectionRecord>();
    for (const snap of [approvedSnap, ownSnap, pendingSnap]) {
      if (!snap) continue;
      for (const doc of snap.docs) {
        const rec = docToCorrection(doc.id, doc.data() as Record<string, unknown>);
        merged.set(rec.id, rec);
      }
    }

    const corrections = Array.from(merged.values()).sort(
      (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
    );

    return NextResponse.json(
      { ok: true, corrections, canReview },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Could not load historical corrections.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required to submit corrections." },
      { status: 401 }
    );
  }
  if (auth.isRestricted) {
    return NextResponse.json(
      { ok: false, error: "Account is currently restricted." },
      { status: 403 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: error || "Firestore is unavailable." },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const targetTitle = cleanPlainText(body.target_title, 200);
    const claimExcerpt = cleanPlainText(body.claim_excerpt, 800);
    const proposedCorrection = cleanPlainText(body.proposed_correction, 2400);
    const citations = sanitizeCitationsList(body.citations, 10);

    if (!targetTitle || !proposedCorrection) {
      return NextResponse.json(
        {
          ok: false,
          error: "Target title and evidence-backed proposed correction are required.",
        },
        { status: 400 }
      );
    }

    const profileSnap = await db.collection("profiles").doc(auth.user.id).get();
    const submitterName =
      (profileSnap.exists && String(profileSnap.data()?.display_name || "").trim()) ||
      auth.user.email?.split("@")[0] ||
      "Sangat Researcher";

    const rawInterp = String(body.interpretation_type || "scholarly_interpretation");
    const interpretation_type: CitationClaimStatus = VALID_CLAIM_STATUSES.has(
      rawInterp as CitationClaimStatus
    )
      ? (rawInterp as CitationClaimStatus)
      : "scholarly_interpretation";

    const id = `rcor_${crypto.randomUUID().slice(0, 12)}`;
    const nowIso = new Date().toISOString();
    const nowTs = Timestamp.fromDate(new Date(nowIso));

    const record: ResearchCorrectionRecord = {
      id,
      target_type: sanitizeCorrectionTargetType(body.target_type),
      target_slug_or_id: cleanPlainText(body.target_slug_or_id, 120) || id,
      target_title: targetTitle,
      claim_excerpt: claimExcerpt,
      proposed_correction: proposedCorrection,
      interpretation_type,
      citations,
      submitted_by_uid: auth.user.id,
      submitted_by_name: submitterName,
      submitted_by_role: auth.role,
      status: "pending",
      reviewer_uid: null,
      reviewer_name: null,
      reviewer_note: null,
      reviewed_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    };

    await db
      .collection(RESEARCH_CORRECTIONS_COL)
      .doc(id)
      .set({
        ...record,
        created_at: nowTs,
        updated_at: nowTs,
      });

    await writeServerModerationLog({
      action: "research_correction_submitted",
      targetType: "research_correction",
      targetId: id,
      reason: `Submitted historical correction for "${targetTitle}"`,
      moderatorUid: auth.user.id,
      moderatorName: submitterName,
      moderatorRole: auth.role,
    });

    return NextResponse.json({ ok: true, correction: record }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Could not submit correction request.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }
  if (auth.isRestricted || (!auth.isScholar && !auth.isAdmin)) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Forbidden: Historical correction peer review is restricted to Verified Scholars or Founders.",
      },
      { status: 403 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: error || "Firestore is unavailable." },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const id = String(body.id || "").trim();
    const action = String(body.action || "").trim().toLowerCase();
    if (!id || (action !== "approve" && action !== "reject")) {
      return NextResponse.json(
        { ok: false, error: "Valid correction id and action (approve/reject) required." },
        { status: 400 }
      );
    }

    const ref = db.collection(RESEARCH_CORRECTIONS_COL).doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json(
        { ok: false, error: "Correction request not found." },
        { status: 404 }
      );
    }

    const submittedByUid = String(snap.data()?.submitted_by_uid || "");
    if (submittedByUid === auth.user.id && action === "approve") {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Forbidden: Independent peer review is required; you cannot approve your own historical correction submission.",
        },
        { status: 403 }
      );
    }

    const profileSnap = await db.collection("profiles").doc(auth.user.id).get();
    const reviewerName =
      (profileSnap.exists && String(profileSnap.data()?.display_name || "").trim()) ||
      auth.user.email?.split("@")[0] ||
      "Editorial Reviewer";
    const reviewerNote = cleanPlainText(body.reviewer_note, 600) || null;
    const nextStatus: CorrectionStatus =
      action === "approve" ? "approved" : "rejected";
    const nowIso = new Date().toISOString();
    const nowTs = Timestamp.fromDate(new Date(nowIso));

    await ref.set(
      {
        status: nextStatus,
        reviewer_uid: auth.user.id,
        reviewer_name: reviewerName,
        reviewer_note: reviewerNote,
        reviewed_at: nowTs,
        updated_at: nowTs,
      },
      { merge: true }
    );

    const updatedSnap = await ref.get();
    const updated = docToCorrection(
      updatedSnap.id,
      updatedSnap.data() as Record<string, unknown>
    );

    await writeServerModerationLog({
      action: `research_correction_${nextStatus}`,
      targetType: "research_correction",
      targetId: id,
      reason: reviewerNote || `${nextStatus} correction "${updated.target_title}"`,
      moderatorUid: auth.user.id,
      moderatorName: reviewerName,
      moderatorRole: auth.role,
    });

    return NextResponse.json({ ok: true, correction: updated });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Could not review correction request.",
      },
      { status: 500 }
    );
  }
}
