"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { FilePlus2, Globe, Upload } from "lucide-react";
import { when } from "@/components/founder/client";
import { KIND_NAME, type Kind as SiteKind } from "@/lib/khoji-one/types";
import { century, guruName, GURUS, KINDS, STATES, type Item, type Kind, type State, type WebPage } from "@/lib/desk/types";
import { siteHref, useDesk } from "./desk";
import { founder, messageOf, post } from "./load";

type Hit = { id: string; score: number; say?: string; n?: number };
type Found = { hits: Hit[]; total: number; also: string[]; site: WebPage[] };
type Filters = { g: string; kind: string; s: string; b: string; c: string; sub: string; src: string; by: string; dir: string; sort: "new" | "batch" | "title" };
const NONE: Filters = { g: "", kind: "", s: "", b: "", c: "", sub: "", src: "", by: "", dir: "", sort: "new" }, STEP = 50;
let kept: { f: Filters; where: "desk" | "site"; most: number } = { f: NONE, where: "desk", most: STEP };
export const open = (site: Map<string, WebPage>, i: Item) => { const n = site.get(i.kh ?? i.id); return n && !n.priv ? n : null; };
export const kindName = (k: string) => KINDS[k as Kind] ?? KIND_NAME[k as SiteKind] ?? k;

export function Standing({ i }: { i: Item }) { const { siteBy } = useDesk(), n = open(siteBy, i); return <>{<span className="fa-pill" data-step={i.s}>{STATES[i.s]}</span>}{n && <span className="fa-pill" data-state="live">{i.kh ? "On the website" : "A page with this number is on the website"}</span>}{i.ask && <span className="fa-pill" data-state="newer">Needs your decision</span>}</>; }
export function Row({ i, say, picked }: { i: Item; say?: string; picked?: { on: boolean; set: (on: boolean) => void } }) {
  const { go } = useDesk();
  return <li className="ds-row" data-kind={i.kind}>{picked && <input type="checkbox" checked={picked.on} onChange={(e) => picked.set(e.target.checked)} aria-label={`Choose ${i.t}`} />}
    <div><a href={`/admin/research?open=${encodeURIComponent(i.id)}`} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go({ open: i.id }); }}>{i.t}</a>{say && <p className="ds-say">{say}</p>}
      <p className="fa-quiet">{[KINDS[i.kind], i.g !== "general" && guruName(i.g), i.b && `Batch ${i.b}`, i.w > 60 && `${i.w.toLocaleString("en-GB")} words`, i.n > 1 && `version ${i.n}`, when(i.at)].filter(Boolean).join(" · ")}</p></div>
    <div className="ds-pills"><Standing i={i} /></div></li>;
}
const uniq = (l: (string | undefined)[]) => [...new Set(l.filter((x): x is string => Boolean(x)))].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
function Pick({ name, value, all, options, on }: { name: string; value: string; all: string; options: [string, string][]; on: (v: string) => void }) { return options.length < 1 ? null : <label className="ds-pick"><span>{name}</span><select value={value} onChange={(e) => on(e.target.value)} data-on={value ? true : undefined}><option value="">{all}</option>{options.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>; }

export function Library() {
  const { desk, place, go, by, reload, site } = useDesk(), [f, setF0] = useState(kept.f), [where, setWhere0] = useState(kept.where), [most, setMost] = useState(kept.most), [found, setFound] = useState<Found | null>(null), [problem, setProblem] = useState(""), [chosen, setChosen] = useState<Set<string> | null>(null), [busy, setBusy] = useState(false), [say, setSay] = useState("");
  useEffect(() => { kept = { f, where, most }; }, [f, where, most]); const setF = (n: Partial<Filters>) => { setF0((x) => ({ ...x, ...n })); setMost(STEP); }, setWhere = (w: "desk" | "site") => { setWhere0(w); setF0({ ...NONE, g: f.g }); setMost(STEP); setChosen(null); };
  useEffect(() => { setFound(null); setProblem(""); if (!place.q) return; const stop = new AbortController(); founder<Found>(`desk/search?q=${encodeURIComponent(place.q)}`, { signal: stop.signal }).then(setFound).catch((e) => { if (!stop.signal.aborted) setProblem(messageOf(e)); }); return () => stop.abort(); }, [place.q]);
  const items = desk.items, fits = useMemo(() => (i: Item) => (!f.g || i.g === f.g) && (!f.kind || i.kind === f.kind) && (f.s ? i.s === f.s : i.s !== "archived") && (!f.b || i.b === f.b) && (!f.c || century(i.y).includes(Number(f.c))) && (!f.sub || i.sub === f.sub) && (!f.src || i.src === f.src) && (!f.by || i.by === f.by) && (!f.dir || i.dir === f.dir), [f]);
  const list = useMemo(() => { const l = items.filter(fits), n = (s?: string) => s ?? "~"; return f.sort === "new" ? l.sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id, "en", { numeric: true })) : f.sort === "title" ? l.sort((a, b) => a.t.localeCompare(b.t)) : l.sort((a, b) => a.g.localeCompare(b.g) || n(a.b).localeCompare(n(b.b), "en", { numeric: true }) || Number(b.kind === "chapter") - Number(a.kind === "chapter") || a.id.localeCompare(b.id, "en", { numeric: true })); }, [items, fits, f.sort]);
  const pages = useMemo(() => (site ?? []).filter((n) => (!f.g || n.g.includes(f.g) || (f.g === "general" && !n.g.length)) && (!f.kind || n.kind === f.kind)), [site, f.g, f.kind]);
  const pool = items.filter((i) => !f.g || i.g === f.g), start = async (text = "") => { setBusy(true); try { const { id } = await post<{ id: string }>("desk/item", { do: "new", t: "Untitled", text, g: f.g || "general" }); await reload(); go({ open: id, write: true, q: "" }); } catch (e) { setProblem(messageOf(e)); } setBusy(false); };
  const move = async (set: Record<string, unknown>, done: string) => { if (!chosen?.size) return; setBusy(true); setProblem(""); try { const r = await post<{ done: number }>("desk", { ids: [...chosen], set }); setSay(`${r.done} ${r.done === 1 ? "record" : "records"} ${done}.`); setChosen(null); await reload(); } catch (e) { setProblem(messageOf(e)); } setBusy(false); };
  const more = f.b || f.c || f.sub || f.src || f.by || f.dir;

  if (place.q) return <section aria-label="Search results" className="ds-list">{problem ? <p role="alert" className="fa-problem">{problem}</p> : !found ? <p role="status">Searching all your research…</p> : <>
    <h2>{found.total + found.site.length === 0 ? `Nothing was found for “${place.q}”` : `Found for “${place.q}”`}</h2>{found.also.length > 0 && <p className="fa-quiet">These other names were searched as well: {found.also.join(", ")}.</p>}{found.total + found.site.length === 0 && <p>Try fewer words, or another spelling. Put words in “quotation marks” to find them exactly as they stand.</p>}
    {found.site.length > 0 && <div className="ds-site"><h3><Globe size={17} aria-hidden />In Khoji</h3><ul>{found.site.slice(0, 6).map((n) => <li key={n.id}><Link href={siteHref(n)}>{n.t}</Link> <small>{kindName(n.kind)}{n.priv ? ", private" : ""}</small></li>)}</ul></div>}
    {found.hits.length > 0 && <><h3>On your desk <small>{found.total.toLocaleString("en-GB")}</small></h3><ul className="ds-rows">{found.hits.slice(0, most).flatMap((h) => { const i = by.get(h.id); return i ? [<Row key={i.id} i={i} say={h.say} />] : []; })}</ul>{found.hits.length > most && <button type="button" onClick={() => setMost(most + STEP)}>Show more</button>}{most >= found.hits.length && found.total > found.hits.length && <p className="fa-quiet">These are the best {found.hits.length}. Add a word to find fewer.</p>}</>}
  </>}</section>;

  if (!items.length && where === "desk") return <section className="ds-empty"><h2>Your desk is ready</h2><p>All your research will live here, private and searchable. Bring in a package, some files, or start to write.</p><div className="fa-row"><button type="button" className="fa-primary" onClick={() => go({ tab: "add" })}>Add research</button><button type="button" disabled={busy} onClick={() => void start()}>Write a new document</button><button type="button" onClick={() => setWhere("site")}>See what is on your website</button></div>{problem && <p role="alert" className="fa-problem">{problem}</p>}</section>;

  const shown = where === "desk" ? list.length : pages.length;
  return <section aria-label="Library" className="ds-list">
    <div className="ds-actions"><div className="fa-row" role="group" aria-label="Where"><button type="button" aria-pressed={where === "desk"} onClick={() => setWhere("desk")}>On my desk <small>{items.filter((i) => i.s !== "archived").length.toLocaleString("en-GB")}</small></button><button type="button" aria-pressed={where === "site"} onClick={() => setWhere("site")}>On the website <small>{site ? site.length.toLocaleString("en-GB") : "…"}</small></button></div><div className="fa-row"><button type="button" onClick={() => go({ tab: "add" })}><Upload size={17} aria-hidden />Add research</button><button type="button" className="fa-primary" disabled={busy} onClick={() => void start()}><FilePlus2 size={17} aria-hidden />&nbsp;Write new</button></div></div>
    <div className="ds-filters">
      <Pick name="Guru" value={f.g} all="Every Guru" options={GURUS.filter(([g]) => (where === "desk" ? items.some((i) => i.g === g) : g !== "general"))} on={(g) => setF({ g, b: "" })} />
      <Pick name="Kind" value={f.kind} all="Every kind" options={where === "desk" ? (Object.keys(KINDS) as Kind[]).filter((k) => pool.some((i) => i.kind === k)).map((k) => [k, `${KINDS[k]} (${pool.filter((i) => i.kind === k && i.s !== "archived").length})`]) : uniq((site ?? []).map((n) => n.kind)).map((k) => [k, kindName(k)])} on={(kind) => setF({ kind })} />
      {where === "desk" && <><Pick name="Step" value={f.s} all="Every step" options={(Object.keys(STATES) as State[]).filter((s) => pool.some((i) => i.s === s)).map((s) => [s, `${STATES[s]} (${pool.filter((i) => i.s === s).length})`])} on={(s) => setF({ s })} />
      <Pick name="Batch" value={f.b} all="Every batch" options={uniq(pool.map((i) => i.b)).map((b) => [b, `Batch ${b}`])} on={(b) => setF({ b })} />
      <label className="ds-pick"><span>Order</span><select value={f.sort} onChange={(e) => setF({ sort: e.target.value as Filters["sort"] })}><option value="new">Newest first</option><option value="batch">By Guru and batch</option><option value="title">A to Z</option></select></label></>}
    </div>
    {where === "desk" && <details className="ds-more" open={more ? true : undefined}><summary>More ways to look</summary><div className="ds-filters">
      <Pick name="Century" value={f.c} all="Any time" options={uniq(pool.flatMap((i) => century(i.y).map(String))).map((c) => [c, `${c}th century`])} on={(c) => setF({ c })} /><Pick name="Subject" value={f.sub} all="Every subject" options={uniq(pool.map((i) => i.sub)).map((x) => [x, x])} on={(sub) => setF({ sub })} /><Pick name="Source" value={f.src} all="Every source" options={uniq(pool.map((i) => i.src)).map((x) => [x, x.slice(0, 80)])} on={(src) => setF({ src })} />
      <Pick name="Researcher" value={f.by} all="Everybody" options={uniq(pool.map((i) => i.by)).map((x) => [x, x])} on={(x) => setF({ by: x })} /><Pick name="Folder" value={f.dir} all="Every folder" options={uniq(pool.map((i) => i.dir)).map((x) => [x, x])} on={(dir) => setF({ dir })} /></div></details>}
    <div className="ds-count"><p role="status">{shown.toLocaleString("en-GB")} {shown === 1 ? "record" : "records"}{where === "desk" && !f.s ? ", all private" : ""}</p>{(more || f.g || f.kind || f.s) && <button type="button" className="fa-link" onClick={() => setF(NONE)}>Show everything</button>}{where === "desk" && list.length > 0 && <button type="button" className="fa-link" onClick={() => { setSay(""); setChosen(chosen ? null : new Set()); }}>{chosen ? "Stop choosing" : "Choose several"}</button>}</div>
    {say && <p role="status" className="fa-good">{say}</p>}{problem && <p role="alert" className="fa-problem">{problem}</p>}
    {chosen && <div className="ds-bulk" role="group" aria-label="With the chosen records"><b>{chosen.size} chosen</b><button type="button" className="fa-link" onClick={() => setChosen(new Set(list.map((i) => i.id)))}>Choose all {list.length.toLocaleString("en-GB")}</button>
      <label className="ds-pick"><span>Move to</span><select value="" disabled={!chosen.size || busy} onChange={(e) => { if (e.target.value) void move({ s: e.target.value }, `moved to “${STATES[e.target.value as State]}”`); }}><option value="">Choose a step</option>{(Object.keys(STATES) as State[]).filter((s) => s !== "approved" && s !== "archived").map((s) => <option key={s} value={s}>{STATES[s]}</option>)}</select></label>
      <Folder off={!chosen.size || busy} on={(dir) => void move({ dir }, dir ? `put in “${dir}”` : "taken out of their folder")} />{f.s === "archived" ? <button type="button" disabled={!chosen.size || busy} onClick={() => void move({ s: "back" }, "put back")}>Put back</button> : <button type="button" disabled={!chosen.size || busy} onClick={() => void move({ s: "archived" }, "put in the archive. You can bring them back at any time")}>Archive</button>}</div>}
    {where === "desk" ? <ul className="ds-rows">{list.slice(0, most).map((i) => <Row key={i.id} i={i} picked={chosen ? { on: chosen.has(i.id), set: (on) => setChosen((c) => { const n = new Set(c); if (on) n.add(i.id); else n.delete(i.id); return n; }) } : undefined} />)}</ul>
      : !site ? <p role="status">Opening the list…</p> : <ul className="ds-rows">{pages.slice(0, most).map((n) => <li key={n.id} className="ds-row"><div><Link href={siteHref(n)}>{n.t}</Link><p className="fa-quiet">{[kindName(n.kind), ...n.g.slice(0, 2).map(guruName)].join(" · ")}</p></div><div className="ds-pills"><span className="fa-pill" data-state={n.priv ? undefined : "live"}>{n.priv ? "Private" : "Public"}</span></div></li>)}</ul>}
    {shown > most && <button type="button" className="ds-next" onClick={() => setMost(most + STEP)}>Show {Math.min(STEP, shown - most)} more</button>}{!shown && <p className="fa-empty">Nothing here. Choose something else above.</p>}
  </section>;
}
function Folder({ off, on }: { off: boolean; on: (dir: string) => void }) { const [open, setOpen] = useState(false), [t, setT] = useState(""); return open ? <form className="ds-inline" onSubmit={(e) => { e.preventDefault(); on(t.trim()); setOpen(false); }}><input autoFocus aria-label="Name of the folder" placeholder="Name of the folder" value={t} maxLength={120} onChange={(e) => setT(e.target.value)} /><button type="submit" disabled={off}>Put there</button></form> : <button type="button" disabled={off} onClick={() => setOpen(true)}>Put in a folder</button>; }
