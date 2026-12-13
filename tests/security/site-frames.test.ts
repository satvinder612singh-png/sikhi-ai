import crypto from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, jsonRequest, resetState, signInAs, state } from "./helpers/mock-admin";
import { _resetRateLimitBucketsForTests } from "@/lib/rate-limit";

vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { GET, POST } from "@/app/api/site-frames/route";

const STATE_PATH = "site_state/learnsikhi_global_site_frames_v1";
const URL_ = "https://site.test/api/site-frames";

function seedState(value: Record<string, unknown> = {}) {
  state.db.seed(STATE_PATH, {
    key: "learnsikhi_global_site_frames_v1",
    value: {
      pendingSubmissions: [
        { id: "sub-1", type: "post", title: "Private queued item", url: "https://example.org/a", submittedBy: "Someone", createdAt: "2026-01-01T00:00:00Z" },
      ],
      customPosts: { links: [{ id: "keep-me", title: "Existing" }], blogs: [], pins: [] },
      securityConfig: { requireAdminApproval: true },
      ...value,
    },
  });
}

const stored = () => (state.db.read(STATE_PATH)?.value || {}) as Record<string, any>;

beforeEach(() => {
  resetState();
  _resetRateLimitBucketsForTests();
  seedState();
  process.env.FOUNDER_ADMIN_PASSWORD = "synthetic-test-password";
  process.env.ADMIN_SIGNING_SECRET = "synthetic-signing-secret";
});

describe("S4 — private data is not served to the public", () => {
  it("guest GET never receives the moderation queue", async () => {
    const res = await GET(new Request(URL_));
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.pendingSubmissions).toEqual([]);
    expect(JSON.stringify(body)).not.toContain("Private queued item");
    expect(JSON.stringify(body)).not.toContain("Someone");
  });

  it("Founder GET still sees the queue (legitimate admin function preserved)", async () => {
    signInAs({ uid: "f1", email: FOUNDER_EMAIL });
    const body = await (await GET(new Request(URL_))).json();
    expect(body.pendingSubmissions).toHaveLength(1);
  });

  it("a signed-in ordinary member does not see the queue either", async () => {
    signInAs({ uid: "m1", email: "member@example.test" });
    const body = await (await GET(new Request(URL_))).json();
    expect(body.pendingSubmissions).toEqual([]);
  });
});

describe("S4 — guests cannot mutate site state", () => {
  it.each([
    ["customPosts (previously unguarded)", { customPosts: { links: [{ id: "keep-me", title: "DEFACED" }] } }],
    ["frames", { frames: { k: { src: "x" } } }],
    ["deletedIds", { deletedIds: ["x"] }],
    ["securityConfig", { securityConfig: { requireAdminApproval: false } }],
    ["pendingSubmissions", { pendingSubmissions: [] }],
    ["heroBannerUrl", { heroBannerUrl: "https://evil.example/x.png" }],
  ])("guest POST %s → 401 and state unchanged", async (_label, body) => {
    const before = JSON.stringify(stored());
    const res = await POST(jsonRequest(URL_, { body }));
    expect(res.status).toBe(401);
    expect(JSON.stringify(stored())).toBe(before);
    expect(JSON.stringify(stored())).not.toContain("DEFACED");
  });

  it("a member (non-staff) cannot overwrite custom posts", async () => {
    signInAs({ uid: "m1", email: "member@example.test" });
    const res = await POST(jsonRequest(URL_, { body: { customPosts: { links: [{ id: "keep-me", title: "DEFACED" }] } } }));
    expect(res.status).toBe(401);
  });

  it("Page Editor can still edit layout/custom posts but never security settings", async () => {
    signInAs({ uid: "pe1", email: "editor@example.test", role: "page_editor" });
    const ok = await POST(jsonRequest(URL_, { body: { customPosts: { links: [{ id: "n1", title: "New link" }] } } }));
    expect(ok.status).toBe(200);
    expect(stored().customPosts.links.map((l: any) => l.id)).toContain("n1");
    const denied = await POST(jsonRequest(URL_, { body: { securityConfig: { requireAdminApproval: false } } }));
    expect(denied.status).toBe(403);
  });

  it("Founder can still save everything", async () => {
    signInAs({ uid: "f1", email: FOUNDER_EMAIL });
    const res = await POST(jsonRequest(URL_, { body: { securityConfig: { hideSubmitterIdentity: true } } }));
    expect(res.status).toBe(200);
    expect(stored().securityConfig.hideSubmitterIdentity).toBe(true);
  });
});

describe("S1/S2 — password Founder login is retired", () => {
  it.each(["admin_login", "verify_admin"])("%s returns 410 and never mints a token", async (action) => {
    const res = await POST(
      jsonRequest(URL_, {
        body: { action, email: FOUNDER_EMAIL, password: process.env.FOUNDER_ADMIN_PASSWORD, adminPassword: process.env.FOUNDER_ADMIN_PASSWORD },
      })
    );
    expect(res.status).toBe(410);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.adminToken).toBeUndefined();
    expect(body.signedToken).toBeUndefined();
  });

  it("a password in an ordinary mutating request no longer authenticates", async () => {
    const res = await POST(
      jsonRequest(URL_, {
        body: { email: FOUNDER_EMAIL, password: process.env.FOUNDER_ADMIN_PASSWORD, customPosts: { links: [{ id: "x", title: "pwned" }] } },
      })
    );
    expect(res.status).toBe(401);
  });

  it("a validly-signed legacy HMAC admin token (old format) is no longer accepted", async () => {
    const payload = Buffer.from(JSON.stringify({ email: FOUNDER_EMAIL, exp: Date.now() + 3_600_000 })).toString("base64url");
    const sig = crypto.createHmac("sha256", process.env.ADMIN_SIGNING_SECRET!).update(payload).digest("base64url");
    const token = `${payload}.${sig}`;
    for (const headers of [{ "x-admin-token": token }, { authorization: `Bearer ${token}` }] as Array<Record<string, string>>) {
      const res = await POST(jsonRequest(URL_, { headers, body: { customPosts: { links: [{ id: "x", title: "pwned" }] } } }));
      expect(res.status).toBe(401);
    }
    expect(JSON.stringify(stored())).not.toContain("pwned");
  });
});

describe("S4 — public submission endpoint hardening", () => {
  const submit = (submission: Record<string, unknown>, headers: Record<string, string> = {}) =>
    POST(jsonRequest(URL_, { headers, body: { action: "submit_for_approval", submission } }));

  it("accepts a good submission with a SERVER-generated id and does not echo the queue", async () => {
    const res = await submit({ id: "attacker-chosen", type: "post", title: "Hello", url: "https://example.org/x" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.submission.id).not.toBe("attacker-chosen");
    expect(body.submission.id.startsWith("sub-")).toBe(true);
    expect(JSON.stringify(body)).not.toContain("Private queued item");
    expect(stored().pendingSubmissions).toHaveLength(2);
  });

  it.each(["javascript:alert(1)", "data:text/html,<script>1</script>", "ftp://x.test/f", "not a url"])(
    "rejects unsafe link %j",
    async (url) => {
      const res = await submit({ type: "post", title: "T", url });
      expect(res.status).toBe(400);
      expect(stored().pendingSubmissions).toHaveLength(1);
    }
  );

  it("drops unsafe image URLs instead of storing them", async () => {
    const res = await submit({ type: "post", title: "T", url: "https://example.org/x", image: "javascript:alert(1)" });
    expect(res.status).toBe(200);
    expect(stored().pendingSubmissions[0].image).toBeUndefined();
  });

  it("caps field lengths", async () => {
    await submit({ type: "post", title: "T".repeat(5000), url: "https://example.org/x", description: "D".repeat(9000) });
    const entry = stored().pendingSubmissions[0];
    expect(entry.title.length).toBeLessThanOrEqual(200);
    expect(entry.description.length).toBeLessThanOrEqual(1000);
  });

  it("bounds the queue (flood protection)", async () => {
    seedState({
      pendingSubmissions: Array.from({ length: 100 }, (_, i) => ({ id: `s${i}`, type: "post", title: "t", url: "https://example.org", submittedBy: "x", createdAt: "2026-01-01T00:00:00Z" })),
    });
    const res = await submit({ type: "post", title: "One too many", url: "https://example.org/y" });
    expect(res.status).toBe(503);
    expect(stored().pendingSubmissions).toHaveLength(100);
  });

  it("rate-limits repeated anonymous submissions per client", async () => {
    const h = { "x-forwarded-for": "198.51.100.7" };
    const codes: number[] = [];
    for (let i = 0; i < 7; i += 1) {
      codes.push((await submit({ type: "post", title: `T${i}`, url: "https://example.org/x" }, h)).status);
    }
    expect(codes.slice(0, 5)).toEqual([200, 200, 200, 200, 200]);
    expect(codes.slice(5)).toEqual([429, 429]);
  });

  it("enforces requireSignInForSubmissions on the server (not only in the browser)", async () => {
    seedState({ securityConfig: { requireSignInForSubmissions: true, requireAdminApproval: true } });
    expect((await submit({ type: "post", title: "T", url: "https://example.org/x" })).status).toBe(401);
    signInAs({ uid: "m1", email: "member@example.test" });
    expect((await submit({ type: "post", title: "T", url: "https://example.org/x" })).status).toBe(200);
  });

  it("enforces requireEmailVerification on the server", async () => {
    seedState({ securityConfig: { requireEmailVerification: true, requireAdminApproval: true } });
    signInAs({ uid: "m1", email: "member@example.test", emailVerified: false });
    expect((await submit({ type: "post", title: "T", url: "https://example.org/x" })).status).toBe(403);
  });

  it("direct publish (Founder disabled approval) still works for guests but never leaks the queue", async () => {
    seedState({ securityConfig: { requireAdminApproval: false } });
    const res = await submit({ type: "kirtan", title: "Shabad", url: "https://example.org/a.mp3" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.publishedDirectly).toBe(true);
    expect(body.kirtanTracks).toHaveLength(1);
    expect(body.pendingSubmissions).toEqual([]);
  });
});

describe("S11 — errors do not leak internals", () => {
  it("malformed JSON gets a generic message", async () => {
    const res = await POST(new Request(URL_, { method: "POST", body: "{not json", headers: { "content-type": "application/json" } }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("Invalid request payload.");
    expect(JSON.stringify(body)).not.toMatch(/JSON|position|token/i);
  });
});
