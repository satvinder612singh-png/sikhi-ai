"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Shown } from "@/lib/gurus/types";
import { entryHref, evidence, Marks } from "./parts";

type Base = { world: string; near: string; rivers: string };
type Con = "life" | "region" | "world" | "place";
const VIEWS = { goindwal: ["Goindwal and the Beas", 75.05, 31.52, 1.7, 1.6], punjab: ["Punjab", 75.4, 31.2, 8, 1.6], india: ["North India", 80, 28.2, 24, 1.6], world: ["The world", 10, 14, 270, 2] } as const;
type View = keyof typeof VIEWS;
const NAMES: Record<Con, string> = { life: "Life of the Gurus", region: "Punjab and its rulers", world: "Elsewhere in the world", place: "A place in the research" }, ORDER: Con[] = ["life", "region", "world", "place"];
const conOf = (e: Shown): Con => (e.kind === "place" ? "place" : e.con ?? "life");
const nameOf = (e: Shown) => (e.kind === "place" ? e.title.split(/[,(]/)[0].trim() : e.f.find(([a]) => a === "Shown on the map at")?.[1] ?? e.title);
const called = (names: string[]) => (names.length > 4 ? `${names[0]} and ${names.length - 1} other places` : names.join(", "));
export type Spot = { x: number; y: number; items: Shown[]; con: Con; names: string[] };
/** Records that would touch on the screen share one mark, so that none of them is hidden under another. */
export function spots(items: Shown[], view: View, width: number, gap = 30): Spot[] {
  const [, lon, lat, span, ratio] = VIEWS[view], squeeze = view === "world" ? 1 : Math.cos((lat * Math.PI) / 180), px = width / span, out: Spot[] = [];
  for (const e of [...items].sort((a, b) => ORDER.indexOf(conOf(a)) - ORDER.indexOf(conOf(b)) || a.n - b.n)) {
    const x = width / 2 + (e.lon! - lon) * px, y = width / ratio / 2 - ((e.lat! - lat) * px) / squeeze;
    if (x < 6 || y < 6 || x > width - 6 || y > width / ratio - 6) continue;
    const at = out.find((s) => Math.hypot(s.x - x, s.y - y) < gap), name = nameOf(e);
    if (at) { at.items.push(e); if (!at.names.includes(name)) at.names.push(name); } else out.push({ x, y, items: [e], con: conOf(e), names: [name] });
  }
  return out;
}
/** Names are written only where there is room. The others show when a mark is chosen. */
function labels(list: Spot[], width: number) {
  const taken = list.map((s) => [s.x - 13, s.y - 13, s.x + 13, s.y + 13]), show = new Map<Spot, "left" | "right">();
  for (const s of [...list].sort((a, b) => ORDER.indexOf(a.con) - ORDER.indexOf(b.con) || b.items.length - a.items.length)) {
    const w = s.names[0].length * 7.6 + 6;
    for (const side of ["right", "left"] as const) {
      const x = side === "right" ? s.x + 16 : s.x - 16 - w, box = [x, s.y - 10, x + w, s.y + 10];
      if (box[0] < 2 || box[2] > width - 2 || taken.some((t) => t[0] < box[2] && t[2] > box[0] && t[1] < box[3] && t[3] > box[1])) continue;
      taken.push(box); show.set(s, side); break;
    }
  }
  return show;
}

export function GuruMap({ items }: { items: Shown[] }) {
  const all = items.filter((e) => typeof e.lat === "number" && typeof e.lon === "number"), years = all.flatMap((e) => (e.kind === "event" && e.y ? [e.y] : [])), from = Math.min(...years), to = Math.max(...years);
  const [view, setView] = useState<View>("punjab"), [year, setYear] = useState(to), [off, setOff] = useState<Con[]>([]), [chosen, setChosen] = useState<string | null>(null), [base, setBase] = useState<Base | null>(null), [failed, setFailed] = useState(false), [width, setWidth] = useState(0), box = useRef<HTMLDivElement>(null);
  useEffect(() => { fetch("/maps/natural-earth.json").then((r) => (r.ok ? r.json() : Promise.reject(new Error()))).then(setBase).catch(() => setFailed(true)); }, []);
  useEffect(() => { const el = box.current; if (!el) return; const o = new ResizeObserver(() => setWidth(el.clientWidth)); o.observe(el); return () => o.disconnect(); }, []);
  if (!all.length) return <p>There is no place with a checked position yet.</p>;
  const kinds = ORDER.filter((c) => all.some((e) => conOf(e) === c)), now = all.filter((e) => !off.includes(conOf(e)) && (e.kind === "place" || !e.y || e.y <= year));
  const [, lon, lat, span, ratio] = VIEWS[view], squeeze = view === "world" ? 1 : Math.cos((lat * Math.PI) / 180), high = (span * squeeze) / ratio, list = width ? spots(now, view, width) : [], shown = labels(list, width);
  const open = list.find((s) => s.items.some((e) => e.id === chosen)) ?? null, rows = open ? [...open.items].sort((a, b) => (a.y ?? 0) - (b.y ?? 0) || a.n - b.n) : [];
  return (
    <div className="gr-map">
      <div className="wd-levels" role="group" aria-label="Part of the map">{(Object.keys(VIEWS) as View[]).map((v) => <button key={v} type="button" aria-pressed={v === view} onClick={() => { setView(v); setChosen(null); }}>{VIEWS[v][0]}</button>)}</div>
      <fieldset className="gr-filter"><legend>Show</legend>{kinds.map((c) => <label key={c}><input type="checkbox" checked={!off.includes(c)} onChange={(e) => setOff(e.target.checked ? off.filter((x) => x !== c) : [...off, c])} /><i data-con={c} aria-hidden="true" />{NAMES[c]}</label>)}</fieldset>
      {years.length > 1 && <label className="gr-year">Events up to <b>{year}</b><input type="range" min={from} max={to} value={year} onChange={(e) => setYear(Number(e.target.value))} aria-valuetext={`Up to ${year}`} /></label>}
      <div className="gr-canvas" ref={box} style={{ aspectRatio: ratio }} role="group" aria-label={`Map: ${VIEWS[view][0]}`}>
        {base && <svg viewBox={`${(lon - span / 2) * squeeze} ${-lat - high / 2} ${span * squeeze} ${high}`} aria-hidden="true"><g transform={`scale(${squeeze} 1)`}><path className="land" fillRule="evenodd" d={view === "world" ? base.world : base.near} />{view !== "world" && <path className="river" d={base.rivers} />}</g></svg>}
        {list.map((s) => <button key={s.items[0].id} type="button" className="gr-spot" data-con={s.con} aria-pressed={s === open} aria-label={`${called(s.names)}: ${s.items.length} ${s.items.length === 1 ? "record" : "records"}`} title={called(s.names)} style={{ left: s.x, top: s.y }} onClick={() => setChosen(s === open ? null : s.items[0].id)}><i aria-hidden="true" /><span aria-hidden="true">{s.items.length > 1 ? s.items.length : ""}</span></button>)}
        {list.map((s) => shown.has(s) && <span key={`${s.items[0].id}-name`} className="gr-name" data-side={shown.get(s)} aria-hidden="true" style={{ left: s.x, top: s.y }}>{s.names[0]}</span>)}
        {failed && <p className="gr-failed">The map drawing did not load. The marks still work.</p>}
      </div>
      <div aria-live="polite" className="gr-found">
        {open ? <><h2>{called(open.names)}</h2>{open.names.length > 4 && <p className="dr-muted">These are close together on this map. Choose a nearer part of the map to see them apart.</p>}<ul className="gr-list">{rows.map((e) => <li key={e.id}>{e.date && <b>{e.date}. </b>}<Link href={entryHref(e)} prefetch={false}>{e.title}</Link><small>{NAMES[conOf(e)]}{evidence(e.ev) && `. ${evidence(e.ev)}`} <Marks e={e} /></small></li>)}</ul></> : <p>Choose a mark to see what happened there.</p>}
      </div>
      <p className="dr-muted">Marks that are near each other, or share a date, are not always connected. No borders or travel routes are drawn, because we do not have a reliable source for them. Rivers follow their modern courses.</p>
      <p className="dr-muted">Land and rivers: Natural Earth, public domain. Positions of towns: <a className="wd-link" href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">GeoNames</a>, CC BY 4.0, and the sources named in each place record.</p>
    </div>
  );
}
