import { describe, expect, it } from "vitest";
import { isSocialRoute, railInitiallyOpen } from "@/lib/member-rail";

describe("Sangat Directory default", () => {
  it("is social only on community routes", () => {
    for (const p of ["/", "/sangat", "/circles", "/u/someone", "/profile"]) expect(isSocialRoute(p), p).toBe(true);
    for (const p of ["/granths", "/granths/read/x", "/learn", "/explore", "/foundations", "/news", "/games", "/sangatx"]) expect(isSocialRoute(p), p).toBe(false);
  });
  it("is collapsed by default on unrelated pages, even if the saved choice is open or the screen is wide", () => {
    expect(railInitiallyOpen({ pathname: "/granths", saved: "open", viewportWidth: 1920 })).toBe(false);
    expect(railInitiallyOpen({ pathname: "/learn", saved: null, viewportWidth: 1920 })).toBe(false);
  });
  it("on social routes honours the saved choice, else opens on wide screens only", () => {
    expect(railInitiallyOpen({ pathname: "/sangat", saved: "closed", viewportWidth: 1920 })).toBe(false);
    expect(railInitiallyOpen({ pathname: "/sangat", saved: "open", viewportWidth: 800 })).toBe(true);
    expect(railInitiallyOpen({ pathname: "/", saved: null, viewportWidth: 1400 })).toBe(false); // editorial homepage: starts collapsed
    expect(railInitiallyOpen({ pathname: "/sangat", saved: null, viewportWidth: 1400 })).toBe(true);
    expect(railInitiallyOpen({ pathname: "/", saved: null, viewportWidth: 1000 })).toBe(false);
  });
});
