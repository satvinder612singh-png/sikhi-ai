import { NextResponse } from "next/server";
import { getVerifiedUserWithRole } from "@/lib/firebase/admin";
import { checkKhojiPreviewRequest } from "@/lib/khoji-preview-guard";
import type { VerificationUpdatePatch } from "@/lib/knowledge/schema";
import { updatePreviewVerificationItem } from "@/lib/knowledge/server-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function resolveAuthorizedActor(
  req: Request
): Promise<{ actor: string | null; status: number; reason?: string }> {
  const access = await checkKhojiPreviewRequest(req);
  if (access.authorized) {
    return { actor: access.actor || "khoji-preview-reviewer", status: 200 };
  }
  try {
    const auth = await getVerifiedUserWithRole(req, true);
    if (auth.user && (auth.isAdmin || auth.isModerator || auth.isScholar)) {
      return {
        actor: auth.user.email || auth.user.id || "verified-staff-reviewer",
        status: 200,
      };
    }
  } catch {
    // Fail closed
  }
  return {
    actor: null,
    status: access.enabled ? 401 : 403,
    reason: access.reason || "Verification queue updates require authorised reviewer access.",
  };
}

export async function PATCH(req: Request) {
  const auth = await resolveAuthorizedActor(req);
  if (!auth.actor) {
    return NextResponse.json(
      { ok: false, error: auth.reason },
      { status: auth.status, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  let body: { itemId?: string; patch?: VerificationUpdatePatch } | null = null;
  try {
    body = (await req.json()) as { itemId?: string; patch?: VerificationUpdatePatch };
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body?.itemId || typeof body.itemId !== "string" || !body.patch) {
    return NextResponse.json(
      { ok: false, error: "Missing verification itemId or patch payload." },
      { status: 400 }
    );
  }

  try {
    const updated = updatePreviewVerificationItem(body.itemId, body.patch, auth.actor);
    if (!updated) {
      return NextResponse.json({ ok: false, error: "Verification queue item not found." }, { status: 404 });
    }
    return NextResponse.json(
      { ok: true, item: updated },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Could not update verification item.",
      },
      { status: 422 }
    );
  }
}
