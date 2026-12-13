import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, resetState, signInAs, state } from "../security/helpers/mock-admin";

vi.mock("@/lib/firebase/admin", async () => (await import("../security/helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("../security/helpers/mock-admin")).publicContentCacheFactory());

import { GET, POST } from "@/app/api/cms/route";
import { NextRequest } from "next/server";
import { planStructureUpdate, STRUCTURE_UPDATE_ID } from "@/lib/cms-migrations";
import type { CmsNavItem } from "@/lib/visual-cms";

const post = (body: unknown) =>
  POST(new NextRequest("https://site.test/api/cms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
const get = (qs = "") => GET(new NextRequest(`https://site.test/api/cms${qs}`));
type Pub = { version: number; navigation: CmsNavItem[]; slots: Record<string, { text?: string }>; sections: Record<string, Record<string, unknown>>; pages: Record<string, unknown> };
type Draft = { draftVersion: number; draftRevision: string; slots: Record<string, { text?: string }>; navigation: CmsNavItem[] } | null;
const live = async () => ((await (await get("?fresh=1")).json()) as { published: Pub }).published;
const editor = async () => (await (await get("?mode=editor")).json()) as { published: Pub; draft: Draft; structureUpdate: { status: string } | null };

// An existing site: an older default menu plus the Founder's own words, a custom item and a hidden item.
const OLD_NAV: CmsNavItem[] = [
  { id: "home", label: "Home", href: "/", location: "both", visible: true, order: 0 },
  { id: "qna", label: "Q&A", href: "/qna", location: "header", visible: true, order: 1 },
  { id: "foundations", label: "Learn", href: "/learn", location: "both", visible: true, order: 2 },
  { id: "granths", label: "Scriptures & Kirtan", href: "/granths", location: "both", visible: false, order: 3 },
  { id: "camp", label: "Summer camp", href: "/p/camp", location: "header", visible: true, order: 4 },
];
const OLD_SECTIONS = { "home.paths": { hidden: true } };
const plan = () => planStructureUpdate({ navigation: OLD_NAV, sections: OLD_SECTIONS });
const apply = (extra: Record<string, unknown> = {}) =>
  post({ action: "apply_structure_update", updateId: STRUCTURE_UPDATE_ID, confirm: true, expectedVersion: 7, expectedDraftRevision: null, planFingerprint: plan().fingerprint, ...extra });
const undo = (expectedVersion: number, extra: Record<string, unknown> = {}) =>
  post({ action: "revert_structure_update", updateId: STRUCTURE_UPDATE_ID, expectedVersion, expectedDraftRevision: null, ...extra });
const navShape = (nav: CmsNavItem[]) => nav.map((n) => [n.id, n.label, n.href, n.location, n.visible, n.sub || ""]);

describe("site structure update on an existing site", () => {
  beforeEach(() => {
    resetState();
    state.db.seed("site_settings/visual_cms", {
      version: 7, navigation: OLD_NAV, slots: { "home.begin.title": { text: "Founder's own title" } }, sections: OLD_SECTIONS, pages: [],
    });
    signInAs({ uid: "f1", email: FOUNDER_EMAIL });
  });

  it("requires explicit confirmation and the exact reviewed plan; Founder only", async () => {
    expect((await apply({ confirm: false })).status).toBe(400);
    expect((await apply({ planFingerprint: "something-else" })).status).toBe(409);
    expect((await apply({ expectedVersion: 6 })).status).toBe(409);
    signInAs({ uid: "pe1", email: "editor@example.test", role: "page_editor" });
    expect((await apply()).status).toBe(403);
    expect((await live()).version).toBe(7);
  });

  it("existing sections stay visible until the Founder approves; then only never-chosen sections are hidden", async () => {
    const before = await live();
    expect(before.sections["home.journey"]).toBeUndefined(); // still visible on the live site
    expect((await apply()).status).toBe(200);
    const after = await live();
    expect(after.sections["home.journey"]).toEqual({ hidden: true });
    expect(after.sections["home.paths"]).toEqual({ hidden: true }); // the Founder's own setting, untouched
    expect(after.slots["home.begin.title"].text).toBe("Founder's own title");
  });

  it("Undo menu update reverses only what the update changed and keeps every later unrelated change", async () => {
    expect((await apply()).status).toBe(200);
    const applied = await live();
    // Later, unrelated edits are published: words, a custom menu item renamed, a section moved, a new custom item.
    const laterNav = applied.navigation.map((n) => (n.id === "camp" ? { ...n, label: "Summer camp 2027" } : n));
    laterNav.push({ id: "donate", label: "Donate", href: "/p/donate", location: "footer", visible: true, order: laterNav.length });
    expect((await post({
      action: "publish", expectedVersion: 8, expectedDraftRevision: null, slots: { "home.begin.title": { text: "Newer words" } },
      navigation: laterNav, sections: { ...applied.sections, "home.begin": { order: 5 } }, pages: [],
    })).status).toBe(200);

    expect((await undo(9)).status).toBe(200);
    const back = await live();
    const ids = back.navigation.map((n) => n.id);
    expect(ids).not.toEqual(expect.arrayContaining(["heritage"]));
    expect(ids).not.toContain("sangat");
    expect(ids).not.toContain("publications");
    const byId = Object.fromEntries(back.navigation.map((n) => [n.id, n]));
    expect(byId.granths).toMatchObject({ label: "Scriptures & Kirtan", location: "both", visible: false });
    expect(byId.qna).toMatchObject({ label: "Q&A", location: "header" });
    expect(byId.home.sub).toBeUndefined();
    expect(byId.camp.label).toBe("Summer camp 2027"); // later change kept
    expect(byId.donate.label).toBe("Donate"); // later item kept
    expect(back.slots["home.begin.title"].text).toBe("Newer words"); // later words kept
    expect(back.sections["home.begin"]).toEqual({ order: 5 }); // later section change kept
    expect(back.sections["home.journey"]).toBeUndefined(); // the update's own setting reverted
    expect(back.sections["home.paths"]).toEqual({ hidden: true });
    expect((await editor()).structureUpdate?.status).toBe("reverted");
  });

  it("refuses to undo (changing nothing) when something the update changed was edited since", async () => {
    expect((await apply()).status).toBe(200);
    const applied = await live();
    const renamed = applied.navigation.map((n) => (n.id === "heritage" ? { ...n, label: "Our heritage" } : n));
    expect((await post({ action: "publish", expectedVersion: 8, expectedDraftRevision: null, slots: applied.slots, navigation: renamed, sections: applied.sections, pages: [] })).status).toBe(200);
    const before = await live();
    const res = await undo(9);
    expect(res.status).toBe(409);
    const body = (await res.json()) as { error: string; conflicts: string[] };
    expect(body.conflicts.join(" ")).toMatch(/Our heritage/);
    expect(body.error).toMatch(/Nothing was changed/);
    expect(await live()).toEqual(before);
  });

  it("undo status survives a reload of the editor", async () => {
    expect((await editor()).structureUpdate).toBeNull();
    expect((await apply()).status).toBe(200);
    expect((await editor()).structureUpdate?.status).toBe("applied");
  });
});

describe("two Founder sessions at once: a newer draft is never deleted or overwritten", () => {
  const TAB_B_DRAFT = { "home.begin.title": { text: "Tab B's newer draft" } };
  beforeEach(() => {
    resetState();
    state.db.seed("site_settings/visual_cms", { version: 7, navigation: OLD_NAV, slots: {}, sections: OLD_SECTIONS, pages: [] });
    signInAs({ uid: "f1", email: FOUNDER_EMAIL });
  });
  const tabBSavesDraft = async (expectedVersion: number) => {
    const res = await post({ action: "save_draft", expectedVersion, expectedDraftRevision: null, slots: TAB_B_DRAFT });
    expect(res.status).toBe(200);
    const d = (await editor()).draft!;
    expect(d.slots["home.begin.title"].text).toBe("Tab B's newer draft");
    return d;
  };

  it("Codex's case: tab A applied the update, tab B saved a draft, tab A presses Undo menu update", async () => {
    expect((await apply()).status).toBe(200); // tab A
    const draftB = await tabBSavesDraft(8); // tab B
    const res = await undo(8); // tab A still thinks there is no draft
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toMatch(/draft was not changed/);
    expect((await editor()).draft).toEqual(draftB); // tab B's draft is intact
    expect((await live()).version).toBe(8); // and nothing was reverted
  });

  it("tab A cannot publish over (and delete) tab B's newer draft", async () => {
    const draftB = await tabBSavesDraft(7);
    const res = await post({ action: "publish", expectedVersion: 7, expectedDraftRevision: null, slots: { "home.begin.title": { text: "Tab A" } }, navigation: OLD_NAV, sections: OLD_SECTIONS, pages: [] });
    expect(res.status).toBe(409);
    expect((await editor()).draft).toEqual(draftB);
    expect((await live()).version).toBe(7);
  });

  it("a full History rollback from tab A cannot delete tab B's newer draft", async () => {
    expect((await post({ action: "publish", expectedVersion: 7, expectedDraftRevision: null, slots: { "home.note": { text: "v8" } }, navigation: OLD_NAV, sections: OLD_SECTIONS, pages: [] })).status).toBe(200);
    const draftB = await tabBSavesDraft(8);
    const res = await post({ action: "rollback", expectedVersion: 8, expectedDraftRevision: null, targetVersion: 7 });
    expect(res.status).toBe(409);
    expect((await editor()).draft).toEqual(draftB);
    expect((await live()).version).toBe(8);
  });

  it("the session that owns the draft can still publish it, and that removes only its own draft", async () => {
    const draftB = await tabBSavesDraft(7);
    const res = await post({ action: "publish", expectedVersion: 7, expectedDraftRevision: draftB.draftRevision, slots: TAB_B_DRAFT, navigation: OLD_NAV, sections: OLD_SECTIONS, pages: [] });
    expect(res.status).toBe(200);
    expect((await editor()).draft).toBeNull();
    expect((await live()).slots["home.begin.title"].text).toBe("Tab B's newer draft");
  });

  it("applying the update is refused while another session has a draft", async () => {
    const draftB = await tabBSavesDraft(7);
    expect((await apply()).status).toBe(409);
    expect((await editor()).draft).toEqual(draftB);
  });

  it("two Undo presses at once: the second is refused, not applied twice", async () => {
    expect((await apply()).status).toBe(200);
    expect((await undo(8)).status).toBe(200);
    const second = await undo(8);
    expect(second.status).toBe(409);
  });
});
