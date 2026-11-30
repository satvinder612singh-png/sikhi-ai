"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  CalendarClock,
  Compass,
  History,
  MapPin,
  Sparkles,
} from "lucide-react";
import {
  daysUntil,
  FIXED_EVENTS,
  getNanakshahiDate,
  NS_MONTHS,
} from "@/lib/sikhi-foundations-data";
import { SIKH_TIMELINE_HIGHLIGHTS } from "@/lib/samagam-flyers";
import {
  createSlideVariants,
  FUTURISTIC_SPRING,
} from "@/lib/motion-presets";

/**
 * Interactive Explore & News Activities:
 * 1. Live Nanakshahi Date + Upcoming Gurpurab Countdowns
 * 2. Interactive Sikh History Timeline Explorer with smooth directional slide transitions
 */
export function ExploreActivitiesStrip() {
  const prefersReducedMotion = useReducedMotion();
  const [timelineIndex, setTimelineIndex] = useState(4); // Default spotlight on 1699
  const [direction, setDirection] = useState(1);

  const slideVariants = useMemo(
    () => createSlideVariants(Boolean(prefersReducedMotion)),
    [prefersReducedMotion]
  );

  const { nsToday, upcomingEvents } = useMemo(() => {
    const now = new Date();
    const ns = getNanakshahiDate(now);
    const ranked = FIXED_EVENTS.map((ev) => ({
      ...ev,
      monthName: NS_MONTHS[ev.monthIndex]?.name || "",
      daysLeft: daysUntil(ev, now),
    }))
      .sort((a, b) => a.daysLeft - b.daysLeft)
      .slice(0, 4);
    return { nsToday: ns, upcomingEvents: ranked };
  }, []);

  const activeMilestone = SIKH_TIMELINE_HIGHLIGHTS[timelineIndex];

  const selectTimeline = (nextIdx: number) => {
    if (nextIdx === timelineIndex) return;
    setDirection(nextIdx > timelineIndex ? 1 : -1);
    setTimelineIndex(nextIdx);
  };

  return (
    <section
      aria-label="Interactive Sikhi Countdowns and Historical Timeline"
      className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
    >
      {/* Panel 1: Gurpurab Countdowns & Nanakshahi Today */}
      <div
        style={{
          backgroundColor: "var(--brand-pill-bg, var(--bg-surface))",
          borderColor: "var(--brand-pill-border, var(--border-subtle))",
        }}
        className="lg:col-span-5 rounded-3xl border p-6 backdrop-blur-md shadow-sm flex flex-col justify-between gap-5"
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#C59B27]">
              <CalendarClock className="h-3.5 w-3.5" />
              Gurpurab Countdowns
            </span>
            <span
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-full border px-3 py-1 text-[11px] font-semibold"
            >
              <span lang="pa" className="font-gurmukhi text-[#C59B27]">
                {nsToday.month.gurmukhi}
              </span>{" "}
              {nsToday.day}, NS {nsToday.nsYear}
            </span>
          </div>

          <h3 className="font-serif text-xl sm:text-2xl font-bold leading-snug">
            Upcoming Panthic Dates
          </h3>
          <p
            style={{ color: "var(--theme-text-muted)" }}
            className="text-xs leading-relaxed"
          >
            Current Season:{" "}
            <strong style={{ color: "var(--text-primary)" }}>
              {nsToday.month.season}
            </strong>{" "}
            (<span lang="pa" className="font-gurmukhi">{nsToday.month.seasonGurmukhi}</span>)
          </p>

          <div className="space-y-2.5 pt-1">
            {upcomingEvents.map((ev) => (
              <div
                key={ev.title}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-2xl border p-3.5 flex items-start justify-between gap-3 transition-colors hover:border-[#C59B27]"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs sm:text-sm font-bold leading-snug">
                    {ev.title}
                  </p>
                  <p
                    style={{ color: "var(--theme-text-muted)" }}
                    className="text-[11px] line-clamp-2"
                  >
                    {ev.monthName} {ev.day} • {ev.detail}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${
                    ev.daysLeft === 0
                      ? "bg-emerald-500 text-white"
                      : "bg-[#C59B27]/15 border border-[#C59B27]/40 text-[#C59B27]"
                  }`}
                >
                  {ev.daysLeft === 0
                    ? "Today"
                    : ev.daysLeft === 1
                      ? "1 day"
                      : `${ev.daysLeft}d`}
                </span>
              </div>
            ))}
          </div>
        </div>

        <Link
          href="/foundations"
          style={{ color: "var(--accent-text, var(--accent-primary))" }}
          className="inline-flex items-center gap-1.5 text-xs font-bold hover:underline"
        >
          <span>View Full Nanakshahi Calendar in Foundations</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Panel 2: Interactive Sikh History Timeline Highlights */}
      <div
        style={{
          backgroundColor: "var(--brand-pill-bg, var(--bg-surface))",
          borderColor: "var(--brand-pill-border, var(--border-subtle))",
        }}
        className="lg:col-span-7 rounded-3xl border p-6 backdrop-blur-md shadow-sm flex flex-col justify-between gap-5 overflow-hidden"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#C59B27]">
              <History className="h-3.5 w-3.5" />
              Interactive Timeline Explorer
            </span>
            <span
              style={{ color: "var(--theme-text-muted)" }}
              className="text-[11px] font-medium"
            >
              Tap a year to glide through Sikh Itihaas
            </span>
          </div>

          {/* Interactive Year Selector Pills */}
          <div
            role="tablist"
            aria-label="Historical Sikhi Milestones"
            className="flex flex-wrap gap-2"
          >
            {SIKH_TIMELINE_HIGHLIGHTS.map((item, idx) => {
              const active = idx === timelineIndex;
              return (
                <button
                  key={item.year}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => selectTimeline(idx)}
                  style={
                    active
                      ? undefined
                      : {
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }
                  }
                  className={`relative rounded-full border px-3.5 py-1.5 text-xs font-extrabold transition-colors ${
                    active ? "border-transparent text-[#18181B]" : "hover:border-[#C59B27]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="explore-timeline-year"
                      transition={FUTURISTIC_SPRING}
                      className="absolute inset-0 rounded-full bg-gradient-to-r from-[#C59B27] to-[#D97706] shadow-sm"
                    />
                  )}
                  <span className="relative z-10 font-mono">{item.year}</span>
                </button>
              );
            })}
          </div>

          {/* Animated Milestone Card */}
          <AnimatePresence mode="wait" custom={direction} initial={false}>
            <motion.div
              key={activeMilestone.year}
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                ...(prefersReducedMotion
                  ? {}
                  : { willChange: "transform, opacity, filter" }),
              }}
              className="rounded-2xl border p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C59B27]/40 bg-[#C59B27]/12 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#C59B27]">
                  <Sparkles className="h-3 w-3" />
                  {activeMilestone.year} CE • {activeMilestone.era}
                </span>
                <span
                  style={{ color: "var(--theme-text-muted)" }}
                  className="inline-flex items-center gap-1 text-xs font-medium"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#C59B27]" />
                  {activeMilestone.location}
                </span>
              </div>

              <p
                lang="pa"
                className="font-gurmukhi text-xl sm:text-2xl font-bold text-[#C59B27]"
              >
                {activeMilestone.gurmukhi}
              </p>

              <h4 className="font-serif text-2xl sm:text-3xl font-bold leading-snug">
                {activeMilestone.title}
              </h4>

              <p
                style={{ color: "var(--theme-text-muted)" }}
                className="text-sm sm:text-base leading-relaxed"
              >
                {activeMilestone.summary}
              </p>

              <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                <Link
                  href={activeMilestone.href}
                  style={{
                    background:
                      "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                    color: "var(--cta-text)",
                  }}
                  className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold shadow-sm hover:brightness-105 transition"
                >
                  <Compass className="h-3.5 w-3.5" />
                  {activeMilestone.ctaLabel}
                </Link>

                <span
                  style={{ color: "var(--theme-text-muted)" }}
                  className="text-[11px] font-mono"
                >
                  {timelineIndex + 1} / {SIKH_TIMELINE_HIGHLIGHTS.length}
                </span>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

export default ExploreActivitiesStrip;
