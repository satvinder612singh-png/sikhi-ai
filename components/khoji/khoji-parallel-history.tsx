"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Clock,
  Globe2,
  MapPin,
  Network,
  ShieldAlert,
} from "lucide-react";
import { KhojiMarkdown } from "@/components/khoji/khoji-markdown";
import {
  PARALLEL_RELATION_LABELS,
  WORLD_HISTORY_REGION_LABELS,
  type ParallelComparativeTheme,
  type ParallelRegionalEssay,
  type ParallelRelationClass,
  type ParallelSourceRecord,
  type ParallelWorldHistoryEntry,
  type WorldHistoryRegion,
} from "@/lib/knowledge/schema";

interface KhojiParallelHistoryProps {
  events: ParallelWorldHistoryEntry[];
  regionalEssays: ParallelRegionalEssay[];
  comparativeThemes: ParallelComparativeTheme[];
  parallelSources: ParallelSourceRecord[];
  pendingFlags: string[];
  activeYear: number;
  onChangeYear: (year: number) => void;
  activeRegion: "all" | WorldHistoryRegion;
  onChangeRegion: (region: "all" | WorldHistoryRegion) => void;
  activeThemeId: string | null;
  onChangeThemeId: (themeId: string | null) => void;
  selectedEventId: string | null;
  onSelectEvent: (eventId: string | null) => void;
  onOpenInMap: (entityId: string) => void;
  onOpenInAtlas: (entityId: string, year?: number) => void;
}

const REGION_ORDER: WorldHistoryRegion[] = [
  "punjab-south-asia",
  "middle-east-central-asia",
  "east-southeast-asia",
  "europe",
  "africa",
  "americas",
];

const REGION_GURMUKHI: Record<WorldHistoryRegion, string> = {
  "punjab-south-asia": "ਪੰਜਾਬ ਅਤੇ ਦੱਖਣੀ ਏਸ਼ੀਆ",
  "middle-east-central-asia": "ਮੱਧ ਪੂਰਬ ਅਤੇ ਮੱਧ ਏਸ਼ੀਆ",
  "east-southeast-asia": "ਪੂਰਬੀ ਅਤੇ ਦੱਖਣ-ਪੂਰਬੀ ਏਸ਼ੀਆ",
  europe: "ਯੂਰਪ",
  africa: "ਅਫ਼ਰੀਕਾ",
  americas: "ਅਮਰੀਕਾ ਮਹਾਂਦੀਪ",
};

const LIFE_PHASES: { label: string; year: number; windowMode: "all" | "plus5" | "decade" }[] = [
  { label: "All (1469–1539)", year: 1500, windowMode: "all" },
  { label: "1469 Birth", year: 1469, windowMode: "plus5" },
  { label: "1485–1499 Sultanpur", year: 1492, windowMode: "plus5" },
  { label: "1500–1521 Udasis", year: 1510, windowMode: "decade" },
  { label: "1521–1539 Kartarpur", year: 1528, windowMode: "decade" },
];

export function KhojiParallelHistory({
  events,
  regionalEssays,
  comparativeThemes,
  parallelSources,
  pendingFlags,
  activeYear,
  onChangeYear,
  activeRegion,
  onChangeRegion,
  activeThemeId,
  onChangeThemeId,
  selectedEventId,
  onSelectEvent,
  onOpenInMap,
  onOpenInAtlas,
}: KhojiParallelHistoryProps) {
  const [windowMode, setWindowMode] = useState<"all" | "plus5" | "decade">("all");
  const [classFilter, setClassFilter] = useState<"all" | ParallelRelationClass>("all");
  const [openEssayId, setOpenEssayId] = useState<string | null>(
    regionalEssays[0]?.id ?? null
  );

  const sourceByCode = useMemo(() => {
    const map = new Map<string, ParallelSourceRecord>();
    for (const s of parallelSources) map.set(s.code.toUpperCase(), s);
    return map;
  }, [parallelSources]);

  const activeTheme = useMemo(
    () => comparativeThemes.find((t) => t.id === activeThemeId) ?? null,
    [comparativeThemes, activeThemeId]
  );

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (activeRegion !== "all" && ev.region !== activeRegion) return false;
      if (classFilter !== "all" && ev.parallelClass !== classFilter) return false;
      if (activeTheme && !(ev.themeIds ?? []).includes(activeTheme.id)) return false;

      if (windowMode !== "all") {
        const s = ev.startYear ?? 1469;
        const e = ev.endYear ?? s;
        if (windowMode === "plus5") {
          if (e < activeYear - 5 || s > activeYear + 5) return false;
        } else if (windowMode === "decade") {
          const decStart = Math.floor(activeYear / 10) * 10;
          const decEnd = decStart + 9;
          if (e < decStart || s > decEnd) return false;
        }
      }
      return true;
    });
  }, [events, activeRegion, classFilter, activeTheme, windowMode, activeYear]);

  const eventsByRegion = useMemo(() => {
    const grouped = new Map<WorldHistoryRegion, ParallelWorldHistoryEntry[]>();
    for (const r of REGION_ORDER) grouped.set(r, []);
    for (const ev of filteredEvents) {
      const list = grouped.get(ev.region) ?? [];
      list.push(ev);
      grouped.set(ev.region, list);
    }
    return grouped;
  }, [filteredEvents]);

  const selectedEvent = useMemo(() => {
    if (!selectedEventId) return filteredEvents[0] ?? events[0] ?? null;
    const rawId = selectedEventId.replace(/^world-ev-/, "");
    return (
      events.find((e) => e.id === rawId || e.id === selectedEventId) ??
      filteredEvents[0] ??
      events[0] ??
      null
    );
  }, [selectedEventId, events, filteredEvents]);

  const selectedSources = useMemo(() => {
    if (!selectedEvent?.sourceCodes) return [];
    return selectedEvent.sourceCodes
      .map((code) => sourceByCode.get(code.toUpperCase()))
      .filter((s): s is ParallelSourceRecord => Boolean(s));
  }, [selectedEvent, sourceByCode]);

  const populatedClasses = useMemo(() => {
    const counts = new Map<ParallelRelationClass, number>();
    for (const e of events) {
      counts.set(e.parallelClass, (counts.get(e.parallelClass) ?? 0) + 1);
    }
    return (["A", "B", "C", "D", "E", "F"] as ParallelRelationClass[])
      .filter((c) => (counts.get(c) ?? 0) > 0)
      .map((cls) => ({ cls, count: counts.get(cls)! }));
  }, [events]);

  return (
    <div className="space-y-5">
      {/* Draft Verification Guardrail Banner */}
      <div
        style={{
          backgroundColor: "var(--kp-badge-draft-bg)",
          borderColor: "var(--kp-badge-draft-border)",
          color: "var(--kp-badge-draft-fg)",
        }}
        className="flex flex-wrap items-start gap-2.5 rounded-2xl border p-4 text-xs sm:text-sm"
      >
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-bold">
            Draft Research · Chronological Coincidence Is Never Implied Influence
          </p>
          <p className="leading-relaxed opacity-90">
            Showing all {events.length} timeline events, {regionalEssays.length} regional essays,{" "}
            {comparativeThemes.length} comparative themes, and {parallelSources.length} source entries from
            the Batch 03B.2 Parallel World History dossier (unpublished draft). Classes C–E mark shared
            conditions, thematic parallels, or coincidence only.
          </p>
        </div>
      </div>

      {/* Interactive Year Scrubber (1469–1539) & Filters */}
      <section
        aria-label="Parallel History timeline controls"
        style={{
          backgroundColor: "var(--dp-surface)",
          borderColor: "var(--dp-border)",
        }}
        className="space-y-4 rounded-3xl border p-4 sm:p-5"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3 flex-1 min-w-[240px]">
            <div
              style={{
                backgroundColor: "var(--dp-pill-active-bg)",
                color: "var(--dp-pill-active-fg)",
              }}
              className="flex shrink-0 items-center gap-1.5 rounded-2xl px-3.5 py-2 font-serif text-lg font-bold tabular-nums"
            >
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span>{activeYear} CE</span>
            </div>
            <div className="flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold opacity-75">
                <span className="shrink-0">1469</span>
                <label htmlFor="khoji-parallel-year" className="truncate text-center">
                  Lifetime window (1469–1539)
                </label>
                <span className="shrink-0">1539</span>
              </div>
              <input
                id="khoji-parallel-year"
                type="range"
                min={1469}
                max={1539}
                value={activeYear}
                onChange={(e) => {
                  onChangeYear(Number(e.target.value));
                  if (windowMode === "all") setWindowMode("plus5");
                }}
                className="w-full accent-[#1842e6] cursor-pointer"
              />
            </div>
          </div>

          <div
            role="group"
            aria-label="Year window precision"
            style={{
              backgroundColor: "var(--dp-surface-subtle)",
              borderColor: "var(--dp-border)",
            }}
            className="inline-flex flex-wrap rounded-full border p-0.5 text-xs"
          >
            {(
              [
                { id: "all", label: "All 1469–1539" },
                { id: "plus5", label: "±5 years" },
                { id: "decade", label: "Decade" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={windowMode === opt.id}
                onClick={() => setWindowMode(opt.id)}
                style={{
                  backgroundColor:
                    windowMode === opt.id ? "var(--dp-surface)" : "transparent",
                  color: "var(--dp-ink)",
                }}
                className="discover-focus-ring rounded-full px-3 py-1 font-semibold"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Life-Phase Jump Pills */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span style={{ color: "var(--dp-ink-muted)" }} className="font-semibold mr-1">
            Life window:
          </span>
          {LIFE_PHASES.map((phase) => (
            <button
              key={phase.label}
              type="button"
              onClick={() => {
                onChangeYear(phase.year);
                setWindowMode(phase.windowMode);
              }}
              style={{
                backgroundColor: "var(--dp-bg)",
                borderColor: "var(--dp-border)",
                color: "var(--dp-ink)",
              }}
              className="discover-focus-ring rounded-full border px-2.5 py-1 font-semibold hover:opacity-85"
            >
              {phase.label}
            </button>
          ))}
        </div>

        {/* Region + Class + Theme Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by global region"
            value={activeRegion}
            onChange={(e) =>
              onChangeRegion(e.target.value as "all" | WorldHistoryRegion)
            }
            style={{
              backgroundColor: "var(--dp-bg)",
              borderColor: "var(--dp-border)",
              color: "var(--dp-ink)",
            }}
            className="discover-focus-ring rounded-full border px-3 py-1.5 text-xs font-semibold"
          >
            <option value="all">All 6 global regions ({events.length})</option>
            {REGION_ORDER.map((reg) => (
              <option key={reg} value={reg}>
                {WORLD_HISTORY_REGION_LABELS[reg]}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by comparative theme"
            value={activeThemeId ?? ""}
            onChange={(e) => onChangeThemeId(e.target.value || null)}
            style={{
              backgroundColor: "var(--dp-bg)",
              borderColor: "var(--dp-border)",
              color: "var(--dp-ink)",
            }}
            className="discover-focus-ring rounded-full border px-3 py-1.5 text-xs font-semibold max-w-full sm:max-w-[300px]"
          >
            <option value="">All 13 comparative themes</option>
            {comparativeThemes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.code}: {t.title} ({t.parallelClasses.join("/")})
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              aria-pressed={classFilter === "all"}
              onClick={() => setClassFilter("all")}
              style={{
                backgroundColor:
                  classFilter === "all"
                    ? "var(--dp-pill-active-bg)"
                    : "var(--dp-surface-subtle)",
                color:
                  classFilter === "all"
                    ? "var(--dp-pill-active-fg)"
                    : "var(--dp-ink)",
              }}
              className="discover-focus-ring rounded-full px-2.5 py-1 text-[11px] font-bold"
            >
              All ({events.length})
            </button>
            {populatedClasses.map(({ cls, count }) => (
              <button
                key={cls}
                type="button"
                aria-pressed={classFilter === cls}
                title={PARALLEL_RELATION_LABELS[cls]}
                onClick={() => setClassFilter(cls)}
                style={{
                  backgroundColor:
                    classFilter === cls
                      ? cls === "A" || cls === "B"
                        ? "var(--kp-badge-ok-bg)"
                        : "var(--kp-badge-draft-bg)"
                      : "var(--dp-bg)",
                  borderColor: "var(--dp-border)",
                  color:
                    classFilter === cls
                      ? cls === "A" || cls === "B"
                        ? "var(--kp-badge-ok-fg)"
                        : "var(--kp-badge-draft-fg)"
                      : "var(--dp-ink)",
                }}
                className="discover-focus-ring rounded-full border px-2.5 py-1 text-[11px] font-bold"
              >
                {cls} ({count})
              </button>
            ))}
          </div>
        </div>

        {/* Active Comparative Theme Summary Card */}
        {activeTheme && (
          <div
            style={{
              backgroundColor: "var(--dp-bg)",
              borderColor: "var(--dp-border)",
            }}
            className="rounded-2xl border p-3.5 text-xs space-y-1.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-serif text-base font-bold">
                {activeTheme.code} — {activeTheme.title}
              </p>
              <span
                style={{
                  backgroundColor: "var(--dp-surface-subtle)",
                  color: "var(--dp-ink)",
                }}
                className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
              >
                Classes {activeTheme.classificationRaw}
              </span>
            </div>
            <p>
              <span className="font-bold">Sikh Context:</span> {activeTheme.sikhContext}
            </p>
            <p>
              <span className="font-bold">Global Parallels:</span> {activeTheme.globalParallels}
            </p>
            <p style={{ color: "var(--dp-ink-muted)" }}>
              {activeTheme.explanation}
            </p>
          </div>
        )}
      </section>

      {/* Main Split: Synchronised Regional Timelines + Evidence Inspector */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4 min-w-0">
          <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs font-semibold">
            Showing {filteredEvents.length} of {events.length} historical events
            {windowMode !== "all" ? ` around ${activeYear} CE` : " across 1469–1539"}
          </p>

          {filteredEvents.length === 0 ? (
            <div
              style={{
                backgroundColor: "var(--dp-surface)",
                borderColor: "var(--dp-border)",
              }}
              className="rounded-3xl border p-8 text-center space-y-2"
            >
              <Globe2 className="mx-auto h-7 w-7 opacity-40" aria-hidden="true" />
              <p className="font-serif text-xl font-bold">No events in this filter</p>
              <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs">
                Try switching back to &ldquo;All 1469–1539&rdquo; or clearing the theme/class filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setWindowMode("all");
                  setClassFilter("all");
                  onChangeRegion("all");
                  onChangeThemeId(null);
                }}
                style={{
                  backgroundColor: "var(--kp-cta-bg)",
                  color: "var(--kp-cta-fg)",
                }}
                className="discover-focus-ring mt-2 rounded-full px-4 py-1.5 text-xs font-bold"
              >
                Reset filters
              </button>
            </div>
          ) : (
            REGION_ORDER.filter(
              (r) =>
                (activeRegion === "all" || activeRegion === r) &&
                (eventsByRegion.get(r)?.length ?? 0) > 0
            ).map((reg) => {
              const items = eventsByRegion.get(reg) ?? [];
              return (
                <section
                  key={reg}
                  style={{
                    backgroundColor: "var(--dp-surface)",
                    borderColor: "var(--dp-border)",
                  }}
                  className="rounded-3xl border p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-2.5" style={{ borderColor: "var(--dp-border)" }}>
                    <div>
                      <h2 className="font-serif text-xl font-bold leading-snug">
                        {WORLD_HISTORY_REGION_LABELS[reg]}
                      </h2>
                      <p className="kp-gurmukhi text-xs opacity-70" lang="pa">
                        {REGION_GURMUKHI[reg]}
                      </p>
                    </div>
                    <span
                      style={{ color: "var(--dp-ink-muted)" }}
                      className="text-xs font-semibold tabular-nums"
                    >
                      {items.length} event{items.length === 1 ? "" : "s"}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {items.map((ev) => {
                      const isDirect = ev.parallelClass === "A" || ev.parallelClass === "B";
                      const isSelected = selectedEvent?.id === ev.id;
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => onSelectEvent(`world-ev-${ev.id}`)}
                          style={{
                            backgroundColor: isSelected
                              ? "var(--dp-surface-subtle)"
                              : "var(--dp-bg)",
                            borderColor: isSelected
                              ? "var(--dp-link)"
                              : "var(--dp-border)",
                          }}
                          className="discover-focus-ring flex flex-col gap-1.5 rounded-2xl border p-3.5 text-left transition hover:opacity-95"
                        >
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span className="font-mono font-bold opacity-75">
                              {ev.id.toUpperCase()}
                            </span>
                            <span
                              style={{
                                backgroundColor: isDirect
                                  ? "var(--kp-badge-ok-bg)"
                                  : "var(--kp-badge-draft-bg)",
                                color: isDirect
                                  ? "var(--kp-badge-ok-fg)"
                                  : "var(--kp-badge-draft-fg)",
                              }}
                              className="rounded-full px-2 py-0.5 font-bold"
                            >
                              Class {ev.parallelClass}
                            </span>
                            <span style={{ color: "var(--dp-ink-muted)" }} className="font-semibold">
                              {ev.startYear ?? ""}
                            </span>
                          </div>
                          <p className="font-serif text-base font-bold leading-snug">
                            {ev.title}
                          </p>
                          <p
                            style={{ color: "var(--dp-ink-muted)" }}
                            className="text-xs leading-relaxed line-clamp-2"
                          >
                            {ev.summary}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}
        </div>

        {/* Right-Hand Historical Evidence & Source Inspector */}
        <aside
          aria-label="Historical evidence and source inspector"
          style={{
            backgroundColor: "var(--dp-surface)",
            borderColor: "var(--dp-border)",
          }}
          className="h-fit lg:sticky lg:top-24 rounded-3xl border p-4 sm:p-5 space-y-4"
        >
          {selectedEvent ? (
            <>
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[11px] font-bold opacity-80">
                    {selectedEvent.id.toUpperCase()}
                  </span>
                  <span
                    style={{
                      backgroundColor:
                        selectedEvent.parallelClass === "A" || selectedEvent.parallelClass === "B"
                          ? "var(--kp-badge-ok-bg)"
                          : "var(--kp-badge-draft-bg)",
                      color:
                        selectedEvent.parallelClass === "A" || selectedEvent.parallelClass === "B"
                          ? "var(--kp-badge-ok-fg)"
                          : "var(--kp-badge-draft-fg)",
                    }}
                    className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                  >
                    Class {selectedEvent.parallelClass} ·{" "}
                    {selectedEvent.parallelClass === "A" || selectedEvent.parallelClass === "B"
                      ? "Direct / network"
                      : "Non-causal parallel"}
                  </span>
                </div>

                <h3 className="font-serif text-2xl font-bold leading-snug">
                  {selectedEvent.title}
                </h3>
                <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs font-semibold">
                  {selectedEvent.yearLabel}
                  {selectedEvent.modernLocation ? ` · ${selectedEvent.modernLocation}` : ""}
                </p>
                <p className="text-sm leading-relaxed">{selectedEvent.summary}</p>
                <p
                  style={{
                    backgroundColor: "var(--dp-bg)",
                    borderColor: "var(--dp-border)",
                    color: "var(--dp-ink-muted)",
                  }}
                  className="rounded-xl border p-2.5 text-[11px] leading-relaxed"
                >
                  <strong style={{ color: "var(--dp-ink)" }}>Classification rule:</strong>{" "}
                  {PARALLEL_RELATION_LABELS[selectedEvent.parallelClass]}
                </p>

                {selectedEvent.disputeNote && (
                  <p
                    style={{
                      backgroundColor: "var(--kp-badge-draft-bg)",
                      color: "var(--kp-badge-draft-fg)",
                    }}
                    className="flex items-start gap-1.5 rounded-xl p-2.5 text-[11px] leading-relaxed"
                  >
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{selectedEvent.disputeNote}</span>
                  </p>
                )}

                {selectedEvent.keyIndividuals && selectedEvent.keyIndividuals.length > 0 && (
                  <div className="pt-1 text-xs">
                    <span className="font-bold">Key figures: </span>
                    <span style={{ color: "var(--dp-ink-muted)" }}>
                      {selectedEvent.keyIndividuals.join(", ")}
                    </span>
                  </div>
                )}
              </div>

              {/* Synchronised Cross-View Navigation */}
              <div
                style={{ borderColor: "var(--dp-border)" }}
                className="flex flex-wrap gap-2 border-t pt-3.5"
              >
                {selectedEvent.coordinates && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenInAtlas(
                        `world-ev-${selectedEvent.id}`,
                        selectedEvent.startYear ?? activeYear
                      )
                    }
                    style={{
                      backgroundColor: "var(--kp-cta-bg)",
                      color: "var(--kp-cta-fg)",
                    }}
                    className="discover-focus-ring inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold"
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Locate on Atlas</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenInMap(`world-ev-${selectedEvent.id}`)}
                  style={{
                    backgroundColor: "var(--dp-bg)",
                    borderColor: "var(--dp-border)",
                    color: "var(--dp-ink)",
                  }}
                  className="discover-focus-ring inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold"
                >
                  <Network className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Knowledge Map</span>
                </button>
                <Link
                  href="/khoji-preview/research/batch-03b-05h-parallel-world-history-1469-1539"
                  style={{ color: "var(--dp-link)" }}
                  className="discover-focus-ring inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-xs font-bold hover:underline"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Full 05h dossier</span>
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>

              {/* Linked Sources (H05G-WS...) */}
              <div
                style={{ borderColor: "var(--dp-border)" }}
                className="space-y-2 border-t pt-3.5"
              >
                <h4 className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                  Source Register ({selectedSources.length})
                </h4>
                {selectedSources.length === 0 ? (
                  <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs">
                    {selectedEvent.sourceNote || "See full dossier Source Register (H05G-WS001–WS030)."}
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {selectedSources.map((src) => (
                      <li
                        key={src.id}
                        style={{
                          backgroundColor: "var(--dp-bg)",
                          borderColor: "var(--dp-border)",
                        }}
                        className="rounded-xl border p-2.5 text-[11px] space-y-1"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-bold">{src.code}</span>
                          <span
                            style={{ color: "var(--dp-ink-muted)" }}
                            className="text-[10px]"
                          >
                            {src.inspectionStatus}
                          </span>
                        </div>
                        <p className="font-semibold leading-snug">
                          {src.author} — <em>{src.work}</em>
                        </p>
                        <p style={{ color: "var(--dp-ink-muted)" }} className="leading-snug">
                          {src.limitations}
                        </p>
                        {src.url && (
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ color: "var(--dp-link)" }}
                            className="inline-flex items-center gap-0.5 font-semibold hover:underline"
                          >
                            <span>Inspect source</span>
                            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          ) : (
            <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs">
              Select an event card to inspect evidence and sources.
            </p>
          )}
        </aside>
      </div>

      {/* All 11 Regional Essays (Verbatim from 05h Level 3) */}
      {regionalEssays.length > 0 && (
        <section
          aria-label="Eleven regional historical essays"
          style={{
            backgroundColor: "var(--dp-surface)",
            borderColor: "var(--dp-border)",
          }}
          className="rounded-3xl border p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-serif text-2xl sm:text-3xl font-bold">
                Regional Context Essays ({regionalEssays.length})
              </h2>
              <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs sm:text-sm">
                Complete verbatim Level 3 regional narratives from Batch 03B.2 (1469–1539 draft).
              </p>
            </div>
            <Link
              href="/khoji-preview/research/batch-03b-05h-parallel-world-history-1469-1539"
              style={{ color: "var(--dp-link)" }}
              className="discover-focus-ring inline-flex items-center gap-1 text-xs font-bold hover:underline"
            >
              <span>Open in Encyclopaedia Reader</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="space-y-2.5">
            {regionalEssays.map((essay) => {
              const isOpen = openEssayId === essay.id;
              return (
                <div
                  key={essay.id}
                  style={{
                    backgroundColor: "var(--dp-bg)",
                    borderColor: "var(--dp-border)",
                  }}
                  className="overflow-hidden rounded-2xl border"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenEssayId(isOpen ? null : essay.id)}
                    className="discover-focus-ring flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                  >
                    <div className="min-w-0">
                      <p className="font-serif text-lg font-bold leading-snug">
                        {essay.index}. {essay.title}
                      </p>
                      <p
                        style={{ color: "var(--dp-ink-muted)" }}
                        className="text-xs tabular-nums"
                      >
                        {essay.wordCount.toLocaleString("en-GB")} words
                      </p>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                  </button>
                  {isOpen && (
                    <div
                      style={{
                        borderColor: "var(--dp-border)",
                        backgroundColor: "var(--kp-reader-paper)",
                      }}
                      className="border-t px-5 py-5 sm:px-7"
                    >
                      <KhojiMarkdown markdown={essay.markdown} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Pending Verification Flags Register */}
      {pendingFlags.length > 0 && (
        <section
          style={{
            backgroundColor: "var(--dp-surface)",
            borderColor: "var(--dp-border)",
          }}
          className="rounded-3xl border p-4 sm:p-5 space-y-2 text-xs"
        >
          <p className="font-bold uppercase tracking-wider opacity-75">
            Pending Verification Flags (Preserved)
          </p>
          <ul className="list-disc pl-5 space-y-1" style={{ color: "var(--dp-ink-muted)" }}>
            {pendingFlags.map((flag, i) => (
              <li key={i}>{flag}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
