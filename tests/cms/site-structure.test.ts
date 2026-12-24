import { describe, expect, it } from "vitest";
import { SITE_GROUPS, groupForPath, CANONICAL_STUDIO_PATH } from "@/lib/site-structure";
import { DEFAULT_CMS_NAVIGATION } from "@/lib/visual-cms";
import { safeNextPath } from "@/lib/safe-redirect";

describe("site structure (research-first)", () => {
  it("lists every destination once", () => {
    const hrefs = SITE_GROUPS.flatMap((g) => g.items.map((i) => i.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
  it("organises active sections around Research, Education, Publishing, and Collaboration", () => {
    expect(SITE_GROUPS.map((g) => g.id)).toEqual(["research", "learn", "publications", "sangat"]);
    const g = (id: string) => SITE_GROUPS.find((x) => x.id === id)!.items.map((i) => i.href);
    expect(g("research")).toEqual(["/khoji", "/research", "/sources", "/history", "/knowledge-graph", "/digitisation", "/library"]);
    expect(g("learn")).toEqual(["/learn", "/dictionary", "/gurmukhi", "/exhibitions"]);
    expect(g("publications")).toEqual(["/sikhstacks", "/sikhinterest", "/studio"]);
    expect(g("sangat")).toEqual(["/sangat", "/qna", "/circles"]);
  });
  it("finds the group for a path, including deep links, and excludes removed routes", () => {
    expect(groupForPath("/gurmukhi")?.id).toBe("learn");
    expect(groupForPath("/history/some-event")?.id).toBe("research");
    expect(groupForPath("/granths")).toBeNull();
    expect(groupForPath("/nitnem")).toBeNull();
    expect(groupForPath("/foundations")).toBeNull();
    expect(groupForPath("/")).toBeNull();
  });
  it("has one studio address", () => {
    expect(CANONICAL_STUDIO_PATH).toBe("/studio");
  });
  it("primary navigation targets the four research-first group homes", () => {
    const header = DEFAULT_CMS_NAVIGATION.filter((n) => n.location === "header").map((n) => n.href);
    expect(header).toEqual(["/", ...SITE_GROUPS.map((g) => g.home)]);
  });
  it("sign-in falls back to the homepage, never an external address", () => {
    expect(safeNextPath(undefined)).toBe("/");
    expect(safeNextPath("https://evil.example/x")).toBe("/");
    expect(safeNextPath("/sangat?tab=lounge")).toBe("/sangat?tab=lounge");
  });
});
