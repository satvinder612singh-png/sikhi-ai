import { describe, expect, it } from "vitest";
import { discoveryHref } from "@/lib/discovery-links";

describe("Discover navigation", () => {
  it("opens the public gallery, stories and discussion from legacy links", () => {
    expect(discoveryHref("/sangat?tab=sikhinterest")).toBe("/sikhinterest");
    expect(discoveryHref("/publications")).toBe("/sikhstacks");
    expect(discoveryHref("/articles/a-b#discussion")).toBe("/sikhstacks/a-b#discussion");
  });
  it("preserves Home, editing, deep links and the reader", () => {
    for (const href of ["/", "/dictionary", "/publications?compose=1", "/publications?article=one", "/sangat?tab=sikhinterest&id=one", "/granths?ang=917", "/studio"]) {
      expect(discoveryHref(href)).toBe(href);
    }
  });
});
