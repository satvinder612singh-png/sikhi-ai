"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { List, Maximize2, Minimize2, Minus, Moon, Network, Palette, Plus, RotateCcw, Search, Sun, X } from "lucide-react";
import { useKhojiDesign } from "@/components/khoji/preview/design-context";
import { RecordPanel, type RecordData } from "@/components/khoji/preview/record-panel";
import { useCanvasView, useFullscreen, type CanvasView } from "@/components/khoji/preview/use-canvas-view";
import { GRAPH_LOOKS } from "@/lib/khoji-design/graph-looks";
import { alpha, CATEGORIES, categoryOf, color, num, text, type CategoryId } from "@/lib/khoji-design/settings";
import { FRONT, placeNodes, TOPICS, type PlacedNode } from "@/lib/khoji-design/topics";

const LOOK_KEY = "khoji-graph-look";
const matches = (q: string, ...fields: (string | null | undefined)[]) => fields.some((f) => f?.toLowerCase().includes(q));

export function KnowledgeMap({ data, initialId }: { data: RecordData; initialId: string | null }) {
  const { settings, side } = useKhojiDesign(), { box, full, toggle } = useFullscreen();
  const [selected, setSelected] = useState<string | null>(initialId), [hovered, setHovered] = useState<string | null>(null);
  const [off, setOff] = useState<Set<CategoryId>>(new Set()), [query, setQuery] = useState(""), [listView, setListView] = useState(false), [gurmukhi, setGurmukhi] = useState(false);
  const [focus, setFocus] = useState<Set<string> | null>(null), [folded, setFolded] = useState<Set<string>>(new Set());
  const [phone, setPhone] = useState(false); useEffect(() => setPhone(window.matchMedia("(max-width: 640px)").matches), []);
  const [showLoose, setShowLoose] = useState(false), [lookId, setLookId] = useState<string | null>(null), [single, setSingle] = useState(false), [picker, setPicker] = useState(false);
  // A frame in the Design Studio always shows the design being made, not this reader’s own choice.
  useEffect(() => { if (window.parent !== window) return; try { const k = JSON.parse(localStorage.getItem(LOOK_KEY) ?? "null"); if (GRAPH_LOOKS.some((l) => l.id === k?.look)) setLookId(k.look); setSingle(Boolean(k?.single)); } catch { /* nothing kept */ } }, []);
  const choose = (look: string | null, one: boolean) => { setLookId(look); setSingle(one); try { localStorage.setItem(LOOK_KEY, JSON.stringify({ look, single: one })); } catch { /* private window */ } };
  const look = GRAPH_LOOKS.find((l) => l.id === lookId) ?? null, tone = look?.side ?? side;

  const byId = useMemo(() => new Map(data.entities.map((e) => [e.id, e])), [data.entities]);
  const near = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const r of data.relations) { if (!byId.has(r.sourceId) || !byId.has(r.targetId)) continue; (m.get(r.sourceId) ?? m.set(r.sourceId, new Set()).get(r.sourceId)!).add(r.targetId); (m.get(r.targetId) ?? m.set(r.targetId, new Set()).get(r.targetId)!).add(r.sourceId); }
    return m;
  }, [data.relations, byId]);

  /** Records that hang on a folded record alone are tucked away behind it. */
  const hidden = useMemo(() => { const h = new Set<string>(); for (const f of folded) for (const n of near.get(f) ?? []) if (near.get(n)!.size === 1) h.add(n); return h; }, [folded, near]);
  const shown = useMemo(() => data.entities.filter((e) => {
    if (off.has(categoryOf(e)) || hidden.has(e.id)) return false;
    if (focus) return focus.has(e.id) || e.id === selected;
    return showLoose || near.has(e.id) || e.id === selected;
  }), [data.entities, off, hidden, focus, showLoose, near, selected]);
  const spacing = num(settings, "clusterSpacing"), closeness = num(settings, "graphDensity");
  const { nodes, centres } = useMemo(() => placeNodes(shown, data.relations, spacing, closeness, phone), [shown, data.relations, spacing, closeness, phone]);
  const placed = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const edges = useMemo(() => {
    const seen = new Set<string>(), out: { a: PlacedNode; b: PlacedNode; disputed: boolean }[] = [];
    for (const r of data.relations) { const a = placed.get(r.sourceId), b = placed.get(r.targetId), key = [r.sourceId, r.targetId].sort().join("|"); if (!a || !b || a === b || seen.has(key)) continue; seen.add(key); out.push({ a, b, disputed: r.evidenceClassification === "disputed" }); }
    return out;
  }, [data.relations, placed]);
  const paint = { ink: look?.ink ?? color(settings, "ink", side), bg: look?.bg ?? color(settings, "bg", side), accent: look?.accent ?? color(settings, "accent", side) }, onlyTint = single ? paint.accent : null;
  const styles = useMemo(() => Object.fromEntries(CATEGORIES.map((c) => [c.id, onlyTint ?? color(settings, `node.${c.id}`, tone)])) as Record<CategoryId, string>, [settings, tone, onlyTint]);
  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? data.entities.filter((e) => matches(q, e.label, e.labelPa, e.summary, ...e.aliases)).sort((a, b) => Number(matches(q, b.label, b.labelPa)) - Number(matches(q, a.label, a.labelPa)) || (near.get(b.id)?.size ?? 0) - (near.get(a.id)?.size ?? 0)) : [];
  }, [query, data.entities, near]);

  const move = num(settings, "animation") / 100, scale = num(settings, "nodeSize"), labelShare = num(settings, "graphLabels") / 100;
  const { ink, bg, accent } = paint, lineWidth = num(settings, "edgeWidth"), lineAlpha = num(settings, "edgeOpacity") / 100;
  const heading = text(settings, "headingFont") === "sans" || text(settings, "headingFont") === "system" ? '"Segoe UI", system-ui, sans-serif' : 'Georgia, "Times New Roman", serif';
  const spots = useRef<{ id: string; x: number; y: number; r: number }[]>([]), blend = useRef(0), lit = useRef<Set<string> | null>(null), whole = useRef(1);

  const draw = useCallback((ctx: CanvasRenderingContext2D, v: CanvasView, { w, h }: { w: number; h: number }, time: number) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    const active = hovered ?? selected, live = active && placed.has(active) ? new Set([active, ...(near.get(active) ?? [])]) : null;
    if (live) lit.current = live;
    blend.current += ((live ? 1 : 0) - blend.current) * (move ? 0.16 : 1);
    if (Math.abs((live ? 1 : 0) - blend.current) < 0.01) blend.current = live ? 1 : 0;
    const fade = 1 - blend.current * 0.8, bright = (id: string) => !lit.current || lit.current.has(id);
    // “close” is 1 when the whole map is in view and grows as you come nearer. Sizes follow it, never the bare zoom, so nothing shrinks away.
    const close = v.k / whole.current, grow = Math.min(1.7, Math.max(0.9, close ** 0.34)) * (w < 620 ? 0.78 : 1);
    const at = (n: PlacedNode) => { const s = move * 3, t = time / 1000; return { x: v.x + (n.x + Math.sin(t * 0.32 + n.phase) * s) * v.k, y: v.y + (n.y + Math.cos(t * 0.27 + n.phase * 1.7) * s) * v.k }; };
    /** 1: stands in front with a name. 0: a faint speck in the background until you come closer. */
    const lead = w < 620 ? 2 : FRONT, forward = (n: PlacedNode) => (focus || n.rank < lead || live?.has(n.id) ? 1 : Math.max(0, Math.min(1, (close - 1.12 - (n.rank - lead) * 0.045) / 0.4)));

    // Each topic has its own soft ground, and the centre has rings around it.
    if (!focus) for (const [id, c] of centres) {
      if (!c.count) continue;
      const x = v.x + c.x * v.k, y = v.y + c.y * v.k, r = (c.reach + 46) * v.k;
      if (x + r < 0 || x - r > w || y + r < 0 || y - r > h) continue;
      const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r); g.addColorStop(0, alpha(accent, id === "centre" ? 0.16 : 0.1)); g.addColorStop(0.75, alpha(accent, 0.045)); g.addColorStop(1, alpha(accent, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    const middle = placed.get("guru-nanak");
    if (middle && !focus) { const p = at(middle); for (const [i, r] of [36, 47, 60].entries()) { ctx.strokeStyle = alpha(accent, (0.5 - i * 0.14) * fade); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(p.x, p.y, r * scale * grow, 0, Math.PI * 2); ctx.stroke(); } }

    const pos = new Map(nodes.map((n) => [n.id, at(n)])), front = new Map(nodes.map((n) => [n.id, forward(n)]));
    for (const strong of [false, true]) {
      for (const e of edges) {
        const on = Boolean(live && active && (e.a.id === active || e.b.id === active)), show = Math.min(front.get(e.a.id)!, front.get(e.b.id)!);
        if (on !== strong || show < 0.05) continue;
        const a = pos.get(e.a.id)!, b = pos.get(e.b.id)!;
        if (Math.max(a.x, b.x) < 0 || Math.min(a.x, b.x) > w || Math.max(a.y, b.y) < 0 || Math.min(a.y, b.y) > h) continue;
        ctx.strokeStyle = strong ? alpha(accent, 0.8) : alpha(ink, lineAlpha * fade * show); ctx.lineWidth = lineWidth * (strong ? 2 : 1.15);
        // Links bow gently, so two that cross are easy to tell apart.
        ctx.setLineDash(e.disputed ? [4, 4] : []); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo((a.x + b.x) / 2 + (b.y - a.y) * 0.1, (a.y + b.y) / 2 - (b.x - a.x) * 0.1, b.x, b.y); ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    spots.current = [];
    for (const n of [...nodes].sort((a, b) => b.rank - a.rank)) {
      const p = pos.get(n.id)!, f = front.get(n.id)!, r = (1.6 + (n.r - 1.6) * f) * scale * grow;
      if (p.x < -30 || p.x > w + 30 || p.y < -30 || p.y > h + 30) continue;
      const tint = styles[categoryOf(byId.get(n.id)!)];
      ctx.globalAlpha = (bright(n.id) ? 1 : fade) * (0.42 + 0.58 * f);
      if (f > 0.4) { ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(p.x, p.y, r + 2.4, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = tint; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      if (n.rank === 0 && f === 1 && n.id !== "guru-nanak") { ctx.strokeStyle = tint; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(p.x, p.y, r + 5, 0, Math.PI * 2); ctx.stroke(); }
      if (n.id === selected || folded.has(n.id)) { ctx.strokeStyle = n.id === selected ? accent : alpha(ink, 0.6); ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(p.x, p.y, r + 6, 0, Math.PI * 2); ctx.stroke(); }
      ctx.globalAlpha = 1;
      if (f > 0.4) spots.current.push({ id: n.id, x: p.x, y: p.y, r });
    }

    const taken: [number, number, number, number][] = spots.current.map((s) => [s.x - s.r, s.y - s.r, s.x + s.r, s.y + s.r]);
    const free = (b: [number, number, number, number]) => !taken.some((t) => b[0] < t[2] + 3 && b[2] + 3 > t[0] && b[1] < t[3] + 1 && b[3] + 1 > t[1]);
    ctx.textBaseline = "middle"; ctx.textAlign = "center"; ctx.lineJoin = "round";
    // Topic names stand back once you are among the single records.
    const topicAlpha = Math.max(0.25, Math.min(1, 1.6 - (close - 1) * 0.5)) * (1 - blend.current * 0.6);
    if (!focus) {
      const full = Math.min(23, (w < 620 ? 13 : w < 1000 ? 16 : 18) * Math.max(1, close ** 0.2)), names: typeof taken = [], hits = (list: typeof taken, b: (typeof taken)[number]) => list.some((t) => b[0] < t[2] + 4 && b[2] + 4 > t[0] && b[1] < t[3] + 2 && b[3] + 2 > t[1]);
      for (const t of TOPICS) {
        const c = centres.get(t.id), at = c && { x: v.x + c.x * v.k, y: v.y + c.nameY * v.k + (c.y > 0 ? 14 : -14) }, out = c && c.y > 0 ? 1 : -1;
        if (!c?.count || !at || at.y < 4 || at.y > h - 4) continue;
        // Near its group, the name takes the closest spot clear of dots and of other names. It may cross a dot, but never another name.
        let best: { x: number; y: number; size: number; box: (typeof taken)[number]; cost: number } | null = null;
        for (const size of [full, full * 0.86]) { ctx.font = `600 ${size}px ${heading}`; const half = ctx.measureText(t.label).width / 2;
          for (let dy = -3; dy <= 6; dy += 1) for (let dx = -3; dx <= 3; dx += 1) {
            const x = Math.max(half + 8, Math.min(w - half - 8, at.x + dx * 24)), y = Math.max(size * 0.6, Math.min(h - size * 0.6, at.y + out * dy * 9)), box: (typeof taken)[number] = [x - half, y - size * 0.6, x + half, y + size * 0.6];
            if (hits(names, box)) continue;
            const cost = Math.hypot(x - at.x, y - at.y) + (hits(taken, box) ? 70 : 0) + (size < full ? 12 : 0);
            if (!best || cost < best.cost) best = { x, y, size, box, cost };
          } }
        if (!best) continue;
        names.push(best.box); ctx.font = `600 ${best.size}px ${heading}`; ctx.lineWidth = 5; ctx.strokeStyle = alpha(bg, 0.85); ctx.strokeText(t.label, best.x, best.y); ctx.fillStyle = alpha(accent, topicAlpha); ctx.fillText(t.label, best.x, best.y);
      }
      taken.push(...names);
    }
    const wrap = (name: string, font: string, room: number) => { ctx.font = font; const wide = (t: string) => ctx.measureText(t).width; if (wide(name) <= room) return [name];
      // Two lines of nearly equal length, so no short word is left alone on the second.
      const parts = name.split(" "), cut = (t: string) => { if (wide(t) <= room) return t; const w = t.split(" "); while (w.length > 1 && wide(`${w.join(" ")}…`) > room) w.pop(); return `${w.join(" ").replace(/[\s,(—–-]+$/, "")}…`; };
      const full = wide(name), whole2 = full / 2 <= room * 0.96; let at = 1, best = Infinity;
      for (let i = 1; i < parts.length; i += 1) { const a = wide(parts.slice(0, i).join(" ")), b = full - a, score = whole2 ? Math.max(a, b) : a > room ? Infinity : -a; if (score < best) { best = score; at = i; } }
      return parts.length > 1 ? [parts.slice(0, at).join(" "), cut(parts.slice(at).join(" "))] : [cut(name)]; };
    const limit = Math.round((14 + labelShare * 130) * Math.min(3, close ** 1.2) * Math.min(1, w / 1000)), order = [...spots.current].sort((a, b) => Number(b.id === active) - Number(a.id === active) || Number(bright(b.id) && Boolean(live)) - Number(bright(a.id) && Boolean(live)) || b.r - a.r);
    let used = 0;
    for (const s of order) {
      const own = s.id === active, neighbour = Boolean(live?.has(s.id)), hub = s.id === "guru-nanak";
      if (!own && !neighbour && !hub && (labelShare === 0 || used >= limit || (live && blend.current > 0.5))) continue;
      const e = byId.get(s.id)!, name = (gurmukhi && e.labelPa) || e.label, px = own || hub ? 15.5 : s.r > 10 ? 14 : 13, font = `${own || hub ? 700 : 500} ${px * (w < 620 ? 0.88 : 1)}px "Segoe UI", system-ui, "Noto Sans Gurmukhi", sans-serif`, lines = wrap(name, font, own || hub ? 260 : 150), tw = Math.max(...lines.map((l) => ctx.measureText(l).width)), th = lines.length * px * 1.2;
      // Under the dot first, then over it, then to either side.
      const under = s.r + 5, spotsFor: [number, number][] = [[s.x, s.y + under + th / 2], [s.x, s.y - under - th / 2], [s.x + s.r + 7 + tw / 2, s.y], [s.x - s.r - 7 - tw / 2, s.y]];
      const boxAt = ([x, y]: [number, number]): [number, number, number, number] => [x - tw / 2, y - th / 2, x + tw / 2, y + th / 2], inside = (b: number[]) => b[0] > 4 && b[2] < w - 4 && b[1] > 2 && b[3] < h - 2;
      const spot = spotsFor.find((p) => { const b = boxAt(p); return inside(b) && free(b); }) ?? (own || hub ? spotsFor[0] : null);
      if (!spot) continue;
      taken.push(boxAt(spot)); if (!own && !neighbour) used += 1;
      lines.forEach((l, i) => { const y = spot[1] + (i - (lines.length - 1) / 2) * px * 1.2; ctx.lineWidth = 4; ctx.strokeStyle = alpha(bg, 0.9); ctx.strokeText(l, spot[0], y); ctx.fillStyle = alpha(ink, own || neighbour || hub ? 1 : 0.9); ctx.fillText(l, spot[0], y); });
    }
  }, [nodes, edges, centres, placed, near, byId, styles, hovered, selected, folded, focus, gurmukhi, move, scale, labelShare, ink, bg, accent, lineWidth, lineAlpha, heading]);

  const settling = hovered !== null || blend.current > 0.01 && !selected;
  const [least, setLeast] = useState(0.1), c = useCanvasView({ min: least, max: 6, draw, alive: move > 0 || settling });
  const fit = useCallback((now = false) => {
    const { w, h } = c.size.current;
    if (!w || !nodes.length) return;
    const names = focus ? [] : [...centres.values()].filter((t) => t.count && t.nameY).map((t) => t.nameY), xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys, ...names), y1 = Math.max(...ys, ...names);
    const k = Math.min(focus ? 1.6 : 3, Math.min((w - (w < 620 ? 40 : 90)) / Math.max(1, x1 - x0), (h - 70) / Math.max(1, y1 - y0)));
    // You can step back a little past the whole map, but never so far that the dots get lost.
    whole.current = k; setLeast(k * 0.85);
    // A phone opens a little closer, around the centre, so the first names can be read at once.
    const near1 = w < 620 && !focus && now ? k * 1.35 : k;
    c.go({ k: near1, x: w / 2 - ((x0 + x1) / 2) * near1, y: h / 2 - ((y0 + y1) / 2) * near1 }, now);
  }, [c.go, c.size, nodes, centres, focus]); // eslint-disable-line react-hooks/exhaustive-deps
  const fly = useCallback((id: string) => { const n = placed.get(id), { w, h } = c.size.current; if (n) { const k = Math.max(whole.current * 2.4, c.view.current.k); c.go({ k, x: w / 2 - n.x * k, y: h / 2 - n.y * k }); } }, [placed, c.go, c.size, c.view]); // eslint-disable-line react-hooks/exhaustive-deps
  const first = useRef(true);
  useEffect(() => { if (!c.ready) return; if (first.current && initialId && placed.has(initialId)) fly(initialId); else fit(first.current); first.current = false; }, [c.ready, fit]); // eslint-disable-line react-hooks/exhaustive-deps

  const select = useCallback((id: string | null, go = false) => {
    setSelected(id); setHovered(null);
    const url = new URL(window.location.href); if (id) url.searchParams.set("node", id); else url.searchParams.delete("node"); window.history.replaceState(null, "", url);
    if (id && go) { const e = byId.get(id); if (e) setOff((o) => { const n = new Set(o); n.delete(categoryOf(e)); return n; }); setTimeout(() => fly(id), 30); }
  }, [byId, fly]);
  const hit = (e: React.PointerEvent | React.MouseEvent) => { const b = c.canvas.current!.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best: string | null = null, d = 10; for (const s of spots.current) { const g = Math.hypot(s.x - x, s.y - y) - s.r; if (g < d) { d = g; best = s.id; } } return best; };
  const openFrom = (id: string) => setFocus((f) => new Set([...(f ?? []), id, ...(near.get(id) ?? [])]));
  const singles = selected ? [...(near.get(selected) ?? [])].filter((n) => near.get(n)!.size === 1).length : 0;

  return (
    <div className="ks-page ks-wide">
      <div className="ks-title"><h1>Knowledge Map</h1><p>{shown.length} records and {edges.length} connections, grouped by topic. The best connected stand in front; zoom in and the others come forward. A dashed line is a disputed connection.</p></div>
      <div ref={box} className={`ks-stage${full ? " is-full" : ""}`}>
        <div className="ks-tools">
          <div className="ks-search">
            <Search aria-hidden="true" /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && found[0]) { select(found[0].id, true); setQuery(""); } }} placeholder="Search in English or ਗੁਰਮੁਖੀ" aria-label="Search the map" />
            {query.trim() && <ul className="ks-results">{found.slice(0, 9).map((e) => <li key={e.id}><button type="button" onClick={() => { select(e.id, true); setQuery(""); }}><i style={{ background: styles[categoryOf(e)] }} />{e.label}{e.labelPa && <span lang="pa">{e.labelPa}</span>}</button></li>)}{!found.length && <li className="ks-empty">Nothing found.</li>}</ul>}
          </div>
          <div className="ks-toolbuttons">
            <button type="button" className="ks-button" aria-pressed={gurmukhi} onClick={() => setGurmukhi(!gurmukhi)}>{gurmukhi ? "English names" : <span lang="pa">ਗੁਰਮੁਖੀ</span>}</button>
            {focus && <button type="button" className="ks-button" onClick={() => setFocus(null)}><RotateCcw />Whole map</button>}
            <button type="button" className="ks-icon" aria-label="Zoom out" onClick={() => c.zoomAt(1 / 1.4)}><Minus /></button>
            <button type="button" className="ks-icon" aria-label="Zoom in" onClick={() => c.zoomAt(1.4)}><Plus /></button>
            <button type="button" className="ks-button" onClick={() => fit()}>Fit</button>
            <button type="button" className="ks-icon" aria-label={listView ? "Show the map" : "Show as a list"} title={listView ? "Map" : "List"} onClick={() => setListView(!listView)}>{listView ? <Network /> : <List />}</button>
            <button type="button" className="ks-icon" aria-label={full ? "Leave full screen" : "Full screen"} title="Full screen" onClick={toggle}>{full ? <Minimize2 /> : <Maximize2 />}</button>
          </div>
        </div>
        <div className="ks-key" role="group" aria-label="Show or hide kinds of record">
          {CATEGORIES.map((k) => <button key={k.id} type="button" aria-pressed={!off.has(k.id)} onClick={() => setOff((o) => { const n = new Set(o); if (n.has(k.id)) n.delete(k.id); else n.add(k.id); return n; })}><i style={{ background: styles[k.id] }} />{k.label}</button>)}
          <button type="button" aria-pressed={showLoose} onClick={() => setShowLoose(!showLoose)}>Records with no links yet</button>
        </div>
        <div className="ks-split">
          <div className="ks-canvasbox ks-tall">
            {!listView && <div className="ks-maptype ks-graphlook">
              <button type="button" className="ks-maptype-open" aria-expanded={picker} aria-label="Colours of this map" onClick={() => setPicker(!picker)}><GraphSwatch bg={bg} ink={ink} dots={[styles.person, styles.place, styles.event, styles.gurbani]} accent={accent} /><span><Palette aria-hidden="true" />Colours</span></button>
              {picker && <div className="ks-maptype-panel" role="group" aria-label="Colours of this map">
                <button type="button" className="ks-icon ks-panel-close" aria-label="Close" onClick={() => setPicker(false)}><X /></button>
                <h3>Colours of this map</h3><p className="ks-meta">Only this map changes.</p>
                {(["dark", "light"] as const).map((s) => <div key={s}><h4>{s === "dark" ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}{s === "dark" ? "Dark" : "Light"}</h4><div className="ks-maptype-list ks-threes">{GRAPH_LOOKS.filter((l) => l.side === s).map((l) => <button key={l.id} type="button" aria-pressed={l.id === lookId} onClick={() => choose(l.id, single)}><GraphSwatch bg={l.bg} ink={l.ink} accent={l.accent} dots={single ? [l.accent] : [color(settings, "node.person", s), color(settings, "node.place", s), color(settings, "node.event", s), color(settings, "node.gurbani", s)]} /><span>{l.label}</span></button>)}</div></div>)}
                <h4>Dots</h4><div className="ks-actions" role="group" aria-label="Colour of the dots"><button type="button" className="ks-button" aria-pressed={!single} onClick={() => choose(lookId, false)}>By kind</button><button type="button" className="ks-button" aria-pressed={single} onClick={() => choose(lookId, true)}>One colour</button></div>
                {(lookId || single) && <button type="button" className="ks-textbutton" onClick={() => choose(null, false)}>Same as the rest of Khoji</button>}
              </div>}
            </div>}
            {listView ? (
              <div className="ks-list">{CATEGORIES.map((k) => { const items = shown.filter((e) => categoryOf(e) === k.id && (!query.trim() || found.includes(e))); return items.length ? <section key={k.id}><h2>{k.label} ({items.length})</h2><ul>{items.sort((a, b) => a.label.localeCompare(b.label)).map((e) => <li key={e.id}><button type="button" className="ks-textbutton" onClick={() => select(e.id)}>{e.label}</button>{e.labelPa && <span lang="pa"> {e.labelPa}</span>}</li>)}</ul></section> : null; })}</div>
            ) : (
              <canvas ref={c.attach} tabIndex={0} role="application" aria-label="Knowledge map. Drag to move, scroll to zoom, or use the list button for a text version." style={{ cursor: hovered ? "pointer" : "grab" }} {...c.handlers}
                onPointerMove={(e) => { c.handlers.onPointerMove(e); if (e.pointerType === "mouse" && !e.buttons) { const h = hit(e); if (h !== hovered) setHovered(h); } }} onPointerLeave={() => setHovered(null)} onClick={(e) => { if (!c.wasDrag()) select(hit(e)); }} onDoubleClick={(e) => { const h = hit(e); if (h) openFrom(h); }} />
            )}
          </div>
          {selected && byId.has(selected) && <RecordPanel id={selected} data={data} from="map" onSelect={(id) => select(id, true)} onClose={() => select(null)} actions={<>
            <button type="button" className="ks-button" onClick={() => (focus ? openFrom(selected) : setFocus(new Set([selected, ...(near.get(selected) ?? [])])))}>{focus ? "Add its connections" : "Show only its connections"}</button>
            {singles > 0 && <button type="button" className="ks-button" onClick={() => setFolded((f) => { const n = new Set(f); if (n.has(selected)) n.delete(selected); else n.add(selected); return n; })}>{folded.has(selected) ? "Unfold" : "Fold"} {singles} single {singles === 1 ? "link" : "links"}</button>}
          </>} />}
        </div>
      </div>
    </div>
  );
}

function GraphSwatch({ bg, ink, accent, dots }: { bg: string; ink: string; accent: string; dots: string[] }) {
  const at: [number, number, number][] = [[14, 16, 5], [50, 14, 4], [12, 44, 4], [52, 46, 5]];
  return <svg className="ks-swatch" viewBox="0 0 64 64" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="64" height="64" fill={bg} />{at.map(([x, y]) => <line key={`${x}${y}`} x1="32" y1="31" x2={x} y2={y} stroke={ink} strokeOpacity="0.4" />)}<circle cx="32" cy="31" r="8" fill={accent} />{at.map(([x, y, r], i) => <circle key={`${x}.${y}`} cx={x} cy={y} r={r} fill={dots[i % dots.length]} />)}</svg>;
}
