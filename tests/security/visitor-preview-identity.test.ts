import { describe, expect, it, vi } from "vitest";

// The REAL identity check (not the test double used elsewhere). With the visitor-preview header it must answer
// "signed out" before even looking at the token or cookie. It never grants anything.
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
const verifyIdToken = vi.fn(async () => ({ uid: "f1", email: "founder@example.test", email_verified: true }));
vi.mock("firebase-admin/auth", () => ({ getAuth: () => ({ verifyIdToken, verifySessionCookie: verifyIdToken }) }));

import { getCurrentUser, getVerifiedUserWithRole } from "@/lib/firebase/admin";
import { VISITOR_PREVIEW_HEADER, isVisitorPreviewRequest } from "@/lib/visitor-preview";

describe("visitor preview header on the server", () => {
  it("a request from the preview frame is treated as signed out, even with a valid token", async () => {
    const req = new Request("https://site.test/api/x", { headers: { authorization: "Bearer real-founder-token", [VISITOR_PREVIEW_HEADER]: "1" } });
    expect(await getCurrentUser(req)).toBeNull();
    expect(verifyIdToken).not.toHaveBeenCalled();
  });
  it("a page loaded inside a frame (navigation, redirect or reload) is treated as signed out, even with a valid token", async () => {
    verifyIdToken.mockClear();
    const req = new Request("https://site.test/p/hidden", { headers: { authorization: "Bearer real-founder-token", "sec-fetch-dest": "iframe" } });
    expect(await getCurrentUser(req)).toBeNull();
    expect(verifyIdToken).not.toHaveBeenCalled();
    expect(isVisitorPreviewRequest(new Headers({ "sec-fetch-dest": "IFRAME" }))).toBe(true);
    expect(isVisitorPreviewRequest(new Headers({ "sec-fetch-dest": "document" }))).toBe(false);
    expect(isVisitorPreviewRequest(new Headers({ "sec-fetch-dest": "empty" }))).toBe(false);
  });
  it("the role check used by editor previews and every API never falls back to Founder rights inside a frame", async () => {
    verifyIdToken.mockClear();
    for (const h of [{ "sec-fetch-dest": "iframe" }, { [VISITOR_PREVIEW_HEADER]: "1" }] as Record<string, string>[]) {
      const auth = await getVerifiedUserWithRole(new Request("https://site.test/p/hidden", { headers: { authorization: "Bearer real-founder-token", ...h } }));
      expect(auth.user).toBeNull();
      expect(auth.isAdmin).toBe(false);
      expect(auth.isPageEditor).toBe(false);
    }
    expect(verifyIdToken).not.toHaveBeenCalled();
  });
  it("only the exact value counts, and its absence changes nothing", () => {
    expect(isVisitorPreviewRequest(new Headers({ [VISITOR_PREVIEW_HEADER]: "1" }))).toBe(true);
    expect(isVisitorPreviewRequest(new Headers({ [VISITOR_PREVIEW_HEADER]: "0" }))).toBe(false);
    expect(isVisitorPreviewRequest(new Headers())).toBe(false);
    expect(isVisitorPreviewRequest(null)).toBe(false);
  });
});
