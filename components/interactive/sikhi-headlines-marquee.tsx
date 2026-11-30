"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Flame, Pause, Radio } from "lucide-react";
import {
  STARTER_SIKHI_HEADLINES,
  type MarqueeHeadline,
} from "@/lib/starter-community-content";
import type { SikhiNewsItem } from "@/app/api/sikhi-news/route";

/**
 * Smooth, GPU-composited horizontal headlines marquee that merges live Panthic
 * headlines from `/api/sikhi-news` with curated LearnSikhi study highlights.
 * - Pauses automatically on pointer hover or keyboard focus.
 * - Degrades cleanly to a native horizontal scroll strip under `prefers-reduced-motion`.
 */
export function SikhiHeadlinesMarquee() {
  const [liveItems, setLiveItems] = useState<MarqueeHeadline[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);

    fetch("/api/sikhi-news", { cache: "no-store", signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const items = Array.isArray(json?.items)
          ? (json.items as SikhiNewsItem[])
          : [];
        if (items.length === 0) return;
        const mapped: MarqueeHeadline[] = items.slice(0, 6).map((item) => ({
          id: `live-${item.id}`,
          badge: item.category || "Sangat News",
          title: item.title,
          source: item.sourceName || "Panthic Dispatch",
          href: item.sourceUrl || "/news",
          isExternal: Boolean(item.sourceUrl),
        }));
        setLiveItems(mapped);
      })
      .catch(() => {
        // Starter headlines remain seamlessly displayed
      })
      .finally(() => window.clearTimeout(timer));

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  const headlines = useMemo(() => {
    if (liveItems.length === 0) return STARTER_SIKHI_HEADLINES;
    const combined: MarqueeHeadline[] = [];
    const maxLen = Math.max(liveItems.length, STARTER_SIKHI_HEADLINES.length);
    for (let i = 0; i < maxLen; i++) {
      if (liveItems[i]) combined.push(liveItems[i]);
      if (STARTER_SIKHI_HEADLINES[i]) combined.push(STARTER_SIKHI_HEADLINES[i]);
    }
    return combined.slice(0, 10);
  }, [liveItems]);

  const doubled = useMemo(() => [...headlines, ...headlines], [headlines]);

  return (
    <section
      aria-label="Sikhi Headlines and Highlights Ticker"
      style={{
        backgroundColor: "var(--brand-pill-bg, var(--bg-surface))",
        borderColor: "var(--brand-pill-border, var(--border-subtle))",
      }}
      className="relative overflow-hidden rounded-2xl border backdrop-blur-md shadow-sm"
    >
      <div className="flex items-stretch">
        {/* Sticky Left Badge */}
        <div
          style={{
            backgroundColor: "var(--bg-tertiary)",
            borderColor: "var(--border-subtle)",
          }}
          className="relative z-10 flex shrink-0 items-center gap-2 border-r px-3.5 py-2.5 text-[11px] font-extrabold uppercase tracking-[0.16em]"
        >
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75 motion-reduce:hidden" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          <Radio className="h-3.5 w-3.5 text-[#C59B27]" />
          <span className="hidden sm:inline text-[#C59B27]">
            Sikhi Dispatches
          </span>
          <span className="sm:hidden text-[#C59B27]">Live</span>
        </div>

        {/* Hover-Pausing Marquee Viewport */}
        <div className="sikhi-marquee-container relative flex-1 overflow-hidden py-2">
          {/* Soft edge fade masks */}
          <div
            aria-hidden="true"
            style={{
              background:
                "linear-gradient(90deg, var(--bg-surface) 0%, transparent 100%)",
            }}
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 opacity-80"
          />
          <div
            aria-hidden="true"
            style={{
              background:
                "linear-gradient(270deg, var(--bg-surface) 0%, transparent 100%)",
            }}
            className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 opacity-80"
          />

          <div className="sikhi-marquee-track items-center gap-3 px-3">
            {doubled.map((item, idx) => {
              const content = (
                <span
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="group/chip inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs transition-colors hover:border-[#C59B27]"
                >
                  <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-[10px] text-[#C59B27]">
                    <Flame className="h-3 w-3" />
                    {item.badge}
                  </span>
                  <span
                    style={{ color: "var(--text-primary)" }}
                    className="max-w-[260px] sm:max-w-[340px] truncate font-medium group-hover/chip:text-[#C59B27] transition-colors"
                  >
                    {item.title}
                  </span>
                  <span
                    style={{ color: "var(--theme-text-muted)" }}
                    className="hidden md:inline text-[10px] font-semibold"
                  >
                    · {item.source}
                  </span>
                  <ArrowUpRight className="h-3 w-3 opacity-60 group-hover/chip:opacity-100 group-hover/chip:text-[#C59B27]" />
                </span>
              );

              if (item.isExternal) {
                return (
                  <a
                    key={`${item.id}-${idx}`}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    tabIndex={idx >= headlines.length ? -1 : 0}
                    className="shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27] rounded-full"
                  >
                    {content}
                  </a>
                );
              }

              return (
                <Link
                  key={`${item.id}-${idx}`}
                  href={item.href}
                  tabIndex={idx >= headlines.length ? -1 : 0}
                  className="shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27] rounded-full"
                >
                  {content}
                </Link>
              );
            })}
          </div>
        </div>

        {/* Subtle Hover Hint */}
        <div
          style={{
            color: "var(--theme-text-muted)",
            borderColor: "var(--border-subtle)",
          }}
          className="hidden lg:flex shrink-0 items-center gap-1 border-l px-3 text-[10px] font-medium"
          title="Hover any headline to pause scrolling"
        >
          <Pause className="h-3 w-3 opacity-70" />
          <span>Hover to pause</span>
        </div>
      </div>
    </section>
  );
}

export default SikhiHeadlinesMarquee;
