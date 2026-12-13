import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, jsonRequest, resetState, signInAs, state } from "./helpers/mock-admin";
import { _resetRateLimitBucketsForTests } from "@/lib/rate-limit";

vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("./helpers/mock-admin")).publicContentCacheFactory());
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { GET, POST } from "@/app/api/site-frames/route";
import * as profilesRoute from "@/app/api/profiles/route";

const STATE_PATH = "site_state/learnsikhi_global_site_frames_v1";
const URL_ = "https://site.test/api/site-frames";
const stored = () => (state.db.read(STATE_PATH)?.value || {}) as Record<string, any>;

beforeEach(() => {
  resetState();
  _resetRateLimitBucketsForTests();
  state.db.seed(STATE_PATH, {
    key: "learnsikhi_global_site_frames_v1",
    value: {
      pendingSubmissions: [
        { id: "sub-1", type: "post", title: "Queued", url: "https://example.org/a", submittedBy: "Someone", createdAt: "2026-01-01T00:00:00Z" },
      ],
      securityConfig: { requireAdminApproval: true },
    },
  });
});

describe("site-frames — review queue is Founder-only", () => {
  it("a Page Editor cannot wipe, replace or inject into the queue", async () => {
    signInAs({ uid: "pe1", email: "editor@example.test", role: "page_editor" });
    for (const pendingSubmissions of [[], [{ id: "evil", type: "post", title: "x", url: "https://evil.example", submittedBy: "x", createdAt: "" }]]) {
      const res = await POST(jsonRequest(URL_, { body: { pendingSubmissions } }));
      expect(res.status).toBe(403);
    }
    expect(stored().pendingSubmissions.map((s: any) => s.id)).toEqual(["sub-1"]);
  });

  it("a Page Editor never sees the queue; the Founder can still approve/clear it", async () => {
    signInAs({ uid: "pe1", email: "editor@example.test", role: "page_editor" });
    expect((await (await GET(new Request(URL_))).json()).pendingSubmissions).toEqual([]);
    signInAs({ uid: "f1", email: FOUNDER_EMAIL });
    const res = await POST(jsonRequest(URL_, { body: { pendingSubmissions: [] } }));
    expect(res.status).toBe(200);
    expect(stored().pendingSubmissions).toEqual([]);
  });
});

describe("site-frames — settings and recording edits are validated", () => {
  beforeEach(() => signInAs({ uid: "f1", email: FOUNDER_EMAIL }));

  it("securityConfig keeps only known boolean flags", async () => {
    await POST(jsonRequest(URL_, { body: { securityConfig: { hideSubmitterIdentity: true, requireEmailVerification: "yes", secretToken: "abc", extra: { a: 1 } } } }));
    const cfg = stored().securityConfig;
    expect(cfg.hideSubmitterIdentity).toBe(true);
    expect(cfg.requireEmailVerification).not.toBe("yes");
    expect(typeof cfg.requireEmailVerification).not.toBe("string");
    expect(cfg).not.toHaveProperty("secretToken");
    expect(cfg).not.toHaveProperty("extra");
  });

  it("kirtanEdits drops unsafe URLs, unknown fields and bad keys", async () => {
    await POST(jsonRequest(URL_, {
      body: {
        kirtanEdits: {
          good_1: { title: "Asa Di Vaar", ragi: "Jatha", internalNote: "x" },
          bad_url: { title: "t", sourceUrl: "javascript:alert(1)" },
          bad_img: { imageUrl: "data:text/html,<script>" },
          "../evil": { title: "t" },
        },
      },
    }));
    const edits = stored().kirtanEdits || {};
    expect(edits.good_1).toEqual({ title: "Asa Di Vaar", ragi: "Jatha" });
    expect(edits).not.toHaveProperty("bad_url");
    expect(edits).not.toHaveProperty("bad_img");
    expect(edits).not.toHaveProperty("../evil");
  });
});

describe("profiles PATCH — handle changes are claimed on the server", () => {
  const patch = (body: Record<string, unknown>) =>
    profilesRoute.PATCH(jsonRequest("https://site.test/api/profiles", { method: "PATCH", body }) as never);
  beforeEach(() => {
    state.db.seed("usernames/khalsa", { username: "khalsa", user_id: "owner" });
    state.db.seed("profiles/owner", { id: "owner", username: "khalsa", role: "member" });
  });

  it("guests are refused", async () => {
    expect((await patch({ username: "x" })).status).toBe(401);
  });

  it("cannot take a handle owned by someone else, in any spelling", async () => {
    signInAs({ uid: "attacker", email: "a@example.test" });
    for (const u of ["khalsa", "KHALSA", "@khalsa"]) expect((await patch({ username: u })).status).toBe(409);
    expect(state.db.read("usernames/khalsa")).toMatchObject({ user_id: "owner" });
    expect(state.db.read("profiles/attacker")).toBeUndefined();
  });

  it("an owner can move to a free handle; the old one is released and the role is untouched", async () => {
    signInAs({ uid: "owner", email: "o@example.test" });
    const res = await patch({ username: "newname" });
    expect(res.status).toBe(200);
    expect(state.db.read("usernames/newname")).toMatchObject({ user_id: "owner" });
    expect(state.db.read("usernames/khalsa")).toBeUndefined();
    expect(state.db.read("profiles/owner")).toMatchObject({ username: "newname", role: "member" });
  });

  it("rejects an empty username and rate-limits repeated attempts", async () => {
    signInAs({ uid: "owner", email: "o@example.test" });
    expect((await patch({})).status).toBe(400);
    let last = 200;
    for (let i = 0; i < 12; i++) last = (await patch({ username: `try${i}` })).status;
    expect(last).toBe(429);
  });
});
