import { NextResponse } from "next/server";
import { getSafeAdminDb, getVerifiedUserWithRole } from "@/lib/firebase/admin";
import {
  PURGE_CONFIRMATION,
  isSafeRecycleId,
  listRecycleEntries,
  purgeRecycled,
  reconcileRecycleOps,
  recycleImage,
  restoreRecycled,
} from "@/lib/recycle-bin";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

async function founderOnly(
  req: Request
): Promise<{ error: NextResponse; uid?: undefined } | { error?: undefined; uid: string }> {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) return { error: NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401, headers: NO_STORE }) };
  if (!auth.isAdmin) return { error: NextResponse.json({ ok: false, error: "Forbidden." }, { status: 403, headers: NO_STORE }) };
  return { uid: auth.user.id };
}

export async function GET(req: Request) {
  const gate = await founderOnly(req);
  if (gate.error) return gate.error;
  // Finish anything a crash or error left half done before showing the list.
  const recovered = await reconcileRecycleOps().catch(() => ({ fixed: 0, failed: 0 }));
  const entries = await listRecycleEntries();
  // Snapshots can be large; list only metadata.
  const items = entries.map(({ snapshot: _s, ...rest }) => rest);
  // Kirtan tracks and library works keep their own confirmed-delete lifecycle.
  const linked = [
    { kind: "kirtan", label: "Hidden Kirtan tracks", manager: "/admin" },
    { kind: "library", label: "Hidden library works", manager: "/admin" },
  ];
  return NextResponse.json({ ok: true, items, linked, recovered }, { headers: NO_STORE });
}

export async function POST(req: Request) {
  const gate = await founderOnly(req);
  if (gate.error) return gate.error;
  if (!rateLimit(`recycle:${gate.uid}`, 30, 60_000).ok) {
    return NextResponse.json({ ok: false, error: "Too many requests." }, { status: 429, headers: NO_STORE });
  }
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400, headers: NO_STORE });
  }
  const action = body.action;
  if (action === "recycle_image") {
    if (typeof body.url !== "string") {
      return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400, headers: NO_STORE });
    }
    const r = await recycleImage(body.url, gate.uid);
    return NextResponse.json(r, { status: r.ok ? 200 : 400, headers: NO_STORE });
  }
  if (action === "recover") {
    const r = await reconcileRecycleOps();
    return NextResponse.json({ ok: true, ...r }, { headers: NO_STORE });
  }
  if (action === "restore" || action === "purge") {
    if (!isSafeRecycleId(body.id)) {
      return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400, headers: NO_STORE });
    }
    if (action === "purge" && body.confirm !== PURGE_CONFIRMATION) {
      return NextResponse.json({ ok: false, error: "Confirmation required." }, { status: 400, headers: NO_STORE });
    }
    const r = action === "restore" ? await restoreRecycled(body.id) : await purgeRecycled(body.id);
    return NextResponse.json(r.ok ? { ok: true } : { ok: false, error: r.error }, { status: r.ok ? 200 : r.status, headers: NO_STORE });
  }
  void getSafeAdminDb;
  return NextResponse.json({ ok: false, error: "Unknown action." }, { status: 400, headers: NO_STORE });
}
