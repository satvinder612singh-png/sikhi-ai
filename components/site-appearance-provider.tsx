"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Megaphone, X } from "lucide-react";
import { doc, onSnapshot } from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase/client";
import {
  DEFAULT_SITE_APPEARANCE,
  type CardSurfaceStyle,
  type FeaturedAccentId,
  type SiteAppearanceSettings,
} from "@/lib/admin-command";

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
}

/**
 * Listens to `site_settings/appearance` in real time so Admin Command Center
 * changes (announcement banner, featured card accent, card surface style)
 * reflect immediately across the entire site.
 */
export function SiteAppearanceProvider() {
  const [settings, setSettings] = useState<SiteAppearanceSettings>(
    DEFAULT_SITE_APPEARANCE
  );
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  useEffect(() => {
    applyAppearanceToDocument(DEFAULT_SITE_APPEARANCE);

    const db = getFirebaseDb();
    if (!db) return;

    const unsub = onSnapshot(
      doc(db, "site_settings", "appearance"),
      (snap) => {
        if (!snap.exists()) {
          setSettings(DEFAULT_SITE_APPEARANCE);
          applyAppearanceToDocument(DEFAULT_SITE_APPEARANCE);
          return;
        }
        const d = snap.data() as Record<string, unknown>;
        const surface =
          d.card_surface_style === "solid" ||
          d.card_surface_style === "subtle-border" ||
          d.card_surface_style === "glass"
            ? (d.card_surface_style as CardSurfaceStyle)
            : "glass";
        const accent =
          d.featured_accent === "indigo" ||
          d.featured_accent === "emerald" ||
          d.featured_accent === "saffron" ||
          d.featured_accent === "crimson" ||
          d.featured_accent === "gold"
            ? (d.featured_accent as FeaturedAccentId)
            : "gold";

        const next: SiteAppearanceSettings = {
          announcement_enabled: Boolean(d.announcement_enabled),
          announcement_text: String(d.announcement_text || "").trim(),
          announcement_link: String(d.announcement_link || "").trim(),
          featured_accent: accent,
          card_surface_style: surface,
        };
        setSettings(next);
        applyAppearanceToDocument(next);
      },
      () => {
        // Keep defaults on transient listener error
      }
    );

    return () => unsub();
  }, []);

  const bannerKey = `${settings.announcement_text}|${settings.announcement_link}`;
  if (
    !settings.announcement_enabled ||
    !settings.announcement_text ||
    dismissedKey === bannerKey
  ) {
    return null;
  }

  const isExternal = /^https?:\/\//i.test(settings.announcement_link);

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        backgroundColor: "var(--card-bg)",
        borderColor: "var(--accent-primary)",
        color: "var(--text-primary)",
      }}
      className="relative z-40 border-b px-4 py-2 text-xs font-semibold backdrop-blur-md"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]">
            <Megaphone className="h-3 w-3" />
          </span>
          <span className="truncate sm:whitespace-normal">
            {settings.announcement_text}
          </span>
          {settings.announcement_link &&
            (isExternal ? (
              <a
                href={settings.announcement_link}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "var(--accent-text, var(--accent-primary))" }}
                className="inline-flex items-center gap-0.5 font-bold underline shrink-0"
              >
                Learn more <ArrowUpRight className="h-3 w-3" />
              </a>
            ) : (
              <Link
                href={settings.announcement_link}
                style={{ color: "var(--accent-text, var(--accent-primary))" }}
                className="inline-flex items-center gap-0.5 font-bold underline shrink-0"
              >
                Explore <ArrowUpRight className="h-3 w-3" />
              </Link>
            ))}
        </div>
        <button
          type="button"
          onClick={() => setDismissedKey(bannerKey)}
          aria-label="Dismiss announcement"
          className="shrink-0 rounded-lg p-1 opacity-70 hover:opacity-100 transition"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
