"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, List, Maximize2, Minimize2, Minus, Network as Dots, Plus, RotateCcw, X } from "lucide-react";
import { ChapterLink } from "@/components/khoji/one/chapter-index";
import { Marks } from "@/components/khoji/one/panel";
import { type Khoji, KhojiProvider, type Look, neighbours, type Net, PLAIN, prepare, readJson, usePaint, useStill, writeLook } from "@/components/khoji/one/state";
import { type CanvasView, useCanvasView, useFullscreen } from "@/components/khoji/preview/use-canvas-view";
import { alpha } from "@/lib/khoji-design/settings";
import { starMap, type Star } from "@/lib/khoji-one/star";
import { canRead } from "@/lib/khoji-one/story";
import { GROUPS, KIND_NAME, type Network, type Node } from "@/lib/khoji-one/types";
import "@/app/khoji/one.css";
import "./dot-graph.css";

const ChapterDesk = dynamic(() => import("@/components/khoji/one/chapter-desk")), StoryDesk = dynamic(() => import("@/components/khoji/one/story-desk"));

/** All the records of Khoji as open dots that stay where they are. The cursor shows a name and its links, and a press opens it to read. */
export function DotGraph() {
  const router = useRouter(), hold = useRef<HTMLElement>(null), [near, setNear] = useState(false), [net, setNet] = useState<Net | null>(null), [gone, setGone] = useState(false), [look, setLook] = useState<Look>(PLAIN);
  useEffect(() => { const e = hold.current; if (!e) return; const o = new IntersectionObserver(([x]) => { if (x.isIntersecting) setNear(true); }, { rootMargin: "500px" }); o.observe(e); return () => o.disconnect(); }, []);
  useEffect(() => { if (!near) return; let live = true; readJson<Network>("/api/khoji/one?as=visitor").then((r) => { if (live) setNet(prepare(r)); }).catch(() => { if (live) setGone(true); }); return () => { live = false; }; }, [near]);
  useEffect(() => { if (!net) return; const id = new URLSearchParams(window.location.search).get("dot"), to = id ? net.was[id] ?? id : null; if (to && net.byId.has(to)) { setLook((l) => ({ ...l, id: to })); hold.current?.scrollIntoView({ block: "center" }); } }, [net]);
  // Only reading happens here. A map or a timeline is a page of Khoji.
  const set = useCallback((next: Partial<Look>) => { if (next.view) { router.push(`/khoji?${writeLook({ ...PLAIN, ...next })}`); return; } setLook((l) => ({ ...l, ...next })); }, [router]);
  const value = useMemo<Khoji | null>(() => (net ? { net, look, set, pick: (id0) => { const id = id0 ? net.was[id0] ?? id0 : null, n = id ? net.byId.get(id) : null; if (n?.kind === "chapter") set({ read: n.id }); else set({ id, read: null }); }, back: () => {}, canBack: false, trail: [], shows: () => true, dated: () => true, base: "/khoji", guru: null, reload: () => {}, asVisitor: true, setVisitor: () => {} } : null), [net, look, set]);
  if (gone) return null; const read = look.read && net ? net.byId.get(net.was[look.read] ?? look.read) : null;
  return (
    <section ref={hold} id="connections" className="kx kx-dis" aria-labelledby="kx-dis-h"><h2 id="kx-dis-h">Every dot is a piece of Sikh history</h2><p>Move over the dots to see their names and links. Press one to read about it.</p>
      {value ? <KhojiProvider value={value}><Field />{read && (read.kind === "chapter" ? <ChapterDesk id={read.id} /> : <StoryDesk id={read.id} />)}</KhojiProvider> : <div className="kx-dis-box"><p className="kx-wait" role="status">Placing the dots…</p></div>}
    </section>
  );
  function Field() { return <DotField look={value!.look} net={net!} set={set} />; }
}

function DotField({ net, look, set }: { net: Net; look: Look; set: (l: Partial<Look>) => void }) {
  const still = useStill(), { box, full, toggle } = useFullscreen(), stage = useRef<HTMLDivElement>(null), paint = usePaint(stage), [hover, setHover] = useState<string | null>(null), [list, setList] = useState(false), [tall, setTall] = useState(false), [only, setOnly] = useState<string | null>(null);
  const { stars, circles } = useMemo(() => starMap(net.nodes, net.edges, net.gurus, tall ? 0.62 : 2.1), [net, tall]), byId = useMemo(() => new Map(stars.map((s) => [s.n.id, s])), [stars]), active = hover ?? look.id, n = look.id ? net.byId.get(look.id) : null;
  const ties = useMemo(() => (active && byId.has(active) ? neighbours(net, active, (t) => ["part", "in", "same_time"].includes(t.e.t) || !byId.has(t.to.id)).slice(0, 40) : []), [active, net, byId]), lit = useMemo(() => new Set([...(active ? [active] : []), ...ties.map((t) => t.to.id)]), [active, ties]), widths = useRef(new Map<string, number>());
  const draw = useCallback((ctx: CanvasRenderingContext2D, v: CanvasView, { w, h }: { w: number; h: number }) => {
    if (!paint) return; ctx.fillStyle = paint.bg; ctx.fillRect(0, 0, w, h); const X = (s: { x: number }) => v.x + s.x * v.k, Y = (s: { y: number }) => v.y + s.y * v.k, some = Boolean(active && byId.has(active)), size = Math.min(1.9, Math.max(0.55, v.k ** 0.75));
    ctx.lineWidth = 1; for (const c of circles) { ctx.strokeStyle = alpha(paint.ink, 0.1); ctx.fillStyle = alpha(paint.ink, 0.022); ctx.beginPath(); ctx.arc(X(c), Y(c), c.r * v.k, 0, 7); ctx.fill(); ctx.stroke(); }
    if (some) { const a = byId.get(active!)!; for (const t of ties) { const b = byId.get(t.to.id)!; ctx.strokeStyle = alpha(paint.link, t.e.auto ? 0.4 : 0.8); ctx.lineWidth = t.e.auto ? 1 : 1.6; ctx.setLineDash(t.e.dis ? [5, 4] : t.e.auto ? [2, 4] : []); ctx.beginPath(); ctx.moveTo(X(a), Y(a)); ctx.lineTo(X(b), Y(b)); ctx.stroke(); } ctx.setLineDash([]); }
    for (const s of stars) { const x = X(s), y = Y(s), on = lit.has(s.n.id); if (x < -20 || y < -20 || x > w + 20 || y > h + 20) continue; const r = s.r * size * (s.n.id === active ? 1.5 : 1), faint = (some && !on) || (only && !GROUPS.find((g) => g.id === only)?.kinds.some((k) => k === s.n.kind)); ctx.globalAlpha = faint && s.n.kind !== "guru" ? 0.22 : 1; ctx.fillStyle = paint.of(s.n); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); if (s.n.id === active || s.n.kind === "guru") { ctx.strokeStyle = s.n.id === active ? paint.link : paint.of(s.n); ctx.lineWidth = s.n.id === active ? 2.4 : 1.2; ctx.beginPath(); ctx.arc(x, y, r + 4, 0, 7); ctx.stroke(); } }
    ctx.globalAlpha = 1; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round"; const taken: number[][] = [];
    const say = (t0: string, x: number, y: number, bold: boolean, px: number, must = false) => { const t = t0.length > 42 && !must ? `${t0.slice(0, 40)}…` : t0, key = `${bold}${px}${t}`; ctx.font = `${bold ? 700 : 500} ${px}px Inter, "Segoe UI", system-ui, sans-serif`; let tw = widths.current.get(key); if (tw === undefined) { tw = ctx.measureText(t).width; widths.current.set(key, tw); } const cx = must || bold ? Math.min(w - tw / 2 - 6, Math.max(tw / 2 + 6, x)) : x, b = [cx - tw / 2 - 3, y - px * 0.7, cx + tw / 2 + 3, y + px * 0.7]; if (!must && (b[2] < 0 || b[0] > w || taken.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]))) return; taken.push(b); ctx.lineWidth = 4; ctx.strokeStyle = alpha(paint.bg, 0.94); ctx.strokeText(t, cx, y); ctx.fillStyle = paint.ink; ctx.fillText(t, cx, y); };
    if (some) { const s = byId.get(active!)!; say(s.n.label, X(s), Y(s) - s.r * size * 1.5 - 15, true, 15, true); for (const t of ties.slice(0, 14)) { const b = byId.get(t.to.id)!; say(t.to.label, X(b), Y(b) + b.r * size + 11, false, 12.5); } }
    for (const c of circles) say(c.label, X(c), Y(c) - c.r * v.k - 10, true, w < 560 ? 12 : 14);
    if (!some && v.k > 1.7) for (const s of stars) { const x = X(s), y = Y(s); if (s.n.kind !== "guru" && x > 0 && y > 0 && x < w && y < h) say(s.n.label, x, y + s.r * size + 10, false, 12); }
  }, [paint, stars, circles, byId, active, ties, lit, only]);
  const c = useCanvasView({ min: 0.12, max: 6, draw, alive: false, glide: true, wheel: full ? "always" : "ctrl" });
  const fit = useCallback((now: boolean) => { const { w, h } = c.size.current; if (!w) return; const a = Math.min(...circles.map((q) => q.x - q.r)), b = Math.max(...circles.map((q) => q.x + q.r)), p = Math.min(...circles.map((q) => q.y - q.r)) - 26, q = Math.max(...circles.map((o) => o.y + o.r)), k = Math.min((w - 20) / (b - a), (h - 20) / (q - p)); c.go({ k, x: w / 2 - ((a + b) / 2) * k, y: h / 2 - ((p + q) / 2) * k }, now); }, [circles, c.go, c.size]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const el = stage.current; if (!el) return; const f = () => { setTall(el.clientWidth < 700); }; f(); const o = new ResizeObserver(f); o.observe(el); return () => o.disconnect(); }, []);
  useEffect(() => { if (c.ready) fit(true); }, [c.ready, fit, full, list]);
  const hit = (e: React.PointerEvent | React.MouseEvent) => { const b = c.canvas.current!.getBoundingClientRect(), v = c.view.current, x = (e.clientX - b.left - v.x) / v.k, y = (e.clientY - b.top - v.y) / v.k; let best: Star | null = null, d = 12 / v.k; for (const s of stars) { const g = Math.hypot(s.x - x, s.y - y) - s.r; if (g < d) { d = g; best = s; } } return best?.n.id ?? null; };
  const shown = GROUPS.filter((g) => stars.some((s) => (g.kinds as readonly string[]).includes(s.n.kind)));
  return (<>
    <div className="kx-opts"><b>Light up</b>{shown.map((g) => <button key={g.id} type="button" aria-pressed={only === g.id} onClick={() => setOnly(only === g.id ? null : g.id)}><i data-group={g.id} />{g.label}</button>)}</div><div className="kx-opts is-more"><button type="button" onClick={() => { set({ id: null }); setOnly(null); fit(still); }}><RotateCcw />Show all dots</button><button type="button" aria-pressed={list} onClick={() => setList(!list)}>{list ? <Dots /> : <List />}{list ? "Show the dots" : "Show as a list"}</button><button type="button" onClick={toggle}><Maximize2 />Full screen</button></div>
    <div ref={box} className={`kx-canvas kx-dis-box${full ? " is-full" : ""}`}><div ref={stage} className="kx-stage">
      {list ? <div className="kx-list">{circles.map((q) => <section key={q.id}><h3>{q.label}</h3><ul>{stars.filter((s) => s.home === q.id).map(({ n: x }) => <li key={x.id}><button type="button" onClick={() => { set({ id: x.id }); }}>{x.label}</button> <small>{KIND_NAME[x.kind]}{x.date && `, ${x.date}`}</small></li>)}</ul></section>)}</div>
        : <canvas ref={c.attach} tabIndex={0} role="application" aria-label="Dots of Sikh history. Move over a dot for its name, press it to read. Drag to move, use plus and minus to zoom. The list button shows the same records as text." style={{ cursor: hover ? "pointer" : "grab", touchAction: full ? "none" : "pan-y" }} {...c.handlers} onPointerMove={(e) => { c.handlers.onPointerMove(e); if (e.pointerType === "mouse" && !e.buttons) { const x = hit(e); if (x !== hover) setHover(x); } }} onPointerLeave={() => setHover(null)} onClick={(e) => { if (c.wasDrag()) return; set({ id: hit(e) }); }} />}</div>
      <div className="kx-tools" role="group" aria-label="Tools"><button type="button" onClick={() => c.zoomAt(1.5)} aria-label="Zoom in" title="Zoom in"><Plus /></button><button type="button" onClick={() => c.zoomAt(1 / 1.5)} aria-label="Zoom out" title="Zoom out"><Minus /></button>{full && <button type="button" onClick={toggle} aria-label="Leave full screen" title="Leave full screen"><Minimize2 /></button>}</div>
      {n && <Card key={n.id} n={n} set={set} links={ties.length && active === n.id ? ties.length : null} />}
    </div></>);
}
function Card({ n, set, links }: { n: Node; set: (l: Partial<Look>) => void; links: number | null }) {
  return <aside className="kx-dis-card" aria-live="polite"><button type="button" className="kx-x" onClick={() => set({ id: null })} aria-label="Close"><X /></button><p className="kx-kind">{KIND_NAME[n.kind]}{n.date && `, ${n.date}`}</p><h3>{n.label}</h3><Marks n={n} brief />{n.sum && <p>{n.sum.length > 230 ? `${n.sum.slice(0, 228)}…` : n.sum}</p>}{links !== null && <p className="kx-small">Linked with {links} {links === 1 ? "dot" : "dots"}{links === 40 && " or more"}. The lines show them.</p>}
    <div className="kx-acts">{canRead(n) ? <button type="button" className="kx-btn" data-main onClick={() => set({ read: n.id })}><BookOpen />Read about it</button> : n.kind === "chapter" ? <ChapterLink chapter={n}>Read the chapter</ChapterLink> : n.href ? <Link className="kx-btn" data-main href={n.href}><BookOpen />{n.kind === "guru" ? "Open the life of the Guru" : "Read it in full"}</Link> : null}</div></aside>;
}
