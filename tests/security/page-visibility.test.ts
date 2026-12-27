/** Hiding whole pages: decided on the server, by the Founder only, and always undoable. */
import { existsSync, readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, jsonRequest, resetState, signInAs, state } from "./helpers/mock-admin";

vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("./helpers/mock-admin")).publicContentCacheFactory());
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`redirect ${to}`); } }));

import sitemap from "@/app/sitemap";
import * as route from "@/app/api/founder/pages/route";
import { DEFAULT_HIDDEN_PAGES, HIDEABLE_PAGES, isClosedHref, openHref } from "@/lib/page-visibility";
import { hideableLayout, readHiddenPages } from "@/lib/page-visibility-server";

const URL_ = "https://site.test/api/founder/pages";
const turn = (page: unknown, hide: unknown) => route.POST(jsonRequest(URL_, { body: { page, hide } }));
const open = (page: string) => hideableLayout(page)({ children: "words" }).then(() => "open", (e: Error) => e.message);

beforeEach(() => { resetState(); signInAs({ uid: "founder", email: FOUNDER_EMAIL }); });

describe("hiding a page", () => {
  it("starts with Sources hidden and everything else open", async () => {
    expect(await readHiddenPages()).toEqual(["/sources"]);
    expect(await open("/sources")).toBe("redirect /khoji");
    for (const p of HIDEABLE_PAGES.filter((x) => x !== "/sources")) expect(await open(p), p).toBe("open");
    expect((await sitemap()).some((e) => e.url.endsWith("/sources"))).toBe(false);
  });
  it("hides and shows a page at once", async () => {
    expect((await turn("/history", true)).status).toBe(200);
    expect(await open("/history")).toBe("redirect /khoji");
    expect((await sitemap()).some((e) => e.url.endsWith("/history"))).toBe(false);
    expect((await turn("/sources", false)).status).toBe(200);
    expect(await open("/sources")).toBe("open");
    await turn("/history", false);
    expect(await readHiddenPages()).toEqual([]);
  });
  it("never leaves a visitor going in circles", async () => {
    for (const p of HIDEABLE_PAGES) await turn(p, true);
    for (const p of HIDEABLE_PAGES) expect(await open(p), p).toBe("redirect /");
  });
  it("refuses pages that must stay open, and odd requests", async () => {
    for (const p of ["/", "/privacy", "/admin", "/login", "/khoji/map", "", 7]) expect((await turn(p, true)).status, String(p)).toBe(400);
    expect((await turn("/history", "yes")).status).toBe(400);
  });
  it("is for the Founder only", async () => {
    for (const [session, status] of [[null, 401], [{ uid: "e", email: "e@example.test", role: "page_editor" as const }, 403], [{ uid: "f", email: FOUNDER_EMAIL, viaCookie: true }, 401]] as const) {
      signInAs(session);
      const before = JSON.stringify([...state.db.docs]);
      expect((await turn("/history", true)).status).toBe(status);
      expect((await route.GET(new Request(URL_))).status).toBe(status);
      expect(JSON.stringify([...state.db.docs])).toBe(before);
    }
  });
  it("has a server check in front of every page that can be hidden", () => {
    for (const p of HIDEABLE_PAGES) { expect(existsSync(`app${p}/layout.tsx`), p).toBe(true); const s = readFileSync(`app${p}/layout.tsx`, "utf8"); expect(s, p).toContain(`hideableLayout("${p}")`); expect(s, p).toContain('dynamic = "force-dynamic"'); }
  });
  it("closes every link to a hidden page", () => {
    expect(isClosedHref("/sources?x=1#y", DEFAULT_HIDDEN_PAGES)).toBe(true);
    expect(isClosedHref("/sikhstacks/an-article", ["/sikhstacks"])).toBe(true);
    expect(isClosedHref("https://example.org/sources", DEFAULT_HIDDEN_PAGES)).toBe(false);
    expect(openHref("/khoji", ["/khoji"])).toBe("/history");
    expect(openHref("/sangat", ["/sangat", "/qna", "/circles"])).toBeNull();
  });
});
