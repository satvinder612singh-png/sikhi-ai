"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { PaperLinks } from "@/components/khoji/paper-links";
import { useKhojiBase } from "@/components/khoji/preview/design-context";
import { PARALLEL_RELATION_LABELS, type ParallelComparativeTheme } from "@/lib/knowledge/schema";
import { LANES, SUBJECTS, type LaneId, type TimelineItem } from "@/lib/knowledge/timeline";

const FROM = 1469, TO = 1539;

export function ParallelHistory({ items, themes }: { items: TimelineItem[]; themes: ParallelComparativeTheme[] }) {
  const base = useKhojiBase();
  const [range, setRange] = useState<[number, number]>([FROM, TO]), [off, setOff] = useState<Set<LaneId>>(new Set()), [subject, setSubject] = useState("all"), [person, setPerson] = useState(""), [open, setOpen] = useState<string | null>(null), [at, setAt] = useState(1500), [theme, setTheme] = useState<string | null>(null);
  const people = useMemo(() => Array.from(new Set(items.flatMap((i) => i.people))).filter((p) => p.length < 60).sort((a, b) => a.localeCompare(b)), [items]);
  const themeEvents = themes.find((t) => t.id === theme)?.relatedEventIds;
  const shown = useMemo(() => { const q = person.trim().toLowerCase(); return items.filter((i) => i.end >= range[0] && i.start <= range[1] && (subject === "all" || i.subject === subject) && (!themeEvents || themeEvents.includes(i.id)) && (!q || i.people.some((p) => p.toLowerCase().includes(q)) || i.title.toLowerCase().includes(q))); }, [items, range, subject, person, themeEvents]);
  const lanes = LANES.filter((l) => !off.has(l.id)), years = useMemo(() => Array.from(new Set(shown.map((i) => Math.max(FROM, i.start)))).sort((a, b) => a - b), [shown]);
  const picked = items.find((i) => i.id === open) ?? null;
  /** The same moment elsewhere: at most two years apart. This is only about time, never about influence. */
  const meanwhile = picked ? items.filter((i) => i.id !== picked.id && i.start <= picked.end + 2 && i.end >= picked.start - 2 && !i.lanes.some((l) => picked.lanes.includes(l))).slice(0, 8) : [];
  const jump = (y: number) => { setAt(y); const next = years.find((v) => v >= y) ?? years.at(-1); if (next) document.getElementById(`year-${next}`)?.scrollIntoView({ block: "center", behavior: "smooth" }); };
  const clear = () => { setRange([FROM, TO]); setSubject("all"); setPerson(""); setTheme(null); setOff(new Set()); };

  return (
    <div className="ks-page">
      <div className="ks-title"><h1>Parallel History, 1469 to 1539</h1><p>{shown.length} of {items.length} dated events. Events side by side happened in the same years; that does not mean one caused another.</p></div>
      <div className="ks-filters">
        <label className="ks-select"><span>From</span><input type="number" min={FROM} max={range[1]} value={range[0]} onChange={(e) => setRange([Math.min(range[1], Math.max(FROM, Number(e.target.value) || FROM)), range[1]])} /></label>
        <label className="ks-select"><span>To</span><input type="number" min={range[0]} max={TO} value={range[1]} onChange={(e) => setRange([range[0], Math.max(range[0], Math.min(TO, Number(e.target.value) || TO))])} /></label>
        <label className="ks-select"><span>Subject</span><select value={subject} onChange={(e) => setSubject(e.target.value)}><option value="all">All subjects</option>{Object.entries(SUBJECTS).filter(([k]) => items.some((i) => i.subject === k)).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="ks-select"><span>Person or event</span><input type="search" list="khoji-people" value={person} onChange={(e) => setPerson(e.target.value)} placeholder="For example, Babur" /><datalist id="khoji-people">{people.map((p) => <option key={p} value={p} />)}</datalist></label>
        {themes.length > 0 && <label className="ks-select"><span>Theme</span><select value={theme ?? ""} onChange={(e) => setTheme(e.target.value || null)}><option value="">No theme</option>{themes.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label>}
        <button type="button" className="ks-button" onClick={clear}>Clear</button>
      </div>
      <div className="ks-key" role="group" aria-label="Regions">{LANES.map((l) => <button key={l.id} type="button" aria-pressed={!off.has(l.id)} onClick={() => setOff((o) => { const n = new Set(o); if (n.has(l.id)) n.delete(l.id); else n.add(l.id); return n; })}>{l.label}</button>)}</div>
      <div className="ks-years ks-years-page"><input type="range" min={FROM} max={TO} value={at} aria-label="Go to a year" onChange={(e) => jump(Number(e.target.value))} /><output>{at}</output></div>
      {theme && <p className="ks-note">{themes.find((t) => t.id === theme)!.explanation}</p>}
      <div className="ks-split ks-parallel">
        <div className="ks-lanes" role="region" aria-label="Events by region and year" tabIndex={0}>
          <table>
            <thead><tr><th scope="col">Year</th>{lanes.map((l) => <th key={l.id} scope="col">{l.label}</th>)}</tr></thead>
            <tbody>{years.map((y) => <tr key={y} id={`year-${y}`}><th scope="row">{y}</th>{lanes.map((l) => <td key={l.id} data-lane={l.label} data-life={l.id === "life" || undefined}>{shown.filter((i) => Math.max(FROM, i.start) === y && i.lanes.includes(l.id)).map((i) => <button key={i.id} type="button" className="ks-event" aria-pressed={i.id === open} onClick={() => setOpen(i.id === open ? null : i.id)}>{i.title}{i.end > i.start && <small>{i.start}–{i.end}</small>}{i.disputed && <small>Date disputed</small>}</button>)}</td>)}</tr>)}</tbody>
          </table>
          {!shown.length && <p className="ks-empty">No event matches these choices. <button type="button" className="ks-textbutton" onClick={clear}>Clear them</button></p>}
        </div>
        {picked && <aside className="ks-panel" aria-label={picked.title}>
          <button type="button" className="ks-icon ks-panel-close" aria-label="Close" onClick={() => setOpen(null)}><X /></button>
          <p className="ks-kind">{picked.yearLabel}, {SUBJECTS[picked.subject]}</p><h2>{picked.title}</h2>
          {picked.location && <p className="ks-pa">{picked.location}</p>}<p>{picked.summary}</p>
          {picked.people.length > 0 && <p><strong>People: </strong>{picked.people.join(", ")}</p>}
          {picked.parallelClass && <p className="ks-note">Connection to the Sikh story: {PARALLEL_RELATION_LABELS[picked.parallelClass].toLowerCase()}.</p>}{picked.note && !/^none\.?$/i.test(picked.note) && <p className="ks-note">{picked.note}</p>}
          <p className="ks-actions">{picked.recordId && <Link className="ks-button" href={`${base}/map?node=${encodeURIComponent(picked.recordId)}`}>See on the map</Link>}{picked.documentSlug && <Link className="ks-button" href={`${base}/research/${picked.documentSlug}`}>Open the chapter</Link>}</p>
          {picked.recordId && <PaperLinks record={picked.recordId} section />}
          {meanwhile.length > 0 && <section><h3>In the same years elsewhere</h3><ul className="ks-links">{meanwhile.map((m) => <li key={m.id}><button type="button" className="ks-textbutton" onClick={() => setOpen(m.id)}>{m.title}</button><small>{m.yearLabel}</small></li>)}</ul></section>}
        </aside>}
      </div>
    </div>
  );
}
