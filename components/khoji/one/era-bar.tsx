"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { emblemOf, pictureOf } from "@/lib/khoji-map/emblems";
import { type Book, changeIn, CREDIT, FIRST, holderOf, inTheYear, LAST, say, tone } from "@/lib/khoji-map/realms";

/** The emblem of a power, or a plain patch of its colour when no emblem has been checked. */
export function Sign({ name, year, book, dark }: { name: string; year: number; book: Book | null; dark: boolean }) {
  const e = emblemOf(name, year); return e ? <img className="kx-sign" src={pictureOf(e)} alt="" width={22} height={28} /> : <i className="kx-sign is-plain" style={{ background: tone(book?.names[name]?.[0] ?? "#d9d2c5", dark) }} />;
}

/** The years as a band in the colours of those who held Lahore, one after another. */
export function EraBar({ year, setYear, book, dark, fail }: { year: number; setYear: (y: number) => void; book: Book | null; dark: boolean; fail: boolean }) {
  const [play, setPlay] = useState(false), now = useRef(year); now.current = year; const wide = LAST - FIRST, turns = (book?.lahore ?? []).map(([a]) => a).filter((a) => a > FIRST), before = [...turns].reverse().find((t) => t < year), after = turns.find((t) => t > year), has = holderOf(book, year), news = changeIn(book, year);
  // It stops for longer in a year in which Lahore changes hands.
  useEffect(() => { if (!play) return; const next = turns.find((t) => t > year) ?? LAST, stop = turns.includes(year), id = window.setTimeout(() => { const to = Math.min(year + 4, next, LAST); if (to <= year) setPlay(false); else setYear(to); }, stop ? 2600 : 620); return () => window.clearTimeout(id); }, [play, year, book]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (y: number) => { setPlay(false); setYear(inTheYear(y)); };
  return (
    <div className="kx-era" role="group" aria-label="Year of the map">
      <button type="button" className="kx-icon" onClick={() => { if (!play && year >= LAST) setYear(FIRST); setPlay(!play); }} aria-label={play ? "Stop" : "Play the years"} title={play ? "Stop" : "Play the years"}>{play ? <Pause /> : <Play />}</button>
      <button type="button" className="kx-icon" disabled={before === undefined} onClick={() => before !== undefined && go(before)} aria-label="Back to the last change at Lahore" title="Last change at Lahore"><ChevronLeft /></button>
      <div className="kx-band"><p><b>{year}</b><span aria-live={play ? "off" : "polite"}>{fail ? "The borders could not be loaded. The places are still here." : news ?? (has ? <><Sign name={has[2]} year={year} book={book} dark={dark} />Lahore: {say(has[2])}</> : book ? "Lahore: the source names no state" : "Loading the borders…")}</span></p>
        <div><i aria-hidden="true">{book?.lahore.map(([a, b, n]) => <span key={a} style={{ left: `${((a - FIRST) / wide) * 100}%`, width: `${((b + 1 - a) / wide) * 100}%`, background: tone(book.names[n]?.[0] ?? "#ccc", dark) }} />)}</i><input type="range" min={FIRST} max={LAST} value={year} onChange={(e) => go(Number(e.target.value))} aria-label="Year" aria-valuetext={`${year}${has ? `, Lahore under the ${say(has[2])}` : ""}`} /></div>
        <small>Borders are approximate. <a className="kx-link" href={CREDIT.url} target="_blank" rel="noopener noreferrer">Source: Cliopatria, CC BY 4.0</a></small></div>
      <button type="button" className="kx-icon" disabled={after === undefined} onClick={() => after !== undefined && go(after)} aria-label="On to the next change at Lahore" title="Next change at Lahore"><ChevronRight /></button>
    </div>
  );
}
