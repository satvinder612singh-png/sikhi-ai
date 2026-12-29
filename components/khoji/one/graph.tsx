"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Focus, List, Maximize2, Minimize2, Minus, Network as Dots, Plus, RotateCcw, Tag } from "lucide-react";
import { useCanvasView, useFullscreen, type CanvasView } from "@/components/khoji/preview/use-canvas-view";
import { alpha } from "@/lib/khoji-design/settings";
import { type Edge, KIND_NAME, LINKS, type Node } from "@/lib/khoji-one/types";
import { neighbours, useKhoji, usePaint, useStill } from "./state";

type Dot = { n: Node; x: number; y: number; vx: number; vy: number; r: number; /** Where a Guru stands in the line. */ home?: { x: number; y: number }; from: string | null; more?: number; /** When it appears, so that dots come in one after another. */ born: number };
type Line = { a: string; b: string; e: Edge; len: number };
const CAP = 18, FEW = 4;
const say = (e: Edge) => e.say ?? LINKS[e.t][0];

/** A small network that grows as you ask. It starts with the Gurus in order; each dot opens the records it is linked with. */
export function GraphView({ only }: { only?: string }) {
  const { net, look, pick, shows, dated, trail, back, canBack } = useKhoji(), still = useStill(), { box, full, toggle } = useFullscreen(), stage = useRef<HTMLDivElement>(null), paint = usePaint(stage);
  const [open, setOpen] = useState<string[]>([]), [focus, setFocus] = useState(false), [words, setWords] = useState(false), [list, setList] = useState(false), [hover, setHover] = useState<string | null>(null), [wide, setWide] = useState<"phone" | "middle" | "full">("full"), narrow = wide === "phone", tight = wide === "middle", [all, setAll] = useState<string | null>(null);
  const dots = useRef(new Map<string, Dot>()), lines = useRef<Line[]>([]), heat = useRef(0), touched = useRef(false), drag = useRef<{ id: string; moved: boolean } | null>(null), was = useRef<string | null>(null);

  /** The records a dot opens. A Guru opens topics; a topic opens its records; a record opens what it is linked with. */
  const inside = useCallback((id: string): { list: { to: Node; e: Edge }[]; more: number } => {
    const n = net.byId.get(id); if (!n) return { list: [], more: 0 };
    const topics = (net.ties.get(id) ?? []).filter((t) => t.e.t === "part" && t.out), ok = (x: Node) => shows(x) && (dated(x) || x.y0 === undefined || x.kind === "guru");
    if (n.kind === "guru" && topics.length) return { list: topics.filter((t) => ok(t.to)).map((t) => ({ to: t.to, e: t.e })), more: 0 };
    const rank = (k: Node["kind"]) => (k === "guru" ? 0 : k === "chapter" ? 1 : 2);
    let ties = neighbours(net, id, (t) => (n.kind === "topic" ? t.e.t !== "in" || !t.out : t.e.t === "in" || t.e.t === "part")).filter((t) => ok(t.to));
    if (n.kind === "topic") ties = ties.sort((a, b) => rank(a.to.kind) - rank(b.to.kind) || (net.ties.get(b.to.id)?.length ?? 0) - (net.ties.get(a.to.id)?.length ?? 0));
    const cap = all === id ? 90 : narrow ? 11 : CAP; return { list: ties.slice(0, cap).map((t) => ({ to: t.to, e: t.e })), more: Math.max(0, ties.length - cap) };
  }, [net, shows, dated, narrow, all]);

  // Opening a record opens its path, so nobody arrives at a dot that hangs in the air.
  useEffect(() => {
    if (!look.id) { was.current = null; return; } if (look.id === was.current) return; was.current = look.id; touched.current = false;
    setOpen((o) => { if (o.includes(look.id!)) return o; const path = [look.id!], n = net.byId.get(look.id!); if (n?.kind === "topic" && n.g?.[0] && !o.includes(n.g[0])) path.unshift(n.g[0]); return [...o, ...path].slice(-FEW); });
  }, [look.id, net]);
  useEffect(() => { if (only) setOpen((o) => (o.includes(only) ? o : [only, ...o])); }, [only]);

  const plan = useMemo(() => {
    const has = new Map<string, { n: Node; from: string | null; more?: number }>(), ls = new Map<string, Line>(), put = (n: Node, from: string | null) => { if (!has.has(n.id)) has.set(n.id, { n, from }); };
    const spot = focus && look.id ? [look.id] : open, base = focus || only ? (only && !focus ? [only] : []) : net.gurus; for (const g of base) { const n = net.byId.get(g); if (n) put(n, null); }
    for (const id of spot) { const n = net.byId.get(id); if (!n) continue; put(n, trail[trail.indexOf(id) - 1] ?? null); const { list: l, more } = inside(id); for (const { to, e } of l) { put(to, id); ls.set(`${e.a}|${e.t}|${e.b}`, { a: e.a, b: e.b, e, len: e.t === "part" ? 128 : 92 }); } has.get(id)!.more = more; }
    if (!focus && look.id && net.byId.has(look.id)) put(net.byId.get(look.id)!, trail.at(-2) ?? null);
    // Links between dots that are both on the screen. Notes the computer made are only drawn for the chosen record.
    for (const id of has.keys()) for (const t of net.ties.get(id) ?? []) if (t.out && has.has(t.to.id) && !["part", "in"].includes(t.e.t) && (!t.e.auto || id === look.id || t.to.id === look.id) && !(["discusses", "cites", "same_time"].includes(t.e.t) && id !== look.id && t.to.id !== look.id)) { const k = `${t.e.a}|${t.e.t}|${t.e.b}`; if (!ls.has(k)) ls.set(k, { a: t.e.a, b: t.e.b, e: t.e, len: 110 }); }
    return { has, ls: [...ls.values()] };
  }, [net, open, focus, only, look.id, trail, inside]);

  // Keep every dot where it is and let only the new ones find their place.
  useEffect(() => {
    const old = dots.current, next = new Map<string, Dot>(), gurus = net.gurus.filter((g) => plan.has.has(g)), up = narrow; let at = 0; const homes = new Map<string, { x: number; y: number }>();
    gurus.forEach((g, i) => { const wide = open.includes(g) && !focus ? 1 : 0, room = (up ? 92 : 124) + wide * (up ? 150 : 190); at += i ? room / 2 : 0; homes.set(g, up ? { x: i % 2 ? 46 : -46, y: at } : { x: at, y: tight ? (i % 2 ? 40 : -40) : Math.sin(i * 0.9) * 34 }); at += room / 2; });
    const mid = [...homes.values()].reduce((s, h) => s + (up ? h.y : h.x), 0) / Math.max(1, homes.size); for (const h of homes.values()) if (up) h.y -= mid; else h.x -= mid;
    const kids = new Map<string, number>(); let fresh = 0;
    for (const [id, { n, from, more }] of plan.has) {
      const r = n.kind === "guru" ? 11 : n.kind === "topic" ? 7 : n.id === look.id ? 7 : 4.6 + Math.min(2.2, Math.log2(1 + (net.ties.get(id)?.length ?? 0)) * 0.3), home = homes.get(id) ?? (only === id ? { x: 0, y: 0 } : undefined), o = old.get(id);
      if (o) { next.set(id, { ...o, n, r, home, from, more }); continue; } fresh += 1;
      const p = from ? next.get(from) ?? old.get(from) : null, k = kids.get(from ?? "") ?? 0; kids.set(from ?? "", k + 1); const angle = k * 2.39996 + (id.length % 7) * 0.05, reach = p ? 46 + Math.sqrt(k) * 24 : 0; next.set(id, { n, r, home, from, more, born: still ? 0 : performance.now() + (from ? Math.min(k, 26) * 22 : [...homes.keys()].indexOf(id) * 70), vx: 0, vy: 0, x: home && !p ? home.x : (p?.x ?? home?.x ?? 0) + Math.cos(angle) * reach, y: home && !p ? home.y : (p?.y ?? home?.y ?? 0) + Math.sin(angle) * reach });
    }
    dots.current = next; lines.current = plan.ls.filter((l) => next.has(l.a) && next.has(l.b)); heat.current = fresh || old.size !== next.size ? 1 : Math.max(heat.current, 0.25);
    if (still) { for (let i = 0; i < 260 && heat.current > 0.01; i += 1) push(); } fit(); c.redraw();
  }, [plan, wide, still, net]); // eslint-disable-line react-hooks/exhaustive-deps

  /** One small step of the layout: linked dots pull together, all dots keep their distance, and the Gurus hold the line. */
  const push = () => {
    const h = heat.current; if (h < 0.01) { heat.current = 0; return; } const l = [...dots.current.values()];
    for (let i = 0; i < l.length; i += 1) for (let j = i + 1; j < l.length; j += 1) { const a = l[i], b = l[j]; let dx = b.x - a.x, dy = b.y - a.y; if (!dx && !dy) { dx = 0.5; dy = 0.3; } const d2 = dx * dx + dy * dy, d = Math.sqrt(d2), far = d > 420 ? 0 : (1500 / (d2 + 90)) * h, least = a.r + b.r + 26, f = far + (d < least ? ((least - d) / d) * 0.32 : 0); dx = (dx / d) * f * 6; dy = (dy / d) * f * 6; a.vx -= dx; a.vy -= dy; b.vx += dx; b.vy += dy; }
    for (const e of lines.current) { const a = dots.current.get(e.a), b = dots.current.get(e.b); if (!a || !b || (a.home && b.home)) continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, f = ((d - e.len) / d) * (e.e.auto ? 0.02 : 0.085) * h; a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f; }
    for (const d of l) { if (d.home) { d.vx += (d.home.x - d.x) * 0.22; d.vy += (d.home.y - d.y) * 0.22; } if (drag.current?.id === d.n.id) { d.vx = d.vy = 0; continue; } const v = Math.hypot(d.vx, d.vy), k = v > 26 ? 26 / v : 1; d.x += d.vx * k; d.y += d.vy * k; d.vx *= 0.58; d.vy *= 0.58; }
    heat.current *= 0.976;
  };

  const spots = useRef<{ id: string; x: number; y: number; r: number }[]>([]), active = hover ?? look.id;
  const near = useMemo(() => { const s = new Set<string>(); if (active) { s.add(active); for (const l of plan.ls) { if (l.a === active) s.add(l.b); if (l.b === active) s.add(l.a); } } return s; }, [active, plan]);
  const draw = useCallback((ctx: CanvasRenderingContext2D, v: CanvasView, { w, h }: { w: number; h: number }) => {
    if (!paint) return; if (heat.current > 0) { push(); if (!touched.current) fit(true); }
    ctx.fillStyle = paint.bg; ctx.fillRect(0, 0, w, h); const at = (d: Dot) => ({ x: v.x + d.x * v.k, y: v.y + d.y * v.k }), some = active && dots.current.has(active);
    const time = performance.now(), grown = (d: Dot) => { const t = Math.min(1, Math.max(0, (time - d.born) / 420)); return t >= 1 ? 1 : 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2; };
    ctx.lineCap = "round"; const said: { x: number; y: number; t: string }[] = [];
    for (const l of lines.current) {
      const a = dots.current.get(l.a), b = dots.current.get(l.b); if (!a || !b) continue; const p = at(a), q = at(b), on = active && (l.a === active || l.b === active), chain = l.e.t === "succeeded", reach = Math.min(1, grown(a), grown(b)); if (reach <= 0) continue; if (reach < 1) { const [s, e] = a.born <= b.born ? [p, q] : [q, p]; e.x = s.x + (e.x - s.x) * reach; e.y = s.y + (e.y - s.y) * reach; }
      ctx.strokeStyle = on ? alpha(paint.link, 0.85) : chain ? alpha(paint.ink, some ? 0.3 : 0.55) : alpha(paint.ink, some ? 0.1 : 0.22); ctx.lineWidth = on ? 1.8 : chain ? 1.7 : 1; ctx.setLineDash(l.e.dis || l.e.ev?.includes("E7") ? [5, 4] : l.e.auto ? [1, 4] : []);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); if (words && (on || lines.current.length < 26) && !["part", "in"].includes(l.e.t) && Math.hypot(p.x - q.x, p.y - q.y) > 66) said.push({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, t: say(l.e) });
    }
    ctx.setLineDash([]); const list_ = [...dots.current.values()], size = Math.min(1.5, Math.max(0.72, v.k ** 0.5)); spots.current = [];
    for (const d of list_) {
      const p = at(d), g = grown(d), full = d.r * size * (w < 560 ? 0.95 : 1), r = Math.max(0.01, full * g), tint = paint.of(d.n), dim = some && !near.has(d.n.id) && d.n.kind !== "guru" ? 0.34 : 1; spots.current.push({ id: d.n.id, x: p.x, y: p.y, r: full }); if (g <= 0 || p.x < -40 || p.y < -40 || p.x > w + 40 || p.y > h + 40) continue;
      ctx.globalAlpha = 1; ctx.fillStyle = paint.bg; ctx.beginPath(); ctx.arc(p.x, p.y, r + 2.5, 0, 7); ctx.fill(); ctx.globalAlpha = dim; ctx.fillStyle = tint; ctx.strokeStyle = tint;
      // A hollow dot has no research yet. A topic is a ring with a dot in it.
      if (d.n.empty) { ctx.lineWidth = 1.8; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0, r - 0.5), 0, 7); ctx.stroke(); ctx.setLineDash([]); } else if (d.n.kind === "topic") { ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0, r - 0.8), 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.38, 0, 7); ctx.fill(); } else { ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill(); }
      if (d.n.id === look.id || d.n.kind === "guru") { ctx.globalAlpha = d.n.id === look.id ? 1 : 0.45; ctx.lineWidth = d.n.id === look.id ? 2.2 : 1; ctx.strokeStyle = d.n.id === look.id ? paint.link : tint; ctx.beginPath(); ctx.arc(p.x, p.y, r + (d.n.id === look.id ? 5.5 : 4.5), 0, 7); ctx.stroke(); }
      if (d.n.priv || d.n.hid) { ctx.globalAlpha = dim; ctx.fillStyle = paint.bg; ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.45, 0, 7); ctx.fill(); }
    }
    ctx.globalAlpha = 1; const taken: number[][] = spots.current.map((s) => [s.x - s.r - 1, s.y - s.r - 1, s.x + s.r + 1, s.y + s.r + 1]), free = (b: number[], own: string) => b[0] > 3 && b[2] < w - 3 && b[1] > 2 && b[3] < h - 2 && !taken.some((t, i) => (i < spots.current.length && spots.current[i].id === own ? false : b[0] < t[2] + 2 && b[2] + 2 > t[0] && b[1] < t[3] && b[3] > t[1])); ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    const rank = (d: Dot) => (d.n.id === active ? 0 : d.n.kind === "guru" ? 1 : near.has(d.n.id) ? 2 : d.n.kind === "topic" ? 3 : d.n.id === look.id ? 1 : 4);
    for (const d of list_.sort((a, b) => rank(a) - rank(b) || b.r - a.r)) {
      const g0 = Math.min(1, Math.max(0, (time - d.born - 120) / 300)); if (g0 <= 0) continue; const s = spots.current.find((x) => x.id === d.n.id)!, first = rank(d) <= 1; if (!first && v.k < 0.42 && d.n.kind !== "topic") continue; const px = (d.n.kind === "guru" ? 14 : d.n.kind === "topic" ? 13 : 12.5) * (w < 560 ? 0.92 : 1); ctx.font = `${d.n.kind === "guru" || d.n.id === active ? 700 : d.n.kind === "topic" ? 600 : 500} ${px}px Inter, "Segoe UI", "Noto Sans Gurmukhi", system-ui, sans-serif`;
      const name = d.n.kind === "guru" ? d.n.label.replace(/^Sri /, "") : d.n.label, small = tight && w < 800 && d.n.kind === "guru", most = small ? 100 : d.n.id === active ? 210 : 132, full = ctx.measureText(name).width, room = full > most && full < most * 1.9 ? Math.min(most, full / 2 + 26) : most, ws = name.split(" "), out: string[] = [""]; for (const x of ws) { const t = `${out.at(-1)} ${x}`.trim(); if (ctx.measureText(t).width > room && out.at(-1)) { if (out.length === (small ? 3 : 2)) { out[out.length - 1] = `${out.at(-1)!.replace(/[\s,&(–-]+$/, "")}…`; break; } out.push(x); } else out[out.length - 1] = t; } if (d.n.empty && d.n.kind === "guru" && !narrow && !(tight && w < 800)) out.push("Research to come");
      const tw = Math.max(...out.map((t) => ctx.measureText(t).width)), th = out.length * px * 1.2, g = s.r + (d.n.kind === "guru" || d.n.id === look.id ? 8 : 4), under = [s.x, s.y + g + th / 2], over = [s.x, s.y - g - th / 2], up = tight && d.home && d.home.y < 0, tries = [up ? over : under, [s.x + g + tw / 2 + 1, s.y], [s.x - g - tw / 2 - 1, s.y], up ? under : over], boxOf = ([x, y]: number[]) => [x - tw / 2, y - th / 2, x + tw / 2, y + th / 2], hit = tries.find((t) => free(boxOf(t), d.n.id)) ?? (d.n.id === active ? tries[0] : null); if (!hit) continue; taken.push(boxOf(hit));
      ctx.textAlign = "center"; ctx.globalAlpha = (some && !near.has(d.n.id) && d.n.kind !== "guru" ? 0.55 : 1) * g0; out.forEach((t, i) => { const y = hit[1] + (i - (out.length - 1) / 2) * px * 1.2; ctx.lineWidth = 4; ctx.strokeStyle = alpha(paint.bg, 0.92); ctx.strokeText(t, hit[0], y); ctx.fillStyle = d.n.empty && i === out.length - 1 && out.length > 1 && t === "Research to come" ? paint.muted : paint.ink; ctx.fillText(t, hit[0], y); }); ctx.globalAlpha = 1;
    }
    ctx.font = '500 11.5px Inter, "Segoe UI", system-ui, sans-serif'; ctx.textAlign = "center"; for (const s of said) { const t = s.t.length > 34 ? `${s.t.slice(0, 32)}…` : s.t, tw = ctx.measureText(t).width, b = [s.x - tw / 2 - 3, s.y - 8, s.x + tw / 2 + 3, s.y + 8]; if (taken.some((x) => b[0] < x[2] && b[2] > x[0] && b[1] < x[3] && b[3] > x[1])) continue; taken.push(b); ctx.fillStyle = paint.bg; ctx.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]); ctx.fillStyle = paint.muted; ctx.fillText(t, s.x, s.y); }
    if (heat.current > 0 || [...dots.current.values()].some((d) => time < d.born + 420)) requestAnimationFrame(() => c.redraw());
  }, [paint, active, near, look.id, words, wide]); // eslint-disable-line react-hooks/exhaustive-deps

  const c = useCanvasView({ min: 0.18, max: 4, draw, alive: false });
  /** Brings what was just opened into view, unless the reader has taken over. */
  const fit = useCallback((soft = false) => {
    const { w: all_, h } = c.size.current, w = all_ - (all_ < 620 ? 0 : 60); if (all_ <= 0) return; const last = focus && look.id ? look.id : look.id && dots.current.has(look.id) ? look.id : only && dots.current.has(only) ? only : null; let l = [...dots.current.values()];
    if (last) { const set = new Set([last, ...(net.ties.get(last) ?? []).map((t) => t.to.id)]), part = l.filter((d) => set.has(d.n.id) && (d.from === last || d.n.id === last || d.n.kind !== "guru")); if (part.length > 1) l = part; }
    const a = Math.min(...l.map((d) => d.x)), b = Math.max(...l.map((d) => d.x)), side = tight ? Math.max(70, (70 * (b - a)) / Math.max(1, w - 140)) : 70, x0 = a - side, x1 = b + side, y0 = Math.min(...l.map((d) => d.y)) - 46, y1 = Math.max(...l.map((d) => d.y)) + 64, k = Math.min(1.45, Math.max(0.2, Math.min(w / (x1 - x0), h / (y1 - y0)))); c.go({ k, x: w / 2 - ((x0 + x1) / 2) * k, y: h / 2 - ((y0 + y1) / 2) * k }, still && !soft);
  }, [look.id, focus, only, net, still, tight, c.go, c.size]); // eslint-disable-line react-hooks/exhaustive-deps
  const fitNow = useRef(fit); fitNow.current = fit;
  useEffect(() => {
    const el = c.canvas.current; if (!c.ready || !el) return; let had = 0;
    const look = () => { const w = el.clientWidth; if (!w || w === had) return; had = w; setWide(w < 620 ? "phone" : w < 1180 ? "middle" : "full"); if (!touched.current) requestAnimationFrame(() => fitNow.current()); };
    look(); fitNow.current(); const o = new ResizeObserver(look); o.observe(el); return () => o.disconnect();
  }, [c.ready, list]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { c.redraw(); }, [paint, hover, words]); // eslint-disable-line react-hooks/exhaustive-deps

  const hit = (e: React.PointerEvent | React.MouseEvent) => { const b = c.canvas.current!.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best: string | null = null, d = "pointerType" in e && e.pointerType === "touch" ? 20 : 11; for (const s of spots.current) { const g = Math.hypot(s.x - x, s.y - y) - s.r; if (g < d) { d = g; best = s.id; } } return best; };
  const press = (id: string) => { if (id === look.id && open.includes(id)) { setOpen((o) => o.filter((x) => x !== id)); return; } setOpen((o) => [...o.filter((x) => x !== id), id].slice(-FEW)); touched.current = false; was.current = id; pick(id); };
  const reset = () => { setOpen(only ? [only] : []); setFocus(false); setAll(null); dots.current = new Map(); touched.current = false; pick(null); };
  const n = look.id ? net.byId.get(look.id) : null, more = look.id ? inside(look.id).more : 0, shown = [...plan.has.values()];

  return (
    <div ref={box} className={`kx-canvas${full ? " is-full" : ""}`}>
      <div ref={stage} className="kx-stage">
        {list ? <div className="kx-list"><h2>What the graph shows now</h2><ul>{shown.map(({ n: x }) => <li key={x.id}><button type="button" aria-expanded={open.includes(x.id)} onClick={() => press(x.id)}>{x.label}</button> <small>{KIND_NAME[x.kind]}{x.empty ? ". Research to come" : ""}</small>{open.includes(x.id) && <ul>{inside(x.id).list.map(({ to, e }) => <li key={to.id}><button type="button" onClick={() => press(to.id)}>{to.label}</button> <small>{e.t === "part" || e.t === "in" ? KIND_NAME[to.kind] : e.a === x.id ? say(e) : e.say ? `${e.say} this` : LINKS[e.t][1]}</small></li>)}</ul>}</li>)}</ul></div>
          : <canvas ref={c.attach} tabIndex={0} role="application" aria-label="Graph of linked records. Drag to move, use plus and minus to zoom. The list button shows the same records as text." style={{ cursor: hover ? "pointer" : "grab" }} {...c.handlers}
            onPointerDown={(e) => { const id = hit(e); if (id && e.button === 0) { drag.current = { id, moved: false }; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* an old browser */ } return; } touched.current = true; c.handlers.onPointerDown(e); }}
            onPointerMove={(e) => { if (drag.current) { const d = dots.current.get(drag.current.id), b = c.canvas.current!.getBoundingClientRect(), v = c.view.current; if (d) { const x = (e.clientX - b.left - v.x) / v.k, y = (e.clientY - b.top - v.y) / v.k; if (!drag.current.moved && Math.hypot(x - d.x, y - d.y) * v.k < 5) return; drag.current.moved = true; touched.current = true; d.x = x; d.y = y; if (d.home) d.home = { x, y }; heat.current = Math.max(heat.current, 0.3); c.redraw(); } return; } c.handlers.onPointerMove(e); if (e.pointerType === "mouse" && !e.buttons) { const h = hit(e); if (h !== hover) setHover(h); } }}
            onPointerUp={(e) => { const d = drag.current; drag.current = null; if (d) { if (!d.moved) press(d.id); return; } c.handlers.onPointerUp(e); }} onPointerCancel={(e) => { drag.current = null; c.handlers.onPointerCancel(e); }} onPointerLeave={() => setHover(null)} onWheel={() => { touched.current = true; }} />}
      </div>
      <div className="kx-tools" role="group" aria-label="Graph tools">
        <button type="button" onClick={() => { touched.current = true; c.zoomAt(1.35); }} aria-label="Zoom in" title="Zoom in"><Plus /></button><button type="button" onClick={() => { touched.current = true; c.zoomAt(1 / 1.35); }} aria-label="Zoom out" title="Zoom out"><Minus /></button>
        <button type="button" disabled={!n} aria-pressed={focus} onClick={() => { setFocus(!focus); touched.current = false; }} aria-label="Show only this record and its links" title="Only this record"><Focus /></button>
        <button type="button" aria-pressed={words} onClick={() => setWords(!words)} aria-label="Say how records are linked" title="Say how they are linked"><Tag /></button>
        <button type="button" onClick={() => setList(!list)} aria-pressed={list} aria-label={list ? "Show the graph" : "Show as a list"} title={list ? "Graph" : "List"}>{list ? <Dots /> : <List />}</button>
        <button type="button" onClick={reset} aria-label="Start again" title="Start again"><RotateCcw /></button>
        <button type="button" onClick={toggle} aria-label={full ? "Leave full screen" : "Full screen"} title="Full screen">{full ? <Minimize2 /> : <Maximize2 />}</button>
      </div>
      {!n && !list && !only && <p className="kx-hint">Press a Guru to open the topics. Press any dot to follow its links.</p>}
      {(more > 0 || (canBack && n)) && <div className="kx-more">{canBack && <button type="button" onClick={back}>Back</button>}{more > 0 && <button type="button" onClick={() => { setAll(look.id); touched.current = false; }}>Show {more} more</button>}</div>}
    </div>
  );
}
