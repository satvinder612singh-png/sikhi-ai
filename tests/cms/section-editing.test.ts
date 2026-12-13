import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, resetState, signInAs, state } from "../security/helpers/mock-admin";

vi.mock("@/lib/firebase/admin", async () => (await import("../security/helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("../security/helpers/mock-admin")).publicContentCacheFactory());

import { POST } from "@/app/api/cms/route";
import { NextRequest } from "next/server";
import { sanitizeCmsSections, MAX_CUSTOM_SECTIONS } from "@/lib/visual-cms";
import { sanitizeCmsBlock } from "@/lib/cms-pages";
import { SECTION_TEMPLATES, buildSectionTemplate } from "@/lib/cms-section-templates";

const post = (body: unknown) =>
  POST(new NextRequest("https://site.test/api/cms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));

describe("on-page section editing: data safety", () => {
  it("every ready-made section template is valid, plain-text content", () => {
    for (const t of SECTION_TEMPLATES) {
      const built = buildSectionTemplate(t.id);
      expect(built.blocks.length).toBeGreaterThan(0);
      built.blocks.forEach((b, i) => expect(sanitizeCmsBlock(b, i)).not.toBeNull());
    }
  });

  it("keeps hidden/removed/order and drops anything else", () => {
    const out = sanitizeCmsSections({ "home.hero": { order: 5, hidden: true, removed: true, evil: "<script>" } });
    expect(out["home.hero"]).toEqual({ order: 5, hidden: true, removed: true });
  });

  it("added sections must use a custom.* key, are stripped of markup, and are capped", () => {
    const good = { custom: { label: "<b>Note</b>", anchor: "home.hero", blocks: [{ id: "a", type: "paragraph", text: "Hi <script>x()</script>" }, { id: "b", type: "html", text: "<iframe>" }] } };
    const out = sanitizeCmsSections({ "custom.abc1": good, "home.sneaky": good });
    expect(out["home.sneaky"]).toBeUndefined();
    const c = out["custom.abc1"].custom!;
    expect(c.blocks).toHaveLength(1);
    expect(JSON.stringify(c)).not.toMatch(/<script|<iframe|<b>/);
    const many = Object.fromEntries(Array.from({ length: MAX_CUSTOM_SECTIONS + 10 }, (_, i) => [`custom.s${i}`, good]));
    expect(Object.values(sanitizeCmsSections(many)).filter((s) => s.custom).length).toBe(MAX_CUSTOM_SECTIONS);
  });

  it("scripture and security keys can never be configured as sections", () => {
    const out = sanitizeCmsSections({ "gurbani.reader": { hidden: true }, "auth.login": { removed: true }, "custom.ok1": { custom: { label: "x", anchor: "gurbani.reader", blocks: [] } } });
    expect(out["gurbani.reader"]).toBeUndefined();
    expect(out["auth.login"]).toBeUndefined();
  });
});

describe("mixed on-page edits save together", () => {
  beforeEach(() => { resetState(); state.db.seed("site_settings/visual_cms", { version: 1, slots: {}, pages: [], navigation: [] }); signInAs({ uid: "f1", email: FOUNDER_EMAIL }); });
  const mixed = { slots: { "home.title": { text: "Welcome" } }, sections: { "home.hero": { order: 5 }, "custom.n1": { order: 10, custom: { label: "Note", anchor: "home.hero", blocks: [{ id: "a", type: "paragraph", text: "Hello" }] } } } };

  it("a Founder's draft with words AND layout is accepted when no single mode is declared", async () => {
    const res = await post({ action: "save_draft", expectedDraftVersion: 0, expectedVersion: 1, ...mixed });
    expect(res.status).toBe(200);
    const draft = state.db.read("site_settings/visual_cms_draft") as { sections: Record<string, unknown>; slots: Record<string, unknown> };
    expect(Object.keys(draft.sections)).toContain("custom.n1");
    expect(Object.keys(draft.slots)).toContain("home.title");
  });

  it("the mode guard still refuses mixed changes when a single mode is declared", async () => {
    const res = await post({ action: "save_draft", mode: "content", expectedDraftVersion: 0, expectedVersion: 1, ...mixed });
    expect(res.status).toBe(403);
  });

  it("a member can never save any of it", async () => {
    signInAs({ uid: "m1", email: "member@example.test" });
    const res = await post({ action: "save_draft", expectedDraftVersion: 0, expectedVersion: 1, ...mixed });
    expect([401, 403]).toContain(res.status);
  });
});

describe("the preview seed's mixed publish is accepted by the real route", () => {
  it("publishes pages + added sections + a banner in one go for the Founder", async () => {
    resetState(); state.db.seed("site_settings/visual_cms", { version: 1, slots: {}, pages: [], navigation: [] }); signInAs({ uid: "f1", email: FOUNDER_EMAIL });
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const data = require("../../scripts/preview/seed-data.cjs");
    const res = await post({ action: "publish", expectedVersion: 1, pages: data.pages, sections: data.sections, announcement: data.announcement });
    expect(res.status).toBe(200);
    const pub = state.db.read("site_settings/visual_cms") as { sections: Record<string, unknown>; announcement: { enabled: boolean } };
    expect(Object.keys(pub.sections)).toContain("custom.preview-home-note");
    expect(pub.announcement.enabled).toBe(true);
  });
});
