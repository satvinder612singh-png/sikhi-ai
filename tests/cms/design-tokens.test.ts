import { describe, it, expect } from "vitest";
import {
  contrastRatio,
  contrastWarnings,
  colorOverrideVars,
  normalizeHex,
  sanitizeColorOverrides,
  COLOR_VAR_NAMES,
} from "@/lib/design-tokens";
import { DEFAULT_CMS_VISUAL_TOKENS, sanitizeVisualTokens } from "@/lib/visual-cms";

describe("design tokens", () => {
  it("computes WCAG contrast", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(contrastRatio("#777777", "#808080")).toBeLessThan(1.2);
    expect(contrastRatio("nope", "#fff")).toBe(0);
  });

  it("accepts only valid hex colours", () => {
    expect(normalizeHex("#ABC")).toBe("#aabbcc");
    expect(normalizeHex("red")).toBe("");
    expect(normalizeHex("#12345")).toBe("");
    expect(normalizeHex("url(javascript:alert(1))")).toBe("");
    expect(sanitizeColorOverrides({ accent: "#b45309", text: "expression(x)", evil: "#000000" })).toEqual({ accent: "#b45309" });
    expect(sanitizeColorOverrides(null)).toEqual({});
  });

  it("emits only known CSS variables and never raw input", () => {
    const vars = colorOverrideVars({ accent: "#2563eb", background: "#ffffff", surface: "#f5f5f5", text: "#111111" });
    for (const name of Object.keys(vars)) expect(COLOR_VAR_NAMES).toContain(name);
    expect(vars["--gold-rgb"]).toBe("37 99 235");
    expect(colorOverrideVars({})).toEqual({});
  });

  it("picks readable text for accent-filled buttons", () => {
    const dark = colorOverrideVars({ accent: "#7a3a05" });
    const light = colorOverrideVars({ accent: "#fbbf24" });
    expect(dark["--on-gold"]).toBe("#ffffff");
    expect(light["--on-gold"]).toBe("#14120f");
    expect(contrastRatio(dark["--on-gold"], "#7a3a05")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(light["--on-gold"], "#fbbf24")).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps muted text readable", () => {
    const vars = colorOverrideVars({ background: "#ffffff", text: "#444444" });
    expect(contrastRatio(vars["--theme-text-muted"], "#ffffff")).toBeGreaterThanOrEqual(4.5);
  });

  it("warns on low contrast only", () => {
    expect(contrastWarnings({ text: "#aaaaaa", background: "#ffffff" })).toHaveLength(1);
    expect(contrastWarnings({ text: "#111111", background: "#ffffff", accent: "#b45309" })).toHaveLength(0);
  });

  it("sanitizes the new token fields and back-fills old saved states", () => {
    const old = { cardRadius: "md" }; // saved before the extension
    const t = sanitizeVisualTokens(old);
    expect(t.motion).toBe(DEFAULT_CMS_VISUAL_TOKENS.motion);
    expect(t.colors).toEqual({});
    const bad = sanitizeVisualTokens({ motion: "wild", headingFont: "comic", colors: { accent: "#zzz" } });
    expect(bad.motion).toBe("subtle");
    expect(bad.headingFont).toBe("theme");
    expect(bad.colors).toEqual({});
    const ok = sanitizeVisualTokens({ motion: "none", colors: { accent: "#2563EB" } });
    expect(ok.motion).toBe("none");
    expect(ok.colors).toEqual({ accent: "#2563eb" });
  });
});
