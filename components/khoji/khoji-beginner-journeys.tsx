"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Globe2,
  Network,
  Scale,
  SearchCheck,
} from "lucide-react";

interface KhojiBeginnerJourneysProps {
  defaultOpen?: boolean;
  onLaunchAtlas: (entityId: string, year?: number) => void;
  onLaunchParallel: (params: { year?: number; themeId?: string | null; region?: "all" }) => void;
  onLaunchMap: (entityId: string, depth?: "all" | "1" | "2") => void;
}

export function KhojiBeginnerJourneys({
  defaultOpen = true,
  onLaunchAtlas,
  onLaunchParallel,
  onLaunchMap,
}: KhojiBeginnerJourneysProps) {
  const [open, setOpen] = useState(defaultOpen);

  const journeys: {
    id: string;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
    accentBg: string;
    accentBorder: string;
    onClick?: () => void;
    href?: string;
  }[] = [
    {
      id: "world-of-guru-nanak",
      label: "Explore the world of Guru Nanak",
      subtitle: "World Atlas · Punjab & Himalayas (1500 CE)",
      icon: <Globe2 className="h-4 w-4 shrink-0" aria-hidden="true" />,
      accentBg: "var(--dp-marigold-bg)",
      accentBorder: "var(--dp-marigold-border)",
      onClick: () => onLaunchAtlas("loc-nankana", 1500),
    },
    {
      id: "follow-historical-journey",
      label: "Follow a historical journey",
      subtitle: "Schematic Udasi corridors with uncertainty notes",
      icon: <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />,
      accentBg: "var(--dp-surface-subtle)",
      accentBorder: "var(--dp-border)",
      onClick: () => onLaunchAtlas("udasi-achal-batala", 1525),
    },
    {
      id: "world-in-1500",
      label: "What was happening in 1500?",
      subtitle: "Parallel History across 6 global regions",
      icon: <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />,
      accentBg: "var(--dp-surface-subtle)",
      accentBorder: "var(--dp-border)",
      onClick: () => onLaunchParallel({ year: 1500, themeId: null, region: "all" }),
    },
    {
      id: "disputed-account",
      label: "Understand a disputed account",
      subtitle: "Sumer / Mount Kailash + Audit 01 (1-hop map)",
      icon: <Network className="h-4 w-4 shrink-0" aria-hidden="true" />,
      accentBg: "var(--kp-badge-held-bg)",
      accentBorder: "var(--kp-badge-held-border)",
      onClick: () => onLaunchMap("udasi-sumer-kailash", "1"),
    },
    {
      id: "equality-sikh-history",
      label: "Explore equality through Sikh history",
      subtitle: "Social Hierarchy, Langar & global parallels",
      icon: <Scale className="h-4 w-4 shrink-0" aria-hidden="true" />,
      accentBg: "var(--kp-badge-ok-bg)",
      accentBorder: "var(--kp-badge-ok-border)",
      onClick: () => onLaunchParallel({ year: 1526, themeId: "cmp-08", region: "all" }),
    },
    {
      id: "evidence-behind-tradition",
      label: "Evidence behind a traditional narrative",
      subtitle: "Read Achal Batala dossier & sources",
      icon: <SearchCheck className="h-4 w-4 shrink-0" aria-hidden="true" />,
      accentBg: "var(--dp-surface-subtle)",
      accentBorder: "var(--dp-border)",
      href: "/khoji-preview/research/batch-03a-01-achal-batala",
    },
  ];

  return (
    <section
      aria-label="Guided discovery entry points"
      style={{
        backgroundColor: "var(--dp-surface)",
        borderColor: "var(--dp-border)",
      }}
      className="rounded-3xl border overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="discover-focus-ring flex w-full items-center justify-between gap-3 px-4 py-3 text-left sm:px-5"
      >
        <div className="flex flex-wrap items-center gap-2">
          <BookOpen className="h-4 w-4 opacity-75 shrink-0" aria-hidden="true" />
          <span className="font-serif text-base sm:text-lg font-bold">
            Start Exploring · Guided Entry Points
          </span>
          <span
            style={{ color: "var(--dp-ink-muted)" }}
            className="text-xs font-medium hidden sm:inline"
          >
            6 beginner pathways powered by the canonical dataset
          </span>
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div
          style={{ borderColor: "var(--dp-border)" }}
          className="grid grid-cols-1 gap-2.5 border-t p-4 sm:grid-cols-2 lg:grid-cols-3 sm:p-5"
        >
          {journeys.map((j) => {
            const inner = (
              <>
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    style={{
                      backgroundColor: j.accentBg,
                      borderColor: j.accentBorder,
                      color: "var(--dp-ink)",
                    }}
                    className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border"
                  >
                    {j.icon}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold leading-snug">
                      {j.label}
                    </p>
                    <p
                      style={{ color: "var(--dp-ink-muted)" }}
                      className="text-[11px] leading-snug mt-0.5"
                    >
                      {j.subtitle}
                    </p>
                  </div>
                </div>
                <ArrowRight
                  className="h-3.5 w-3.5 shrink-0 opacity-50 group-hover:opacity-100 transition"
                  aria-hidden="true"
                />
              </>
            );

            if (j.href) {
              return (
                <Link
                  key={j.id}
                  href={j.href}
                  style={{
                    backgroundColor: "var(--dp-bg)",
                    borderColor: "var(--dp-border)",
                    color: "var(--dp-ink)",
                  }}
                  className="discover-focus-ring group flex items-center justify-between gap-2 rounded-2xl border p-3 text-left transition hover:opacity-90"
                >
                  {inner}
                </Link>
              );
            }

            return (
              <button
                key={j.id}
                type="button"
                onClick={j.onClick}
                style={{
                  backgroundColor: "var(--dp-bg)",
                  borderColor: "var(--dp-border)",
                  color: "var(--dp-ink)",
                }}
                className="discover-focus-ring group flex items-center justify-between gap-2 rounded-2xl border p-3 text-left transition hover:opacity-90"
              >
                {inner}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
