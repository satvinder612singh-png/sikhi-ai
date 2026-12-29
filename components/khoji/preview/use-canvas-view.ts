"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type CanvasView = { x: number; y: number; k: number };

/**
 * Smooth drag, wheel, pinch and keyboard movement for the map and the atlas. `draw` runs only while something moves,
 * or on every frame when `alive` is set. All of it stops while the picture is off screen.
 */
export function useCanvasView({ min, max, draw, alive, clamp, glide = false, wheel: turns = "always" }: { /** On a page that scrolls, the wheel only zooms together with Ctrl. */ /** "play": it zooms too, and scrolls the page on when the zoom is at its end. */ wheel?: "always" | "ctrl" | "play"; /** The picture runs on a little after a quick drag. */ glide?: boolean; min: number; max: number; draw: (ctx: CanvasRenderingContext2D, view: CanvasView, size: { w: number; h: number }, time: number) => void; alive: boolean; clamp?: (v: CanvasView, size: { w: number; h: number }) => CanvasView }) {
  const canvas = useRef<HTMLCanvasElement | null>(null), view = useRef<CanvasView>({ x: 0, y: 0, k: 1 }), goal = useRef<CanvasView>({ x: 0, y: 0, k: 1 });
  const size = useRef({ w: 0, h: 0 }), dirty = useRef(true), frame = useRef(0), onScreen = useRef(true), still = useRef(false);
  const latest = useRef({ draw, alive, clamp, min, max, turns });
  latest.current = { draw, alive, clamp, min, max, turns };
  const before = useRef(0), pace = useRef({ x: 0, y: 0, t: 0 });
  const [ready, setReady] = useState(false), [node, setNode] = useState<HTMLCanvasElement | null>(null);
  // The list view removes the canvas; a new one must be measured and listened to again.
  const attach = useCallback((el: HTMLCanvasElement | null) => { canvas.current = el; setNode(el); }, []);

  const tick = useCallback((time: number) => {
    frame.current = 0;
    const c = canvas.current, { draw: paint, alive: live } = latest.current;
    if (!c || !onScreen.current || !size.current.w) return;
    const v = view.current, g = goal.current, since = before.current ? Math.min(50, time - before.current) : 16.7, ease = still.current ? 1 : 1 - Math.exp(-since / 72); before.current = time;
    const moving = Math.abs(g.x - v.x) > 0.2 || Math.abs(g.y - v.y) > 0.2 || Math.abs(g.k / v.k - 1) > 0.001;
    if (moving) { v.x += (g.x - v.x) * ease; v.y += (g.y - v.y) * ease; v.k += (g.k - v.k) * ease; } else Object.assign(v, g);
    if (moving || dirty.current || live) {
      dirty.current = false;
      const ratio = Math.min(2, window.devicePixelRatio || 1), ctx = c.getContext("2d")!;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      paint(ctx, v, size.current, time);
    }
    if (moving || live) { if (!frame.current) frame.current = requestAnimationFrame(tick); } else if (!frame.current) before.current = 0;
  }, []);
  const redraw = useCallback(() => { dirty.current = true; if (!frame.current) frame.current = requestAnimationFrame(tick); }, [tick]);
  const go = useCallback((next: CanvasView, now = false) => {
    const { min: lo, max: hi, clamp: keep } = latest.current;
    let v = { ...next, k: Math.min(hi, Math.max(lo, next.k)) };
    if (keep) v = keep(v, size.current);
    goal.current = v;
    if (now) view.current = { ...v };
    redraw();
  }, [redraw]);
  const zoomAt = useCallback((factor: number, px?: number, py?: number, now = false) => {
    const g = goal.current, { min: lo, max: hi } = latest.current, cx = px ?? size.current.w / 2, cy = py ?? size.current.h / 2;
    const k = Math.min(hi, Math.max(lo, g.k * factor));
    go({ k, x: cx - (cx - g.x) * (k / g.k), y: cy - (cy - g.y) * (k / g.k) }, now);
  }, [go]);

  useEffect(() => {
    const c = node;
    if (!c) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => { still.current = media.matches || document.documentElement.matches('[data-ls-still],[data-reduced-motion="true"],[data-page-transition="none"]'); };
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributeFilter: ["data-ls-still", "data-reduced-motion", "data-page-transition"] });
    media.addEventListener("change", sync);
    sync();
    const fit = () => {
      const box = c.getBoundingClientRect(), ratio = Math.min(2, window.devicePixelRatio || 1);
      if (!box.width || !box.height) return;
      const w = Math.round(box.width), h = Math.round(box.height), old = size.current;
      c.width = Math.round(w * ratio); c.height = Math.round(h * ratio);
      size.current = { w, h };
      if (old.w) { const g = goal.current; go({ ...g, x: g.x + (w - old.w) / 2, y: g.y + (h - old.h) / 2 }, true); }
      setReady(true); redraw();
    };
    const resize = new ResizeObserver(fit), seen = new IntersectionObserver(([e]) => { onScreen.current = e.isIntersecting; if (e.isIntersecting) redraw(); });
    resize.observe(c); seen.observe(c); fit();
    const wheel = (e: WheelEvent) => { if (latest.current.turns === "ctrl" && !e.ctrlKey && !e.metaKey) return; const { turns: t, min: lo, max: hi } = latest.current, k = goal.current.k; if (t === "play" && !e.ctrlKey && (e.deltaY > 0 ? k <= lo * 1.001 : k >= hi * 0.999)) return; e.preventDefault(); const b = c.getBoundingClientRect(); zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016) * (e.deltaMode ? 16 : 1)), e.clientX - b.left, e.clientY - b.top); };
    c.addEventListener("wheel", wheel, { passive: false });
    return () => { observer.disconnect(); media.removeEventListener("change", sync); resize.disconnect(); seen.disconnect(); c.removeEventListener("wheel", wheel); cancelAnimationFrame(frame.current); frame.current = 0; };
  }, [node, go, redraw, zoomAt]);
  useEffect(() => { redraw(); });

  const points = useRef(new Map<number, { x: number; y: number }>()), moved = useRef(false), from = useRef({ x: 0, y: 0 });
  const handlers = {
    onPointerDown: (e: React.PointerEvent) => { if (e.button !== 0) return; points.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (points.current.size === 1) { moved.current = false; from.current = { x: e.clientX, y: e.clientY }; pace.current = { x: 0, y: 0, t: e.timeStamp }; if (glide) go({ ...view.current }, true); } },
    onPointerMove: (e: React.PointerEvent) => {
      const old = points.current.get(e.pointerId);
      if (!old) return;
      if (!moved.current) { if (points.current.size === 1 && Math.hypot(e.clientX - from.current.x, e.clientY - from.current.y) < 4) return; moved.current = true; canvas.current?.setPointerCapture(e.pointerId); }
      const before = [...points.current.values()];
      points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const after = [...points.current.values()], g = goal.current;
      if (after.length === 1) { const p = pace.current, d = Math.max(1, e.timeStamp - p.t), m = Math.min(1, d / 40); pace.current = { x: p.x + ((e.clientX - old.x) / d - p.x) * m, y: p.y + ((e.clientY - old.y) / d - p.y) * m, t: e.timeStamp }; go({ ...g, x: g.x + e.clientX - old.x, y: g.y + e.clientY - old.y }, true); return; }
      const mid = (p: { x: number; y: number }[]) => ({ x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 }), gap = (p: { x: number; y: number }[]) => Math.max(20, Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y));
      const a = mid(before), b = mid(after), box = canvas.current!.getBoundingClientRect();
      go({ ...g, x: g.x + b.x - a.x, y: g.y + b.y - a.y }, true);
      zoomAt(gap(after) / gap(before), b.x - box.left, b.y - box.top, true);
    },
    onPointerUp: (e: React.PointerEvent) => { const had = points.current.delete(e.pointerId), p = pace.current; if (glide && had && moved.current && !points.current.size && !still.current && e.timeStamp - p.t < 60 && Math.hypot(p.x, p.y) > 0.25) { const g = goal.current; go({ ...g, x: g.x + p.x * 170, y: g.y + p.y * 170 }); } },
    onPointerCancel: (e: React.PointerEvent) => { points.current.delete(e.pointerId); },
    onKeyDown: (e: React.KeyboardEvent) => {
      const g = goal.current, step = 60, by: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
      if (by[e.key]) { e.preventDefault(); go({ ...g, x: g.x + by[e.key][0], y: g.y + by[e.key][1] }); }
      else if (e.key === "+" || e.key === "=") zoomAt(1.3); else if (e.key === "-") zoomAt(1 / 1.3);
    },
  };
  return { canvas, attach, view, size, go, zoomAt, redraw, handlers, ready, wasDrag: () => moved.current };
}

/** Full screen where the browser allows it, and a page-filling view where it does not. */
export function useFullscreen() {
  const box = useRef<HTMLDivElement>(null), [full, setFull] = useState(false);
  useEffect(() => {
    const sync = () => { if (!document.fullscreenElement) setFull(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setFull(false); };
    document.addEventListener("fullscreenchange", sync); window.addEventListener("keydown", esc);
    return () => { document.removeEventListener("fullscreenchange", sync); window.removeEventListener("keydown", esc); };
  }, []);
  const toggle = async () => {
    if (full) { setFull(false); if (document.fullscreenElement) await document.exitFullscreen().catch(() => {}); return; }
    setFull(true);
    await box.current?.requestFullscreen?.().catch(() => {});
  };
  return { box, full, toggle };
}
