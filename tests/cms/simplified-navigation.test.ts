import { describe, expect, it } from "vitest";
import { DEFAULT_CMS_NAVIGATION } from "@/lib/visual-cms";

describe("default menus are simple and do not repeat each other", () => {
  const visible = DEFAULT_CMS_NAVIGATION.filter((n) => n.visible);
  const header = visible.filter((n) => n.location === "header" || n.location === "both");
  const footer = visible.filter((n) => n.location === "footer" || n.location === "both");

  it("the header holds the six main destinations", () => {
    expect(header.map((n) => n.href)).toEqual(["/", "/learn", "/heritage", "/granths", "/sangat", "/publications"]);
  });
  it("the footer never repeats a header link", () => {
    const headerHrefs = new Set(header.map((n) => n.href));
    expect(footer.filter((n) => headerHrefs.has(n.href))).toEqual([]);
  });
  it("nothing was deleted: every earlier destination is still in the list and reachable", () => {
    const hrefs = new Set(visible.map((n) => n.href));
    for (const h of ["/", "/learn", "/heritage", "/granths", "/sangat", "/publications", "/qna", "/news", "/matriarchs", "/games", "/explore"]) expect(hrefs.has(h), h).toBe(true);
  });
  it("ids and hrefs are unique", () => {
    expect(new Set(DEFAULT_CMS_NAVIGATION.map((n) => n.id)).size).toBe(DEFAULT_CMS_NAVIGATION.length);
    expect(new Set(DEFAULT_CMS_NAVIGATION.map((n) => n.href)).size).toBe(DEFAULT_CMS_NAVIGATION.length);
  });
});
