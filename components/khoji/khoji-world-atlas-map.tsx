"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import * as topojson from "topojson-client";
import worldLandData from "world-atlas/land-110m.json";
import type {
  CanonicalEntity,
  HistoricalAtlasRoute,
  HistoricalPolityZone,
} from "@/lib/knowledge/schema";

interface KhojiWorldAtlasMapProps {
  entities: CanonicalEntity[];
  routes: HistoricalAtlasRoute[];
  polities: HistoricalPolityZone[];
  activeYear: number;
  showPolities: boolean;
  showTradeRoutes: boolean;
  showUdasiRoutes: boolean;
  showWorldEvents: boolean;
  selectedEntityId: string | null;
  selectedRouteId: string | null;
  focusBounds: { center: [number, number]; zoom: number; nonce: number } | null;
  isDark: boolean;
  onSelectEntity: (id: string) => void;
  onSelectRoute: (id: string) => void;
}

export function KhojiWorldAtlasMap({
  entities,
  routes,
  polities,
  activeYear,
  showPolities,
  showTradeRoutes,
  showUdasiRoutes,
  showWorldEvents,
  selectedEntityId,
  selectedRouteId,
  focusBounds,
  isDark,
  onSelectEntity,
  onSelectRoute,
}: KhojiWorldAtlasMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const landLayerRef = useRef<L.GeoJSON | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);

  // Initialize Leaflet map once with Natural Earth physical land ONLY (zero modern political borders)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [26, 52],
      zoom: 2.5,
      minZoom: 1.5,
      maxZoom: 10,
      worldCopyJump: true,
      attributionControl: true,
      zoomControl: true,
    });
    map.attributionControl.setPrefix(false);
    map.attributionControl.addAttribution(
      "Natural Earth physical land (public domain, zero modern borders) · LearnSikhi Khoji Draft"
    );

    const topo = worldLandData as unknown as Parameters<typeof topojson.feature>[0];
    const landObj = (
      worldLandData as unknown as {
        objects: { land: Parameters<typeof topojson.feature>[1] };
      }
    ).objects.land;
    const rawGeo = topojson.feature(topo, landObj) as unknown as GeoJSON.FeatureCollection;

    // Remove Antarctica (< -62° lat) and unwrap ±180° antimeridian crossings (e.g. Chukotka/Eurasia, Fiji)
    // by shifting wrapped negative longitudes (+360) so Eurasia stays intact with zero horizontal streaks.
    const cleanFeatures: GeoJSON.Feature[] = [];
    const unwrapRing = (ring: number[][]): number[][] => {
      let crosses = false;
      for (let i = 1; i < ring.length; i += 1) {
        if (Math.abs(ring[i][0] - ring[i - 1][0]) > 180) {
          crosses = true;
          break;
        }
      }
      if (!crosses) return ring;
      return ring.map(([lon, lat]) => [lon < -150 ? lon + 360 : lon, lat]);
    };
    const isAntarcticaRing = (ring: number[][]): boolean => {
      let sumLat = 0;
      for (const pt of ring) sumLat += pt[1];
      return sumLat / Math.max(1, ring.length) < -62;
    };

    const srcFeatures =
      rawGeo.type === "FeatureCollection"
        ? rawGeo.features
        : [{ type: "Feature" as const, properties: {}, geometry: rawGeo as unknown as GeoJSON.Geometry }];

    for (const feat of srcFeatures) {
      const geom = feat.geometry;
      if (geom.type === "Polygon") {
        if (isAntarcticaRing(geom.coordinates[0])) continue;
        cleanFeatures.push({
          type: "Feature",
          properties: feat.properties,
          geometry: {
            type: "Polygon",
            coordinates: geom.coordinates.map(unwrapRing),
          },
        });
      } else if (geom.type === "MultiPolygon") {
        const kept = geom.coordinates
          .filter((poly) => !isAntarcticaRing(poly[0]))
          .map((poly) => poly.map(unwrapRing));
        if (kept.length > 0) {
          cleanFeatures.push({
            type: "Feature",
            properties: feat.properties,
            geometry: { type: "MultiPolygon", coordinates: kept },
          });
        }
      }
    }

    const landGeoJson: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: cleanFeatures,
    };

    const landLayer = L.geoJSON(landGeoJson, {
      style: {
        fillColor: "#e8e1d1",
        fillOpacity: 1,
        color: "#b7ab93",
        weight: 0.7,
      },
      interactive: false,
    }).addTo(map);

    const overlayGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    landLayerRef.current = landLayer;
    overlayGroupRef.current = overlayGroup;

    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      landLayerRef.current = null;
      overlayGroupRef.current = null;
    };
  }, []);

  // Sync ocean & physical land colours with Ivory Editorial / Midnight Heritage dark mode
  useEffect(() => {
    const map = mapRef.current;
    const land = landLayerRef.current;
    if (!map || !land) return;
    map.getContainer().style.backgroundColor = isDark ? "#0d1422" : "#dce6ef";
    land.setStyle({
      fillColor: isDark ? "#1e2636" : "#ece5d5",
      fillOpacity: 1,
      color: isDark ? "#394660" : "#b8ac94",
      weight: 0.7,
    });
  }, [isDark]);

  // Move camera smoothly when preset / cross-view selection changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusBounds) return;
    map.flyTo(focusBounds.center, focusBounds.zoom, { duration: 0.7 });
  }, [focusBounds]);

  // Render active c. 1500 polities, trade networks, schematic Udasi corridors & precision-coded markers
  useEffect(() => {
    const group = overlayGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // 1. Approximate c. 1469–1539 historical polity spheres
    if (showPolities) {
      for (const polity of polities) {
        if (activeYear < polity.startYear || activeYear > polity.endYear) continue;
        const color = isDark ? polity.colorDark : polity.colorLight;
        const poly = L.polygon(polity.polygon, {
          color,
          weight: 1.15,
          dashArray: "4 4",
          fillColor: color,
          fillOpacity: isDark ? 0.16 : 0.14,
        });
        poly.bindTooltip(
          `<strong>${polity.name}</strong><br/><span style="font-size:10px">${polity.periodLabel} · Approximate sphere only</span>`,
          { sticky: true, direction: "top" }
        );
        poly.addTo(group);
      }
    }

    // 2. Documented trade routes & schematic Udasi corridors
    for (const route of routes) {
      const isTrade = route.routeKind === "historical_trade_route";
      if (isTrade && !showTradeRoutes) continue;
      if (!isTrade && !showUdasiRoutes) continue;
      const isSelected = route.id === selectedRouteId;

      const latlngs: [number, number][] = route.waypoints.map((w) => [w.lat, w.lon]);
      const line = L.polyline(latlngs, {
        color: isTrade
          ? isDark
            ? "#8ba3c4"
            : "#4c6b8a"
          : route.confidence === "disputed_corridor"
          ? isDark
            ? "#f59e0b"
            : "#b45309"
          : isDark
          ? "#e5b84b"
          : "#8c5a0b",
        weight: isSelected ? 3.5 : isTrade ? 1.8 : 2.1,
        opacity: isSelected ? 0.98 : isTrade ? 0.65 : 0.85,
        dashArray: isTrade ? "6 5" : route.confidence === "disputed_corridor" ? "2 6" : "4 5",
      });
      line.bindTooltip(
        `<strong>${route.name}</strong><br/><span style="font-size:10px">${
          isTrade
            ? "Documented trade corridor"
            : route.confidence === "disputed_corridor"
            ? "Disputed schematic corridor (NOT exact travel path)"
            : "Traditional schematic corridor (NOT exact travel path)"
        }</span>`,
        { sticky: true }
      );
      line.on("click", () => onSelectRoute(route.id));
      line.addTo(group);
    }

    // 3. Historical locations & contemporary world event markers
    for (const ent of entities) {
      if (!ent.coordinates) continue;
      const isWorldEvent = ent.tags.includes("parallel-world-history");
      if (isWorldEvent && !showWorldEvents) continue;

      const isSelected = ent.id === selectedEntityId;
      const prec = ent.coordinates.precision;
      const isDisputed =
        prec === "disputed_location" ||
        prec === "symbolic_geography" ||
        ent.evidenceClassification === "disputed";

      const fillColor = isWorldEvent
        ? isDark
          ? "#88a9cc"
          : "#2e5480"
        : isDisputed
        ? isDark
          ? "#f59e0b"
          : "#b45309"
        : ent.tags.includes("udasi-research")
        ? isDark
          ? "#e5b84b"
          : "#b5840e"
        : isDark
        ? "#8dc4a4"
        : "#2a6949";

      // Uncertainty halo for approximate or disputed coordinates
      if (prec !== "exact_site" || isSelected) {
        L.circleMarker([ent.coordinates.lat, ent.coordinates.lon], {
          radius: isSelected ? 13 : isDisputed ? 10 : 8,
          color: fillColor,
          weight: isSelected ? 2 : 1,
          dashArray: isDisputed ? "2 3" : undefined,
          fillOpacity: isSelected ? 0.18 : 0.08,
          interactive: false,
        }).addTo(group);
      }

      const marker = L.circleMarker([ent.coordinates.lat, ent.coordinates.lon], {
        radius: isSelected ? 6.5 : isWorldEvent ? 4.2 : 5,
        color: isDark ? "#0d1422" : "#ffffff",
        weight: 1.4,
        fillColor,
        fillOpacity: 0.96,
      });
      marker.bindTooltip(
        `<strong>${ent.label}</strong>${
          ent.eraOrDate ? `<br/><span style="font-size:10px">${ent.eraOrDate}</span>` : ""
        }<br/><span style="font-size:10px">${prec.replace(/_/g, " ")}</span>`,
        { direction: "top", offset: [0, -5] }
      );
      marker.on("click", () => onSelectEntity(ent.id));
      marker.addTo(group);
    }
  }, [
    entities,
    routes,
    polities,
    activeYear,
    showPolities,
    showTradeRoutes,
    showUdasiRoutes,
    showWorldEvents,
    selectedEntityId,
    selectedRouteId,
    isDark,
    onSelectEntity,
    onSelectRoute,
  ]);

  return (
    <div
      ref={containerRef}
      className="kp-leaflet-host h-[460px] sm:h-[580px] w-full rounded-3xl overflow-hidden"
      aria-label="Interactive Historical World Atlas using Natural Earth physical landmasses without modern political borders"
    />
  );
}
