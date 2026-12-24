import { cookies, headers } from "next/headers";
import { isVisitorPreviewRequest } from "@/lib/visitor-preview";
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

  const isLocalEmulator =
    !isRunningOnAppHostingOrGcp() &&
    Boolean(
      process.env.FIRESTORE_EMULATOR_HOST ||
        process.env.FIREBASE_AUTH_EMULATOR_HOST
    );

  if (isLocalEmulator && !explicitCreds) {
    options.projectId =
      projectId && !projectId.startsWith("REPLACE_WITH_")
        ? projectId
        : "demo-learnsikhi";
    return initializeApp(options);
  }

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
    // The raw error can contain project ids / config detail. Log it for
    // operators, but hand callers a generic message that is safe to relay to
    // browsers (many routes return `error` straight to the client).
    console.error(
      "[firebase-admin] Firestore initialization failed:",
      err instanceof Error ? err.message : err
    );
    return {
      db: null,
      error: "Service temporarily unavailable. Please try again shortly.",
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
/* Founder identity                                                            */
/*                                                                             */
/* SECURITY: the legacy shared-password "admin token" (HMAC token minted from  */
/* FOUNDER_ADMIN_PASSWORD + ADMIN_SIGNING_SECRET) has been RETIRED. Founder    */
/* authority now comes only from a verified Firebase Authentication identity   */
/* (verified email + isAdminEmail). Do not reintroduce shared-secret admin     */
/* tokens; they cannot be revoked per-user, have no MFA and no audit trail.    */
/* -------------------------------------------------------------------------- */

/**
 * HMAC secret for server-issued, scoped automation-draft credentials
 * (see lib/automation-store.ts). It no longer mints Founder sessions.
 */
export function getAdminSigningSecret(): string {
  return (process.env.ADMIN_SIGNING_SECRET || "").trim();
}

export function isAdminEmail(email?: string | null): boolean {
  const clean = (email || "").trim().toLowerCase();
  if (!clean) return false;
  // When FOUNDER_ADMIN_EMAIL is explicitly configured in secure environment config,
  // it is the sole authoritative list so Founder identities can be deliberately
  // changed or revoked without leaving a permanent hardcoded identity.
  // Server-only setting. A NEXT_PUBLIC_ variable would be copied into the browser bundle.
  const rawConfigured = (process.env.FOUNDER_ADMIN_EMAIL || "").trim();
  const effectiveList = rawConfigured
    ? rawConfigured
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    : ["satvinder612singh@gmail.com", "student1313@learnsikhi.com"];
  return effectiveList.includes(clean);
}

export interface VerifiedSessionUser {
  id: string;
  email: string | null;
  emailVerified: boolean;
}

/**
 * True when the request can change server state. Cookie sessions and ID tokens
 * for such requests are checked against Firebase Auth revocation (disabled
 * account, revoked refresh tokens, "sign out everywhere") so a stolen or stale
 * session cannot keep mutating data. Read-only requests skip the extra Auth
 * round-trip to keep public page loads cheap.
 */
function isStateChangingRequest(req?: Request): boolean {
  if (!req) return false;
  const method = (req.method || "GET").toUpperCase();
  return !(method === "GET" || method === "HEAD" || method === "OPTIONS");
}

/**
 * Verifies the Firebase session from either an Authorization: Bearer <idToken> header
 * or the HTTP-only `__session` cookie.
 *
 * Revocation is enforced (fail closed) for every state-changing request and for
 * every `bearerOnly` caller. If the revocation lookup itself fails the
 * credential is rejected rather than trusted.
 */
export async function getCurrentUser(
  req?: Request,
  bearerOnly = false
): Promise<VerifiedSessionUser | null> {
  try {
    // Requests from a phone/tablet visitor preview frame are answered as a signed-out visitor, whatever cookie or
    // token they carry. This can only remove access (see lib/visitor-preview.ts).
    if (isVisitorPreviewRequest(req ? req.headers : await headers().catch(() => null))) return null;
    const adminAuth = getAdminAuth();
    const checkRevoked = bearerOnly || isStateChangingRequest(req);

    // 1. Check Authorization: Bearer <Firebase ID Token> if req was provided
    if (req) {
      const authHeader = req.headers.get("authorization") || "";
      if (authHeader.toLowerCase().startsWith("bearer ")) {
        const token = authHeader.slice(7).trim();
        if (token) {
          try {
            const decoded = await adminAuth.verifyIdToken(token, checkRevoked);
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
      const decoded = await adminAuth.verifySessionCookie(
        sessionCookie,
        checkRevoked
      );
      return {
        id: decoded.uid,
        email: decoded.email ?? null,
        emailVerified: Boolean(decoded.email_verified),
      };
    } catch {
      // Fallback: if __session holds a short-lived ID token
      try {
        const decoded = await adminAuth.verifyIdToken(
          sessionCookie,
          checkRevoked
        );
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
