import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/safe-redirect";

// Default fallback is "/" since Fix Pack 1 (c50b511, reliable sign-in redirect); it was "/ask" before.
describe("safeNextPath", () => {
  it("keeps same-site relative paths, including query and hash", () => {
    expect(safeNextPath("/ask")).toBe("/ask");
    expect(safeNextPath("/profile?tab=posts#top")).toBe("/profile?tab=posts#top");
  });
  it("falls back when empty or missing", () => {
    expect(safeNextPath(null)).toBe("/");
    expect(safeNextPath(undefined)).toBe("/");
    expect(safeNextPath("")).toBe("/");
    expect(safeNextPath("", "/home")).toBe("/home");
  });
  it("rejects absolute, protocol-relative and backslash redirects", () => {
    for (const bad of ["https://evil.example", "http://evil.example/x", "//evil.example", "/\\evil.example", "\\\\evil.example", "javascript:alert(1)", "evil.example", "ask"]) {
      expect(safeNextPath(bad)).toBe("/");
    }
    expect(safeNextPath("//evil.example", "/safe")).toBe("/safe");
  });
  it("never redirects back to a sign-in page (avoids a login loop)", () => {
    for (const loop of ["/login", "/login/", "/login?next=/ask", "/auth", "/auth#x", "/auth/"]) {
      expect(safeNextPath(loop)).toBe("/");
    }
    expect(safeNextPath("/login", "/sangat")).toBe("/sangat");
    expect(safeNextPath("/login-help")).toBe("/login-help");
    expect(safeNextPath("/authors")).toBe("/authors");
  });
});
