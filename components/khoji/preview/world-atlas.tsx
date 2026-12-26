"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import worldLandData from "world-atlas/land-110m.json"; // physical land only: zero modern borders
import { ChevronLeft, ChevronRight, Footprints, Layers, List, Map as MapIcon, Maximize2, Minimize2, Minus, Pause, Play, Plus, Search, X } from "lucide-react";
import { LandPictures, landMask, paintDots, paintFrame, paintNames, paintPictures, paintRegions, paintRivers, readRivers, type LandMask, type Rivers } from "@/components/khoji/preview/atlas-ground";
import { useKhojiDesign } from "@/components/khoji/preview/design-context";
import { RecordPanel, type RecordData } from "@/components/khoji/preview/record-panel";
import { useCanvasView, useFullscreen, type CanvasView } from "@/components/khoji/preview/use-canvas-view";
import { BOTTOM, PLACE_CLASSES, placeClass, project, TOP, unproject, WORLD_WIDTH, type PlaceClass } from "@/lib/khoji-design/atlas";
import { acrossKm, boxArea, downKm, lookOf, MAP_LOOKS, ringArea, roundScale, sayArea, sayKm, type MapType } from "@/lib/khoji-design/atlas-map";
import { alpha, color, num, text } from "@/lib/khoji-design/settings";
import type { HistoricalAtlasRoute, HistoricalPolityZone, StudyJourney } from "@/lib/knowledge/schema";

const VIEWS: { label: string; box: [number, number, number, number] }[] = [
  { label: "World", box: [-168, -50, 178, 74] }, { label: "Punjab", box: [70, 28.5, 78, 34.8] }, { label: "South Asia", box: [60, 5, 100, 38] }, { label: "Himalaya", box: [73, 26, 97, 36] },
  { label: "West to Mecca", box: [34, 17, 78, 38] }, { label: "Middle East and Central Asia", box: [24, 12, 82, 46] }, { label: "Europe", box: [-12, 34, 42, 60] }, { label: "Africa", box: [-20, -36, 53, 38] }, { label: "East Asia", box: [90, -8, 148, 48] }, { label: "The Americas", box: [-125, -50, -34, 48] },
];
/** On a phone the whole world is too small to read, so the atlas opens where most of the research is. */
/** The atlas opens on the part of the world the research covers, large enough to read. */
const FIRST_VIEW: [number, number, number, number] = [-14, -6, 122, 58];
const PHONE_VIEW: [number, number, number, number] = [60, 8, 98, 40];
const TYPE_KEY = "khoji-map-type";
type Stop = { id: string; label: string; labelPa: string | null; note: string | null; x: number; y: number; lon: number; lat: number };

export function WorldAtlas({ data, routes, polities, journeys, initialId }: { data: RecordData; routes: HistoricalAtlasRoute[]; polities: HistoricalPolityZone[]; journeys: StudyJourney[]; initialId: string | null }) {
  const { settings, side } = useKhojiDesign(), { box, full, toggle } = useFullscreen();
  const [selected, setSelected] = useState<string | null>(initialId), [hovered, setHovered] = useState<string | null>(null), [route, setRoute] = useState<string | null>(null), [region, setRegion] = useState<string | null>(null);
  const [year, setYear] = useState(1510), [allYears, setAllYears] = useState(true), [playing, setPlaying] = useState(false);
  const [off, setOff] = useState<Set<PlaceClass>>(new Set()), [layers, setLayers] = useState({ trade: true, journeys: false, regions: false, rivers: true });
  const [query, setQuery] = useState(""), [listView, setListView] = useState(false), [mask, setMask] = useState<LandMask | null>(null), [rivers, setRivers] = useState<Rivers>([]);
  const [picked, setPicked] = useState<MapType | null>(null), [picker, setPicker] = useState(false), [seen, setSeen] = useState<{ km2: number; wide: number; tall: number; places: number } | null>(null);
  const [trip, setTrip] = useState<string | null>(null), [step, setStep] = useState(0), [walking, setWalking] = useState(false), walk = useRef(0);

  const type = picked ?? (text(settings, "mapType") as MapType), look = lookOf(type), dotted = type === "dots", tone = look.side ?? side;
  useEffect(() => { if (window.parent !== window) return; try { const t = localStorage.getItem(TYPE_KEY); if (MAP_LOOKS.some((m) => m.id === t)) setPicked(t as MapType); } catch { /* private window */ } }, []);
  const choose = (t: MapType) => { setPicked(t); try { localStorage.setItem(TYPE_KEY, t); } catch { /* private window */ } };

  useEffect(() => { if (!dotted || mask) return; setMask(landMask(worldLandData)); let live = true; import("world-atlas/land-50m.json").then((m) => { if (live) setMask(landMask(m.default ?? m)); }).catch(() => {}); return () => { live = false; }; }, [dotted]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { let live = true; fetch("/khoji-map/rivers.json").then((r) => r.json()).then((d) => { if (live) setRivers(readRivers(d)); }).catch(() => {}); return () => { live = false; }; }, []);
  useEffect(() => { if (!playing) return; const t = setInterval(() => setYear((y) => { if (y >= 1539) { setPlaying(false); return 1539; } return y + 1; }), 420); return () => clearInterval(t); }, [playing]);

  const places = useMemo(() => data.entities.filter((e) => e.coordinates).map((e) => { const [x, y] = project(e.coordinates!.lon, e.coordinates!.lat); return { e, x, y, cls: placeClass(e) }; }), [data.entities]);
  const inYear = useCallback((e: (typeof places)[number]) => allYears || e.cls !== "event" || (e.e.startYear !== null && e.e.startYear <= year + 1 && (e.e.endYear ?? e.e.startYear) >= year - 1), [allYears, year]);
  const trips = useMemo(() => { const at = new Map(places.map((p) => [p.e.id, p])); return journeys.map((j) => ({ ...j, stops: j.stops.flatMap((s): Stop[] => { const p = at.get(s.id); return p ? [{ id: s.id, label: p.e.label, labelPa: p.e.labelPa ?? null, note: s.note ?? p.e.summary.replace(/\s*Association as recorded:[\s\S]*$/, ""), x: p.x, y: p.y, lon: p.e.coordinates!.lon, lat: p.e.coordinates!.lat }] : []; }) })).filter((j) => j.stops.length > 1); }, [journeys, places]);
  const journey = trips.find((t) => t.id === trip) ?? null;
  const shown = useMemo(() => (journey ? [] : places.filter((p) => !off.has(p.cls) && inYear(p))), [places, off, inYear, journey]);
  const activeRegions = useMemo(() => (layers.regions ? polities.filter((p) => allYears || (p.startYear <= year && p.endYear >= year)) : []), [layers.regions, polities, allYears, year]);
  const activeRoutes = useMemo(() => (journey ? [] : routes.filter((r) => (r.routeKind === "historical_trade_route" ? layers.trade : layers.journeys) && (allYears || (r.startYear <= year && r.endYear >= year)))), [routes, layers, allYears, year, journey]);
  const near = useMemo(() => { const s = new Set<string>(); if (selected) for (const r of data.relations) { if (r.sourceId === selected) s.add(r.targetId); if (r.targetId === selected) s.add(r.sourceId); } return s; }, [selected, data.relations]);

  const cfg = { dot: num(settings, "dotSize"), density: num(settings, "dotDensity"), size: num(settings, "markerSize"), labels: num(settings, "atlasLabels") / 100, routeW: num(settings, "routeWidth"), routeA: num(settings, "routeOpacity") / 100, dash: text(settings, "routeDash"), names: text(settings, "groundNames") === "show" };
  const ocean = dotted ? color(settings, "ocean", side) : look.halo, ink = dotted ? color(settings, "ink", side) : look.ink, land = color(settings, "land", side), move = num(settings, "animation") / 100;
  const marks = useMemo(() => Object.fromEntries(PLACE_CLASSES.map((c) => [c.id, color(settings, `marker.${c.id}`, tone)])) as Record<PlaceClass, string>, [settings, tone]);
  const spots = useRef<{ id: string; x: number; y: number }[]>([]), redraw = useRef<() => void>(() => {}), pictures = useRef<LandPictures | null>(null), told = useRef({ key: "", timer: 0 });

  const draw = useCallback((ctx: CanvasRenderingContext2D, v: CanvasView, { w, h }: { w: number; h: number }, time: number) => {
    if (dotted) { ctx.fillStyle = ocean; ctx.fillRect(0, 0, w, h); if (mask) paintDots(ctx, v, { w, h }, mask, { density: cfg.density, dot: cfg.dot, land, regions: activeRegions, dark: side === "dark" }); }
    else { pictures.current ??= new LandPictures(() => redraw.current()); paintPictures(ctx, v, { w, h }, type, pictures.current, look.land.at(-1)!.tint); paintRegions(ctx, v, activeRegions, tone === "dark", look.halo, region); }
    const ground = dotted ? { name: ink, water: color(settings, "marker.event", side), halo: ocean } : look;
    if (layers.rivers) paintRivers(ctx, v, { w, h }, rivers, ground.water);
    if (cfg.names) paintNames(ctx, v, { w, h }, ground);

    const at = (x: number, y: number) => [v.x + x * v.k, v.y + (y - TOP) * v.k] as const;
    const line = (pts: (readonly [number, number])[], tint: string, width: number) => { for (const [c, extra] of [[alpha(ocean, 0.55), 2.2], [tint, 0]] as const) { if (dotted && extra) continue; ctx.strokeStyle = c; ctx.lineWidth = width + extra; ctx.beginPath(); pts.forEach(([x, y], i) => { if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke(); } };
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (const r of activeRoutes) {
      const proposed = r.routeKind !== "historical_trade_route", on = r.id === route;
      ctx.setLineDash(proposed ? [0.5, 6] : cfg.dash === "solid" ? [] : cfg.dash === "dotted" ? [0.5, 5] : [7, 5]);
      line(r.waypoints.map((p) => at(...project(p.lon, p.lat))), alpha(proposed ? marks[r.confidence === "disputed_corridor" ? "disputed" : "tradition"] : marks.event, on ? 1 : cfg.routeA), cfg.routeW * (on ? 2 : 1) * (dotted ? 1 : 1.25));
    }
    ctx.setLineDash([]);
    spots.current = [];
    const taken: [number, number, number, number][] = [];
    const write = (name: string, x: number, y: number, gap: number, strong: boolean, must: boolean) => {
      ctx.font = `${strong ? 700 : 500} ${strong ? 14 : 12.5}px "Segoe UI", system-ui, sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      const tw = ctx.measureText(name).width, right = x + gap, lx = right + tw > w - 12 ? x - gap - tw : right, b: [number, number, number, number] = [lx, y - 8, lx + tw, y + 8];
      if ((lx < 10 && !must) || (!must && taken.some((t) => b[0] < t[2] + 4 && b[2] + 4 > t[0] && b[1] < t[3] && b[3] > t[1]))) return false;
      taken.push(b); ctx.lineJoin = "round"; ctx.lineWidth = 3.6; ctx.strokeStyle = alpha(ocean, 0.9); ctx.strokeText(name, lx, y); ctx.fillStyle = ink; ctx.fillText(name, lx, y); return true;
    };

    if (journey) {
      const pts = journey.stops.map((s) => at(s.x, s.y)), told_ = journey.standing === "tradition", tint = marks[told_ ? "tradition" : "disputed"], p = walk.current, i = Math.min(pts.length - 1, Math.floor(p)), t = p - i;
      const now = told_ && pts[i + 1] ? [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t] as const : pts[i];
      if (told_) { ctx.setLineDash([0.5, 8]); line(pts, alpha(tint, 0.38), 3); line([...pts.slice(0, i + 1), now], tint, 4.2); ctx.setLineDash([]); }
      journey.stops.forEach((s, n) => {
        const [x, y] = pts[n], here = n === step, been = n <= p + 0.01, r = here ? 13 : 10;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = been ? tint : ocean; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = been ? ocean : tint; ctx.stroke();
        ctx.font = `700 ${here ? 13 : 11}px "Segoe UI", system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = been ? (tone === "dark" ? "#10151d" : "#ffffff") : tint; ctx.fillText(String(n + 1), x, y + 0.5);
        spots.current.push({ id: s.id, x, y });
      });
      if (t > 0.02 && told_) { ctx.beginPath(); ctx.arc(now[0], now[1], 7, 0, Math.PI * 2); ctx.fillStyle = tint; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = ocean; ctx.stroke(); }
      journey.stops.forEach((s, n) => write(s.label, pts[n][0], pts[n][1], 17, n === step, n === step));
    } else {
      const size = (p: (typeof shown)[number]) => (p.cls === "event" ? 3.4 : 4.4) * cfg.size * Math.min(1.7, Math.max(0.85, Math.pow(v.k, 0.18)));
      for (const p of [...shown].sort((a, b) => Number(a.cls !== "event") - Number(b.cls !== "event"))) {
        const [x, y] = at(p.x, p.y);
        if (x < -20 || x > w + 20 || y < -20 || y > h + 20) continue;
        const r = size(p), on = p.e.id === selected || p.e.id === hovered, tint = marks[p.cls];
        if (on) { ctx.strokeStyle = tint; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r + 5 + (move ? Math.sin(time / 420) * 1.2 * move : 0), 0, Math.PI * 2); ctx.stroke(); }
        // Linked places get a ring, never a line: a line between places would read as a journey.
        else if (near.has(p.e.id) && p.cls !== "event") { ctx.strokeStyle = alpha(ink, 0.6); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, r + 4, 0, Math.PI * 2); ctx.stroke(); }
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
        // A hollow ring marks what is disputed, so the difference does not rest on colour alone.
        if (p.cls === "disputed") { ctx.fillStyle = ocean; ctx.fill(); ctx.strokeStyle = tint; ctx.lineWidth = 2.2; ctx.stroke(); } else { ctx.fillStyle = tint; ctx.fill(); ctx.strokeStyle = ocean; ctx.lineWidth = 1.5; ctx.stroke(); }
        spots.current.push({ id: p.e.id, x, y });
      }
      for (const z of [...activeRegions].sort((a, b) => Number(b.id === region) - Number(a.id === region) || ringArea(b.polygon) - ringArea(a.polygon))) { const [x, y] = at(...project(z.polygon.reduce((s, p) => s + p[1], 0) / z.polygon.length, z.polygon.reduce((s, p) => s + p[0], 0) / z.polygon.length)); if (x > 60 && x < w - 60 && y > 30 && y < h - 60) { ctx.textAlign = "center"; ctx.font = '700 14px Georgia, "Times New Roman", serif'; const half = Math.max(64, ctx.measureText(z.name).width / 2 + 4), b: [number, number, number, number] = [x - half, y - 9, x + half, y + 26]; if (z.id !== region && taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])) continue; taken.push(b); ctx.lineWidth = 4; ctx.strokeStyle = alpha(ocean, 0.85); ctx.strokeText(z.name, x, y); ctx.fillStyle = ink; ctx.fillText(z.name, x, y); ctx.font = '500 12px "Segoe UI", system-ui, sans-serif'; const a = `about ${sayArea(ringArea(z.polygon))}`; ctx.strokeText(a, x, y + 17); ctx.fillText(a, x, y + 17); } }
      const limit = Math.round(cfg.labels * 34 * Math.max(0.35, Math.pow(v.k, 0.75)));
      let used = 0;
      const rank = (p: (typeof shown)[number]) => (p.e.id === selected || p.e.id === hovered ? 0 : near.has(p.e.id) ? 1 : p.cls === "event" ? 3 : 2);
      for (const p of [...shown].sort((a, b) => rank(a) - rank(b) || b.e.documentSlugs.length - a.e.documentSlugs.length)) {
        const first = rank(p) === 0;
        if (!first && (used >= limit || (p.cls === "event" && v.k < 3))) continue;
        const [x, y] = at(p.x, p.y);
        if (x < 0 || x > w || y < 0 || y > h) continue;
        if (write(p.e.label.length > 32 && !first ? `${p.e.label.slice(0, 30)}…` : p.e.label, x, y, size(p) + 6, first, first)) used += 1;
      }
    }
    paintFrame(ctx, v, { w, h }, ink, ocean);

    // A scale bar, measured along the middle of the picture.
    const [, mid] = unproject(0, TOP + (h / 2 - v.y) / v.k), perPx = acrossKm(Math.max(-75, Math.min(75, mid)), 360 / WORLD_WIDTH / v.k), bar = roundScale(perPx * 130), len = bar / perPx, bx = w - 22 - len, by = h - 78;
    ctx.fillStyle = alpha(ocean, 0.85); ctx.fillRect(bx - 8, by - 20, len + 16, 29); ctx.fillStyle = ink; ctx.fillRect(bx, by, len / 2, 4); ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, by + 0.5, len, 3); ctx.font = '600 11.5px "Segoe UI", system-ui, sans-serif'; ctx.textAlign = "right"; ctx.textBaseline = "alphabetic"; ctx.fillText(sayKm(bar), bx + len, by - 6);

    // The panel beside the map says how large the area in view is, once the map rests.
    const key = [v.x, v.y, v.k, w, h, shown.length].map((n) => n.toFixed(2)).join();
    if (key !== told.current.key) {
      told.current.key = key; window.clearTimeout(told.current.timer);
      told.current.timer = window.setTimeout(() => {
        const [west, north] = unproject(-v.x / v.k, TOP - v.y / v.k), [east, south] = unproject((w - v.x) / v.k, TOP + (h - v.y) / v.k), W = Math.max(-180, west), E = Math.min(180, east), N = Math.min(85, north), S = Math.max(-60, south);
        setSeen({ km2: boxArea(W, S, E, N), wide: acrossKm((N + S) / 2, E - W), tall: downKm(N - S), places: shown.filter((p) => { const x = v.x + p.x * v.k, y = v.y + (p.y - TOP) * v.k; return x >= 0 && x <= w && y >= 0 && y <= h; }).length });
      }, 180);
    }
  }, [dotted, mask, cfg.density, cfg.dot, cfg.routeA, cfg.routeW, cfg.dash, cfg.size, cfg.labels, cfg.names, land, ocean, ink, side, tone, type, look, settings, activeRegions, region, rivers, layers.rivers, activeRoutes, route, marks, shown, selected, hovered, near, move, journey, step]); // eslint-disable-line react-hooks/exhaustive-deps

  const clamp = useCallback((v: CanvasView, { w, h }: { w: number; h: number }) => { const k = Math.max(v.k, w / WORLD_WIDTH), f = k / v.k, mw = WORLD_WIDTH * k, mh = (BOTTOM - TOP) * k, keep = (p: number, m: number, s: number) => (m <= s ? (s - m) / 2 : Math.min(0, Math.max(s - m, p))); return { k, x: keep(w / 2 - (w / 2 - v.x) * f, mw, w), y: keep(h / 2 - (h / 2 - v.y) * f, mh, h) }; }, []);
  const c = useCanvasView({ min: 0.3, max: 60, draw, alive: walking || Boolean(selected && move > 0), clamp });
  redraw.current = c.redraw;
  const frame = useCallback(([w0, s0, e0, n0]: [number, number, number, number], now = false) => { const { w, h } = c.size.current, [x0, y0] = project(w0, n0), [x1, y1] = project(e0, s0), k = Math.min(w / (x1 - x0), h / (y1 - y0)); c.go({ k, x: w / 2 - ((x0 + x1) / 2) * k, y: h / 2 - ((y0 + y1) / 2 - TOP) * k }, now); }, [c.go, c.size]); // eslint-disable-line react-hooks/exhaustive-deps
  const fly = useCallback((id: string) => { const p = places.find((x) => x.e.id === id), { w, h } = c.size.current; if (p) { const k = Math.max(9, c.view.current.k); c.go({ k, x: w / 2 - p.x * k, y: h / 2 - (p.y - TOP) * k }); } }, [places, c.go, c.size, c.view]); // eslint-disable-line react-hooks/exhaustive-deps
  const first = useRef(true);
  useEffect(() => { if (c.ready && first.current) { first.current = false; frame(c.size.current.w < 620 ? PHONE_VIEW : FIRST_VIEW, true); if (initialId) fly(initialId); } }, [c.ready, frame, fly, initialId]);
  useEffect(() => () => window.clearTimeout(told.current.timer), []);

  const go = (n: number, play = false) => { if (!journey) return; const i = Math.max(0, Math.min(journey.stops.length - 1, n)); walk.current = i; setStep(i); setWalking(play); c.redraw(); };
  const openTrip = (id: string | null) => { setTrip(id); setStep(0); walk.current = 0; setWalking(false); setSelected(null); setPlaying(false); const j = trips.find((t) => t.id === id); if (j) { const lon = j.stops.map((s) => s.lon), lat = j.stops.map((s) => s.lat), a = Math.max(2, (Math.max(...lon) - Math.min(...lon)) * 0.14), b = Math.max(1.6, (Math.max(...lat) - Math.min(...lat)) * 0.2); frame([Math.min(...lon) - a, Math.min(...lat) - b, Math.max(...lon) + a, Math.max(...lat) + b]); } };
  // A told journey moves along its line. A disputed one steps from place to place, so no road is suggested.
  useEffect(() => {
    if (!walking || !journey) return;
    const end = journey.stops.length - 1, still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (journey.standing === "disputed" || still) { const t = window.setInterval(() => { const n = Math.min(end, Math.floor(walk.current) + 1); walk.current = n; setStep(n); if (n === end) setWalking(false); }, 2600); return () => window.clearInterval(t); }
    let raf = 0, last = performance.now(), rest = 0;
    const tick = (now: number) => { const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); // the first frame may be stamped before the clock was read
      last = now; if (rest > 0) rest -= dt; else { const before = Math.floor(walk.current), next = Math.min(end, walk.current + dt * 0.55); walk.current = next; if (Math.floor(next) > before) { walk.current = Math.floor(next); setStep(Math.floor(next)); rest = 1.1; } if (next >= end) { setWalking(false); return; } } raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [walking, journey]);

  const select = (id: string | null, on = false) => { setSelected(id); setRoute(null); if (id && on) { const p = places.find((x) => x.e.id === id); if (p) { setTrip(null); setOff((o) => { const n = new Set(o); n.delete(p.cls); return n; }); fly(id); } } const url = new URL(window.location.href); if (id) url.searchParams.set("place", id); else url.searchParams.delete("place"); window.history.replaceState(null, "", url); };
  const hit = (e: React.MouseEvent) => { const b = c.canvas.current!.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best: string | null = null, d = 14; for (const s of spots.current) { const g = Math.hypot(s.x - x, s.y - y); if (g < d) { d = g; best = s.id; } } return best; };
  const q = query.trim().toLowerCase(), found = q ? places.filter((p) => [p.e.label, p.e.labelPa, p.e.modernSiteName, p.e.coordinates?.modernName, ...p.e.aliases].some((f) => f?.toLowerCase().includes(q))) : [];
  const withoutPosition = data.entities.filter((e) => !e.coordinates && e.tags.includes("place")).length, stop = journey?.stops[step], chosen = routes.find((r) => r.id === route);
  const Layer = ({ on, label, flip }: { on: boolean; label: string; flip: () => void }) => <label className="ks-check"><input type="checkbox" checked={on} onChange={flip} />{label}</label>;

  return (
    <div className="ks-page ks-wide">
      <div className="ks-title"><h1>World Atlas</h1><p>{places.filter((p) => p.cls !== "event").length} places and {places.filter((p) => p.cls === "event").length} world events. {withoutPosition > 0 && `${withoutPosition} more places have no position in the research, so they have no marker.`}</p></div>
      <div ref={box} className={`ks-stage${full ? " is-full" : ""}`}>
        <div className="ks-tools">
          <div className="ks-search"><Search aria-hidden="true" /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && found[0]) { select(found[0].e.id, true); setQuery(""); } }} placeholder="Find a place, old or modern name" aria-label="Find a place" />
            {q && <ul className="ks-results">{found.slice(0, 9).map((p) => <li key={p.e.id}><button type="button" onClick={() => { select(p.e.id, true); setQuery(""); }}><i style={{ background: marks[p.cls] }} />{p.e.label}{p.e.labelPa && <span lang="pa">{p.e.labelPa}</span>}</button></li>)}{!found.length && <li className="ks-empty">Nothing found.</li>}</ul>}</div>
          <label className="ks-select"><span>Go to</span><select value="" onChange={(e) => { const v = VIEWS.find((x) => x.label === e.target.value); if (v) frame(v.box); }}><option value="" disabled>Choose a region</option>{VIEWS.map((v) => <option key={v.label}>{v.label}</option>)}</select></label>
          {trips.length > 0 && <label className="ks-select"><span>Follow a journey</span><select value={trip ?? ""} onChange={(e) => openTrip(e.target.value || null)}><option value="">None</option>{trips.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
          <div className="ks-toolbuttons">
            <button type="button" className="ks-icon" aria-label="Zoom out" onClick={() => c.zoomAt(1 / 1.6)}><Minus /></button><button type="button" className="ks-icon" aria-label="Zoom in" onClick={() => c.zoomAt(1.6)}><Plus /></button>
            <button type="button" className="ks-icon" aria-label={listView ? "Show the atlas" : "Show as a list"} onClick={() => setListView(!listView)}>{listView ? <MapIcon /> : <List />}</button>
            <button type="button" className="ks-icon" aria-label={full ? "Leave full screen" : "Full screen"} onClick={toggle}>{full ? <Minimize2 /> : <Maximize2 />}</button>
          </div>
        </div>
        <div className="ks-key" role="group" aria-label="What the atlas shows">
          {PLACE_CLASSES.map((k) => <button key={k.id} type="button" title={k.help} disabled={Boolean(journey)} aria-pressed={!off.has(k.id)} onClick={() => setOff((o) => { const n = new Set(o); if (n.has(k.id)) n.delete(k.id); else n.add(k.id); return n; })}><i style={k.id === "disputed" ? { border: `2px solid ${marks[k.id]}` } : { background: marks[k.id] }} />{k.label}</button>)}
        </div>
        <div className="ks-split">
          <div className="ks-canvasbox">
            {listView ? <div className="ks-list">{PLACE_CLASSES.map((k) => { const items = shown.filter((p) => p.cls === k.id); return items.length ? <section key={k.id}><h2>{k.label} ({items.length})</h2><p>{k.help}</p><ul>{items.sort((a, b) => a.e.label.localeCompare(b.e.label)).map((p) => <li key={p.e.id}><button type="button" className="ks-textbutton" onClick={() => select(p.e.id)}>{p.e.label}</button> <small>{p.e.coordinates!.lat.toFixed(2)}, {p.e.coordinates!.lon.toFixed(2)}</small></li>)}</ul></section> : null; })}</div>
              : <canvas ref={c.attach} tabIndex={0} role="application" aria-label="World atlas. Drag to move, scroll to zoom, or use the list button for a text version." style={{ cursor: hovered ? "pointer" : "grab" }} {...c.handlers} onPointerMove={(e) => { c.handlers.onPointerMove(e); if (e.pointerType === "mouse" && !e.buttons) { const h = hit(e); if (h !== hovered) setHovered(h); } }} onPointerLeave={() => setHovered(null)} onClick={(e) => { if (c.wasDrag()) return; const id = hit(e); if (journey) { const n = journey.stops.findIndex((s) => s.id === id); if (n >= 0) go(n); return; } setPicker(false); select(id); }} />}
            {!listView && <div className="ks-maptype">
              <button type="button" className="ks-maptype-open" aria-expanded={picker} onClick={() => setPicker(!picker)}><i data-map={type} aria-hidden="true" /><span><Layers aria-hidden="true" />Map</span></button>
              {picker && <div className="ks-maptype-panel" role="group" aria-label="Kind of map">
                <button type="button" className="ks-icon ks-panel-close" aria-label="Close" onClick={() => setPicker(false)}><X /></button>
                <h3>Kind of map</h3>
                <div className="ks-maptype-list">{MAP_LOOKS.map((m) => <button key={m.id} type="button" aria-pressed={m.id === type} title={m.help} onClick={() => choose(m.id)}><i data-map={m.id} aria-hidden="true" /><span>{m.label}</span></button>)}</div>
                <h3>Also show</h3>
                <Layer on={layers.rivers} label="Rivers" flip={() => setLayers({ ...layers, rivers: !layers.rivers })} />
                <Layer on={layers.trade} label="Trade routes" flip={() => setLayers({ ...layers, trade: !layers.trade })} />
                <Layer on={layers.journeys} label="Proposed journeys" flip={() => setLayers({ ...layers, journeys: !layers.journeys })} />
                <Layer on={layers.regions} label="Kingdoms and empires" flip={() => setLayers({ ...layers, regions: !layers.regions })} />
              </div>}
            </div>}
            {journey && stop ? <div className="ks-years ks-journeybar">
              <button type="button" className="ks-icon" aria-label="Previous place" disabled={step === 0} onClick={() => go(step - 1)}><ChevronLeft /></button>
              <button type="button" className="ks-button ks-primary" onClick={() => { if (walking) setWalking(false); else if (step >= journey.stops.length - 1) go(0, true); else setWalking(true); }}>{walking ? <Pause /> : <Play />}{walking ? "Pause" : "Play"}</button>
              <button type="button" className="ks-icon" aria-label="Next place" disabled={step === journey.stops.length - 1} onClick={() => go(step + 1)}><ChevronRight /></button>
              <p aria-live="polite"><strong>{step + 1}. {stop.label}</strong> <small>of {journey.stops.length}</small></p>
              <button type="button" className="ks-button" onClick={() => openTrip(null)}>Close</button>
            </div> : <div className="ks-years">
              <button type="button" className="ks-icon" aria-label={playing ? "Pause" : "Play the years"} onClick={() => { setAllYears(false); if (year >= 1539) setYear(1469); setPlaying(!playing); }}>{playing ? <Pause /> : <Play />}</button>
              <input type="range" min={1469} max={1539} value={year} aria-label="Year" onChange={(e) => { setYear(Number(e.target.value)); setAllYears(false); setPlaying(false); }} />
              <output>{allYears ? "1469–1539" : year}</output>
              <button type="button" className="ks-button" aria-pressed={allYears} onClick={() => { setAllYears(true); setPlaying(false); }}>All years</button>
            </div>}
          </div>
          {selected ? <RecordPanel id={selected} data={data} from="atlas" onSelect={(id) => select(id, true)} onClose={() => select(null)} actions={<span className="ks-placeclass">{(() => { const p = places.find((x) => x.e.id === selected); return p ? PLACE_CLASSES.find((k) => k.id === p.cls)!.help : "This record has no position in the research."; })()}</span>} />
            : journey && stop ? <aside className="ks-panel" aria-label={journey.name}>
              <p className="ks-kind"><Footprints aria-hidden="true" /> {journey.standing === "tradition" ? "A journey as tradition tells it" : "A disputed journey, shown place by place"}</p><h2>{journey.name}</h2>{journey.namePa && <p lang="pa" className="ks-pa">{journey.namePa}</p>}
              <p className="ks-note">{journey.caution}</p>
              <h3>{step + 1}. {stop.label}</h3>{stop.labelPa && <p lang="pa" className="ks-pa">{stop.labelPa}</p>}<p>{stop.note}</p><p className="ks-actions"><button type="button" className="ks-button" onClick={() => { const id = stop.id; openTrip(null); select(id, true); }}>Open this place</button></p>
              <h3>All places</h3><ol className="ks-stops">{journey.stops.map((s, n) => <li key={s.id}><button type="button" className="ks-textbutton" aria-current={n === step || undefined} onClick={() => go(n)}>{s.label}</button></li>)}</ol>
              {journey.otherTellings?.length ? <><h3>Other tellings</h3><ul className="ks-links">{journey.otherTellings.map((o) => <li key={o.source}><strong>{o.source}</strong><small>{o.text}</small></li>)}</ul></> : null}
            </aside>
            : <aside className="ks-panel" aria-label="About this map">
              <h2>About this map</h2>
              {seen && <><h3>Area in view</h3><dl className="ks-facts"><dt>Size</dt><dd>about {sayArea(seen.km2)}</dd><dt>Across</dt><dd>{sayKm(seen.wide)}</dd><dt>Top to bottom</dt><dd>{sayKm(seen.tall)}</dd><dt>Marked here</dt><dd>{seen.places} {seen.places === 1 ? "place or event" : "places and events"}</dd></dl></>}
              {look.land.length > 0 && <><h3>The land</h3><ul className="ks-landkey">{look.land.map((l) => <li key={l.label}><i style={{ background: l.tint }} />{l.label}</li>)}</ul><p className="ks-meta">Coasts and rivers are drawn as they are today. Some, such as the Ravi at Kartarpur, have moved since.</p></>}
              {trips.length > 0 && <><h3>Follow a journey</h3><ul className="ks-links">{trips.map((t) => <li key={t.id}><button type="button" className="ks-textbutton" onClick={() => openTrip(t.id)}>{t.name}</button><small>{t.stops.length} places, {t.standing === "tradition" ? "as tradition tells it" : "disputed"}</small></li>)}</ul></>}
              <h3>Kingdoms and empires</h3>
              {activeRegions.length ? <><ul className="ks-links ks-regions">{activeRegions.map((z) => <li key={z.id}><button type="button" className="ks-textbutton" aria-pressed={region === z.id} onClick={() => { setRegion(region === z.id ? null : z.id); const lat = z.polygon.map((p) => p[0]), lon = z.polygon.map((p) => p[1]); if (region !== z.id) frame([Math.min(...lon) - 3, Math.min(...lat) - 3, Math.max(...lon) + 3, Math.max(...lat) + 3]); }}><i style={{ background: tone === "dark" ? z.colorDark : z.colorLight }} />{z.name}</button><small>about {sayArea(ringArea(z.polygon))}, {z.periodLabel}</small>{region === z.id && <p>{z.summary} <em>{z.uncertaintyNote}</em></p>}</li>)}</ul><p className="ks-meta">Outlines are rough areas from the draft research, not surveyed borders, so each size is a rough guide.</p></> : <p><button type="button" className="ks-textbutton" onClick={() => setLayers({ ...layers, regions: true })}>Show them with their sizes</button></p>}
              {activeRoutes.length > 0 && <><h3>Routes shown</h3>{chosen && <p className="ks-note">{chosen.uncertaintyNote} {chosen.citation}</p>}<ul className="ks-links">{activeRoutes.map((r) => <li key={r.id}><button type="button" className="ks-textbutton" aria-pressed={r.id === route} onClick={() => setRoute(r.id === route ? null : r.id)}>{r.name}</button><small>{r.confidence === "documented_corridor" ? "Documented trade corridor" : r.confidence === "disputed_corridor" ? "Disputed proposal, not an established route" : "Traditional outline, not an established route"}</small></li>)}</ul></>}
            </aside>}
        </div>
      </div>
    </div>
  );
}
