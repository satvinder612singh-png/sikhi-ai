import crypto from "node:crypto";
import { cookies } from "next/headers";
import {
  applicationDefault,
  cert,
  getApp,
  getApps,
  initializeApp,
  type App,
  type AppOptions,
} from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import {
  getFirestore,
  Timestamp,
  type Firestore,
} from "firebase-admin/firestore";
import { getStorage, type Storage } from "firebase-admin/storage";

/**
 * Server-only Firebase Admin SDK initializer + Auth/Admin Session Helpers.
 * NEVER import this module in any "use client" component.
 *
 * Credential resolution order:
 * 1. In production on Firebase App Hosting / Cloud Run (K_SERVICE / FIREBASE_CONFIG /
 *    GCLOUD_PROJECT), uses Application Default Credentials via applicationDefault().
 * 2. For local development (.env.local), falls back to explicit service account
 *    credentials (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY).
 * 3. Finally falls back to applicationDefault() (e.g. GOOGLE_APPLICATION_CREDENTIALS).
 */

export const FIREBASE_SESSION_COOKIE = "__session";

let firestoreSettingsApplied = false;

function getExplicitServiceAccount() {
  const projectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    ""
  ).trim();
  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || "").trim();
  const rawPrivateKey = (process.env.FIREBASE_PRIVATE_KEY || "").trim();
  const privateKey = rawPrivateKey.replace(/\\n/g, "\n");

  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey };
  }
  return null;
}

function isRunningOnAppHostingOrGcp(): boolean {
  return Boolean(
    process.env.K_SERVICE ||
      process.env.FIREBASE_APP_HOSTING ||
      process.env.FIREBASE_CONFIG ||
      process.env.GCLOUD_PROJECT
  );
}

export function getFirebaseAdminApp(): App {
  if (typeof window !== "undefined") {
    throw new Error(
      "lib/firebase/admin.ts is server-only and cannot be imported in client components."
    );
  }

  if (getApps().length > 0) {
    return getApp();
  }

  const projectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    undefined
  )?.trim();

  const storageBucket = (
    process.env.FIREBASE_STORAGE_BUCKET ||
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
    undefined
  )?.trim();

  const explicitCreds = getExplicitServiceAccount();
  const useAdc =
    isRunningOnAppHostingOrGcp() ||
    (process.env.NODE_ENV === "production" && !explicitCreds);

  const options: AppOptions = {
    ...(projectId && !projectId.startsWith("REPLACE_WITH_")
      ? { projectId }
      : {}),
    ...(storageBucket && !storageBucket.startsWith("REPLACE_WITH_")
      ? { storageBucket }
      : {}),
  };

  if (useAdc) {
    options.credential = applicationDefault();
  } else if (explicitCreds) {
    options.credential = cert({
      projectId: explicitCreds.projectId,
      clientEmail: explicitCreds.clientEmail,
      privateKey: explicitCreds.privateKey,
    });
    options.projectId = explicitCreds.projectId;
  } else {
    options.credential = applicationDefault();
  }

  return initializeApp(options);
}

export function getAdminAuth(): Auth {
  return getAuth(getFirebaseAdminApp());
}

export function getAdminDb(): Firestore {
  const db = getFirestore(getFirebaseAdminApp());
  if (!firestoreSettingsApplied) {
    try {
      db.settings({ ignoreUndefinedProperties: true });
    } catch {
      // Firestore settings may already be locked on hot reload
    }
    firestoreSettingsApplied = true;
  }
  return db;
}

export function getAdminStorage(): Storage {
  return getStorage(getFirebaseAdminApp());
}

export function getFirebaseAdmin(): {
  app: App;
  auth: Auth;
  db: Firestore;
  storage: Storage;
} {
  const app = getFirebaseAdminApp();
  return {
    app,
    auth: getAuth(app),
    db: getAdminDb(),
    storage: getStorage(app),
  };
}

/**
 * Safely returns Admin Firestore or null + error message if initialization fails.
 */
export function getSafeAdminDb():
  | { db: Firestore; error: null }
  | { db: null; error: string } {
  try {
    return { db: getAdminDb(), error: null };
  } catch (err) {
    return {
      db: null,
      error:
        err instanceof Error
          ? err.message
          : "Firebase Admin Firestore could not be initialized.",
    };
  }
}

export function serializeTimestamp(
  value: unknown,
  fallback = new Date().toISOString()
): string {
  if (!value) return fallback;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === "object" && value !== null && "toDate" in value) {
    try {
      return (value as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return fallback;
    }
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  return fallback;
}

/* -------------------------------------------------------------------------- */
/* Admin Session Signing (ADMIN_SIGNING_SECRET & FOUNDER_ADMIN_PASSWORD)      */
/* -------------------------------------------------------------------------- */
export function getAdminSigningSecret(): string {
  return (process.env.ADMIN_SIGNING_SECRET || "").trim();
}

export function getFounderAdminPassword(): string {
  return (process.env.FOUNDER_ADMIN_PASSWORD || "").trim();
}

export function verifyFounderAdminPassword(provided: string): boolean {
  const expected = getFounderAdminPassword();
  const cleanProvided = provided.trim();
  if (!expected || !cleanProvided) return false;
  const a = Buffer.from(cleanProvided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function signAdminToken(email: string): string | null {
  const secret = getAdminSigningSecret();
  if (!secret || !isAdminEmail(email)) return null;
  const payload = Buffer.from(
    JSON.stringify({
      email: email.toLowerCase(),
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
    })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyAdminToken(token: string): string | null {
  const secret = getAdminSigningSecret();
  if (!secret || !token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { email?: string; exp?: number };
    if (!decoded.exp || decoded.exp < Date.now()) return null;
    if (!decoded.email || !isAdminEmail(decoded.email)) return null;
    return decoded.email.toLowerCase();
  } catch {
    return null;
  }
}

export function isAdminEmail(email?: string | null): boolean {
  const clean = (email || "").trim().toLowerCase();
  if (!clean) return false;
  // When FOUNDER_ADMIN_EMAIL is explicitly configured in secure environment config,
  // it is the sole authoritative list so Founder identities can be deliberately
  // changed or revoked without leaving a permanent hardcoded identity.
  const rawConfigured = (
    process.env.FOUNDER_ADMIN_EMAIL ||
    process.env.NEXT_PUBLIC_FOUNDER_ADMIN_EMAIL ||
    ""
  ).trim();
  const effectiveList = rawConfigured
    ? rawConfigured
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    : ["satvinder612singh@gmail.com", "student1313@learnsikhi.com"];
  return effectiveList.includes(clean);
}

export function verifyFounderAdminHeader(req: Request): boolean {
  const authHeader = req.headers.get("authorization") || "";
  const xToken = (req.headers.get("x-admin-token") || "").trim();
  const bearer = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : xToken;
  if (!bearer) return false;
  const verifiedEmail = verifyAdminToken(bearer);
  return Boolean(verifiedEmail && isAdminEmail(verifiedEmail));
}

export interface VerifiedSessionUser {
  id: string;
  email: string | null;
  emailVerified: boolean;
}

/**
 * Verifies the Firebase session from either an Authorization: Bearer <idToken> header
 * or the HTTP-only `__session` cookie.
 */
export async function getCurrentUser(
  req?: Request,
  bearerOnly = false
): Promise<VerifiedSessionUser | null> {
  try {
    const adminAuth = getAdminAuth();

    // 1. Check Authorization: Bearer <Firebase ID Token> if req was provided
    if (req) {
      const authHeader = req.headers.get("authorization") || "";
      if (authHeader.toLowerCase().startsWith("bearer ")) {
        const token = authHeader.slice(7).trim();
        if (token && !verifyAdminToken(token)) {
          try {
            const decoded = await adminAuth.verifyIdToken(token, bearerOnly);
            return {
              id: decoded.uid,
              email: decoded.email ?? null,
              emailVerified: Boolean(decoded.email_verified),
            };
          } catch {
            // Fall through to cookie verification
          }
        }
      }
    }

    if (bearerOnly) return null;

    // 2. Check __session HTTP-only cookie
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get(FIREBASE_SESSION_COOKIE)?.value?.trim();
    if (!sessionCookie) return null;

    try {
      const decoded = await adminAuth.verifySessionCookie(sessionCookie, false);
      return {
        id: decoded.uid,
        email: decoded.email ?? null,
        emailVerified: Boolean(decoded.email_verified),
      };
    } catch {
      // Fallback: if __session holds a short-lived ID token
      try {
        const decoded = await adminAuth.verifyIdToken(sessionCookie);
        return {
          id: decoded.uid,
          email: decoded.email ?? null,
          emailVerified: Boolean(decoded.email_verified),
        };
      } catch {
        return null;
      }
    }
  } catch {
    return null;
  }
}

export async function getVerifiedSessionUser(req?: Request, bearerOnly = false): Promise<{
  user: VerifiedSessionUser | null;
  isAdmin: boolean;
}> {
  const user = await getCurrentUser(req, bearerOnly).catch(() => null);
  if (!user) {
    return { user: null, isAdmin: false };
  }
  return {
    user,
    isAdmin: Boolean(user.emailVerified && isAdminEmail(user.email)),
  };
}

export type ServerSangatRole =
  | "founder"
  | "sevadar"
  | "page_editor"
  | "verified_organizer"
  | "scholar"
  | "member";

export interface VerifiedUserWithRole {
  user: VerifiedSessionUser | null;
  role: ServerSangatRole;
  isAdmin: boolean;
  isModerator: boolean;
  isScholar: boolean;
  canReviewEditorial: boolean;
  isPageEditor: boolean;
  canManageFlyers: boolean;
  isRestricted: boolean;
}

function normalizeServerRole(raw: unknown): ServerSangatRole {
  const clean = String(raw || "").trim().toLowerCase();
  if (
    clean === "founder" ||
    clean === "sevadar" ||
    clean === "page_editor" ||
    clean === "verified_organizer" ||
    clean === "scholar"
  ) {
    return clean;
  }
  return "member";
}

/**
 * Verifies Firebase Auth AND reads the authoritative `profiles/{uid}` role &
 * sanction state from Firestore via the Admin SDK.
 */
export async function getVerifiedUserWithRole(
  req?: Request,
  bearerOnly = false
): Promise<VerifiedUserWithRole> {
  const { user, isAdmin } = await getVerifiedSessionUser(req, bearerOnly);
  if (!user) {
    return {
      user: null,
      role: "member",
      isAdmin: false,
      isModerator: false,
      isScholar: false,
      canReviewEditorial: false,
      isPageEditor: false,
      canManageFlyers: false,
      isRestricted: false,
    };
  }

  let profileRole: ServerSangatRole = isAdmin ? "founder" : "member";
  let isRestricted = false;

  const { db } = getSafeAdminDb();
  if (db) {
    try {
      const snap = await db.collection("profiles").doc(user.id).get();
      if (snap.exists) {
        const data = (snap.data() || {}) as Record<string, unknown>;
        if (!isAdmin) {
          profileRole = normalizeServerRole(data.role);
        }
        const banned = data.is_banned === true;
        let muted = false;
        if (data.muted_until) {
          const mutedIso = serializeTimestamp(data.muted_until, "");
          const mutedMs = mutedIso ? Date.parse(mutedIso) : NaN;
          if (Number.isFinite(mutedMs) && mutedMs > Date.now()) {
            muted = true;
          }
        }
        isRestricted = banned || muted;
      }
    } catch {
      // Fail closed to member role if Firestore is unreachable
      if (bearerOnly) isRestricted = true;
    }
  }

  const isSevadar =
    !isRestricted && (profileRole === "founder" || profileRole === "sevadar");
  const isScholar = !isRestricted && profileRole === "scholar";
  const isPageEditor = !isRestricted && profileRole === "page_editor";
  const canManageFlyers =
    isAdmin ||
    isSevadar ||
    isPageEditor ||
    (!isRestricted && profileRole === "verified_organizer");

  return {
    user,
    role: isAdmin ? "founder" : profileRole,
    isAdmin,
    isModerator: isAdmin || isSevadar,
    isScholar,
    canReviewEditorial: isAdmin || isScholar || isSevadar,
    isPageEditor,
    canManageFlyers,
    isRestricted,
  };
}

export interface ServerModerationLogInput {
  action: string;
  targetType: string;
  targetId: string;
  reason: string;
  moderatorUid: string;
  moderatorName: string;
  moderatorRole: ServerSangatRole;
  reversible?: boolean;
}

/**
 * Writes an immutable append-only audit log entry into `moderation_logs`.
 * Never throws so primary workflows are not disrupted by secondary logging errors.
 */
export async function writeServerModerationLog(
  entry: ServerModerationLogInput
): Promise<void> {
  const { db } = getSafeAdminDb();
  if (!db) return;
  try {
    const id = `log_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 8)}`;
    await db
      .collection("moderation_logs")
      .doc(id)
      .create({
        id,
        action: entry.action.slice(0, 80),
        target_type: entry.targetType.slice(0, 60),
        target_id: entry.targetId.slice(0, 160),
        reason: entry.reason.slice(0, 500),
        moderator_uid: entry.moderatorUid.slice(0, 128),
        moderator_name: entry.moderatorName.slice(0, 100),
        moderator_role: entry.moderatorRole,
        reversible: entry.reversible !== false,
        created_at: Timestamp.now(),
      });
  } catch {
    // Non-fatal audit logging failure
  }
}
