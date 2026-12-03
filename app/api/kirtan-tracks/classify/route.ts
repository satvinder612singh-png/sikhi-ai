import { NextRequest, NextResponse } from "next/server";
import { getVerifiedUserWithRole } from "@/lib/firebase/admin";
import { classifyKirtanTrack } from "@/lib/kirtan-classifier";
import { canManageKirtan } from "@/lib/kirtan-management";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/kirtan-tracks/classify
 * Staff-only preview endpoint for Stage A + B BaniDB Shabad & Raag identification.
 */
export async function POST(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }
  if (!canManageKirtan(auth)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: Staff privileges required." },
      { status: 403 }
    );
  }

  const rl = rateLimit(`kirtan_classify:${auth.user.id}`, 40, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } }
    );
  }

  let body: { fileName?: string; title?: string; artist?: string };
  try {
    body = (await req.json()) as { fileName?: string; title?: string; artist?: string };
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON." }, { status: 400 });
  }

  const result = await classifyKirtanTrack({
    fileName: String(body.fileName || body.title || ""),
    title: body.title,
    artist: body.artist,
  });

  return NextResponse.json({ ok: true, classification: result });
}
