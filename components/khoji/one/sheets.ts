"use client";

import { paintRivers, type Rivers } from "@/components/khoji/preview/atlas-ground";
import type { CanvasView } from "@/components/khoji/preview/use-canvas-view";
import { BOTTOM, TOP, WORLD_WIDTH } from "@/lib/khoji-design/atlas";
import { type Ground, type Land, type Look, paintGround, paintRealmNames, seaOf } from "./realm-ground";

type Size = { w: number; h: number };
type Sheet = { c: HTMLCanvasElement; /** The names lie on a sheet of their own: they fade while the map comes closer, and never swell. */ t: HTMLCanvasElement | null; x: number; y: number; k: number; w: number; h: number; names: number[][] };
export type What = { land: Land; ground: Ground | null; flow: Rivers; look: Look };
const PIXELS = 6e6, REST = 130;

/**
 * The coloured land as ready-made pictures. Drawing every border takes many milliseconds, so it is done once, on a sheet
 * that is larger than the view. While the map moves, only the sheet moves. When it rests, a sharp one takes its place.
 */
export class Sheets {
  private now: Sheet | null = null; private was: Sheet | null = null; private world: Sheet | null = null; private spare: HTMLCanvasElement[] = [];
  private what: What | null = null; private worldOf: What | null = null; private fadeFrom = 0; private fadeFor = 0; private seen = { x: 0, y: 0, k: 0 }; private movedAt = -1e9; private madeAt = -1e9; private timer = 0; private quiet = 0;
  /** For tests: how many sheets were drawn. */ made = 0;
  constructor(private readonly again: () => void) {}
  stop() { window.clearTimeout(this.timer); window.clearTimeout(this.quiet); this.now = this.was = this.world = null; this.spare = []; }

  /** Draws the ground for this view. Says whether the map is at rest, and where names of realms stand. */
  paint(ctx: CanvasRenderingContext2D, v: CanvasView, s: Size, time: number, what: What, still: boolean, around: () => { taken: number[][]; dots: number[][] }): { rest: boolean; names: number[][] } {
    if (v.x !== this.seen.x || v.y !== this.seen.y || v.k !== this.seen.k) { this.seen = { ...v }; this.movedAt = this.now ? time : -1e9; }
    const rest = time - this.movedAt >= REST, fresh = !this.now || !this.what || this.what.land !== what.land || this.what.ground !== what.ground || this.what.flow !== what.flow || this.what.look.dark !== what.look.dark || this.what.look.on !== what.look.on || this.what.look.font !== what.look.font || this.what.look.stamp !== what.look.stamp;
    const f = this.now ? v.k / this.now.k : 1, covers = this.now ? this.covers(this.now, v, s) : false, poor = f > 3.2 || f < 0.34 || (!covers && this.away(this.now, v, s));
    if (fresh || (rest && (!covers || poor || Math.abs(f - 1) > 0.001)) || (!rest && poor && time - this.madeAt > 260)) {
      const newYear = Boolean(this.what?.ground && what.ground && this.what.ground.list !== what.ground.list && this.what.ground.list.length); if (this.was) this.free(this.was); this.was = still || !this.now ? null : this.now; if (this.now && !this.was) this.free(this.now);
      this.now = this.make(v, s, ctx.getTransform().a, what, around()); this.what = what; this.madeAt = time; this.fadeFrom = time; this.fadeFor = newYear ? 460 : 150; this.ahead(what);
    }
    const n = this.now!; ctx.fillStyle = seaOf(what.look.dark); ctx.fillRect(0, 0, s.w, s.h);
    if (!this.covers(n, v, s)) { if (!this.world || !this.same(what)) { this.world = this.whole(what); this.worldOf = what; } this.put(ctx, this.world, v); }
    const t = this.was ? Math.min(1, Math.max(0, (time - this.fadeFrom) / this.fadeFor)) : 1; if (this.was && t < 1) { this.put(ctx, this.was, v); ctx.globalAlpha = t; } this.put(ctx, n, v); const say = (q: Sheet, a: number) => { const w = a * Math.min(1, Math.max(0, 1.25 - Math.abs(Math.log2(v.k / q.k)) * 3.2)); if (q.t && w > 0.02) { ctx.globalAlpha = w; this.put(ctx, q, v, q.t); } }; if (this.was && t < 1) say(this.was, 1 - t); say(n, t); ctx.globalAlpha = 1;
    if (this.was) { if (t >= 1) { this.free(this.was); this.was = null; } else this.again(); }
    window.clearTimeout(this.timer); if (!rest) this.timer = window.setTimeout(this.again, REST + 10);
    const g = v.k / n.k, dx = v.x - n.x * g, dy = v.y - n.y * g; return { rest, names: n.names.map((b) => [b[0] * g + dx, b[1] * g + dy, b[2] * g + dx, b[3] * g + dy]) };
  }
  private same(w: What) { const o = this.worldOf; return Boolean(o && o.land === w.land && o.ground === w.ground && o.look.dark === w.look.dark); }
  private covers(n: Sheet, v: CanvasView, s: Size) { const g = v.k / n.k, x = v.x - n.x * g, y = v.y - n.y * g; return x <= 1 && y <= 1 && x + n.w * g >= s.w - 1 && y + n.h * g >= s.h - 1; }
  /** The sheet has left so much of the view that the small world below would show in most of it. */
  private away(n: Sheet | null, v: CanvasView, s: Size) { if (!n) return true; const g = v.k / n.k, x = v.x - n.x * g, y = v.y - n.y * g, a = Math.max(0, Math.min(s.w, x + n.w * g) - Math.max(0, x)), b = Math.max(0, Math.min(s.h, y + n.h * g) - Math.max(0, y)); return a * b < s.w * s.h * 0.55; }
  /** The small world is drawn in a quiet moment, so that it is there when the map is pulled away quickly. */
  private ahead(what: What) { window.clearTimeout(this.quiet); this.quiet = window.setTimeout(() => { if (!this.same(what) && this.what === what) { this.world = this.whole(what); this.worldOf = what; } }, 700); }
  private free(n: Sheet) { this.spare.push(n.c); if (n.t) this.spare.push(n.t); }
  private put(ctx: CanvasRenderingContext2D, n: Sheet, v: CanvasView, c = n.c) { const g = v.k / n.k; ctx.drawImage(c, v.x - n.x * g, v.y - n.y * g, n.w * g, n.h * g); }
  private canvas(w: number, h: number) { const c = this.spare.pop() ?? document.createElement("canvas"); if (this.spare.length > 2) this.spare.length = 2; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return c; }
  private make(v: CanvasView, s: Size, ratio: number, what: What, a: { taken: number[][]; dots: number[][] }): Sheet {
    this.made += 1; const room = Math.sqrt(PIXELS / Math.max(1, s.w * s.h * ratio * ratio)), over = Math.max(0.02, Math.min(s.w < 700 ? 0.7 : 0.35, (room - 1) / 2)), mx = Math.round(s.w * over), my = Math.round(s.h * over), w = s.w + 2 * mx, h = s.h + 2 * my, c = this.canvas(Math.round(w * ratio), Math.round(h * ratio)), ctx = c.getContext("2d")!, at = { x: v.x + mx, y: v.y + my, k: v.k }, shift = (l: number[][]) => l.map((b) => [b[0] + mx, b[1] + my, b[2] + mx, b[3] + my]);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0); paintGround(ctx, at, { w, h }, what.land, what.ground, what.look); if (what.flow.length) paintRivers(ctx, at, { w, h }, what.flow, what.look.dark ? "#51709c" : "#7fa3cc", 0.6);
    const t = this.canvas(c.width, c.height), tx = t.getContext("2d")!; tx.setTransform(1, 0, 0, 1, 0, 0); tx.clearRect(0, 0, t.width, t.height); tx.setTransform(ratio, 0, 0, ratio, 0, 0); const taken = shift(a.taken), had = taken.length; paintRealmNames(tx, at, { w, h }, what.ground, what.look, taken, shift(a.dots)); return { c, t, ...at, w, h, names: taken.slice(had) };
  }
  /** The whole world, small. It lies below, so that no empty edge ever shows. */
  private whole(what: What): Sheet { const k = 1.8, w = WORLD_WIDTH * k, h = (BOTTOM - TOP) * k, c = this.world?.c ?? document.createElement("canvas"); c.width = Math.round(w); c.height = Math.round(h); const ctx = c.getContext("2d")!, at = { x: 0, y: 0, k }; paintGround(ctx, at, { w, h }, what.land, what.ground, { ...what.look, on: null }); return { c, t: null, ...at, w, h, names: [] }; }
}
