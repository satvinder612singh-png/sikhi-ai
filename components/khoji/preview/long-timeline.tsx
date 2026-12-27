"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { PaperLinks } from "@/components/khoji/paper-links";
import { useKhojiBase } from "@/components/khoji/preview/design-context";
import { EvidenceBadge } from "@/components/khoji/preview/record-panel";
import type { EvidenceClassification } from "@/lib/knowledge/schema";

export interface LongEvent { id: string; title: string; titlePa: string | null; year: number; label: string; summary: string; place: string | null; evidence: EvidenceClassification; world: boolean; chapter: string | null; draft: boolean }
const ERAS = [
  { id: "nanak", from: 1469, to: 1539, label: "Guru Nanak Dev Ji", years: "1469–1539" }, { id: "gurus", from: 1540, to: 1708, label: "The Gurus who followed", years: "1539–1708" },
  { id: "khalsa", from: 1709, to: 1798, label: "Struggle and the Misls", years: "1708–1799" }, { id: "raj", from: 1799, to: 1849, label: "Sikh rule", years: "1799–1849" },
  { id: "colonial", from: 1850, to: 1946, label: "Under British rule", years: "1849–1947" }, { id: "today", from: 1947, to: 2100, label: "Partition to today", years: "1947 on" },
];
const W = 1000;

export function LongTimeline({ events, last }: { events: LongEvent[]; last: number }) {
  const base = useKhojiBase();
  const [world, setWorld] = useState(false), [query, setQuery] = useState("");
  const q = query.trim().toLowerCase(), shown = useMemo(() => events.filter((e) => (world || !e.world) && (!q || [e.title, e.titlePa, e.summary, e.place].some((f) => f?.toLowerCase().includes(q)))), [events, world, q]);
  const x = (y: number) => 14 + ((y - 1469) / (last - 1469)) * (W - 28), stack = new Map<number, number>();
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  return (
    <div className="ks-page">
      <div className="ks-title"><h1>Timeline, 1469 to today</h1><p>{shown.length} dated events. Choose a dot or a period to go there.</p></div>
      <div className="ks-filters"><label className="ks-select"><span>Search</span><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="An event, person or place" /></label><label className="ks-check"><input type="checkbox" checked={world} onChange={(e) => setWorld(e.target.checked)} />Also show events in the wider world, 1469 to 1540</label></div>
      <div className="ks-chartscroll"><svg className="ks-band" viewBox={`0 0 ${W} 150`} role="img" aria-label="Every event along one line from 1469 to today">
        {ERAS.map((e, i) => { const a = x(e.from === 1469 ? 1469 : e.from - 1), b = x(Math.min(last, e.to)); return <g key={e.id} className="ks-era" onClick={() => go(`era-${e.id}`)}><rect x={a} y="0" width={b - a} height="126" data-odd={i % 2 || undefined} /><title>{e.label}</title></g>; })}
        <line x1="14" x2={W - 14} y1="126" y2="126" className="ks-gridline" />
        {shown.map((e) => { const bin = Math.round(x(e.year) / 9), n = stack.get(bin) ?? 0; stack.set(bin, n + 1); return <circle key={e.id} cx={bin * 9} cy={118 - Math.min(12, n) * 9} r="4" className={e.world ? "ks-banddot ks-banddot-world" : "ks-banddot"} onClick={() => go(`ev-${e.id}`)}><title>{`${e.label}: ${e.title}`}</title></circle>; })}
        {[1500, 1600, 1700, 1800, 1900, 2000].map((y) => <text key={y} x={x(y)} y="145" textAnchor="middle">{y}</text>)}
      </svg></div>
      <div className="ks-tabs" role="group" aria-label="Periods">{ERAS.map((e) => <button key={e.id} type="button" onClick={() => go(`era-${e.id}`)}>{e.label}</button>)}</div>
      {ERAS.map((era) => { const list = shown.filter((e) => e.year >= era.from && e.year <= era.to); return list.length ? <section key={era.id} id={`era-${era.id}`} className="ks-erasection"><h2>{era.label} <small>{era.years}</small></h2><ol>{list.map((e) => <li key={e.id} id={`ev-${e.id}`} data-world={e.world || undefined}><p className="ks-eventyear">{e.label}</p><div><h3><Link href={`${base}/map?node=${encodeURIComponent(e.id)}`}>{e.title}</Link></h3>{e.titlePa && <p lang="pa" className="ks-pa">{e.titlePa}</p>}<p>{e.summary}</p><p className="ks-badges"><EvidenceBadge value={e.evidence} />{e.world && <span className="ks-status">World event</span>}{e.draft && <span className="ks-status">Draft</span>}{e.place && <small>{e.place}</small>}{e.chapter && <Link href={`${base}/research/${e.chapter}`}>Read the chapter</Link>}<PaperLinks record={e.id} /></p></div></li>)}</ol></section> : null; })}
      {!shown.length && <p className="ks-empty">Nothing matches. <button type="button" className="ks-textbutton" onClick={() => setQuery("")}>Clear the search</button></p>}
    </div>
  );
}
