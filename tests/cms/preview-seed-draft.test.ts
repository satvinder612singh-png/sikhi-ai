import { beforeEach, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { FOUNDER_EMAIL, resetState, signInAs, state } from "../security/helpers/mock-admin";

vi.mock("@/lib/firebase/admin", async () => (await import("../security/helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("../security/helpers/mock-admin")).publicContentCacheFactory());

import { GET, POST } from "@/app/api/cms/route";
import { NextRequest } from "next/server";

const data = createRequire(import.meta.url)("../../scripts/preview/seed-data.cjs") as { pages: { slug: string; blocks: unknown[] }[] };
const post = (body: unknown) =>
  POST(new NextRequest("https://site.test/api/cms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));

// The exact request the preview seed sends (scripts/preview/seed.cjs, sampleDraftRequest), built from the same
// editor state the seed reads.
const seed = createRequire(import.meta.url)("../../scripts/preview/seed.cjs") as { sampleDraftRequest: (state: unknown) => Record<string, unknown> };
async function seedDraftBody(mode: string) {
  const pub = (await (await GET(new NextRequest("https://site.test/api/cms?mode=editor"))).json()).published;
  return { ...seed.sampleDraftRequest(pub), mode } as Record<string, unknown>;
}

describe("preview seeding: the sample draft", () => {
  beforeEach(async () => {
    resetState();
    state.db.seed("site_settings/visual_cms", { version: 1, slots: {}, navigation: [], pages: [] });
    signInAs({ uid: "f1", email: FOUNDER_EMAIL });
    const res = await post({ action: "publish", mode: "management", expectedVersion: 1, pages: data.pages });
    expect(res.status).toBe(200);
  });

  it("was refused when declared as Content (the 403 Codex and Antigravity saw)", async () => {
    const res = await post(await seedDraftBody("content"));
    expect(res.status).toBe(403);
  });

  it("is accepted exactly as the seed sends it (Management, with the live version and identity it is built on)", async () => {
    const body = await seedDraftBody("management");
    const res = await post(body);
    expect(res.status).toBe(200);
    // and the same request without the version it is based on is refused (Fix Pack 3)
    const { expectedVersion: _v, ...noVersion } = body;
    void _v;
    expect((await post({ ...noVersion, expectedDraftRevision: (await res.clone().json()).draft.draftRevision })).status).toBe(409);
  });
});
