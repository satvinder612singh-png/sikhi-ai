"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import worldLandData from "world-atlas/land-110m.json"; // physical land only: zero modern borders
import { Layers, List, Map as MapIcon, Maximize2, Minimize2, Minus, Plus, X } from "lucide-react";
import { landMask, paintDots, paintRivers, readRivers, type LandMask, type Rivers } from "@/components/khoji/preview/atlas-ground";
import { useCanvasView, useFullscreen, type CanvasView } from "@/components/khoji/preview/use-canvas-view";
import { BOTTOM, project, TOP, unproject, WORLD_WIDTH } from "@/lib/khoji-design/atlas";
import { alpha } from "@/lib/khoji-design/settings";
import { layerOf, type Node } from "@/lib/khoji-one/types";
import { emblemOf } from "@/lib/khoji-map/emblems";
import { FIRST, inTheYear, LAST, realmAt, say } from "@/lib/khoji-map/realms";
import { EraBar, Sign } from "./era-bar";
import { paintMelt, paintRealmNames, paintScale, useLand, useMelt, useRealms, useSerif } from "./realm-ground";
import { inYears, neighbours, useKhoji, usePaint, useStill } from "./state";

const LEVELS: { id: string; label: string; box: [number, number, number, number] }[] = [{ id: "place", label: "One place", box: [74.6, 31.15, 75.6, 31.75] }, { id: "punjab", label: "Punjab", box: [71.2, 29.2, 77.4, 33.4] }, { id: "south", label: "South Asia", box: [60, 5, 98, 38] }, { id: "world", label: "World", box: [-128, -42, 152, 66] }];
type Spot = { n: Node; x: number; y: number; /** What is known to have happened there. */ busy: number };

/** One map for every Guru. Each place is there once, and shows everything the research links with it. */
export function AtlasView({ only }: { only?: string }) {
  const { net, look, pick, shows } = useKhoji(), still = useStill(), { box, full, toggle } = useFullscreen(), stage = useRef<HTMLDivElement>(null), paint = usePaint(stage);
  const [mask, setMask] = useState<LandMask | null>(null), [list, setList] = useState(false), [hover, setHover] = useState<string | null>(null), [panel, setPanel] = useState(false), [on, setOn] = useState({ empires: true, trade: false, tales: true, events: true }), land = useLand(), font = useSerif(), [realm, setRealm] = useState<string | null>(null), [flow, setFlow] = useState<Rivers>([]);
  useEffect(() => { let live = true; fetch("/khoji-map/rivers.json").then((x) => x.json()).then((x) => { if (live) setFlow(readRivers(x)); }).catch(() => {}); return () => { live = false; }; }, []);
  useEffect(() => { if (on.empires || mask) return; setMask(landMask(worldLandData)); let live = true; import("world-atlas/land-50m.json").then((m) => { if (live) setMask(landMask(m.default ?? m)); }).catch(() => {}); return () => { live = false; }; }, [on.empires]); // eslint-disable-line react-hooks/exhaustive-deps
  const ranged = look.from !== null || look.to !== null;
  const spots = useMemo<Spot[]>(() => net.nodes.flatMap((n) => {
    if (n.lat === undefined || n.lon === undefined || n.kind === "guru" || !shows(n)) return []; const place = n.kind === "place", ties = net.ties.get(n.id) ?? []; if (!place && !on.events) return [];
    // In chosen years, a place is there when something dated happened in it, and an event when it falls in them.
    if (ranged && (place ? !ties.some((t) => ["event", "world", "guru"].includes(t.to.kind) && t.to.y0 !== undefined && inYears(t.to, look.from, look.to)) : !inYears(n, look.from, look.to))) return [];
    // An event that is tied to a place is told at that place, so two dots never cover each other.
    if (!place && ties.some((t) => t.e.t === "at" && t.out && t.to.lat !== undefined && shows(t.to))) return [];
    const [x, y] = project(n.lon, n.lat); return [{ n, x, y, busy: ties.length }];
  }), [net, shows, ranged, look.from, look.to, on.events]);
  const chosen = look.id ? net.byId.get(look.id) ?? null : null;
  // The map opens in the time of what is being looked at, and follows when another dated record is chosen.
  const own = chosen?.y0 ?? look.from ?? (only ? net.byId.get(only)?.y0 : undefined), [year, setYear] = useState(() => inTheYear(own ?? 1526)), ground = useRealms(on.empires ? year : null);
  useEffect(() => { if (own !== undefined && own !== null && own >= FIRST && own <= LAST) setYear(own); }, [own]);
  /** The places that belong to the chosen record, directly or through one event. */
  const lit = useMemo(() => { const s = new Set<string>(); if (!chosen) return s; const add = (id: string) => { const x = net.byId.get(id); if (x?.lat !== undefined) s.add(id); }; add(chosen.id); for (const t of neighbours(net, chosen.id, (t) => t.e.t === "same_time")) { if (t.e.t === "mentions" && t.e.auto && chosen.kind === "chapter") continue; add(t.to.id); if (["event", "topic"].includes(t.to.kind) && chosen.kind !== "place") for (const u of net.ties.get(t.to.id) ?? []) if (["at", "in"].includes(u.e.t) && u.to.kind === "place") add(u.to.id); } return s; }, [chosen, net]);
  const tale = useMemo(() => (chosen?.kind === "journey" ? { n: chosen, sure: !(net.ties.get(chosen.id) ?? []).some((t) => t.e.dis), stops: (net.ties.get(chosen.id) ?? []).filter((t) => t.e.t === "stop" && t.to.lat !== undefined).map((t) => t.to) } : null), [chosen, net]);
  const tales = useMemo(() => (on.tales && !tale ? net.nodes.filter((n) => n.kind === "journey" && shows(n)).map((n) => ({ n, dis: (net.ties.get(n.id) ?? []).some((t) => t.e.dis), stops: (net.ties.get(n.id) ?? []).filter((t) => t.e.t === "stop" && t.to.lat !== undefined).map((t) => t.to) })) : []), [net, shows, on.tales, tale]);
  const again = useRef(() => {}), melt = useMelt(ground, still, () => again.current());
  const seen = useRef<{ id: string; x: number; y: number; r: number }[]>([]);

  const draw = useCallback((ctx: CanvasRenderingContext2D, v: CanvasView, { w, h }: { w: number; h: number }) => {
    if (!paint) return; ctx.fillStyle = paint.bg; ctx.fillRect(0, 0, w, h);
    const atlas = on.empires && land !== null, halo = atlas ? 0.7 : 0.92, taken: number[][] = [], o = { dark: paint.dark, font, on: realm, ready: () => again.current() };
    // Names keep clear of the buttons and plates that lie on the map.
    if (atlas && box.current) { const b = box.current.getBoundingClientRect(); for (const e of box.current.querySelectorAll(".kx-era,.kx-plate,.kx-levels,.kx-tools,.kx-compass")) { const q = e.getBoundingClientRect(); if (q.width) taken.push([q.left - b.left, q.top - b.top, q.right - b.left, q.bottom - b.top]); } }
    if (atlas) { const marks = spots.map((s) => { const x = v.x + s.x * v.k, y = v.y + (s.y - TOP) * v.k; return [x - 5, y - 5, x + 5, y + 5]; }); paintMelt(ctx, v, { w, h }, land, ground, melt.current, o); if (flow.length) paintRivers(ctx, v, { w, h }, flow, paint.dark ? "#51709c" : "#7fa3cc", 0.6); paintRealmNames(ctx, v, { w, h }, ground, o, taken, marks); paintScale(ctx, v, { w, h: h - 84 }, unproject((w / 2 - v.x) / v.k, (h / 2 - v.y) / v.k + TOP)[1], o); }
    else if (mask) paintDots(ctx, v, { w, h }, mask, { density: 1, dot: 1, land: paint.dark ? "#333a4d" : "#cdd3e0", regions: [], dark: paint.dark });
    const at = (lon: number, lat: number) => { const [x, y] = project(lon, lat); return [v.x + x * v.k, v.y + (y - TOP) * v.k] as const; }, name = (t: string, x: number, y: number, gap: number, bold: boolean, must: boolean, tint = paint.ink) => { ctx.font = `${bold ? 700 : 500} ${bold ? 13.5 : 12.5}px Inter, "Segoe UI", system-ui, sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "middle"; const tw = ctx.measureText(t).width; for (const [lx, ly] of [[x + gap, y], [x - gap - tw, y], [x - tw / 2, y + gap + 7], [x - tw / 2, y - gap - 7]]) { const b = [lx - 1, ly - 8, lx + tw + 1, ly + 8]; if (b[0] < 3 || b[2] > w - 3 || b[1] < 2 || b[3] > h - 2 || taken.some((z) => b[0] < z[2] + 3 && b[2] + 3 > z[0] && b[1] < z[3] && b[3] > z[1])) continue; taken.push(b); ctx.lineJoin = "round"; ctx.lineWidth = 4; ctx.strokeStyle = alpha(paint.bg, halo); ctx.strokeText(t, lx, ly); ctx.fillStyle = tint; ctx.fillText(t, lx, ly); return true; } if (must) { ctx.lineWidth = 4; ctx.strokeStyle = alpha(paint.bg, halo); ctx.strokeText(t, x + gap, y); ctx.fillStyle = tint; ctx.fillText(t, x + gap, y); } return false; };
    ctx.lineCap = "round"; ctx.lineJoin = "round"; const path = (pts: (readonly [number, number])[], dash: number[], tint: string, width: number) => { ctx.setLineDash(dash); ctx.strokeStyle = tint; ctx.lineWidth = width; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); ctx.setLineDash([]); };
    if (on.trade) for (const r of net.routes) if (r.kind === "trade") path(r.pts.map(([lat, lon]) => at(lon, lat)), [], alpha(paint.ink, 0.42), 1.5);
    // A journey told in tradition is a dotted line. A disputed one is never joined, because no road is known.
    for (const t of tales) if (!t.dis) path(t.stops.map((s) => at(s.lon!, s.lat!)), [0.5, 6], alpha(paint.link, chosen ? 0.25 : 0.5), 2.2);
    if (tale) { const pts = tale.stops.map((s) => at(s.lon!, s.lat!)); if (tale.sure) path(pts, [0.5, 7], paint.link, 3); }
    seen.current = []; const size = Math.min(1.7, Math.max(0.85, v.k ** 0.2)) * (atlas ? 0.68 : 1), order = [...spots].sort((a, b) => Number(lit.has(a.n.id)) - Number(lit.has(b.n.id)) || a.busy - b.busy);
    for (const s of order) {
      const x = v.x + s.x * v.k, y = v.y + (s.y - TOP) * v.k; if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue; const own = s.n.id === look.id, bright = lit.has(s.n.id), r = (s.n.kind === "place" ? 3.4 + Math.min(3, Math.log2(1 + s.busy) * 0.55) : 2.8) * size, tint = atlas && !own && !bright ? (s.n.kind === "place" ? (paint.dark ? "#f2f4fb" : "#262138") : (paint.dark ? "#aeb6cc" : "#6d6678")) : paint.of(s.n), layer = layerOf(s.n.ev); seen.current.push({ id: s.n.id, x, y, r });
      ctx.globalAlpha = chosen && lit.size && !bright && !own ? 0.36 : 1; ctx.fillStyle = paint.bg; ctx.beginPath(); ctx.arc(x, y, r + 1.8, 0, 7); ctx.fill(); ctx.fillStyle = tint; ctx.strokeStyle = tint; ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
      if (layer === "open" && s.n.kind === "place") { ctx.lineWidth = 2; ctx.stroke(); } else ctx.fill(); if (own || bright || hover === s.n.id) { ctx.strokeStyle = paint.link; ctx.lineWidth = own ? 2.4 : 1.4; ctx.beginPath(); ctx.arc(x, y, r + 4.5, 0, 7); ctx.stroke(); }
    }
    ctx.globalAlpha = 1; if (tale) tale.stops.forEach((s, i) => { const [x, y] = at(s.lon!, s.lat!); ctx.fillStyle = paint.link; ctx.beginPath(); ctx.arc(x, y, 10, 0, 7); ctx.fill(); ctx.fillStyle = paint.dark ? "#11152b" : "#ffffff"; ctx.font = '700 11px Inter, "Segoe UI", sans-serif'; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(i + 1), x, y + 0.5); });
    for (const s of seen.current) taken.push([s.x - s.r, s.y - s.r, s.x + s.r, s.y + s.r]);
    let left = Math.round((9 + 9 * Math.max(0.2, v.k ** 0.5)) * (atlas ? 0.6 : 1)); for (const s of [...spots].sort((a, b) => Number(b.n.id === look.id || b.n.id === hover) - Number(a.n.id === look.id || a.n.id === hover) || Number(lit.has(b.n.id)) - Number(lit.has(a.n.id)) || Number(b.n.kind === "place") - Number(a.n.kind === "place") || b.busy - a.busy)) { const must = s.n.id === look.id || s.n.id === hover, bright = lit.has(s.n.id); if (!must && !bright && (left <= 0 || (s.n.kind !== "place" && (atlas || v.k < 5)))) continue; const x = v.x + s.x * v.k, y = v.y + (s.y - TOP) * v.k; if (x < 0 || y < 0 || x > w || y > h) continue; const l = s.n.label.length > 34 && !must ? `${s.n.label.slice(0, 32)}…` : s.n.label; if (name(l, x, y, 10, must || bright, must) && !must && !bright) left -= 1; }
  }, [paint, mask, spots, lit, chosen, look.id, hover, tale, tales, on.trade, net, on.empires, land, ground, melt, font, realm, flow]);
  const clamp = useCallback((v: CanvasView, { w, h }: { w: number; h: number }) => { const k = Math.max(v.k, Math.min(w / WORLD_WIDTH, h / (BOTTOM - TOP))), f = k / v.k, mw = WORLD_WIDTH * k, mh = (BOTTOM - TOP) * k, keep = (p: number, m: number, s: number) => (m <= s ? (s - m) / 2 : Math.min(0, Math.max(s - m, p))); return { k, x: keep(w / 2 - (w / 2 - v.x) * f, mw, w), y: keep(h / 2 - (h / 2 - v.y) * f, mh, h) }; }, []);
  const c = useCanvasView({ min: 0.3, max: 220, draw, alive: false, clamp }); again.current = c.redraw;
  const frame = useCallback(([w0, s0, e0, n0]: number[], now = false) => { const { w, h } = c.size.current; if (!w) return; const [x0, y0] = project(w0, n0), [x1, y1] = project(e0, s0), k = Math.min(w / Math.max(0.4, x1 - x0), h / Math.max(0.4, y1 - y0)); c.go({ k, x: w / 2 - ((x0 + x1) / 2) * k, y: h / 2 - ((y0 + y1) / 2 - TOP) * k }, now); }, [c.go, c.size]); // eslint-disable-line react-hooks/exhaustive-deps
  const show = useCallback((now = false) => {
    if (chosen?.lat !== undefined && chosen.kind !== "journey") { frame([chosen.lon! - 1.1, chosen.lat! - 0.7, chosen.lon! + 1.1, chosen.lat! + 0.7], now || still); return; }
    const pts = tale ? tale.stops : lit.size ? [...lit].map((i) => net.byId.get(i)!) : only ? spots.filter((s) => s.n.kind === "place").map((s) => s.n) : []; if (!pts.length) { if (now) frame(LEVELS[2].box, true); return; }
    // Far-off single places do not push the whole map away: the middle nine tenths decide.
    const cut = (l: number[]) => { const s = [...l].sort((a, b) => a - b), t = pts.length > 9 ? Math.floor(s.length * 0.08) : 0; return [s[t], s[s.length - 1 - t]]; }, [a, b] = cut(pts.map((p) => p.lon!)), [d, e] = cut(pts.map((p) => p.lat!)), px = Math.max(0.7, (b - a) * 0.16), py = Math.max(0.45, (e - d) * 0.2); frame([a - px, d - py, b + px, e + py], now || still);
  }, [tale, lit, net, frame, only, spots, still, chosen]);
  const first = useRef(true); useEffect(() => { if (!c.ready) return; if (first.current) { first.current = false; show(true); } else if (chosen) show(); }, [c.ready, look.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const hit = (e: React.MouseEvent | React.PointerEvent) => { const b = c.canvas.current!.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best: string | null = null, d = 13; for (const s of seen.current) { const g = Math.hypot(s.x - x, s.y - y) - s.r; if (g < d) { d = g; best = s.id; } } return best; };
  const level = (l: (typeof LEVELS)[number]) => { if (l.id === "place") { const p = chosen?.lat !== undefined ? chosen : [...lit].map((i) => net.byId.get(i)!)[0]; if (p) { frame([p.lon! - 0.35, p.lat! - 0.2, p.lon! + 0.35, p.lat! + 0.2]); return; } } frame(l.box); };
  const none = net.nodes.filter((n) => n.kind === "place" && n.lat === undefined && shows(n));
  const held = realm ? ground?.list.find((x) => x.name === realm) ?? null : null, facts = held ? ground?.book?.names[held.name] : null, sign = held ? emblemOf(held.name, year) : null, power = held ? net.nodes.find((n) => n.kind === "power" && !n.priv && !n.hid && [held.name, say(held.name)].some((x) => n.label.toLowerCase().includes(x.toLowerCase()))) : null;
  const Check = ({ k, label, help }: { k: keyof typeof on; label: string; help?: string }) => <label className="kx-check"><input type="checkbox" checked={on[k]} onChange={() => setOn({ ...on, [k]: !on[k] })} /><span>{label}{help && <small>{help}</small>}</span></label>;

  return (
    <div ref={box} className={`kx-canvas${full ? " is-full" : ""}`} data-atlas={on.empires || undefined}>
      <div ref={stage} className="kx-stage">
        {list ? <div className="kx-list"><h2>Places on the map</h2><ul>{spots.filter((s) => s.n.kind === "place").sort((a, b) => a.n.label.localeCompare(b.n.label)).map(({ n }) => <li key={n.id}><button type="button" onClick={() => pick(n.id)}>{n.label}</button> <small>{n.lat!.toFixed(2)}, {n.lon!.toFixed(2)}</small></li>)}</ul>{none.length > 0 && <><h2>Places without a sure position</h2><p>The research gives no position for these, so they have no dot.</p><ul>{none.map((n) => <li key={n.id}><button type="button" onClick={() => pick(n.id)}>{n.label}</button></li>)}</ul></>}{ground && ground.list.length > 0 && <><h2>Who held land in {year}</h2><ul>{[...new Set(ground.list.map((x) => x.name))].map((n) => <li key={n}><Sign name={n} year={year} book={ground.book} dark={Boolean(paint?.dark)} /> {say(n)}</li>)}</ul></>}</div>
          : <canvas ref={c.attach} tabIndex={0} role="application" aria-label="Map of places. Drag to move, use plus and minus to zoom. The list button shows the same places as text." style={{ cursor: hover ? "pointer" : "grab" }} {...c.handlers} onPointerMove={(e) => { c.handlers.onPointerMove(e); if (e.pointerType === "mouse" && !e.buttons) { const x = hit(e); if (x !== hover) setHover(x); } }} onPointerLeave={() => setHover(null)} onClick={(e) => { if (c.wasDrag()) return; const id = hit(e); if (id) { pick(id); return; } const b = c.canvas.current!.getBoundingClientRect(), v = c.view.current; setRealm(ground ? realmAt(ground.list, (e.clientX - b.left - v.x) / v.k, (e.clientY - b.top - v.y) / v.k)?.name ?? null : null); }} />}
      </div>
      {on.empires && !list && <p className="kx-plate" aria-hidden="true">The world in {year}</p>}
      {on.empires && !list && <svg className="kx-compass" viewBox="-30 -36 60 66" aria-hidden="true"><text y="-24" textAnchor="middle">N</text><path d="M0-20 3-3 20 0 3 3 0 20-3 3-20 0-3-3z" /><path d="M9-9 3-3M9 9 3 3M-9 9-3 3M-9-9-3-3" /></svg>}
      {on.empires && <EraBar year={year} setYear={setYear} book={ground?.book ?? null} dark={Boolean(paint?.dark)} fail={ground?.state === "fail"} />}
      {held && !list && !panel && <section className="kx-realm" aria-live="polite"><button type="button" className="kx-x" onClick={() => setRealm(null)} aria-label="Close"><X /></button><Sign name={held.name} year={year} book={ground!.book} dark={Boolean(paint?.dark)} /><div><h2>{say(held.name)}</h2>{facts && <p>On this map from {facts[1] <= FIRST ? "before 1398" : facts[1]} to {facts[2] >= LAST ? "after 1850" : facts[2]}.</p>}{sign && <p className="kx-small">{sign.about}{!sign.read && " A person has still to check this sign."}</p>}<p>{power && <button type="button" className="kx-link" onClick={() => pick(power.id)}>Read about it in Khoji</button>}{facts?.[3] && <a className="kx-link" href={`https://en.wikipedia.org/wiki/${encodeURIComponent(facts[3].replaceAll(" ", "_"))}`} target="_blank" rel="noopener noreferrer">Wikipedia</a>}</p></div></section>}
      <div className="kx-levels" role="group" aria-label="How close">{LEVELS.map((l) => <button key={l.id} type="button" onClick={() => level(l)}>{l.label}</button>)}</div>
      <div className="kx-tools" role="group" aria-label="Map tools">
        <button type="button" onClick={() => c.zoomAt(1.6)} aria-label="Zoom in" title="Zoom in"><Plus /></button><button type="button" onClick={() => c.zoomAt(1 / 1.6)} aria-label="Zoom out" title="Zoom out"><Minus /></button>
        <button type="button" onClick={() => setPanel(!panel)} aria-expanded={panel} aria-label="What the map shows" title="What the map shows"><Layers /></button><button type="button" onClick={() => setList(!list)} aria-pressed={list} aria-label={list ? "Show the map" : "Show as a list"} title={list ? "Map" : "List"}>{list ? <MapIcon /> : <List />}</button>
        <button type="button" onClick={toggle} aria-label={full ? "Leave full screen" : "Full screen"} title="Full screen">{full ? <Minimize2 /> : <Maximize2 />}</button>
      </div>
      {panel && <div className="kx-pop" role="group" aria-label="What the map shows"><button type="button" className="kx-x" onClick={() => setPanel(false)} aria-label="Close"><X /></button><Check k="events" label="Events" /><Check k="tales" label="Journeys told in tradition" help="The order is one telling. No road is known." /><Check k="trade" label="Trade routes" help="Drawn roughly, from place to place." /><Check k="empires" label="Kingdoms and empires in colour" help="Each has its own colour. When land changes hands, its colour changes." />
        <p className="kx-legend"><span><i className="is-full" />Place in the research</span><span><i className="is-ring" />Disputed</span><span><i className="is-dots" />Journey told in tradition</span></p>
        {on.empires && <details className="kx-small"><summary>About the colours and borders</summary><p>The land of each power comes from Cliopatria (Seshat Global History Databank), one careful but approximate reading. Old borders were often loose. Cream land is land for which that source names no state. It does not mean that nobody ruled there.</p><p>We changed three dates in it to agree with our own research: Babur holds Lahore, Delhi and Kabul from 1526 (the source changes in 1529), and Sher Shah holds Lahore from 1541 (the source changes in 1547).</p><p>No worldwide list of empire colours exists, so we chose them. A power keeps its colour in every year. An emblem is shown only where a sign is recorded for that power. The drawings are our own, and simple.</p></details>}
        <p className="kx-small">Journeys: {net.nodes.filter((n) => n.kind === "journey").map((n, i) => <span key={n.id}>{i > 0 && ", "}<button type="button" className="kx-link" onClick={() => { setPanel(false); pick(n.id); }}>{n.label}</button></span>)}</p></div>}
      {(on.empires ? land === null : mask === null) && !list && <p className="kx-wait">Drawing the map…</p>}
      {ranged && !spots.length && !list && <p className="kx-wait">No place in the research is dated to these years.</p>}
    </div>
  );
}
