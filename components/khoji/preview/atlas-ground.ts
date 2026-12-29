import * as topojson from "topojson-client";
import { BOTTOM, project, TOP, unproject, WORLD_WIDTH } from "@/lib/khoji-design/atlas";
import { GROUND_NAMES, PICTURES, type MapLook, type MapType } from "@/lib/khoji-design/atlas-map";
import { alpha } from "@/lib/khoji-design/settings";
import type { CanvasView } from "@/components/khoji/preview/use-canvas-view";
import type { HistoricalPolityZone } from "@/lib/knowledge/schema";

type Size = { w: number; h: number };
const MASK_W = 4096;
export type LandMask = { data: Uint8Array; w: number; h: number };

/** Every coastline ring on the flat map, once for each edge that it crosses. */
function landRings(topo: unknown): [number, number][][][] {
  const t = topo as Parameters<typeof topojson.feature>[0] & { objects: { land: Parameters<typeof topojson.feature>[1] } }, geo = topojson.feature(t, t.objects.land) as unknown as { features?: { geometry: GeoJSON.Geometry }[]; geometry?: GeoJSON.Geometry }, out: [number, number][][][] = [];
  for (const g of geo.features?.map((f) => f.geometry) ?? [geo.geometry!]) for (const poly of g.type === "MultiPolygon" ? g.coordinates : g.type === "Polygon" ? [g.coordinates] : []) {
    // Land that crosses the 180th meridian is followed without the jump, then drawn on both edges of the map.
    const rings = poly.map((ring) => { let turn = 0, last = ring[0][0]; return ring.map(([lon, lat]) => { if (lon - last > 180) turn -= 360; else if (last - lon > 180) turn += 360; last = lon; return project(lon + turn, lat); }); });
    const xs = rings[0].map((p) => p[0]); for (const shift of [0, ...(Math.min(...xs) < 0 ? [WORLD_WIDTH] : []), ...(Math.max(...xs) > WORLD_WIDTH ? [-WORLD_WIDTH] : [])]) out.push(rings.map((r) => r.map(([x, y]) => [x + shift, y - TOP])));
  }
  return out;
}
export type LandPiece = { rings: Float64Array[]; box: [number, number, number, number]; paths: Map<number, Path2D> };
/** Land in pieces, for a map with filled land: only the pieces in view have to be drawn. */
export function landPieces(topo: unknown): LandPiece[] { return landRings(topo).map((rings) => { const box: LandPiece["box"] = [1e9, 1e9, -1e9, -1e9]; return { box, paths: new Map(), rings: rings.map((r) => { const f = new Float64Array(r.length * 2); r.forEach(([x, y], i) => { f[i * 2] = x; f[i * 2 + 1] = y; box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }); return f; }) }; }); }

/** Land as a picture that can be asked “is there land here?”, so the dots always follow real coastlines. */
export function landMask(topo: unknown): LandMask | null {
  const h = Math.ceil((MASK_W / WORLD_WIDTH) * (BOTTOM - TOP)), c = document.createElement("canvas"); c.width = MASK_W; c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const s = MASK_W / WORLD_WIDTH;
  ctx.fillStyle = "#fff";
  for (const rings of landRings(topo)) { ctx.beginPath(); for (const ring of rings) ring.forEach(([x, y], i) => { if (i) ctx.lineTo(x * s, y * s); else ctx.moveTo(x * s, y * s); }); ctx.fill("evenodd"); }
  const px = ctx.getImageData(0, 0, MASK_W, h).data, data = new Uint8Array(MASK_W * h);
  for (let i = 0; i < data.length; i += 1) data[i] = px[i * 4 + 3] > 127 ? 1 : 0;
  return { data, w: MASK_W, h };
}
const inside = (lon: number, lat: number, ring: [number, number][]) => { let on = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) { const [yi, xi] = ring[i], [yj, xj] = ring[j]; if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) on = !on; } return on; };

/** The dotted map. The grid is fixed to the ground, so dots travel with the map and do not shimmer. */
export function paintDots(ctx: CanvasRenderingContext2D, v: CanvasView, { w, h }: Size, mask: LandMask, o: { density: number; dot: number; land: string; regions: HistoricalPolityZone[]; dark: boolean }) {
  const step = Math.max(3.2, Math.min(8.5, 4.6 * Math.pow(v.k, 0.16))) / o.density, r = Math.max(0.55, step * 0.29 * o.dot), s = mask.w / WORLD_WIDTH;
  const unit = step / v.k, x0 = Math.floor(-v.x / v.k / unit), x1 = Math.ceil((w - v.x) / v.k / unit), y0 = Math.floor(-v.y / v.k / unit), y1 = Math.ceil((h - v.y) / v.k / unit);
  const groups = new Map<string, [number, number][]>();
  for (let gy = y0; gy <= y1; gy += 1) for (let gx = x0; gx <= x1; gx += 1) {
    const wx = (gx + (gy & 1 ? 0.5 : 0)) * unit, wy = gy * unit, mx = Math.round(wx * s), my = Math.round(wy * s);
    if (mx < 0 || mx >= mask.w || my < 0 || my >= mask.h || !mask.data[my * mask.w + mx]) continue;
    let fill = o.land;
    if (o.regions.length) { const [lon, lat] = unproject(wx, wy + TOP), z = o.regions.find((p) => inside(lon, lat, p.polygon)); if (z) fill = o.dark ? z.colorDark : z.colorLight; }
    (groups.get(fill) ?? groups.set(fill, []).get(fill)!).push([v.x + wx * v.k, v.y + wy * v.k]);
  }
  for (const [fill, dots] of groups) { ctx.fillStyle = fill; ctx.beginPath(); for (const [x, y] of dots) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); } ctx.fill(); }
}

/** Loads the pictures of one kind of map, and calls back as each arrives. The close-up waits until it is needed. */
export class LandPictures {
  private kept = new Map<string, HTMLImageElement>();
  constructor(private ready: () => void) {}
  get(type: MapType, file: string): HTMLImageElement | null {
    const key = `${type}-${file}`;
    let img = this.kept.get(key);
    if (!img) { img = new Image(); img.decoding = "async"; img.onload = this.ready; img.src = `/khoji-map/${key}.webp`; this.kept.set(key, img); }
    return img.complete && img.naturalWidth ? img : null;
  }
}

/** Coloured land. The world picture lies under a sharper one of South Asia, which fades in as you come closer. */
export function paintPictures(ctx: CanvasRenderingContext2D, v: CanvasView, { w, h }: Size, type: MapType, pictures: LandPictures, sea: string): boolean {
  let done = false;
  ctx.fillStyle = sea; ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  for (const p of PICTURES) {
    if (v.k < p.from) continue;
    const img = pictures.get(type, p.file);
    if (!img) continue;
    const x = v.x + p.x * v.k, y = v.y + p.y * v.k, dw = p.w * v.k, dh = p.h * v.k, left = Math.max(0, x), top = Math.max(0, y), right = Math.min(w, x + dw), bottom = Math.min(h, y + dh);
    if (right <= left || bottom <= top) continue;
    const sx = img.naturalWidth / dw, sy = img.naturalHeight / dh;
    ctx.globalAlpha = p.from ? Math.min(1, (v.k - p.from) / 0.7) : 1;
    ctx.drawImage(img, (left - x) * sx, (top - y) * sy, (right - left) * sx, (bottom - top) * sy, left, top, right - left, bottom - top);
    done = true;
    // Beyond the picture’s top and bottom there is open sea; the edge melts into it.
    if (!p.from && (y > 0 || y + dh < h)) { ctx.globalAlpha = 1; const band = dh * 0.09; for (const [edge, dir] of [[y, 1], [y + dh, -1]] as const) { const g = ctx.createLinearGradient(0, edge, 0, edge + band * dir); g.addColorStop(0, sea); g.addColorStop(1, alpha(sea, 0)); ctx.fillStyle = g; ctx.fillRect(0, Math.min(edge, edge + band * dir) - 1, w, band + 2); } }
  }
  ctx.globalAlpha = 1;
  return done;
}

export type Rivers = { rank: number; path: Path2D; box: [number, number, number, number] }[];
export const readRivers = (rows: [number, number[]][]): Rivers => rows.map(([rank, c]) => {
  const path = new Path2D(), box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < c.length; i += 2) { const [x, py] = project(c[i], c[i + 1]), y = py - TOP; if (i) path.lineTo(x, y); else path.moveTo(x, y); box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
  return { rank, path, box };
});
export function paintRivers(ctx: CanvasRenderingContext2D, v: CanvasView, { w, h }: Size, rivers: Rivers, tint: string, thin = 1) {
  if (v.k < 3.5) return;
  const most = v.k < 6 ? 4 : v.k < 11 ? 6 : 9, x0 = -v.x / v.k, y0 = -v.y / v.k, x1 = (w - v.x) / v.k, y1 = (h - v.y) / v.k;
  ctx.save(); ctx.translate(v.x, v.y); ctx.scale(v.k, v.k); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = tint; ctx.globalAlpha = Math.min(0.85, (v.k - 3.5) / 3);
  for (const r of rivers) { if (r.rank > most || r.box[0] > x1 || r.box[2] < x0 || r.box[1] > y1 || r.box[3] < y0) continue; ctx.lineWidth = Math.max(0.7, (r.rank <= 3 ? 2 : r.rank <= 6 ? 1.6 : 1.2) * Math.min(1.7, v.k ** 0.2) * thin) / v.k; ctx.stroke(r.path); }
  ctx.restore();
}

/** Seas, ranges and rivers, written the way an atlas writes them: spaced capitals for land, italics for water. */
export function paintNames(ctx: CanvasRenderingContext2D, v: CanvasView, { w, h }: Size, look: Pick<MapLook, "name" | "water" | "halo">) {
  ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
  for (const [name, lon, lat, kind, from, turn] of GROUND_NAMES) {
    if (v.k < from) continue;
    const [px, py] = project(lon, lat), x = v.x + px * v.k, y = v.y + (py - TOP) * v.k;
    if (x < 30 || x > w - 30 || y < 30 || y > h - 30) continue;
    const wet = kind === "sea" || kind === "river", size = kind === "river" ? 12.5 : Math.min(kind === "sea" ? 19 : 17, 11 + Math.log2(Math.max(1, v.k / Math.max(0.6, from))) * 2.4);
    ctx.save(); ctx.translate(x, y); if (turn) ctx.rotate((turn * Math.PI) / 180);
    ctx.font = `${wet ? "italic " : ""}${wet ? 500 : 600} ${size}px Georgia, "Times New Roman", serif`;
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = kind === "river" ? "0.5px" : wet ? "1.5px" : "2.5px";
    const shown = wet ? name : name.toUpperCase(), dy = kind === "river" ? -8 : 0;
    ctx.globalAlpha = Math.min(1, (v.k - from) / Math.max(0.2, from * 0.18) + 0.25) * (kind === "land" || kind === "range" ? 0.78 : 0.9);
    ctx.lineWidth = 2.6; ctx.strokeStyle = alpha(look.halo, wet ? 0.34 : 0.55); ctx.strokeText(shown, 0, dy); ctx.fillStyle = wet ? look.water : look.name; ctx.fillText(shown, 0, dy);
    ctx.restore();
  }
  ctx.restore();
}

/** Lands of the time as soft washes. They have no hard border, because the research gives none. */
export function paintRegions(ctx: CanvasRenderingContext2D, v: CanvasView, regions: HistoricalPolityZone[], dark: boolean, halo: string, picked: string | null) {
  for (const z of regions) {
    const pts = z.polygon.map(([lat, lon]) => { const [x, y] = project(lon, lat); return [v.x + x * v.k, v.y + (y - TOP) * v.k]; });
    const tint = dark ? z.colorDark : z.colorLight;
    // Corners are rounded off, so an approximate area does not look surveyed.
    ctx.beginPath();
    pts.forEach(([x, y], i) => { const [nx, ny] = pts[(i + 1) % pts.length], mx = (x + nx) / 2, my = (y + ny) / 2; if (i) ctx.quadraticCurveTo(x, y, mx, my); else ctx.moveTo(mx, my); });
    const [x, y] = pts[0], [nx, ny] = pts[1]; ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2); ctx.closePath();
    ctx.globalAlpha = picked === z.id ? 0.52 : 0.34; ctx.fillStyle = tint; ctx.fill();
    ctx.globalAlpha = 0.9; ctx.lineWidth = picked === z.id ? 3 : 1.5; ctx.strokeStyle = alpha(halo, 0.7); ctx.stroke(); ctx.globalAlpha = 1;
  }
}

/** The ruled edge of an old atlas sheet: black and white degrees, with latitude and longitude written along it. */
export function paintFrame(ctx: CanvasRenderingContext2D, v: CanvasView, { w, h }: Size, ink: string, halo: string) {
  const EDGE = 7, [lon0, lat0] = unproject(-v.x / v.k, TOP - v.y / v.k), [lon1, lat1] = unproject((w - v.x) / v.k, TOP + (h - v.y) / v.k);
  const step = [30, 20, 10, 5, 2, 1, 0.5].find((s) => (s / 360) * WORLD_WIDTH * v.k <= 130) ?? 0.5;
  ctx.fillStyle = alpha(halo, 0.94); ctx.fillRect(0, 0, w, EDGE); ctx.fillRect(0, h - EDGE, w, EDGE); ctx.fillRect(0, 0, EDGE, h); ctx.fillRect(w - EDGE, 0, EDGE, h);
  ctx.font = '600 11px "Segoe UI", system-ui, sans-serif'; ctx.lineJoin = "round"; ctx.lineWidth = 3; ctx.strokeStyle = alpha(halo, 0.85);
  const say = (d: number, a: string, b: string) => `${Math.abs(d)}°${d === 0 ? "" : ` ${d > 0 ? a : b}`}`;
  for (let d = Math.floor(lon0 / step) * step, n = Math.round(d / step); d <= lon1; d += step, n += 1) {
    if (d < -180 || d > 180) continue;
    const x = v.x + project(d, 0)[0] * v.k, x2 = v.x + project(Math.min(180, d + step), 0)[0] * v.k;
    if (n % 2) { ctx.fillStyle = ink; ctx.fillRect(x, 1.5, x2 - x, EDGE - 3); ctx.fillRect(x, h - EDGE + 1.5, x2 - x, EDGE - 3); }
    if (x > 60 && x < w - 40) { ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.strokeText(say(d, "E", "W"), x, EDGE + 4); ctx.fillStyle = ink; ctx.fillText(say(d, "E", "W"), x, EDGE + 4); }
  }
  for (let d = Math.floor(lat1 / step) * step, n = Math.round(d / step); d <= lat0; d += step, n += 1) {
    if (d < -80 || d > 85) continue;
    const y = v.y + (project(0, d)[1] - TOP) * v.k, y2 = v.y + (project(0, d + step)[1] - TOP) * v.k;
    if (n % 2) { ctx.fillStyle = ink; ctx.fillRect(1.5, y2, EDGE - 3, y - y2); ctx.fillRect(w - EDGE + 1.5, y2, EDGE - 3, y - y2); }
    if (y > 34 && y < h - 70) { ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.strokeText(say(d, "N", "S"), EDGE + 5, y); ctx.fillStyle = ink; ctx.fillText(say(d, "N", "S"), EDGE + 5, y); }
  }
  ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.strokeRect(EDGE + 0.5, EDGE + 0.5, w - EDGE * 2 - 1, h - EDGE * 2 - 1); ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
}
