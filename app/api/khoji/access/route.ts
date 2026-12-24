import { NextResponse, type NextRequest } from "next/server";
import {
  KHOJI_PREVIEW_COOKIE_NAME,
  getKhojiCookieOptions,
  isKhojiPreviewEnabled,
  signKhojiPreviewSession,
  verifyKhojiPreviewToken,
} from "@/lib/khoji-preview-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!isKhojiPreviewEnabled()) {
    return NextResponse.json({ ok: false, error: "Not found." }, { status: 404 });
  }

  let body: { token?: string } = {};
  try {
    body = (await req.json()) as { token?: string };
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request body." }, { status: 400 });
  }

  if (!verifyKhojiPreviewToken(body.token)) {
    return NextResponse.json(
      { ok: false, error: "Invalid Khoji preview access token." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const isHttps =
    req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
  const session = signKhojiPreviewSession();
  const res = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } }
  );
  res.cookies.set(KHOJI_PREVIEW_COOKIE_NAME, session, getKhojiCookieOptions(isHttps));
  return res;
}

export async function DELETE() {
  const res = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } }
  );
  res.cookies.set(KHOJI_PREVIEW_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
