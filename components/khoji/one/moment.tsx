"use client";

import { memo, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Footprints } from "lucide-react";
import { around, storyLine } from "@/lib/khoji-one/story";
import { CON_NAME, type Con, type Node, TRACKS, type TrackId } from "@/lib/khoji-one/types";
import { guruIn, seatBegan } from "./walk";
import { Pick } from "./panel";
import { dates, SIKH, useKhoji } from "./state";

const SPAN = 4;
const WHERE = TRACKS.filter((t) => ["india", "mughal", "britain", "europe", "ottoman", "mideast", "casia", "china", "africa", "americas"].includes(t.id));
const where = (n: Node) => WHERE.find((t) => n.tr?.includes(t.id))?.label ?? "The wider world";

/** Letters, because the numbers on the map count places. */
export const letter = (i: number) => String.fromCharCode(65 + (i % 26));
export type Moment = { near: Node[]; here: Node[]; prev?: number; next?: number };
/** What was happening in a year, in Punjab and in the rest of the world. The letters on the map are the letters of these cards. */
export function useMoment(y: number): Moment {
  const { net, shows } = useKhoji(), world = useMemo(() => storyLine(net.nodes, "world").filter(shows), [net, shows]), home = useMemo(() => storyLine(net.nodes, "event").filter(shows), [net, shows]);
  return useMemo(() => { const years = [...new Set(world.map((n) => n.y0!))]; return { near: around(world, y, SPAN, 14), here: around(home, y, SPAN, 4), prev: [...years].reverse().find((n) => n < y), next: years.find((n) => n > y) }; }, [world, home, y]);
}

/** The words that belong to the year of the map. */
export const WorldNow = memo(function WorldNow({ y, m, go, on, setOn, only }: { y: number; m: Moment; go: (y: number) => void; on: string | null; setOn: (id: string | null) => void; only?: string }) {
  const { net, look, set, pick } = useKhoji(), [ask, setAsk] = useState(false), [told, setTold] = useState<Set<string>>(new Set()), { near, here, prev, next } = m, read = (id: string) => set({ read: id }, true);
  const alive = net.gurus.map((g) => net.byId.get(g)!).filter((g) => g?.y0 !== undefined && g.y1 !== undefined && g.y0 <= y && g.y1 >= y), seat = net.byId.get(guruIn(y) ?? ""), gap = (n: Node) => { const d = n.y0! - y; return d === 0 ? "The same year" : n.y1 !== undefined && n.y0! <= y && n.y1 >= y ? `Going on in ${y}` : `${Math.abs(d)} ${Math.abs(d) === 1 ? "year" : "years"} ${d < 0 ? "earlier" : "later"}`; };
  return (
    <div className="kx-page kx-moment" id="kx-now">
      <header><h2>The world in {y}</h2><p>{!seat ? "Guru Nanak Dev Ji was not yet born." : seatBegan(y) && seat.id !== "guru-nanak" ? <>{seat.label} became the Guru in this year.</> : <>{seat.label} was the Guru.</>}{alive.length > 0 && <> {alive.map((g, i) => <span key={g.id}>{i > 0 && (i === alive.length - 1 ? " and " : ", ")}<Pick n={g} label={g.label.replace(/^Sri /, "")} /> {y === g.y0 ? "was born this year" : `was about ${y - g.y0!}`}</span>)}.</>}</p>
        <div className="kx-acts"><button type="button" className="kx-btn" disabled={prev === undefined} onClick={() => prev !== undefined && go(prev)}><ChevronLeft />{prev !== undefined ? `Back to ${prev}` : "No earlier moment"}</button><button type="button" className="kx-btn" disabled={next === undefined} onClick={() => next !== undefined && go(next)}>{next !== undefined ? `On to ${next}` : "No later moment"}<ChevronRight /></button><button type="button" className="kx-btn" onClick={() => set({ from: y, to: y, view: "timeline", ...(only ? { tab: "timeline" } : {}) }, true)}><Footprints />Walk on from {y}</button></div></header>
      <section className="kx-here2"><h3>In Punjab</h3>{here.length ? <ul>{here.map((n) => <li key={n.id}><button type="button" className="kx-link" onClick={() => read(n.id)}>{n.label}</button><small>{dates(n)}. {gap(n)}</small></li>)}</ul> : <p>The research has no dated event in Punjab within {SPAN} years.</p>}</section>
      <section><div className="kx-row2"><h3>In the rest of the world</h3>{near.length > 0 && <label className="kx-check"><input type="checkbox" checked={ask} onChange={() => { setAsk(!ask); setTold(new Set()); }} /><span>Let me guess the links first</span></label>}</div>
        {near.length > 0 && <p className="kx-small">The letters are on the map. A line reaches Punjab only where a source documents a link. The others just share the years.</p>}
        {near.length ? <ol className="kx-cards">{near.map((n, i) => { const shut = ask && !told.has(n.id); return <li key={n.id} data-on={on === n.id || look.id === n.id || undefined} onMouseEnter={() => setOn(n.id)} onMouseLeave={() => setOn(null)} style={{ "--i": i } as React.CSSProperties}><span aria-hidden="true">{letter(i)}</span><small>{where(n)}. {gap(n)}</small><button type="button" onClick={() => pick(n.id)}><b>{n.label}</b></button>{n.sum && <p>{n.sum}</p>}{n.con && (shut ? <span className="kx-guess">Is there a documented link with Punjab? <button type="button" className="kx-link" onClick={() => setTold(new Set([...told, n.id]))}>Show the answer</button></span> : <em data-con={n.con} title={CON_NAME[n.con][1]}>{CON_NAME[n.con][0]}{ask && `. ${CON_NAME[n.con][1]}`}</em>)}{!n.priv && !n.hid && <button type="button" className="kx-btn kx-tell" aria-label={`Read about ${n.label}`} onClick={() => read(n.id)}>Read about it</button>}</li>; })}</ol> : <p className="kx-note">No sourced event from the rest of the world falls within {SPAN} years.{next !== undefined && <> <button type="button" className="kx-link" onClick={() => go(next)}>Go to {next}</button></>}</p>}
      </section>
      <Beside />
    </div>
  );
});

const START: TrackId[] = ["sikh", "punjab", "mughal", "europe"];
/** The whole period as one table, for a reader who wants to compare. The kind of link is always written out. */
export function Beside() {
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
