/**
 * The kinds of map the atlas can show. The three pictures are made from Natural Earth II, a public-domain map of the
 * land as it is without towns or borders: https://www.naturalearthdata.com. Coasts and rivers are today’s.
 */
import { project, TOP } from "@/lib/khoji-design/atlas";

export type MapType = "green" | "old" | "night" | "dots";
export interface MapLook { id: MapType; label: string; help: string; side: "light" | "dark" | null; ink: string; halo: string; water: string; name: string; land: { label: string; tint: string }[] }

export const MAP_LOOKS: MapLook[] = [
  { id: "green", label: "Green land", help: "Forest, farmland, desert and mountains in natural colours", side: "light", ink: "#14211b", halo: "#ffffff", water: "#1f5d86", name: "#28444f",
    land: [{ label: "Forest", tint: "#7ebb84" }, { label: "Farmland and grass", tint: "#cfdb9f" }, { label: "Dry land and desert", tint: "#ecdfbd" }, { label: "High mountains", tint: "#d0d4d7" }, { label: "Water", tint: "#70a7c8" }] },
  { id: "old", label: "Old map", help: "The same land on aged paper, with an engraver’s coast", side: "light", ink: "#2b2113", halo: "#f6ecd0", water: "#5b8f8a", name: "#4b3d22",
    land: [{ label: "Forest", tint: "#9fc083" }, { label: "Farmland and grass", tint: "#dad896" }, { label: "Dry land and desert", tint: "#e9deaa" }, { label: "High mountains", tint: "#d9d3b0" }, { label: "Water", tint: "#bed9cd" }] },
  { id: "night", label: "Night", help: "Dark sea and deep green land, easy on the eyes", side: "dark", ink: "#f3f1e6", halo: "#0a1119", water: "#5fa3b5", name: "#c3cdbd",
    land: [{ label: "Forest", tint: "#2d5233" }, { label: "Farmland and grass", tint: "#4f6540" }, { label: "Dry land and desert", tint: "#66745a" }, { label: "High mountains", tint: "#4f6252" }, { label: "Water", tint: "#0b131c" }] },
  { id: "dots", label: "Dots", help: "Plain dotted land in your own colours", side: null, ink: "", halo: "", water: "", name: "", land: [] },
];
export const lookOf = (id: string) => MAP_LOOKS.find((m) => m.id === id) ?? MAP_LOOKS[0];

/** Names a reader needs to find their way: [name, longitude, latitude, kind, smallest zoom, turn in degrees]. */
export type GroundName = [string, number, number, "sea" | "range" | "land" | "river", number, number?];
export const GROUND_NAMES: GroundName[] = [
  ["Pacific Ocean", -140, 5, "sea", 0], ["Atlantic Ocean", -38, 26, "sea", 0], ["Indian Ocean", 78, -18, "sea", 0], ["Arabian Sea", 63.5, 14.5, "sea", 1.6], ["Bay of Bengal", 88.5, 14.5, "sea", 1.6],
  ["Mediterranean Sea", 18, 34.6, "sea", 2.2], ["Black Sea", 34.5, 43.3, "sea", 2.6], ["Caspian Sea", 50.6, 41.7, "sea", 2.6], ["Red Sea", 37.6, 21.3, "sea", 3, 58], ["Persian Gulf", 51, 27.1, "sea", 3, 38], ["South China Sea", 114, 14, "sea", 1.8], ["North Sea", 3.2, 56.4, "sea", 3], ["Caribbean Sea", -75, 15, "sea", 2], ["Andaman Sea", 96, 10.6, "sea", 3.2],
  ["Himalaya", 84.6, 28.9, "range", 1.8, 20], ["Hindu Kush", 70.4, 35.7, "range", 4, -28], ["Karakoram", 76.6, 35.9, "range", 5, 32], ["Pamirs", 73, 38.4, "range", 5], ["Kunlun Mountains", 84, 36.3, "range", 4], ["Sulaiman Range", 69.9, 31, "range", 8, -78], ["Siwalik Hills", 77, 30.75, "range", 14, 42], ["Pir Panjal", 74.6, 33.55, "range", 12, 32], ["Western Ghats", 74.6, 14.6, "range", 6, 68], ["Eastern Ghats", 80.4, 16.4, "range", 7, -42], ["Zagros Mountains", 49.4, 32.6, "range", 4, 42], ["Tian Shan", 80, 42.1, "range", 3.4, -8], ["Alps", 9.6, 46.4, "range", 4], ["Andes", -71.6, -17, "range", 2.4, 62], ["Atlas Mountains", -3.4, 32.2, "range", 4, -22],
  ["Punjab", 73.9, 31.25, "land", 5], ["Tibetan Plateau", 87.4, 32.6, "land", 2.4], ["Thar Desert", 71.5, 27.1, "land", 4.4], ["Ganges Plain", 80.8, 26.9, "land", 5.4, 24], ["Deccan", 77, 18, "land", 4], ["Kutch", 70, 23.55, "land", 9], ["Sindh", 68.6, 25.7, "land", 7], ["Kashmir", 75.4, 34.15, "land", 9], ["Arabia", 46, 22.6, "land", 2.2], ["Sahara", 9, 23.4, "land", 1.2], ["Taklamakan Desert", 83, 38.9, "land", 3.4], ["Gobi Desert", 105, 43, "land", 2.4], ["Mesopotamia", 44.6, 32.5, "land", 5, 38], ["Khorasan", 60, 35, "land", 4.4], ["Bengal", 89.3, 23.9, "land", 5.4], ["Assam", 93.4, 26.9, "land", 7, -16],
  ["Indus", 67.93, 26.57, "river", 6, 65], ["Indus", 71.69, 33, "river", 7, -59], ["Sutlej", 73.28, 30.13, "river", 8, -25], ["Beas", 75.35, 31.55, "river", 16, -60], ["Ravi", 73.2, 30.94, "river", 10, -30], ["Chenab", 72.52, 31.58, "river", 10, -39], ["Jhelum", 72.61, 32.44, "river", 10, -37], ["Ganges", 81.05, 26.02, "river", 6, 35], ["Ganges", 86.45, 25.36, "river", 7, 7], ["Yamuna", 77.79, 27.39, "river", 7, 49], ["Brahmaputra", 92.65, 26.58, "river", 8, -14], ["Helmand", 64.11, 30.9, "river", 7, -53], ["Tigris", 44.19, 34.06, "river", 6, 38], ["Euphrates", 42.14, 34.28, "river", 6, 33], ["Krishna", 77.17, 16.44, "river", 8, 0], ["Narmada", 76.53, 22.24, "river", 8, -18], ["Nile", 30.9, 27.67, "river", 5, 67],
];

/** Picture boxes on the map, in the same units as `project`. */
export const PICTURES = [
  { file: "world", box: [-180, 80, 180, -57] as const, from: 0 },
  { file: "south-asia", box: [52, 44, 106, 4] as const, from: 2.1 },
].map((p) => { const [x0, y0] = project(p.box[0], p.box[1]), [x1, y1] = project(p.box[2], p.box[3]); return { file: p.file, from: p.from, x: x0, y: y0 - TOP, w: x1 - x0, h: y1 - y0 }; });

const RADIUS = 6371.0088, rad = (d: number) => (d * Math.PI) / 180;
/** Ground area between two parallels and two meridians, in square kilometres. */
export function boxArea(west: number, south: number, east: number, north: number): number {
  return RADIUS ** 2 * rad(Math.min(360, Math.max(0, east - west))) * (Math.sin(rad(Math.min(90, north))) - Math.sin(rad(Math.max(-90, south))));
}
/** Ground area inside a ring of [latitude, longitude] points, in square kilometres. */
export function ringArea(ring: [number, number][]): number {
  let sum = 0;
  ring.forEach(([lat, lon], i) => { const [lat2, lon2] = ring[(i + 1) % ring.length]; sum += rad(lon2 - lon) * (2 + Math.sin(rad(lat)) + Math.sin(rad(lat2))); });
  return Math.abs((sum * RADIUS ** 2) / 2);
}
export const acrossKm = (lat: number, degrees: number) => rad(degrees) * RADIUS * Math.cos(rad(lat));
export const downKm = (degrees: number) => rad(degrees) * RADIUS;
/** A size people can hold in mind: two figures, and “million” in words. */
export function sayArea(km2: number): string {
  const two = (n: number) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1); return Math.round(n / p) * p; };
  return km2 >= 1e6 ? `${(km2 / 1e6).toFixed(km2 >= 1e7 ? 0 : 1).replace(/\.0$/, "")} million km²` : `${two(Math.max(1, km2)).toLocaleString("en-GB")} km²`;
}
export const sayKm = (km: number) => `${(km >= 1000 ? Math.round(km / 100) * 100 : km >= 100 ? Math.round(km / 10) * 10 : Math.round(km)).toLocaleString("en-GB")} km`;
/** The longest round distance that fits in `room` kilometres, for the scale bar. */
export function roundScale(room: number): number { const p = 10 ** Math.floor(Math.log10(room)); return [5, 2, 1].map((n) => n * p).find((n) => n <= room) ?? p; }
