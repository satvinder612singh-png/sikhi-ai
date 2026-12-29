"use client";

import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { paintRivers, readRivers, type Rivers } from "@/components/khoji/preview/atlas-ground";
import { project, TOP } from "@/lib/khoji-design/atlas";
import { realmAt, say } from "@/lib/khoji-map/realms";
import { Sign } from "./era-bar";
import { paintMelt, paintRealmNames, useLand, useMelt, useRealms, useSerif } from "./realm-ground";
import { usePaint, useStill } from "./state";

export type Spot = { id: string; label: string; lat: number; lon: number; mark?: ReactNode; con?: string; delay?: number };
export type Box = readonly [west: number, south: number, east: number, north: number];
let rivers: Promise<Rivers> | null = null;
/** A still map with things to press on it. It shows who held which land in one year. World history and the chapter reader both use it. */
export function DotMap({ year, spots, box, on, setOn, onPick, room = 27, names, water, over, className }: { year: number; spots: Spot[]; box: Box; on: Set<string>; setOn?: (id: string | null) => void; onPick: (id: string) => void; /** How far apart two spots stand. */ room?: number; names?: boolean; water?: boolean; over?: (at: (lat: number, lon: number) => { x: number; y: number }, placed: Map<string, { x: number; y: number }>, size: { w: number; h: number }) => ReactNode; className?: string }) {
  const wrap = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), paint = usePaint(wrap), [size, setSize] = useState({ w: 0, h: 0 }), land = useLand(), font = useSerif(), still = useStill(), ground = useRealms(year), again = useRef(() => {}), melt = useMelt(ground, still, () => again.current()), [flow, setFlow] = useState<Rivers>([]);
  useEffect(() => { const e = wrap.current; if (!e) return; const read = () => setSize({ w: e.clientWidth, h: e.clientHeight }); read(); const o = new ResizeObserver(read); o.observe(e); return () => o.disconnect(); }, []);
  useEffect(() => { if (!water) return; let live = true; (rivers ??= fetch("/khoji-map/rivers.json").then((r) => r.json()).then(readRivers)).then((r) => { if (live) setFlow(r); }).catch(() => { rivers = null; }); return () => { live = false; }; }, [water]);
  const [w0, s0, e0, n0] = box, view = useMemo(() => { const [x0, y0] = project(w0, n0), [x1, y1] = project(e0, s0), k = Math.max(0.01, Math.min(size.w / (x1 - x0), size.h / (y1 - y0))); return { k, x: size.w / 2 - ((x0 + x1) / 2) * k, y: size.h / 2 - ((y0 + y1) / 2 - TOP) * k }; }, [size, w0, s0, e0, n0]);
  const at = useCallback((lat: number, lon: number) => { const [x, y] = project(lon, lat); return { x: view.x + x * view.k, y: view.y + (y - TOP) * view.k }; }, [view]);
  useEffect(() => {
    const draw = () => { const c = canvas.current, ctx = c?.getContext("2d"); if (!c || !ctx || !paint || !land || !size.w) return; const d = Math.min(2, window.devicePixelRatio || 1), W = Math.round(size.w * d), H = Math.round(size.h * d); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } ctx.setTransform(d, 0, 0, d, 0, 0); const o = { dark: paint.dark, font, ready: () => again.current() }; paintMelt(ctx, view, size, land, ground, melt.current, o); if (flow.length) paintRivers(ctx, view, size, flow, paint.dark ? "#51709c" : "#7fa3cc"); paintRealmNames(ctx, view, size, ground, o, spots.map((s) => { const p = at(s.lat, s.lon); return [p.x - room / 2, p.y - room / 2, p.x + room / 2, p.y + room / 2]; })); };
    again.current = draw; draw();
  }, [paint, land, size, view, flow, ground, melt, font, spots, at, room]);
  // A close view can lie inside one realm, where no name fits. Then its name stands in the corner.
  const inside = useMemo(() => (names && ground?.state === "ready" && size.w ? realmAt(ground.list, (size.w / 2 - view.x) / view.k, (size.h / 2 - view.y) / view.k) : null), [names, ground, size, view]);
  // Two things in one place stand beside each other, so that each can be pressed.
  const placed = useMemo(() => { const m = new Map<string, { x: number; y: number }>(), pad = room / 2 + 2; for (const s of spots) { const p = at(s.lat, s.lon); let { x, y } = p; for (let t = 1; t < 30 && [...m.values()].some((o) => Math.hypot(o.x - x, o.y - y) < room); t += 1) { const a = t * 2.4, r = room * 0.36 + t * room * 0.12; x = p.x + Math.cos(a) * r; y = p.y + Math.sin(a) * r; } m.set(s.id, { x: Math.min(size.w - pad, Math.max(pad, x)), y: Math.min(size.h - pad, Math.max(pad, y)) }); } return m; }, [spots, at, size, room]);
  // A name is shown where it covers no other name. What is being read about always has its name.
  const named = useMemo(() => { const out = new Map<string, "l" | "r">(), taken: number[][] = [...placed.values()].map((p) => [p.x - 7, p.y - 7, p.x + 7, p.y + 7]); if (!names) return out; for (const s of [...spots].sort((a, b) => Number(on.has(b.id)) - Number(on.has(a.id)))) { const p = placed.get(s.id)!, w = s.label.length * 7 + 8; for (const side of ["r", "l"] as const) { const b = side === "r" ? [p.x + 9, p.y - 9, p.x + 9 + w, p.y + 9] : [p.x - 9 - w, p.y - 9, p.x - 9, p.y + 9]; if (b[0] < 0 || b[2] > size.w || taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])) continue; taken.push(b); out.set(s.id, side); break; } } return out; }, [names, spots, placed, on, size]);
  return (
    <div ref={wrap} className={`kx-dots ${className ?? ""}`}><canvas ref={canvas} aria-hidden="true" />{inside && <p className="kx-inside"><Sign name={inside.name} year={year} book={ground!.book} dark={Boolean(paint?.dark)} />{say(inside.name)}, {year}</p>}{size.w > 0 && <>{over?.(at, placed, size)}
      {spots.map((s) => { const p = placed.get(s.id)!, side = named.get(s.id); return <button key={s.id} type="button" className="kx-spot" data-plain={s.mark === undefined || undefined} style={{ left: p.x, top: p.y, animationDelay: s.delay ? `${s.delay}ms` : undefined }} data-con={s.con} data-on={on.has(s.id) || undefined} aria-label={s.label} title={s.label} onMouseEnter={() => setOn?.(s.id)} onMouseLeave={() => setOn?.(null)} onFocus={() => setOn?.(s.id)} onBlur={() => setOn?.(null)} onClick={() => onPick(s.id)}>{s.mark}{side && <span data-side={side} aria-hidden="true">{s.label}</span>}</button>; })}</>}
    </div>
  );
}
/** The part of the earth that holds these places, never closer than a few villages. */
export function boxOf(l: { lat: number; lon: number }[], least = 1.1): Box { const a = l.map((p) => p.lat), o = l.map((p) => p.lon), fit = (x: number[]) => { const lo = Math.min(...x), hi = Math.max(...x), pad = Math.max((hi - lo) * 0.16, (least - (hi - lo)) / 2, 0.15); return [lo - pad, hi + pad]; }, [s, n] = fit(a), [w, e] = fit(o); return [w, s, e, n]; }
