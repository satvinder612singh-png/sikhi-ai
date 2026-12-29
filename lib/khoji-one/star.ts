import type { Edge, Node } from "./types";
import { groupOf, GROUPS } from "./types";

export type Star = { n: Node; x: number; y: number; r: number; /** The circle it stands in. */ home: string };
export type Circle = { id: string; label: string; x: number; y: number; r: number };
const STEP = 11.5, TURN = Math.PI * (3 - Math.sqrt(5)), WIDE = "wide";
const LEFT_OUT = ["topic", "period", "work"];
/**
 * Every record as one open dot with a fixed place. Nothing moves and nothing overlaps: each Guru is the middle of a circle,
 * and the records of that life stand around the Guru like the seeds of a sunflower, one colour after another.
 */
export function starMap(nodes: Node[], edges: Edge[], gurus: string[], aspect: number): { stars: Star[]; circles: Circle[] } {
  const byId = new Map(nodes.map((n) => [n.id, n])), own = new Map<string, string>(); for (const e of edges) { if (e.auto) continue; for (const [a, b] of [[e.a, e.b], [e.b, e.a]]) if (gurus.includes(a) && !own.has(b)) own.set(b, a); }
  const in_ = new Map<string, Node[]>([...gurus.map((g): [string, Node[]] => [g, []]), [WIDE, []]]); for (const n of nodes) { if (LEFT_OUT.includes(n.kind) || gurus.includes(n.id)) continue; const g = n.kind === "world" ? WIDE : n.g?.find((x) => in_.has(x)) ?? own.get(n.id) ?? WIDE; in_.get(g)!.push(n); }
  const order = new Map(GROUPS.map((g, i) => [g.id, i])), circles: Circle[] = [], stars: Star[] = [];
  const sizes = [...in_].map(([id, l]) => ({ id, l, r: STEP * Math.sqrt(l.length + 5) + 26 })).filter((c) => c.l.length || c.id !== WIDE).sort((a, b) => b.r - a.r || (a.id < b.id ? -1 : 1));
  for (const c of sizes) {
    // The largest circle stands in the middle. Each next one takes the nearest free spot.
    let x = 0, y = 0; for (let t = 0; circles.length && t < 60000; t += 1) { const far = 6 * Math.sqrt(t), a = t * 0.42; x = Math.cos(a) * far * Math.sqrt(aspect); y = (Math.sin(a) * far) / Math.sqrt(aspect); if (circles.every((o) => Math.hypot(o.x - x, o.y - y) >= o.r + c.r + 30)) break; }
    circles.push({ id: c.id, label: c.id === WIDE ? "The wider world" : byId.get(c.id)!.label.replace(/^Sri /, ""), x, y, r: c.r }); const g = byId.get(c.id); if (g) stars.push({ n: g, x, y, r: 10, home: c.id });
    c.l.sort((a, b) => (order.get(groupOf(a.kind)) ?? 99) - (order.get(groupOf(b.kind)) ?? 99) || (a.y0 ?? 9999) - (b.y0 ?? 9999) || a.label.localeCompare(b.label)).forEach((n, i) => { const far = STEP * Math.sqrt(i + (g ? 5 : 0.6)); stars.push({ n, x: x + Math.cos(i * TURN) * far, y: y + Math.sin(i * TURN) * far, r: 4.4, home: c.id }); });
  }
  return { stars, circles };
}
