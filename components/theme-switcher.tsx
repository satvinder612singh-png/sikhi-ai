"use client";

import React, { useState, useEffect, useRef } from "react";
import { useLocale } from "@/components/locale-provider";
import {
  BG_EFFECT_CHANGED_EVENT,
  BG_EFFECT_STORAGE_KEY,
} from "@/components/ambient-background";
import type {
  BackgroundEffectId,
  SiteDefaultThemeId,
} from "@/lib/admin-command";

export type SikhiThemeId = SiteDefaultThemeId;

export type SikhiThemeOption = {
  id: SikhiThemeId;
  name: string;
  shortLabel: string;
  subtitle: string;
  bgPreview: string;
  surfacePreview: string;
  accentPreview: string;
  isDark: boolean;
};

export const SIKHI_THEMES: SikhiThemeOption[] = [
  {
    id: "indigo",
    name: "Midnight Heritage",
    shortLabel: "Midnight",
    subtitle: "Charcoal sanctuary with warm antique gold",
    bgPreview: "#0F1115",
    surfacePreview: "#171B24",
    accentPreview: "#E5A93C",
    isDark: true,
  },
  {
    id: "emerald",
    name: "Emerald Sanctuary",
    shortLabel: "Emerald",
    subtitle: "Deep forest green with restrained gold",
    bgPreview: "#09130F",
    surfacePreview: "#102019",
    accentPreview: "#D9B158",
    isDark: true,
  },
  {
    id: "sapphire",
    name: "Royal Sapphire",
    shortLabel: "Sapphire",
    subtitle: "Deep indigo navy with luminous gold",
    bgPreview: "#0A1120",
    surfacePreview: "#111D34",
    accentPreview: "#E0B45A",
    isDark: true,
  },
  {
    id: "ivory",
    name: "Ivory Editorial",
    shortLabel: "Ivory",
    subtitle: "Crisp warm editorial paper for daytime reading",
    bgPreview: "#FAF8F5",
    surfacePreview: "#FFFFFF",
    accentPreview: "#B45309",
    isDark: false,
  },
  {
    id: "parchment",
    name: "Puratan Parchment",
    shortLabel: "Parchment",
    subtitle: "Soft archival manuscript tone for long study",
    bgPreview: "#F3EAD8",
    surfacePreview: "#FAF3E3",
    accentPreview: "#9A4E0B",
    isDark: false,
  },
  {
    id: "obsidian",
    name: "Titanium OLED",
    shortLabel: "OLED",
    subtitle: "Pure high-contrast dark mode for OLED screens",
    bgPreview: "#000000",
    surfacePreview: "#0A0A0A",
    accentPreview: "#F5C451",
    isDark: true,
  },
];

const BG_OPTIONS: { id: BackgroundEffectId; label: string }[] = [
  { id: "watermark", label: "Heritage Emblem" },
  { id: "aurora", label: "Soft Aurora" },
  { id: "ambient_glow", label: "Ambient Glow" },
  { id: "minimal", label: "Minimal Solid" },
  { id: "pure_oled", label: "Pure Black" },
  { id: "off", label: "Off" },
];

const THEME_STORAGE_KEY = "learn_sikhi_theme_v2";
const FONT_SCALE_STORAGE_KEY = "learn_sikhi_font_scale_v1";
const GURMUKHI_SCALE_STORAGE_KEY = "learn_sikhi_gurmukhi_scale_v1";
const REDUCED_MOTION_STORAGE_KEY = "learn_sikhi_reduced_motion_v1";

type FontScaleId = "compact" | "standard" | "comfortable" | "large";
type GurmukhiScaleId = "standard" | "comfortable" | "large";

const FONT_SCALE_OPTIONS: { id: FontScaleId; label: string }[] = [
  { id: "compact", label: "Compact" },
  { id: "standard", label: "Standard" },
  { id: "comfortable", label: "Comfortable" },
  { id: "large", label: "Large" },
];

const GURMUKHI_SCALE_OPTIONS: { id: GurmukhiScaleId; label: string }[] = [
  { id: "standard", label: "Standard" },
  { id: "comfortable", label: "Relaxed" },
  { id: "large", label: "Large" },
];
const VALID_THEME_IDS: SikhiThemeId[] = [
  "ivory",
  "parchment",
  "indigo",
  "emerald",
  "sapphire",
  "obsidian",
];
const DARK_THEME_IDS = new Set<SikhiThemeId>([
  "indigo",
  "emerald",
  "sapphire",
  "obsidian",
]);

function applyThemeToDocument(nextTheme: SikhiThemeId) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.setAttribute("data-theme", nextTheme);
  const isDark = DARK_THEME_IDS.has(nextTheme);
  root.classList.toggle("dark", isDark);
  root.style.colorScheme = isDark ? "dark" : "light";
  // Clear any stale inline CSS variable overrides so semantic theme tokens govern cleanly
  root.style.removeProperty("--bg-primary");
  root.style.removeProperty("--bg-surface");
  root.style.removeProperty("--card-bg");
  root.style.removeProperty("--text-primary");
}

export function ThemeSwitcher({
  compactBelow2xl = false,
}: {
  compactBelow2xl?: boolean;
}) {
  const { locale, setLocale, t } = useLocale();
  const [theme, setTheme] = useState<SikhiThemeId>("ivory");
  const [bgEffect, setBgEffect] = useState<BackgroundEffectId>("watermark");
  const [fontScale, setFontScale] = useState<FontScaleId>("standard");
  const [gurmukhiScale, setGurmukhiScale] = useState<GurmukhiScaleId>("standard");
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);
  const [hasUserOverride, setHasUserOverride] = useState(false);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const syncFromDomOrStorage = () => {
      try {
        const savedBg = window.localStorage.getItem(BG_EFFECT_STORAGE_KEY);
        const attrBg = document.documentElement.getAttribute("data-bg-effect");
        if (savedBg) setBgEffect(savedBg as BackgroundEffectId);
        else if (attrBg) setBgEffect(attrBg as BackgroundEffectId);

        const savedFont = window.localStorage.getItem(FONT_SCALE_STORAGE_KEY) as FontScaleId | null;
        const domFont = document.documentElement.getAttribute("data-font-scale") as FontScaleId | null;
        if (savedFont && FONT_SCALE_OPTIONS.some((o) => o.id === savedFont)) {
          setFontScale(savedFont);
          document.documentElement.setAttribute("data-font-scale", savedFont);
        } else if (domFont && FONT_SCALE_OPTIONS.some((o) => o.id === domFont)) {
          setFontScale(domFont);
        }

        const savedGurmukhi = window.localStorage.getItem(GURMUKHI_SCALE_STORAGE_KEY) as GurmukhiScaleId | null;
        if (savedGurmukhi && GURMUKHI_SCALE_OPTIONS.some((o) => o.id === savedGurmukhi)) {
          setGurmukhiScale(savedGurmukhi);
          document.documentElement.setAttribute("data-gurmukhi-scale", savedGurmukhi);
        }

        const savedRm = window.localStorage.getItem(REDUCED_MOTION_STORAGE_KEY) === "true";
        setReducedMotion(savedRm);
        if (savedRm) document.documentElement.setAttribute("data-reduced-motion", "true");
        else document.documentElement.removeAttribute("data-reduced-motion");

        const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
        if (saved && VALID_THEME_IDS.includes(saved as SikhiThemeId)) {
          setTheme(saved as SikhiThemeId);
          setHasUserOverride(true);
          applyThemeToDocument(saved as SikhiThemeId);
          return;
        }
      } catch {
        // ignore
      }
      const domTheme = document.documentElement.getAttribute("data-theme");
      const effective: SikhiThemeId =
        domTheme && VALID_THEME_IDS.includes(domTheme as SikhiThemeId)
          ? (domTheme as SikhiThemeId)
          : "ivory";
      setTheme(effective);
      setHasUserOverride(false);
      applyThemeToDocument(effective);
    };

    syncFromDomOrStorage();

    const onThemeEvent = (e: Event) => {
      const detail = (
        e as CustomEvent<{ theme?: SikhiThemeId; source?: string }>
      ).detail;
      if (detail?.theme && VALID_THEME_IDS.includes(detail.theme)) {
        setTheme(detail.theme);
        if (detail.source === "user") setHasUserOverride(true);
        if (detail.source === "site_default") setHasUserOverride(false);
      } else {
        syncFromDomOrStorage();
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY || e.key === BG_EFFECT_STORAGE_KEY) {
        syncFromDomOrStorage();
      }
    };

    window.addEventListener("learnsikhi-theme-changed", onThemeEvent);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("learnsikhi-theme-changed", onThemeEvent);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const selectTheme = (nextTheme: SikhiThemeId) => {
    setTheme(nextTheme);
    setHasUserOverride(true);
    applyThemeToDocument(nextTheme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // ignore
    }
    window.dispatchEvent(
      new CustomEvent("learnsikhi-theme-changed", {
        detail: { theme: nextTheme, source: "user" },
      })
    );
  };

  const selectBgEffect = (nextBg: BackgroundEffectId) => {
    setBgEffect(nextBg);
    setHasUserOverride(true);
    document.documentElement.setAttribute("data-bg-effect", nextBg);
    try {
      window.localStorage.setItem(BG_EFFECT_STORAGE_KEY, nextBg);
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event(BG_EFFECT_CHANGED_EVENT));
  };

  const selectFontScale = (next: FontScaleId) => {
    setFontScale(next);
    setHasUserOverride(true);
    document.documentElement.setAttribute("data-font-scale", next);
    try {
      window.localStorage.setItem(FONT_SCALE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event("learnsikhi-a11y-changed"));
  };

  const selectGurmukhiScale = (next: GurmukhiScaleId) => {
    setGurmukhiScale(next);
    setHasUserOverride(true);
    document.documentElement.setAttribute("data-gurmukhi-scale", next);
    try {
      window.localStorage.setItem(GURMUKHI_SCALE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event("learnsikhi-a11y-changed"));
  };

  const toggleReducedMotionPref = (enable: boolean) => {
    setReducedMotion(enable);
    setHasUserOverride(true);
    if (enable) {
      document.documentElement.setAttribute("data-reduced-motion", "true");
    } else {
      document.documentElement.removeAttribute("data-reduced-motion");
    }
    try {
      if (enable) {
        window.localStorage.setItem(REDUCED_MOTION_STORAGE_KEY, "true");
      } else {
        window.localStorage.removeItem(REDUCED_MOTION_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event("learnsikhi-a11y-changed"));
  };

  const resetToSiteDefault = () => {
    try {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
      window.localStorage.removeItem(BG_EFFECT_STORAGE_KEY);
      window.localStorage.removeItem(FONT_SCALE_STORAGE_KEY);
      window.localStorage.removeItem(GURMUKHI_SCALE_STORAGE_KEY);
      window.localStorage.removeItem(REDUCED_MOTION_STORAGE_KEY);
    } catch {
      // ignore
    }
    document.documentElement.removeAttribute("data-font-scale");
    document.documentElement.removeAttribute("data-gurmukhi-scale");
    document.documentElement.removeAttribute("data-reduced-motion");
    setFontScale("standard");
    setGurmukhiScale("standard");
    setReducedMotion(false);
    window.dispatchEvent(new Event("learnsikhi-a11y-changed"));
    const siteDefault = document.documentElement.getAttribute(
      "data-site-default-theme"
    );
    const nextTheme: SikhiThemeId =
      siteDefault && VALID_THEME_IDS.includes(siteDefault as SikhiThemeId)
        ? (siteDefault as SikhiThemeId)
        : "ivory";
    const siteBg =
      document.documentElement.getAttribute("data-site-default-bg") ||
      "watermark";
    document.documentElement.setAttribute("data-bg-effect", siteBg);
    setBgEffect(siteBg as BackgroundEffectId);
    setTheme(nextTheme);
    setHasUserOverride(false);
    applyThemeToDocument(nextTheme);
    window.dispatchEvent(
      new CustomEvent("learnsikhi-theme-changed", {
        detail: { theme: nextTheme, source: "site_default" },
      })
    );
    window.dispatchEvent(new Event(BG_EFFECT_CHANGED_EVENT));
    setOpen(false);
  };

  const currentObj =
    SIKHI_THEMES.find((t) => t.id === theme) || SIKHI_THEMES[3];

  return (
    <div ref={containerRef} className="relative inline-block text-left">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`${currentObj.shortLabel}: ${t("a11y.appearance_selector")}`}
        title={`Theme: ${currentObj.name}`}
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
          color: "var(--text-primary)",
        }}
        className={
          compactBelow2xl
            ? "whitespace-nowrap shrink-0 inline-flex h-8 2xl:h-auto items-center gap-1.5 2xl:gap-2 rounded-lg border px-2 2xl:px-3 py-1.5 text-xs font-medium transition-colors duration-150 hover:border-[var(--accent-primary)] focus:outline-none"
            : "whitespace-nowrap shrink-0 inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors duration-150 hover:border-[var(--accent-primary)] focus:outline-none"
        }
      >
        <span
          className="h-3.5 w-3.5 rounded-full border border-black/15 dark:border-white/20 shrink-0"
          style={{
            backgroundColor: currentObj.bgPreview,
            boxShadow: `inset 0 0 0 2px ${currentObj.accentPreview}`,
          }}
        />
        <span className={compactBelow2xl ? "hidden 2xl:inline" : ""}>
          {currentObj.shortLabel}
        </span>
      </button>

      {open && (
        <div
          role="menu"
          style={{
            backgroundColor: "var(--modal-bg)",
            borderColor: "var(--modal-border)",
            color: "var(--text-primary)",
            boxShadow: "var(--modal-highlight)",
          }}
          className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl border p-3 backdrop-blur-xl z-[45] space-y-3"
        >
          {/* Accessible Interface Language Selector (EN / ਪੰਜਾਬੀ) */}
          <div
            style={{ borderColor: "var(--border-subtle)" }}
            className="border-b pb-2.5 space-y-1.5"
          >
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="px-1.5 text-[11px] font-semibold uppercase tracking-wider"
            >
              {t("a11y.language_label")}
            </p>
            <div className="grid grid-cols-2 gap-1.5 px-1">
              {(
                [
                  { code: "en", label: "English" },
                  { code: "pa", label: "ਪੰਜਾਬੀ (ਗੁਰਮੁਖੀ)" },
                ] as const
              ).map((langOpt) => {
                const active = locale === langOpt.code;
                return (
                  <button
                    key={langOpt.code}
                    type="button"
                    onClick={() => setLocale(langOpt.code)}
                    aria-pressed={active}
                    lang={langOpt.code}
                    style={{
                      backgroundColor: active
                        ? "var(--accent-primary)"
                        : "var(--bg-tertiary)",
                      color: active ? "var(--cta-text)" : "var(--text-primary)",
                      borderColor: active
                        ? "var(--accent-primary)"
                        : "var(--border-subtle)",
                    }}
                    className={`min-h-[38px] rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                      langOpt.code === "pa" ? "font-gurmukhi" : ""
                    }`}
                  >
                    {langOpt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="px-1.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider"
            >
              {t("a11y.reading_theme")}
            </p>
            <div className="grid grid-cols-1 gap-1">
              {SIKHI_THEMES.map((item) => {
                const active = item.id === theme;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    onClick={() => selectTheme(item.id)}
                    style={{
                      backgroundColor: active
                        ? "var(--bg-tertiary)"
                        : "transparent",
                      borderColor: active
                        ? "var(--accent-primary)"
                        : "transparent",
                    }}
                    className="w-full rounded-xl px-2.5 py-2 text-left transition-colors duration-150 flex items-center gap-2.5 border hover:bg-[var(--bg-tertiary)]"
                  >
                    {/* Visual mini preview swatch (no hex codes or internal keys) */}
                    <span
                      className="h-7 w-9 rounded-lg border border-black/15 dark:border-white/15 shrink-0 p-1 flex flex-col justify-between"
                      style={{ backgroundColor: item.bgPreview }}
                    >
                      <span
                        className="h-1.5 w-5 rounded-full"
                        style={{ backgroundColor: item.accentPreview }}
                      />
                      <span
                        className="h-2 w-full rounded-sm"
                        style={{ backgroundColor: item.surfacePreview }}
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">
                          {item.name}
                        </span>
                        {active && (
                          <span
                            className="text-[11px] font-bold shrink-0"
                            style={{ color: "var(--accent-text, var(--accent-primary))" }}
                          >
                            Active
                          </span>
                        )}
                      </div>
                      <p
                        className="text-[11px] leading-snug truncate"
                        style={{ color: "var(--theme-text-muted)" }}
                      >
                        {item.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div
            style={{ borderColor: "var(--border-subtle)" }}
            className="border-t pt-2.5 space-y-1.5"
          >
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="px-1.5 text-[11px] font-semibold uppercase tracking-wider"
            >
              {t("a11y.background_effect")}
            </p>
            <div className="flex flex-wrap gap-1.5 px-1">
              {BG_OPTIONS.map((opt) => {
                const active = bgEffect === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => selectBgEffect(opt.id)}
                      style={{
                        backgroundColor: active
                          ? "var(--accent-primary)"
                          : "var(--bg-tertiary)",
                        color: active ? "var(--cta-text)" : "var(--text-primary)",
                        borderColor: active
                          ? "var(--accent-primary)"
                          : "var(--border-subtle)",
                      }}
                      className="min-h-[36px] rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors"
                    >
                      {opt.label}
                    </button>
                  );
                })}
            </div>
          </div>

          {/* Reading Size, Gurmukhi Script Scale & Reduced Motion */}
          <div
            style={{ borderColor: "var(--border-subtle)" }}
            className="border-t pt-2.5 space-y-2.5"
          >
            <div className="space-y-1.5">
              <p
                style={{ color: "var(--theme-text-muted)" }}
                className="px-1.5 text-[11px] font-semibold uppercase tracking-wider"
              >
                {t("a11y.reading_text_size")}
              </p>
              <div className="flex flex-wrap gap-1.5 px-1">
                {FONT_SCALE_OPTIONS.map((opt) => {
                  const active = fontScale === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => selectFontScale(opt.id)}
                      aria-pressed={active}
                      style={{
                        backgroundColor: active
                          ? "var(--accent-primary)"
                          : "var(--bg-tertiary)",
                        color: active ? "var(--cta-text)" : "var(--text-primary)",
                        borderColor: active
                          ? "var(--accent-primary)"
                          : "var(--border-subtle)",
                      }}
                      className="min-h-[36px] rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors"
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <p
                style={{ color: "var(--theme-text-muted)" }}
                className="px-1.5 text-[11px] font-semibold uppercase tracking-wider"
              >
                {t("a11y.gurmukhi_size")}
              </p>
              <div className="flex flex-wrap gap-1.5 px-1">
                {GURMUKHI_SCALE_OPTIONS.map((opt) => {
                  const active = gurmukhiScale === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => selectGurmukhiScale(opt.id)}
                      aria-pressed={active}
                      style={{
                        backgroundColor: active
                          ? "var(--accent-primary)"
                          : "var(--bg-tertiary)",
                        color: active ? "var(--cta-text)" : "var(--text-primary)",
                        borderColor: active
                          ? "var(--accent-primary)"
                          : "var(--border-subtle)",
                      }}
                      className="min-h-[36px] rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors"
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 px-1.5 pt-0.5">
              <span
                style={{ color: "var(--theme-text-muted)" }}
                className="text-[11px] font-semibold uppercase tracking-wider"
              >
                {t("a11y.reduced_motion")}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={reducedMotion}
                onClick={() => toggleReducedMotionPref(!reducedMotion)}
                style={{
                  backgroundColor: reducedMotion
                    ? "var(--accent-primary)"
                    : "var(--bg-tertiary)",
                  color: reducedMotion
                    ? "var(--cta-text)"
                    : "var(--text-primary)",
                  borderColor: reducedMotion
                    ? "var(--accent-primary)"
                    : "var(--border-subtle)",
                }}
                className="min-h-[36px] rounded-lg border px-3 py-1 text-[11px] font-bold transition-colors"
              >
                {reducedMotion ? t("a11y.reduced_on") : t("a11y.system_default")}
              </button>
            </div>
          </div>

          {hasUserOverride && (
            <button
              type="button"
              role="menuitem"
              onClick={resetToSiteDefault}
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--accent-text, var(--accent-primary))",
              }}
              className="w-full rounded-xl border-t pt-2.5 pb-1 text-center text-xs font-semibold hover:underline"
            >
              {t("a11y.reset_site_default")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
