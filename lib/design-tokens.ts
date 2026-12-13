/**
 * Founder-editable design tokens: pure helpers shared by the CMS sanitizer,
 * the provider (applies CSS variables) and the studio (contrast warnings).
 * No React, no DOM: fully unit-testable.
 */

export type CmsColorOverrides = {
  accent?: string;
  background?: string;
  surface?: string;
  text?: string;
};

export const COLOR_KEYS = ["accent", "background", "surface", "text"] as const;

const HEX_RE = /^#([0-9a-f]{6})$/i;

/** Accepts #rgb or #rrggbb; returns lowercase #rrggbb, or "" if invalid. */
export function normalizeHex(input: unknown): string {
  if (typeof input !== "string") return "";
  const v = input.trim();
  if (/^#[0-9a-f]{3}$/i.test(v)) {
    return ("#" + v[1] + v[1] + v[2] + v[2] + v[3] + v[3]).toLowerCase();
  }
  return HEX_RE.test(v) ? v.toLowerCase() : "";
}

export function sanitizeColorOverrides(raw: unknown): CmsColorOverrides {
  const out: CmsColorOverrides = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const rec = raw as Record<string, unknown>;
  for (const key of COLOR_KEYS) {
    const hex = normalizeHex(rec[key]);
    if (hex) out[key] = hex;
  }
  return out;
}

export function hexToRgb(hex: string): [number, number, number] | null {
  const h = normalizeHex(hex);
  if (!h) return null;
  return [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
}

function rgbToHex([r, g, b]: [number, number, number]): string {
  const c = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Mix `a` toward `b` by t (0..1). */
export function mixHex(a: string, b: string, t: number): string {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  if (!ra || !rb) return a;
  return rgbToHex([
    ra[0] + (rb[0] - ra[0]) * t,
    ra[1] + (rb[1] - ra[1]) * t,
    ra[2] + (rb[2] - ra[2]) * t,
  ]);
}

function luminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio (1..21). Returns 0 when either colour is invalid. */
export function contrastRatio(fg: string, bg: string): number {
  if (!hexToRgb(fg) || !hexToRgb(bg)) return 0;
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

export type ContrastWarning = { id: string; message: string; ratio: number };

/**
 * Warnings for the Founder editor. `resolved` supplies the colour actually in
 * effect for each role (override first, otherwise the active theme's value).
 */
export function contrastWarnings(resolved: {
  text?: string;
  background?: string;
  accent?: string;
}): ContrastWarning[] {
  const out: ContrastWarning[] = [];
  const check = (id: string, fg?: string, bg?: string, min = 4.5, label = "") => {
    if (!fg || !bg) return;
    const ratio = contrastRatio(fg, bg);
    if (ratio > 0 && ratio < min) {
      out.push({
        id,
        ratio: Math.round(ratio * 100) / 100,
        message: `${label} contrast is ${ratio.toFixed(1)}:1; at least ${min}:1 is needed to be comfortably readable.`,
      });
    }
  };
  check("text", resolved.text, resolved.background, 4.5, "Body text on background");
  check("accent", resolved.accent, resolved.background, 4.5, "Accent text and links on background");
  return out;
}

function rgbChannels(hex: string): string {
  const rgb = hexToRgb(hex)!;
  return `${rgb[0]} ${rgb[1]} ${rgb[2]}`;
}

/**
 * CSS custom properties for the colour overrides. Applied inline on <html>,
 * which beats every `html[data-theme=...]` block. Empty object = theme defaults.
 */
export function colorOverrideVars(colors: CmsColorOverrides): Record<string, string> {
  const vars: Record<string, string> = {};
  const { accent, background, surface, text } = colors;
  if (accent && hexToRgb(accent)) {
    const light = mixHex(accent, "#ffffff", 0.18);
    const dark = mixHex(accent, "#000000", 0.22);
    vars["--gold-rgb"] = rgbChannels(accent);
    vars["--gold-light-rgb"] = rgbChannels(light);
    vars["--gold-dark-rgb"] = rgbChannels(dark);
    vars["--saffron-rgb"] = rgbChannels(accent);
    vars["--brand-gold"] = accent;
    vars["--accent-primary"] = accent;
    vars["--accent-text"] = accent;
    vars["--theme-accent-gold"] = accent;
    vars["--cta-from"] = light;
    vars["--cta-to"] = accent;
    // Text on accent-filled buttons: whichever of white / near-black reads better.
    vars["--on-gold"] = contrastRatio("#ffffff", accent) >= contrastRatio("#14120f", accent) ? "#ffffff" : "#14120f";
  }
  if (background && hexToRgb(background)) {
    vars["--bg-primary"] = background;
  }
  if (surface && hexToRgb(surface)) {
    const rgb = hexToRgb(surface)!;
    const glass = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.82)`;
    vars["--bg-surface"] = glass;
    vars["--bg-secondary"] = glass;
    vars["--card-bg"] = glass;
  }
  if (text && hexToRgb(text)) {
    vars["--text-primary"] = text;
    vars["--text-on-surface"] = text;
    vars["--theme-text-primary"] = text;
    // Muted text: keep it a quiet step toward the background, never below AA.
    const bg = background && hexToRgb(background) ? background : null;
    if (bg) {
      let muted = mixHex(text, bg, 0.3);
      if (contrastRatio(muted, bg) < 4.5) muted = text;
      vars["--theme-text-muted"] = muted;
    }
  }
  return vars;
}

export const COLOR_VAR_NAMES: string[] = Array.from(
  new Set(
    [
      colorOverrideVars({ accent: "#b45309", background: "#faf8f5", surface: "#ffffff", text: "#141413" }),
    ].flatMap((o) => Object.keys(o))
  )
);
