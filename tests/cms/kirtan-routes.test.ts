import { describe, expect, it } from "vitest";
import { routeNeedsKirtanData } from "@/lib/kirtan-routes";

describe("Kirtan data is loaded only where it is used", () => {
  it("loads on Kirtan-using pages", () => {
    for (const p of ["/granths", "/granths/read/x", "/nitnem", "/admin", "/workspace", "/sangat", "/u/someone"]) expect(routeNeedsKirtanData(p), p).toBe(true);
  });
  it("does not load on unrelated public pages", () => {
    for (const p of ["/", "/sikhinterest", "/sikhstacks", "/dictionary", "/explore", "/learn", "/foundations", "/news", "/games", "/qna", "/login", "/p/custom-page", "/history", "/granthsx"]) expect(routeNeedsKirtanData(p), p).toBe(false);
  });
});
