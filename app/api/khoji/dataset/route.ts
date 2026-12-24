import { NextResponse } from "next/server";
import { getVerifiedUserWithRole } from "@/lib/firebase/admin";
import { checkKhojiPreviewRequest } from "@/lib/khoji-preview-guard";
import {
  getPreviewKnowledgeDataset,
  getPublicKnowledgeDataset,
} from "@/lib/knowledge/server-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function authorizePreview(req: Request): Promise<{ ok: boolean; status: number; error?: string }> {
  const access = await checkKhojiPreviewRequest(req);
  if (access.authorized) return { ok: true, status: 200 };

  try {
    const auth = await getVerifiedUserWithRole(req, true);
    if (auth.user && (auth.isAdmin || auth.isModerator || auth.isScholar)) {
      return { ok: true, status: 200 };
    }
  } catch {
    // Fall through to fail-closed response
  }

  return {
    ok: false,
    status: access.enabled ? 401 : 403,
    error: access.reason || "Preview research scope requires authorization.",
  };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const requestedScope = url.searchParams.get("scope");

  if (requestedScope === "preview") {
    const auth = await authorizePreview(req);
    if (!auth.ok) {
      return NextResponse.json(
        { ok: false, error: auth.error },
        { status: auth.status, headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }
    const dataset = getPreviewKnowledgeDataset();
    return NextResponse.json(
      { ok: true, dataset },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  const publicDataset = getPublicKnowledgeDataset();
  return NextResponse.json(
    { ok: true, dataset: publicDataset },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
