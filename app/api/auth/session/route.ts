import { NextResponse, type NextRequest } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import {
  FIREBASE_SESSION_COOKIE,
  getAdminAuth,
  getSafeAdminDb,
  isAdminEmail,
} from "@/lib/firebase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FIVE_DAYS_MS = 1000 * 60 * 60 * 24 * 5;

function sanitizeHandle(email: string | undefined, uid: string): string {
  const prefix = (email || "").split("@")[0] || "";
  const cleaned = prefix
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 28);
  return cleaned || `member_${uid.slice(0, 8)}`;
}

/**
 * Creates a default `profiles/{uid}` document ONLY if it does not yet exist.
 * Uses Firestore `.create()` so existing profiles and roles are NEVER overwritten.
 */
async function ensureMemberProfileExists(decoded: {
  uid: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
}): Promise<boolean> {
  const { db } = getSafeAdminDb();
  if (!db) return false;
  try {
    const profileRef = db.collection("profiles").doc(decoded.uid);
    const snap = await profileRef.get();
    if (snap.exists) return false;

    const nowTs = Timestamp.now();
    const displayName =
      (typeof decoded.name === "string" && decoded.name.trim().slice(0, 80)) ||
      (decoded.email ? decoded.email.split("@")[0].slice(0, 80) : "Sangat Member");
    const username = sanitizeHandle(decoded.email, decoded.uid);
    const initialRole =
      decoded.email_verified && isAdminEmail(decoded.email) ? "founder" : "member";

    await profileRef.create({
      id: decoded.uid,
      username,
      display_name: displayName,
      bio: "",
      role: initialRole,
      avatar_url: null,
      onboarding_completed: false,
      created_at: nowTs,
      updated_at: nowTs,
    });

    await db
      .collection("usernames")
      .doc(username)
      .create({
        username,
        user_id: decoded.uid,
        profile_ref: profileRef,
      })
      .catch(() => {
        // Ignore if username is already taken by another member
      });

    return true;
  } catch {
    // Non-fatal (e.g., concurrent create ALREADY_EXISTS)
    return false;
  }
}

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
    const profileCreated = await ensureMemberProfileExists(decoded);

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
      profileCreated,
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
