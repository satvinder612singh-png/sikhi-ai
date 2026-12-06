import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  getVerifiedUserWithRole,
  serializeTimestamp,
} from "@/lib/firebase/admin";
import { sanitizeCitationsList } from "@/lib/citations";
import {
  MAX_REFERENCES_PER_USER,
  RESEARCH_REFERENCES_COL,
  sanitizeTagsList,
  type ResearchReferenceRecord,
} from "@/lib/research-studio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function docToReference(
  id: string,
  data: Record<string, unknown>
): ResearchReferenceRecord | null {
  const cits = sanitizeCitationsList([data.citation], 1);
  if (cits.length === 0) return null;
  return {
    id: String(data.id || id),
    owner_uid: String(data.owner_uid || ""),
    citation: cits[0],
    tags: sanitizeTagsList(data.tags, 10),
    created_at: serializeTimestamp(data.created_at),
    updated_at: serializeTimestamp(data.updated_at || data.created_at),
  };
}

export async function GET(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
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
    const snap = await db
      .collection(RESEARCH_REFERENCES_COL)
      .where("owner_uid", "==", auth.user.id)
      .limit(MAX_REFERENCES_PER_USER)
      .get();

    const references = snap.docs
      .map((d) => docToReference(d.id, d.data() as Record<string, unknown>))
      .filter((r): r is ResearchReferenceRecord => Boolean(r))
      .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));

    return NextResponse.json(
      { ok: true, references },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Could not load references.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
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
    const sanitized = sanitizeCitationsList([body.citation], 1);
    if (sanitized.length === 0) {
      return NextResponse.json(
        { ok: false, error: "A valid reference title and details are required." },
        { status: 400 }
      );
    }

    const requestedId = typeof body.id === "string" ? body.id.trim() : "";
    let docId = requestedId;
    if (requestedId) {
      const existingSnap = await db
        .collection(RESEARCH_REFERENCES_COL)
        .doc(requestedId)
        .get();
      if (existingSnap.exists) {
        if (String(existingSnap.data()?.owner_uid || "") !== auth.user.id) {
          return NextResponse.json(
            { ok: false, error: "Forbidden: Reference belongs to another researcher." },
            { status: 403 }
          );
        }
      }
    } else {
      const countSnap = await db
        .collection(RESEARCH_REFERENCES_COL)
        .where("owner_uid", "==", auth.user.id)
        .limit(MAX_REFERENCES_PER_USER + 1)
        .get();
      if (countSnap.size >= MAX_REFERENCES_PER_USER) {
        return NextResponse.json(
          {
            ok: false,
            error: `Maximum of ${MAX_REFERENCES_PER_USER} saved references reached.`,
          },
          { status: 400 }
        );
      }
      docId = `rref_${crypto.randomUUID().slice(0, 12)}`;
    }

    const nowIso = new Date().toISOString();
    const nowTs = Timestamp.fromDate(new Date(nowIso));
    const record: ResearchReferenceRecord = {
      id: docId,
      owner_uid: auth.user.id,
      citation: sanitized[0],
      tags: sanitizeTagsList(body.tags, 10),
      created_at: nowIso,
      updated_at: nowIso,
    };

    await db
      .collection(RESEARCH_REFERENCES_COL)
      .doc(docId)
      .set(
        {
          ...record,
          created_at: requestedId ? undefined : nowTs,
          updated_at: nowTs,
        },
        { merge: true }
      );

    return NextResponse.json({ ok: true, reference: record }, { status: requestedId ? 200 : 201 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Could not save reference.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }

  const id = (req.nextUrl.searchParams.get("id") || "").trim();
  if (!id) {
    return NextResponse.json(
      { ok: false, error: "Reference id is required." },
      { status: 400 }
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
    const ref = db.collection(RESEARCH_REFERENCES_COL).doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json(
        { ok: false, error: "Reference not found." },
        { status: 404 }
      );
    }
    if (String(snap.data()?.owner_uid || "") !== auth.user.id && !auth.isAdmin) {
      return NextResponse.json(
        { ok: false, error: "Forbidden: Only the owner can delete this reference." },
        { status: 403 }
      );
    }
    await ref.delete();
    return NextResponse.json({ ok: true, deletedId: id });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Could not delete reference.",
      },
      { status: 500 }
    );
  }
}
