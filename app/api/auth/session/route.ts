import { NextResponse, type NextRequest } from "next/server";
import {
  FIREBASE_SESSION_COOKIE,
  getAdminAuth,
} from "@/lib/firebase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FIVE_DAYS_MS = 1000 * 60 * 60 * 24 * 5;

export async function POST(req: NextRequest) {
  let body: { idToken?: string } = {};
  try {
    body = (await req.json()) as { idToken?: string };
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400 }
    );
  }

  const idToken = (body.idToken || "").trim();
  if (!idToken) {
    return NextResponse.json(
      { ok: false, error: "Missing idToken." },
      { status: 400 }
    );
  }

  try {
    const adminAuth = getAdminAuth();
    const decoded = await adminAuth.verifyIdToken(idToken);

    let cookieValue = idToken;
    let maxAgeSeconds = 60 * 60; // 1 hour fallback if createSessionCookie unavailable

    try {
      cookieValue = await adminAuth.createSessionCookie(idToken, {
        expiresIn: FIVE_DAYS_MS,
      });
      maxAgeSeconds = Math.floor(FIVE_DAYS_MS / 1000);
    } catch {
      // Fallback to verified idToken cookie when IAM lacks session-cookie permission
    }

    const res = NextResponse.json({
      ok: true,
      user: {
        id: decoded.uid,
        email: decoded.email ?? null,
        emailVerified: Boolean(decoded.email_verified),
      },
    });

    res.cookies.set(FIREBASE_SESSION_COOKIE, cookieValue, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: maxAgeSeconds,
    });

    return res;
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Could not verify Firebase ID token.",
      },
      { status: 401 }
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(FIREBASE_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
