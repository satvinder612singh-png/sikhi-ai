"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Compass,
  Info,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Route,
} from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { AddEntry } from "@/components/cms/add-entry";
import { entry, useCollection } from "@/components/cms/use-collection";
import {
  ATLAS_CATEGORY_META,
  ATLAS_JOURNEY_ROUTES,
  HERITAGE_ATLAS_LOCATIONS,
  type AtlasCategory,
  type HeritageAtlasLocation,
} from "@/lib/sikh-heritage-atlas";
import {
  HISTORICAL_PERIODS,
  type HistoricalPeriodId,
} from "@/lib/sikh-history-data";

const MAP_WIDTH = 960;
const MAP_HEIGHT = 640;
const LON_MIN = 69.0;
const LON_MAX = 87.5;
const LAT_MIN = 17.5;
const LAT_MAX = 35.5;

/**
 * Simple deterministic equirectangular projection over South Asia / Punjab
 * bounded to documented settlement coordinates without external tile charges.
 */
function projectCoords(lat: number, lon: number): { x: number; y: number } {
  const x = ((lon - LON_MIN) / (LON_MAX - LON_MIN)) * (MAP_WIDTH - 90) + 45;
  const y = ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * (MAP_HEIGHT - 80) + 40;
  return { x, y };
}

export function HeritageAtlasMap({
  onSelectTimelineEvent,
}: {
  onSelectTimelineEvent?: (eventId: string) => void;
}) {
  const { locale } = useLocale();
  const [category, setCategory] = useState<AtlasCategory>("all");
  const [period, setPeriod] = useState<HistoricalPeriodId>("all");
  const [showRoutes, setShowRoutes] = useState<boolean>(true);
  const [showProviderEval, setShowProviderEval] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1.35);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 95, y: 120 });
  const [selectedId, setSelectedId] = useState<string>("loc-amritsar");

  const places = useCollection("places", HERITAGE_ATLAS_LOCATIONS);
  const filteredLocations = useMemo(() => {
    return places.filter((loc) => {
      if (category !== "all" && !loc.categories.includes(category)) return false;
      if (period !== "all" && loc.period !== period) return false;
      return true;
    });
  }, [places, category, period]);

  const selectedLocation: HeritageAtlasLocation =
    filteredLocations.find((l) => l.id === selectedId) ||
    filteredLocations[0] ||
    HERITAGE_ATLAS_LOCATIONS[4];

  const locationLookup = useMemo(() => {
    const map = new Map<string, HeritageAtlasLocation>();
    for (const loc of places) map.set(loc.id, loc);
    return map;
  }, [places]);

  const viewWidth = MAP_WIDTH / zoom;
  const viewHeight = MAP_HEIGHT / zoom;
  const viewX = Math.max(0, Math.min(MAP_WIDTH - viewWidth, pan.x));
  const viewY = Math.max(0, Math.min(MAP_HEIGHT - viewHeight, pan.y));

  const focusPunjab = () => {
    setZoom(1.85);
    setPan({ x: 140, y: 65 });
  };

  const resetFullSubcontinent = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const nudgePan = (dx: number, dy: number) => {
    setPan((prev) => ({
      x: Math.max(0, Math.min(MAP_WIDTH - viewWidth, prev.x + dx)),
      y: Math.max(0, Math.min(MAP_HEIGHT - viewHeight, prev.y + dy)),
    }));
  };

  return (
    <div className="space-y-4">
      {/* Atlas Filters Toolbar */}
      <div
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
        className="rounded-2xl border p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {ATLAS_CATEGORY_META.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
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
                  className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-bold hover:border-gold ${
                    locale === "pa" ? "font-gurmukhi" : ""
                  }`}
                >
                  {locale === "pa" ? cat.labelPa : cat.labelEn}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter Atlas by Historical Era"
              value={period}
              onChange={(e) => setPeriod(e.target.value as HistoricalPeriodId)}
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-semibold"
            >
              {HISTORICAL_PERIODS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowRoutes((v) => !v)}
              aria-pressed={showRoutes}
              style={{
                backgroundColor: showRoutes
                  ? "var(--accent-primary)"
                  : "var(--bg-tertiary)",
                color: showRoutes ? "var(--cta-text)" : "var(--text-primary)",
                borderColor: "var(--border-subtle)",
              }}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold"
            >
              <Route className="h-3.5 w-3.5" />
              Approximate Journeys
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <p style={{ color: "var(--theme-text-muted)" }}>
            Showing <strong>{filteredLocations.length}</strong> documented sites · Dashed paths denote schematic/disputed corridors, not exact GPS tracks.
          </p>
          <button
            type="button"
            onClick={() => setShowProviderEval((v) => !v)}
            className="inline-flex items-center gap-1 font-semibold text-gold hover:underline"
          >
            <Info className="h-3.5 w-3.5" />
            {showProviderEval ? "Hide Map Licensing Note" : "Map Engine & Attribution Note"}
          </button>
        </div>

        {showProviderEval && (
          <div
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-xl border p-3 text-xs leading-relaxed space-y-1"
          >
            <p className="font-bold">
              Map Engine Architecture &amp; Open Licensing Verification
            </p>
            <p style={{ color: "var(--theme-text-muted)" }}>
              This Atlas currently uses a zero-cost, offline-capable equirectangular vector SVG canvas projected over WGS84 settlement coordinates — eliminating third-party tile quotas, privacy tracking, and homepage JS weight. For future street-level panning, <strong>MapLibre GL JS</strong> (BSD-3-Clause) paired with self-hosted <strong>Protomaps PMTiles</strong> or <strong>OpenFreeMap</strong> (`© OpenStreetMap contributors`, ODbL 1.0) can be dynamically mounted here with zero license fees.
            </p>
          </div>
        )}
      </div>

      {/* Main Split: Interactive Map Canvas + Detailed Location Dossier */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
          className="lg:col-span-7 rounded-3xl border p-3 sm:p-4 space-y-3"
        >
          {/* Zoom & Region View Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={focusPunjab}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="min-h-[36px] rounded-lg border px-2.5 py-1 font-semibold hover:border-gold"
              >
                Focus Greater Punjab
              </button>
              <button
                type="button"
                onClick={resetFullSubcontinent}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold hover:border-gold"
              >
                <RotateCcw className="h-3 w-3" /> All South Asia
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Pan left"
                onClick={() => nudgePan(-45, 0)}
                style={{ borderColor: "var(--border-subtle)" }}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg border hover:border-gold"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Pan up"
                onClick={() => nudgePan(0, -45)}
                style={{ borderColor: "var(--border-subtle)" }}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg border hover:border-gold"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Pan down"
                onClick={() => nudgePan(0, 45)}
                style={{ borderColor: "var(--border-subtle)" }}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg border hover:border-gold"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Pan right"
                onClick={() => nudgePan(45, 0)}
                style={{ borderColor: "var(--border-subtle)" }}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg border hover:border-gold"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.3).toFixed(2))))}
                style={{ borderColor: "var(--border-subtle)" }}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg border hover:border-gold ml-1"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(2.8, Number((z + 0.3).toFixed(2))))}
                style={{ borderColor: "var(--border-subtle)" }}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg border hover:border-gold"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Interactive SVG Heritage Canvas */}
          <div
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
            }}
            className="relative w-full overflow-hidden rounded-2xl border"
          >
            <svg
              role="img"
              aria-label="Interactive Sikh Heritage Atlas map"
              viewBox={`${viewX} ${viewY} ${viewWidth} ${viewHeight}`}
              className="w-full h-[360px] sm:h-[440px] block select-none"
            >
              {/* Stylized Graticule Grid */}
              {[20, 24, 28, 32].map((lat) => {
                const { y } = projectCoords(lat, LON_MIN);
                return (
                  <g key={`lat-${lat}`}>
                    <line
                      x1={0}
                      y1={y}
                      x2={MAP_WIDTH}
                      y2={y}
                      stroke="currentColor"
                      strokeOpacity={0.08}
                      strokeDasharray="4 4"
                    />
                    <text
                      x={12}
                      y={y - 4}
                      fontSize={9}
                      fill="currentColor"
                      opacity={0.4}
                    >
                      {lat}°N
                    </text>
                  </g>
                );
              })}
              {[72, 75, 78, 82, 85].map((lon) => {
                const { x } = projectCoords(LAT_MAX, lon);
                return (
                  <g key={`lon-${lon}`}>
                    <line
                      x1={x}
                      y1={0}
                      x2={x}
                      y2={MAP_HEIGHT}
                      stroke="currentColor"
                      strokeOpacity={0.08}
                      strokeDasharray="4 4"
                    />
                    <text
                      x={x + 4}
                      y={MAP_HEIGHT - 12}
                      fontSize={9}
                      fill="currentColor"
                      opacity={0.4}
                    >
                      {lon}°E
                    </text>
                  </g>
                );
              })}

              {/* Schematic Stylised Punjab Rivers Context (Ravi, Beas, Sutlej, Yamuna) */}
              <path
                d="M 285 95 Q 320 135 270 195"
                fill="none"
                stroke="#38BDF8"
                strokeOpacity={0.35}
                strokeWidth={2.5}
              />
              <path
                d="M 355 110 Q 340 155 315 190"
                fill="none"
                stroke="#38BDF8"
                strokeOpacity={0.35}
                strokeWidth={2.5}
              />
              <path
                d="M 410 125 Q 360 175 290 205"
                fill="none"
                stroke="#38BDF8"
                strokeOpacity={0.35}
                strokeWidth={2.5}
              />
              <path
                d="M 435 160 Q 455 240 530 295"
                fill="none"
                stroke="#38BDF8"
                strokeOpacity={0.28}
                strokeWidth={2}
              />

              {/* Approximate / Disputed Journey Routes */}
              {showRoutes &&
                ATLAS_JOURNEY_ROUTES.filter(
                  (r) => period === "all" || r.period === period
                ).map((route) => {
                  const pts = route.pointIds
                    .map((pid) => locationLookup.get(pid))
                    .filter((x): x is HeritageAtlasLocation => Boolean(x))
                    .map((loc) => {
                      const p = projectCoords(loc.lat, loc.lon);
                      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                    })
                    .join(" ");
                  if (!pts) return null;
                  const isDisputed = route.precision === "disputed_route";
                  return (
                    <polyline
                      key={route.id}
                      points={pts}
                      fill="none"
                      stroke={isDisputed ? "#F59E0B" : "#C59B27"}
                      strokeWidth={2}
                      strokeOpacity={0.75}
                      strokeDasharray={isDisputed ? "3 5" : "7 4"}
                    />
                  );
                })}

              {/* Historical Location Pins */}
              {filteredLocations.map((loc) => {
                const { x, y } = projectCoords(loc.lat, loc.lon);
                const active = selectedLocation?.id === loc.id;
                const radius = active ? 8.5 / Math.sqrt(zoom) : 5.5 / Math.sqrt(zoom);
                return (
                  <g
                    key={loc.id}
                    transform={`translate(${x}, ${y})`}
                    className="cursor-pointer"
                    onClick={() => setSelectedId(loc.id)}
                  >
                    <title>
                      {loc.nameEn} ({loc.yearLabel})
                    </title>
                    {active && (
                      <circle
                        r={radius * 1.9}
                        fill="#C59B27"
                        fillOpacity={0.22}
                      />
                    )}
                    <circle
                      r={radius}
                      fill={active ? "#C59B27" : "var(--bg-primary)"}
                      stroke={loc.disputedNote ? "#F59E0B" : "#C59B27"}
                      strokeWidth={active ? 2.5 : 1.75}
                    />
                    <text
                      x={radius + 4}
                      y={3}
                      fontSize={Math.max(7.5, 11 / Math.sqrt(zoom))}
                      fontWeight={active ? 700 : 600}
                      fill="currentColor"
                      opacity={active ? 1 : 0.78}
                    >
                      {loc.nameEn.split(" (")[0]}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Accessible Keyboard Site Buttons */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-gold">
              Select Historical Place ({filteredLocations.length})
            </p>
            <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto pr-1">
              <AddEntry collection="places" />
              {filteredLocations.map((loc) => {
                const active = selectedLocation?.id === loc.id;
                return (
                  <button
                    key={loc.id}
                    {...entry("places", loc.id)}
                    type="button"
                    onClick={() => setSelectedId(loc.id)}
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
                    className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold hover:border-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                  >
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span>{loc.nameEn.split(" (")[0]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Location Dossier Panel */}
        <aside
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
          className="lg:col-span-5 rounded-3xl border p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-full border px-3 py-1 font-bold text-gold"
            >
              {selectedLocation.yearLabel}
            </span>
            <span
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
            >
              {selectedLocation.coordinatesPrecision === "exact_site"
                ? "Verified Modern Site Coordinates"
                : "Approximate Region"}
            </span>
          </div>

          <div className="space-y-1">
            <h3 className="font-serif text-2xl font-bold leading-snug">
              {selectedLocation.nameEn}
            </h3>
            <p lang="pa" className="font-gurmukhi text-sm font-semibold text-gold">
              {selectedLocation.namePa} · {selectedLocation.modernRegion}
            </p>
            <p style={{ color: "var(--theme-text-muted)" }} className="text-[11px] font-mono">
              {selectedLocation.lat.toFixed(4)}° N, {selectedLocation.lon.toFixed(4)}° E
            </p>
          </div>

          <p className="text-sm leading-relaxed">{selectedLocation.summary}</p>

          {selectedLocation.disputedNote && (
            <div
              style={{
                backgroundColor: "rgba(245, 158, 11, 0.1)",
                borderColor: "rgba(245, 158, 11, 0.35)",
              }}
              className="rounded-2xl border p-3.5 text-xs space-y-1"
            >
              <p className="font-bold inline-flex items-center gap-1.5 text-amber-500">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                Historiographical / Chronological Note
              </p>
              <p style={{ color: "var(--theme-text-muted)" }} className="leading-relaxed">
                {selectedLocation.disputedNote}
              </p>
            </div>
          )}

          <div className="space-y-2 text-xs">
            <p className="font-bold uppercase tracking-wider text-gold inline-flex items-center gap-1.5">
              <Compass className="h-3.5 w-3.5" />
              Key Figures
            </p>
            <div className="flex flex-wrap gap-1.5">
              {selectedLocation.keyFigures.map((f) => (
                <span
                  key={f}
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="rounded-full border px-2.5 py-0.5 font-medium"
                >
                  {f}
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-bold uppercase tracking-wider text-gold inline-flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5" />
              Linked Manuscripts &amp; Chronicles
            </p>
            <ul className="space-y-1">
              {selectedLocation.linkedManuscripts.map((m) => (
                <li
                  key={m}
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="rounded-lg border px-3 py-1.5 font-medium"
                >
                  {m}
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-1.5 text-xs">
            <p className="font-bold uppercase tracking-wider text-gold">
              Primary &amp; Secondary References
            </p>
            {selectedLocation.citations.map((c, idx) => (
              <div
                key={idx}
                style={{ borderColor: "var(--border-subtle)" }}
                className="rounded-lg border px-3 py-2 flex items-start justify-between gap-2"
              >
                <div>
                  <span className="font-bold block">{c.title}</span>
                  <span style={{ color: "var(--theme-text-muted)" }}>
                    {c.author}
                  </span>
                </div>
                <span className="uppercase text-[10px] font-bold text-gold shrink-0">
                  {c.classification}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-xs" style={{ borderColor: "var(--border-subtle)" }}>
            {selectedLocation.timelineEventId && onSelectTimelineEvent ? (
              <button
                type="button"
                onClick={() =>
                  onSelectTimelineEvent(selectedLocation.timelineEventId!)
                }
                className="font-bold text-gold hover:underline inline-flex items-center gap-1"
              >
                View Event in Timeline <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <span />
            )}
            <Link
              href="/exhibitions"
              className="font-semibold hover:text-gold inline-flex items-center gap-1"
            >
              Related Exhibitions <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
