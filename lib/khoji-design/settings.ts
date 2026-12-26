/**
 * Every visual choice the founder can change in the Design Studio. The Studio builds its controls from this list and
 * the preview pages read the same values, so a new setting needs one entry here and one place that uses it.
 */
import { MAP_LOOKS } from "@/lib/khoji-design/atlas-map";
import type { CanonicalEntity } from "@/lib/knowledge/schema";

export type ThemeSide = "light" | "dark";
type Base = { key: string; label: string; group: GroupId; help?: string };
export type SettingDef = Base &
  (
    | { type: "color"; light: string; dark: string }
    | { type: "range"; value: number; min: number; max: number; step: number; unit?: string }
    | { type: "choice"; value: string; options: { value: string; label: string }[] }
  );
export type GroupId = "general" | "graph" | "atlas" | "library";

export const GROUPS: { id: GroupId; label: string; page: string }[] = [
  { id: "general", label: "General", page: "/khoji-preview" },
  { id: "graph", label: "Knowledge Map", page: "/khoji-preview/map" },
  { id: "atlas", label: "World Atlas", page: "/khoji-preview/atlas" },
  { id: "library", label: "Library", page: "/khoji-preview/library" },
];

/** What a record is, as a reader sees it. The colours of the map, its key and its filters all come from here. */
export const CATEGORIES = [
  { id: "person", label: "People", light: "#8a5a3c", dark: "#d9a884" },
  { id: "place", label: "Places", light: "#2f7a5f", dark: "#74c4a3" },
  { id: "event", label: "Events", light: "#3d6596", dark: "#8db4e2" },
  { id: "gurbani", label: "Gurbani", light: "#a8641a", dark: "#eab25c" },
  { id: "manuscript", label: "Manuscripts", light: "#8b3f55", dark: "#e08ba0" },
  { id: "concept", label: "Ideas", light: "#6d53a3", dark: "#b7a0ea" },
  { id: "community", label: "Communities", light: "#4c7d2f", dark: "#a5cf83" },
  { id: "polity", label: "Kingdoms and institutions", light: "#5f6675", dark: "#aab3c5" },
  { id: "document", label: "Research chapters", light: "#1f6f86", dark: "#7cc5da" },
  { id: "source", label: "Historical sources", light: "#7b6a3e", dark: "#cbb67c" },
] as const;
export type CategoryId = (typeof CATEGORIES)[number]["id"];

export function categoryOf(e: Pick<CanonicalEntity, "id" | "kind" | "tags">): CategoryId {
  for (const t of ["gurbani", "manuscript", "community", "polity", "source"] as const) if (e.tags.includes(t)) return t;
  if (e.id.startsWith("doc-")) return "document";
  if (e.id.startsWith("ms-")) return "manuscript";
  switch (e.kind) {
    case "guru": case "person": return "person";
    case "place": case "site": return "place";
    case "event": return "event";
    case "period": return "polity";
    case "work": case "exhibition": return "manuscript";
    case "publication": return "source";
    default: return "concept";
  }
}

const FONTS = [
  { value: "sans", label: "Inter (clean)" },
  { value: "serif", label: "Cormorant Garamond (classic)" },
  { value: "georgia", label: "Georgia (bookish)" },
  { value: "system", label: "Your computer’s own font" },
];
export const FONT_STACK: Record<string, string> = {
  sans: "var(--ks-font-sans), var(--font-gurmukhi), system-ui, sans-serif",
  serif: "var(--ks-font-serif), var(--font-gurmukhi), Georgia, serif",
  georgia: 'Georgia, "Times New Roman", var(--font-gurmukhi), serif',
  system: 'system-ui, -apple-system, "Segoe UI", var(--font-gurmukhi), sans-serif',
};

export const SETTINGS: SettingDef[] = [
  { key: "theme", label: "Light or dark", group: "general", type: "choice", value: "auto", options: [{ value: "auto", label: "As chosen on the site" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }] },
  { key: "menu", label: "Menu", group: "general", type: "choice", value: "side", options: [{ value: "side", label: "Down the side" }, { value: "top", label: "Along the top" }] },
  { key: "bg", label: "Background", group: "general", type: "color", light: "#f8f9f7", dark: "#0f1319" },
  { key: "surface", label: "Panels", group: "general", type: "color", light: "#ffffff", dark: "#171c25" },
  { key: "ink", label: "Text", group: "general", type: "color", light: "#1a2332", dark: "#eef0ee" },
  { key: "accent", label: "Accent", group: "general", type: "color", light: "#1f5f8b", dark: "#8cc1e6" },
  { key: "headingFont", label: "Heading font", group: "general", type: "choice", value: "serif", options: FONTS },
  { key: "bodyFont", label: "Text font", group: "general", type: "choice", value: "sans", options: FONTS },
  { key: "fontSize", label: "Text size", group: "general", type: "range", value: 16, min: 14, max: 21, step: 0.5, unit: "px" },
  { key: "spacing", label: "Spacing", group: "general", type: "range", value: 1, min: 0.7, max: 1.5, step: 0.05, unit: "×" },
  { key: "borderWidth", label: "Border thickness", group: "general", type: "range", value: 1, min: 0, max: 3, step: 0.5, unit: "px" },
  { key: "borderStrength", label: "Border darkness", group: "general", type: "range", value: 14, min: 4, max: 60, step: 1, unit: "%" },
  { key: "radius", label: "Corner roundness", group: "general", type: "range", value: 12, min: 0, max: 28, step: 1, unit: "px" },
  { key: "readingWidth", label: "Reading width", group: "general", type: "range", value: 68, min: 48, max: 96, step: 1, unit: " characters", help: "Used by every chapter." },

  { key: "nodeSize", label: "Dot size", group: "graph", type: "range", value: 1, min: 0.5, max: 2.4, step: 0.05, unit: "×" },
  ...CATEGORIES.map((c): SettingDef => ({ key: `node.${c.id}`, label: c.label, group: "graph", type: "color", light: c.light, dark: c.dark })),
  { key: "edgeWidth", label: "Line thickness", group: "graph", type: "range", value: 0.7, min: 0.2, max: 3, step: 0.1, unit: "px" },
  { key: "edgeOpacity", label: "Line visibility", group: "graph", type: "range", value: 24, min: 4, max: 90, step: 1, unit: "%" },
  { key: "graphLabels", label: "Names shown", group: "graph", type: "range", value: 45, min: 0, max: 100, step: 5, unit: "%", help: "More names appear as you zoom in." },
  { key: "clusterSpacing", label: "Space between groups", group: "graph", type: "range", value: 1, min: 0.6, max: 2, step: 0.05, unit: "×" },
  { key: "graphDensity", label: "Closeness of dots", group: "graph", type: "range", value: 1, min: 0.6, max: 1.8, step: 0.05, unit: "×" },
  { key: "animation", label: "Movement", group: "graph", type: "range", value: 60, min: 0, max: 100, step: 5, unit: "%", help: "0 keeps the map still." },

  { key: "mapType", label: "Kind of map", group: "atlas", type: "choice", value: "green", options: MAP_LOOKS.map((m) => ({ value: m.id, label: m.label })), help: "What a reader sees first. They can switch with the Map button on the atlas." },
  { key: "groundNames", label: "Names of seas, rivers and mountains", group: "atlas", type: "choice", value: "show", options: [{ value: "show", label: "Show" }, { value: "hide", label: "Hide" }] },
  { key: "dotSize", label: "Dot size (dotted map)", group: "atlas", type: "range", value: 1, min: 0.4, max: 2, step: 0.05, unit: "×" },
  { key: "dotDensity", label: "Dots across the land (dotted map)", group: "atlas", type: "range", value: 1, min: 0.6, max: 1.7, step: 0.05, unit: "×" },
  { key: "land", label: "Land (dotted map)", group: "atlas", type: "color", light: "#a9b8b3", dark: "#48566a" },
  { key: "ocean", label: "Ocean (dotted map)", group: "atlas", type: "color", light: "#f1f5f6", dark: "#0c1118" },
  { key: "marker.documented", label: "Documented place", group: "atlas", type: "color", light: "#1f6f58", dark: "#6cc5a4" },
  { key: "marker.tradition", label: "Journey by tradition", group: "atlas", type: "color", light: "#a8641a", dark: "#eab25c" },
  { key: "marker.disputed", label: "Disputed place", group: "atlas", type: "color", light: "#a83246", dark: "#ee8b9b" },
  { key: "marker.event", label: "World event", group: "atlas", type: "color", light: "#3d6596", dark: "#8db4e2" },
  { key: "markerSize", label: "Marker size", group: "atlas", type: "range", value: 1, min: 0.5, max: 2, step: 0.05, unit: "×" },
  { key: "routeWidth", label: "Route thickness", group: "atlas", type: "range", value: 1.4, min: 0.5, max: 5, step: 0.1, unit: "px" },
  { key: "routeOpacity", label: "Route visibility", group: "atlas", type: "range", value: 65, min: 10, max: 100, step: 5, unit: "%" },
  { key: "routeDash", label: "Trade route line", group: "atlas", type: "choice", value: "dashed", options: [{ value: "dashed", label: "Dashes" }, { value: "dotted", label: "Dots" }, { value: "solid", label: "Solid" }], help: "Proposed journeys always stay dotted, so they never look like established routes." },
  { key: "atlasLabels", label: "Names shown", group: "atlas", type: "range", value: 45, min: 0, max: 100, step: 5, unit: "%" },

  { key: "articleFont", label: "Chapter font", group: "library", type: "choice", value: "georgia", options: FONTS },
  { key: "articleSize", label: "Chapter text size", group: "library", type: "range", value: 18, min: 15, max: 25, step: 0.5, unit: "px" },
  { key: "lineHeight", label: "Line spacing", group: "library", type: "range", value: 1.72, min: 1.35, max: 2.2, step: 0.01, unit: "×" },
  { key: "paragraphSpacing", label: "Paragraph spacing", group: "library", type: "range", value: 1.05, min: 0.4, max: 2.2, step: 0.05, unit: " lines" },
  { key: "headingStyle", label: "Heading style", group: "library", type: "choice", value: "plain", options: [{ value: "plain", label: "Plain" }, { value: "rule", label: "Line under heading" }, { value: "italic", label: "Italic" }, { value: "accent", label: "Accent colour" }] },
  { key: "headingScale", label: "Heading size", group: "library", type: "range", value: 1, min: 0.8, max: 1.5, step: 0.05, unit: "×" },
  { key: "sidebarWidth", label: "Contents width", group: "library", type: "range", value: 260, min: 200, max: 380, step: 10, unit: "px" },
  { key: "citationStyle", label: "Citations", group: "library", type: "choice", value: "small", options: [{ value: "small", label: "Small raised marks" }, { value: "chip", label: "Boxed codes" }, { value: "underline", label: "Underlined codes" }] },
  { key: "readingLayout", label: "Page layout", group: "library", type: "choice", value: "left", options: [{ value: "left", label: "Contents on the left" }, { value: "right", label: "Contents on the right" }, { value: "centre", label: "Text only, centred" }] },
];

/** Ready-made looks. Each is a starting point: every value can still be changed afterwards. */
export interface DesignLook { id: string; name: string; help: string; settings: Record<string, SettingValue> }
const kinds = (light: string[], dark: string[]) => Object.fromEntries(CATEGORIES.map((c, i) => [`node.${c.id}`, { light: light[i], dark: dark[i] }]));
export const LOOKS: DesignLook[] = [
  { id: "manuscript", name: "Manuscript", help: "Lamp-black pages, old gold and a book face, like a study by candlelight", settings: {
    theme: "dark", bg: { light: "#fbf7ec", dark: "#1b1712" }, surface: { light: "#fffdf6", dark: "#241f18" }, ink: { light: "#2a2118", dark: "#efe6d2" }, accent: { light: "#7d5a12", dark: "#dcb35c" }, headingFont: "serif", bodyFont: "georgia", radius: 5, borderStrength: 17, spacing: 1.1,
    ...kinds(["#9a5a35", "#4f7a4a", "#3d6596", "#a8641a", "#8b3f55", "#6d53a3", "#7a7a2c", "#6b6558", "#1f6f7a", "#8a6a2a"], ["#e2a27c", "#8fbf86", "#8fb3d6", "#f0c667", "#dd8f97", "#bba5dc", "#c3c477", "#b9b09c", "#7fbfc0", "#cfae6d"]),
    edgeOpacity: 26, mapType: "old", "marker.documented": { light: "#1f6f58", dark: "#7fd0a4" }, "marker.tradition": { light: "#a14e12", dark: "#f0b45a" }, articleFont: "georgia", headingStyle: "accent", readingWidth: 66 } },
  { id: "garden", name: "Garden", help: "Fresh greens on white, clear and open", settings: {
    theme: "light", bg: { light: "#f3f8f2", dark: "#0e1712" }, surface: { light: "#ffffff", dark: "#15211a" }, ink: { light: "#16291e", dark: "#e9f2ea" }, accent: { light: "#1f7046", dark: "#86d2a4" }, headingFont: "serif", bodyFont: "sans", radius: 14, mapType: "green", spacing: 1.05 } },
  { id: "river", name: "River night", help: "Deep blue evening with bright water", settings: {
    theme: "dark", bg: { light: "#f2f6fa", dark: "#0c1622" }, surface: { light: "#ffffff", dark: "#13202f" }, ink: { light: "#15283b", dark: "#e8eff6" }, accent: { light: "#1d5f94", dark: "#7cc0ea" }, headingFont: "sans", bodyFont: "sans", radius: 12, mapType: "night" } },
  { id: "plain", name: "Plain", help: "The original quiet design", settings: {} },
];
/** A look is laid over the original design, so nothing from the look before it is left behind. */
export const applyLook = (l: DesignLook): DesignSettings => cleanSettings({ ...DEFAULT_SETTINGS, ...l.settings });

export type SettingValue = string | number | { light: string; dark: string };
export type DesignSettings = Record<string, SettingValue>;
export interface DesignPreset { id: string; name: string; settings: DesignSettings; savedAt: string }
export interface DesignState { version: 1; settings: DesignSettings; presets: DesignPreset[]; activePresetId: string | null; savedAt: string | null }

const byKey = new Map(SETTINGS.map((s) => [s.key, s]));
export const defaultOf = (s: SettingDef): SettingValue => (s.type === "color" ? { light: s.light, dark: s.dark } : s.value);
export const DEFAULT_SETTINGS: DesignSettings = Object.fromEntries(SETTINGS.map((s) => [s.key, defaultOf(s)]));

const HEX = /^#[0-9a-f]{6}$/i;
/** Keeps only known settings with allowed values, so an imported file can never put anything else into a page. */
export function cleanSettings(input: unknown): DesignSettings {
  const out: DesignSettings = { ...DEFAULT_SETTINGS };
  if (!input || typeof input !== "object") return out;
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    const def = byKey.get(key);
    if (!def) continue;
    if (def.type === "color") {
      const v = value as { light?: unknown; dark?: unknown } | null;
      if (v && HEX.test(String(v.light)) && HEX.test(String(v.dark))) out[key] = { light: String(v.light).toLowerCase(), dark: String(v.dark).toLowerCase() };
    } else if (def.type === "range") {
      const n = Number(value);
      if (value !== null && value !== "" && Number.isFinite(n)) out[key] = Math.min(def.max, Math.max(def.min, n));
    } else if (def.options.some((o) => o.value === value)) out[key] = value as string;
  }
  return out;
}

export function cleanState(input: unknown): DesignState {
  const s = (input ?? {}) as Partial<DesignState>;
  const presets = (Array.isArray(s.presets) ? s.presets : []).slice(0, 40).filter((p) => p && typeof p.name === "string" && p.name.trim()).map((p) => ({
    id: String(p.id ?? "").replace(/[^\w-]/g, "").slice(0, 40) || `preset-${p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30)}`,
    name: p.name.trim().slice(0, 60), settings: cleanSettings(p.settings), savedAt: typeof p.savedAt === "string" ? p.savedAt.slice(0, 30) : "",
  }));
  return { version: 1, settings: cleanSettings(s.settings), presets, activePresetId: presets.some((p) => p.id === s.activePresetId) ? s.activePresetId! : null, savedAt: typeof s.savedAt === "string" ? s.savedAt.slice(0, 30) : null };
}

export const num = (s: DesignSettings, key: string) => Number(s[key] ?? DEFAULT_SETTINGS[key]);
export const text = (s: DesignSettings, key: string) => String(s[key] ?? DEFAULT_SETTINGS[key]);
export const color = (s: DesignSettings, key: string, side: ThemeSide) => ((s[key] ?? DEFAULT_SETTINGS[key]) as { light: string; dark: string })[side];

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const alpha = (hex: string, a: number) => `rgba(${rgb(hex).join(", ")}, ${a})`;
const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

/** The page styles for one side of the theme. Existing Khoji screens already read the --dp- names, so they follow too. */
export function cssVariables(s: DesignSettings, side: ThemeSide): Record<string, string> {
  const ink = color(s, "ink", side), accent = color(s, "accent", side), bg = color(s, "bg", side), surface = color(s, "surface", side), border = num(s, "borderStrength") / 100;
  const onAccent = contrast(accent, "#ffffff") >= 4.5 ? "#ffffff" : "#10151d";
  return {
    "--dp-bg": bg, "--dp-surface": surface, "--dp-panel-surface": surface, "--dp-surface-subtle": `color-mix(in srgb, ${ink} 5%, ${surface})`,
    "--dp-ink": ink, "--dp-ink-muted": `color-mix(in srgb, ${ink} 72%, ${bg})`, "--dp-border": alpha(ink, border), "--dp-border-strong": alpha(ink, Math.min(0.9, border * 2)),
    "--dp-link": accent, "--dp-link-hover": accent, "--dp-nav-underline": accent, "--dp-pill-active-bg": accent, "--dp-pill-active-fg": onAccent, "--kp-cta-bg": accent, "--kp-cta-fg": onAccent,
    "--kp-reader-bg": bg, "--kp-reader-paper": surface, "--kp-canvas-bg": bg,
    "--ks-radius": `${num(s, "radius")}px`, "--ks-border": `${num(s, "borderWidth")}px`, "--ks-space": String(num(s, "spacing")), "--ks-size": `${num(s, "fontSize")}px`, "--ks-measure": `${num(s, "readingWidth")}ch`,
    "--ks-body": FONT_STACK[text(s, "bodyFont")], "--ks-heading": FONT_STACK[text(s, "headingFont")], "--font-serif": FONT_STACK[text(s, "headingFont")],
    "--ks-article": FONT_STACK[text(s, "articleFont")], "--ks-article-size": `${num(s, "articleSize")}px`, "--ks-line": String(num(s, "lineHeight")), "--ks-para": `${num(s, "paragraphSpacing")}em`,
    "--ks-heading-scale": String(num(s, "headingScale")), "--ks-sidebar": `${num(s, "sidebarWidth")}px`,
  };
}
