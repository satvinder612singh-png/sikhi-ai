import { NextResponse } from "next/server";
import { getVerifiedUserWithRole } from "@/lib/firebase/admin";
import { checkKhojiPreviewRequest } from "@/lib/khoji-preview-guard";
import { getResearchDocumentBySlug } from "@/lib/knowledge/server-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function canReadUnpublished(req: Request): Promise<boolean> {
  const access = await checkKhojiPreviewRequest(req);
  if (access.authorized) return true;
  try {
    const auth = await getVerifiedUserWithRole(req, true);
    return Boolean(auth.user && (auth.isAdmin || auth.isModerator || auth.isScholar));
  } catch {
    return false;
  }
}

export async function GET(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  if (!slug || !/^[a-z0-9-]+$/i.test(slug)) {
    return NextResponse.json(
      { ok: false, error: "Invalid document slug." },
      { status: 400, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  const allowPreview = await canReadUnpublished(req);
  if (!allowPreview) {
    return NextResponse.json(
      { ok: false, error: "Unpublished research requires authorization." },
      { status: 401, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  const document = getResearchDocumentBySlug(slug, true);
  if (!document) {
    return NextResponse.json(
      { ok: false, error: "Research document not found." },
      { status: 404, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  return NextResponse.json(
    { ok: true, document },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
