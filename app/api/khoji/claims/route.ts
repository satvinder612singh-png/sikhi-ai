import { NextResponse } from "next/server";
import { getVerifiedUserWithRole } from "@/lib/firebase/admin";
import { checkKhojiPreviewRequest } from "@/lib/khoji-preview-guard";
import {
  getPreviewKnowledgeDataset,
  getPublicKnowledgeDataset,
  updatePreviewClaim,
} from "@/lib/knowledge/server-repository";
import type { ClaimUpdatePatch } from "@/lib/knowledge/schema";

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
    // Fall through to fail-closed
  }
  return {
    actor: null,
    status: access.enabled ? 401 : 403,
    reason: access.reason || "Unauthorized preview claims scope.",
  };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (url.searchParams.get("scope") === "preview") {
    const auth = await resolveAuthorizedActor(req);
    if (!auth.actor) {
      return NextResponse.json(
        { ok: false, error: auth.reason },
        { status: auth.status, headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }
    return NextResponse.json(
      { ok: true, claims: getPreviewKnowledgeDataset().claims },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
  return NextResponse.json(
    { ok: true, claims: getPublicKnowledgeDataset().claims },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function PATCH(req: Request) {
  const auth = await resolveAuthorizedActor(req);
  if (!auth.actor) {
    return NextResponse.json(
      { ok: false, error: auth.reason || "Claim updates require authorised reviewer access." },
      { status: auth.status, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  let body: { claimId?: string; patch?: ClaimUpdatePatch } | null = null;
  try {
    body = (await req.json()) as { claimId?: string; patch?: ClaimUpdatePatch };
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400 }
    );
  }

  if (!body?.claimId || typeof body.claimId !== "string" || !body.patch) {
    return NextResponse.json(
      { ok: false, error: "Missing claimId or patch payload." },
      { status: 400 }
    );
  }

  try {
    const updated = updatePreviewClaim(body.claimId, body.patch, auth.actor);
    if (!updated) {
      return NextResponse.json(
        { ok: false, error: "Claim not found." },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { ok: true, claim: updated },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to update claim.",
      },
      { status: 422 }
    );
  }
}
