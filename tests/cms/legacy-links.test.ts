import { describe, expect, it } from "vitest";
import { legacyDestination } from "@/lib/legacy-links";
import { safeNextPath } from "@/lib/safe-redirect";

describe("legacy links keep every query parameter", () => {
  it("/write -> /studio, repeated parameters kept in order", () => {
    expect(legacyDestination("/write", "?ref=a&x=1&x=2&empty=")).toBe("/studio?ref=a&x=1&x=2&empty=");
    expect(legacyDestination("/write", "")).toBe("/studio");
    expect(legacyDestination("/write/", "?x=1")).toBe("/studio?x=1");
  });
  it("/auth -> /login, keeps next and everything else; defaults next to /sangat", () => {
    expect(legacyDestination("/auth", "?next=%2Flearn%3Fa%3D1&error=callback&x=1&x=2")).toBe("/login?next=%2Flearn%3Fa%3D1&error=callback&x=1&x=2");
    expect(legacyDestination("/auth", "")).toBe("/login?next=%2Fsangat");
  });
  it("old homepage Lounge links go to /sangat with channel and extras", () => {
    expect(legacyDestination("/", "?tab=lounge&channel=diaspora-talk&x=1&x=2")).toBe("/sangat?tab=lounge&channel=diaspora-talk&x=1&x=2");
    expect(legacyDestination("/", "?tab=sikhinterest")).toBe("/sangat?tab=sikhinterest");
  });
  it("old SikhStacks links go to /publications with every parameter", () => {
    expect(legacyDestination("/", "?tab=sikhstacks&article=abc&x=1&x=2")).toBe("/publications?tab=sikhstacks&article=abc&x=1&x=2");
    expect(legacyDestination("/sangat", "?tab=sikhstacks&compose=1")).toBe("/publications?tab=sikhstacks&compose=1");
    expect(legacyDestination("/sangat", "?article=abc")).toBe("/publications?article=abc");
    expect(legacyDestination("/", "?article=a%20b")).toBe("/publications?article=a+b");
  });
  it("current addresses are left alone", () => {
    expect(legacyDestination("/sangat", "?tab=lounge&channel=x")).toBeNull();
    expect(legacyDestination("/", "")).toBeNull();
    expect(legacyDestination("/", "?utm_source=mail")).toBeNull();
    expect(legacyDestination("/publications", "?tab=sikhstacks")).toBeNull();
    expect(legacyDestination("/learn", "?tab=quiz")).toBeNull();
  });
  it("sign-in never returns to a sign-in page and never leaves the site", () => {
    expect(safeNextPath("/login?next=/")).toBe("/");
    expect(safeNextPath("/auth")).toBe("/");
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("/learn?tab=quiz&x=1&x=2")).toBe("/learn?tab=quiz&x=1&x=2");
  });
});
