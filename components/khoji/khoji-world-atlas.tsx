"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Clock,
  Globe2,
  List,
  MapPin,
  Network,
  Route,
} from "lucide-react";
import type {
  CanonicalEntity,
  HistoricalAtlasRoute,
  HistoricalPolityZone,
} from "@/lib/knowledge/schema";

const KhojiWorldAtlasMap = dynamic(
  () =>
    import("@/components/khoji/khoji-world-atlas-map").then(
      (m) => m.KhojiWorldAtlasMap
    ),
  {
    ssr: false,
    loading: () => (
      <div
        style={{
          backgroundColor: "var(--dp-surface-subtle)",
          borderColor: "var(--dp-border)",
          color: "var(--dp-ink-muted)",
        }}
        className="flex h-[460px] sm:h-[580px] w-full items-center justify-center rounded-3xl border text-sm font-medium"
      >
        Loading Natural Earth physical atlas…
      </div>
    ),
  }
);

interface KhojiWorldAtlasProps {
  entities: CanonicalEntity[];
  routes: HistoricalAtlasRoute[];
  polities: HistoricalPolityZone[];
  activeYear: number;
  onChangeYear: (year: number) => void;
  selectedEntityId: string | null;
  onSelectEntity: (id: string | null) => void;
  onOpenInMap: (entityId: string) => void;
  onOpenInParallel: (entityId: string, year?: number) => void;
}

const CAMERA_PRESETS: { label: string; center: [number, number]; zoom: number }[] = [
  { label: "World 1500", center: [22, 32], zoom: 2 },
  { label: "Punjab & Himalayas", center: [30.2, 79.2], zoom: 5 },
  { label: "Silk Road & Middle East", center: [31, 52], zoom: 3.5 },
  { label: "Indian Ocean & East Asia", center: [18, 96], zoom: 3 },
  { label: "Europe & Africa", center: [22, 8], zoom: 2.6 },
  { label: "The Americas", center: [4, -76], zoom: 2.7 },
];

export function KhojiWorldAtlas({
  entities,
  routes,
  polities,
  activeYear,
  onChangeYear,
  selectedEntityId,
  onSelectEntity,
  onOpenInMap,
  onOpenInParallel,
}: KhojiWorldAtlasProps) {
  const [viewMode, setViewMode] = useState<"map" | "list">("map");
  const [showPolities, setShowPolities] = useState(true);
  const [showTradeRoutes, setShowTradeRoutes] = useState(true);
  const [showUdasiRoutes, setShowUdasiRoutes] = useState(true);
  const [showWorldEvents, setShowWorldEvents] = useState(true);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [isDark, setIsDark] = useState(false);
  const [focusBounds, setFocusBounds] = useState<{
    center: [number, number];
    zoom: number;
    nonce: number;
  } | null>(null);

  useEffect(() => {
    const check = () =>
      setIsDark(document.documentElement.classList.contains("dark"));
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => obs.disconnect();
  }, []);

  const geoEntities = useMemo(
    () => entities.filter((e) => Boolean(e.coordinates)),
    [entities]
  );

  // When cross-view selection lands on an entity with coordinates, fly to it once
  const selectedEntity = useMemo(
    () => geoEntities.find((e) => e.id === selectedEntityId) ?? null,
    [geoEntities, selectedEntityId]
  );

  const selectedRoute = useMemo(
    () => routes.find((r) => r.id === selectedRouteId) ?? null,
    [routes, selectedRouteId]
  );

  useEffect(() => {
    if (!selectedEntity?.coordinates) return;
    setFocusBounds({
      center: [selectedEntity.coordinates.lat, selectedEntity.coordinates.lon],
      zoom: selectedEntity.tags.includes("udasi-research") ? 5 : 4,
      nonce: Date.now(),
    });
    // Only re-center when selected entity ID changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEntity?.id]);

  const activePolitiesCount = useMemo(
    () =>
      polities.filter((p) => activeYear >= p.startYear && activeYear <= p.endYear)
        .length,
    [polities, activeYear]
  );

  return (
    <div className="space-y-4">
      {/* Atlas Controls Toolbar */}
      <section
        aria-label="Historical World Atlas controls"
        style={{
          backgroundColor: "var(--dp-surface)",
          borderColor: "var(--dp-border)",
        }}
        className="space-y-3 rounded-3xl border p-4 sm:p-5"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3 flex-1 min-w-[230px]">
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
                <label htmlFor="khoji-atlas-year" className="truncate text-center">
                  Active polities ({activePolitiesCount} approx.)
                </label>
                <span className="shrink-0">1539</span>
              </div>
              <input
                id="khoji-atlas-year"
                type="range"
                min={1469}
                max={1539}
                value={activeYear}
                onChange={(e) => onChangeYear(Number(e.target.value))}
                className="w-full accent-[#1842e6] cursor-pointer"
              />
            </div>
          </div>

          <div
            style={{
              backgroundColor: "var(--dp-surface-subtle)",
              borderColor: "var(--dp-border)",
            }}
            className="inline-flex rounded-full border p-0.5 self-start lg:self-auto"
          >
            <button
              type="button"
              aria-pressed={viewMode === "map"}
              onClick={() => setViewMode("map")}
              style={{
                backgroundColor:
                  viewMode === "map" ? "var(--dp-surface)" : "transparent",
                color: "var(--dp-ink)",
              }}
              className="discover-focus-ring inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold"
            >
              <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Atlas</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "list"}
              onClick={() => setViewMode("list")}
              style={{
                backgroundColor:
                  viewMode === "list" ? "var(--dp-surface)" : "transparent",
                color: "var(--dp-ink)",
              }}
              className="discover-focus-ring inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold"
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              <span>List ({geoEntities.length})</span>
            </button>
          </div>
        </div>

        {/* Region Presets */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span style={{ color: "var(--dp-ink-muted)" }} className="font-semibold mr-1">
            Focus region:
          </span>
          {CAMERA_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() =>
                setFocusBounds({ center: p.center, zoom: p.zoom, nonce: Date.now() })
              }
              style={{
                backgroundColor: "var(--dp-bg)",
                borderColor: "var(--dp-border)",
                color: "var(--dp-ink)",
              }}
              className="discover-focus-ring rounded-full border px-2.5 py-1 font-semibold hover:opacity-85"
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Layer Toggles */}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {[
            { checked: showPolities, set: setShowPolities, label: `c. ${activeYear} Polities` },
            { checked: showUdasiRoutes, set: setShowUdasiRoutes, label: "Schematic Udasi Corridors" },
            { checked: showTradeRoutes, set: setShowTradeRoutes, label: "Documented Trade Routes" },
            { checked: showWorldEvents, set: setShowWorldEvents, label: "World Events (1469–1539)" },
          ].map((l) => (
            <label key={l.label} className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
              <input
                type="checkbox"
                checked={l.checked}
                onChange={(e) => l.set(e.target.checked)}
                className="accent-[#1842e6]"
              />
              <span>{l.label}</span>
            </label>
          ))}
        </div>
      </section>

      {/* Main Atlas + Inspector Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-3 min-w-0">
          {viewMode === "map" ? (
            <div
              style={{ borderColor: "var(--dp-border)" }}
              className="overflow-hidden rounded-3xl border shadow-sm"
            >
              <KhojiWorldAtlasMap
                entities={geoEntities}
                routes={routes}
                polities={polities}
                activeYear={activeYear}
                showPolities={showPolities}
                showTradeRoutes={showTradeRoutes}
                showUdasiRoutes={showUdasiRoutes}
                showWorldEvents={showWorldEvents}
                selectedEntityId={selectedEntity?.id ?? null}
                selectedRouteId={selectedRouteId}
                focusBounds={focusBounds}
                isDark={isDark}
                onSelectEntity={(id) => {
                  setSelectedRouteId(null);
                  onSelectEntity(id);
                }}
                onSelectRoute={(rid) => {
                  onSelectEntity(null);
                  setSelectedRouteId(rid);
                }}
              />
            </div>
          ) : (
            <div
              style={{
                backgroundColor: "var(--dp-surface)",
                borderColor: "var(--dp-border)",
              }}
              className="max-h-[580px] overflow-y-auto rounded-3xl border p-4"
            >
              <ul className="divide-y" style={{ borderColor: "var(--dp-border)" }}>
                {geoEntities.map((e) => (
                  <li key={e.id} className="py-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRouteId(null);
                        onSelectEntity(e.id);
                      }}
                      className="discover-focus-ring flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{e.label}</p>
                        <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs truncate">
                          {e.coordinates?.modernName || e.modernSiteName} ·{" "}
                          {e.coordinates?.precision.replace(/_/g, " ")}
                        </p>
                      </div>
                      <MapPin className="h-4 w-4 shrink-0 opacity-55" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Geographical Uncertainty Legend */}
          <div
            style={{
              backgroundColor: "var(--dp-surface)",
              borderColor: "var(--dp-border)",
              color: "var(--dp-ink-muted)",
            }}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border px-4 py-2.5 text-[11px]"
          >
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#2a6949]" /> Documented site
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#b5840e]" /> Traditional Udasi location
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#b45309] ring-1 ring-dashed ring-[#b45309]" /> Disputed / symbolic
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#2e5480]" /> 1469–1539 world event
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-4 border-t-2 border-dotted border-[#8c5a0b]" /> Schematic corridor (not exact path)
            </span>
          </div>
        </div>

        {/* Right-Hand Location / Route Evidence Inspector */}
        <aside
          aria-label="Atlas location and route evidence inspector"
          style={{
            backgroundColor: "var(--dp-surface)",
            borderColor: "var(--dp-border)",
          }}
          className="flex max-h-[640px] flex-col overflow-y-auto rounded-3xl border p-4 sm:p-5 space-y-4"
        >
          {selectedRoute ? (
            <div className="space-y-3">
              <span
                style={{
                  backgroundColor:
                    selectedRoute.routeKind === "historical_trade_route"
                      ? "var(--kp-badge-ok-bg)"
                      : "var(--kp-badge-draft-bg)",
                  color:
                    selectedRoute.routeKind === "historical_trade_route"
                      ? "var(--kp-badge-ok-fg)"
                      : "var(--kp-badge-draft-fg)",
                }}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold"
              >
                <Route className="h-3 w-3" aria-hidden="true" />
                <span>
                  {selectedRoute.routeKind === "historical_trade_route"
                    ? "Documented trade corridor"
                    : selectedRoute.confidence === "disputed_corridor"
                    ? "Disputed schematic corridor"
                    : "Traditional schematic corridor"}
                </span>
              </span>

              <h2 className="font-serif text-2xl font-bold leading-snug">
                {selectedRoute.name}
              </h2>
              <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs font-semibold">
                {selectedRoute.periodLabel}
              </p>
              <p
                style={{
                  backgroundColor: "var(--kp-badge-draft-bg)",
                  color: "var(--kp-badge-draft-fg)",
                }}
                className="flex items-start gap-1.5 rounded-xl p-3 text-xs leading-relaxed"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{selectedRoute.uncertaintyNote}</span>
              </p>
              <div className="text-xs space-y-1">
                <p className="font-bold">Waypoints ({selectedRoute.waypoints.length})</p>
                <ol className="list-decimal pl-5 space-y-0.5" style={{ color: "var(--dp-ink-muted)" }}>
                  {selectedRoute.waypoints.map((wp, i) => (
                    <li key={i}>{wp.label}</li>
                  ))}
                </ol>
              </div>
              <p style={{ color: "var(--dp-ink-muted)" }} className="text-[11px]">
                <strong>Source:</strong> {selectedRoute.citation}
              </p>
              {selectedRoute.sourceDocumentSlug && (
                <Link
                  href={`/khoji-preview/research/${selectedRoute.sourceDocumentSlug}`}
                  style={{ color: "var(--dp-link)" }}
                  className="discover-focus-ring inline-flex items-center gap-1 text-xs font-bold hover:underline"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Read full route dossier</span>
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              )}
            </div>
          ) : selectedEntity ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  style={{
                    backgroundColor: "var(--dp-surface-subtle)",
                    color: "var(--dp-ink)",
                  }}
                  className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                >
                  {selectedEntity.coordinates?.precision.replace(/_/g, " ")}
                </span>
                {selectedEntity.eraOrDate && (
                  <span style={{ color: "var(--dp-ink-muted)" }} className="text-[11px] font-semibold">
                    {selectedEntity.eraOrDate}
                  </span>
                )}
              </div>

              <h2 className="font-serif text-2xl font-bold leading-snug">
                {selectedEntity.label}
              </h2>
              {selectedEntity.labelPa && (
                <p className="kp-gurmukhi text-sm opacity-85" lang="pa">
                  {selectedEntity.labelPa}
                </p>
              )}
              {selectedEntity.coordinates?.modernName && (
                <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs font-semibold">
                  Modern reference: {selectedEntity.coordinates.modernName}
                </p>
              )}
              <p className="text-sm leading-relaxed">{selectedEntity.summary}</p>

              {selectedEntity.coordinates?.uncertaintyNote && (
                <p
                  style={{
                    backgroundColor: "var(--kp-badge-draft-bg)",
                    color: "var(--kp-badge-draft-fg)",
                  }}
                  className="flex items-start gap-1.5 rounded-xl p-2.5 text-[11px] leading-relaxed"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{selectedEntity.coordinates.uncertaintyNote}</span>
                </p>
              )}

              <div
                style={{ borderColor: "var(--dp-border)" }}
                className="flex flex-wrap gap-2 border-t pt-3"
              >
                <button
                  type="button"
                  onClick={() => onOpenInMap(selectedEntity.id)}
                  style={{
                    backgroundColor: "var(--kp-cta-bg)",
                    color: "var(--kp-cta-fg)",
                  }}
                  className="discover-focus-ring inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold"
                >
                  <Network className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Knowledge Map</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onOpenInParallel(
                      selectedEntity.id,
                      selectedEntity.startYear ?? activeYear
                    )
                  }
                  style={{
                    backgroundColor: "var(--dp-bg)",
                    borderColor: "var(--dp-border)",
                    color: "var(--dp-ink)",
                  }}
                  className="discover-focus-ring inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold"
                >
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Parallel History</span>
                </button>
                {selectedEntity.href?.startsWith("/khoji-preview/research/") && (
                  <Link
                    href={selectedEntity.href}
                    style={{ color: "var(--dp-link)" }}
                    className="discover-focus-ring inline-flex items-center gap-1 px-2 py-1.5 text-xs font-bold hover:underline"
                  >
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Read dossier</span>
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="my-auto space-y-2 text-center py-8">
              <Globe2 className="mx-auto h-7 w-7 opacity-40" aria-hidden="true" />
              <p className="font-serif text-xl font-bold">Select a site or corridor</p>
              <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs leading-relaxed">
                Click any marker or dashed schematic line to inspect coordinates,
                uncertainty caveats, sources, and jump across all four Khoji views.
                Zero modern political borders are displayed.
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
