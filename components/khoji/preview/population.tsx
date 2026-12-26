"use client";

import React, { useState } from "react";
import type { PopulationPlace, PopulationPoint } from "@/lib/knowledge/private-studies";

const say = (n: number) => n.toLocaleString("en-GB"), short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, "")} million` : n >= 1e3 ? `${Math.round(n / 1e3)},000` : String(n));
const FROM = 1870, TO = 2030, W = 960, H = 430, L = 92, R = 24, T = 26, B = 44;

export function Population({ places }: { places: PopulationPlace[] }) {
  const [id, setId] = useState(places[0]?.id ?? ""), [year, setYear] = useState<number | null>(null);
  const place = places.find((p) => p.id === id) ?? places[0];
  if (!place) return <div className="ks-page"><div className="ks-title"><h1>Population</h1><p>There are no counts yet.</p></div></div>;
  const top = Math.max(...place.points.map((p) => Math.max(p.value, p.other ?? 0))), step = [1, 2, 2.5, 5, 10].map((n) => n * 10 ** Math.floor(Math.log10(top / 4))).find((s) => top / s <= 5) ?? top, ticks = Array.from({ length: Math.ceil(top / step) + 1 }, (_, i) => i * step), max = ticks.at(-1)!;
  const x = (y: number) => L + ((y - FROM) / (TO - FROM)) * (W - L - R), y = (v: number) => T + (1 - v / max) * (H - T - B);
  // The line breaks where the land counted changes, and where decades are missing.
  const runs: PopulationPoint[][] = [];
  for (const p of place.points) { const last = runs.at(-1), before = last?.at(-1); if (!before || p.year - before.year > 20 || (place.breakAfter && before.year <= place.breakAfter && p.year > place.breakAfter)) runs.push([p]); else last!.push(p); }
  const picked = place.points.find((p) => p.year === year) ?? place.points.at(-1)!;
  return (
    <div className="ks-page">
      <div className="ks-title"><h1>Population</h1><p>How many people were counted as Sikh, from census to census. No count exists before the first censuses of the 1800s, so earlier centuries have no figure here.</p></div>
      <div role="group" aria-label="Place" className="ks-tabs">{places.map((p) => <button key={p.id} type="button" aria-pressed={p.id === place.id} onClick={() => { setId(p.id); setYear(null); }}>{p.name}</button>)}</div>
      <div className="ks-popgrid">
        <figure className="ks-chart">
          <div className="ks-chartscroll"><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`People counted as Sikh in ${place.name}: ${place.points.map((p) => `${p.year}, ${say(p.value)}`).join("; ")}`}>
            {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="ks-gridline" /><text x={L - 12} y={y(t) + 5} textAnchor="end">{t ? short(t) : "0"}</text></g>)}
            {[1880, 1900, 1920, 1940, 1960, 1980, 2000, 2020].map((t) => <text key={t} x={x(t)} y={H - 14} textAnchor="middle">{t}</text>)}
            {place.breakAfter && place.points.some((p) => p.year > place.breakAfter!) && <g><line x1={x(1947)} x2={x(1947)} y1={T} y2={H - B} className="ks-breakline" /><text x={x(1947) + 8} y={T + 12}>1947: Partition</text></g>}
            {runs.map((r) => <path key={r[0].year} d={r.map((p, i) => `${i ? "L" : "M"}${x(p.year)},${y(p.value)}`).join("")} className="ks-popline" />)}
            {place.points.map((p) => <g key={p.year} onClick={() => setYear(p.year)} className="ks-poppoint" data-on={p.year === picked.year || undefined}>
              {p.other && <line x1={x(p.year)} x2={x(p.year)} y1={y(p.value)} y2={y(p.other)} className="ks-poprange" />}
              <circle cx={x(p.year)} cy={y(p.value)} r="16" fill="transparent" /><circle cx={x(p.year)} cy={y(p.value)} r={p.year === picked.year ? 8.5 : 6} className={p.checked === "official" ? "ks-dot" : "ks-dot ks-dot-open"} /></g>)}
            <text x={Math.min(W - R - 60, Math.max(L + 60, x(picked.year)))} y={y(picked.value) - 17} textAnchor="middle" className="ks-popvalue">{say(picked.value)}</text>
          </svg></div>
          <figcaption><span><i className="ks-dot" />Read on the statistics office’s own page</span><span><i className="ks-dot ks-dot-open" />Quoted by another page, not yet checked against the census volume</span></figcaption>
        </figure>
        <aside className="ks-popside" aria-live="polite"><h2>{place.name}, {picked.year}</h2><p className="ks-popbig">{say(picked.value)}</p>
          {picked.share && <p>{picked.share}% of the people counted there.</p>}
          {picked.other && <p className="ks-note">Published figures disagree for this year. Another gives {say(picked.other)}. The census volume should settle it.</p>}
          {picked.note && <p>{picked.note}</p>}
          <h3>Source</h3><ul className="ks-links">{picked.sources.map((s) => <li key={s.url}><a href={encodeURI(decodeURI(s.url))} target="_blank" rel="noopener noreferrer">{s.title}</a></li>)}</ul>
          <p className="ks-meta">{place.note}</p></aside>
      </div>
      <section><h2>Every count for {place.name}</h2><div className="ks-tablescroll"><table className="ks-table"><thead><tr><th scope="col">Year</th><th scope="col">People</th><th scope="col">Share</th><th scope="col">Source</th></tr></thead><tbody>{place.points.map((p) => <tr key={p.year}><th scope="row"><button type="button" className="ks-textbutton" onClick={() => setYear(p.year)}>{p.year}</button></th><td>{say(p.value)}{p.other && <small> or {say(p.other)}</small>}</td><td>{p.share ? `${p.share}%` : ""}</td><td>{p.sources.map((s) => <a key={s.url} href={encodeURI(decodeURI(s.url))} target="_blank" rel="noopener noreferrer">{s.title}</a>)}</td></tr>)}</tbody></table></div></section>
    </div>
  );
}
