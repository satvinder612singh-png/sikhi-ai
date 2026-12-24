import { describe, expect, it } from "vitest";
import { routeNeedsKirtanData } from "@/lib/kirtan-routes";

describe("Kirtan data is loaded only in private admin management", () => {
  it("loads on /admin", () => {
    expect(routeNeedsKirtanData("/admin")).toBe(true);
    expect(routeNeedsKirtanData("/admin/learning")).toBe(true);
  });
  it("does not load on public pages", () => {
    for (const p of ["/", "/granths", "/granths/read/x", "/nitnem", "/workspace", "/sangat", "/u/someone", "/library", "/sikhinterest", "/sikhstacks", "/dictionary", "/explore", "/learn", "/foundations", "/news", "/games", "/qna", "/login", "/p/custom-page", "/history"]) {
      expect(routeNeedsKirtanData(p), p).toBe(false);
    }
  });
});
