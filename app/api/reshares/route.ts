import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  getVerifiedSessionUser,
  serializeTimestamp,
} from "@/lib/firebase/admin";
import { paginate, parsePageParams } from "@/lib/api-pagination";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface ReshareRecord {
  id: string;
  user_id: string;
  user_name: string;
  target_type: "sikhstacks" | "sikhinterest";
  target_id: string;
  target_title: string;
  target_summary: string | null;
  target_image_url: string | null;
  target_author_name: string | null;
  target_author_id: string | null;
  target_category: string | null;
  comment: string;
  created_at: string;
}

function docToReshare(
  id: string,
  data: Record<string, unknown>
): ReshareRecord {
  return {
    id: String(data.id || id),
    user_id: String(data.user_id || ""),
    user_name: String(data.user_name || "Sangat Member"),
    target_type:
      data.target_type === "sikhinterest" ? "sikhinterest" : "sikhstacks",
    target_id: String(data.target_id || ""),
    target_title: String(data.target_title || ""),
    target_summary:
      typeof data.target_summary === "string" ? data.target_summary : null,
    target_image_url:
      typeof data.target_image_url === "string" ? data.target_image_url : null,
    target_author_name:
      typeof data.target_author_name === "string"
        ? data.target_author_name
        : null,
    target_author_id:
      typeof data.target_author_id === "string" ? data.target_author_id : null,
    target_category:
      typeof data.target_category === "string" ? data.target_category : null,
    comment: String(data.comment || ""),
    created_at: serializeTimestamp(data.created_at),
  };
}

export async function GET(req: NextRequest) {
  const userId = (req.nextUrl.searchParams.get("userId") || "").trim();
  const { db } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: true, reshares: [] },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  try {
    let nextCursor: string | null = null;
    let docs: { id: string; data: Record<string, unknown> }[];
    if (userId) {
      const { pageSize, cursor } = parsePageParams(req.nextUrl.searchParams, 50, 100);
      const col = db.collection("profiles").doc(userId).collection("reshares");
      let q: FirebaseFirestore.Query = col.orderBy("created_at", "desc");
      if (cursor) {
        const cursorSnap = await col.doc(cursor).get();
        if (!cursorSnap.exists) {
          return NextResponse.json(
            { ok: true, reshares: [], nextCursor: null },
            { headers: { "Cache-Control": "no-store, max-age=0" } }
          );
        }
        q = q.startAfter(cursorSnap);
      }
      const snap = await q.limit(pageSize + 1).get();
      const page = paginate(
        snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> })),
        pageSize
      );
      docs = page.items;
      nextCursor = page.nextCursor;
    } else {
      const snap = await db
        .collectionGroup("reshares")
        .orderBy("created_at", "desc")
        .limit(50)
        .get();
      docs = snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }));
    }

    const reshares = docs.map((d) => docToReshare(d.id, d.data));

    return NextResponse.json(
      { ok: true, reshares, nextCursor },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: true,
        reshares: [],
        warning:
          err instanceof Error ? err.message : "Could not read reshares.",
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}

export async function POST(req: NextRequest) {
  const { user: currentUser } = await getVerifiedSessionUser(req);
  if (!currentUser) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Please sign in to reshare posts." },
      { status: 401 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error }, { status: 500 });
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const targetType =
      body.target_type === "sikhinterest" ? "sikhinterest" : "sikhstacks";
    const targetId = String(body.target_id || "").trim();
    const targetTitle = String(body.target_title || "").trim().slice(0, 220);

    if (!targetId || !targetTitle) {
      return NextResponse.json(
        { ok: false, error: "target_id and target_title are required." },
        { status: 400 }
      );
    }

    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const record: ReshareRecord = {
      id,
      user_id: currentUser.id,
      user_name:
        String(body.user_name || "").trim().slice(0, 80) ||
        currentUser.email?.split("@")[0] ||
        "Sangat Member",
      target_type: targetType,
      target_id: targetId,
      target_title: targetTitle,
      target_summary: body.target_summary
        ? String(body.target_summary).trim().slice(0, 400)
        : null,
      target_image_url: body.target_image_url
        ? String(body.target_image_url).trim()
        : null,
      target_author_name: body.target_author_name
        ? String(body.target_author_name).trim().slice(0, 100)
        : null,
      target_author_id: body.target_author_id
        ? String(body.target_author_id).trim()
        : null,
      target_category: body.target_category
        ? String(body.target_category).trim().slice(0, 80)
        : null,
      comment: String(body.comment || "").trim().slice(0, 1000),
      created_at: nowIso,
    };

    const targetRef =
      targetType === "sikhstacks"
        ? db.collection("articles").doc(targetId)
        : db.collection("sikhinterest_posts").doc(targetId);

    await db
      .collection("profiles")
      .doc(currentUser.id)
      .collection("reshares")
      .doc(id)
      .set(
        {
          ...record,
          user_ref: db.collection("profiles").doc(currentUser.id),
          target_ref: targetRef,
          created_at: Timestamp.fromDate(new Date(nowIso)),
        },
        { merge: true }
      );

    return NextResponse.json({ ok: true, reshare: record }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to save reshare.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const { user: currentUser, isAdmin } = await getVerifiedSessionUser(req);
  if (!currentUser) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error }, { status: 500 });
  }

  const id = (req.nextUrl.searchParams.get("id") || "").trim();
  if (!id) {
    return NextResponse.json(
      { ok: false, error: "Missing reshare id." },
      { status: 400 }
    );
  }

  try {
    // 1. Fast path: owner deleting their own reshare under profiles/{uid}/reshares/{id}
    const ownRef = db
      .collection("profiles")
      .doc(currentUser.id)
      .collection("reshares")
      .doc(id);
    const ownSnap = await ownRef.get();
    if (ownSnap.exists) {
      await ownRef.delete();
      return NextResponse.json({ ok: true, deletedId: id });
    }

    // 2. Admin path: locate via collectionGroup('reshares')
    const found = await db
      .collectionGroup("reshares")
      .where("id", "==", id)
      .limit(1)
      .get();
    if (!found.empty) {
      const docSnap = found.docs[0];
      const ownerId = String(docSnap.data()?.user_id || "");
      if (ownerId !== currentUser.id && !isAdmin) {
        return NextResponse.json(
          {
            ok: false,
            error: "Forbidden: You can only delete your own reshares.",
          },
          { status: 403 }
        );
      }
      await docSnap.ref.delete();
    }

    return NextResponse.json({ ok: true, deletedId: id });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to delete reshare.",
      },
      { status: 500 }
    );
  }
}
