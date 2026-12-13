import { describe, it, expect } from "vitest";
import { sanitizeReadingPrefs, DEFAULT_GURBANI_READING_PREFS, effectiveLayers, READING_SURFACES } from "@/lib/reader-prefs";
import { contrastRatio } from "@/lib/design-tokens";

describe("gurbani reading prefs", () => {
  it("falls back to safe defaults for junk", () => {
    expect(sanitizeReadingPrefs(null)).toEqual(DEFAULT_GURBANI_READING_PREFS);
    expect(sanitizeReadingPrefs({ textSize: "huge", surface: "neon", focus: "yes" })).toEqual(DEFAULT_GURBANI_READING_PREFS);
  });
  it("keeps valid values", () => {
    const p = sanitizeReadingPrefs({ textSize: "2xl", surface: "sepia", showTeeka: false, focus: true });
    expect(p.textSize).toBe("2xl");
    expect(p.surface).toBe("sepia");
    expect(p.showTeeka).toBe(false);
    expect(p.focus).toBe(true);
  });
  it("focus mode keeps Gurmukhi plus one translation layer", () => {
    expect(effectiveLayers({ ...DEFAULT_GURBANI_READING_PREFS, focus: true })).toEqual({ transliteration: false, teeka: false, english: true });
    expect(effectiveLayers({ ...DEFAULT_GURBANI_READING_PREFS, focus: true, showEnglish: false })).toEqual({ transliteration: false, teeka: true, english: false });
  });
  it("every reading surface is AAA for text, muted text and accent", () => {
    for (const [name, s] of Object.entries(READING_SURFACES)) {
      expect(contrastRatio(s.text, s.bg), `${name} text`).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(s.muted, s.bg), `${name} muted`).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(s.accent, s.bg), `${name} accent`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
