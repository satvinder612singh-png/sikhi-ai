"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Clock, Columns3, Globe2, Network, Settings2, SlidersHorizontal, X } from "lucide-react";
import { type GroupId, GROUPS, type LayerId, LAYERS, type Network as Raw, type Node, TABS, type TabId } from "@/lib/khoji-one/types";
import { DebateBox } from "@/components/gurus/debate";
import { AtlasView } from "./atlas";
import { Desk } from "./desk";
import { GraphView } from "./graph";
import { LibraryView, Panel, tabOf, TopicList } from "./panel";
import { SearchBar, SearchView } from "./search";
import { type Khoji, KhojiProvider, type Net, prepare, readJson, useBookmarks, useDetail, useKhoji, useLook, type ViewId, VIEWS } from "./state";
import { TimelineView, WorldView } from "./time";

const ICON = { graph: Network, atlas: Globe2, timeline: Clock, world: Columns3, library: BookOpen };
/** What can be read before the records arrive, and without any script: who the Gurus are and where their research is. */
export type First = { id: string; label: string; pa: string; date: string; href: string; empty: boolean }[];

export function KhojiOne({ base, guru, first, preview }: { base: string; guru?: string; first: First; preview?: boolean }) {
  const [net, setNet] = useState<Net | null>(null), [error, setError] = useState(""), [asVisitor, setVisitor] = useState(false), [side, setSide] = useState(false), [edit, setEdit] = useState<string | null>(null);
  const start = useMemo(() => (guru ? { gurus: [guru], tab: "overview" } : {}), [guru]), l = useLook(net, base, start, guru ?? null);
  const load = useCallback(() => { setError(""); readJson<Raw & { founder?: boolean }>(`/api/khoji/one${asVisitor ? "?as=visitor" : ""}`).then((r) => setNet(prepare(r))).catch((e: Error) => setError(e.message)); }, [asVisitor]);
  useEffect(load, [load]);
  // An old address of a record that was joined with another leads to the shared one.
  useEffect(() => { if (net && l.look.id && !net.byId.has(l.look.id)) { const to = net.was[l.look.id]; l.set({ id: to && net.byId.has(to) ? to : null }); } }, [net, l.look.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // The stage fills what is left of the screen under the header, whatever bars the page has.
  const box = useRef<HTMLDivElement>(null); useEffect(() => { const fit = () => { const b = box.current; if (b) b.style.setProperty("--kx-top", `${Math.round((b.querySelector(".kx-body")?.getBoundingClientRect().top ?? 230) + window.scrollY)}px`); }; fit(); const o = new ResizeObserver(fit); if (box.current) o.observe(box.current); o.observe(document.body); return () => o.disconnect(); }, [net, asVisitor]);
  const value: Khoji | null = net ? { ...l, net, reload: load, asVisitor, setVisitor, guru: guru ?? null } : null, v = l.look.view, founder = Boolean(net?.founder);
  const choices = l.look.off.length + l.look.layers.length + (guru ? 0 : l.look.gurus.length) + (l.look.from !== null || l.look.to !== null ? 1 : 0);
  const surface = useRef<HTMLDivElement>(null);
  const previous = useRef<number | null>(null);
  useEffect(() => {
    const index = VIEWS.findIndex(item => item.id === v);
    const last = previous.current;
    previous.current = index;
    const root = document.documentElement;
    if (last === null || index === last || !surface.current?.animate ||
        root.matches('[data-reduced-motion="true"],[data-ls-still],[data-page-transition="none"]') ||
        matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const move = surface.current.animate([
      { opacity: .65, translate: index < last ? "-14px" : "14px" },
      { opacity: 1, translate: "0px" }
    ], { duration: 205, easing: "ease-out" });
    return () => move.cancel();
  }, [v]);
  if (!value || !net) return <div className="kx" data-loading><div className="kx-first"><h1>{guru ? first.find((g) => g.id === guru)?.label : "Khoji"}</h1><p role="status">{error || "Opening the records…"}</p>{error && <button type="button" className="kx-btn" onClick={load}>Try again</button>}<ol>{first.map((g) => <li key={g.id}><a href={g.href}><b>{g.label}</b></a> <span lang="pa">{g.pa}</span><small>{g.date}{g.empty && ". Research to come"}</small></li>)}</ol></div></div>;
  const tab = l.look.tab || "overview", mode: ViewId | "tab" = v === "search" || v === "desk" ? v : guru ? (tab === "graph" ? "graph" : tab === "map" ? "atlas" : tab === "timeline" ? "timeline" : tab === "world" ? "world" : "tab") : v, stage = mode === "graph" || mode === "atlas";
  return (
    <KhojiProvider value={value}><div ref={box} className="kx" data-mode={mode} data-guru={guru ? "" : undefined} data-panel={l.look.id ? "" : undefined}>
      <div className="kx-head">
        <SearchBar />
        {!guru && <nav className="kx-views" aria-label="Views of Khoji">{VIEWS.map((x) => { const I = ICON[x.id]; return <button key={x.id} type="button" aria-current={v === x.id ? "page" : undefined} onClick={() => l.set({ view: x.id }, true)}><I aria-hidden="true" /><span>{x.label}</span></button>; })}</nav>}
        <button type="button" className="kx-btn kx-filter" aria-expanded={side} onClick={() => setSide(!side)}><SlidersHorizontal />{guru ? "Contents" : "Filters"}{!guru && choices > 0 && <b>{choices}</b>}</button>
        {founder && <button type="button" className="kx-btn" aria-pressed={v === "desk"} onClick={() => l.set({ view: v === "desk" ? "graph" : "desk" }, true)}><Settings2 />Your desk</button>}
      </div>
      {preview && founder && v !== "desk" && <p className="kx-preview">Private preview. Only you can see this page. <label><input type="checkbox" checked={asVisitor} onChange={(e) => setVisitor(e.target.checked)} /> Show it as visitors would see it</label> <button type="button" className="kx-link" onClick={() => l.set({ view: "desk" }, true)}>Open it to everyone</button></p>}
      <div className="kx-body">
        <div className="kx-side" data-open={side || undefined}><button type="button" className="kx-x" onClick={() => setSide(false)} aria-label="Close"><X /></button>{guru ? <GuruMenu guru={guru} done={() => setSide(false)} /> : <Filters />}</div>
        <div ref={surface} className="kx-main" data-stage={stage || undefined}>
          {guru && <GuruTop guru={guru} />}
          {mode === "graph" ? <GraphView only={guru} /> : mode === "atlas" ? <AtlasView only={guru} /> : mode === "timeline" ? <TimelineView /> : mode === "world" ? <WorldView /> : mode === "library" ? <LibraryView /> : mode === "search" ? <SearchView /> : mode === "desk" ? <Desk edit={edit} setEdit={setEdit} preview={Boolean(preview)} /> : <GuruTab guru={guru!} tab={tab} />}
        </div>
        {l.look.id && mode !== "desk" && <Panel onEdit={founder && !asVisitor ? (id) => { setEdit(id); l.set({ view: "desk" }, true); } : undefined} />}
      </div>
    </div></KhojiProvider>
  );
}

function Filters() {
  const { net, look, set, pick } = useKhoji(), flip = <T extends string>(l: T[], x: T) => (l.includes(x) ? l.filter((i) => i !== x) : [...l, x]), [saved, keep] = useBookmarks(), marks = saved.map((i) => net.byId.get(net.was[i] ?? i)).filter((x): x is Node => Boolean(x)), any = look.off.length + look.layers.length + look.gurus.length || look.from !== null || look.to !== null;
  return (
    <div className="kx-filters">
      <fieldset><legend>Gurus</legend>{net.gurus.map((g) => { const n = net.byId.get(g); return n ? <label key={g} className="kx-check"><input type="checkbox" checked={look.gurus.includes(g)} onChange={() => set({ gurus: flip(look.gurus, g) })} /><span>{n.label.replace(/^Sri /, "")}{n.empty && <small>Research to come</small>}</span></label> : null; })}</fieldset>
      <fieldset><legend>Years</legend><div className="kx-yr"><Year k="from" label="From" /><Year k="to" label="To" /></div></fieldset>
      <fieldset><legend>Kinds of record</legend>{GROUPS.map((g) => <label key={g.id} className="kx-check"><input type="checkbox" checked={!look.off.includes(g.id)} onChange={() => set({ off: flip<GroupId>(look.off, g.id) })} /><span><i data-group={g.id} />{g.label}</span></label>)}</fieldset>
      <fieldset><legend>Evidence</legend>{LAYERS.map((x) => <label key={x.id} className="kx-check"><input type="checkbox" checked={look.layers.includes(x.id)} onChange={() => set({ layers: flip<LayerId>(look.layers, x.id) })} /><span>{x.label}<small>{x.id === "sure" ? "Documents of the time, Gurbani, near witnesses" : x.id === "told" ? "Later Sikh histories and sakhis" : x.id === "modern" ? "What historians today have worked out" : "Disputes and our own estimates"}</small></span></label>)}</fieldset>
      {any && <button type="button" className="kx-btn" onClick={() => set({ off: [], layers: [], gurus: [], from: null, to: null })}>Clear the filters</button>}
      {marks.length > 0 && <fieldset><legend>Your bookmarks</legend><ul>{marks.map((n) => <li key={n.id}><button type="button" className="kx-link" onClick={() => pick(n.id)}>{n.label}</button> <button type="button" className="kx-x2" aria-label={`Remove ${n.label}`} onClick={() => keep(n.id)}>×</button></li>)}</ul></fieldset>}
      <div className="kx-legend"><p><i className="is-ring2" />Topic. Press it to open its records.</p><p><i className="is-hollow" />Research to come</p><p><i className="is-line" />Stated in the research</p><p><i className="is-dash" />Disputed</p><p><i className="is-dots" />One record names the other</p></div>
      <p className="kx-small">See also <Link className="kx-link" href="/khoji/economics">Economics of Sikhi</Link> and <Link className="kx-link" href="/khoji/population">Population</Link>.</p>
    </div>
  );
}
function Year({ k, label }: { k: "from" | "to"; label: string }) { const { look, set } = useKhoji(), [t, setT] = useState(look[k]?.toString() ?? ""); useEffect(() => setT(look[k]?.toString() ?? ""), [look, k]); const done = () => { const n = Number(t); set({ [k]: t && n >= 1000 && n <= 2100 ? Math.round(n) : null }); }; return <label>{label}<input type="number" inputMode="numeric" min={1000} max={2100} value={t} onChange={(e) => setT(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === "Enter") done(); }} /></label>; }

/** How many records each part of a Guru’s workspace holds. A part without records stays in the list and says so. */
function useParts(guru: string) { const { net } = useKhoji(); return useMemo(() => { const m = new Map<TabId, number>(); for (const t of net.ties.get(guru) ?? []) { if (t.e.t === "part" && t.out) { const k = tabOf(t.to.id, guru); m.set(k, (m.get(k) ?? 0) + (net.ties.get(t.to.id) ?? []).filter((x) => x.e.t === "in").length); } } const own = net.nodes.filter((n) => n.g?.includes(guru)); m.set("timeline", own.filter((n) => n.kind === "event").length); m.set("map", own.filter((n) => n.kind === "place" && n.lat !== undefined).length); m.set("life", own.filter((n) => n.kind === "chapter").length); m.set("related", (net.ties.get(guru) ?? []).filter((t) => t.e.t !== "part").length); m.set("graph", net.ties.get(guru)?.length ?? 0); if (!m.get("world")) m.set("world", 1); return m; }, [net, guru]); }
function GuruMenu({ guru, done }: { guru: string; done: () => void }) {
  const { look, set, net, base } = useKhoji(), parts = useParts(guru), tab = look.tab || "overview", go = (t: string) => { set({ tab: t, view: "graph" }, true); done(); };
  return <nav className="kx-menu" aria-label={net.byId.get(guru)!.label}><button type="button" aria-current={tab === "overview" ? "page" : undefined} onClick={() => go("overview")}>Overview</button>{TABS.map((t) => { const n = parts.get(t.id) ?? 0; return <button key={t.id} type="button" aria-current={tab === t.id ? "page" : undefined} disabled={!n} onClick={() => go(t.id)}>{t.label}{!n && <small>none yet</small>}</button>; })}<Link href={base}>All of Khoji</Link></nav>;
}
function GuruTop({ guru }: { guru: string }) {
  const { net, base } = useKhoji(), i = net.gurus.indexOf(guru), n = net.byId.get(guru)!, a = net.byId.get(net.gurus[i - 1] ?? ""), b = net.byId.get(net.gurus[i + 1] ?? ""), to = (x: Node) => (base === "/khoji" ? x.href! : x.href!), top = useRef<HTMLElement>(null);
  return <header ref={top} className="kx-guru"><div><h1>{n.label}</h1><p><span lang="pa">{n.pa}</span> <span>{n.date}</span></p></div><nav aria-label="Gurus in order">{a && <Link href={to(a)}>← {a.label.replace(/^Sri /, "")}</Link>}{b && <Link href={to(b)}>{b.label.replace(/^Sri /, "")} →</Link>}</nav></header>;
}
function GuruTab({ guru, tab }: { guru: string; tab: string }) {
  const { net, pick, set, asVisitor } = useKhoji(), n = net.byId.get(guru)!, d = useDetail(guru, net.rev, asVisitor), topics = (net.ties.get(guru) ?? []).filter((t) => t.e.t === "part" && t.out).map((t) => t.to), chapters = net.nodes.filter((x) => x.kind === "chapter" && x.g?.includes(guru));
  if (tab === "life") return <div className="kx-page"><h1>Life chapters</h1><p className="kx-small">Draft research, prepared with AI help. A scholar has not checked it yet.</p>{topics.map((t) => { const l = (net.ties.get(t.id) ?? []).filter((x) => x.e.t === "in" && x.to.kind === "chapter").map((x) => x.to); return l.length ? <section key={t.id}><h2>{t.label}</h2><ol className="kx-books">{l.map((c) => <li key={c.id}><div>{c.priv ? <b>{c.label}</b> : <Link href={c.href!}><b>{c.label}</b></Link>}{c.sum && <p>{c.sum}</p>}</div><button type="button" className="kx-btn" onClick={() => pick(c.id)}>Links</button></li>)}</ol></section> : null; })}</div>;
  if (tab === "sources") return <div className="kx-page"><h1>Sources and bibliography</h1><ul className="kx-items">{net.nodes.filter((x) => x.kind === "work" && x.g?.includes(guru)).sort((a, b) => a.label.localeCompare(b.label)).map((x) => <li key={x.id}><button type="button" className="kx-link" onClick={() => pick(x.id)}>{x.label}</button>{x.sum && <small>{x.sum}</small>}</li>)}</ul></div>;
  if (TABS.some((t) => t.id === tab)) return <TopicList guru={guru} tab={tab as TabId} />;
  return (
    <div className="kx-page"><p className="kx-lead">{n.sum}</p>{n.empty && <p className="kx-note">LearnSikhi has not written this Guru’s research yet. What is here comes from other chapters.</p>}
      {topics.length > 0 && <section><h2>Topics</h2><ul className="kx-topics">{topics.map((t) => <li key={t.id}><button type="button" onClick={() => { const to = tabOf(t.id, guru); set({ tab: to === "life" ? "graph" : to, id: to === "life" ? t.id : null }, true); }}><b>{t.label}</b><small>{t.sum}</small></button></li>)}</ul></section>}
      {d?.detail?.debate && <DebateBox d={d.detail.debate} />}
      {chapters.length > 0 && <section><h2>Start reading</h2><ol className="kx-books">{chapters.slice(0, 4).map((c) => <li key={c.id}><div>{c.priv ? <b>{c.label}</b> : <Link href={c.href!}><b>{c.label}</b></Link>}{c.sum && <p>{c.sum}</p>}</div></li>)}</ol>{chapters.length > 4 && <button type="button" className="kx-btn" onClick={() => set({ tab: "life" }, true)}>All {chapters.length} chapters</button>}</section>}
      {!topics.length && <section><h2>What other chapters say</h2><ul className="kx-chips">{(net.ties.get(guru) ?? []).filter((t) => !t.e.auto).slice(0, 30).map((t, i) => <li key={i}><button type="button" onClick={() => pick(t.to.id)}>{t.to.label}</button></li>)}</ul></section>}
    </div>
  );
}
