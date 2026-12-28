import type { SiteDefaultThemeId } from "@/lib/admin-command";

/** The three looks a reader can choose. The keys are the ones already saved in readers' browsers. */
export const THEME_CHOICES = ["ivory", "obsidian", "sapphire"] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];
/** Looks that are no longer offered, and the nearest one that is. */
const NEAREST: Partial<Record<SiteDefaultThemeId, ThemeChoice>> = { parchment: "ivory", indigo: "obsidian", emerald: "obsidian" };
export const themeChoice = (raw: unknown): ThemeChoice | null => (THEME_CHOICES as readonly unknown[]).includes(raw) ? (raw as ThemeChoice) : NEAREST[raw as SiteDefaultThemeId] ?? null;
export const isDarkChoice = (t: ThemeChoice) => t !== "ivory";
export const THEME_BAR: Record<ThemeChoice, string> = { ivory: "#ffffff", obsidian: "#000000", sapphire: "#0a1120" };
/** "only" asks phones and apps not to recolour the page themselves. Older browsers ignore it and keep the first value. */
export function paintTheme(t: ThemeChoice) {
  const root = document.documentElement, scheme = isDarkChoice(t) ? "dark" : "light";
  root.setAttribute("data-theme", t);
  root.classList.toggle("dark", isDarkChoice(t));
  root.style.colorScheme = scheme;
  root.style.colorScheme = `only ${scheme}`;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", THEME_BAR[t]));
}
