/** Websites named as sources: a removal must really take one off the site, and must be undoable. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, jsonRequest, resetState, signInAs, state } from "./helpers/mock-admin";

vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("./helpers/mock-admin")).publicContentCacheFactory());
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import * as route from "@/app/api/approved-sources/route";

const URL_ = "https://site.test/api/approved-sources", STUDY = "src-study-sikhi";
const founder = () => signInAs({ uid: "founder", email: FOUNDER_EMAIL });
const get = async (query = "") => { const res = await route.GET(new Request(URL_ + query)); return { status: res.status, ...(await res.json()) }; };
const names = async () => (await get()).sources.map((s: { name: string }) => s.name);
const remove = (id: string) => route.DELETE(new Request(`${URL_}?id=${id}`, { method: "DELETE" }));
const putBack = (id: string) => route.PATCH(jsonRequest(URL_, { method: "PATCH", body: { id } }));

beforeEach(() => { resetState(); founder(); });

describe("outside websites", () => {
  it("starts without the two the Founder took off, and lets the Founder put them back", async () => {
    expect((await names()).join()).not.toMatch(/Bunga|Manglacharan/);
    expect((await get("?all=1")).sources.filter((s: { is_active: boolean }) => !s.is_active).map((s: { name: string }) => s.name)).toEqual(["Bunga Azaadi", "Manglacharan"]);
    expect((await putBack("src-manglacharan")).status).toBe(200);
    expect(await names()).toContain("Manglacharan");
  });
  it("really removes a built-in website, and removing them all does not bring any back", async () => {
    expect(await names()).toContain("Study Sikhi");
    expect((await remove(STUDY)).status).toBe(200);
    expect(await names()).not.toContain("Study Sikhi");
    for (const s of (await get()).sources) await remove(s.id);
    expect(await names()).toEqual([]);
  });
  it("keeps the others when one is added", async () => {
    const before = await names();
    expect((await route.POST(jsonRequest(URL_, { body: { name: "Synthetic site", url: "https://site.example.org" } }))).status).toBe(201);
    expect((await names()).sort()).toEqual([...before, "Synthetic site"].sort());
  });
  it("says so when there is nothing to remove", async () => { expect((await remove("nothing-like-this")).status).toBe(404); });
  it("lets only the Founder change the list or see what was removed", async () => {
    for (const [session, status] of [[null, 401], [{ uid: "v", email: "v@example.test", role: "sevadar" as const }, 403]] as const) {
      signInAs(session);
      const before = JSON.stringify([...state.db.docs]);
      expect((await get("?all=1")).status).toBe(status);
      expect((await remove(STUDY)).status).toBe(status);
      expect((await putBack("src-manglacharan")).status).toBe(status);
      expect(JSON.stringify([...state.db.docs])).toBe(before);
    }
  });
});
