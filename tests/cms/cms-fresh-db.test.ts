import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, resetState, signInAs, state } from "../security/helpers/mock-admin";

vi.mock("@/lib/firebase/admin", async () => (await import("../security/helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("../security/helpers/mock-admin")).publicContentCacheFactory());

import { POST } from "@/app/api/cms/route";
import { NextRequest } from "next/server";
import { canonicalJson } from "@/lib/cms-modes";
import { DEFAULT_CMS_VISUAL_TOKENS, normalizeVisualCmsState, sanitizeVisualTokens } from "@/lib/visual-cms";

const post = (body: unknown) =>
  POST(new NextRequest("https://site.test/api/cms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
const PUB = "site_settings/visual_cms";
const DRAFT = "site_settings/visual_cms_draft";
const page = (slug: string) => ({ slug, title: slug, template: "blank", blocks: [{ id: "p1", type: "paragraph", text: "Hi" }] });
const founder = () => signInAs({ uid: "f1", email: FOUNDER_EMAIL });

/** Same token object, deliberately in a different key order (as a client or Firestore may return it). */
const reordered = () => Object.fromEntries(Object.entries(sanitizeVisualTokens({})).reverse());

describe("canonical comparison", () => {
  it("ignores object key order and undefined values, but not real differences", () => {
    expect(canonicalJson({ a: 1, b: { c: 2, d: 3 } })).toBe(canonicalJson({ b: { d: 3, c: 2 }, a: 1, z: undefined }));
    expect(canonicalJson({ a: 1 })).not.toBe(canonicalJson({ a: 2 }));
    expect(canonicalJson([1, 2])).not.toBe(canonicalJson([2, 1]));
  });
  it("default tokens normalise to the same shape as sanitised tokens", () => {
    expect(canonicalJson(normalizeVisualCmsState(null).visualTokens)).toBe(canonicalJson(sanitizeVisualTokens(DEFAULT_CMS_VISUAL_TOKENS)));
    expect(Object.keys(normalizeVisualCmsState(null).visualTokens)).toEqual(Object.keys(sanitizeVisualTokens({})));
  });
});

for (const [label, seed] of [["a fresh (empty) database", false], ["an existing database", true]] as const) {
  describe(`modes against ${label}`, () => {
    beforeEach(() => {
      resetState();
      if (seed) state.db.seed(PUB, { version: 1, slots: {}, pages: [], navigation: [] });
    });
    const base = () => (seed ? { expectedVersion: 1 } : { expectedVersion: 0 });

    it("Content mode: slot edit saves and publishes", async () => {
      founder();
      const draft = await post({ action: "save_draft", mode: "content", ...base(), expectedDraftRevision: null, visualTokens: reordered(), slots: { "home.title": { text: "Hello" } } });
      expect(draft.status).toBe(200);
      // The publishing session owns the draft it just saved, so it names that draft's unique revision.
      const draftRevision = ((await draft.json()) as { draft: { draftRevision: string } }).draft.draftRevision;
      const pub = await post({ action: "publish", mode: "content", ...base(), expectedDraftRevision: draftRevision, visualTokens: reordered(), slots: { "home.title": { text: "Hello" } } });
      expect(pub.status).toBe(200);
    });
    it("Management mode: page creation publishes", async () => {
      founder();
      const res = await post({ action: "publish", mode: "management", ...base(), visualTokens: reordered(), pages: [page("new-page")] });
      expect(res.status).toBe(200);
      expect(JSON.stringify(state.db.read(PUB))).toContain("new-page");
    });
    it("Design mode: a token change publishes; reset-to-default (either key order) works", async () => {
      founder();
      const changed = { ...sanitizeVisualTokens({}), motion: "none" };
      const r1 = await post({ action: "publish", mode: "design", ...base(), visualTokens: changed });
      expect(r1.status).toBe(200);
      const v = (state.db.read(PUB) as { version: number }).version;
      const r2 = await post({ action: "publish", mode: "design", expectedVersion: v, visualTokens: { ...DEFAULT_CMS_VISUAL_TOKENS } });
      expect(r2.status).toBe(200);
      expect((state.db.read(PUB) as { visualTokens: { motion: string } }).visualTokens.motion).toBe("subtle");
    });
    it("a design change is still refused in Content mode", async () => {
      founder();
      const res = await post({ action: "save_draft", mode: "content", expectedDraftVersion: 0, visualTokens: { ...sanitizeVisualTokens({}), motion: "none" } });
      expect(res.status).toBe(403);
    });
  });
}

describe("stale operations never overwrite newer content", () => {
  beforeEach(() => {
    resetState();
    state.db.seed(PUB, { version: 3, slots: {}, pages: [page("old-page")], navigation: [] });
    founder();
  });

  it("discard_draft needs the current draft's revision and keeps a newer draft", async () => {
    expect((await post({ action: "save_draft", mode: "content", expectedDraftRevision: null, expectedVersion: 3, slots: { "home.title": { text: "A" } } })).status).toBe(200);
    const d = state.db.read(DRAFT) as { draftVersion: number; draftRevision: string };
    expect((await post({ action: "discard_draft" })).status).toBe(409);
    expect((await post({ action: "discard_draft", expectedDraftVersion: d.draftVersion })).status).toBe(409); // the counter alone is not enough
    expect((await post({ action: "discard_draft", expectedDraftRevision: "some-other-draft" })).status).toBe(409);
    expect(state.db.read(DRAFT)).toBeDefined();
    expect((await post({ action: "discard_draft", expectedDraftRevision: d.draftRevision })).status).toBe(200);
    expect(state.db.read(DRAFT)).toBeUndefined();
  });

  it("import_config refuses a stale site or draft version and writes nothing", async () => {
    const exported = await (await post({ action: "export_config" })).json();
    exported.config.data.pages = [page("imported-page")];
    expect((await post({ action: "import_config", config: exported.config })).status).toBe(409);
    expect((await post({ action: "import_config", config: exported.config, expectedVersion: 2 })).status).toBe(409);
    expect(state.db.read(DRAFT)).toBeUndefined();
    expect((await post({ action: "import_config", config: exported.config, expectedVersion: 3 })).status).toBe(200);
    // a draft now exists: importing again from a stale draft view is refused
    expect((await post({ action: "import_config", config: exported.config, expectedVersion: 3, expectedDraftVersion: 0 })).status).toBe(409);
    expect((await post({ action: "import_config", config: exported.config, expectedVersion: 3, expectedDraftVersion: 1 })).status).toBe(409);
    const rev = (state.db.read(DRAFT) as { draftRevision: string }).draftRevision;
    expect((await post({ action: "import_config", config: exported.config, expectedVersion: 3, expectedDraftRevision: rev })).status).toBe(200);
  });

  it("restore_recycled refuses when the site moved on", async () => {
    await post({ action: "publish", expectedVersion: 3, pages: [] });
    const pub = state.db.read(PUB) as { version: number; recycleBin: { id: string }[] };
    const id = pub.recycleBin[0].id;
    expect((await post({ action: "restore_recycled", itemId: id })).status).toBe(409);
    expect((await post({ action: "restore_recycled", itemId: id, expectedVersion: pub.version - 1 })).status).toBe(409);
    expect((state.db.read(PUB) as { recycleBin: unknown[] }).recycleBin).toHaveLength(1);
    expect((await post({ action: "restore_recycled", itemId: id, expectedVersion: pub.version })).status).toBe(200);
  });
});
