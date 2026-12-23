"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Minus, Plus, Search } from "lucide-react";
import basemap from "@/lib/khoji/basemap.json";
import { EVIDENCE_META, type KhojiEvidence, type KhojiLibrary, type KhojiRecord } from "@/lib/khoji/types";
import { EvidenceMark, short } from "./marks";
import { usePanZoom, type PanZoom } from "./use-pan-zoom";

const [west, , , north] = basemap.bounds;
const W = basemap.width, H = basemap.height;
const project = (lat: number, lon: number) => ({ x: (lon - west) * basemap.cos * basemap.scale, y: (north - lat) * basemap.scale });
const LAYERS: KhojiEvidence[] = ["documented", "literary", "tradition", "disputed", "commemorative", "symbolic", "context"];
type Pin = { r: KhojiRecord; x: number; y: number };

export function KhojiMap({ library, selectedId, onSelect, pa }: { library: KhojiLibrary; selectedId: string | null; onSelect: (id: string) => void; pa: boolean }) {
  const [hidden, setHidden] = useState<Set<KhojiEvidence>>(new Set());
  const [query, setQuery] = useState("");
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [announce, setAnnounce] = useState("");
  const places = useMemo(() => library.records.filter((r) => r.kind === "place" || r.kind === "site"), [library]);
  const pins = useMemo<Pin[]>(() => places.filter((r) => r.lat != null && r.lon != null).map((r) => ({ r, ...project(r.lat!, r.lon!) })), [places]);
  const offMap = useMemo(() => places.filter((r) => r.lat == null), [places]);
  const present = LAYERS.filter((e) => places.some((r) => r.evidence === e));
  const visible = useMemo(() => pins.filter((p) => !hidden.has(p.r.evidence)), [pins, hidden]);

  const clamp = useCallback((v: PanZoom, el: HTMLElement): PanZoom => {
    // The drawn area always fills the box, so its edge never shows as a false coastline.
    const w = el.clientWidth, h = el.clientHeight, k = Math.max(v.k, w / W, h / H);
    return { k, x: Math.min(0, Math.max(w - W * k, v.x)), y: Math.min(0, Math.max(h - H * k, v.y)) };
  }, []);
  const { ref, view, setView, zoomAt, pan, handlers } = usePanZoom({ min: 0.4, max: 70, initial: { x: 0, y: 0, k: 1.4 }, clamp });

  const fit = useCallback((list: Pin[], maxK = 14) => {
    const el = ref.current;
    if (!el || !list.length) return;
    const xs = list.map((p) => p.x), ys = list.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const k = Math.min(maxK, (el.clientWidth - 110) / Math.max(4, x1 - x0), (el.clientHeight - 110) / Math.max(4, y1 - y0));
    setView({ k, x: el.clientWidth / 2 - ((x0 + x1) / 2) * k, y: el.clientHeight / 2 - ((y0 + y1) / 2) * k });
  }, [ref, setView]);

  const count = pins.length, fitted = useRef(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const watch = new ResizeObserver(update);
    watch.observe(el);
    return () => watch.disconnect();
  }, [ref]);
  useEffect(() => { if (size.w && fitted.current !== count) { fitted.current = count; fit(pins); } }, [size.w, count, pins, fit]);
  const lastSelected = useRef<string | null>(null);
  useEffect(() => {
    if (!size.w || !selectedId || lastSelected.current === selectedId) return;
    lastSelected.current = selectedId;
    const pin = pins.find((p) => p.r.id === selectedId);
    if (!pin) return;
    setHidden((h) => { if (!h.has(pin.r.evidence)) return h; const next = new Set(h); next.delete(pin.r.evidence); return next; });
    const k = Math.max(view.k, 9);
    setView({ k, x: size.w / 2 - pin.x * k, y: size.h / 2 - pin.y * k });
    // Only a new selection moves the map; later movement belongs to the reader.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, pins, size.w]);

  const groups = useMemo(() => {
    const out: { x: number; y: number; pins: Pin[] }[] = [];
    for (const p of [...visible].sort((a, b) => Number(b.r.id === selectedId) - Number(a.r.id === selectedId))) {
      const sx = p.x * view.k + view.x, sy = p.y * view.k + view.y;
      const near = out.find((g) => Math.hypot(g.x - sx, g.y - sy) < 30 && view.k < 60);
      if (near && near.pins[0].r.id !== selectedId) near.pins.push(p); else out.push({ x: sx, y: sy, pins: [p] });
    }
    const boxes: [number, number, number, number][] = out.map((g) => [g.x - 14, g.y - 14, g.x + 14, g.y + 14]);
    return out.map((g) => {
      if (g.pins.length > 1 || g.x < -40 || g.y < -40 || g.x > size.w + 40 || g.y > size.h + 40) return { ...g, label: null as null | "right" | "left" };
      const width = Math.min(210, short(g.pins[0].r.title).length * 6.9 + 10);
      for (const side of ["right", "left"] as const) {
        const box: [number, number, number, number] = side === "right" ? [g.x + 15, g.y - 11, g.x + 15 + width, g.y + 11] : [g.x - 15 - width, g.y - 11, g.x - 15, g.y + 11];
        if (box[0] < 0 || box[2] > size.w) continue;
        if (boxes.every((b) => b[2] < box[0] || b[0] > box[2] || b[3] < box[1] || b[1] > box[3])) { boxes.push(box); return { ...g, label: side }; }
      }
      return { ...g, label: null };
    });
  }, [visible, view, size, selectedId]);

  const matches = query.trim().length > 1 ? places.filter((r) => [r.title, r.titlePa, r.modern, r.region, ...(r.aka ?? [])].some((t) => t?.toLowerCase().includes(query.trim().toLowerCase()))).slice(0, 8) : [];
  const choose = (r: KhojiRecord) => { setQuery(""); setAnnounce(r.lat == null ? `${r.title} has no confirmed position, so it is listed below the map.` : `Showing ${r.title}.`); lastSelected.current = null; onSelect(r.id); };
  const toggle = (e: KhojiEvidence) => setHidden((h) => { const next = new Set(h); if (next.has(e)) next.delete(e); else next.add(e); return next; });
  const keys = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    const act: Record<string, () => void> = { ArrowLeft: () => pan(60, 0), ArrowRight: () => pan(-60, 0), ArrowUp: () => pan(0, 60), ArrowDown: () => pan(0, -60), "+": () => zoomAt(1.4), "=": () => zoomAt(1.4), "-": () => zoomAt(0.7), "0": () => fit(visible) };
    if (act[e.key]) { e.preventDefault(); act[e.key](); }
  };

  return (
    <section aria-label={pa ? "ਨਕਸ਼ਾ" : "Map"} className="kj-mapwrap">
      <div className="kj-mapsearch">
        <Search size={16} aria-hidden />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={pa ? "ਅਸਥਾਨ ਲੱਭੋ" : "Find a place, old name or modern name"} aria-label="Find a place on the map"
          onKeyDown={(e) => { if (e.key === "Enter" && matches[0]) choose(matches[0]); if (e.key === "Escape") setQuery(""); }} />
        {query.trim().length > 1 && (
          <ul>{matches.map((r) => <li key={r.id}><button type="button" onClick={() => choose(r)}><EvidenceMark evidence={r.evidence} size={13} /><span>{r.title}<small>{r.modern && r.modern !== r.title ? r.modern : r.region}</small></span></button></li>)}
            {!matches.length && <li className="kj-quiet">No place matches “{query.trim()}”.</li>}</ul>
        )}
      </div>
      <p className="sr-only" role="status">{announce}</p>
      <div ref={ref} className="kj-map" tabIndex={0} role="group" onKeyDown={keys} {...handlers} aria-label="Map of places. Use the arrow keys to move and plus or minus to zoom. Every place is also listed under All entries.">
        <svg width="100%" height="100%" aria-hidden>
          <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
            <path d={basemap.land} className="kj-land" vectorEffect="non-scaling-stroke" />
            {basemap.rivers.map((r) => <path key={r.name} d={r.d} className="kj-river" vectorEffect="non-scaling-stroke" />)}
          </g>
        </svg>
        {groups.map((g) => g.pins.length > 1 ? (
          <button key={g.pins.map((p) => p.r.id).join()} type="button" className="kj-cluster" style={{ left: g.x, top: g.y }} onClick={() => fit(g.pins, 65)} aria-label={`${g.pins.length} places close together. Zoom in.`}>{g.pins.length}</button>
        ) : (
          <button key={g.pins[0].r.id} type="button" className={`kj-pin${g.pins[0].r.id === selectedId ? " kj-on" : ""}`} style={{ left: g.x, top: g.y }} onClick={() => { lastSelected.current = g.pins[0].r.id; onSelect(g.pins[0].r.id); }}
            aria-label={`${g.pins[0].r.title}. ${EVIDENCE_META[g.pins[0].r.evidence].en}.`}>
            <EvidenceMark evidence={g.pins[0].r.evidence} size={20} />
            {g.label && <span className={`kj-pinlabel kj-${g.label}`} aria-hidden>{short(g.pins[0].r.title)}</span>}
          </button>
        ))}
        <div className="kj-zoom" role="group" aria-label="Zoom">
          <button type="button" onClick={() => zoomAt(1.5)} aria-label="Zoom in"><Plus size={18} aria-hidden /></button>
          <button type="button" onClick={() => zoomAt(0.67)} aria-label="Zoom out"><Minus size={18} aria-hidden /></button>
          <button type="button" onClick={() => fit(visible)} aria-label="Show every place"><Maximize2 size={16} aria-hidden /></button>
        </div>
      </div>
      <div className="kj-legend">
        <h3>{pa ? "ਨਿਸ਼ਾਨਾਂ ਦਾ ਅਰਥ" : "What the symbols mean"}</h3>
        <ul>{LAYERS.filter((e) => e !== "context" || present.includes(e)).map((e) => {
          const has = present.includes(e);
          return <li key={e}><button type="button" aria-pressed={has && !hidden.has(e)} disabled={!has} onClick={() => toggle(e)}><EvidenceMark evidence={e} size={18} /><span><strong>{pa ? EVIDENCE_META[e].pa : EVIDENCE_META[e].en}</strong><small>{EVIDENCE_META[e].blurb}</small></span></button></li>;
        })}</ul>
        <p className="kj-quiet">Choose a symbol to hide or show it. No journey is drawn as a fixed route, because the accounts give different stops. Land and rivers: Natural Earth, public domain. Modern borders are left out.</p>
        {offMap.length > 0 && <div className="kj-offmap"><h4>Places without a confirmed position</h4><ul>{offMap.map((r) => <li key={r.id}><button type="button" onClick={() => onSelect(r.id)}><EvidenceMark evidence={r.evidence} size={14} />{r.title}</button></li>)}</ul></div>}
      </div>
    </section>
  );
}
