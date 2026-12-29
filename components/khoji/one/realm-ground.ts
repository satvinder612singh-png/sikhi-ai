"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import worldLandData from "world-atlas/land-110m.json"; // physical land only: no modern borders
import { landPieces, type LandPiece } from "@/components/khoji/preview/atlas-ground";
import type { CanvasView } from "@/components/khoji/preview/use-canvas-view";
import { project, TOP } from "@/lib/khoji-design/atlas";
import { EMBLEMS, emblemOf, pictureOf } from "@/lib/khoji-map/emblems";
import { type Book, fineness, hearts, holdersIn, outline, traceRing, readBook, readRealms, type Realm, say, tone } from "@/lib/khoji-map/realms";

type Size = { w: number; h: number };
export type Land = { far: LandPiece[]; near: LandPiece[] | null };
let coarse: LandPiece[] | null = null, fine: LandPiece[] | null = null, asked: Promise<void> | null = null;
/** The coastline: at once in a simple form, then in a finer one for closer views. */
export function useLand(): Land | null {
  const [l, set] = useState<Land | null>(null);
  useEffect(() => { let live = true; coarse ??= landPieces(worldLandData); set({ far: coarse, near: fine }); if (!fine) (asked ??= import("world-atlas/land-50m.json").then((m) => { fine = landPieces(m.default ?? m); })).then(() => { if (live) set({ far: coarse!, near: fine }); }).catch(() => { asked = null; }); return () => { live = false; }; }, []);
  return l;
}
/** Emblems as pictures. Each is made once and used by every map. */
const pictures = new Map<number, HTMLImageElement>();
const picture = (name: string, y: number, ready: () => void) => { const e = emblemOf(name, y); if (!e) return null; const i = EMBLEMS.indexOf(e); let p = pictures.get(i); if (!p) { p = new Image(); p.src = pictureOf(e); pictures.set(i, p); } if (p.complete && p.naturalWidth) return p; p.addEventListener("load", ready, { once: true }); return null; };

export type Ground = { year: number; list: Realm[]; book: Book | null; state: "wait" | "ready" | "fail" };
/** Who held what in a year. The last map stays until the next one has come. */
export function useRealms(year: number | null): Ground | null {
  const [g, set] = useState<Ground | null>(null), last = useRef(0);
  useEffect(() => { if (year === null) { set(null); return; } const n = ++last.current; Promise.all([readRealms(year), readBook()]).then(([l, book]) => { if (n === last.current) set({ year, list: holdersIn(l, year), book, state: "ready" }); }).catch(() => { if (n === last.current) set((o) => ({ year, list: o?.list ?? [], book: o?.book ?? null, state: "fail" })); }); }, [year]);
  // The next quarter of a century is fetched before it is needed.
  useEffect(() => { if (year !== null && year % 25 > 14) void readRealms(year + 25).catch(() => {}); }, [year]);
  return year === null ? null : g ?? { year, list: [], book: null, state: "wait" };
}

const SEAS: [string, number, number, number][] = [["Atlantic Ocean", 30, -42, 1], ["Atlantic Ocean", -22, -14, 1], ["Pacific Ocean", 8, 148, 1], ["Pacific Ocean", 4, -112, 1], ["Indian Ocean", -16, 78, 1], ["Arabian Sea", 15, 64, 2], ["Bay of Bengal", 14, 88, 2], ["Mediterranean Sea", 34.6, 18.5, 3], ["Black Sea", 43.3, 34.5, 4], ["Caspian Sea", 41.6, 50.6, 4], ["North Sea", 56.3, 3, 4], ["Baltic Sea", 57.3, 19.6, 5], ["Red Sea", 20.6, 38.4, 4], ["Persian Gulf", 27, 51.2, 5], ["South China Sea", 13, 113.5, 3], ["Southern Ocean", -52, 60, 1]];
export type Look = { dark: boolean; font: string; on?: string | null; /** Changes when an emblem has loaded. */ stamp?: number; ready: () => void };
const flat = (lat: number, lon: number) => { const [x, y] = project(lon, lat); return [x, y - TOP] as const; };
const spread = (ctx: CanvasRenderingContext2D, v: string) => { (ctx as unknown as { letterSpacing: string }).letterSpacing = v; };

/** Sea, land and the colours of the powers, like a page in a school atlas. It fills the whole canvas. */
export function paintGround(ctx: CanvasRenderingContext2D, v: CanvasView, { w, h }: Size, land: Land, g: Ground | null, o: Look) {
  const d = ctx.getTransform(), px = v.k * d.a, e = fineness(px), inView = (b: readonly number[]) => b[2] * v.k + v.x > -4 && b[0] * v.k + v.x < w + 4 && b[3] * v.k + v.y > -4 && b[1] * v.k + v.y < h + 4, color = (r: Realm) => tone(g?.book?.names[r.name]?.[0] ?? "#d9d2c5", o.dark);
  const seen = (g?.list ?? []).filter((r) => inView(r.box) && (r.size * px * px > 0.6)), coast = (v.k > 2.4 && land.near ? land.near : land.far).filter((p) => inView(p.box) && (p.box[2] - p.box[0] + p.box[3] - p.box[1]) * px > 1.2).map((p) => { let l = p.paths.get(e); if (!l) { l = new Path2D(); for (const r of p.rings) traceRing(l, r, e); p.paths.set(e, l); } return l; });
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height); ctx.setTransform(d); ctx.transform(v.k, 0, 0, v.k, v.x, v.y); ctx.lineJoin = "round";
  ctx.fillStyle = o.dark ? "#2b2d36" : "#f5eee0"; for (const p of coast) ctx.fill(p, "evenodd");
  // From here colour falls on land alone. This is much quicker than cutting every shape along the coast.
  ctx.globalCompositeOperation = "source-atop"; const paths = seen.map((r) => outline(r, px));
  // The colour goes a little over its own edge, so that no thin gap is left at a coast that two sources draw differently.
  ctx.lineWidth = Math.min(0.5, 2.2 / v.k); seen.forEach((r, i) => { ctx.strokeStyle = color(r); ctx.stroke(paths[i]); }); seen.forEach((r, i) => { ctx.fillStyle = color(r); ctx.fill(paths[i], "evenodd"); });
  ctx.strokeStyle = o.dark ? "rgba(214,220,240,.42)" : "rgba(92,78,98,.62)"; ctx.lineWidth = 0.9 / v.k; for (const p of paths) ctx.stroke(p);
  const on = o.on ? seen.findIndex((r) => r.name === o.on) : -1; if (on >= 0) { ctx.strokeStyle = o.dark ? "#ffffff" : "#14183f"; ctx.lineWidth = 2.6 / v.k; ctx.stroke(paths[on]); }
  ctx.globalCompositeOperation = "source-over"; ctx.strokeStyle = o.dark ? "#51709c" : "#7fa3cc"; ctx.lineWidth = 0.9 / v.k; for (const p of coast) ctx.stroke(p);
  ctx.globalCompositeOperation = "destination-over"; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = seaOf(o.dark); ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); ctx.restore(); ctx.setTransform(d);
}
export const seaOf = (dark: boolean) => (dark ? "#142238" : "#cbdef3");

/** Names in wide capitals, each inside its own land, with its emblem when there is room. Returns what it covers. */
export function paintRealmNames(ctx: CanvasRenderingContext2D, v: CanvasView, { w, h }: Size, g: Ground | null, o: Look, taken: number[][] = [], dots: number[][] = []): number[][] {
  const ink = o.dark ? "#eef1fb" : "#3a3346", halo = o.dark ? "rgba(12,16,30,.55)" : "rgba(255,255,255,.55)", free = (b: number[]) => b[0] > 2 && b[2] < w - 2 && b[1] > 2 && b[3] < h - 2 && !taken.some((t) => b[0] < t[2] + 4 && b[2] + 4 > t[0] && b[1] < t[3] + 2 && b[3] + 2 > t[1]); ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round"; const told = new Set<string>();
  for (const r of g?.list ?? []) {
    const t = say(r.name).toUpperCase(); if (told.has(t) || r.size * v.k * v.k < 500 || r.box[2] * v.k + v.x < 0 || r.box[0] * v.k + v.x > w || r.box[3] * v.k + v.y < 0 || r.box[1] * v.k + v.y > h) continue;
    // Several spots are tried: the roomiest one with the fewest places under the name wins.
    let pick: { cost: number; put: () => void } | null = null;
    for (const [hx, hy, hw, hh] of hearts(r)) { const x = hx * v.k + v.x, y = hy * v.k + v.y, rw = hw * v.k, rh = hh * v.k; if (rw < 26 || x < 0 || x > w || y < 0 || y > h) continue;
    const words = t.split(" "), ways = [[t], ...(words.length > 1 ? words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]) : [])]; let best: { l: string[]; f: number; tw: number } | null = null;
    for (const l of ways) { ctx.font = `600 20px ${o.font}`; spread(ctx, "2.4px"); const tw = Math.max(...l.map((s) => ctx.measureText(s).width)), f = Math.min(24, 13 + Math.sqrt(r.size) * v.k * 0.035, (rw * 1.04 * 20) / tw, (rh * 0.95) / (l.length * 1.1)); if (!best || f > best.f + 0.6) best = { l, f, tw: (tw * f) / 20 }; }
    if (!best || best.f < 9.6) continue; const { l, f, tw } = best, th = l.length * f * 1.08, pic = f > 10.5 ? picture(r.name, g!.year, o.ready) : null, ph = pic ? Math.min(46, f * 2.3) : 0, room = pic && rh > th + ph + 6, all = th + (room ? ph + 4 : 0), b = [x - tw / 2, y - all / 2, x + tw / 2, y + all / 2]; if (!free(b)) continue;
    const under = dots.filter((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]).length, cost = under * 5 - f - (room ? 14 : 0); if (pick && pick.cost <= cost) continue;
    pick = { cost, put: () => { taken.push(b); told.add(t); let ty = b[1]; if (pic && room) { ctx.drawImage(pic, x - (ph * 44) / 56 / 2, ty, (ph * 44) / 56, ph); ty += ph + 4; }
    ctx.font = `600 ${f}px ${o.font}`; spread(ctx, `${f * 0.12}px`); l.forEach((s, i) => { const ly = ty + (i + 0.54) * f * 1.08; ctx.lineWidth = 3; ctx.strokeStyle = halo; ctx.strokeText(s, x, ly); ctx.fillStyle = ink; ctx.fillText(s, x, ly); }); } }; }
    pick?.put();
  }
  ctx.fillStyle = o.dark ? "#86a6d2" : "#5e83b1"; spread(ctx, "1.5px");
  for (const [name, lat, lon, from] of SEAS) { if (v.k < from * 0.55) continue; const [fx, fy] = flat(lat, lon), x = fx * v.k + v.x, y = fy * v.k + v.y, f = Math.min(19, 10.5 + v.k * 0.55), l = name.split(" "); ctx.font = `italic 500 ${f}px ${o.font}`; const tw = Math.max(...l.map((s) => ctx.measureText(s).width)), b = [x - tw / 2, y - (l.length * f) / 2, x + tw / 2, y + (l.length * f) / 2]; if (!free(b)) continue; taken.push(b); l.forEach((s, i) => ctx.fillText(s, x, b[1] + (i + 0.5) * f)); }
  spread(ctx, "0px"); ctx.restore(); return taken;
}

/** A scale that is right for the middle of the picture. */
export function paintScale(ctx: CanvasRenderingContext2D, v: CanvasView, { h }: Size, lat: number, o: Look) {
  const perKm = (1000 / 360 / (111.32 * Math.cos((lat * Math.PI) / 180))) * v.k, km = [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((n) => n * perKm > 56) ?? 5000, len = km * perKm, x = 16, y = h - 34; if (len > 230) return; ctx.save(); ctx.strokeStyle = ctx.fillStyle = o.dark ? "#c9d3ea" : "#4c4659"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x, y); ctx.lineTo(x + len, y); ctx.lineTo(x + len, y - 5); ctx.moveTo(x + len / 2, y - 3); ctx.lineTo(x + len / 2, y); ctx.stroke(); ctx.font = '500 11px Inter, "Segoe UI", sans-serif'; ctx.textBaseline = "bottom"; ctx.fillText(`${km} km`, x + 4, y - 5); ctx.restore();
}

/** When the year changes, the old map melts into the new one. Returns how far that has gone, from 0 to 1. */
export function useMelt(g: Ground | null, still: boolean, again: () => void): React.RefObject<{ was: Ground | null; t: number }> {
  const at = useRef<{ was: Ground | null; t: number }>({ was: null, t: 1 }), now = useRef<Ground | null>(null), redo = useRef(again); redo.current = again;
  useEffect(() => { const was = now.current; now.current = g; if (!g || !was || was.list === g.list || still || !was.list.length) { at.current = { was: null, t: 1 }; redo.current(); return; } const t0 = performance.now(); let id = 0; const step = (t: number) => { const p = Math.min(1, (t - t0) / 520); at.current = p < 1 ? { was, t: p } : { was: null, t: 1 }; redo.current(); if (p < 1) id = requestAnimationFrame(step); }; at.current = { was, t: 0 }; id = requestAnimationFrame(step); return () => cancelAnimationFrame(id); }, [g, still]);
  return at;
}
let spare: HTMLCanvasElement | null = null;
/** The ground with that change in it. */
export function paintMelt(ctx: CanvasRenderingContext2D, v: CanvasView, s: Size, land: Land, g: Ground | null, m: { was: Ground | null; t: number }, o: Look) {
  if (!m.was || m.t >= 1) { paintGround(ctx, v, s, land, g, o); return; }
  paintGround(ctx, v, s, land, m.was, o); spare ??= document.createElement("canvas"); const c = ctx.canvas; if (spare.width !== c.width || spare.height !== c.height) { spare.width = c.width; spare.height = c.height; } const x = spare.getContext("2d"); if (!x) return; x.setTransform(ctx.getTransform()); paintGround(x, v, s, land, g, o); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = m.t; ctx.drawImage(spare, 0, 0); ctx.restore();
}
/** The letters of the site's headings, for names on a map. */
export function useSerif(): string { return useMemo(() => (typeof document === "undefined" ? "Georgia, serif" : `${getComputedStyle(document.documentElement).getPropertyValue("--font-serif").trim() || "Georgia"}, Georgia, serif`), []); }
