"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Calendar,
  GitBranch,
  Landmark,
  MapPin,
  Search,
  Share2,
  Users,
} from "lucide-react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { AddEntry } from "@/components/cms/add-entry";
import { CmsMagneticCard, CmsSection, CmsText } from "@/components/cms/editable-text";
import { entry, useCollection } from "@/components/cms/use-collection";
import {
  HISTORICAL_PERIODS,
  SIKH_HISTORY_TIMELINE,
  type HistoricalEventRecord,
  type HistoricalPeriodId,
} from "@/lib/sikh-history-data";
import {
  QuoteCardModal,
  type QuoteCardPayload,
} from "@/components/shared/quote-card-modal";

const HeritageAtlasMap = dynamic(
  () => import("./heritage-atlas-map").then((m) => m.HeritageAtlasMap),
  { ssr: false }
);

export function InteractiveHistoryExplorer() {
  const [viewMode, setViewMode] = useState<"timeline" | "atlas">("timeline");
  const [period, setPeriod] = useState<HistoricalPeriodId>("all");
  const [personFilter, setPersonFilter] = useState<string>("All");
  const [regionFilter, setRegionFilter] = useState<string>("All");
  const [onlyDisputed, setOnlyDisputed] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const events = useCollection("timeline", SIKH_HISTORY_TIMELINE);
  const [selectedId, setSelectedId] = useState("");
  // Opens on 1604, the compilation of the Adi Granth, unless that event has been hidden.
  const selectedEvent: HistoricalEventRecord = events.find((e) => e.id === selectedId) ?? events.find((e) => e.id === SIKH_HISTORY_TIMELINE[3].id) ?? events[0] ?? SIKH_HISTORY_TIMELINE[3];
  const setSelectedEvent = (ev: HistoricalEventRecord) => setSelectedId(ev.id);
  const [quoteModal, setQuoteModal] = useState<QuoteCardPayload | null>(null);

  const allPersonalities = useMemo(() => {
    const set = new Set<string>();
    for (const ev of events) {
      for (const p of ev.personalities) set.add(p);
    }
    return ["All", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [events]);

  const allRegions = useMemo(() => {
    const set = new Set<string>();
    for (const ev of events) set.add(ev.region);
    return ["All", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [events]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((ev) => {
      if (period !== "all" && ev.period !== period) return false;
      if (personFilter !== "All" && !ev.personalities.includes(personFilter))
        return false;
      if (regionFilter !== "All" && ev.region !== regionFilter) return false;
      if (onlyDisputed && !ev.disputedNote) return false;
      if (q) {
        const hay = `${ev.title} ${ev.summary} ${ev.place} ${ev.region} ${ev.dateLabel} ${ev.personalities.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => a.yearSort - b.yearSort);
  }, [events, period, personFilter, regionFilter, onlyDisputed, searchQuery]);

  // Connected timeline events sharing a personality or place
  const relatedEvents = useMemo(() => {
    const targetPeople = new Set(selectedEvent.personalities);
    return events.filter((ev) => {
      if (ev.id === selectedEvent.id) return false;
      const sharedPerson = ev.personalities.some((p) => targetPeople.has(p));
      const sharedPlace =
        ev.place.toLowerCase().includes(selectedEvent.place.split(" ")[0].toLowerCase());
      return sharedPerson || sharedPlace;
    }).slice(0, 4);
  }, [events, selectedEvent]);

  return (
    <div
      style={{
        backgroundColor: "transparent",
        color: "var(--text-primary)",
      }}
      className="min-h-screen flex flex-col"
    >
      <Header solid />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
        <CmsSection sectionKey="history.hero" label="Interactive Sikh History Hero" defaultOrder={0}>
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
            <div className="max-w-3xl">
              <div className="text-xs font-semibold uppercase tracking-[0.22em]" style={{ color: "var(--accent-text)" }}>
                <CmsText slotKey="history.hero.eyebrow" label="History Explorer Eyebrow" as="span" defaultText="Heritage" />
              </div>
              <h1 className="mt-4 font-serif text-5xl sm:text-6xl font-semibold leading-[1.05] tracking-tight">
                <CmsText slotKey="history.hero.title" label="History Explorer Title" as="span" defaultText="Sikh history" />
              </h1>
              <p style={{ color: "var(--theme-text-muted)" }} className="mt-5 max-w-2xl text-lg leading-relaxed">
                <CmsText
                  slotKey="history.hero.subtitle"
                  label="History Explorer Subtitle"
                  as="span"
                  defaultText="A timeline of the Gurus, the Sangat and the places that shaped the Panth, with the sources behind each event. Where historians disagree, it says so."
                />
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <div
                role="group"
                aria-label="History view mode"
                style={{ borderColor: "var(--border-subtle)" }}
                className="inline-flex rounded-xl border p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setViewMode("timeline")}
                  aria-pressed={viewMode === "timeline"}
                  style={{
                    backgroundColor:
                      viewMode === "timeline"
                        ? "var(--accent-primary)"
                        : "transparent",
                    color:
                      viewMode === "timeline"
                        ? "var(--cta-text)"
                        : "var(--text-primary)",
                  }}
                  className="min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold"
                >
                  Timeline
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("atlas")}
                  aria-pressed={viewMode === "atlas"}
                  style={{
                    backgroundColor:
                      viewMode === "atlas"
                        ? "var(--accent-primary)"
                        : "transparent",
                    color:
                      viewMode === "atlas"
                        ? "var(--cta-text)"
                        : "var(--text-primary)",
                  }}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Map
                </button>
              </div>
              <Link
                href="/exhibitions"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold hover:border-gold"
              >
                <Landmark className="h-3.5 w-3.5 text-gold" />
                Exhibitions
              </Link>
              <Link
                href="/khoji?view=timeline"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold hover:border-gold"
              >
                <BookOpen className="h-3.5 w-3.5 text-gold" />
                Khoji
              </Link>
            </div>
          </div>
        </CmsSection>

        {viewMode === "atlas" ? (
          <CmsSection sectionKey="history.atlas" label="Interactive Sikh Heritage Atlas" defaultOrder={1}>
            <HeritageAtlasMap
              onSelectTimelineEvent={(evId) => {
                const match = events.find((e) => e.id === evId);
                if (match) {
                  setSelectedEvent(match);
                  setPeriod("all");
                }
                setViewMode("timeline");
              }}
            />
          </CmsSection>
        ) : (
          <>
        {/* Period & Filters Bar */}
        <CmsSection sectionKey="history.filters" label="History Timeline Filters" defaultOrder={1}>
          <div
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="space-y-3"
          >
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Filter by historical period">
              {HISTORICAL_PERIODS.map((p) => {
                const active = period === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPeriod(p.id)}
                    style={
                      active
                        ? {
                            backgroundColor: "var(--bg-tertiary)",
                            color: "var(--text-primary)",
                            borderColor: "var(--accent-primary)",
                          }
                        : {
                            backgroundColor: "var(--bg-tertiary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }
                    }
                    className="shrink-0 whitespace-nowrap rounded-full border px-3.5 py-2 text-sm font-semibold transition"
                  >
                    {p.label}{p.id !== "all" && <span className="ml-1 text-xs font-normal opacity-70">{p.span}</span>}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-start gap-3">
              <div className="relative w-full sm:w-80">
                <Search className="h-3.5 w-3.5 absolute left-3 top-3 opacity-60" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search events, people, places…"
                  aria-label="Search timeline"
                  className="w-full rounded-xl border pl-8 pr-3 py-2.5 text-sm bg-transparent"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              </div>

              <details className="group">
              <summary className="inline-block cursor-pointer list-none rounded-xl border px-3.5 py-2.5 text-sm font-semibold" style={{ borderColor: "var(--border-subtle)" }}>
                More filters{(personFilter !== "All" || regionFilter !== "All" || onlyDisputed) ? " •" : ""}
              </summary>
              <div className="mt-2 flex flex-wrap gap-2">
              <select
                value={personFilter}
                onChange={(e) => setPersonFilter(e.target.value)}
                aria-label="Filter by historical personality"
                className="rounded-xl border px-3 py-2 text-xs sm:text-sm bg-[var(--bg-surface)]"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                {allPersonalities.map((person) => (
                  <option key={person} value={person}>
                    {person === "All" ? "Everyone" : person}
                  </option>
                ))}
              </select>

              <select
                value={regionFilter}
                onChange={(e) => setRegionFilter(e.target.value)}
                aria-label="Filter by region"
                className="rounded-xl border px-3 py-2 text-xs sm:text-sm bg-[var(--bg-surface)]"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                {allRegions.map((reg) => (
                  <option key={reg} value={reg}>
                    {reg === "All" ? "All places" : reg}
                  </option>
                ))}
              </select>

              <label
                style={{ borderColor: "var(--border-subtle)" }}
                className="flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={onlyDisputed}
                  onChange={(e) => setOnlyDisputed(e.target.checked)}
                />
                <span>Only events where historians disagree</span>
              </label>
              </div>
              </details>
            </div>
          </div>
        </CmsSection>

        {/* Chronological Timeline + Connected Inspector */}
        <CmsSection sectionKey="history.timeline" label="Timeline" defaultOrder={2} locked={["hide", "remove"]} protectedReason="This is the main part of the page. Visitors would find the page empty without it.">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Timeline Column */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold opacity-80 px-1">
              <span>{filteredEvents.length} {filteredEvents.length === 1 ? "event" : "events"}</span>
              {(period !== "all" ||
                personFilter !== "All" ||
                regionFilter !== "All" ||
                onlyDisputed ||
                searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setPeriod("all");
                    setPersonFilter("All");
                    setRegionFilter("All");
                    setOnlyDisputed(false);
                    setSearchQuery("");
                  }}
                  className="underline text-gold"
                >
                  Clear Filters
                </button>
              )}
            </div>

            <AddEntry collection="timeline" />
            {filteredEvents.length === 0 ? (
              <div
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-2xl border p-8 text-center space-y-2 text-sm"
              >
                <p className="font-serif text-lg font-bold">
                  No historical events match this combination
                </p>
                <p style={{ color: "var(--theme-text-muted)" }} className="text-xs">
                  Reset the era, personality, or disputed-dates filters to view the full verified timeline.
                </p>
              </div>
            ) : (
              filteredEvents.map((ev) => {
                const isSelected = selectedEvent.id === ev.id;
                return (
                  <CmsMagneticCard
                    key={ev.id}
                    {...entry("timeline", ev.id)}
                    className="rounded-2xl border transition-colors"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: isSelected
                        ? "#C59B27"
                        : "var(--border-subtle)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedEvent(ev)}
                      aria-pressed={isSelected}
                      className="w-full text-left p-4 sm:p-5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/45 bg-gold/12 px-2.5 py-0.5 text-[11px] font-bold text-gold">
                          <Calendar className="h-3 w-3" />
                          {ev.dateLabel}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {ev.disputedNote && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/45 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold" style={{ color: "var(--text-primary)" }}>
                              <AlertTriangle className="h-3 w-3" />
                              Debated Date / Account
                            </span>
                          )}
                          <span className="text-[11px] opacity-70 inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" />
                            {ev.place}
                          </span>
                        </div>
                      </div>

                      <h2 className="font-serif text-lg sm:text-xl font-bold leading-snug">
                        {ev.title}
                      </h2>
                      <p
                        style={{ color: "var(--theme-text-muted)" }}
                        className="text-xs sm:text-sm leading-relaxed"
                      >
                        {ev.summary}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                        <span className="inline-flex items-center gap-1 opacity-75">
                          <Users className="h-3 w-3 text-gold" />
                          {ev.personalities.join(", ")}
                        </span>
                        <span className="font-bold text-gold">
                          {isSelected ? "Inspecting Connections ●" : "Inspect Connections →"}
                        </span>
                      </div>
                    </button>
                  </CmsMagneticCard>
                );
              })
            )}
          </div>

          {/* Right Connections & Primary Source Panel */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
            <div
              {...entry("timeline", selectedEvent.id)}
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-2xl border p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-gold">
                    Event Dossier · {selectedEvent.dateLabel}
                  </span>
                  <h2 className="font-serif text-2xl font-bold leading-tight mt-1">
                    {selectedEvent.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setQuoteModal({
                      title: `Sikh History · ${selectedEvent.dateLabel}`,
                      quoteText: `${selectedEvent.title} — ${selectedEvent.summary}`,
                      citation:
                        selectedEvent.references[0]?.citation ||
                        "Learn Sikhi Historical Archive",
                    })
                  }
                  style={{ borderColor: "var(--border-subtle)" }}
                  className="shrink-0 rounded-xl border p-2 hover:border-gold"
                  title="Share Quote & Citation Card"
                >
                  <Share2 className="h-4 w-4 text-gold" />
                </button>
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                <span
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1"
                >
                  <MapPin className="h-3.5 w-3.5 text-gold" />
                  {selectedEvent.place} ({selectedEvent.region})
                </span>
              </div>

              <p className="text-sm leading-relaxed">{selectedEvent.summary}</p>

              {selectedEvent.disputedNote && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs space-y-1">
                  <div className="font-bold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Historiographical &amp; Dating Note
                  </div>
                  <p className="leading-relaxed opacity-90">
                    {selectedEvent.disputedNote}
                  </p>
                </div>
              )}

              {/* Primary & Secondary References */}
              <div className="space-y-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-gold">
                  Verified Primary &amp; Secondary References
                </h3>
                <div className="space-y-1.5">
                  {selectedEvent.references.map((ref, idx) => (
                    <div
                      key={idx}
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="rounded-xl border p-2.5 text-xs space-y-0.5"
                    >
                      <span className="font-bold uppercase tracking-wider text-[10px] text-gold">
                        {ref.kind === "primary"
                          ? "Primary Historical Record"
                          : "Secondary Scholarship"}
                      </span>
                      <p>{ref.citation}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Connected Manuscripts & Pages */}
              {selectedEvent.connectedManuscripts.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-gold">
                    Connected Manuscripts, Granths &amp; Galleries
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {selectedEvent.connectedManuscripts.map((m) => (
                      <Link
                        key={m.title}
                        href={m.href}
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold hover:border-gold"
                      >
                        <span>{m.title}</span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-gold" />
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Connected Timeline Events */}
              {relatedEvents.length > 0 && (
                <div className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-gold flex items-center gap-1.5">
                    <GitBranch className="h-3.5 w-3.5" />
                    Related Milestones (People &amp; Places)
                  </h3>
                  <div className="space-y-1.5">
                    {relatedEvents.map((rel) => (
                      <button
                        key={rel.id}
                        type="button"
                        onClick={() => setSelectedEvent(rel)}
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="w-full text-left rounded-xl border px-3 py-2 text-xs hover:border-gold flex items-center justify-between gap-2"
                      >
                        <span className="truncate font-semibold">{rel.title}</span>
                        <span className="text-[10px] opacity-70 shrink-0">{rel.dateLabel}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
        </CmsSection>
          </>
        )}
      </main>

      <Footer />

      <QuoteCardModal
        open={Boolean(quoteModal)}
        quote={quoteModal}
        onClose={() => setQuoteModal(null)}
      />
    </div>
  );
}
