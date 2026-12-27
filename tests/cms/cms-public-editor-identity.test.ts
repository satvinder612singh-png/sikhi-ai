/**
 * The public CMS response must not reveal which editor changed what (for
 * example `updatedBy`, which stores the editor's email), on a cold read or
 * from the in-memory public cache. The stored document and the editor view keep
 * that information for audit.
 *
 * Synthetic data only: every identity value contains the marker ZZEDITORID.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, resetState, signInAs, state } from "../security/helpers/mock-admin";

const cache = vi.hoisted(() => ({ store: new Map<string, unknown>(), writes: 0, hits: 0 }));

vi.mock("@/lib/firebase/admin", async () => (await import("../security/helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", () => ({
  addCacheEpochBumpToBatch: () => {},
  clearLocalPublicContentCache: () => cache.store.clear(),
  invalidatePublicContentCache: async () => cache.store.clear(),
  getEpochValidatedPublicCache: async (collection: string, key: string) => {
    const hit = cache.store.get(`${collection}/${key}`) ?? null;
    if (hit) cache.hits += 1;
    return { hit, epoch: "0" };
  },
  setEpochValidatedPublicCache: (collection: string, key: string, value: unknown) => {
    cache.writes += 1;
    cache.store.set(`${collection}/${key}`, value);
  },
}));

import { GET, POST } from "@/app/api/cms/route";
import { NextRequest } from "next/server";

const MARK = "ZZEDITORID";
const get = (qs = "") => GET(new NextRequest(`https://site.test/api/cms${qs}`));
const post = (body: unknown) =>
  POST(new NextRequest("https://site.test/api/cms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));

function seedPublished() {
  state.db.seed("site_settings/visual_cms", {
    version: 3,
    revisionId: "rev-synthetic-3",
    updatedAt: "2026-12-01T00:00:00.000Z",
    updatedBy: `editor.${MARK}@example.invalid`,
    slots: {
      "matriarchs.hero.subtitle": {
        text: "Synthetic subtitle",
        updatedAt: "2026-12-01T00:00:00.000Z",
        updatedBy: `slot.${MARK}@example.invalid`,
      },
    },
    pages: {
      "synthetic-page": {
        id: "p1",
        slug: "synthetic-page",
        title: "Synthetic page",
        description: "",
        template: "article",
        blocks: [],
        hidden: false,
        updatedAt: "2026-12-01T00:00:00.000Z",
        updatedBy: `page.${MARK}@example.invalid`,
      },
    },
    recycleBin: [{ id: "r1", kind: "nav", label: "Old", deletedAt: "2026-12-01T00:00:00.000Z", deletedBy: `bin.${MARK}@example.invalid` }],
    navigation: [],
  });
}

async function publicBody(qs = "") {
  const res = await get(qs);
  expect(res.status).toBe(200);
  return { text: await res.text(), cacheControl: res.headers.get("cache-control") };
}

describe("public CMS response hides editor identity", () => {
  beforeEach(() => {
    resetState();
    cache.store.clear();
    cache.writes = 0;
    cache.hits = 0;
    seedPublished();
    signInAs(null);
  });

  it("a cold read (cache miss) carries no editor identity, at any depth", async () => {
    const { text, cacheControl } = await publicBody();
    expect(cache.writes).toBe(2); // the site settings, and which pages are hidden
    expect(text).not.toContain(MARK);
    expect(text).not.toContain("@example.invalid");
    expect(text).not.toMatch(/"(updated|deleted|saved|created)By"/);
    // Content and the version stamp visitors need are still there.
    const json = JSON.parse(text);
    expect(json.published.slots["matriarchs.hero.subtitle"].text).toBe("Synthetic subtitle");
    expect(json.published.pages["synthetic-page"].title).toBe("Synthetic page");
    expect(json.published.version).toBe(3);
    expect(cacheControl).toBe("public, max-age=0, must-revalidate");
  });

  it("a cached read (cache hit) is projected the same way, and ?fresh=1 too", async () => {
    await publicBody();
    const cached = await publicBody();
    expect(cache.hits).toBeGreaterThanOrEqual(1);
    expect(cached.text).not.toContain(MARK);
    const fresh = await publicBody("?fresh=1");
    expect(fresh.text).not.toContain(MARK);
  });

  it("the stored document and the editor view keep the audit record", async () => {
    // Stored document untouched by public reads.
    await publicBody();
    expect(JSON.stringify(state.db.read("site_settings/visual_cms"))).toContain(`editor.${MARK}`);

    // Guests cannot open the editor view.
    expect((await get("?mode=editor")).status).toBe(401);

    // The Founder's editor view still shows who changed the site.
    signInAs({ uid: "f1", email: FOUNDER_EMAIL });
    const editor = (await (await get("?mode=editor")).json()) as { published: Record<string, unknown> };
    expect(editor.published.updatedBy).toBe(`editor.${MARK}@example.invalid`);
  });

  it("after a publish, visitors still see no editor identity and the record keeps the publisher", async () => {
    signInAs({ uid: "f1", email: FOUNDER_EMAIL });
    const res = await post({ action: "publish", expectedVersion: 3, slots: { "home.begin.title": { text: "Synthetic welcome" } } });
    expect(res.status).toBe(200);
    expect(JSON.stringify(state.db.read("site_settings/visual_cms"))).toContain(FOUNDER_EMAIL);

    signInAs(null);
    const { text } = await publicBody();
    expect(text).toContain("Synthetic welcome");
    expect(text).not.toContain(FOUNDER_EMAIL);
    expect(text).not.toContain(MARK);
  });
});
