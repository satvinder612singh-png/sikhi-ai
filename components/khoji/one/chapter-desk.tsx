"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Bookmark, BookmarkCheck, ChevronDown, ChevronLeft, ChevronRight, Globe2, MapPin, Pencil, X } from "lucide-react";
import dynamic from "next/dynamic";
import { HighlightButton } from "@/components/reading/highlighter";
import { ReadingLook } from "@/components/reading/reading-look";
import { Reading } from "@/components/gurus/reading";
import { DebateBox } from "@/components/gurus/debate";
import { Reader, type ReaderProps } from "@/components/khoji/preview/reader";
import { KhojiDesignProvider } from "@/components/khoji/preview/design-context";
import type { Debate } from "@/lib/gurus/types";
import type { DesignState } from "@/lib/khoji-design/settings";
import { findStop, keepStop, nameFinder, readStops, relatedChapters, sayShared, takePlace } from "@/lib/khoji-one/reading";
import { canRead } from "@/lib/khoji-one/story";
import { KIND_NAME, type Node } from "@/lib/khoji-one/types";
import { CREDIT, inTheYear } from "@/lib/khoji-map/realms";
import { calm } from "@/lib/motion";
import { boxOf, DotMap, type Spot } from "./dot-map";
import { Marks } from "./panel";
import { neighbours, readJson, useBookmarks, useDetail, useKhoji } from "./state";
import "@/app/gurus/gurus.css";
import "@/app/khoji-preview/khoji-preview.css";
import "@/app/khoji-preview/khoji-studio.css";
import "./chapter-desk.css";

type Body = { reader: ReaderProps; design: DesignState } | { text: string; debate?: Debate };
/** What the side shows: a record of Khoji, or one numbered reference of the chapter. */
type Open = { id: string } | { ref: string };
const BLOCKS = "p, li, tr, h2, h3, h4, h5, blockquote", INSIDE = ".gr-text, .ks-article";
const blocksOf = (box: HTMLElement) => [...box.querySelectorAll<HTMLElement>(INSIDE)].flatMap((t) => [...t.querySelectorAll<HTMLElement>(BLOCKS)]).filter((b) => !b.parentElement?.closest("li, blockquote, details") && b.textContent?.trim());

/** How far to scroll so that something stands a quarter down the page. While the window is still opening it is a little smaller, so that is taken out. */
const downTo = (s: HTMLElement, to: HTMLElement) => { const box = s.getBoundingClientRect(); return s.scrollTop + (to.getBoundingClientRect().top - box.top) / (box.height / s.offsetHeight || 1) - s.clientHeight * 0.26; };

const TextDesk = dynamic(() => import("./text-desk").then((m) => m.TextDesk), { ssr: false });
const Saved = dynamic(() => import("./text-desk").then((m) => m.Saved), { ssr: false });
function Chapter({ node, ready, onRef }: { node: Node; ready: (b: Body) => void; onRef: (ref: string) => void }) {
  const [body, show] = useState<Body | null>(null);
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    readJson<Body>("/api/khoji/one?read=" + encodeURIComponent(node.id), { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) show(data); })
      .catch(() => { if (!controller.signal.aborted) fail(true); });
    return () => controller.abort();
  }, [node.id, attempt]);
  useLayoutEffect(() => { if (body) ready(body); }, [body, ready]);
  if (failed) return <p role="alert">This chapter could not be loaded. <button className="kx-link" onClick={() => { fail(false); retry(a => a + 1); }}>Try again</button> or <a href={node.href}>open its own page</a>.</p>;
  if (!body) return <p role="status">Opening {node.label}…</p>;
  if ("reader" in body) return <KhojiDesignProvider state={body.design} base="/khoji" follow><Reader {...body.reader} onRef={onRef} /></KhojiDesignProvider>;
  return <article className="gr">
    <h1>{node.label}</h1>
    <p className="rd-note">{node.draft && <span>Research draft prepared with AI assistance. A scholar has yet to check it.</span>}<span>{Math.max(1, Math.round(body.text.split(/\s+/).length / 230))} min read</span></p>
    <Reading text={body.text} />
    {body.debate && <DebateBox d={body.debate} />}
  </article>;
}

/** Turns the first mention of a record in each part of the chapter into something to press. Headings, links and Gurmukhi stay as they are. */
function markNames(box: HTMLElement, find: ReturnType<typeof nameFinder>) {
  for (const text of box.querySelectorAll<HTMLElement>(INSIDE)) {
    if (text.dataset.marked) continue; text.dataset.marked = "yes"; const walk = document.createTreeWalker(text, NodeFilter.SHOW_TEXT), nodes: Text[] = []; for (let n = walk.nextNode(); n; n = walk.nextNode()) nodes.push(n as Text);
    let seen = new Set<string>(), part: Element | null = null;
    for (const n of nodes) {
      const p = n.parentElement!; const head = p.closest("h2, h3, h4, h5, h6"); if (head) { if (head !== part) { part = head; seen = new Set(); } continue; }
      if (p.closest("a, button, summary, code, blockquote, [lang='pa'], .kj-gurmukhi, .font-gurmukhi")) continue;
      const hits = find(n.data).filter((h) => !seen.has(h.id) && (seen.add(h.id), true)); if (!hits.length) continue;
      const out = document.createDocumentFragment(); let last = 0;
      for (const h of hits) { out.append(n.data.slice(last, h.at)); const b = document.createElement("button"); b.type = "button"; b.className = "ls-name"; b.dataset.rec = h.id; b.textContent = n.data.slice(h.at, h.at + h.len); out.append(b); last = h.at + h.len; }
      out.append(n.data.slice(last)); n.replaceWith(out);
    }
  }
}

/** One record or reference, beside the text. The place in the chapter does not move. */
function Card({ open, body, shut, show }: { open: Open; body: Body | null; shut: () => void; show: (id: string) => void }) {
  const { net, set, asVisitor } = useKhoji(), id = "id" in open ? open.id : null, n = id ? net.byId.get(id) : undefined, d = useDetail(id, net.rev, asVisitor)?.detail, r = body && "reader" in body && "ref" in open ? body.reader : null, ref = "ref" in open ? open.ref : "", head = useRef<HTMLHeadingElement>(null);
  useEffect(() => { head.current?.focus({ preventScroll: true }); }, [id, ref]);
  const s = r?.sources.find((x) => x.ref === ref), c = r?.claims.find((x) => x.ref === ref), v = r?.visuals.find((x) => x.ref === ref), placed = n && (n.lat !== undefined || (net.ties.get(n.id) ?? []).some((t) => t.to.lat !== undefined)), go = (view: "atlas") => set({ read: null, id, view, tab: "" }, true);
  return (
    <section className="ls-card" aria-label="Reference"><button type="button" className="kx-icon" onClick={shut} aria-label="Close the reference"><X /></button>
      {n ? <><p className="kx-kind">{KIND_NAME[n.kind]}{n.date && `, ${n.date}`}</p><h2 ref={head} tabIndex={-1}>{n.label}</h2>{n.pa && n.pa !== n.label && <p lang="pa">{n.pa}</p>}<Marks n={n} />{n.sum && <p>{n.sum}</p>}{n.draft && <p className="kx-small">Draft research. A scholar has not checked it yet.</p>}
        {d && d.facts.length > 0 && <dl className="kx-facts">{d.facts.slice(0, 5).map(([a, b], i) => <div key={i}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>}
        {d && d.sources.length > 0 && (n.kind === "work" ? d.sources.filter((x) => x.url).slice(0, 2).map((x) => <p key={x.url}><a className="kx-link" href={x.url} target="_blank" rel="noopener noreferrer">Open the source</a></p>) : <><h3>Sources</h3><ul className="kx-src">{d.sources.slice(0, 6).map((x, i) => <li key={i}>{x.url ? <a className="kx-link" href={x.url} target="_blank" rel="noopener noreferrer">{x.title}</a> : x.title}{x.note && <small>{x.note}</small>}</li>)}</ul></>)}
        <div className="kx-acts">{canRead(n) && <button type="button" className="kx-btn" data-main onClick={() => set({ read: n.id }, true)}>Read about it</button>}<button type="button" className="kx-btn" onClick={() => show(n.id)}>Find it in the text</button>{placed && <button type="button" className="kx-btn" onClick={() => go("atlas")}><Globe2 />Map</button>}</div></>
      : s ? <><p className="kx-kind">Source {s.n}, {s.ref}</p><h2 ref={head} tabIndex={-1}><em>{s.title}</em></h2>{s.author && <p>{s.author}</p>}{s.locator && <p>Where: {s.locator}</p>}{s.establishes && <p>{s.establishes}</p>}{s.inspection && <p className="kx-small">Recorded check: {s.inspection}</p>}{s.urls.map((u) => <p key={u}><a className="kx-link" href={u} target="_blank" rel="noopener noreferrer">{u.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60)}</a></p>)}</>
      : c ? <><p className="kx-kind">Claim {c.ref}</p><h2 ref={head} tabIndex={-1}>{c.assertion}</h2>{c.note && <p>{c.note}</p>}</>
      : v ? <><p className="kx-kind">Picture {v.ref}</p><h2 ref={head} tabIndex={-1}>{v.title}</h2><p>{v.licence}</p></>
      : <><h2 ref={head} tabIndex={-1}>{ref}</h2><p>This reference is recorded in another chapter or register.</p></>}
    </section>
  );
}

export default function ChapterDesk({ id }: { id: string }) {
  const { net, set, base: home, asVisitor } = useKhoji(), [saved, keep] = useBookmarks();
  const dialog = useRef<HTMLDialogElement>(null), scroll = useRef<HTMLDivElement>(null);
  const available = useCallback((n: Node) => Boolean(n.kind === "chapter" && n.href && !n.hid && !n.priv), []);
  const chapters = useMemo(() => net.nodes.filter(available), [net, available]);
  const current = chapters.find(n => n.id === id);
  const owner = current?.g?.[0], guru = net.byId.get(owner ?? "");
  const list = chapters.filter(n => n.g?.[0] === owner);
  const index = list.findIndex(n => n.id === id);
  const previous = list[index - 1], next = list[index + 1];
  const followingGuru = owner && net.gurus[net.gurus.indexOf(owner) + 1];
  const onwards = next ?? (followingGuru ? chapters.find(n => n.g?.[0] === followingGuru) : undefined);
  const forward = next ? "Next chapter" : net.byId.get(followingGuru ?? "")?.label;
  const go = (n: Node) => set({ read: n.id }, true);
  const [writing, write] = useState(false), unkept = useRef(false), warn = useCallback((open: boolean) => { unkept.current = open; }, []), [stay, setStay] = useState(false);
  useEffect(() => { write(false); setStay(false); }, [id]);
  const close = () => { if (unkept.current) { setStay(true); scroll.current?.scrollTo(0, 0); return; } set({ read: null }); };

  const [body, setBody] = useState<Body | null>(null), [open, setOpen] = useState<Open | null>(null), [sheet, setSheet] = useState(false), [pct, setPct] = useState(0), [back, setBack] = useState(false), [here, setHere] = useState<Set<string>>(new Set()), [point, setPoint] = useState<string | null>(null);
  const near = useMemo(() => relatedChapters(net.ties, id, available, [previous?.id, onwards?.id].filter((x): x is string => Boolean(x))), [net, id, available, previous?.id, onwards?.id]);
  const links = neighbours(net, id, t => !["person", "place", "event", "teaching"].includes(t.to.kind) || !!t.to.priv || !!t.to.hid).slice(0, 4);
  // Only records that the research itself ties to this chapter can be marked in its text.
  const named = useMemo(() => [...new Map((net.ties.get(id) ?? []).filter((t) => ["person", "place", "teaching", "work", "community", "power"].includes(t.to.kind) && !t.to.priv && !t.to.hid).map((t) => [t.to.id, t.to])).values()], [net, id]);
  const spots = useMemo<Spot[]>(() => [...new Map((net.ties.get(id) ?? []).flatMap((t) => [t.to, ...(["event", "journey"].includes(t.to.kind) && !t.e.auto ? (net.ties.get(t.to.id) ?? []).filter((u) => ["at", "stop"].includes(u.e.t) && u.out).map((u) => u.to) : [])]).filter((n) => n.kind === "place" && n.lat !== undefined && n.lon !== undefined && !n.priv && !n.hid).map((n) => [n.id, { id: n.id, label: n.label.replace(/\s*\(.*$/, ""), lat: n.lat!, lon: n.lon! }])).values()], [net, id]);
  // The colours on the small map are those of the middle year of what the chapter tells.
  const era = useMemo(() => { const l = (net.ties.get(id) ?? []).flatMap((t) => (t.to.kind === "event" && t.to.y0 !== undefined && !t.to.priv && !t.to.hid ? [t.to.y0] : [])).sort((a, b) => a - b), g = guru; return inTheYear(l.length ? l[Math.floor(l.length / 2)] : g?.y0 !== undefined ? ((g.y1 ?? g.y0) + g.y0) / 2 : 1526); }, [net, id, guru]);
  const box = useMemo(() => (spots.length ? boxOf(spots) : null), [spots]);

  useEffect(() => {
    const el = dialog.current!, root = document.documentElement, old = root.style.overflow;
    el.showModal();
    root.style.overflow = "hidden";
    return () => { root.style.overflow = old; el.close(); };
  }, []);
  useEffect(() => { setBody(null); setOpen(null); setPct(0); setBack(false); setHere(new Set()); scroll.current?.scrollTo(0, 0); scroll.current?.focus({ preventScroll: true }); }, [id]);

  // Everything that depends on where the reader is: the year of reading, the lit places, and the paragraph to come back to.
  const blocks = useRef<HTMLElement[]>([]), told = useRef<string[][]>([]), ask = useRef(0), late = useRef(0);
  const line = useCallback(() => { const s = scroll.current; if (!s || !blocks.current.length) return -1; const y = s.getBoundingClientRect().top + s.clientHeight * 0.3; let at = 0; blocks.current.forEach((b, i) => { if (b.getBoundingClientRect().top <= y) at = i; }); return at; }, []);
  const read = useCallback(() => {
    ask.current = 0; const s = scroll.current, at = line(); if (!s || at < 0) return; const top = s.getBoundingClientRect().top, a = blocks.current[0].getBoundingClientRect().top, z = blocks.current.at(-1)!.getBoundingClientRect().bottom, seen = top + s.clientHeight - a, done = Math.round(Math.min(100, Math.max(0, z <= top + s.clientHeight ? 100 : s.scrollTop < 8 ? 0 : (seen / (z - a)) * 100))); setPct(done);
    let now: string[] = []; for (let i = at; i >= 0 && i > at - 7 && !now.length; i -= 1) now = told.current[i]; setHere((o) => (o.size === now.length && now.every((x) => o.has(x)) ? o : new Set(now)));
    window.clearTimeout(late.current); if (s.scrollTop > 40) late.current = window.setTimeout(() => keepStop(id, { p: at, t: blocks.current[at]?.textContent?.trim().slice(0, 40) ?? "", pct: done }), 350);
  }, [id, line]);
  const ready = useCallback((b: Body) => {
    const s = scroll.current; if (!s) return; setBody(b); blocks.current = blocksOf(s); const places = nameFinder(spots.map((p) => net.byId.get(p.id)!)); told.current = blocks.current.map((x) => [...new Set(places(x.textContent ?? "").map((h) => h.id))]); const texts = blocks.current.map((x) => x.textContent ?? ""), want = takePlace(id, texts), stop = want >= 0 ? -1 : findStop(readStops()[id], texts); const own = "reader" in b ? b.reader.sources.filter((x) => x.title.length > 7).map((x) => ({ id: `ref:${x.ref}`, label: x.title, kind: "work" }) as Node) : []; markNames(s, nameFinder([...named, ...own]));
    if (stop > 0) { blocks.current[stop].dataset.stopped = "yes"; setBack(true); } else if (want > 0) { const to = blocks.current[want]; s.scrollTo(0, downTo(s, to)); to.classList.add("ls-found"); read(); } else read();
  }, [id, named, spots, net, read]);
  // Only when the line “You are back” stands above the text does the page know how far down the paragraph is.
  useLayoutEffect(() => { const s = scroll.current, to = back ? s?.querySelector<HTMLElement>("[data-stopped]") : null; if (!s || !to) return; s.scrollTo(0, downTo(s, to)); read(); }, [back, read]);
  useEffect(() => () => { cancelAnimationFrame(ask.current); window.clearTimeout(late.current); }, [id]);
  const show = useCallback((rec: string) => { const s = scroll.current; if (!s) return; const i = told.current.findIndex((l) => l.includes(rec)), to = i >= 0 ? blocks.current[i] : s.querySelector<HTMLElement>(`[data-rec="${CSS.escape(rec)}"]`); if (!to) { setOpen({ id: rec }); return; } setSheet(false); s.scrollTo({ top: downTo(s, to), behavior: calm() ? "auto" : "smooth" }); to.classList.remove("ls-found"); void to.offsetWidth; to.classList.add("ls-found"); }, []);
  const onRef = useCallback((ref: string) => setOpen({ ref }), []);
  const lit = useMemo(() => (point ? new Set([point]) : here), [point, here]), side = Boolean(open) || sheet, marked = saved.includes(id), place = [...here].map((x) => spots.find((s) => s.id === x)?.label).filter(Boolean).slice(0, 2).join(", ");

  return <dialog ref={dialog} className="ls-dialog" data-still aria-label={current?.label ?? "Chapter"} onCancel={e => { e.preventDefault(); if (side) { setOpen(null); setSheet(false); } else close(); }} onClose={() => { /* A browser may close a window by itself on the second Escape. */ if (unkept.current) dialog.current?.showModal(); close(); }}>
    <div className="ls-toolbar">
      <button type="button" aria-label="Close chapter" onClick={close}><X size={20} /></button>
      <nav className="ls-crumbs" aria-label="Breadcrumb"><ol><li className="ls-wide"><button type="button" className="kx-link" onClick={() => set({ read: null, id: null, view: "atlas" }, true)}>Khoji</button></li>{guru && <li><Link className="kx-link" href={guru.href ?? home}>{guru.label.replace(/^Sri /, "")}</Link></li>}
        {current && <li aria-current="page"><label>Chapter {index + 1} of {list.length} <ChevronDown size={15} aria-hidden />
          <select value={id} aria-label="Jump to chapter" onChange={e => set({ read: e.target.value }, true)}>{list.map((n, i) => <option key={n.id} value={n.id}>{i + 1}. {n.label}</option>)}</select></label></li>}</ol></nav>
      {net.writer && !asVisitor && current && !writing && <button type="button" className="ls-edit" onClick={() => { setOpen(null); setSheet(false); setBack(false); blocks.current = []; write(true); scroll.current?.scrollTo(0, 0); }}><Pencil size={17} aria-hidden /><span>Edit</span></button>}
      {!writing && <HighlightButton />}
      <ReadingLook />
      {current && <button type="button" aria-pressed={marked} aria-label={marked ? "Remove the bookmark" : "Bookmark this chapter"} title="Bookmark" onClick={() => keep(id)}>{marked ? <BookmarkCheck size={20} /> : <Bookmark size={20} />}</button>}
      {box && !writing && <button type="button" className="ls-tomap" aria-expanded={sheet} aria-label="Map of this chapter" title="Map of this chapter" onClick={() => { setOpen(null); setSheet(!sheet); }}><MapPin size={20} /></button>}
      {!writing && previous && <button type="button" aria-label="Previous chapter" title={previous.label} onClick={() => go(previous)}><ChevronLeft size={20} /></button>}
      {!writing && onwards && <button type="button" className="ls-forward" aria-label={forward} title={onwards.label} onClick={() => go(onwards)}><span>Next</span><ChevronRight size={18} /></button>}
      <div className="ls-far" role="progressbar" aria-label="Read so far" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{ transform: `scaleX(${pct / 100})` }} /></div>
    </div>
    <div className="ls-body" data-side={side || undefined}>
      <div ref={scroll} className="ls-scroll" tabIndex={0} role="region" aria-label="Chapter text" onScroll={() => { if (!ask.current) ask.current = requestAnimationFrame(read); }}>
        <div className="ls-page" key={id} {...(!writing && current ? { "data-hl-page": `/khoji?read=${encodeURIComponent(id)}`, "data-hl-title": current.label } : {})} onClickCapture={e => {
          if (writing || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
          const rec = (e.target as Element).closest<HTMLElement>("[data-rec]")?.dataset.rec; if (rec) { e.stopPropagation(); setSheet(false); setOpen(rec.startsWith("ref:") ? { ref: rec.slice(4) } : { id: rec }); return; }
          const href = (e.target as Element).closest("a")?.getAttribute("href");
          const to = href?.startsWith("/khoji?") ? new URLSearchParams(href.split("?")[1]).get("read") : null, dest = href && (chapters.find(n => n.href === href) ?? (to ? net.byId.get(to) : undefined));
          if (dest) { e.preventDefault(); e.stopPropagation(); go(dest); }
        }}>
          {!current ? <p role="status">This chapter is unavailable.</p> : writing ? <>{stay && <p className="td-say" role="alert">Some of your words are not kept yet. Keep them first, or press Close below.</p>}<TextDesk id={id} warn={warn} done={() => { unkept.current = false; setStay(false); write(false); setBody(null); scroll.current?.scrollTo(0, 0); }} /></> : <>
            {net.writer && <Saved id={id} />}
            {back && <p className="ls-back" role="status">You are back where you stopped. <button type="button" className="kx-link" onClick={() => { setBack(false); scroll.current?.scrollTo({ top: 0, behavior: calm() ? "auto" : "smooth" }); }}>Start from the beginning</button></p>}
            <Chapter node={current} ready={ready} onRef={onRef} />
            <nav className="ls-turn" aria-label="Chapters in order">
              {previous && <a rel="prev" href={previous.href}><small>← Previous chapter</small>{previous.label}</a>}
              {onwards && <a rel="next" href={onwards.href}><small>{forward} →</small>{onwards.label}</a>}
            </nav>
            {near.length > 0 && <section className="ls-near" aria-labelledby="ls-near"><h2 id="ls-near">Chapters that connect with this one</h2><ul>{near.map(({ n, why }) => <li key={n.id}><a href={n.href}><small>{net.byId.get(n.g?.[0] ?? "")?.label.replace(/^Sri /, "")}</small><b>{n.label}</b><span>{sayShared(why)}</span></a></li>)}</ul></section>}
            {!!links.length && <nav className="ls-related" aria-label="Related records"><h2>Explore connections</h2>
              {links.map(({ to }) => <button type="button" key={to.id} data-rec={to.id}>{to.label}</button>)}
            </nav>}
          </>}
        </div>
      </div>
      {current && <aside className="ls-side" aria-label="Beside the chapter">
        {open ? <Card open={open} body={body} shut={() => { setOpen(null); scroll.current?.focus({ preventScroll: true }); }} show={show} /> : <p className="ls-hint kx-small">Press an underlined name{body && "reader" in body ? " or a numbered reference" : ""} in the text to read about it here.</p>}
        {box && (!open || !sheet) && <section className="ls-map"><h2>Places in this chapter</h2><DotMap key={side ? "open" : "shut"} year={era} spots={spots} box={box} on={lit} setOn={setPoint} onPick={show} room={16} names water /><p className="kx-small" aria-live="off">{place ? `Reading about ${place}` : `${spots.length} ${spots.length === 1 ? "place is" : "places are"} on the map`}. Press a place to go to it in the text. Colours show who held the land in {era}. <a className="kx-link" href={CREDIT.url} target="_blank" rel="noopener noreferrer">Source</a></p><button type="button" className="kx-btn" onClick={() => set({ read: null, id, view: "atlas", tab: "" }, true)}><Globe2 />Open the large map</button></section>}
        <button type="button" className="kx-btn ls-shut" onClick={() => { setOpen(null); setSheet(false); }}>Back to the text</button>
      </aside>}
    </div>
  </dialog>;
}
