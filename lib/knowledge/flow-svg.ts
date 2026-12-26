import type { ResearchDiagram } from "@/lib/knowledge/schema";

/**
 * Draws one flow from a research dataset: boxes in rows, arrows with a number, and the same links in words below.
 * Every arrow has the same width, because the research records no quantities. Colours come from the Design Studio.
 */
const W = 196, LINE = 17, GAP_X = 26, GAP_Y = 58, PAD = 14, SIDE = 84;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const words = (s: string) => { const t = s.replace(/_/g, " ").trim(); return t.charAt(0).toUpperCase() + t.slice(1); };

function wrap(text: string, max = 23): string[] {
  const out: string[] = [];
  let line = "";
  for (const w of text.split(/\s+/)) { if (line && `${line} ${w}`.length > max) { out.push(line); line = w; } else line = line ? `${line} ${w}` : w; }
  return line ? [...out, line] : out;
}

/** Row of each box: as far down as its longest path from a starting box. A link that runs back up does not push a row down. */
export function flowRows(d: Pick<ResearchDiagram, "nodes" | "edges">): string[][] {
  const row = new Map<string, number>(), open = new Set<string>(), back = new Set<ResearchDiagram["edges"][number]>(), seen = new Set<string>();
  const visit = (id: string) => { open.add(id); seen.add(id); for (const e of d.edges) if (e.source === id) { if (open.has(e.target)) back.add(e); else if (!seen.has(e.target)) visit(e.target); } open.delete(id); };
  for (const n of d.nodes) if (!d.edges.some((e) => e.target === n.id)) visit(n.id);
  for (const n of d.nodes) if (!seen.has(n.id)) visit(n.id);
  for (const n of d.nodes) row.set(n.id, 0);
  for (let i = 0; i < d.nodes.length; i += 1) for (const e of d.edges) if (!back.has(e)) row.set(e.target, Math.max(row.get(e.target) ?? 0, (row.get(e.source) ?? 0) + 1));
  const rows: string[][] = [];
  for (const n of d.nodes) (rows[row.get(n.id)!] ??= []).push(n.id);
  return rows.filter(Boolean);
}

export function flowFigure(d: ResearchDiagram): string {
  const rows = flowRows(d), byId = new Map(d.nodes.map((n) => [n.id, n])), at = new Map<string, { x: number; y: number; h: number; r: number }>();
  const width = Math.max(...rows.map((r) => r.length * (W + GAP_X) - GAP_X)) + PAD * 2 + SIDE * 2;
  let y = PAD;
  rows.forEach((r, ri) => {
    const high = Math.max(...r.map((id) => wrap(byId.get(id)!.label).length)) * LINE + 34;
    r.forEach((id, i) => at.set(id, { x: (width - (r.length * (W + GAP_X) - GAP_X)) / 2 + i * (W + GAP_X), y, h: high, r: ri }));
    y += high + GAP_Y;
  });
  const height = y - GAP_Y + PAD;
  const outOf = new Map<string, number>(), into = new Map<string, number>(), count = (k: "source" | "target", id: string) => d.edges.filter((e) => e[k] === id).length;
  const port = (used: Map<string, number>, k: "source" | "target", id: string) => { const n = (used.get(id) ?? 0) + 1; used.set(id, n); return at.get(id)!.x + (W * n) / (count(k, id) + 1); };
  let around = 0;
  const lines = d.edges.map((e, i) => {
    const a = at.get(e.source)!, b = at.get(e.target)!, x1 = port(outOf, "source", e.source), x2 = port(into, "target", e.target);
    let path: string, mx: number, my: number;
    // A link that passes a whole row would vanish behind its boxes, so it goes round the side, like one that runs back up.
    if (b.r === a.r + 1) { const y1 = a.y + a.h, y2 = b.y - 7, c = (y1 + y2) / 2; path = `M${x1} ${y1}C${x1} ${c} ${x2} ${c} ${x2} ${y2}`; mx = (x1 + x2) / 2; my = c; }
    else if (b.r > a.r) {
      const lane = around++, far = Math.max(...[...at.values()].filter((q) => q.r > a.r && q.r < b.r).map((q) => q.x)) + W + 26 + (lane % 3) * 16, y1 = a.y + a.h, turn = b.y - 22 + (lane % 3) * 5;
      path = `M${x1} ${y1}V${y1 + 14 + (lane % 3) * 5}H${far}V${turn}H${x2}V${b.y - 7}`; mx = far; my = (y1 + b.y) / 2;
    } else { const lane = around++, side = -1, ax = side > 0 ? a.x + W : a.x, bx = (side > 0 ? b.x + W : b.x) + side * 7, edge = rows.flat().map((id) => at.get(id)!).filter((q) => q.r >= Math.min(a.r, b.r) && q.r <= Math.max(a.r, b.r)), rim = side > 0 ? Math.max(...edge.map((q) => q.x)) + W : Math.min(...edge.map((q) => q.x)), far = rim + side * (34 + (lane % 3) * 18), ay = a.y + a.h / 2 + ((lane % 3) - 1) * 12, by = b.y + b.h / 2 + ((lane % 3) - 1) * 12; path = `M${ax} ${ay}C${far} ${ay} ${far} ${by} ${bx} ${by}`; mx = (ax + bx + 6 * far) / 8; my = (ay + by) / 2; }
    return [`<path d="${path}" class="ks-flow-line" marker-end="url(#a-${d.id})"/>`, `<circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="10" class="ks-flow-dot"/><text x="${mx.toFixed(1)}" y="${(my + 4).toFixed(1)}" class="ks-flow-num">${i + 1}</text>`];
  });
  const boxes = d.nodes.map((n) => { const p = at.get(n.id)!, t = wrap(n.label); return `<rect x="${p.x}" y="${p.y}" width="${W}" height="${p.h}" rx="8" class="ks-flow-box"/>${t.map((l, i) => `<text x="${p.x + 12}" y="${p.y + 23 + i * LINE}" class="ks-flow-text">${esc(l)}</text>`).join("")}<text x="${p.x + 12}" y="${p.y + p.h - 9}" class="ks-flow-layer">${esc(n.layer)}</text>`; });
  const list = d.edges.map((e) => `<li>${esc(byId.get(e.source)!.label)} → ${esc(byId.get(e.target)!.label)}: ${esc(words(e.relation).toLowerCase())} <span class="ks-flow-layer">(${esc(e.layer)})</span></li>`).join("");
  const layers = Object.entries(d.layers).map(([k, v]) => `<li><b>${esc(k)}</b> ${esc(v)}</li>`).join("");
  return `<figure class="ks-flow"><figcaption><b>${esc(d.name)}</b> Every arrow has the same width, because the research records no amounts.</figcaption><div class="ks-flow-scroll" tabindex="0"><svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(d.name)}. The links are listed below."><defs><marker id="a-${d.id}" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" class="ks-flow-head"/></marker></defs>${lines.map((l) => l[0]).join("")}${boxes.join("")}${lines.map((l) => l[1]).join("")}</svg></div><details><summary>The ${d.edges.length} links in words</summary><ol>${list}</ol>${layers ? `<p>What the evidence letters mean</p><ul>${layers}</ul>` : ""}</details></figure>`;
}
