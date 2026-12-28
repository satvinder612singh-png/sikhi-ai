"use client";

import { useMemo, useState } from "react";
import { CON_NAME, type Con, type Node, TRACKS, type TrackId } from "@/lib/khoji-one/types";
import { inYears, useKhoji } from "./state";
import { Marks } from "./panel";

const SIKH = (n: Node) => n.tr?.includes("sikh") || Boolean(n.g?.length && n.kind === "event" && !n.tr?.length);
const dates = (n: Node) => n.date ?? (n.y1 ? `${n.y0}–${n.y1}` : String(n.y0 ?? ""));
const unsure = (n: Node) => /^(c\.|about|after|before)|\bor\b|alt|variant|uncertain|debated/i.test(n.date ?? "") || Boolean(n.ev?.includes("E7"));
export const useYears = () => { const { net, look, shows } = useKhoji(); return useMemo(() => net.nodes.filter((n) => ["event", "world"].includes(n.kind) && n.y0 !== undefined && shows(n) && inYears(n, look.from, look.to)).sort((a, b) => a.y0! - b.y0! || a.label.localeCompare(b.label)), [net, shows, look.from, look.to]); };

/** The lives of the Gurus as lines. Press one to look at those years, or choose a year below. */
export function Lives() {
  const { net, look, set, pick } = useKhoji(), gurus = net.gurus.map((g) => net.byId.get(g)!).filter((g) => g?.y0 && g.y1), a = 1440, b = 1720, x = (y: number) => ((y - a) / (b - a)) * 100;
  return (
    <div className="kx-lives" role="group" aria-label="The years of each Guru">
      <div className="kx-ruler" aria-hidden="true">{[1450, 1500, 1550, 1600, 1650, 1700].map((y) => <span key={y} style={{ left: `${x(y)}%` }}>{y}</span>)}</div>
      {(look.from !== null || look.to !== null) && <i className="kx-window" style={{ left: `${Math.max(0, x(look.from ?? a))}%`, right: `${Math.max(0, 100 - x((look.to ?? b) + 1))}%` }} />}
      {gurus.map((g) => { const on = look.from === g.y0 && look.to === g.y1; return <button key={g.id} type="button" aria-pressed={on} data-end={g.y0! > 1590 || undefined} title={`${g.label}, ${g.y0}–${g.y1}`} style={{ marginLeft: `${x(g.y0!)}%`, width: `${x(g.y1!) - x(g.y0!)}%` }} onClick={() => { if (on) set({ from: null, to: null }); else { set({ from: g.y0!, to: g.y1! }); pick(g.id); } }}><span>{g.label.replace(/^Sri /, "")}</span></button>; })}
    </div>
  );
}
export function Years() {
  const { look, set } = useKhoji(), one = look.from !== null && look.from === look.to ? look.from : null, y = one ?? look.from ?? 1539;
  return <div className="kx-years"><label><span>Year</span><input type="range" min={1398} max={1720} value={Math.min(1720, Math.max(1398, y))} onChange={(e) => { const n = Number(e.target.value); set({ from: n, to: n }); }} aria-valuetext={look.from === null ? "All years" : String(y)} /></label><output>{look.from === null && look.to === null ? "All years" : one !== null ? one : `${look.from ?? "…"}–${look.to ?? "…"}`}</output>{(look.from !== null || look.to !== null) && <button type="button" className="kx-btn" onClick={() => set({ from: null, to: null })}>All years</button>}</div>;
}
function Row({ n }: { n: Node }) {
  const { look, pick, net } = useKhoji(), place = (net.ties.get(n.id) ?? []).find((t) => t.e.t === "at" && t.out)?.to;
  return <li data-sikh={SIKH(n) || undefined} data-on={look.id === n.id || undefined}><button type="button" onClick={() => pick(n.id)}><b>{n.label}</b></button><small>{dates(n)}{place && `. ${place.label}`}{unsure(n) && <em> Date not sure</em>}</small><Marks n={n} /></li>;
}
/** Every dated record in order. A year brings the map and the graph along with it. */
export function TimelineView() {
  const list = useYears(), { look } = useKhoji(), [both, setBoth] = useState(true), shown = both ? list : list.filter(SIKH), alive = useAlive(look.from, look.to);
  const groups = useMemo(() => { const m = new Map<string, Node[]>(); for (const n of shown) { const k = look.from !== null && look.to !== null && look.to - look.from <= 12 && n.y0! < look.from ? "Already under way" : list.length > 60 && look.from !== look.to ? `${Math.floor(n.y0! / 10) * 10}s` : String(n.y0); (m.get(k) ?? m.set(k, []).get(k)!).push(n); } return [...m].sort((a, b) => Number(a[0] === "Already under way") - Number(b[0] === "Already under way")); }, [shown, list.length, look.from, look.to]);
  return (
    <div className="kx-page"><Lives /><Years />
      <label className="kx-check"><input type="checkbox" checked={both} onChange={() => setBoth(!both)} /><span>Show Punjab and the world beside Sikh history</span></label>
      {alive.length > 0 && <p className="kx-alive">Living in these years: {alive.map((n, i) => <span key={n.id}>{i > 0 && ", "}<Pick n={n} /></span>)}</p>}
      {groups.map(([y, l]) => <section key={y} className="kx-year"><h2>{y}</h2><ol>{l.map((n) => <Row key={n.id} n={n} />)}</ol></section>)}{!shown.length && <p>Nothing in the research is dated to these years.</p>}
    </div>
  );
}
export function Pick({ n }: { n: Node }) { const { pick } = useKhoji(); return <button type="button" className="kx-link" onClick={() => pick(n.id)}>{n.label}</button>; }
function useAlive(from: number | null, to: number | null): Node[] { const { net } = useKhoji(); return useMemo(() => (from === null || to === null || to - from > 12 ? [] : net.nodes.filter((n) => ["guru", "person"].includes(n.kind) && n.y0 !== undefined && n.y1 !== undefined && n.y0 <= to && n.y1 >= from).sort((a, b) => Number(b.kind === "guru") - Number(a.kind === "guru") || a.y0! - b.y0!)), [net, from, to]); }

const START: TrackId[] = ["sikh", "punjab", "mughal", "europe"];
/** Sikh history beside the rest of the world, on the same years. The kind of link is always written out. */
export function WorldView() {
  const list = useYears(), { look } = useKhoji(), [tracks, setTracks] = useState<TrackId[]>(START), [con, setCon] = useState<Con | null>(null);
  const rows = useMemo(() => { const m = new Map<number, Node[]>(), step = look.from !== null && look.to !== null && look.to - look.from <= 12 ? 1 : 10; for (const n of list) { if (!n.tr?.some((t) => (tracks as string[]).includes(t)) && !(SIKH(n) && tracks.includes("sikh"))) continue; if (con && !SIKH(n) && n.con !== con) continue; const k = Math.floor(n.y0! / step) * step; (m.get(k) ?? m.set(k, []).get(k)!).push(n); } return { step, list: [...m].sort((a, b) => a[0] - b[0]) }; }, [list, tracks, con, look.from, look.to]);
  const count = useMemo(() => { const m = new Map<string, number>(); for (const n of list) for (const t of n.tr ?? []) m.set(t, (m.get(t) ?? 0) + 1); return m; }, [list]), cols = TRACKS.filter((t) => tracks.includes(t.id));
  return (
    <div className="kx-page"><Lives /><Years />
      <fieldset className="kx-tracks"><legend>What to put side by side</legend>{TRACKS.map((t) => { const on = tracks.includes(t.id), n = count.get(t.id) ?? 0; return <button key={t.id} type="button" aria-pressed={on} disabled={!n && !on} onClick={() => setTracks((x) => (on ? (x.length > 1 ? x.filter((i) => i !== t.id) : x) : [...x, t.id]))}>{t.label}<small>{n || "none yet"}</small></button>; })}</fieldset>
      <fieldset className="kx-tracks"><legend>How it is linked with Sikh history</legend><button type="button" aria-pressed={con === null} onClick={() => setCon(null)}>All</button>{(Object.keys(CON_NAME) as Con[]).map((k) => <button key={k} type="button" aria-pressed={con === k} title={CON_NAME[k][1]} onClick={() => setCon(con === k ? null : k)}>{CON_NAME[k][0]}</button>)}</fieldset>
      <p className="kx-small">{con ? CON_NAME[con][1] : "Two things in the same row happened in the same years. That alone does not mean that one led to the other."}</p>
      <div className="kx-wide" tabIndex={0} role="region" aria-label="Events side by side"><table className="kx-par"><thead><tr><th scope="col">Years</th>{cols.map((t) => <th key={t.id} scope="col">{t.label}</th>)}</tr></thead><tbody>{rows.list.map(([y, l]) => <tr key={y}><th scope="row">{rows.step === 1 ? y : `${y}–${y + 9}`}</th>{cols.map((t) => <td key={t.id} data-label={t.label}><ul>{l.filter((n) => n.tr?.includes(t.id) || (t.id === "sikh" && SIKH(n))).map((n) => <li key={n.id} data-on={look.id === n.id || undefined}><Pick n={n} /><small>{dates(n)}{n.con && !SIKH(n) && <em data-con={n.con}>{CON_NAME[n.con][0]}</em>}</small></li>)}</ul></td>)}</tr>)}</tbody></table></div>{!rows.list.length && <p>No sourced event fits this choice yet.</p>}
    </div>
  );
}
