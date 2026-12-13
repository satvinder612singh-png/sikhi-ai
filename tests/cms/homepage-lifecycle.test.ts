import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, resetState, signInAs, state } from "../security/helpers/mock-admin";

vi.mock("@/lib/firebase/admin", async () => (await import("../security/helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("../security/helpers/mock-admin")).publicContentCacheFactory());

import { GET, POST } from "@/app/api/cms/route";
import { NextRequest } from "next/server";

const post = (body: unknown) =>
  POST(new NextRequest("https://site.test/api/cms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
const get = (qs = "") => GET(new NextRequest(`https://site.test/api/cms${qs}`));

type Pub = { version: number; slots: Record<string, { text?: string }>; sections: Record<string, { order?: number; hidden?: boolean; removed?: boolean; custom?: unknown }> };
const publicState = async () => ((await (await get("?fresh=1")).json()) as { published: Pub }).published;
const editorState = async () => (await (await get("?mode=editor")).json()) as { published: Pub; draft: (Pub & { draftVersion: number; draftRevision: string }) | null };

// The homepage's real section keys (components/home/editorial-home.tsx, app/sangat/page.tsx).
const HOME = ["home.begin", "home.paths", "home.journey", "home.heritage"];

describe("homepage editing lifecycle, through the real /api/cms handlers", () => {
  beforeEach(() => {
    resetState();
    state.db.seed("site_settings/visual_cms", { version: 1, slots: {}, pages: [], navigation: [] });
    signInAs({ uid: "f1", email: FOUNDER_EMAIL });
  });

  it("edit words, hide, move and remove: draft survives a refresh, publish reaches visitors, restore and rollback work", async () => {
    // 1. Edit + hide + move + remove, saved as ONE draft (no single mode declared).
    const edit = {
      slots: { "home.begin.title": { text: "Welcome, friend" } },
      sections: { "home.paths": { hidden: true }, "home.journey": { order: 0 }, "home.heritage": { removed: true, hidden: true } },
    };
    let res = await post({ action: "save_draft", expectedDraftRevision: null, expectedVersion: 1, ...edit });
    expect(res.status).toBe(200);

    // 2. "Refresh" the editor: the draft is still there; visitors still see the OLD site.
    const ed = await editorState();
    expect(ed.draft?.slots["home.begin.title"]?.text).toBe("Welcome, friend");
    expect(ed.draft?.sections["home.paths"]?.hidden).toBe(true);
    expect(ed.draft?.sections["home.heritage"]?.removed).toBe(true);
    expect((await publicState()).slots["home.begin.title"]).toBeUndefined();
    expect((await publicState()).sections["home.paths"]).toBeUndefined();

    // 3. Publish. A fresh public read ("refresh") now carries every change.
    // Publish from the same session, which owns the draft it saved (it names the draft version it replaces).
    res = await post({ action: "publish", expectedVersion: 1, expectedDraftRevision: ed.draft!.draftRevision, ...edit });
    expect(res.status).toBe(200);
    const live = await publicState();
    expect(live.version).toBe(2);
    expect(live.slots["home.begin.title"].text).toBe("Welcome, friend");
    expect(live.sections["home.paths"].hidden).toBe(true);
    expect(live.sections["home.journey"].order).toBe(0);
    expect(live.sections["home.heritage"]).toMatchObject({ removed: true, hidden: true });

    // 4. Restore the removed section and show the hidden one again, then publish.
    const restore = { slots: edit.slots, sections: { "home.paths": { hidden: false }, "home.journey": { order: 0 }, "home.heritage": { removed: false, hidden: false } } };
    res = await post({ action: "publish", expectedVersion: 2, ...restore });
    expect(res.status).toBe(200);
    const restored = await publicState();
    expect(restored.sections["home.heritage"]?.removed).toBeFalsy();
    expect(restored.sections["home.paths"]?.hidden).toBeFalsy();

    // 5. Roll back to version 2 (the hidden/removed layout), and it is live again.
    res = await post({ action: "rollback", expectedVersion: 3, targetVersion: 2 });
    expect(res.status).toBe(200);
    const rolled = await publicState();
    expect(rolled.sections["home.heritage"]?.removed).toBe(true);
  });

  it("a stale editor cannot overwrite a newer publish", async () => {
    const res = await post({ action: "publish", expectedVersion: 1, sections: { "home.paths": { hidden: true } } });
    expect(res.status).toBe(200);
    const stale = await post({ action: "publish", expectedVersion: 1, sections: { "home.journey": { hidden: true } } });
    expect(stale.status).toBe(409);
  });

  it("members and anonymous visitors cannot hide or remove homepage sections", async () => {
    signInAs({ uid: "m1", email: "member@example.test" });
    const res = await post({ action: "publish", expectedVersion: 1, sections: { "home.paths": { hidden: true } } });
    expect([401, 403]).toContain(res.status);
    expect((await publicState()).sections["home.paths"]).toBeUndefined();
  });

  it("every editorial homepage key is a valid section key the sanitiser keeps", async () => {
    const res = await post({ action: "publish", expectedVersion: 1, sections: Object.fromEntries(HOME.map((k, i) => [k, { order: i * 5 }])) });
    expect(res.status).toBe(200);
    const live = await publicState();
    for (const k of HOME) expect(live.sections[k], k).toBeDefined();
  });
});
