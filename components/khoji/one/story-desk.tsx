"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Bookmark, BookmarkCheck, BookOpen, ChevronLeft, ChevronRight, Globe2, Pencil, X } from "lucide-react";
import { HighlightButton } from "@/components/reading/highlighter";
import { ReadingLook } from "@/components/reading/reading-look";
import { Markdown } from "@/components/khoji/markdown";
import { CREDIT, FIRST, inTheYear, LAST } from "@/lib/khoji-map/realms";
import { askPlace } from "@/lib/khoji-one/reading";
import { around, canRead, storyLine } from "@/lib/khoji-one/story";
import { CON_NAME, KIND_NAME, type Node } from "@/lib/khoji-one/types";
import { boxOf, DotMap } from "./dot-map";
import { Marks, tieWords } from "./panel";
import { dates, neighbours, readJson, unsure, useBookmarks, useDetail, useKhoji } from "./state";
import { guruIn } from "./walk";
import "@/app/gurus/gurus.css";
import "./chapter-desk.css";

const TextDesk = dynamic(() => import("./text-desk").then((m) => m.TextDesk), { ssr: false });
const Saved = dynamic(() => import("./text-desk").then((m) => m.Saved), { ssr: false });
type Told = { id: string; text: string; story?: true };
const kept = new Map<string, Told[]>();
/** What the chapters say about this event. It is asked for once. */
function useTells(id: string, rev: string, visitor: boolean): Told[] | null | "fail" {
  const key = `${rev}|${visitor}|${id}`, [t, set] = useState<{ key: string; l: Told[] | "fail" } | null>(null);
  useEffect(() => { const had = kept.get(key); if (had) { set({ key, l: had }); return; } let live = true; readJson<{ tells: Told[] }>(`/api/khoji/one?tells=${encodeURIComponent(id)}${visitor ? "&as=visitor" : ""}`).then((r) => { kept.set(key, r.tells); if (live) set({ key, l: r.tells }); }).catch(() => { if (live) set({ key, l: "fail" }); }); return () => { live = false; }; }, [key, id, visitor]);
  return t?.key === key ? t.l : null;
}

/** One event to read about where the reader is, with what came before it and what came after. */
export default function StoryDesk({ id }: { id: string }) {
  const { net, set, look, asVisitor } = useKhoji(), [saved, keep] = useBookmarks(), n = net.byId.get(id), dialog = useRef<HTMLDialogElement>(null), scroll = useRef<HTMLDivElement>(null), head = useRef<HTMLHeadingElement>(null);
  const line = useMemo(() => (n && ["event", "world"].includes(n.kind) ? storyLine(net.nodes, n.kind === "world" ? "world" : "event") : []), [net, n]), other = useMemo(() => storyLine(net.nodes, n?.kind === "world" ? "event" : "world"), [net, n?.kind]), at = line.findIndex((x) => x.id === id), before = at > 0 ? line.slice(Math.max(0, at - 3), at).reverse() : [], after = at >= 0 ? line.slice(at + 1, at + 4) : [], same = n?.y0 === undefined || at < 0 ? [] : around(other, n.y0, 6, 3);
  const d = useDetail(id, net.rev, asVisitor), x = d?.detail, told = useTells(id, net.rev, asVisitor), prev = before[0], next = after[0], marked = saved.includes(id);
  const links = useMemo(() => neighbours(net, id, (t) => ["chapter", "work", "topic", "period"].includes(t.to.kind) || t.e.t === "part" || t.e.t === "in" || Boolean(t.to.priv || t.to.hid)).slice(0, 8), [net, id]), chapters = useMemo(() => neighbours(net, id, (t) => t.to.kind !== "chapter" || !t.to.href || Boolean(t.to.priv || t.to.hid)).slice(0, 4), [net, id]);
  const [writing, write] = useState(false), unkept = useRef(false), warn = useCallback((open: boolean) => { unkept.current = open; }, []), [stay, setStay] = useState(false);
  useEffect(() => { write(false); setStay(false); }, [id]);
  const go = useCallback((to: Node) => set({ read: to.id }, true), [set]), close = useCallback(() => { if (unkept.current) { setStay(true); return; } set({ read: null }); }, [set]), open = (to: Node) => (canRead(to) || to.kind === "chapter" ? go(to) : set({ read: null, id: to.id }, true));
  useEffect(() => { const el = dialog.current!, root = document.documentElement, old = root.style.overflow; el.showModal(); head.current?.focus({ preventScroll: true }); root.style.overflow = "hidden"; return () => { root.style.overflow = old; el.close(); }; }, []);
  useLayoutEffect(() => { scroll.current?.scrollTo(0, 0); head.current?.focus({ preventScroll: true }); }, [id]);
  const guru = net.byId.get(n?.y0 !== undefined && at >= 0 ? guruIn(n.y0) ?? "" : ""), age = guru?.y0 !== undefined && n?.y0 !== undefined && guru.id !== "guru-granth-sahib" ? n.y0 - guru.y0 : null, place = n ? (net.ties.get(id) ?? []).find((t) => t.e.t === "at" && t.out && !t.to.priv && !t.to.hid)?.to : undefined, spot = n?.lat !== undefined && n.lon !== undefined ? { lat: n.lat, lon: n.lon } : place?.lat !== undefined && place.lon !== undefined ? { lat: place.lat, lon: place.lon } : null, when = n?.y0 !== undefined && ["event", "world"].includes(n.kind) ? n.y0 : (() => { const l = (net.ties.get(id) ?? []).flatMap((t) => (["event", "world"].includes(t.to.kind) && t.to.y0 !== undefined && !t.to.priv && !t.to.hid ? [t.to.y0] : [])).sort((a, b) => a - b); return l[Math.floor(l.length / 2)]; })(), year = when !== undefined && when >= FIRST && when <= LAST ? inTheYear(when) : null;
  const spots = useMemo(() => (spot ? [{ id, label: place?.label.replace(/\s*\(.*$/, "") ?? n?.modern ?? n?.label ?? "", lat: spot.lat, lon: spot.lon }] : []), [id, spot?.lat, spot?.lon, place, n]), box = useMemo(() => (spots.length ? boxOf(spots, 9) : null), [spots]), lit = useMemo(() => new Set([id]), [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const Row = ({ to }: { to: Node }) => <li><button type="button" onClick={() => go(to)}><small>{dates(to)}</small><b>{to.label}</b></button></li>, facts = (x?.facts ?? []).filter(([a, b], i, l) => !["When", "Still open", "About the position"].includes(a) && l.findIndex(([p, q]) => p === a && q === b) === i);
  const lead = n?.sum ?? (n?.alt ?? []).find((a) => a.length > 40), story = Array.isArray(told) ? told.filter((t) => t.story) : [], research = Array.isArray(told) ? told.filter((t) => !t.story) : [];
  const Onward = ({ t }: { t: Told }) => { const c = net.byId.get(t.id); return c ? <p className="ls-from">From “{c.label}”{c.g?.[0] && `, ${net.byId.get(c.g[0])?.label.replace(/^Sri /, "")}`} <button type="button" className="kx-btn" onClick={() => { askPlace(c.id, t.text); go(c); }}><BookOpen />Read on in the chapter</button></p> : null; };
  const found = research.map((t) => net.byId.has(t.id) && <figure key={t.id}><div className="gr gr-text rd"><Markdown text={t.text} ease /></div><figcaption><Onward t={t} /></figcaption></figure>);
  /** Links to other records open here, and not on a new page. */
  const inside = (e: React.MouseEvent) => { if (writing || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; const a = (e.target as Element).closest("a")?.getAttribute("href"), to = a?.startsWith("/khoji?") ? net.byId.get(new URLSearchParams(a.split("?")[1]).get("read") ?? "") : undefined; if (to) { e.preventDefault(); go(to); } };
  return <dialog ref={dialog} className="ls-dialog ls-story" data-still aria-label={n?.label ?? "Event"} onCancel={(e) => { e.preventDefault(); close(); }} onClose={() => { if (unkept.current) { setStay(true); dialog.current?.showModal(); } else set({ read: null }); }} onKeyDown={(e) => { if (writing || e.altKey || e.ctrlKey || e.metaKey || (e.target as Element).closest("input, select, textarea")) return; if (e.key === "ArrowRight" && next) { e.preventDefault(); go(next); } else if (e.key === "ArrowLeft" && prev) { e.preventDefault(); go(prev); } }}>
    <div className="ls-toolbar">
      <button type="button" aria-label="Close" onClick={close}><X size={20} /></button>
      <p className="ls-crumbs ls-count">{n?.kind === "world" ? "World history" : at >= 0 || !n ? "Sikh history" : KIND_NAME[n.kind]}{at >= 0 && <small>Event {at + 1} of {line.length}, in the order it happened</small>}</p>
      {net.writer && !asVisitor && n && canRead(n) && !writing && <button type="button" className="ls-edit" onClick={() => write(true)}><Pencil size={17} aria-hidden /><span>Edit</span></button>}
      {!writing && <HighlightButton />}
      <ReadingLook />
      <button type="button" aria-pressed={marked} aria-label={marked ? "Remove the bookmark" : "Bookmark"} title="Bookmark" onClick={() => keep(id)}>{marked ? <BookmarkCheck size={20} /> : <Bookmark size={20} />}</button>
      {!writing && prev && <button type="button" aria-label={`Previous event: ${prev.label}`} title={prev.label} onClick={() => go(prev)}><ChevronLeft size={20} /></button>}
      {!writing && next && <button type="button" className="ls-forward" aria-label={`Next event: ${next.label}`} title={next.label} onClick={() => go(next)}><span>Next</span><ChevronRight size={18} /></button>}
      {at >= 0 && <div className="ls-far" aria-hidden="true"><i style={{ transform: `scaleX(${(at + 1) / line.length})` }} /></div>}
    </div>
    <div className="ls-body">
      <div ref={scroll} className="ls-scroll" tabIndex={0} role="region" aria-label="About this record"><div className="ls-page" key={id} onClickCapture={inside} {...(!writing && n ? { "data-hl-page": `/khoji?read=${encodeURIComponent(id)}`, "data-hl-title": n.label } : {})}>{!n ? <p role="status">This record is unavailable.</p> : writing ? <>{stay && <p className="td-say" role="alert">Some of your words are not kept yet. Keep them first, or press Close below.</p>}<TextDesk id={id} warn={warn} done={(changed) => { unkept.current = false; if (changed) kept.clear(); setStay(false); write(false); scroll.current?.scrollTo(0, 0); }} /></> : <>
        {net.writer && <Saved id={id} />}
        <p className="kx-kind">{KIND_NAME[n.kind]}{(n.date || n.y0 !== undefined) && `, ${dates(n)}`}{place && `. ${place.label}`}</p><h1 ref={head} tabIndex={-1}>{n.label}</h1>
        <div className="rd-note">{n.draft && <span>Research draft prepared with AI assistance. A scholar has yet to check it.</span>}{unsure(n) && <span className="kx-ev">Date not sure</span>}<Marks n={n} /></div>
        {x?.told && x.text ? <div className="gr gr-text rd rd-open" data-cap={/^[A-Z]/.test(x.text) || undefined}><Markdown text={x.text} ease /></div> : <>
          {lead && <p className="ls-lead">{lead}</p>}
          {guru && age !== null && age >= 0 && <p className="read-text ls-then">{`${guru.label} was the Guru${age > 0 ? `, and was about ${age} years old` : ""}.`}</p>}{guru && age === null && <p className="read-text ls-then">Sri Guru Granth Sahib Ji was the Guru.</p>}
          {story.map((t) => <div key={t.id} className="gr gr-text rd rd-open" data-cap={/^[A-Z]/.test(t.text) || undefined}><Markdown text={t.text} ease /></div>)}</>}
        {story[0] && !x?.told && <Onward t={story[0]} />}
        {n.con && <p className="kx-note"><b>{CON_NAME[n.con][0]}.</b> {CON_NAME[n.con][1]}</p>}
        {told === null ? <p className="kx-small" role="status">Looking in the chapters…</p> : told === "fail" ? <p className="kx-small">The chapters could not be read just now.</p> : research.length > 0 && (story.length > 0 || x?.told ? <details className="rd-more ls-told"><summary>Look closer <small>What the research says</small></summary>{found}</details> : <section className="ls-told"><h2>What the research says</h2>{found}</section>)}
        {Array.isArray(told) && !told.length && chapters.length > 0 && <section><h2>Chapters that tell more</h2><ul className="kx-items">{chapters.map((t) => <li key={t.to.id}><button type="button" className="kx-link" onClick={() => go(t.to)}>{t.to.label}</button></li>)}</ul></section>}
        {Array.isArray(told) && !told.length && !chapters.length && !x?.told && <p className="kx-small">LearnSikhi has no chapter that tells this yet. This is all that the record holds.</p>}
        {(facts.length > 0 || (x?.sources.length ?? 0) > 0) && <details className="rd-more"><summary>Where this comes from <small>{[facts.length > 0 && "The record", (x?.sources.length ?? 0) > 0 && `${x!.sources.length} ${x!.sources.length === 1 ? "source" : "sources"}`].filter(Boolean).join(" and ")}</small></summary>
          {facts.length > 0 && <dl className="kx-facts">{facts.map(([a, v], i) => <div key={i}><dt>{a}</dt><dd>{/^https?:\/\/\S+$/.test(v) ? <a className="kx-link" href={v} target="_blank" rel="noopener noreferrer">{v}</a> : v}</dd></div>)}</dl>}
          {x && x.sources.length > 0 && <><h2>Sources</h2><ul className="kx-src">{x.sources.map((s, i) => <li key={i}>{s.url ? <a className="kx-link" href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> : s.title}{s.note && <small>{s.note}</small>}</li>)}</ul></>}</details>}
        <nav className="ls-turn" aria-label="Events in order">{prev && <button type="button" onClick={() => go(prev)}><small>← Before this, {dates(prev)}</small>{prev.label}</button>}{next && <button type="button" data-next onClick={() => go(next)}><small>After this, {dates(next)} →</small>{next.label}</button>}</nav>
      </>}</div></div>
      {n && !writing && <aside className="ls-side" aria-label="Around this event">
        {box && year !== null && <section className="ls-map"><DotMap key={id} year={year} spots={spots} box={box} on={lit} onPick={() => set({ read: null, id, view: "atlas", at: year, tab: look.tab ? "map" : "" }, true)} room={16} names water /><p className="kx-small">Who held the land in {year}. Borders are approximate. <a className="kx-link" href={CREDIT.url} target="_blank" rel="noopener noreferrer">Source</a></p><button type="button" className="kx-btn" onClick={() => set({ read: null, id, view: "atlas", at: year, tab: look.tab ? "map" : "" }, true)}><Globe2 />See it on the Atlas</button></section>}
        {after.length > 0 && <section><h2>What came after</h2><ul className="ls-line">{after.map((e) => <Row key={e.id} to={e} />)}</ul></section>}
        {before.length > 0 && <section><h2>What came before</h2><ul className="ls-line">{before.map((e) => <Row key={e.id} to={e} />)}</ul></section>}
        {links.length > 0 && <section><h2>Linked in the research</h2><ul className="ls-line">{links.map((t) => { const w = tieWords(t); return <li key={t.to.id}><button type="button" onClick={() => open(t.to)}><small>{KIND_NAME[t.to.kind]}{w && `, ${w}`}</small><b>{t.to.label}</b></button></li>; })}</ul></section>}
        {same.length > 0 && <section><h2>{n.kind === "world" ? "In Punjab in these years" : "In the world in these years"}</h2><ul className="ls-line">{same.map((e) => <Row key={e.id} to={e} />)}</ul></section>}
        {(after.length > 0 || before.length > 0 || same.length > 0) && <p className="kx-small">Before, after and “in these years” go by the date alone. That does not mean that one thing led to the other.</p>}
      </aside>}
    </div>
  </dialog>;
}
