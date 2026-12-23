"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type PanZoom = { x: number; y: number; k: number };
const MOVE = 4;

/**
 * Drag, pinch, Ctrl + wheel and keyboard movement for the graph and the map. A single finger still scrolls the page
 * up and down; two fingers move and zoom the picture.
 */
export function usePanZoom({ min, max, initial, clamp }: { min: number; max: number; initial: PanZoom; clamp?: (v: PanZoom, el: HTMLElement) => PanZoom }) {
  const ref = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<PanZoom>(initial);
  const points = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(false);
  const start = useRef({ x: 0, y: 0 });
  const limits = useRef({ min, max, clamp });
  limits.current = { min, max, clamp };

  const settle = useCallback((next: PanZoom) => {
    const { min: lo, max: hi, clamp: keep } = limits.current;
    const v = { ...next, k: Math.min(hi, Math.max(lo, next.k)) };
    return keep && ref.current ? keep(v, ref.current) : v;
  }, []);
  /** Zooms around a point in the box, measured from its top left corner. */
  const zoomAt = useCallback((factor: number, px?: number, py?: number) => {
    setView((v) => {
      const box = ref.current?.getBoundingClientRect();
      const cx = px ?? (box?.width ?? 0) / 2, cy = py ?? (box?.height ?? 0) / 2;
      const k = Math.min(limits.current.max, Math.max(limits.current.min, v.k * factor));
      return settle({ k, x: cx - (cx - v.x) * (k / v.k), y: cy - (cy - v.y) * (k / v.k) });
    });
  }, [settle]);
  const pan = useCallback((dx: number, dy: number) => setView((v) => settle({ ...v, x: v.x + dx, y: v.y + dy })), [settle]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const box = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0022 * (e.deltaMode ? 16 : 1)), e.clientX - box.left, e.clientY - box.top);
    };
    // Safari has no touch-action support for pinch, so stop its page zoom while two fingers are on the picture.
    const touch = (e: TouchEvent) => { if (e.touches.length > 1) e.preventDefault(); };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("touchmove", touch, { passive: false });
    return () => { el.removeEventListener("wheel", wheel); el.removeEventListener("touchmove", touch); };
  }, [zoomAt]);

  const handlers = {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (points.current.size === 1) { moved.current = false; start.current = { x: e.clientX, y: e.clientY }; }
    },
    onPointerMove: (e: React.PointerEvent) => {
      const old = points.current.get(e.pointerId);
      if (!old) return;
      const before = [...points.current.values()];
      if (!moved.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) < MOVE && before.length === 1) return;
      if (!moved.current) { moved.current = true; ref.current?.setPointerCapture?.(e.pointerId); }
      points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const after = [...points.current.values()];
      if (after.length === 1) { pan(e.clientX - old.x, e.clientY - old.y); return; }
      const box = ref.current!.getBoundingClientRect();
      const mid = (p: { x: number; y: number }[]) => ({ x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 });
      const gap = (p: { x: number; y: number }[]) => Math.max(20, Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y));
      const a = mid(before), b = mid(after);
      pan(b.x - a.x, b.y - a.y);
      zoomAt(gap(after) / gap(before), b.x - box.left, b.y - box.top);
    },
    onPointerUp: (e: React.PointerEvent) => { points.current.delete(e.pointerId); },
    onPointerCancel: (e: React.PointerEvent) => { points.current.delete(e.pointerId); },
    // Taking over a finger that started on a button makes that button report a loss; only the picture's own loss counts.
    onLostPointerCapture: (e: React.PointerEvent) => { if (e.target === e.currentTarget) points.current.delete(e.pointerId); },
    /** A drag that ends on a button must not also press it. */
    onClickCapture: (e: React.MouseEvent) => { if (moved.current && e.detail > 0) { e.preventDefault(); e.stopPropagation(); moved.current = false; } },
  };
  return { ref, view, setView: useCallback((v: PanZoom) => setView(settle(v)), [settle]), zoomAt, pan, handlers };
}
