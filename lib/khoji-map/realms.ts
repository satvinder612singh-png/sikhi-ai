import * as topojson from "topojson-client";
import { project, TOP } from "@/lib/khoji-design/atlas";

/** Who held which land in which year. Borders: Cliopatria, Seshat Global History Databank, CC BY 4.0. See scripts/ops/realms/README.md. */
export const FIRST = 1398, LAST = 1850;
export const CREDIT = { text: "Borders: Cliopatria, Seshat Global History Databank, CC BY 4.0", url: "https://github.com/Seshat-Global-History-Databank/cliopatria" };
export type Book = { names: Record<string, [color: string, from: number, to: number, wiki: string]>; lahore: [number, number, string][] };
type Spot = [x: number, y: number, w: number, h: number];
export type Realm = { name: string; a: number; b: number; path: Path2D; /** The same outline with fewer points, for views from far. */ far?: Map<number, Path2D>; /** The rings, on the flat map. */ rings: Float64Array[]; size: number; box: [number, number, number, number]; /** The roomiest spots for the name, and how much room each has. */ hearts?: Spot[] };

/** Words that a reader knows better than the ones in the data. */
const SAY: Record<string, string> = { "Safavid Dynasty": "Safavid Iran", "Ming Dynasty": "Ming China", "Qing Dynasty": "Qing China", "House of Jagiellon": "Poland and Lithuania", "Grand Principality of Moscow": "Moscow", "Holy Roman Empire Minor States": "Holy Roman Empire", "Wattasid Dynasty": "Wattasids of Morocco", "Kashmiri Sultanate": "Kashmir", "Sultanate of Bengal": "Bengal", Joseon: "Joseon Korea", "Warring States Japan": "Japan", "Later Mayan City-States": "Maya cities", "Hafsid Dynasty": "Hafsids", "Zayyanid Dynasty": "Zayyanids" };
export const say = (n: string) => SAY[n] ?? n;
export const inTheYear = (y: number) => Math.min(LAST, Math.max(FIRST, Math.round(y)));
export const fileOf = (y: number) => Math.min(1825, Math.max(1400, 1400 + Math.floor((inTheYear(y) - 1400) / 25) * 25));

let book: Promise<Book> | null = null; const files = new Map<number, Promise<Realm[]>>();
const get = async <T,>(u: string): Promise<T> => { const r = await fetch(u); if (!r.ok) throw new Error(`${u} ${r.status}`); return (await r.json()) as T; };
export const readBook = () => (book ??= get<Book>("/khoji-map/realms/index.json").catch((e: unknown) => { book = null; throw e; }));
type Shape = { properties: { n: string; a: number; b: number }; geometry: { type: string; coordinates: number[][][][] | number[][][] } };
export function readRealms(y: number): Promise<Realm[]> {
  const f = fileOf(y), had = files.get(f); if (had) return had;
  const p = get<{ objects: { all: never } }>(`/khoji-map/realms/${f}.json`).then((t) => (topojson.feature(t as never, t.objects.all) as unknown as { features: Shape[] }).features.filter((s) => s.geometry).map(shape)); p.catch(() => files.delete(f)); files.set(f, p); return p;
}
function shape(s: Shape): Realm {
  const path = new Path2D(), rings: Float64Array[] = [], box: [number, number, number, number] = [1e9, 1e9, -1e9, -1e9]; let size = 0;
  for (const poly of (s.geometry.type === "MultiPolygon" ? s.geometry.coordinates : [s.geometry.coordinates]) as number[][][][]) for (const ring of poly) {
    const flat = new Float64Array(ring.length * 2); let twice = 0;
    ring.forEach(([lon, lat], i) => { const [x, y0] = project(lon, lat), y = y0 - TOP; flat[i * 2] = x; flat[i * 2 + 1] = y; if (i) { path.lineTo(x, y); twice += flat[i * 2 - 2] * y - x * flat[i * 2 - 1]; } else path.moveTo(x, y); box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); });
    path.closePath(); rings.push(flat); size += Math.abs(twice) / 2;
  }
  return { name: s.properties.n, a: s.properties.a, b: s.properties.b, path, rings, size, box };
}
export const holdersIn = (l: Realm[], y: number) => l.filter((r) => r.a <= y && r.b >= y).sort((p, q) => q.size - p.size);
/** How fine an outline has to be: points that would fall on the same pixel are left out. */
export const fineness = (pxPerUnit: number) => [0.3, 0.12, 0.05, 0.02].find((e) => e * pxPerUnit <= 0.75) ?? 0;
/** A ring with only the points that stand at least this far apart. */
export function traceRing(p: Path2D, g: ArrayLike<number>, gap: number) { const n = g.length; let x = g[0], y = g[1]; p.moveTo(x, y); for (let i = 2; i < n - 2; i += 2) if (Math.abs(g[i] - x) + Math.abs(g[i + 1] - y) >= gap) { x = g[i]; y = g[i + 1]; p.lineTo(x, y); } p.closePath(); }
export function outline(r: Realm, pxPerUnit: number): Path2D { const e = fineness(pxPerUnit); if (!e) return r.path; r.far ??= new Map(); let p = r.far.get(e); if (!p) { p = new Path2D(); for (const g of r.rings) traceRing(p, g, e); r.far.set(e, p); } return p; }
const within = (r: Realm, x: number, y: number) => { let on = false; for (const g of r.rings) for (let i = 0, j = g.length - 2; i < g.length; j = i, i += 2) if (g[i + 1] > y !== g[j + 1] > y && x < ((g[j] - g[i]) * (y - g[i + 1])) / (g[j + 1] - g[i + 1]) + g[i]) on = !on; return on; };
/** Which realm lies under a point of the flat map. The smallest wins, so a city state can be pressed inside an empire. */
export const realmAt = (l: Realm[], x: number, y: number) => l.filter((r) => x >= r.box[0] && x <= r.box[2] && y >= r.box[1] && y <= r.box[3] && within(r, x, y)).sort((p, q) => p.size - q.size)[0] ?? null;

/** Looks along level lines for the widest stretch that also has height, in the largest piece of the realm. */
export function hearts(r: Realm): Spot[] {
  if (r.hearts) return r.hearts; let main = r.rings[0], most = -1; for (const g of r.rings) { let t = 0; for (let i = 2; i < g.length; i += 2) t += g[i - 2] * g[i + 1] - g[i] * g[i - 1]; if (Math.abs(t) > most) { most = Math.abs(t); main = g; } }
  let y0 = 1e9, y1 = -1e9; for (let i = 1; i < main.length; i += 2) { y0 = Math.min(y0, main[i]); y1 = Math.max(y1, main[i]); }
  const N = 22, step = (y1 - y0) / N, rows = Array.from({ length: N }, (_, k) => { const y = y0 + step * (k + 0.5), xs: number[] = []; for (const g of r.rings) for (let i = 0, j = g.length - 2; i < g.length; j = i, i += 2) if (g[i + 1] > y !== g[j + 1] > y) xs.push(((g[j] - g[i]) * (y - g[i + 1])) / (g[j + 1] - g[i + 1]) + g[i]); xs.sort((a, b) => a - b); return { y, runs: xs.reduce<[number, number][]>((o, x, i) => { if (i % 2) o[o.length - 1][1] = x; else o.push([x, x]); return o; }, []) }; });
  const all: { v: number; s: Spot }[] = [];
  rows.forEach((row, k) => { for (const [a, b] of row.runs) { const w = b - a, x = (a + b) / 2, clear = (d: number) => { let n = 0; for (let i = k + d; i >= 0 && i < N && rows[i].runs.some(([p, q]) => p <= x - w * 0.3 && q >= x + w * 0.3); i += d) n += 1; return n; }, up = clear(-1), down = clear(1), h = (Math.min(up, down) * 2 + 1) * step, v = w * Math.sqrt(Math.min(h, w * 0.6)); all.push({ v, s: [x, row.y, w, h] }); } });
  all.sort((p, q) => q.v - p.v); return (r.hearts = all.slice(0, 7).filter((z) => z.v > all[0].v * 0.4).map((z) => z.s));
}

const part = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16);
/** The same colour for night: deeper, but still the colour of that power. */
export const tone = (h: string, dark: boolean) => (dark ? `rgb(${[1, 3, 5].map((i, k) => Math.round(part(h, i) * 0.52 + [16, 20, 34][k] * 0.48)).join(",")})` : h);

/** The powers that held Lahore, one after another. A gap means that the data names none. */
export const holderOf = (b: Book | null, y: number) => b?.lahore.find(([p, q]) => p <= y && q >= y) ?? null;
const the = (n: string) => (/ (Iran|China|Japan)$/.test(say(n)) ? say(n) : `the ${say(n)}`);
/** What changed at Lahore in this year, in words. */
export function changeIn(b: Book | null, y: number): string | null { const i = b?.lahore.findIndex(([p]) => p === y) ?? -1; if (!b || i < 0 || y === FIRST) return null; const was = b.lahore[i - 1]; return was && was[1] === y - 1 ? `Lahore passes from ${the(was[2])} to ${the(b.lahore[i][2])}.` : `Lahore comes under ${the(b.lahore[i][2])}.`; }
