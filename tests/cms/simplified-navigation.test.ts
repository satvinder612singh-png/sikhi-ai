import { describe, expect, it } from "vitest";
import { CLOSED_PAGES } from "@/lib/public-feature-gates";
import { DEFAULT_CMS_NAVIGATION } from "@/lib/visual-cms";

describe("default menus are simple, research-first, and do not repeat each other", () => {
  const visible = DEFAULT_CMS_NAVIGATION.filter((n) => n.visible);
  const header = visible.filter((n) => n.location === "header" || n.location === "both");
  const footer = visible.filter((n) => n.location === "footer" || n.location === "both");

  it("the header holds Discover plus the four research-first pillars", () => {
    expect(header.map((n) => n.href)).toEqual(["/", "/khoji", "/learn", "/sikhstacks", "/sangat"]);
  });
  it("the footer never repeats a header link", () => {
    const headerHrefs = new Set(header.map((n) => n.href));
    expect(footer.filter((n) => headerHrefs.has(n.href))).toEqual([]);
  });
  it("removed public sections do not appear in default menus", () => {
    const hrefs = new Set(visible.map((n) => n.href));
    for (const h of ["/granths", "/nitnem", "/foundations", ...Object.keys(CLOSED_PAGES)]) expect(hrefs.has(h), h).toBe(false);
    for (const h of ["/", "/khoji", "/learn", "/sikhstacks", "/sangat", "/research", "/sources", "/dictionary", "/sikhinterest", "/qna", "/circles", "/studio"]) expect(hrefs.has(h), h).toBe(true);
  });
  it("ids and hrefs are unique", () => {
    expect(new Set(DEFAULT_CMS_NAVIGATION.map((n) => n.id)).size).toBe(DEFAULT_CMS_NAVIGATION.length);
    expect(new Set(DEFAULT_CMS_NAVIGATION.map((n) => n.href)).size).toBe(DEFAULT_CMS_NAVIGATION.length);
  });
});
