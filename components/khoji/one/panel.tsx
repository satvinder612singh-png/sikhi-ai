"use client";

import Link from "next/link";
import { ChapterLink } from "./chapter-index";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Bookmark, BookmarkCheck, Clock, Globe2, Library, Network, Pencil, Share2, X } from "lucide-react";
import { DebateBox } from "@/components/gurus/debate";
import { CON_NAME, EVIDENCE, type Edge, type GroupId, groupOf, GROUPS, type Kind, KIND_NAME, LAYERS, layerOf, LINKS, type Node, TABS, type TabId } from "@/lib/khoji-one/types";
import { neighbours, type Tie, useBookmarks, useDetail, useKhoji } from "./state";

/** What kind of evidence a record or link rests on, always in words. */
export function Marks({ n, brief }: { n: Pick<Node, "ev" | "draft" | "priv" | "hid" | "empty">; brief?: boolean }) {
  const layer = layerOf(n.ev);
  if (!layer && !n.priv && !n.hid && (brief || !n.empty)) return null;
  return <span className="kx-marks">{layer && <span className="kx-ev" data-layer={layer} title={n.ev?.map((e) => EVIDENCE[e]).join(", ")}>{LAYERS.find((l) => l.id === layer)!.label}</span>}{!brief && n.empty && <span className="kx-ev">Research to come</span>}{n.priv && <span className="kx-ev" data-own>Private</span>}{n.hid && <span className="kx-ev" data-own>Hidden</span>}</span>;
}
const words = (t: Tie) => { const { e, out } = t; if (e.say) return out ? e.say : null; return LINKS[e.t][out ? 0 : 1]; };
const HEAD: [string, Kind[]][] = [["Gurus", ["guru"]], ["People", ["person", "community"]], ["Places", ["place"]], ["Journeys", ["journey"]], ["Events", ["event", "power", "period"]], ["Gurbani", ["gurbani"]], ["Teachings and institutions", ["teaching"]], ["Sakhis", ["sakhi"]], ["Debates", ["debate"]], ["Chapters to read", ["chapter"]], ["World history", ["world"]], ["Sources and manuscripts", ["work"]]];
function Tied({ t, here }: { t: Tie; here: Node }) {
  const { pick } = useKhoji(), w = words(t), names = t.e.auto && t.e.t === "mentions";
  return <li><button type="button" className="kx-link" onClick={() => pick(t.to.id)}>{t.to.label}</button><small>{w ? `${w.charAt(0).toUpperCase()}${w.slice(1)}` : `${t.to.label} ${t.e.say} ${here.label}`}{t.e.dis && ". Disputed"}{names && " in the research"}{t.e.src && <em>Source: {t.e.src}</em>}</small><Marks n={{ ev: t.e.ev }} brief /></li>;
}
export function Connections({ id, open = 6 }: { id: string; open?: number }) {
  const { net } = useKhoji(), here = net.byId.get(id)!, ties = useMemo(() => neighbours(net, id, (t) => t.e.t === "part" || t.e.t === "in"), [net, id]), [all, setAll] = useState<Set<string>>(new Set()); useEffect(() => setAll(new Set()), [id]);
  return <>{HEAD.map(([h, kinds]) => { const l = ties.filter((t) => kinds.includes(t.to.kind)); if (!l.length) return null; const more = all.has(h); return <section key={h}><h3>{h} <small>{l.length}</small></h3><ul className="kx-ties">{(more ? l : l.slice(0, open)).map((t) => <Tied key={t.to.id} t={t} here={here} />)}</ul>{l.length > open && !more && <button type="button" className="kx-btn" onClick={() => setAll(new Set([...all, h]))}>Show all {l.length}</button>}</section>; })}</>;
}
export const Item = ({ n }: { n: Node }) => { const { pick, look } = useKhoji(); return <li data-on={look.id === n.id || undefined}><button type="button" className="kx-link" onClick={() => pick(n.id)} lang={n.kind === "gurbani" && n.pa === n.label ? "pa" : undefined}>{n.label}</button>{(n.date || n.sum) && <small>{n.date && <b>{n.date}. </b>}{n.sum}</small>}<Marks n={n} /></li>; };

export function Panel({ onEdit }: { onEdit?: (id: string) => void }) {
  const { net, look, pick, set, back, canBack, trail, asVisitor } = useKhoji(), n = look.id ? net.byId.get(look.id) : undefined, d = useDetail(look.id, net.rev, asVisitor), [saved, keep] = useBookmarks(), [said, setSaid] = useState(""), [tall, setTall] = useState(false);
  useEffect(() => setSaid(""), [look.id]);
  if (!n) return null;
  const books = n.kind === "guru" ? net.nodes.filter(c => c.kind === "chapter" && c.g?.includes(n.id) && c.href && !c.priv && !c.hid) : [];
  const topic = n.kind === "topic", topics = (net.ties.get(n.id) ?? []).filter((t) => t.e.t === "part" && t.out).map((t) => t.to), inside = topic ? (net.ties.get(n.id) ?? []).filter((t) => t.e.t === "in" && t.out).map((t) => t.to) : [], mine = topic ? [] : (net.ties.get(n.id) ?? []).filter((t) => t.e.t === "in" && !t.out).map((t) => t.to);
  const share = async () => { const url = window.location.href; try { if (navigator.share && window.matchMedia("(pointer: coarse)").matches) { await navigator.share({ title: n.label, url }); return; } await navigator.clipboard.writeText(url); setSaid("The link is copied."); } catch { setSaid(url); } };
  const path = trail.slice(0, -1).slice(-4).map((i) => net.byId.get(i)).filter((x): x is Node => Boolean(x) && x!.id !== n.id), x = d?.detail, placed = n.lat !== undefined || (net.ties.get(n.id) ?? []).some((t) => t.to.lat !== undefined);
  return (
    <aside key={n.id} className="kx-panel" aria-label={n.label} data-kind={n.kind} data-tall={tall || undefined}>
      <button type="button" className="kx-pull" aria-expanded={tall} onClick={() => setTall(!tall)}>{tall ? "Smaller" : "Read more"}</button>
      <div className="kx-bar">{canBack && <button type="button" onClick={back} aria-label="Back"><ArrowLeft /></button>}<span>{path.map((p) => <span key={p.id}><button type="button" className="kx-link" onClick={() => pick(p.id)}>{p.label.replace(/^Sri /, "")}</button> → </span>)}</span><button type="button" onClick={() => pick(null)} aria-label="Close"><X /></button></div>
      <p className="kx-kind">{KIND_NAME[n.kind]}{n.date && `, ${n.date}`}</p>
      <h2>{n.label}</h2>{n.pa && n.pa !== n.label && n.kind !== "gurbani" && <p lang="pa" className="kx-pa">{n.pa}</p>}<Marks n={n} />
      {n.draft && !topic && <p className="kx-small">Draft research. A scholar has not checked it yet.</p>}
      {n.kind === "gurbani" && x?.text && <p lang="pa" className="kx-bani">{x.text.split("\n").map((l, i) => <span key={i}>{l}</span>)}</p>}
      {n.sum && !topic && <p>{n.sum}</p>}{n.empty && <p className="kx-note">LearnSikhi has not written this Guru’s research yet. The records below come from other chapters.</p>}
      {n.con && <p className="kx-note"><b>{CON_NAME[n.con][0]}.</b> {CON_NAME[n.con][1]}</p>}
      <div className="kx-acts">
        {n.href && !n.priv && !n.href.startsWith("/khoji/gurus") && ["gurbani", "sakhi"].includes(n.kind) && <Link className="kx-btn" data-main href={n.href}>Read it in full</Link>}
        {n.kind === "chapter" && n.href && !n.priv && !n.hid && <button type="button" className="kx-btn" data-main onClick={() => pick(n.id)}>Read the chapter</button>}
        {n.kind === "guru" && !n.empty && <Link className="kx-btn" data-main href={n.href!}>Open the life of the Guru</Link>}
        {look.view !== "graph" && <button type="button" className="kx-btn" onClick={() => set({ view: "graph" }, true)}><Network />Graph</button>}{look.view !== "atlas" && placed && <button type="button" className="kx-btn" onClick={() => set({ view: "atlas" }, true)}><Globe2 />Map</button>}
        {look.view !== "timeline" && n.y0 !== undefined && <button type="button" className="kx-btn" onClick={() => set({ view: "timeline", from: n.y0!, to: n.y1 ?? n.y0! }, true)}><Clock />These years</button>}
        <button type="button" className="kx-icon" aria-pressed={saved.includes(n.id)} onClick={() => keep(n.id)} aria-label={saved.includes(n.id) ? "Remove the bookmark" : "Bookmark"} title="Bookmark">{saved.includes(n.id) ? <BookmarkCheck /> : <Bookmark />}</button><button type="button" className="kx-icon" onClick={share} aria-label="Share" title="Share"><Share2 /></button>{onEdit && !topic && <button type="button" className="kx-icon" onClick={() => onEdit(n.id)} aria-label="Edit this record" title="Edit"><Pencil /></button>}
      </div>
      {said && <p className="kx-small" role="status">{said}</p>}
      {!!books.length && <section><h3>Start reading</h3><ol className="kx-items">
        {books.slice(0,3).map((c,i) => <li key={c.id}><ChapterLink chapter={c}>{i+1}. {c.label}</ChapterLink></li>)}
      </ol>{books.length > 3 && n.href && <Link className="kx-link" href={n.href}>All {books.length} chapters →</Link>}</section>}
      {topics.length > 0 && <section><h3>Topics</h3><ul className="kx-chips">{topics.map((t) => <li key={t.id}><button type="button" onClick={() => pick(t.id)}>{t.label}<small>{parseInt(t.sum ?? "", 10) || ""}</small></button></li>)}</ul></section>}
      {topic && <ul className="kx-items">{inside.sort((a, b) => Number(b.kind === "chapter") - Number(a.kind === "chapter") || (a.y0 ?? 9999) - (b.y0 ?? 9999) || a.label.localeCompare(b.label)).slice(0, 200).map((i) => <Item key={i.id} n={i} />)}</ul>}
      {d?.error && <p className="kx-note">{d.error}</p>}
      {x && <>
        {(n.alt?.length || n.modern || n.lat !== undefined) && <section><h3>Names{n.lat !== undefined && " and position"}</h3>{n.alt && <p>Also written: {n.alt.join("; ")}</p>}{n.modern && <p>Today: {n.modern}</p>}{n.lat !== undefined && <p>{n.lat.toFixed(4)}, {n.lon!.toFixed(4)}. {n.prec === "exact_site" ? "The exact site." : n.prec === "disputed_location" ? "The position is disputed." : n.prec === "symbolic_geography" ? "A symbolic place, not a sure position." : "Good to the village or town."} <a className="kx-link" href={`https://www.openstreetmap.org/?mlat=${n.lat}&mlon=${n.lon}#map=12/${n.lat}/${n.lon}`} target="_blank" rel="noopener noreferrer">See it on a modern map</a></p>}</section>}
        {x.debate && <DebateBox d={x.debate} />}
        {x.claims?.map((c, i) => <p key={i} className="kx-note">{c.note ?? c.say}</p>)}
      </>}
      {!topic && <Connections id={n.id} />}
      {mine.length > 0 && <section><h3>Found under</h3><ul className="kx-chips">{mine.map((t) => <li key={t.id}><button type="button" onClick={() => pick(t.id)}>{net.byId.get(t.g?.[0] ?? "")?.label.replace(/^Sri /, "")}: {t.label}</button></li>)}</ul></section>}
      {x && x.facts.length > 0 && <section><h3>From the research</h3><dl className="kx-facts">{x.facts.map(([a, v], i) => <div key={i}><dt>{a}</dt><dd>{/^https?:\/\/\S+$/.test(v) ? <a className="kx-link" href={v} target="_blank" rel="noopener noreferrer">{v}</a> : v}</dd></div>)}</dl></section>}
      {x && x.sources.length > 0 && <section><h3>Sources</h3><ul className="kx-src">{x.sources.map((s, i) => <li key={i}>{s.url ? <a className="kx-link" href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> : s.title}{s.note && <small>{s.note}</small>}</li>)}</ul></section>}
      {x && x.from.length > 1 && <details><summary>Joined from {x.from.length} records</summary><ul className="kx-src">{x.from.map((f) => <li key={f.id}><b>{f.title}</b> <small>{f.id}</small>{f.words && f.words !== n.sum && <p>{f.words}</p>}</li>)}</ul></details>}
      {x && !x.sources.length && !["guru", "chapter", "work"].includes(n.kind) && !(net.ties.get(n.id) ?? []).some((t) => t.e.t === "cites" && t.out) && <p className="kx-small">This record does not name its source yet. Look in its chapter.</p>}
      {x?.text && n.kind !== "gurbani" && <section><h3>Text</h3>{x.text.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</section>}
    </aside>
  );
}

/** Chapters and sources. The library only points to them; each text is kept once. */
export function LibraryView({ only }: { only?: string }) {
  const { net, look, shows } = useKhoji(), [q, setQ] = useState(""), [what, setWhat] = useState<"chapter" | "work">("chapter"), found = useMemo(() => (q.trim() ? new Set(net.find(q).map((x) => x.n.id)) : null), [q, net]), list = net.nodes.filter((n) => n.kind === what && shows(n) && (!found || found.has(n.id))), groups = [...net.gurus, ""].map((g) => [g, list.filter((n) => (g ? n.g?.[0] === g : !n.g?.length))] as const).filter(([, l]) => l.length);
  return <div className="kx-page">{!only && <h1>Library</h1>}<div className="kx-row"><div className="kx-seg" role="group" aria-label="What to list"><button type="button" aria-pressed={what === "chapter"} onClick={() => setWhat("chapter")}>Chapters</button><button type="button" aria-pressed={what === "work"} onClick={() => setWhat("work")}>Sources and manuscripts</button></div><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find in this list" aria-label="Find in this list" /></div>
    {groups.map(([g, l]) => <section key={g}><h2>{g ? net.byId.get(g)!.label : "General"} <small>{l.length}</small></h2><ol className="kx-books">{l.map((n) => <li key={n.id} data-on={look.id === n.id || undefined}><div>{n.kind === "chapter" && n.href && !n.priv ? <ChapterLink chapter={n}><b>{n.label}</b></ChapterLink> : <b>{n.label}</b>}{n.sum && <p>{n.sum}</p>}<Marks n={n} /></div><Look id={n.id} /></li>)}</ol></section>)}{!list.length && <p>Nothing fits this choice.</p>}</div>;
}
const Look = ({ id }: { id: string }) => { const { set } = useKhoji(); return <button type="button" className="kx-btn" onClick={() => set({ id }, true)}><Library />Links</button>; };

/** The other pages of a Guru’s workspace: family, people, sakhis and so on. */
function QuotedLine({ n, list }: { n:Node; list:Node[] }) {
  const { net, pick } = useKhoji();
  const same = list.filter(x => x.quoteGroup === n.quoteGroup);
  if (same[0] !== n) return null;
  const chapters = net.nodes.filter(c => c.kind === "chapter" && same.some(x => x.id.startsWith(c.id+"-G")));
  return <li><button type="button" className="kx-link" onClick={() => pick(n.id)}>{n.label}</button>
    <div>{chapters.map(c => <div key={c.id}><ChapterLink chapter={c}>{c.label}</ChapterLink></div>)}</div>
    {same.length > 1 && <details><summary>{same.length} records</summary>{same.map(x =>
      <button key={x.id} className="kx-link" type="button" onClick={() => pick(x.id)}>{x.id} </button>)}</details>}
  </li>;
}
export function TopicList({ guru, tab }: { guru: string; tab: TabId }) {
  const { net, shows, asVisitor } = useKhoji(), d = useDetail(tab === "debates" ? guru : null, net.rev, asVisitor), topics = (net.ties.get(guru) ?? []).filter((t) => t.e.t === "part" && t.out).map((t) => t.to).filter((t) => tabOf(t.id, guru) === tab), [open, setOpen] = useState<Set<GroupId>>(new Set());
  if (tab === "related") return <div className="kx-page"><h1>Related research</h1><p>Records about {net.byId.get(guru)!.label} that come from other chapters, and everything they lead to.</p><Connections id={guru} open={12} /></div>;
  const box = tab === "debates" && d?.detail?.debate ? <DebateBox d={d.detail.debate} /> : null;
  if (!topics.length && !box) return <div className="kx-page"><h1>{TABS.find((t) => t.id === tab)!.label}</h1><p className="kx-note">There is no research here yet. It will appear when real records exist.</p></div>;
  return <div className="kx-page"><h1>{TABS.find((t) => t.id === tab)!.label}</h1>{box}{topics.map((t) => { const all = (net.ties.get(t.id) ?? []).filter((x) => x.e.t === "in" && x.out).map((x) => x.to).filter(shows), kinds = GROUPS.filter((g) => all.some((n) => groupOf(n.kind) === g.id)); return <section key={t.id}>{topics.length > 1 && <h2>{t.label}</h2>}{kinds.map((g) => { const l = all.filter((n) => groupOf(n.kind) === g.id).sort((a, b) => (a.y0 ?? 9999) - (b.y0 ?? 9999) || a.label.localeCompare(b.label)), more = open.has(g.id); return <div key={g.id}>{kinds.length > 1 && <h3>{g.label} <small>{l.length}</small></h3>}<ul className="kx-items">{(more ? l : l.slice(0, 24)).map((n) => n.quoteGroup ? <QuotedLine key={n.id} n={n} list={l}/> : <Item key={n.id} n={n} />)}</ul>{l.length > 24 && !more && <button type="button" className="kx-btn" onClick={() => setOpen(new Set([...open, g.id]))}>Show all {l.length}</button>}</div>; })}</section>; })}</div>;
}
import { TOPICS } from "@/lib/khoji-one/curated";
export const tabOf = (topic: string, guru: string): TabId => TOPICS[guru]?.find((r) => topic === `topic-${guru}-${r.id}`)?.tab ?? "related";
export type { Edge };

/** A record’s name that opens the record. */
export function Pick({ n, label }: { n: Node; label?: string }) { const { pick } = useKhoji(); return <button type="button" className="kx-link" onClick={() => pick(n.id)}>{label ?? n.label}</button>; }
