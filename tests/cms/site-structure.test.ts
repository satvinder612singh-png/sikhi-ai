import { describe, expect, it } from "vitest";
import { SITE_GROUPS, groupForPath, CANONICAL_STUDIO_PATH } from "@/lib/site-structure";
import { DEFAULT_CMS_NAVIGATION } from "@/lib/visual-cms";
import { safeNextPath } from "@/lib/safe-redirect";

describe("site structure", () => {
  it("lists every destination once", () => {
    const hrefs = SITE_GROUPS.flatMap((g) => g.items.map((i) => i.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
  it("keeps the eight heritage pages under Heritage and the six learning pages under Learn", () => {
    const g = (id: string) => SITE_GROUPS.find((x) => x.id === id)!.items.map((i) => i.href);
    expect(g("heritage")).toEqual(["/history", "/matriarchs", "/library", "/sources", "/exhibitions", "/knowledge-graph", "/digitisation", "/research"]);
    expect(g("learn")).toEqual(["/learn", "/khoji", "/foundations", "/gurmukhi", "/dictionary", "/games"]);
  });
  it("finds the group for a path, including deep links", () => {
    expect(groupForPath("/gurmukhi")?.id).toBe("learn");
    expect(groupForPath("/history/some-event")?.id).toBe("heritage");
    expect(groupForPath("/")).toBeNull();
  });
  it("has one studio address", () => {
    expect(CANONICAL_STUDIO_PATH).toBe("/studio");
  });
  it("primary navigation targets the group homes", () => {
    const header = DEFAULT_CMS_NAVIGATION.filter((n) => n.location === "header").map((n) => n.href);
    expect(header).toEqual(["/", ...SITE_GROUPS.map((g) => g.home)].filter((h) => h !== "/studio"));
  });
  it("sign-in falls back to the homepage, never an external address", () => {
    expect(safeNextPath(undefined)).toBe("/");
    expect(safeNextPath("https://evil.example/x")).toBe("/");
    expect(safeNextPath("/sangat?tab=lounge")).toBe("/sangat?tab=lounge");
  });
});
