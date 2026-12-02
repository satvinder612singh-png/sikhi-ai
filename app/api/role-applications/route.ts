import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  getVerifiedUserWithRole,
  isAdminEmail,
  serializeTimestamp,
  writeServerModerationLog,
} from "@/lib/firebase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type ApplicableRole = "scholar" | "sevadar" | "verified_organizer";
export type RoleApplicationStatus = "pending" | "approved" | "declined";

export interface RoleApplicationRecord {
  id: string;
  applicant_uid: string;
  applicant_name: string;
  applicant_email: string | null;
  requested_role: ApplicableRole;
  status: RoleApplicationStatus;
  statement: string;
  research_interests: string;
  academic_affiliations: string;
  traditional_education: string;
  languages_scripts: string;
  supporting_links: string[];
  contact_note: string;
  created_at: string;
  reviewed_by_uid: string | null;
  reviewed_by_name: string | null;
  review_note: string | null;
  reviewed_at: string | null;
}

function docToApplication(
  id: string,
  data: Record<string, unknown>
): RoleApplicationRecord {
  const reqRole = String(data.requested_role || "scholar");
  const safeRole: ApplicableRole =
    reqRole === "sevadar" || reqRole === "verified_organizer"
      ? reqRole
      : "scholar";
  const st = String(data.status || "pending");
  const safeStatus: RoleApplicationStatus =
    st === "approved" || st === "declined" ? st : "pending";

  return {
    id: String(data.id || id),
    applicant_uid: String(data.applicant_uid || ""),
    applicant_name: String(data.applicant_name || "Sangat Member"),
    applicant_email:
      typeof data.applicant_email === "string" ? data.applicant_email : null,
    requested_role: safeRole,
    status: safeStatus,
    statement: String(data.statement || ""),
    research_interests: String(data.research_interests || ""),
    academic_affiliations: String(data.academic_affiliations || ""),
    traditional_education: String(data.traditional_education || ""),
    languages_scripts: String(data.languages_scripts || ""),
    supporting_links: Array.isArray(data.supporting_links)
      ? data.supporting_links.map(String).filter(Boolean).slice(0, 10)
      : [],
    contact_note: String(data.contact_note || ""),
    created_at: serializeTimestamp(data.created_at),
    reviewed_by_uid:
      typeof data.reviewed_by_uid === "string" ? data.reviewed_by_uid : null,
    reviewed_by_name:
      typeof data.reviewed_by_name === "string" ? data.reviewed_by_name : null,
    review_note:
      typeof data.review_note === "string" ? data.review_note : null,
    reviewed_at: data.reviewed_at ? serializeTimestamp(data.reviewed_at) : null,
  };
}

function sanitizeLinks(raw: unknown): string[] {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? raw.split(/[\n,]+/)
      : [];
  const out: string[] = [];
  for (const item of list) {
    const trimmed = String(item || "").trim();
    if (!trimmed) continue;
    try {
      const candidate = /^https?:\/\//i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`;
      const parsed = new URL(candidate);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        out.push(parsed.toString().slice(0, 500));
      }
    } catch {
      // skip invalid URL
    }
    if (out.length >= 10) break;
  }
  return out;
}

/**
 * Private Role Applications:
 * - Founders (`isAdmin`) can list all applications for review.
 * - Authenticated non-Founders can ONLY view their own applications.
 */
export async function GET(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }

  const { db } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: true, applications: [] as RoleApplicationRecord[] },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  }

  const scope = req.nextUrl.searchParams.get("scope") || "mine";
  const wantsAll = scope === "all";

  if (wantsAll && !auth.isAdmin) {
    return NextResponse.json(
      {
        ok: false,
        error: "Forbidden: Only Founders may review private role applications.",
      },
      { status: 403 }
    );
  }

  try {
    let snap: FirebaseFirestore.QuerySnapshot;
    if (wantsAll && auth.isAdmin) {
      snap = await db
        .collection("role_applications")
        .orderBy("created_at", "desc")
        .limit(100)
        .get();
    } else {
      snap = await db
        .collection("role_applications")
        .where("applicant_uid", "==", auth.user.id)
        .limit(20)
        .get();
    }

    const applications = snap.docs
      .map((d) => docToApplication(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

    return NextResponse.json(
      { ok: true, applications },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Could not load applications.",
      },
      { status: 500 }
    );
  }
}

/**
 * Submit a private application for Scholar, Sevadar, or Verified Organiser.
 * Welcomes traditional Sikh scholars and independent researchers (no formal degree required).
 */
export async function POST(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required to apply." },
      { status: 401 }
    );
  }
  if (auth.isRestricted) {
    return NextResponse.json(
      { ok: false, error: "Restricted accounts cannot submit role applications." },
      { status: 403 }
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

  const requestedRaw = String(body.requested_role || "").trim().toLowerCase();
  if (
    requestedRaw !== "scholar" &&
    requestedRaw !== "sevadar" &&
    requestedRaw !== "verified_organizer"
  ) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "requested_role must be one of 'scholar', 'sevadar', or 'verified_organizer'.",
      },
      { status: 400 }
    );
  }

  const applicantName = String(
    body.applicant_name || auth.user.email?.split("@")[0] || ""
  )
    .trim()
    .slice(0, 120);
  const statement = String(body.statement || "").trim().slice(0, 3000);

  if (applicantName.length < 2) {
    return NextResponse.json(
      { ok: false, error: "Please provide your name." },
      { status: 400 }
    );
  }
  if (statement.length < 20) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Please share at least 20 characters describing your background, study, or Seva interest.",
      },
      { status: 400 }
    );
  }

  try {
    // Prevent duplicate pending application for the same role
    const existing = await db
      .collection("role_applications")
      .where("applicant_uid", "==", auth.user.id)
      .where("requested_role", "==", requestedRaw)
      .where("status", "==", "pending")
      .limit(1)
      .get();

    if (!existing.empty) {
      return NextResponse.json(
        {
          ok: false,
          error: `You already have a pending application for ${requestedRaw}.`,
        },
        { status: 409 }
      );
    }

    const id = `app_${crypto.randomUUID().slice(0, 12)}`;
    const nowTs = Timestamp.now();
    const record: RoleApplicationRecord = {
      id,
      applicant_uid: auth.user.id,
      applicant_name: applicantName,
      applicant_email: auth.user.email || null,
      requested_role: requestedRaw,
      status: "pending",
      statement,
      research_interests: String(body.research_interests || "")
        .trim()
        .slice(0, 500),
      academic_affiliations: String(body.academic_affiliations || "")
        .trim()
        .slice(0, 500),
      traditional_education: String(body.traditional_education || "")
        .trim()
        .slice(0, 800),
      languages_scripts: String(body.languages_scripts || "")
        .trim()
        .slice(0, 300),
      supporting_links: sanitizeLinks(body.supporting_links),
      contact_note: String(body.contact_note || "").trim().slice(0, 300),
      created_at: nowTs.toDate().toISOString(),
      reviewed_by_uid: null,
      reviewed_by_name: null,
      review_note: null,
      reviewed_at: null,
    };

    await db
      .collection("role_applications")
      .doc(id)
      .create({
        ...record,
        created_at: nowTs,
      });

    return NextResponse.json(
      { ok: true, application: record },
      {
        status: 201,
        headers: { "Cache-Control": "private, no-store, max-age=0" },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Could not submit application.",
      },
      { status: 500 }
    );
  }
}

/**
 * Founder-only review of private role applications.
 * Approving atomically updates `role_applications/{id}` and `profiles/{applicant_uid}.role`,
 * and records an append-only entry in `moderation_logs`.
 */
export async function PATCH(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user || !auth.isAdmin) {
    return NextResponse.json(
      {
        ok: false,
        error: "Forbidden: Only Founders may approve or decline role applications.",
      },
      { status: 403 }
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

  const id = String(body.id || "").trim();
  const decision = String(body.status || "").trim().toLowerCase();
  const reviewNote = String(body.review_note || "").trim().slice(0, 500);

  if (!id || (decision !== "approved" && decision !== "declined")) {
    return NextResponse.json(
      { ok: false, error: "Valid application id and status ('approved' | 'declined') required." },
      { status: 400 }
    );
  }

  try {
    const appRef = db.collection("role_applications").doc(id);
    const reviewerName = auth.user.email?.split("@")[0] || "Founder";
    const nowTs = Timestamp.now();

    const txResult = await db.runTransaction(async (tx) => {
      const snap = await tx.get(appRef);
      if (!snap.exists) {
        return { error: "Application not found.", status: 404 as const };
      }

      const appData = docToApplication(
        snap.id,
        snap.data() as Record<string, unknown>
      );

      if (appData.status !== "pending") {
        return {
          error: `Application has already been ${appData.status}.`,
          status: 409 as const,
        };
      }

      if (decision === "approved" && appData.applicant_uid) {
        const profileRef = db.collection("profiles").doc(appData.applicant_uid);
        const profSnap = await tx.get(profileRef);
        const existingRole = String(
          profSnap.exists ? profSnap.data()?.role || "member" : "member"
        )
          .trim()
          .toLowerCase();

        // Never overwrite Founder privileges or downgrade/overwrite existing privileged roles
        if (existingRole === "founder" || isAdminEmail(appData.applicant_email)) {
          return {
            error:
              "Cannot overwrite Founder privileges via role application approval.",
            status: 409 as const,
          };
        }
        if (
          existingRole !== "member" &&
          existingRole !== appData.requested_role
        ) {
          return {
            error: `Applicant already holds the '${existingRole}' role. Use Users & Roles explicitly to change existing privileged roles.`,
            status: 409 as const,
          };
        }

        tx.set(
          profileRef,
          {
            id: appData.applicant_uid,
            role: appData.requested_role,
            updated_at: nowTs,
          },
          { merge: true }
        );
      }

      tx.set(
        appRef,
        {
          status: decision,
          reviewed_by_uid: auth.user!.id,
          reviewed_by_name: reviewerName,
          review_note: reviewNote || null,
          reviewed_at: nowTs,
        },
        { merge: true }
      );

      return { ok: true as const, appData };
    });

    if ("error" in txResult) {
      return NextResponse.json(
        { ok: false, error: txResult.error },
        { status: txResult.status }
      );
    }

    const { appData } = txResult;

    await writeServerModerationLog({
      action:
        decision === "approved"
          ? `approve_role_${appData.requested_role}`
          : `decline_role_${appData.requested_role}`,
      targetType: "role_application",
      targetId: id,
      reason:
        reviewNote ||
        `${decision === "approved" ? "Approved" : "Declined"} ${appData.requested_role} application for ${appData.applicant_name}`,
      moderatorUid: auth.user.id,
      moderatorName: reviewerName,
      moderatorRole: auth.role,
      reversible: true,
    });

    return NextResponse.json(
      {
        ok: true,
        application: {
          ...appData,
          status: decision,
          reviewed_by_uid: auth.user.id,
          reviewed_by_name: reviewerName,
          review_note: reviewNote || null,
          reviewed_at: nowTs.toDate().toISOString(),
        },
      },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Could not update application.",
      },
      { status: 500 }
    );
  }
}
