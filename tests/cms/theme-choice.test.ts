import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { THEME_BAR, THEME_CHOICES, themeChoice } from "@/lib/theme-choice";
import { WAYS } from "@/components/discover/start-here";

describe("three simple looks", () => {
  it("offers light, dark and blue, and moves old choices to the nearest one", () => {
    expect(THEME_CHOICES).toEqual(["ivory", "obsidian", "sapphire"]);
    expect(["parchment", "indigo", "emerald", "sapphire", "brown", null].map(themeChoice)).toEqual(["ivory", "obsidian", "obsidian", "sapphire", null, null]);
  });
  it("uses plain white, with the same colours in the first paint", () => {
    expect(THEME_BAR.ivory).toBe("#ffffff");
    const layout = readFileSync("app/layout.tsx", "utf8"); for (const c of Object.values(THEME_BAR)) expect(layout).toContain(c);
    for (const f of ["app/discover.css", "app/dictionary/dictionary.css"]) expect(readFileSync(f, "utf8")).toContain("--dp-bg: #ffffff");
    expect(layout).toContain('viewportFit: "cover"');
  });
  it("starts Discover with six ways in, each to its own page", () => { expect(new Set(WAYS.map((w) => w.href)).size).toBe(6); });
});
