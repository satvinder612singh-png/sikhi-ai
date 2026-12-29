/** Places that would lie on top of each other at one closeness are shown as one dot with a number. */
export type Dot = { id: string; x: number; y: number; busy: number; /** Never hidden in a group, and never the head of one. */ alone?: boolean };
export type Group<T extends Dot> = { lead: T; /** Everything in it, the lead first. */ all: T[] };
/** Steps of closeness. Within one step the groups stay the same, so nothing jumps while the map moves. */
export const stepOf = (k: number) => Math.round(Math.log2(Math.max(0.01, k)) * 2);
export const scaleOf = (step: number) => 2 ** ((step - 0.5) / 2);
/** The busiest place leads its group and keeps its true position. */
export function group<T extends Dot>(dots: T[], step: number, apart = 24): Group<T>[] {
  const reach = apart / scaleOf(step), out: Group<T>[] = [], cells = new Map<string, Group<T>[]>(), cell = (x: number, y: number) => `${Math.floor(x / reach)}|${Math.floor(y / reach)}`;
  for (const d of [...dots].sort((a, b) => Number(b.alone ?? false) - Number(a.alone ?? false) || b.busy - a.busy || (a.id < b.id ? -1 : 1))) {
    let home: Group<T> | null = null, least = reach; if (!d.alone) for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) for (const g of cells.get(cell(d.x + i * reach, d.y + j * reach)) ?? []) { if (g.lead.alone) continue; const far = Math.hypot(g.lead.x - d.x, g.lead.y - d.y); if (far < least) { least = far; home = g; } }
    if (home) { home.all.push(d); continue; } const g = { lead: d, all: [d] }, c = cell(d.x, d.y); out.push(g); const l = cells.get(c); if (l) l.push(g); else cells.set(c, [g]);
  }
  return out;
}
/** The part of a line that is inside the view, and how far along it that part begins. Long dotted lines cost much time outside the view. */
export function clipLine(x0: number, y0: number, x1: number, y1: number, w: number, h: number, pad = 12): [number, number, number, number, number] | null {
  let a = 0, b = 1; const dx = x1 - x0, dy = y1 - y0; for (const [p, q] of [[-dx, x0 + pad], [dx, w + pad - x0], [-dy, y0 + pad], [dy, h + pad - y0]]) { if (p === 0) { if (q < 0) return null; continue; } const t = q / p; if (p < 0) a = Math.max(a, t); else b = Math.min(b, t); if (a > b) return null; }
  return [x0 + dx * a, y0 + dy * a, x0 + dx * b, y0 + dy * b, Math.hypot(dx, dy) * a];
}
