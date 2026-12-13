"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Megaphone, X } from "lucide-react";
import {
  DEFAULT_SITE_APPEARANCE,
  type SiteAppearanceSettings,
  type SiteDefaultThemeId,
} from "@/lib/admin-command";
import {
  BG_EFFECT_CHANGED_EVENT,
  BG_EFFECT_STORAGE_KEY,
} from "@/components/ambient-background";
import { useVisualCms } from "@/components/cms/visual-cms-provider";

const APPEARANCE_CACHE_KEY = "learnsikhi_site_appearance_v1";
const APPEARANCE_SYNC_KEY = "learnsikhi_site_appearance_sync_v1";
const THEME_STORAGE_KEY = "learn_sikhi_theme_v2";
const VALID_THEMES: SiteDefaultThemeId[] = [
  "ivory",
  "parchment",
  "indigo",
  "emerald",
  "sapphire",
  "obsidian",
];
const DARK_THEMES = new Set<SiteDefaultThemeId>([
  "indigo",
  "emerald",
  "sapphire",
  "obsidian",
]);
export const SITE_APPEARANCE_UPDATED_EVENT = "learnsikhi-appearance-updated";
export const SITE_THEME_CHANGED_EVENT = "learnsikhi-theme-changed";

function hexLuminance(hex: string): number | null {
  const clean = hex.trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(clean)) return null;
  const r = parseInt(clean.slice(1, 3), 16) / 255;
  const g = parseInt(clean.slice(3, 5), 16) / 255;
  const b = parseInt(clean.slice(5, 7), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function applyAppearanceToDocument(settings: SiteAppearanceSettings) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.setAttribute(
    "data-card-surface",
    settings.card_surface_style || "glass"
  );
  root.setAttribute(
    "data-featured-accent",
    settings.featured_accent || "gold"
  );
  root.setAttribute("data-font-scale", settings.font_scale || "standard");
  root.setAttribute(
    "data-page-transition",
    settings.page_transition || "fade"
  );
  root.setAttribute("data-ui-font", settings.ui_font || "sans");
  root.setAttribute("data-heading-font", settings.heading_font || "serif");
  root.setAttribute("data-reading-font", settings.reading_font || "serif");
  root.setAttribute("data-gurmukhi-font", settings.gurmukhi_font || "noto");

  const defaultBg = settings.background_effect || "watermark";
  root.setAttribute("data-site-default-bg", defaultBg);
  root.setAttribute(
    "data-watermark-pos",
    settings.watermark_position || "bottom_right"
  );
  root.setAttribute(
    "data-bg-intensity",
    settings.effect_intensity || "subtle"
  );
  if (typeof settings.watermark_opacity === "number") {
    root.style.setProperty(
      "--watermark-opacity",
      String(settings.watermark_opacity)
    );
  }
  if (typeof settings.watermark_scale === "number") {
    root.style.setProperty(
      "--watermark-scale",
      String(settings.watermark_scale)
    );
  }
  let userBgOverride: string | null = null;
  try {
    userBgOverride = window.localStorage.getItem(BG_EFFECT_STORAGE_KEY);
  } catch {
    userBgOverride = null;
  }
  if (!userBgOverride) {
    root.setAttribute("data-bg-effect", defaultBg);
    window.dispatchEvent(new Event(BG_EFFECT_CHANGED_EVENT));
  }

  // Single authoritative theme precedence:
  // User's explicit personal preference (`learn_sikhi_theme_v2`) overrides the
  // administrator's default site theme; otherwise apply `settings.default_theme`.
  const adminDefault: SiteDefaultThemeId = VALID_THEMES.includes(
    (settings.default_theme || "ivory") as SiteDefaultThemeId
  )
    ? (settings.default_theme as SiteDefaultThemeId)
    : "ivory";
  root.setAttribute("data-site-default-theme", adminDefault);

  let userOverride: string | null = null;
  try {
    userOverride = window.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    userOverride = null;
  }

  const effectiveTheme =
    userOverride && VALID_THEMES.includes(userOverride as SiteDefaultThemeId)
      ? (userOverride as SiteDefaultThemeId)
      : adminDefault;
  const activeIsDark = DARK_THEMES.has(effectiveTheme);

  if (!userOverride || !VALID_THEMES.includes(userOverride as SiteDefaultThemeId)) {
    root.setAttribute("data-theme", adminDefault);
    root.classList.toggle("dark", activeIsDark);
    root.style.colorScheme = activeIsDark ? "dark" : "light";
    window.dispatchEvent(
      new CustomEvent(SITE_THEME_CHANGED_EVENT, {
        detail: { theme: adminDefault, source: "site_default" },
      })
    );
  }

  // Polarity-safe custom color overrides: NEVER let a saved dark custom color
  // turn a Light theme black (or a light custom color wash out a Dark theme).
  const bgLum = settings.custom_bg_color ? hexLuminance(settings.custom_bg_color) : null;
  const bgCompatible =
    bgLum !== null && (activeIsDark ? bgLum < 0.35 : bgLum > 0.65);
  if (settings.custom_bg_color && bgCompatible) {
    root.style.setProperty("--bg-primary", settings.custom_bg_color);
  } else {
    root.style.removeProperty("--bg-primary");
  }

  const cardLum = settings.custom_card_color
    ? hexLuminance(settings.custom_card_color)
    : null;
  const cardCompatible =
    cardLum !== null && (activeIsDark ? cardLum < 0.38 : cardLum > 0.62);
  if (settings.custom_card_color && cardCompatible) {
    root.style.setProperty("--card-bg", settings.custom_card_color);
    root.style.setProperty("--bg-surface", settings.custom_card_color);
  } else {
    root.style.removeProperty("--card-bg");
    root.style.removeProperty("--bg-surface");
  }

  const textLum = settings.custom_text_color
    ? hexLuminance(settings.custom_text_color)
    : null;
  const textCompatible =
    textLum !== null && (activeIsDark ? textLum > 0.6 : textLum < 0.35);
  if (settings.custom_text_color && textCompatible) {
    root.style.setProperty("--text-primary", settings.custom_text_color);
  } else {
    root.style.removeProperty("--text-primary");
  }
}

/**
 * Authoritative client applicator for `site_settings/appearance`.
 * Fetches via epoch-validated `/api/admin/appearance` and stays in sync across
 * tabs via BroadcastChannel + storage events.
 */
export function SiteAppearanceProvider() {
  const { announcement: cmsAnnouncement } = useVisualCms();
  const [settings, setSettings] = useState<SiteAppearanceSettings>(
    DEFAULT_SITE_APPEARANCE
  );
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const applyNext = (next: SiteAppearanceSettings) => {
      if (!active) return;
      setSettings(next);
      applyAppearanceToDocument(next);
    };

    // Hydrate immediately from session cache to prevent flicker, then always
    // revalidate against epoch-validated `/api/admin/appearance` so admin edits
    // reflect immediately across new sessions and tabs.
    try {
      const raw = window.sessionStorage.getItem(APPEARANCE_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { data?: SiteAppearanceSettings };
        if (parsed?.data) {
          applyNext(parsed.data);
        }
      }
    } catch {
      applyAppearanceToDocument(DEFAULT_SITE_APPEARANCE);
    }

    const fetchAppearance = async () => {
      try {
        const res = await fetch("/api/admin/appearance", { cache: "no-store" });
        const data = await res.json().catch(() => null);
        if (!active || !res.ok || !data?.ok || !data.settings) return;
        const next = data.settings as SiteAppearanceSettings;
        applyNext(next);
        try {
          window.sessionStorage.setItem(
            APPEARANCE_CACHE_KEY,
            JSON.stringify({ ts: Date.now(), data: next })
          );
        } catch {
          // ignore
        }
      } catch {
        // Keep defaults / cached appearance on transient error
      }
    };

    void fetchAppearance();

    // Same-tab update
    const onAppearanceUpdated = (e: Event) => {
      const detail = (e as CustomEvent<SiteAppearanceSettings>).detail;
      if (detail) {
        applyNext(detail);
        try {
          window.sessionStorage.setItem(
            APPEARANCE_CACHE_KEY,
            JSON.stringify({ ts: Date.now(), data: detail })
          );
        } catch {
          // ignore
        }
      } else {
        void fetchAppearance();
      }
    };
    window.addEventListener(SITE_APPEARANCE_UPDATED_EVENT, onAppearanceUpdated);

    // Cross-tab instant sync via storage event
    const onStorage = (e: StorageEvent) => {
      if (e.key === APPEARANCE_SYNC_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as {
            data?: SiteAppearanceSettings;
          };
          if (parsed?.data) applyNext(parsed.data);
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener("storage", onStorage);

    // Cross-tab instant sync via BroadcastChannel
    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel("learnsikhi-site-sync");
        channel.onmessage = (ev) => {
          if (ev.data?.type === "appearance-updated" && ev.data?.settings) {
            applyNext(ev.data.settings as SiteAppearanceSettings);
          }
        };
      }
    } catch {
      // ignore
    }

    return () => {
      active = false;
      window.removeEventListener(
        SITE_APPEARANCE_UPDATED_EVENT,
        onAppearanceUpdated
      );
      window.removeEventListener("storage", onStorage);
      try {
        channel?.close();
      } catch {
        // ignore
      }
    };
  }, []);

  const effectiveAnnouncementEnabled =
    cmsAnnouncement.enabled && Boolean(cmsAnnouncement.text)
      ? true
      : settings.announcement_enabled;
  const effectiveAnnouncementText =
    cmsAnnouncement.enabled && cmsAnnouncement.text
      ? cmsAnnouncement.text
      : settings.announcement_text;
  const effectiveAnnouncementLink =
    cmsAnnouncement.enabled && cmsAnnouncement.text
      ? cmsAnnouncement.href
      : settings.announcement_link;

  const bannerKey = `${effectiveAnnouncementText}|${effectiveAnnouncementLink}`;
  if (
    !effectiveAnnouncementEnabled ||
    !effectiveAnnouncementText ||
    dismissedKey === bannerKey
  ) {
    return null;
  }

  const isExternal = /^https?:\/\//i.test(effectiveAnnouncementLink);

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        backgroundColor: "var(--card-bg)",
        borderColor: "var(--accent-primary)",
        color: "var(--text-primary)",
      }}
      className="site-announcement-banner relative z-40 border-b px-4 py-2 text-xs font-semibold backdrop-blur-md"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]">
            <Megaphone className="h-3 w-3" />
          </span>
          <span className="truncate sm:whitespace-normal">
            {effectiveAnnouncementText}
          </span>
          {effectiveAnnouncementLink &&
            (isExternal ? (
              <a
                href={effectiveAnnouncementLink}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "var(--accent-text, var(--accent-primary))" }}
                className="inline-flex items-center gap-0.5 underline underline-offset-2 shrink-0"
              >
                Learn more
                <ArrowUpRight className="h-3 w-3" />
              </a>
            ) : (
              <Link
                href={effectiveAnnouncementLink}
                style={{ color: "var(--accent-text, var(--accent-primary))" }}
                className="inline-flex items-center gap-0.5 underline underline-offset-2 shrink-0"
              >
                Explore
                <ArrowUpRight className="h-3 w-3" />
              </Link>
            ))}
        </div>
        <button
          type="button"
          aria-label="Dismiss announcement"
          onClick={() => setDismissedKey(bannerKey)}
          className="shrink-0 rounded-full p-1 opacity-70 hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
