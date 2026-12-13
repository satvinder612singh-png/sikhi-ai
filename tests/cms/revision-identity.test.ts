/**
 * Fix Pack 3 regressions, through the real /api/cms route handlers (in-memory Firestore double whose transactions
 * run one at a time, as Firestore's serializable transactions behave). Each "tab" is a snapshot of what that editor
 * loaded; requests are sent exactly as a stale tab would send them.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, resetState, signInAs, state } from "../security/helpers/mock-admin";

vi.mock("@/lib/firebase/admin", async () => (await import("../security/helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("../security/helpers/mock-admin")).publicContentCacheFactory());

import { GET, POST } from "@/app/api/cms/route";
import { NextRequest } from "next/server";

const PUB = "site_settings/visual_cms";
const DRAFT = "site_settings/visual_cms_draft";
type Any = Record<string, any>;
const post = (body: unknown) =>
  POST(new NextRequest("https://site.test/api/cms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
const editor = async () => (await (await GET(new NextRequest("https://site.test/api/cms?mode=editor"))).json()) as { published: Any; draft: Any | null; draftBase: Any | null };
const pub = () => state.db.read(PUB) as Any;
/** The live identity as the server reads it (older stored states without one read as legacy-v<version>). */
const liveRev = () => pub().revisionId ?? `legacy-v${pub().version}`;
const draftDoc = () => state.db.read(DRAFT) as Any | undefined;
const founder = () => signInAs({ uid: "f1", email: FOUNDER_EMAIL });
const words = (t: string) => ({ "home.begin.title": { text: t } });

/** A browser tab: remembers what it loaded, and sends that with every write (as the editor does). */
async function openTab() {
  const s = await editor();
  return {
    expectedVersion: s.published.version as number,
    expectedRevisionId: s.published.revisionId as string,
    expectedDraftRevision: (s.draft?.draftRevision ?? null) as string | null,
    baseRevisionId: (s.draft ? s.draft.basePublishedRevision : s.published.revisionId) as string,
    draftCounter: (s.draft?.draftVersion ?? 0) as number,
  };
}
const saveDraft = (tab: Any, text: string) => post({ action: "save_draft", ...tab, slots: words(text) });
const publish = (tab: Any, text: string) => post({ action: "publish", ...tab, slots: words(text) });
const status = async (p: Promise<Response>) => (await p).status;

beforeEach(() => {
  resetState();
  state.db.seed(PUB, { version: 1, slots: words("Original"), pages: [], editorPermissions: { pageEditorCanPublish: false } });
  founder();
});

describe("draft identities are unique and never reused", () => {
  it("every save gets a new identity, and a discarded-then-recreated draft never gets an old one back", async () => {
    const seen = new Set<string>();
    let tab = await openTab();
    for (const t of ["a", "b", "c"]) {
      expect(await status(saveDraft(tab, t))).toBe(200);
      seen.add(draftDoc()!.draftRevision);
      tab = await openTab();
    }
    expect(seen.size).toBe(3);
    expect(await status(post({ action: "discard_draft", expectedDraftRevision: tab.expectedDraftRevision }))).toBe(200);
    tab = await openTab();
    expect(await status(saveDraft(tab, "recreated"))).toBe(200);
    expect(draftDoc()!.draftVersion).toBe(1); // the display counter restarts...
    expect(seen.has(draftDoc()!.draftRevision)).toBe(false); // ...the identity never does
  });
});

describe("discard and recreate: an old tab can never touch the replacement draft", () => {
  let tabA: Any;
  let replacement: Any;
  beforeEach(async () => {
    const t0 = await openTab();
    expect(await status(saveDraft(t0, "First draft"))).toBe(200);
    tabA = await openTab(); // tab A sees draft #1 (counter 1)
    const tabB = await openTab();
    expect(await status(post({ action: "discard_draft", expectedDraftRevision: tabB.expectedDraftRevision }))).toBe(200);
    expect(await status(saveDraft(await openTab(), "Replacement draft"))).toBe(200); // counter is 1 again
    replacement = structuredClone(draftDoc()!);
    expect(replacement.draftVersion).toBe(tabA.draftCounter);
    expect(replacement.draftRevision).not.toBe(tabA.expectedDraftRevision);
  });
  const untouched = () => {
    expect(draftDoc()).toEqual(replacement);
    expect(pub().version).toBe(1);
  };

  it("stale Save Draft: 409, replacement unchanged", async () => {
    const res = await saveDraft(tabA, "Tab A overwrite");
    expect(res.status).toBe(409);
    expect((await res.json()).conflictKind).toBe("draft");
    untouched();
  });
  it("stale Save Draft using only the old counter (which matches again): 409, replacement unchanged", async () => {
    const { expectedDraftRevision: _r, ...noRevision } = tabA;
    void _r;
    expect(await status(post({ action: "save_draft", ...noRevision, expectedDraftVersion: tabA.draftCounter, slots: words("counter") }))).toBe(409);
    untouched();
  });
  it("stale Publish: 409, replacement unchanged, nothing published", async () => {
    expect(await status(publish(tabA, "Tab A publish"))).toBe(409);
    untouched();
  });
  it("stale Discard: 409, replacement unchanged", async () => {
    expect(await status(post({ action: "discard_draft", expectedDraftRevision: tabA.expectedDraftRevision }))).toBe(409);
    expect(await status(post({ action: "discard_draft", expectedDraftVersion: tabA.draftCounter }))).toBe(409);
    untouched();
  });
  it("stale History Rollback: 409, replacement unchanged", async () => {
    expect(await status(post({ action: "rollback", ...tabA, targetVersion: 1 }))).toBe(409);
    untouched();
  });
});

describe("published concurrency: an older tab can never undo newer published changes", () => {
  it("stale Save Draft after another tab published: refused, no draft created", async () => {
    const tabA = await openTab();
    expect(await status(publish(await openTab(), "Published by B"))).toBe(200);
    const res = await saveDraft(tabA, "Old words from A");
    expect(res.status).toBe(409);
    expect((await res.json()).conflictKind).toBe("site");
    expect(draftDoc()).toBeUndefined();
    expect(pub().slots["home.begin.title"].text).toBe("Published by B");
  });
  it("stale Publish after another tab published: refused, newer content kept", async () => {
    const tabA = await openTab();
    expect(await status(publish(await openTab(), "Published by B"))).toBe(200);
    expect(await status(publish(tabA, "Old words from A"))).toBe(409);
    expect(pub().version).toBe(2);
    expect(pub().slots["home.begin.title"].text).toBe("Published by B");
  });
  it("a tab that only updated its version number (not its content) is still refused via its base revision", async () => {
    const tabA = await openTab();
    expect(await status(publish(await openTab(), "Published by B"))).toBe(200);
    const fresh = await openTab();
    // version/revision now current, but the content claims to be built on the old live version
    const res = await post({ action: "save_draft", ...fresh, baseRevisionId: tabA.baseRevisionId, slots: words("Old words from A") });
    expect(res.status).toBe(409);
    expect((await res.json()).conflictKind).toBe("base");
    expect(await status(post({ action: "publish", ...fresh, baseRevisionId: tabA.baseRevisionId, slots: words("Old words from A") }))).toBe(409);
    expect(pub().slots["home.begin.title"].text).toBe("Published by B");
  });
  it("a stale expectedRevisionId is refused even if the version number matches", async () => {
    const tab = await openTab();
    expect(await status(post({ action: "publish", ...tab, expectedRevisionId: "not-the-live-one", slots: words("x") }))).toBe(409);
    expect(pub().version).toBe(1);
  });
  it("stale History Rollback after another publish: refused", async () => {
    expect(await status(publish(await openTab(), "v2"))).toBe(200);
    const tabA = await openTab();
    expect(await status(publish(await openTab(), "v3"))).toBe(200);
    expect(await status(post({ action: "rollback", ...tabA, targetVersion: 1 }))).toBe(409);
    expect(pub().slots["home.begin.title"].text).toBe("v3");
  });
});

describe("multiple consecutive publications and rollbacks", () => {
  it("every version has a new identity; archives keep theirs; a rollback is a new version that names what it restored", async () => {
    const ids: string[] = [pub().revisionId ?? "legacy-v1"];
    for (const t of ["v2", "v3", "v4"]) {
      expect(await status(publish(await openTab(), t))).toBe(200);
      ids.push(pub().revisionId);
    }
    expect(new Set(ids).size).toBe(4);
    const archived2 = state.db.read(`${PUB}/revisions/2`) as Any;
    expect(archived2.revisionId).toBe(ids[1]);
    expect(await status(post({ action: "rollback", ...(await openTab()), targetVersion: 2 }))).toBe(200);
    expect(pub().version).toBe(5);
    expect(pub().slots["home.begin.title"].text).toBe("v2");
    expect(ids).not.toContain(pub().revisionId);
    expect(pub().restoredFrom).toEqual({ version: 2, revisionId: ids[1] });
    // rolling back to the same content twice still gives two distinct identities
    const first = pub().revisionId;
    expect(await status(post({ action: "rollback", ...(await openTab()), targetVersion: 2 }))).toBe(200);
    expect(pub().revisionId).not.toBe(first);
  });
});

describe("simultaneous editing and publication", () => {
  it("never ends with a draft built on an older live version, whichever request lands first", async () => {
    for (let i = 0; i < 12; i++) {
      resetState();
      state.db.seed(PUB, { version: 1, slots: words("Original"), pages: [] });
      founder();
      const tabA = await openTab();
      const tabB = await openTab();
      const reqs = [saveDraft(tabA, `A${i}`), publish(tabB, `B${i}`)];
      const [a, b] = await Promise.all(i % 2 ? reqs : reqs.reverse());
      const codes = [a.status, b.status].sort();
      expect(codes).toEqual([200, 409]); // exactly one wins
      const d = draftDoc();
      if (d) expect(d.basePublishedRevision).toBe(liveRev());
    }
  });
  it("five tabs saving from the same view at once: one draft wins, the rest are refused", async () => {
    const tab = await openTab();
    const results = await Promise.all([1, 2, 3, 4, 5].map((n) => saveDraft(tab, `tab ${n}`)));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(4);
  });
});

describe("other changes keep an open draft valid (and give it a new identity)", () => {
  it("restoring from the recycle bin adds the item to the open draft too, so publishing the draft keeps it", async () => {
    state.db.seed(PUB, { ...pub(), pages: [{ slug: "kept", title: "Kept", template: "blank", blocks: [] }] });
    expect(await status(post({ action: "publish", mode: "management", ...(await openTab()), slots: pub().slots, pages: [] }))).toBe(200);
    const binId = pub().recycleBin[0].id;
    expect(await status(saveDraft(await openTab(), "draft words"))).toBe(200);
    const before = draftDoc()!.draftRevision;
    const r = await post({ action: "restore_recycled", itemId: binId, ...(await openTab()) });
    expect(r.status).toBe(200);
    const d = draftDoc()!;
    expect(d.draftRevision).not.toBe(before);
    expect(d.basePublishedRevision).toBe(pub().revisionId);
    expect(Object.keys(d.pages)).toContain("kept");
    const tab = await openTab();
    expect(await status(post({ action: "publish", ...tab, slots: d.slots, pages: d.pages }))).toBe(200);
    expect(Object.keys(pub().pages)).toContain("kept");
  });
  it("changing editor permissions re-bases the draft; a tab with the old view must refresh", async () => {
    expect(await status(saveDraft(await openTab(), "draft words"))).toBe(200);
    const old = await openTab();
    expect(await status(post({ action: "update_permissions", editorPermissions: { pageEditorCanPublish: true } }))).toBe(200);
    expect(draftDoc()!.basePublishedRevision).toBe(pub().revisionId);
    expect(draftDoc()!.slots["home.begin.title"].text).toBe("draft words");
    expect(await status(saveDraft(old, "old view"))).toBe(409);
    expect(await status(saveDraft(await openTab(), "fresh view"))).toBe(200);
  });
});

describe("drafts saved before this fix that sit on an older live version", () => {
  it("must be re-based before they can be saved or published; the editor is given the version they were built on", async () => {
    state.db.seed(`${PUB}/revisions/1`, { version: 1, savedAt: "x", savedBy: "f", state: { slots: words("Original"), pages: [] } });
    state.db.seed(PUB, { version: 2, slots: words("Live v2"), pages: [] });
    state.db.seed(DRAFT, { version: 0, baseVersion: 1, draftVersion: 1, updatedAt: "2026-01-01", slots: words("Old draft"), pages: [] });
    const s = await editor();
    expect(s.draftBase?.version).toBe(1);
    const tab = await openTab();
    expect((await (await saveDraft(tab, "Old draft edited")).json()).conflictKind).toBe("base");
    expect(await status(publish(tab, "Old draft edited"))).toBe(409);
    // after an explicit re-base the editor states the content is built on the live version
    expect(await status(post({ action: "save_draft", ...tab, baseRevisionId: s.published.revisionId, slots: words("Rebased") }))).toBe(200);
    expect(draftDoc()!.basePublishedRevision).toBe(pub().revisionId ?? s.published.revisionId);
  });
});

describe("roles", () => {
  const attempts = async () => {
    const tab = { expectedVersion: 1, expectedDraftRevision: null };
    return Promise.all([
      status(post({ action: "save_draft", ...tab, slots: words("x") })),
      status(post({ action: "publish", ...tab, slots: words("x") })),
      status(post({ action: "discard_draft", expectedDraftRevision: null })),
      status(post({ action: "rollback", ...tab, targetVersion: 1 })),
    ]);
  };
  it("Scholar and Member cannot write; a signed-out visitor is asked to sign in", async () => {
    signInAs({ uid: "s1", email: "scholar@example.test", role: "scholar" });
    expect(await attempts()).toEqual([403, 403, 403, 403]);
    signInAs({ uid: "m1", email: "member@example.test", role: "member" });
    expect(await attempts()).toEqual([403, 403, 403, 403]);
    signInAs(null);
    expect(await attempts()).toEqual([401, 401, 401, 401]);
    expect(pub().version).toBe(1);
    expect(draftDoc()).toBeUndefined();
  });
  it("a Page Editor can save a draft but not publish or roll back without delegated permission", async () => {
    signInAs({ uid: "pe1", email: "editor@example.test", role: "page_editor" });
    const tab = await openTab();
    expect(await status(post({ action: "save_draft", mode: "content", ...tab, slots: words("editor words") }))).toBe(200);
    const t2 = await openTab();
    expect(await status(post({ action: "publish", ...t2, slots: words("editor words") }))).toBe(403);
    expect(await status(post({ action: "rollback", ...t2, targetVersion: 1 }))).toBe(403);
    expect(pub().version).toBe(1);
  });
});
