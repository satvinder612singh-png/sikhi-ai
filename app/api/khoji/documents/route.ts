import { NextResponse } from "next/server";
import { getVerifiedUserWithRole } from "@/lib/firebase/admin";
import { checkKhojiPreviewRequest } from "@/lib/khoji-preview-guard";
import type { DocumentReviewPatch } from "@/lib/knowledge/schema";
import { updatePreviewDocumentReview } from "@/lib/knowledge/server-repository";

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
    reason: access.reason || "Document review updates require authorised reviewer access.",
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

  let body: { slug?: string; patch?: DocumentReviewPatch } | null = null;
  try {
    body = (await req.json()) as { slug?: string; patch?: DocumentReviewPatch };
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body?.slug || typeof body.slug !== "string" || !body.patch) {
    return NextResponse.json(
      { ok: false, error: "Missing document slug or patch payload." },
      { status: 400 }
    );
  }

  try {
    const updated = updatePreviewDocumentReview(body.slug, body.patch, auth.actor);
    if (!updated) {
      return NextResponse.json({ ok: false, error: "Research document not found." }, { status: 404 });
    }
    return NextResponse.json(
      { ok: true, document: updated },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Could not update document review state.",
      },
      { status: 422 }
    );
  }
}
