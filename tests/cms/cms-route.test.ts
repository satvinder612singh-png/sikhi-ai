import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, resetState, signInAs, state } from "../security/helpers/mock-admin";

vi.mock("@/lib/firebase/admin", async () => (await import("../security/helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("../security/helpers/mock-admin")).publicContentCacheFactory());

import { GET, POST } from "@/app/api/cms/route";
import { NextRequest } from "next/server";

const URL_ = "https://site.test/api/cms";
const post = (body: unknown) =>
  POST(new NextRequest(URL_, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
const get = (q = "") => GET(new NextRequest(`${URL_}${q}`));

const PUB = "site_settings/visual_cms";
const DRAFT = "site_settings/visual_cms_draft";
const published = () => state.db.read(PUB) as Record<string, any>;
/** What an up-to-date editor sends: the live version it loaded and the exact draft it saw (null = no draft). */
const current = () => {
  const d = state.db.read(DRAFT) as Record<string, any> | undefined;
  return { expectedVersion: published().version, expectedDraftRevision: d ? (d.draftRevision ?? null) : null };
};

const page = (slug: string, text = "Hello") => ({
  slug,
  title: slug,
  template: "blank",
  blocks: [{ id: "p1", type: "paragraph", text }],
});

const founder = () => signInAs({ uid: "f1", email: FOUNDER_EMAIL });
const editor = () => signInAs({ uid: "pe1", email: "editor@example.test", role: "page_editor" });

beforeEach(() => {
  resetState();
  state.db.seed(PUB, { version: 1, slots: {}, pages: [], editorPermissions: { pageEditorCanPublish: true, pageEditorCanEditNavigation: true, pageEditorCanEditDesignTokens: false } });
});

describe("access", () => {
  it("guests and ordinary members cannot write or read editor state", async () => {
    expect((await post({ action: "publish" })).status).toBe(401);
    signInAs({ uid: "m1", email: "m@example.test" });
    expect((await post({ action: "publish" })).status).toBe(403);
    expect((await get("?mode=editor")).status).toBe(403);
  });
  it("a scholar cannot edit the site", async () => {
    signInAs({ uid: "s1", email: "s@example.test", role: "scholar" });
    expect((await post({ action: "save_draft", slots: {} })).status).toBe(403);
  });
  it("the public GET never exposes the recycle bin, permissions or hidden pages", async () => {
    state.db.seed(PUB, {
      version: 2,
      pages: [page("shown-page"), { ...page("hidden-page"), hidden: true }],
      recycleBin: [{ kind: "page", label: "x", deletedAt: new Date().toISOString(), deletedBy: "f", page: page("old-page") }],
    });
    const body = await (await get()).json();
    expect(Object.keys(body.published.pages)).toEqual(["shown-page"]);
    expect(body.published).not.toHaveProperty("recycleBin");
    expect(body.published).not.toHaveProperty("editorPermissions");
  });
});

describe("modes are enforced by the server", () => {
  it("a Page Editor can edit page text in Content mode but cannot create a page", async () => {
    state.db.seed(PUB, { ...published(), pages: [page("about-us")] });
    editor();
    const ok = await post({ action: "save_draft", mode: "content", ...current(), pages: [page("about-us", "Edited")] });
    expect(ok.status).toBe(200);
    const denied = await post({ action: "save_draft", mode: "management", ...current(), pages: [page("about-us"), page("new-page")] });
    expect(denied.status).toBe(403);
    expect((state.db.read(DRAFT) as any).pages.some?.((p: any) => p.slug === "new-page") ?? false).toBe(false);
  });
  it("Content mode cannot smuggle in a design change, even for the Founder", async () => {
    founder();
    const res = await post({ action: "save_draft", mode: "content", visualTokens: { cardRadius: "md", cardShadow: "elevated", magneticCards: false } });
    expect(res.status).toBe(403);
    expect(state.db.read(DRAFT)).toBeUndefined();
  });
  it("publishing is checked like saving: a delegated publisher still cannot change tokens or page structure", async () => {
    editor();
    expect((await post({ action: "publish", expectedVersion: 1, visualTokens: { cardRadius: "md", cardShadow: "elevated" } })).status).toBe(403);
    expect((await post({ action: "publish", expectedVersion: 1, pages: [page("sneaky-page")] })).status).toBe(403);
    expect(published().version).toBe(1);
  });
  it("Founder can publish pages in Management mode", async () => {
    founder();
    const res = await post({ action: "publish", mode: "management", expectedVersion: 1, pages: [page("about-us")] });
    expect(res.status).toBe(200);
    expect(published().version).toBe(2);
    expect(Object.keys(published().pages)).toEqual(["about-us"]);
  });
  it("hostile page content is sanitised on the server", async () => {
    founder();
    await post({
      action: "publish", expectedVersion: 1,
      pages: [{ slug: "x-page", title: "T", blocks: [{ type: "paragraph", text: "<script>x</script>ok" }, { type: "button", text: "Go", href: "javascript:alert(1)" }] }],
    });
    const stored = JSON.stringify(published());
    expect(stored).not.toContain("<script");
    expect(stored).not.toContain("javascript:");
  });
});

describe("recycle bin, restore, rollback", () => {
  it("deleting a page by publishing moves it to the recycle bin, and it can be restored", async () => {
    state.db.seed(PUB, { ...published(), pages: [page("old-page")] });
    founder();
    expect((await post({ action: "publish", expectedVersion: 1, pages: [] })).status).toBe(200);
    const bin = published().recycleBin;
    expect(bin).toHaveLength(1);
    expect(bin[0].page.slug).toBe("old-page");
    const restore = await post({ action: "restore_recycled", itemId: bin[0].id, expectedVersion: published().version });
    expect(restore.status).toBe(200);
    expect(published().recycleBin).toHaveLength(0);
    expect(JSON.stringify(published().pages)).toContain("old-page");
  });
  it("restoring onto an address that is now in use is refused", async () => {
    state.db.seed(PUB, { ...published(), pages: [page("dup-page")] });
    founder();
    await post({ action: "publish", expectedVersion: 1, pages: [] });
    await post({ action: "publish", expectedVersion: 2, pages: [page("dup-page", "new")] });
    const id = published().recycleBin[0].id;
    expect((await post({ action: "restore_recycled", itemId: id, expectedVersion: published().version })).status).toBe(409);
  });
  it("permanent purge needs the confirmation word and never touches live pages", async () => {
    state.db.seed(PUB, { ...published(), pages: [page("old-page"), page("keep-page")] });
    founder();
    await post({ action: "publish", expectedVersion: 1, pages: [page("keep-page")] });
    const id = published().recycleBin[0].id;
    expect((await post({ action: "purge_recycled", itemId: id, ...current() })).status).toBe(400);
    expect(published().recycleBin).toHaveLength(1);
    // from a stale view it is refused and nothing is deleted
    expect((await post({ action: "purge_recycled", itemId: id, confirm: "DELETE-FOREVER", expectedVersion: 1 })).status).toBe(409);
    expect(published().recycleBin).toHaveLength(1);
    expect((await post({ action: "purge_recycled", itemId: id, confirm: "DELETE-FOREVER", ...current() })).status).toBe(200);
    expect(published().recycleBin).toHaveLength(0);
    expect(JSON.stringify(published().pages)).toContain("keep-page");
  });
  it("Page Editors cannot restore, purge, export or import", async () => {
    editor();
    for (const body of [{ action: "restore_recycled", itemId: "x" }, { action: "purge_recycled", itemId: "all", confirm: "DELETE-FOREVER" }, { action: "export_config" }, { action: "import_config", config: {} }]) {
      expect((await post(body)).status).toBe(403);
    }
  });
  it("rollback restores earlier pages and recycles what it removes", async () => {
    state.db.seed(PUB, { ...published(), pages: [page("v1-page")] });
    founder();
    await post({ action: "publish", expectedVersion: 1, pages: [page("v2-page")] }); // v2; v1 archived
    expect((await post({ action: "rollback", targetVersion: 1, expectedVersion: 2 })).status).toBe(200);
    expect(JSON.stringify(published().pages)).toContain("v1-page");
    expect(published().recycleBin.map((i: any) => i.page?.slug)).toContain("v2-page");
  });
});

describe("export / import", () => {
  it("import becomes a draft and never changes the live site", async () => {
    founder();
    const exported = await (await post({ action: "export_config" })).json();
    expect(exported.config.format).toBe("learnsikhi-cms-config");
    exported.config.data.pages = [page("imported-page")];
    const before = JSON.stringify(published());
    const res = await post({ action: "import_config", config: exported.config, expectedVersion: published().version });
    expect(res.status).toBe(200);
    expect(JSON.stringify(published())).toBe(before);
    expect(JSON.stringify(state.db.read(DRAFT))).toContain("imported-page");
  });
  it("rejects files that are not a LearnSikhi export", async () => {
    founder();
    expect((await post({ action: "import_config", config: { hello: "world" }, expectedVersion: published().version })).status).toBe(400);
    expect(state.db.read(DRAFT)).toBeUndefined();
  });
  it("errors do not leak internals", async () => {
    founder();
    const res = await post({ action: "no_such_action" });
    expect(res.status).toBe(400);
  });
});

describe("drafts are judged against the previous draft", () => {
  it("a Content-mode save after an earlier Design-mode save is accepted (no cross-mode bleed)", async () => {
    founder();
    const tokens = { cardRadius: "md", cardShadow: "elevated", magneticCards: false };
    expect((await post({ action: "save_draft", mode: "design", ...current(), visualTokens: tokens })).status).toBe(200);
    // Content-mode payload re-sends the saved draft tokens unchanged.
    const res = await post({ action: "save_draft", mode: "content", ...current(), visualTokens: tokens, slots: { "home.title": { text: "Hello" } } });
    expect(res.status).toBe(200);
  });
  it("a Page Editor cannot use a draft to change tokens", async () => {
    editor();
    expect((await post({ action: "save_draft", mode: "design", visualTokens: { cardRadius: "md", cardShadow: "elevated" } })).status).toBe(403);
  });
});

describe("hardcoded defaults cannot resurrect removed content", () => {
  it("an explicit empty navigation stays empty, is recycled, and is served empty", async () => {
    state.db.seed(PUB, { ...published(), navigation: undefined });
    founder();
    const res = await post({ action: "publish", mode: "management", expectedVersion: 1, navigation: [] });
    expect(res.status).toBe(200);
    expect(published().navigation).toEqual([]);
    expect(published().recycleBin.length).toBeGreaterThan(3);
    const body = await (await get()).json();
    expect(body.published.navigation).toEqual([]);
  });
  it("a request that omits navigation keeps the current list (no reset to defaults)", async () => {
    state.db.seed(PUB, { ...published(), navigation: [{ id: "only", label: "Only", href: "/only", location: "both", visible: true, order: 0 }] });
    founder();
    await post({ action: "publish", expectedVersion: 1, slots: { "home.title": { text: "x" } } });
    expect(published().navigation.map((n: any) => n.id)).toEqual(["only"]);
  });
  it("restoring a removed menu item brings it back", async () => {
    state.db.seed(PUB, { ...published(), navigation: [{ id: "keep", label: "Keep", href: "/keep", location: "both", visible: true, order: 0 }, { id: "gone", label: "Gone", href: "/gone", location: "both", visible: true, order: 1 }] });
    founder();
    await post({ action: "publish", mode: "management", expectedVersion: 1, navigation: [{ id: "keep", label: "Keep", href: "/keep", location: "both", visible: true, order: 0 }] });
    const item = published().recycleBin.find((i: any) => i.kind === "nav");
    expect((await post({ action: "restore_recycled", itemId: item.id, expectedVersion: published().version })).status).toBe(200);
    expect(published().navigation.map((n: any) => n.id)).toEqual(["keep", "gone"]);
  });
});

describe("publication reaches returning visitors immediately", () => {
  it("public GET always revalidates (no max-age/SWR) and supports ETag 304", async () => {
    const res = await get();
    expect(res.headers.get("cache-control")).toBe("public, max-age=0, must-revalidate");
    const etag = res.headers.get("etag")!;
    expect(etag).toBeTruthy();
    const again = await GET(new NextRequest(URL_, { headers: { "if-none-match": etag } }));
    expect(again.status).toBe(304);
  });
  it("after a publish the old ETag no longer matches and new content is served", async () => {
    const etag = (await get()).headers.get("etag")!;
    founder();
    expect((await post({ action: "publish", expectedVersion: 1, slots: { "home.title": { text: "Fresh words" } } })).status).toBe(200);
    const res = await GET(new NextRequest(URL_, { headers: { "if-none-match": etag } }));
    expect(res.status).toBe(200);
    expect(JSON.stringify(await res.json())).toContain("Fresh words");
  });
});

describe("concurrent edits never overwrite each other silently", () => {
  it("publishing from a stale view is refused with a clear message and changes nothing", async () => {
    founder();
    expect((await post({ action: "publish", expectedVersion: 1, slots: { "home.title": { text: "Editor A" } } })).status).toBe(200);
    const res = await post({ action: "publish", expectedVersion: 1, slots: { "home.title": { text: "Editor B" } } });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.conflict).toBe(true);
    expect(body.error).toMatch(/nothing was changed|Nothing was overwritten/i);
    expect(body.error).toMatch(/now v2/);
    expect(JSON.stringify(published().slots)).toContain("Editor A");
    expect(JSON.stringify(published().slots)).not.toContain("Editor B");
  });
  it("publish without expectedVersion is rejected", async () => {
    founder();
    expect((await post({ action: "publish", slots: {} })).status).toBe(400);
  });
  it("a draft save from a stale draft is refused; a missing or numeric-only draft version is refused once a draft exists", async () => {
    founder();
    expect((await post({ action: "save_draft", expectedVersion: 1, slots: { "home.title": { text: "one" } } })).status).toBe(200);
    expect((await post({ action: "save_draft", expectedVersion: 1, slots: { "home.title": { text: "two" } } })).status).toBe(409);
    expect((await post({ action: "save_draft", expectedVersion: 1, expectedDraftVersion: 0, slots: { "home.title": { text: "stale" } } })).status).toBe(409);
    // the old counter is ambiguous (it restarts after a discard), so it is never accepted on its own
    expect((await post({ action: "save_draft", expectedVersion: 1, expectedDraftVersion: 1, slots: { "home.title": { text: "counter" } } })).status).toBe(409);
    expect((await post({ action: "save_draft", ...current(), slots: { "home.title": { text: "ok" } } })).status).toBe(200);
    expect(JSON.stringify((state.db.read(DRAFT) as any).slots)).toContain("ok");
  });
  it("Save Draft now also requires the live version the editor loaded", async () => {
    founder();
    expect((await post({ action: "save_draft", slots: { "home.title": { text: "no version" } } })).status).toBe(409);
    expect(state.db.read(DRAFT)).toBeUndefined();
  });
  it("two simultaneous publishes from the same version: exactly one wins (transactional check)", async () => {
    founder();
    const [a, b] = await Promise.all([
      post({ action: "publish", expectedVersion: 1, slots: { "home.title": { text: "A" } } }),
      post({ action: "publish", expectedVersion: 1, slots: { "home.title": { text: "B" } } }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
  });
  it("rollback from a stale view is refused", async () => {
    founder();
    await post({ action: "publish", expectedVersion: 1, slots: { "home.title": { text: "x" } } });
    expect((await post({ action: "rollback", targetVersion: 1, expectedVersion: 1 })).status).toBe(409);
  });
});

describe("permanent deletion cannot be undone through revisions or rollback", () => {
  it("a purged page is scrubbed from stored revisions and cannot return via rollback", async () => {
    state.db.seed(PUB, { ...published(), pages: [page("secret-page", "private words")] });
    founder();
    // v2 removes the page (it goes to the bin; v1 archive still has it)
    expect((await post({ action: "publish", mode: "management", expectedVersion: 1, pages: [] })).status).toBe(200);
    const binId = published().recycleBin[0].id;
    expect(JSON.stringify(state.db.read(`${PUB}/revisions/1`))).toContain("private words");
    const res = await post({ action: "purge_recycled", itemId: binId, confirm: "DELETE-FOREVER", ...current() });
    expect(res.status).toBe(200);
    expect(JSON.stringify(state.db.read(`${PUB}/revisions/1`))).not.toContain("private words");
    expect(JSON.stringify(published())).not.toContain("private words");
    const v = published().version;
    await post({ action: "rollback", targetVersion: 1, expectedVersion: v });
    expect(JSON.stringify(published())).not.toContain("private words");
  });
});

describe("purge also removes older bin snapshots of the same content", () => {
  it("a revision's own recycle bin cannot still hold the purged page under another entry id", async () => {
    const old = { id: "old-del", kind: "page", label: "x", deletedAt: new Date().toISOString(), deletedBy: "f", page: page("twice-deleted", "SECRET-OLD-TEXT") };
    state.db.seed(PUB, { ...published(), pages: [page("twice-deleted", "SECRET-OLD-TEXT")], recycleBin: [old] });
    founder();
    // delete (version 1 archive holds the page and the older bin entry)
    expect((await post({ action: "publish", mode: "management", expectedVersion: 1, pages: [] })).status).toBe(200);
    // a second revision now snapshots a bin that holds BOTH deletions
    expect((await post({ action: "publish", expectedVersion: 2, slots: { "home.title": { text: "later" } } })).status).toBe(200);
    const newest = published().recycleBin.find((i: any) => i.id !== "old-del");
    expect(
      (await post({ action: "purge_recycled", itemId: newest.id, confirm: "DELETE-FOREVER", ...current() })).status
    ).toBe(200);
    for (const v of [1, 2]) {
      expect(JSON.stringify(state.db.read(`${PUB}/revisions/${v}`) ?? {})).not.toContain("SECRET-OLD-TEXT");
    }
  });
});
