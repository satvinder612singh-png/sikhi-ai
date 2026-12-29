"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Globe2 } from "lucide-react";
import { GURUS } from "@/lib/khoji-one/curated";
import { type Node } from "@/lib/khoji-one/types";
import { Marks } from "./panel";
import { dates, SIKH, unsure, useKhoji } from "./state";

type Era = { id: string; label: string; from: number; to: number; note: string; list: Node[] };
/** Who was the Guru in a year. The years are those written in the research. */
const seat = GURUS.map((g) => { const [a, b] = (g.guru ?? "").match(/\d{4}/g)?.map(Number) ?? []; return { id: g.id, from: g.id === "guru-nanak" ? g.y0! : a, to: g.id === "guru-nanak" ? g.y1! : b ?? 2100 }; }).filter((s) => s.from);
export const guruIn = (y: number) => [...seat].reverse().find((s) => y >= s.from && y <= s.to)?.id ?? null;
export const seatBegan = (y: number) => seat.some((s) => s.from === y);
/** The line goes from one side to the other. The words stand on the outer side, so the line never runs through them. */
const swing = (i: number) => (i % 2 ? 55 + ((i * 5) % 9) : 45 - ((i * 7) % 9));

function Digits({ y }: { y: number }) {
  return <span className="kx-digits" aria-hidden="true">{String(y).padStart(4, "0").split("").map((d, i) => <span key={i}><i style={{ transform: `translateY(-${Number(d) * 10}%)` }}>{"0123456789".split("").map((n) => <b key={n}>{n}</b>)}</i></span>)}</span>;
}

/** A walk through Sikh history. There is nothing to set: the reader goes down the path, and the year goes along. */
// Filter first, so a narrowed view never loses its only witness.
const companions:Record<string,string> = {"F012-B03-T02":"F012-B02-T09"};
export function WalkView({ only }: { only?: string }) {
  const { net, look, set, pick, shows } = useKhoji(), box = useRef<HTMLDivElement>(null), range = look.from !== null && look.to !== null && look.from !== look.to;
  const eras = useMemo<Era[]>(() => {
    const eligible = net.nodes.filter((n) => n.kind === "event" && n.y0 !== undefined && (only ? n.g?.includes(only) : SIKH(n) || n.tr?.includes("punjab") || !n.tr?.length) && shows(n) && (!range || ((n.y1 ?? n.y0) >= look.from! && n.y0 <= look.to!))).sort((a, b) => a.y0! - b.y0! || a.label.localeCompare(b.label));
    const second = new Set(eligible.map(n => companions[n.id]).filter(Boolean));
    const list = eligible.filter(n => !second.has(n.id)).map(n => ({...n, second:eligible.find(x => x.id === companions[n.id])})), out: Era[] = [];
    const add = (id: string, label: string, from: number, to: number, note: string) => { const l = list.filter((n) => n.y0! >= from && n.y0! < to); if (l.length || (!only && !range && id !== "before" && id !== "after")) out.push({ id, label, from, to, note, list: l }); };
    add("before", "Before Guru Nanak Dev Ji", 0, 1469, "Punjab in the years that came before.");
    seat.forEach((s, i) => { const g = net.byId.get(s.id); if (g) add(s.id, g.label.replace(/^Sri /, ""), s.from, seat[i + 1]?.from ?? 9999, g.sum ?? ""); });
    return out;
  }, [net, shows, only, range, look.from, look.to]);
  const flat = useMemo(() => eras.flatMap((e) => e.list), [eras]), first = eras[0]?.list[0]?.y0 ?? eras[0]?.from ?? 1469, [year, setYear] = useState(first), [passed, setPassed] = useState(-1), [era, setEra] = useState<string>("");
  useEffect(() => { setYear(first); setPassed(-1); }, [first]);
  // The stop that has just crossed the reading line gives the year. One check for each frame, however fast someone scrolls.
  useEffect(() => {
    let ask = 0; const read = () => { ask = 0; const b = box.current; if (!b) return; const line = window.innerHeight * 0.56; let n = -1, y = 0, e = ""; for (const x of b.querySelectorAll<HTMLElement>("[data-y]")) { if (x.getBoundingClientRect().top > line) break; if (x.dataset.i) n = Number(x.dataset.i); y = Number(x.dataset.y); e = x.dataset.era ?? e; } setPassed(n); if (y) setYear(y); setEra(e); };
    const go = () => { if (!ask) ask = requestAnimationFrame(read); }; read(); window.addEventListener("scroll", go, { passive: true }); window.addEventListener("resize", go); return () => { cancelAnimationFrame(ask); window.removeEventListener("scroll", go); window.removeEventListener("resize", go); };
  }, [eras]);
  // The year stays just under the site's own header, whatever its height is on this screen.
  useEffect(() => { const h = document.querySelector<HTMLElement>("header"), b = box.current; if (!h || !b) return; const fit = () => b.style.setProperty("--kx-stick", `${["sticky", "fixed"].includes(getComputedStyle(h).position) ? Math.round(h.offsetHeight) : 0}px`); fit(); const o = new ResizeObserver(fit); o.observe(h); return () => o.disconnect(); }, [flat.length]);
  // Coming from a moment in world history, the walk opens at that year.
  const came = useRef(look.from !== null && look.from === look.to ? look.from : null);
  useEffect(() => { const y = came.current; came.current = null; if (y === null) return; const n = flat.find((x) => x.y0! >= y); if (n) requestAnimationFrame(() => box.current?.querySelector(`[data-stop="${CSS.escape(n.id)}"]`)?.scrollIntoView({ block: "center" })); }, [flat]);
  const to = (id: string) => box.current?.querySelector(`[data-chapter="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  const guru = net.byId.get(guruIn(year) ?? ""), age = guru?.y0 !== undefined && year >= guru.y0 && year <= (guru.y1 ?? 0) ? year - guru.y0 : null; let i = -1;
  if (!flat.length) return <div className="kx-page"><h1>Walk through the years</h1><p className="kx-note">Nothing in the research is dated to these years yet.</p>{range && <button type="button" className="kx-btn" onClick={() => set({ from: null, to: null })}>Walk through all years</button>}</div>;
  return (
    <div ref={box} className="kx-walk">
      <aside className="kx-now"><div>
        <p className="kx-now-y"><Digits y={year} /><span className="sr-only">The year {year}</span></p>
        <p className="kx-now-g">{guru ? <><button type="button" className="kx-link" onClick={() => pick(guru.id)}>{guru.label.replace(/^Sri /, "")}</button><small>{guru.id === "guru-granth-sahib" ? "Guru since 1708" : age !== null ? `${age === 0 ? "Born this year" : `about ${age} years old`}` : ""}</small></> : <small>Before Guru Nanak Dev Ji</small>}</p>
        <button type="button" className="kx-btn" onClick={() => set({ from: year, to: year, view: "world", ...(only ? { tab: "world" } : {}) }, true)}><Globe2 />See the world in {year}</button>
        {eras.length > 1 && <nav aria-label="Go to a Guru’s years">{eras.map((e) => <button key={e.id} type="button" data-none={!e.list.length || undefined} aria-current={era === e.id ? "true" : undefined} onClick={() => to(e.id)}><span>{e.label}</span></button>)}</nav>}
      </div></aside>
      <div className="kx-path"><header><h1>Walk through the years</h1><p>Scroll down the path. Each dot is one moment from the research, in the order it happened.</p>{range && <p className="kx-note">Only {look.from}–{look.to}. <button type="button" className="kx-link" onClick={() => set({ from: null, to: null })}>Walk through all years</button></p>}</header>
        {eras.map((e) => <section key={e.id}>
          <div className="kx-gate" data-chapter={e.id} data-era={e.id} data-y={e.id === "before" ? e.list[0]?.y0 ?? e.from : e.from}><small>{e.id === "before" ? "The land before" : e.to >= 2100 ? `From ${e.from}` : `${e.from}–${e.to}`}</small><h2>{e.label}</h2>{e.note && <p>{e.note}</p>}{!e.list.length && <p className="kx-ev">Research to come</p>}</div>
          {e.list.length > 0 && <ol>{e.list.map((n) => { i += 1; const other = (n as Node & {second?:Node}).second, at = i, near = (net.ties.get(n.id) ?? []).find((t) => t.e.t === "at" && t.out)?.to, on = at <= passed, sikh = SIKH(n); return (
            <li key={n.id} data-i={at} data-y={n.y0} data-era={e.id} data-stop={n.id} data-passed={on || undefined} data-now={at === passed || undefined} data-sikh={sikh || undefined} data-right={at % 2 === 0 || undefined} style={{ "--x": `${swing(at)}%` } as React.CSSProperties}>
              {["", "is-walked"].map((c) => <svg key={c} className={c} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d={`M ${swing(at)} 0 C ${swing(at)} 45, ${swing(at + 1)} 55, ${swing(at + 1)} 100`} /></svg>)}<i aria-hidden="true" />
              <div><small>{dates(n)}{near && `. ${near.label}`}</small><button type="button" onClick={() => pick(n.id)}><b>{n.label}</b></button>{n.sum && <p>{n.sum}</p>}{other && <button type="button" onClick={() => pick(other.id)}>Other account · {dates(other)} · {other.id}</button>}<span className="kx-marks">{unsure(n) && <span className="kx-ev">Date not sure</span>}<Marks n={n} /></span></div>
            </li>); })}</ol>}
        </section>)}
      </div>
    </div>
  );
}
