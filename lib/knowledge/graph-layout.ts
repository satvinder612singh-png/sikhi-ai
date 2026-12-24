/**
 * Deterministic Barnes-Hut O(N log N) organic relationship-clustered Knowledge Map layout engine.
 *
 * Reconciled Phase 1 canonical engine combining:
 * - Version A's O(N log N) Barnes-Hut quadtree repulsion + gentler D/E spring weights.
 * - Version B's strict Manglacharan / Obsidian dot-radius caps (1.8–6.0 px),
 *   cluster seeding, collision avoidance, and progressive zoom-based labels.
 */

import type {
  CanonicalEntity,
  EntityKind,
  KnowledgeRelation,
} from "@/lib/knowledge/schema";

export interface PositionedGraphNode {
  entity: CanonicalEntity;
  x: number;
  y: number;
  degree: number;
  radius: number;
  clusterSeed: number;
}

export interface LabelPlacement {
  nodeId: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  priority: number;
}

export function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Strict degree-based node radius caps (CSS px at 1.0x zoom):
 * - Ordinary nodes (degree <= 2): 1.8 to 2.5 px
 * - Secondary hubs (degree 3..6): 3.0 to 4.0 px
 * - Major hubs (degree >= 7): 5.0 to 6.0 px (hard cap 6.0 px)
 */
export function computeNodeRadius(degree: number): number {
  if (degree <= 0) return 1.8;
  if (degree === 1) return 2.0;
  if (degree === 2) return 2.45;
  if (degree === 3) return 3.05;
  if (degree === 4) return 3.4;
  if (degree === 5) return 3.75;
  if (degree === 6) return 4.0;
  const scaled = 5.0 + Math.min(1.0, (degree - 7) * 0.14);
  return Math.round(Math.min(6.0, scaled) * 100) / 100;
}

const SOFT_CLUSTER_ANGLE: Record<EntityKind, number> = {
  guru: -Math.PI * 0.5,
  person: -Math.PI * 0.22,
  event: Math.PI * 0.15,
  place: Math.PI * 0.55,
  site: Math.PI * 0.85,
  work: -Math.PI * 0.8,
  publication: -Math.PI * 0.58,
  concept: Math.PI * 0.35,
  term: Math.PI * 0.72,
  exhibition: -Math.PI * 0.36,
  period: 0,
};

interface QuadNode {
  x0: number;
  y0: number;
  size: number;
  cx: number;
  cy: number;
  mass: number;
  bodyIdx: number;
  children: QuadNode[] | null;
}

function createQuad(x0: number, y0: number, size: number): QuadNode {
  return { x0, y0, size, cx: 0, cy: 0, mass: 0, bodyIdx: -1, children: null };
}

function quadInsert(
  node: QuadNode,
  bodyIdx: number,
  xs: Float64Array,
  ys: Float64Array,
  depth = 0
): void {
  const bx = xs[bodyIdx];
  const by = ys[bodyIdx];

  if (node.mass === 0) {
    node.bodyIdx = bodyIdx;
    node.cx = bx;
    node.cy = by;
    node.mass = 1;
    return;
  }

  if (depth >= 14 || node.size < 0.5) {
    const total = node.mass + 1;
    node.cx = (node.cx * node.mass + bx) / total;
    node.cy = (node.cy * node.mass + by) / total;
    node.mass = total;
    return;
  }

  if (!node.children) {
    const half = node.size * 0.5;
    node.children = [
      createQuad(node.x0, node.y0, half),
      createQuad(node.x0 + half, node.y0, half),
      createQuad(node.x0, node.y0 + half, half),
      createQuad(node.x0 + half, node.y0 + half, half),
    ];
    if (node.bodyIdx !== -1) {
      const ex = node.bodyIdx;
      node.bodyIdx = -1;
      const exIdx =
        (xs[ex] >= node.x0 + half ? 1 : 0) + (ys[ex] >= node.y0 + half ? 2 : 0);
      quadInsert(node.children[exIdx], ex, xs, ys, depth + 1);
    }
  }

  const total = node.mass + 1;
  node.cx = (node.cx * node.mass + bx) / total;
  node.cy = (node.cy * node.mass + by) / total;
  node.mass = total;

  const half = node.size * 0.5;
  const idx = (bx >= node.x0 + half ? 1 : 0) + (by >= node.y0 + half ? 2 : 0);
  quadInsert(node.children[idx], bodyIdx, xs, ys, depth + 1);
}

function applyBarnesHut(
  quad: QuadNode,
  bodyIdx: number,
  xs: Float64Array,
  ys: Float64Array,
  repulsion: number,
  theta: number,
  fx: Float64Array,
  fy: Float64Array
): void {
  if (quad.mass === 0) return;
  if (quad.bodyIdx === bodyIdx && !quad.children) return;

  const dx = xs[bodyIdx] - quad.cx;
  const dy = ys[bodyIdx] - quad.cy;
  const distSq = dx * dx + dy * dy + 25;
  const dist = Math.sqrt(distSq);

  if (!quad.children || quad.size / dist < theta) {
    const force = (repulsion * quad.mass) / distSq;
    fx[bodyIdx] += (dx / dist) * force;
    fy[bodyIdx] += (dy / dist) * force;
    return;
  }

  for (let c = 0; c < 4; c += 1) {
    applyBarnesHut(quad.children[c], bodyIdx, xs, ys, repulsion, theta, fx, fy);
  }
}

export function computeDeterministicGraphLayout(
  entities: CanonicalEntity[],
  relations: KnowledgeRelation[],
  opts: {
    iterations?: number;
    spread?: number;
    theta?: number;
  } = {}
): PositionedGraphNode[] {
  const n = entities.length;
  if (n === 0) return [];

  // Sort deterministically by ID so input ordering never alters positions
  const sorted = [...entities].sort((a, b) => a.id.localeCompare(b.id));
  const spread = opts.spread ?? Math.max(280, Math.sqrt(n) * 44);
  const iterations = opts.iterations ?? (n > 850 ? 60 : n > 350 ? 105 : 190);
  const theta = opts.theta ?? (n > 750 ? 0.85 : 0.72);

  const indexById = new Map<string, number>();
  const degrees = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    indexById.set(sorted[i].id, i);
  }

  const edges: [number, number, number][] = [];
  for (const r of relations) {
    const a = indexById.get(r.sourceId);
    const b = indexById.get(r.targetId);
    if (a === undefined || b === undefined || a === b) continue;
    // Gentler springs for D/E/F parallel comparison edges so clusters remain visually distinct
    const weight =
      r.parallelClass === "D" || r.parallelClass === "E" || r.parallelClass === "F"
        ? 0.55
        : r.relation === "contemporary-with"
        ? 0.65
        : 1.0;
    edges.push([a, b, weight]);
    degrees[a] += 1;
    degrees[b] += 1;
  }

  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  const vxs = new Float64Array(n);
  const vys = new Float64Array(n);
  const fx = new Float64Array(n);
  const fy = new Float64Array(n);
  const radii = new Float64Array(n);
  const seeds = new Uint32Array(n);

  for (let i = 0; i < n; i += 1) {
    const e = sorted[i];
    const seed = hashString(e.id);
    seeds[i] = seed;
    const rng = mulberry32(seed);
    radii[i] = computeNodeRadius(degrees[i]);

    const baseAngle = SOFT_CLUSTER_ANGLE[e.kind] ?? 0;
    const jitterAngle = (rng() - 0.5) * 1.05;
    const isWorldCluster = e.tags.includes("parallel-world-history");
    const isUdasiCluster = e.tags.includes("udasi-research");
    const angle = isWorldCluster
      ? 0.22 + (rng() - 0.5) * 0.88
      : isUdasiCluster
      ? Math.PI * 0.72 + (rng() - 0.5) * 0.85
      : baseAngle + jitterAngle;
    const ringRadius = isWorldCluster
      ? spread * (0.55 + rng() * 0.36)
      : isUdasiCluster
      ? spread * (0.38 + rng() * 0.32)
      : spread * (0.24 + rng() * 0.48);

    xs[i] = Math.cos(angle) * ringRadius;
    ys[i] = Math.sin(angle) * ringRadius;
  }

  const kRepulse = n > 750 ? 640 : n > 200 ? 1100 : 1650;
  const kSpring = 0.044;
  const restLength = n > 750 ? 30 : n > 200 ? 36 : 48;
  const kCenter = 0.012;
  const damping = 0.82;

  for (let iter = 0; iter < iterations; iter += 1) {
    const temp = 1 - iter / iterations;
    fx.fill(0);
    fy.fill(0);

    // Build Barnes-Hut quadtree bounds for this iteration
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < n; i += 1) {
      if (xs[i] < minX) minX = xs[i];
      if (xs[i] > maxX) maxX = xs[i];
      if (ys[i] < minY) minY = ys[i];
      if (ys[i] > maxY) maxY = ys[i];
    }
    const size = Math.max(maxX - minX, maxY - minY, 20) + 10;
    const root = createQuad(minX - 5, minY - 5, size);
    for (let i = 0; i < n; i += 1) {
      quadInsert(root, i, xs, ys);
    }

    const repulseStep = kRepulse * (0.55 + 0.45 * temp);
    for (let i = 0; i < n; i += 1) {
      applyBarnesHut(root, i, xs, ys, repulseStep, theta, fx, fy);
    }

    for (let eIdx = 0; eIdx < edges.length; eIdx += 1) {
      const [a, b, weight] = edges[eIdx];
      const dx = xs[b] - xs[a];
      const dy = ys[b] - ys[a];
      const dist = Math.sqrt(dx * dx + dy * dy) || 0.001;
      const pull = (dist - restLength) * kSpring * weight;
      const px = (dx / dist) * pull;
      const py = (dy / dist) * pull;
      fx[a] += px;
      fy[a] += py;
      fx[b] -= px;
      fy[b] -= py;
    }

    for (let i = 0; i < n; i += 1) {
      const degPull = degrees[i] > 0 ? kCenter : kCenter * 2.1;
      fx[i] -= xs[i] * degPull;
      fy[i] -= ys[i] * degPull;
    }

    const maxStep = 14 + 12 * temp;
    for (let i = 0; i < n; i += 1) {
      vxs[i] = (vxs[i] + fx[i]) * damping;
      vys[i] = (vys[i] + fy[i]) * damping;
      const mag = Math.sqrt(vxs[i] * vxs[i] + vys[i] * vys[i]);
      if (mag > maxStep) {
        const s = maxStep / mag;
        vxs[i] *= s;
        vys[i] *= s;
      }
      xs[i] += vxs[i];
      ys[i] += vys[i];
    }
  }

  // Grid-bucketed collision separation (stays fast even at 1,000+ nodes)
  const minClearance = 13;
  const cellSize = 28;
  const passes = n > 600 ? 2 : 5;
  for (let pass = 0; pass < passes; pass += 1) {
    const grid = new Map<string, number[]>();
    for (let i = 0; i < n; i += 1) {
      const key = `${Math.floor(xs[i] / cellSize)},${Math.floor(ys[i] / cellSize)}`;
      const bucket = grid.get(key);
      if (bucket) bucket.push(i);
      else grid.set(key, [i]);
    }

    for (let i = 0; i < n; i += 1) {
      const gx = Math.floor(xs[i] / cellSize);
      const gy = Math.floor(ys[i] / cellSize);
      for (let ox = -1; ox <= 1; ox += 1) {
        for (let oy = -1; oy <= 1; oy += 1) {
          const bucket = grid.get(`${gx + ox},${gy + oy}`);
          if (!bucket) continue;
          for (const j of bucket) {
            if (j <= i) continue;
            const dx = xs[j] - xs[i];
            const dy = ys[j] - ys[i];
            const dist = Math.sqrt(dx * dx + dy * dy) || 0.01;
            const needed = radii[i] + radii[j] + minClearance;
            if (dist < needed) {
              const push = (needed - dist) * 0.5;
              const nx = dx / dist;
              const ny = dy / dist;
              xs[i] -= nx * push;
              ys[i] -= ny * push;
              xs[j] += nx * push;
              ys[j] += ny * push;
            }
          }
        }
      }
    }
  }

  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i += 1) {
    cx += xs[i];
    cy += ys[i];
  }
  cx /= n;
  cy /= n;

  return sorted.map((entity, i) => ({
    entity,
    x: Math.round((xs[i] - cx) * 100) / 100,
    y: Math.round((ys[i] - cy) * 100) / 100,
    degree: degrees[i],
    radius: radii[i],
    clusterSeed: seeds[i],
  }));
}

function rectsOverlap(a: LabelPlacement, b: LabelPlacement): boolean {
  return !(
    a.x + a.width + 6 < b.x ||
    b.x + b.width + 6 < a.x ||
    a.y + a.height + 3 < b.y ||
    b.y + b.height + 3 < a.y
  );
}

export function selectVisibleLabels(params: {
  nodes: PositionedGraphNode[];
  zoom: number;
  selectedId: string | null;
  hoveredId: string | null;
  neighborIds: Set<string>;
  toScreen: (wx: number, wy: number) => { sx: number; sy: number };
  viewportWidth: number;
  viewportHeight: number;
}): LabelPlacement[] {
  const {
    nodes,
    zoom,
    selectedId,
    hoveredId,
    neighborIds,
    toScreen,
    viewportWidth,
    viewportHeight,
  } = params;

  const candidates: LabelPlacement[] = [];

  for (const node of nodes) {
    const id = node.entity.id;
    const isSelected = id === selectedId;
    const isHovered = id === hoveredId;
    const isNeighbor = neighborIds.has(id);

    let show = false;
    let priority = 0;

    if (isSelected) {
      show = true;
      priority = 1000;
    } else if (isHovered) {
      show = true;
      priority = 950;
    } else if (isNeighbor && selectedId) {
      show = zoom >= 0.72;
      priority = 700 + node.degree * 10;
    } else if (zoom < 1.05) {
      show = node.degree >= 6;
      priority = 300 + node.degree * 15;
    } else if (zoom < 1.6) {
      show = node.degree >= 3;
      priority = 200 + node.degree * 15;
    } else {
      show = true;
      priority = 100 + node.degree * 15;
    }

    if (!show) continue;

    const { sx, sy } = toScreen(node.x, node.y);
    if (sx < -60 || sx > viewportWidth + 60 || sy < -30 || sy > viewportHeight + 30) {
      continue;
    }

    const raw = node.entity.label;
    const text = raw.length > 26 ? `${raw.slice(0, 24)}…` : raw;
    const estWidth = Math.max(40, text.length * 6.2);
    const estHeight = 14;

    candidates.push({
      nodeId: id,
      text,
      x: sx + node.radius + 5,
      y: sy - estHeight * 0.5,
      width: estWidth,
      height: estHeight,
      priority,
    });
  }

  candidates.sort((a, b) => b.priority - a.priority);

  const accepted: LabelPlacement[] = [];
  const maxLabels = zoom < 1.05 ? 14 : zoom < 1.6 ? 34 : 90;

  for (const cand of candidates) {
    if (accepted.length >= maxLabels && cand.priority < 700) continue;
    let collides = false;
    for (const existing of accepted) {
      if (rectsOverlap(cand, existing)) {
        collides = true;
        break;
      }
    }
    if (!collides) {
      accepted.push(cand);
    }
  }

  return accepted;
}
