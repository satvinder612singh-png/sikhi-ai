import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Exercises the REAL lib/firebase/admin.ts with the Firebase SDK replaced by
 * recorders, to prove (a) revocation is enforced on state-changing requests,
 * (b) the retired password/HMAC admin-token helpers are gone, and (c) init
 * errors are not relayed to callers.
 */
const calls = vi.hoisted(() => ({
  verifyIdToken: [] as Array<{ token: string; checkRevoked: unknown }>,
  verifySessionCookie: [] as Array<{ cookie: string; checkRevoked: unknown }>,
  revokedTokens: new Set<string>(),
  cookie: undefined as string | undefined,
  firestoreError: null as Error | null,
}));

vi.mock("firebase-admin/app", () => ({
  applicationDefault: () => ({}),
  cert: () => ({}),
  getApp: () => ({ name: "t" }),
  getApps: () => [{ name: "t" }],
  initializeApp: () => ({ name: "t" }),
}));
vi.mock("firebase-admin/auth", () => ({
  getAuth: () => ({
    verifyIdToken: async (token: string, checkRevoked?: boolean) => {
      calls.verifyIdToken.push({ token, checkRevoked });
      if (checkRevoked && calls.revokedTokens.has(token)) throw new Error("auth/id-token-revoked");
      if (!token.startsWith("good-")) throw new Error("auth/argument-error");
      return { uid: "u1", email: "member@example.test", email_verified: true };
    },
    verifySessionCookie: async (cookie: string, checkRevoked?: boolean) => {
      calls.verifySessionCookie.push({ cookie, checkRevoked });
      if (checkRevoked && calls.revokedTokens.has(cookie)) throw new Error("auth/session-cookie-revoked");
      if (!cookie.startsWith("good-")) throw new Error("auth/argument-error");
      return { uid: "u1", email: "member@example.test", email_verified: true };
    },
  }),
}));
vi.mock("firebase-admin/firestore", () => ({
  Timestamp: class { static now() { return {}; } },
  getFirestore: () => {
    if (calls.firestoreError) throw calls.firestoreError;
    return { settings() {} };
  },
}));
vi.mock("firebase-admin/storage", () => ({ getStorage: () => ({}) }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (n: string) => (n === "__session" && calls.cookie ? { value: calls.cookie } : undefined) }),
}));

import * as admin from "@/lib/firebase/admin";

const req = (method: string, headers: Record<string, string> = {}) => new Request("https://site.test/api/x", { method, headers });

beforeEach(() => {
  calls.verifyIdToken.length = 0;
  calls.verifySessionCookie.length = 0;
  calls.revokedTokens.clear();
  calls.cookie = undefined;
  calls.firestoreError = null;
});

describe("S9 — session revocation", () => {
  it("state-changing requests check Bearer ID-token revocation", async () => {
    for (const m of ["POST", "PATCH", "PUT", "DELETE"]) {
      calls.verifyIdToken.length = 0;
      await admin.getCurrentUser(req(m, { authorization: "Bearer good-1" }));
      expect(calls.verifyIdToken[0]).toEqual({ token: "good-1", checkRevoked: true });
    }
  });

  it("read-only requests skip the extra Auth round-trip (keeps public pages cheap)", async () => {
    await admin.getCurrentUser(req("GET", { authorization: "Bearer good-1" }));
    expect(calls.verifyIdToken[0].checkRevoked).toBe(false);
  });

  it("a revoked ID token cannot mutate (POST) …", async () => {
    calls.revokedTokens.add("good-revoked");
    expect(await admin.getCurrentUser(req("POST", { authorization: "Bearer good-revoked" }))).toBeNull();
  });

  it("… state-changing requests verify the session cookie WITH revocation", async () => {
    calls.cookie = "good-cookie";
    const u = await admin.getCurrentUser(req("POST"));
    expect(u?.id).toBe("u1");
    expect(calls.verifySessionCookie[0]).toEqual({ cookie: "good-cookie", checkRevoked: true });
  });

  it("a revoked session cookie (e.g. 'sign out everywhere', disabled account) is rejected on writes", async () => {
    calls.cookie = "good-stolen";
    calls.revokedTokens.add("good-stolen");
    expect(await admin.getCurrentUser(req("DELETE"))).toBeNull();
    expect(await admin.getCurrentUser(req("PATCH"))).toBeNull();
  });

  it("the same cookie still works for plain reads without a revocation lookup", async () => {
    calls.cookie = "good-cookie";
    const u = await admin.getCurrentUser(req("GET"));
    expect(u?.id).toBe("u1");
    expect(calls.verifySessionCookie[0].checkRevoked).toBe(false);
  });

  it("bearerOnly callers always check revocation and ignore cookies", async () => {
    calls.cookie = "good-cookie";
    expect(await admin.getCurrentUser(req("GET"), true)).toBeNull();
    await admin.getCurrentUser(req("GET", { authorization: "Bearer good-1" }), true);
    expect(calls.verifyIdToken.at(-1)).toEqual({ token: "good-1", checkRevoked: true });
  });

  it("an unrecognised bearer value is not treated as an admin credential", async () => {
    expect(await admin.getCurrentUser(req("POST", { authorization: "Bearer payload.signature" }))).toBeNull();
  });
});

describe("S1/S2 — shared-password Founder authentication is gone", () => {
  it.each(["signAdminToken", "verifyAdminToken", "verifyFounderAdminPassword", "verifyFounderAdminHeader", "getFounderAdminPassword"])(
    "%s is no longer exported",
    (name) => {
      expect((admin as Record<string, unknown>)[name]).toBeUndefined();
    }
  );

  it("Founder status requires a verified email on a Firebase identity", async () => {
    expect(admin.isAdminEmail("someone@example.test")).toBe(false);
    expect(admin.isAdminEmail("")).toBe(false);
  });

  it("FOUNDER_ADMIN_EMAIL, when set, is the sole authority (no hard-coded identities)", () => {
    process.env.FOUNDER_ADMIN_EMAIL = "only-me@example.test";
    try {
      expect(admin.isAdminEmail("only-me@example.test")).toBe(true);
      expect(admin.isAdminEmail("satvinder612singh@gmail.com")).toBe(false);
    } finally {
      delete process.env.FOUNDER_ADMIN_EMAIL;
    }
  });
});

describe("S11 — init failures are not disclosed", () => {
  it("getSafeAdminDb returns a generic message and logs the detail server-side", () => {
    calls.firestoreError = new Error("Failed to parse project my-prod-project-123 credentials at /secrets/key.json");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const out = admin.getSafeAdminDb();
    expect(out.db).toBeNull();
    expect(out.error).not.toMatch(/my-prod-project|secrets|credentials/i);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});
