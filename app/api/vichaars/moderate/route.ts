import { NextRequest, NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  getVerifiedUserWithRole,
  writeServerModerationLog,
} from "@/lib/firebase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Moderator-only reversible Vichaar hiding & restoring.
 *
 * - "hide": atomically moves `vichaars/{id}` -> `hidden_vichaars/{id}` (server-only,
 *   default-deny in Firestore rules) so ordinary users CANNOT read hidden Vichaars
 *   via public APIs, caches, or direct Firestore access.
 * - "restore": atomically moves `hidden_vichaars/{id}` -> `vichaars/{id}`.
 * - Always derives moderator identity from the verified session and logs an
 *   append-only entry in `moderation_logs`.
 */
export async function POST(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user || !auth.isModerator) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: Sevadar or Founder privileges required." },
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
  const action = String(body.action || "").trim().toLowerCase();
  const reason = String(
    body.reason ||
      (action === "restore"
        ? "Restored by community moderation"
        : "Hidden by community moderation")
  )
    .trim()
    .slice(0, 400);

  if (!id || (action !== "hide" && action !== "restore")) {
    return NextResponse.json(
      { ok: false, error: "Valid vichaar id and action ('hide' | 'restore') required." },
      { status: 400 }
    );
  }

  const publicRef = db.collection("vichaars").doc(id);
  const hiddenRef = db.collection("hidden_vichaars").doc(id);
  const actorName = auth.user.email?.split("@")[0] || "Moderator";

  try {
    if (action === "hide") {
      const snap = await publicRef.get();
      if (!snap.exists) {
        return NextResponse.json(
          { ok: false, error: "Vichaar not found." },
          { status: 404 }
        );
      }
      const data = snap.data() || {};
      const batch = db.batch();
      batch.set(hiddenRef, {
        ...data,
        hidden_reason: reason,
        hidden_by: auth.user.id,
        hidden_at: Timestamp.now(),
      });
      batch.delete(publicRef);
      await batch.commit();
    } else {
      const snap = await hiddenRef.get();
      if (!snap.exists) {
        return NextResponse.json(
          { ok: false, error: "Hidden vichaar not found." },
          { status: 404 }
        );
      }
      const data = { ...(snap.data() || {}) } as Record<string, unknown>;
      delete data.hidden_reason;
      delete data.hidden_by;
      delete data.hidden_at;
      delete data.is_hidden;

      const batch = db.batch();
      batch.set(publicRef, data);
      batch.delete(hiddenRef);
      await batch.commit();
    }

    await writeServerModerationLog({
      action: action === "hide" ? "hide_vichaar" : "restore_vichaar",
      targetType: "vichaar",
      targetId: id,
      reason,
      moderatorUid: auth.user.id,
      moderatorName: actorName,
      moderatorRole: auth.role,
      reversible: true,
    });

    return NextResponse.json(
      { ok: true, id, action, reversible: true },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Could not update vichaar.",
      },
      { status: 500 }
    );
  }
}
