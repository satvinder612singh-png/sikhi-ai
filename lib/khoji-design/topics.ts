import type { CanonicalEntity, KnowledgeRelation } from "@/lib/knowledge/schema";

/** The topics the map is grouped by. A record belongs to the topic most of its chapters are about. */
export const TOPICS = [
  { id: "life", label: "Early life", test: /^batch-01-(?!05)/ },
  { id: "sultanpur", label: "Sultanpur and the first journeys", test: /^batch-02-/ },
  { id: "politics", label: "Babur and Baburvani", test: /^batch-03c-/ },
  { id: "west", label: "Punjab, Sindh and the west", test: /^batch-03a-|^batch-03b-(07|10a)/ },
  { id: "north-west", label: "Afghanistan, Central Asia and Iran", test: /^batch-03b-10[bc]-/ },
  { id: "south", label: "South India, Sri Lanka and Gujarat", test: /^batch-03b-0[89]/ },
  { id: "east", label: "The east", test: /^batch-03b-0[1-4]-/ },
  { id: "himalaya", label: "Himalaya and Kashmir", test: /^batch-03b-05[a-gi-s]-|^batch-03b-06/ },
  { id: "world", label: "The wider world", test: /^batch-03b-05h-|^batch-01-05-|^batch-06/ },
  { id: "kartarpur", label: "Kartarpur", test: /^batch-04/ },
  { id: "teachings", label: "Teachings and texts", test: /^batch-05/ },
  { id: "later", label: "Later Sikh history", test: /^$/ },
] as const;
export type TopicId = (typeof TOPICS)[number]["id"] | "centre";

/** Chapters in reading order by topic. Whatever fits no topic yet still gets a group, so no chapter can go missing. */
export function groupChapters<T extends { slug: string; topicId?: string }>(chapters: T[]): { id: string; label: string; list: T[] }[] {
  const left = new Set(chapters), out: { id: string; label: string; list: T[] }[] = [];
  for (const t of TOPICS) { const list = chapters.filter((d) => left.has(d) && (d.topicId ? d.topicId === t.id : t.test.test(d.slug))); list.forEach((d) => left.delete(d)); if (list.length) out.push({ id: t.id, label: t.label, list }); }
  if (left.size) out.push({ id: "new", label: "New research", list: chapters.filter((d) => left.has(d)) });
  return out;
}

export function topicOf(e: Pick<CanonicalEntity, "id" | "documentSlugs" | "tags" | "topicId">): TopicId {
  if (e.topicId) return e.topicId as TopicId;
  if (e.id === "guru-nanak") return "centre";
  if (e.tags.includes("parallel-world-history")) return "world";
  const slugs = e.id.startsWith("doc-") ? [e.id.slice(4)] : e.documentSlugs;
  const counts = new Map<TopicId, number>();
  for (const s of slugs) { const t = TOPICS.find((x) => x.test.test(s)); if (t) counts.set(t.id, (counts.get(t.id) ?? 0) + 1); }
  if (!counts.size) return "later";
  if (counts.size >= 4) return "centre"; // read across the whole project, such as a Janamsakhi
  return [...counts].sort((a, b) => b[1] - a[1])[0][0];
}

export interface PlacedNode {
  id: string; x: number; y: number;
  /** Size on screen at rest, before the founder’s own setting. */
  r: number;
  degree: number; topic: TopicId; phase: number;
  /** Place in its topic, best connected first. The first few always show; the rest come forward as you zoom in. */
  rank: number;
}
export interface PlacedTopic { x: number; y: number; count: number; reach: number; nameY: number }
/** How many records of each topic stand in front when the whole map is in view. */
export const FRONT = 5;

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i += 1) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** Places each record near its topic and near what it is linked to. The same records always give the same picture. */
export function placeNodes(entities: CanonicalEntity[], relations: KnowledgeRelation[], spacing: number, closeness: number, upright = false): { nodes: PlacedNode[]; centres: Map<TopicId, PlacedTopic> } {
  const list = [...entities].sort((a, b) => (a.id < b.id ? -1 : 1)), n = list.length, index = new Map(list.map((e, i) => [e.id, i]));
  const degree = new Array<number>(n).fill(0), pairs: [number, number][] = [];
  const seen = new Set<string>();
  for (const r of relations) {
    const a = index.get(r.sourceId), b = index.get(r.targetId);
    if (a === undefined || b === undefined || a === b) continue;
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (seen.has(key)) continue;
    seen.add(key); pairs.push([a, b]); degree[a] += 1; degree[b] += 1;
  }
  const topics = list.map(topicOf), counts = new Map<TopicId, number>(), rank = new Array<number>(n).fill(0);
  for (const t of topics) counts.set(t, (counts.get(t) ?? 0) + 1);
  for (const t of counts.keys()) list.map((_, i) => i).filter((i) => topics[i] === t).sort((a, b) => Number(list[b].id === "guru-nanak") - Number(list[a].id === "guru-nanak") || degree[b] - degree[a] || a - b).forEach((i, k) => { rank[i] = k; });

  const gap = 26 / closeness, reach = (t: TopicId) => (gap * Math.sqrt(counts.get(t) ?? 0) * 0.62 + 78) * spacing;
  const present = TOPICS.filter((t) => counts.get(t.id)), centres = new Map<TopicId, PlacedTopic>([["centre", { x: 0, y: 0, count: counts.get("centre") ?? 0, reach: reach("centre"), nameY: 0 }]]);
  // Each topic gets a share of the ring as wide as itself, so no group is squeezed.
  const share = present.map((t) => reach(t.id)), total = share.reduce((a, b) => a + b, 0), ring = Math.max((total * 2 * 1.08) / (2 * Math.PI), reach("centre") + Math.max(0, ...share) * 0.92);
  let turn = -Math.PI * 0.8;
  present.forEach((t, i) => { const half = (share[i] / total) * Math.PI; turn += half; centres.set(t.id, { x: Math.cos(turn) * ring * (upright ? 0.7 : 1.42), y: Math.sin(turn) * ring * (upright ? 1.36 : 0.8), count: counts.get(t.id)!, reach: share[i], nameY: 0 }); turn += half; });

  const xs = new Float64Array(n), ys = new Float64Array(n), weight = rank.map((r, i) => (list[i].id === "guru-nanak" ? 6.5 : r === 0 ? 3.4 : r < FRONT ? 2.9 : 1));
  list.forEach((e, i) => { const c = centres.get(topics[i])!, h = hash(e.id), front = rank[i] < FRONT, a = front ? (rank[i] / FRONT) * Math.PI * 2 + (h % 100) / 160 : ((h % 3600) / 3600) * Math.PI * 2, d = front ? c.reach * (rank[i] === 0 ? 0.12 : topics[i] === "centre" ? 0.95 : 0.62) : Math.sqrt(((h >>> 12) % 1000) / 1000) * c.reach * 0.86; xs[i] = c.x + Math.cos(a) * d; ys[i] = c.y + Math.sin(a) * d; });
  const vx = new Float64Array(n), vy = new Float64Array(n), rest = gap * 2.4;
  for (let step = 0; step < 240; step += 1) {
    const cool = 1 - step / 240;
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        const dx = xs[i] - xs[j], dy = ys[i] - ys[j], d2 = dx * dx + dy * dy + 6, m = weight[i] * weight[j];
        if (d2 > (m > 4 ? 90000 : m > 2 ? 16000 : 7000)) continue;
        const f = (gap * gap * (m > 2 ? 0.62 : 0.3) * m) / d2;
        vx[i] += (dx * f) / weight[i]; vy[i] += (dy * f) / weight[i]; vx[j] -= (dx * f) / weight[j]; vy[j] -= (dy * f) / weight[j];
      }
    }
    for (const [a, b] of pairs) {
      const dx = xs[b] - xs[a], dy = ys[b] - ys[a], d = Math.hypot(dx, dy) || 1, same = topics[a] === topics[b];
      const f = ((d - rest) / d) * (same ? 0.02 : 0.0016) / Math.sqrt(Math.max(1, Math.min(degree[a], degree[b])));
      vx[a] += (dx * f) / weight[a]; vy[a] += (dy * f) / weight[a]; vx[b] -= (dx * f) / weight[b]; vy[b] -= (dy * f) / weight[b];
    }
    for (let i = 0; i < n; i += 1) {
      const c = centres.get(topics[i])!, pull = list[i].id === "guru-nanak" ? 0.4 : 0.02;
      vx[i] += (c.x - xs[i]) * pull; vy[i] += (c.y - ys[i]) * pull;
      const v = Math.hypot(vx[i], vy[i]), cap = 3 + 20 * cool;
      if (v > cap) { vx[i] *= cap / v; vy[i] *= cap / v; }
      xs[i] += vx[i]; ys[i] += vy[i]; vx[i] *= 0.76; vy[i] *= 0.76;
      // A topic keeps to its own ground, so names of neighbouring topics never mix.
      const ox = xs[i] - c.x, oy = ys[i] - c.y, o = Math.hypot(ox, oy);
      if (o > c.reach) { xs[i] = c.x + (ox / o) * c.reach; ys[i] = c.y + (oy / o) * c.reach; }
    }
  }
  const nodes = list.map((e, i) => ({ id: e.id, x: xs[i], y: ys[i], r: e.id === "guru-nanak" ? 23 : rank[i] < FRONT ? Math.min(14, 7.5 + Math.sqrt(degree[i]) * 0.9) : Math.min(8, 4.2 + Math.sqrt(degree[i]) * 0.7), degree: degree[i], topic: topics[i], phase: (hash(e.id) % 628) / 100, rank: rank[i] }));
  // The name goes on the outer side of its topic, clear of the middle.
  for (const [t, c] of centres) if (t !== "centre") { const own = nodes.filter((x) => x.topic === t).map((x) => x.y); if (own.length) c.nameY = c.y > 0 ? Math.max(...own) + 34 : Math.min(...own) - 34; }
  return { nodes, centres };
}
