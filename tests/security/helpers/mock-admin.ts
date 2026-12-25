/**
 * Shared test doubles for `@/lib/firebase/admin` (synthetic identities only).
 * Route handlers are imported for real; only the Firebase boundary is faked.
 */
import crypto from "node:crypto";
import { FakeBucket, FakeFirestore } from "./fake-firestore";

export interface TestSession {
  uid: string;
  email: string;
  emailVerified?: boolean;
  /** Sangat role stored on profiles/{uid}. */
  role?: "member" | "scholar" | "sevadar" | "page_editor" | "verified_organizer";
  restricted?: boolean;
  /** True when the credential arrived as the __session cookie (not a Bearer token). */
  viaCookie?: boolean;
}

export const FOUNDER_EMAIL = "founder@example.test";

export const state: {
  session: TestSession | null;
  db: FakeFirestore;
  bucket: FakeBucket;
  moderationLogs: Array<Record<string, unknown>>;
  /** Records what the auth layer was asked (e.g. checkRevoked), for assertions. */
  authCalls: Array<{ method: string; bearerOnly: boolean }>;
} = {
  session: null,
  db: new FakeFirestore(),
  bucket: new FakeBucket(),
  moderationLogs: [],
  authCalls: [],
};

export function resetState() {
  state.session = null;
  state.db = new FakeFirestore();
  state.bucket = new FakeBucket();
  state.moderationLogs = [];
  state.authCalls = [];
}

export function signInAs(session: TestSession | null) {
  state.session = session ? { emailVerified: true, role: "member", ...session } : null;
}

function isAdminEmail(email?: string | null) {
  return (email || "").trim().toLowerCase() === FOUNDER_EMAIL;
}

function resolveUser(req: Request | undefined, bearerOnly: boolean) {
  state.authCalls.push({ method: req?.method || "GET", bearerOnly });
  const s = state.session;
  if (!s) return null;
  if (bearerOnly && s.viaCookie) return null;
  return { id: s.uid, email: s.email, emailVerified: Boolean(s.emailVerified) };
}

/**
 * LEGACY behaviour shims. The fixed code no longer imports these; they exist
 * only so the same tests can be replayed against the ORIGINAL (pre-fix) code to
 * prove they fail there for the right reason (behaviour, not a missing mock).
 */
function legacyVerifyAdminToken(token: string): string | null {
  const secret = process.env.ADMIN_SIGNING_SECRET || "";
  const parts = (token || "").split(".");
  if (!secret || parts.length !== 2) return null;
  const expected = crypto.createHmac("sha256", secret).update(parts[0]).digest("base64url");
  if (expected !== parts[1]) return null;
  try {
    const d = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as { email?: string; exp?: number };
    return d.exp && d.exp > Date.now() && isAdminEmail(d.email) ? String(d.email).toLowerCase() : null;
  } catch {
    return null;
  }
}
function legacyHeaderToken(req: Request): string {
  const auth = req.headers.get("authorization") || "";
  return auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : (req.headers.get("x-admin-token") || "").trim();
}

/** The factory handed to `vi.mock("@/lib/firebase/admin", ...)`. */
export function adminModuleFactory() {
  return {
    FIREBASE_SESSION_COOKIE: "__session",
    isAdminEmail,
    getSafeAdminDb: () => ({ db: state.db, error: null }),
    getAdminDb: () => state.db,
    getAdminStorage: () => ({ bucket: () => state.bucket }),
    getFirebaseAdminApp: () => ({}),
    verifyAdminToken: legacyVerifyAdminToken,
    verifyFounderAdminHeader: (req: Request) => Boolean(legacyVerifyAdminToken(legacyHeaderToken(req))),
    verifyFounderAdminPassword: (p: string) => p === process.env.FOUNDER_ADMIN_PASSWORD,
    signAdminToken: (email: string) => {
      const secret = process.env.ADMIN_SIGNING_SECRET || "";
      const payload = Buffer.from(JSON.stringify({ email, exp: Date.now() + 3_600_000 })).toString("base64url");
      return `${payload}.${crypto.createHmac("sha256", secret).update(payload).digest("base64url")}`;
    },
    getAdminSigningSecret: () => "test-signing-secret",
    serializeTimestamp: (v: unknown, fallback = new Date().toISOString()) => {
      const seconds = (v as { _seconds?: number } | null)?._seconds;
      if (typeof seconds === "number") return new Date(seconds * 1000 + ((v as { _nanoseconds?: number })._nanoseconds ?? 0) / 1e6).toISOString();
      return typeof v === "string" ? v : fallback;
    },
    writeServerModerationLog: async (entry: Record<string, unknown>) => {
      state.moderationLogs.push(entry);
    },
    getCurrentUser: async (req?: Request, bearerOnly = false) => resolveUser(req, bearerOnly),
    getVerifiedSessionUser: async (req?: Request, bearerOnly = false) => {
      const user = resolveUser(req, bearerOnly);
      return { user, isAdmin: Boolean(user?.emailVerified && isAdminEmail(user.email)) };
    },
    getVerifiedUserWithRole: async (req?: Request, bearerOnly = false) => {
      const user = resolveUser(req, bearerOnly);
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
      const isAdmin = Boolean(user.emailVerified && isAdminEmail(user.email));
      const role = isAdmin ? "founder" : state.session?.role || "member";
      const isRestricted = Boolean(state.session?.restricted);
      const isSevadar = !isRestricted && (role === "founder" || role === "sevadar");
      const isScholar = !isRestricted && role === "scholar";
      const isPageEditor = !isRestricted && role === "page_editor";
      return {
        user,
        role,
        isAdmin,
        isModerator: isAdmin || isSevadar,
        isScholar,
        canReviewEditorial: isAdmin || isScholar || isSevadar,
        isPageEditor,
        canManageFlyers: isAdmin || isSevadar || isPageEditor,
        isRestricted,
      };
    },
  };
}

/** Common no-op doubles for cache invalidation + moderation guard. */
export const publicContentCacheFactory = () => ({
  addCacheEpochBumpToBatch: () => {},
  clearLocalPublicContentCache: () => {},
  invalidatePublicContentCache: async () => {},
  getEpochValidatedPublicCache: async () => ({ hit: null, epoch: "0" }),
  setEpochValidatedPublicCache: () => {},
});

export function jsonRequest(
  url: string,
  init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}
): Request {
  return new Request(url, {
    method: init.method || "POST",
    headers: { "content-type": "application/json", ...(init.headers || {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}
