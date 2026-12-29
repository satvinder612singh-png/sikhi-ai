"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Footprints } from "lucide-react";
import { CON_NAME, type Con, type Node, TRACKS, type TrackId } from "@/lib/khoji-one/types";
import { CREDIT } from "@/lib/khoji-map/realms";
import { calm } from "@/lib/motion";
import { DotMap, type Spot } from "./dot-map";
import { guruIn, seatBegan } from "./walk";
import { Pick } from "./panel";
import { dates, SIKH, useKhoji } from "./state";

const STEP = 14, SPAN = 4, HOME = { lat: 31.6, lon: 74.9 }, BOX = [-118, -36, 146, 64] as const;
const WHERE = TRACKS.filter((t) => ["india", "mughal", "britain", "europe", "ottoman", "mideast", "casia", "china", "africa", "americas"].includes(t.id));
const where = (n: Node) => WHERE.find((t) => n.tr?.includes(t.id))?.label ?? "The wider world";
const world = (n: Node) => n.kind === "world" && !SIKH(n) && n.y0 !== undefined;

/** The wheel of years. It is a strip that is pulled under a needle, so a year is something to find, not something to type. */
function Wheel({ y, go, a, b, busy }: { y: number; go: (y: number) => void; a: number; b: number; busy: Map<number, number> }) {
  const strip = useRef<HTMLDivElement>(null), own = useRef(false), rest = useRef(0), now = useRef(y); now.current = y;
  useEffect(() => { const s = strip.current; if (!s || own.current) return; const left = (y - a) * STEP; if (Math.abs(s.scrollLeft - left) > 1) s.scrollTo({ left, behavior: calm() ? "auto" : "smooth" }); }, [y, a]);
  const pulled = () => { const s = strip.current; if (!s) return; const n = Math.min(b, Math.max(a, a + Math.round(s.scrollLeft / STEP))); window.clearTimeout(rest.current); rest.current = window.setTimeout(() => { own.current = false; }, 160); if (own.current && n !== now.current) go(n); };
  const hold = () => { own.current = true; };
  return (
    <div className="kx-wheel"><div ref={strip} role="slider" tabIndex={0} aria-label="Year" aria-valuemin={a} aria-valuemax={b} aria-valuenow={y} onScroll={pulled} onPointerDown={hold} onWheel={hold} onTouchStart={hold} onKeyDown={(e) => { const d = ({ ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 } as Record<string, number>)[e.key], to = e.key === "Home" ? a : e.key === "End" ? b : d ? Math.min(b, Math.max(a, y + d)) : null; if (to === null) return; e.preventDefault(); own.current = false; go(to); }}>
      <div style={{ width: (b - a) * STEP }}>{Array.from({ length: b - a + 1 }, (_, i) => a + i).map((n) => <span key={n} data-ten={n % 10 === 0 || undefined} data-five={n % 5 === 0 || undefined} style={{ left: (n - a) * STEP }}>{busy.has(n) && <em style={{ height: 4 + Math.min(4, busy.get(n)!) * 4 }} />}{n % 10 === 0 && <b>{n}</b>}</span>)}</div>
    </div><i aria-hidden="true" /></div>
  );
}

/** The world on dotted land. A light has the number of its card. Only a link that a source documents is drawn as a line to Punjab. */
function World({ year, list, on, setOn }: { year: number; list: Node[]; on: string | null; setOn: (id: string | null) => void }) {
  const { pick } = useKhoji(), spots = useMemo<Spot[]>(() => list.flatMap((n, i) => (n.lat === undefined || n.lon === undefined ? [] : [{ id: n.id, label: `${i + 1}. ${n.label}`, lat: n.lat, lon: n.lon, mark: i + 1, con: n.con, delay: (i + 1) * 45 }])), [list]), lit = useMemo(() => new Set(on ? [on] : []), [on]);
  return <DotMap year={year} className="kx-globe" spots={spots} box={BOX} on={lit} setOn={setOn} onPick={pick} over={(at, placed, size) => { const home = at(HOME.lat, HOME.lon); return <>
    <svg aria-hidden="true" width={size.w} height={size.h}>{list.filter((n) => n.con === "documented" && placed.has(n.id)).map((n) => { const d = placed.get(n.id)!, mx = (d.x + home.x) / 2, my = Math.min(d.y, home.y) - Math.hypot(d.x - home.x, d.y - home.y) * 0.22; return <path key={n.id} data-on={on === n.id || undefined} d={`M ${d.x} ${d.y} Q ${mx} ${my} ${home.x} ${home.y}`} pathLength={1} />; })}</svg>
    <span className="kx-home" style={{ left: home.x, top: home.y }}><b>Punjab</b></span></>; }} />;
}

/** One moment, everywhere. The reader stops at a year and sees what was happening in Punjab and in the rest of the world. */
export function MomentView({ only }: { only?: string }) {
  const { net, look, set, pick, shows } = useKhoji(), [on, setOn] = useState<string | null>(null), [ask, setAsk] = useState(false), [told, setTold] = useState<Set<string>>(new Set());
  const all = useMemo(() => net.nodes.filter((n) => world(n) && shows(n)).sort((a, b) => a.y0! - b.y0!), [net, shows]), years = useMemo(() => { const m = new Map<number, number>(); for (const n of all) m.set(n.y0!, (m.get(n.y0!) ?? 0) + 1); return m; }, [all]);
  const a = Math.min(1440, ...[...years.keys()].filter((y) => y > 1430)), b = Math.max(1580, ...years.keys()), fit = (y: number) => Math.min(b, Math.max(a, y)), start = only ? net.byId.get(only)?.y0 ?? 1539 : 1539, first = look.from !== null ? (look.from === look.to ? look.from : Math.round((look.from + (look.to ?? look.from)) / 2)) : start;
  const [y, setY] = useState(() => fit(first)), late = useRef(0);
  useEffect(() => { if (look.from !== null && look.from === look.to) setY(fit(look.from)); }, [look.from, look.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = useCallback((n: number) => { setY(n); setOn(null); setTold(new Set()); window.clearTimeout(late.current); late.current = window.setTimeout(() => set({ from: n, to: n }), 260); }, [set]);
  useEffect(() => () => window.clearTimeout(late.current), []);
  const near = useMemo(() => all.filter((n) => Math.abs(n.y0! - y) <= SPAN || (n.y1 !== undefined && n.y0! <= y && n.y1 >= y && n.y1 - n.y0! < 40)).sort((p, q) => Math.abs(p.y0! - y) - Math.abs(q.y0! - y) || p.y0! - q.y0!).slice(0, 14), [all, y]);
  const here = useMemo(() => net.nodes.filter((n) => n.kind === "event" && n.y0 !== undefined && shows(n) && Math.abs(n.y0 - y) <= SPAN && (SIKH(n) || n.tr?.includes("punjab") || !n.tr?.length)).sort((p, q) => Math.abs(p.y0! - y) - Math.abs(q.y0! - y)).slice(0, 4), [net, shows, y]);
  const alive = net.gurus.map((g) => net.byId.get(g)!).filter((g) => g?.y0 !== undefined && g.y1 !== undefined && g.y0 <= y && g.y1 >= y), seat = net.byId.get(guruIn(y) ?? ""), order = [...years.keys()].sort((p, q) => p - q), prev = [...order].reverse().find((n) => n < y && n >= a), next = order.find((n) => n > y), gap = (n: Node) => { const d = n.y0! - y; return d === 0 ? "The same year" : n.y1 !== undefined && n.y0! <= y && n.y1 >= y ? `Going on in ${y}` : `${Math.abs(d)} ${Math.abs(d) === 1 ? "year" : "years"} ${d < 0 ? "earlier" : "later"}`; };
  return (
    <div className="kx-page kx-moment">
      <header><p className="kx-kind">One moment, everywhere</p><h1 aria-live="polite">{y}</h1><p>{!seat ? "Guru Nanak Dev Ji was not yet born." : seatBegan(y) && seat.id !== "guru-nanak" ? <>{seat.label} became the Guru in this year.</> : <>{seat.label} was the Guru.</>}{alive.length > 0 && <> {alive.map((g, i) => <span key={g.id}>{i > 0 && (i === alive.length - 1 ? " and " : ", ")}<Pick n={g} label={g.label.replace(/^Sri /, "")} /> {y === g.y0 ? "was born this year" : `was about ${y - g.y0!}`}</span>)}.</>}</p></header>
      <div className="kx-turn"><button type="button" className="kx-icon" disabled={prev === undefined} onClick={() => prev !== undefined && go(prev)} aria-label={prev !== undefined ? `Back to ${prev}` : "No earlier moment"}><ChevronLeft /></button><Wheel y={y} go={go} a={a} b={b} busy={years} /><button type="button" className="kx-icon" disabled={next === undefined} onClick={() => next !== undefined && go(next)} aria-label={next !== undefined ? `On to ${next}` : "No later moment"}><ChevronRight /></button></div>
      <World year={y} list={near} on={on} setOn={setOn} />
      <p className="kx-small kx-key"><i /> A line reaches Punjab only where a source documents a link. Every other light just shares the years. Borders are approximate: <a className="kx-link" href={CREDIT.url} target="_blank" rel="noopener noreferrer">Cliopatria, CC BY 4.0</a>.</p>
      <section className="kx-here"><h2>In Punjab</h2>{here.length ? <ul>{here.map((n) => <li key={n.id}><Pick n={n} /><small>{dates(n)}. {gap(n)}</small></li>)}</ul> : <p>The research has no dated event in Punjab within {SPAN} years.</p>}<button type="button" className="kx-btn" onClick={() => set({ from: y, to: y, view: "timeline", ...(only ? { tab: "timeline" } : {}) }, true)}><Footprints />Walk on from {y}</button></section>
      <section><div className="kx-row2"><h2>In the rest of the world</h2>{near.length > 0 && <label className="kx-check"><input type="checkbox" checked={ask} onChange={() => { setAsk(!ask); setTold(new Set()); }} /><span>Let me guess the links first</span></label>}</div>
        {near.length ? <ol className="kx-cards">{near.map((n, i) => { const shut = ask && !told.has(n.id); return <li key={n.id} data-on={on === n.id || look.id === n.id || undefined} onMouseEnter={() => setOn(n.id)} onMouseLeave={() => setOn(null)} style={{ "--i": i } as React.CSSProperties}><span aria-hidden="true">{i + 1}</span><small>{where(n)}. {gap(n)}</small><button type="button" onClick={() => pick(n.id)}><b>{n.label}</b></button>{n.sum && <p>{n.sum}</p>}{n.con && (shut ? <span className="kx-guess">Is there a documented link with Punjab? <button type="button" className="kx-link" onClick={() => setTold(new Set([...told, n.id]))}>Show the answer</button></span> : <em data-con={n.con} title={CON_NAME[n.con][1]}>{CON_NAME[n.con][0]}{ask && `. ${CON_NAME[n.con][1]}`}</em>)}</li>; })}</ol> : <p className="kx-note">No sourced event from the rest of the world falls within {SPAN} years.{next !== undefined && <> <button type="button" className="kx-link" onClick={() => go(next)}>Go to {next}</button></>}</p>}
      </section>
      <Beside />
    </div>
  );
}

const START: TrackId[] = ["sikh", "punjab", "mughal", "europe"];
/** The whole period as one table, for a reader who wants to compare. The kind of link is always written out. */
function Beside() {
  const { net, look, shows } = useKhoji(), [open, setOpen] = useState(false), [tracks, setTracks] = useState<TrackId[]>(START), [con, setCon] = useState<Con | null>(null);
  const list = useMemo(() => (open ? net.nodes.filter((n) => ["event", "world"].includes(n.kind) && n.y0 !== undefined && shows(n)).sort((p, q) => p.y0! - q.y0! || p.label.localeCompare(q.label)) : []), [net, shows, open]);
  const rows = useMemo(() => { const m = new Map<number, Node[]>(); for (const n of list) { if (!n.tr?.some((t) => (tracks as string[]).includes(t)) && !(SIKH(n) && tracks.includes("sikh"))) continue; if (con && !SIKH(n) && n.con !== con) continue; const k = Math.floor(n.y0! / 10) * 10; (m.get(k) ?? m.set(k, []).get(k)!).push(n); } return [...m].sort((p, q) => p[0] - q[0]); }, [list, tracks, con]);
  const count = useMemo(() => { const m = new Map<string, number>(); for (const n of list) for (const t of n.tr ?? []) m.set(t, (m.get(t) ?? 0) + 1); return m; }, [list]), cols = TRACKS.filter((t) => tracks.includes(t.id));
  return (
    <details className="kx-beside" onToggle={(e) => setOpen(e.currentTarget.open)}><summary>Compare the whole period in one table</summary>{open && <>
      <fieldset className="kx-tracks"><legend>What to put side by side</legend>{TRACKS.map((t) => { const is = tracks.includes(t.id), n = count.get(t.id) ?? 0; return <button key={t.id} type="button" aria-pressed={is} disabled={!n && !is} onClick={() => setTracks((x) => (is ? (x.length > 1 ? x.filter((i) => i !== t.id) : x) : [...x, t.id]))}>{t.label}<small>{n || "none yet"}</small></button>; })}</fieldset>
      <fieldset className="kx-tracks"><legend>How it is linked with Sikh history</legend><button type="button" aria-pressed={con === null} onClick={() => setCon(null)}>All</button>{(Object.keys(CON_NAME) as Con[]).map((k) => <button key={k} type="button" aria-pressed={con === k} title={CON_NAME[k][1]} onClick={() => setCon(con === k ? null : k)}>{CON_NAME[k][0]}</button>)}</fieldset>
      <p className="kx-small">{con ? CON_NAME[con][1] : "Two things in the same row happened in the same years. That alone does not mean that one led to the other."}</p>
      <div className="kx-wide" tabIndex={0} role="region" aria-label="Events side by side"><table className="kx-par"><thead><tr><th scope="col">Years</th>{cols.map((t) => <th key={t.id} scope="col">{t.label}</th>)}</tr></thead><tbody>{rows.map(([y, l]) => <tr key={y}><th scope="row">{y}–{y + 9}</th>{cols.map((t) => <td key={t.id} data-label={t.label}><ul>{l.filter((n) => n.tr?.includes(t.id) || (t.id === "sikh" && SIKH(n))).map((n) => <li key={n.id} data-on={look.id === n.id || undefined}><Pick n={n} /><small>{dates(n)}{n.con && !SIKH(n) && <em data-con={n.con}>{CON_NAME[n.con][0]}</em>}</small></li>)}</ul></td>)}</tr>)}</tbody></table></div>{!rows.length && <p>No sourced event fits this choice yet.</p>}</>}
    </details>
  );
}
