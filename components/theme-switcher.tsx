"use client";

import React, { useState, useEffect, useRef } from "react";
import { useLocale } from "@/components/locale-provider";
import { Droplet, Moon, Sun, type LucideIcon } from "lucide-react";
import { LookChoices } from "@/components/reading/reading-look";
import { keepLook } from "@/lib/reading-look";
import { paintTheme, THEME_CHOICES, themeChoice, type ThemeChoice } from "@/lib/theme-choice";

export type SikhiThemeId = ThemeChoice;
const LOOKS: Record<ThemeChoice, { en: string; pa: string; icon: LucideIcon; bg: string; ink: string }> = {
  ivory: { en: "Light", pa: "ਚਾਨਣ", icon: Sun, bg: "#ffffff", ink: "#c2620a" },
  obsidian: { en: "Dark", pa: "ਹਨੇਰਾ", icon: Moon, bg: "#000000", ink: "#f5f2eb" },
  sapphire: { en: "Blue", pa: "ਨੀਲਾ", icon: Droplet, bg: "#14264a", ink: "#9cc0ff" },
};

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
function applyThemeToDocument(nextTheme: SikhiThemeId) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  paintTheme(nextTheme);
  // Clear any stale inline CSS variable overrides so semantic theme tokens govern cleanly
  root.style.removeProperty("--bg-primary");
  root.style.removeProperty("--bg-surface");
  root.style.removeProperty("--card-bg");
  root.style.removeProperty("--text-primary");
}

/** `inline` shows the three choices in place, for menus on a phone, where a second pop-up would run off the screen. */
export function ThemeSwitcher({
  compactBelow2xl = false,
  inline = false,
}: {
  compactBelow2xl?: boolean;
  inline?: boolean;
}) {
  const { locale, setLocale, t } = useLocale();
  const [theme, setTheme] = useState<SikhiThemeId>("ivory");
  const [fontScale, setFontScale] = useState<FontScaleId>("standard");
  const [gurmukhiScale, setGurmukhiScale] = useState<GurmukhiScaleId>("standard");
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);
  const [hasUserOverride, setHasUserOverride] = useState(false);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const syncFromDomOrStorage = () => {
      try {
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

        const saved = themeChoice(window.localStorage.getItem(THEME_STORAGE_KEY));
        if (saved) {
          setTheme(saved);
          setHasUserOverride(true);
          applyThemeToDocument(saved);
          return;
        }
      } catch {
        // ignore
      }
      const effective: SikhiThemeId = themeChoice(document.documentElement.getAttribute("data-theme")) ?? "ivory";
      setTheme(effective);
      setHasUserOverride(false);
      applyThemeToDocument(effective);
    };

    syncFromDomOrStorage();

    const onThemeEvent = (e: Event) => {
      const detail = (
        e as CustomEvent<{ theme?: SikhiThemeId; source?: string }>
      ).detail;
      const next = themeChoice(detail?.theme);
      if (next) {
        setTheme(next);
        if (detail?.source === "user") setHasUserOverride(true);
        if (detail?.source === "site_default") setHasUserOverride(false);
      } else {
        syncFromDomOrStorage();
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY) {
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
      window.localStorage.removeItem(FONT_SCALE_STORAGE_KEY);
      window.localStorage.removeItem(GURMUKHI_SCALE_STORAGE_KEY);
      window.localStorage.removeItem(REDUCED_MOTION_STORAGE_KEY);
    } catch {
      // ignore
    }
    keepLook({ font: null, size: "m" });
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
    const nextTheme: SikhiThemeId = themeChoice(siteDefault) ?? "ivory";
    setTheme(nextTheme);
    setHasUserOverride(false);
    applyThemeToDocument(nextTheme);
    window.dispatchEvent(
      new CustomEvent("learnsikhi-theme-changed", {
        detail: { theme: nextTheme, source: "site_default" },
      })
    );
    setOpen(false);
  };

  const name = (id: ThemeChoice) => (locale === "pa" ? LOOKS[id].pa : LOOKS[id].en), Icon = LOOKS[theme].icon;
  const choices = (
    <div role="group" aria-label={t("a11y.reading_theme")} className="grid grid-cols-3 gap-2">
      {THEME_CHOICES.map((id) => {
        const active = id === theme, L = LOOKS[id];
        return (
          <button key={id} type="button" aria-pressed={active} onClick={() => selectTheme(id)} style={{ borderColor: active ? "var(--accent-primary)" : "var(--border-subtle)", color: "var(--text-primary)" }} className="flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-2xl border-2 px-2 py-2 text-sm font-semibold">
            <span aria-hidden="true" style={{ backgroundColor: L.bg, color: L.ink }} className="grid h-11 w-11 place-items-center rounded-full border border-black/20 dark:border-white/30"><L.icon className="h-6 w-6" /></span>
            {name(id)}
          </button>
        );
      })}
    </div>
  );
  if (inline) return <div className="w-full max-w-sm space-y-2">{choices}<details><summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-semibold">{locale === "pa" ? "ਅੱਖਰ ਅਤੇ ਆਕਾਰ" : "Font and text size"}</summary><LookChoices /></details></div>;

  return (
    <div ref={containerRef} className="relative inline-block text-left">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`${name(theme)}: ${t("a11y.appearance_selector")}`}
        title={name(theme)}
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
          color: "var(--text-primary)",
        }}
        className={
          compactBelow2xl
            ? "whitespace-nowrap shrink-0 inline-flex h-10 w-10 2xl:h-auto 2xl:w-auto justify-center items-center gap-1.5 2xl:gap-2 rounded-full border 2xl:px-3 py-1.5 text-xs font-medium transition-colors duration-150 hover:border-[var(--accent-primary)] focus:outline-none"
            : "whitespace-nowrap shrink-0 inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors duration-150 hover:border-[var(--accent-primary)] focus:outline-none"
        }
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className={compactBelow2xl ? "hidden 2xl:inline" : ""}>{name(theme)}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t("a11y.appearance_selector")}
          style={{
            backgroundColor: "var(--modal-bg)",
            borderColor: "var(--modal-border)",
            color: "var(--text-primary)",
            boxShadow: "var(--modal-highlight)",
          }}
          className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] sm:w-80 max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-2xl border p-3 backdrop-blur-xl z-[45] space-y-3"
        >
          {choices}
          <div style={{ borderColor: "var(--border-subtle)" }} className="border-t px-1.5 pt-3"><LookChoices /></div>
          <details>
            <summary className="flex min-h-[44px] cursor-pointer items-center px-1.5 text-sm font-semibold">{locale === "pa" ? "ਅੱਖਰਾਂ ਦਾ ਆਕਾਰ ਤੇ ਭਾਸ਼ਾ" : "Text size and language"}<span aria-hidden="true" className="ml-auto">▾</span></summary>
            <div className="space-y-3">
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
          </details>
        </div>
      )}
    </div>
  );
}
