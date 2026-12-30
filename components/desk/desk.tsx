"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Search, X } from "lucide-react";
import type { Desk, Item, WebPage } from "@/lib/desk/types";
import { AddResearch } from "./add";
import { Library } from "./library";
import { founder, messageOf, post, tidy } from "./load";
import { Paper } from "./paper";
import { Progress } from "./progress";
import { KeepSafe } from "./safe";
import { ToCheck } from "./check";
import "@/components/founder/founder.css";
import "@/components/khoji/one/chapter-desk.css";
import "./desk.css";

export const TABS = [["library", "Library"], ["add", "Add research"], ["progress", "Progress"], ["check", "To check"], ["safe", "Keep it safe"]] as const;
export type Tab = (typeof TABS)[number][0];
export type Place = { tab: Tab; open: string | null; q: string; list: string | null; write: boolean };
type Ctx = { desk: Desk; by: Map<string, Item>; site: WebPage[] | null; siteBy: Map<string, WebPage>; reload: () => Promise<void>; /** Puts changed records in the list at once. */ put: (i: Item) => void; go: (p: Partial<Place>, instead?: boolean) => void; place: Place; /** Something is not saved yet. */ hold: (on: boolean) => void };
const C = createContext<Ctx | null>(null);
export const useDesk = () => { const c = useContext(C); if (!c) throw new Error("The desk is not here"); return c; };
const read = (): Place => { const p = new URLSearchParams(window.location.search), t = p.get("tab"); return { tab: TABS.some(([k]) => k === t) ? (t as Tab) : "library", open: p.get("open"), q: p.get("q") ?? "", list: p.get("list"), write: p.get("write") === "1" }; };
const HOME: Place = { tab: "library", open: null, q: "", list: null, write: false };
export const siteHref = (n: WebPage) => (n.kind === "chapter" ? `/khoji?read=${encodeURIComponent(n.id)}` : `/khoji?id=${encodeURIComponent(n.id)}`);

export function ResearchDesk() {
  const [desk, setDesk] = useState<Desk | null>(null), [site, setSite] = useState<WebPage[] | null>(null), [problem, setProblem] = useState(""), [place, setPlace] = useState<Place>(HOME), [words, setWords] = useState(""), [leave, setLeave] = useState<{ to: Place; back: boolean } | null>(null), held = useRef(false), started = useRef(false), top = useRef<HTMLHeadingElement>(null);
  const reload = useCallback(async () => { try { setDesk(await founder<Desk>("desk")); setProblem(""); } catch (e) { setProblem(messageOf(e)); } }, []);
  const show = useCallback((p: Place) => { setPlace(p); setWords(p.q); }, []);
  const write = (p: Place, instead = false) => { const s = new URLSearchParams(); if (p.tab !== "library") s.set("tab", p.tab); if (p.q) s.set("q", p.q); if (p.list) s.set("list", p.list); if (p.open) s.set("open", p.open); if (p.write) s.set("write", "1"); window.history[instead ? "replaceState" : "pushState"](null, "", `/admin/research${s.size ? `?${s}` : ""}`); };
  const now = useRef(place); now.current = place;
  const go = useCallback((n: Partial<Place>, instead = false) => { const p = { ...now.current, ...n }; if (held.current && (p.open !== now.current.open || p.tab !== now.current.tab || p.write !== now.current.write)) { setLeave({ to: p, back: false }); return; } write(p, instead); show(p); if (p.open !== now.current.open || p.tab !== now.current.tab || p.list !== now.current.list) { window.scrollTo({ top: 0 }); top.current?.focus({ preventScroll: true }); } }, [show]);
  useEffect(() => { show(read()); void reload(); founder<{ pages: WebPage[] }>("desk?site=1").then((r) => setSite(r.pages)).catch(() => setSite([])); const back = () => { const p = read(); if (held.current) { write(now.current); setLeave({ to: p, back: true }); return; } show(p); }; window.addEventListener("popstate", back); return () => window.removeEventListener("popstate", back); }, [reload, show]);
  // While the desk is open it gets new research ready for searching, and once a week it makes a copy of itself.
  useEffect(() => { if (!desk || started.current) return; started.current = true; void (async () => { try { if (!desk.tidy) await tidy(); if (desk.items.length && (!desk.backup || Date.now() - Date.parse(desk.backup) > 7 * 864e5)) { let left = 1; for (let i = 0; i < 80 && left; i += 1) { const r = await post<{ left: number; at?: string }>("desk/backup", { do: "copy" }); left = r.left; if (r.at) setDesk((d) => (d ? { ...d, backup: r.at! } : d)); } } } catch { /* the next visit tries again; “Keep it safe” shows the date of the last copy */ } })(); }, [desk]);
  const put = useCallback((i: Item) => setDesk((d) => (d ? { ...d, items: d.items.some((x) => x.id === i.id) ? d.items.map((x) => (x.id === i.id ? i : x)) : [i, ...d.items] } : d)), []), hold = useCallback((on: boolean) => { held.current = on; }, []);
  const by = useMemo(() => new Map((desk?.items ?? []).map((i) => [i.id, i])), [desk]), siteBy = useMemo(() => new Map((site ?? []).map((n) => [n.id, n])), [site]), ctx = useMemo<Ctx | null>(() => (desk ? { desk, by, site, siteBy, reload, put, go, place, hold } : null), [desk, by, site, siteBy, reload, put, go, place, hold]);
  const waiting = desk?.items.filter((i) => i.ask).length ?? 0;
  return (
    <main className="fa ds">
      <header className="ds-top"><Link href="/admin" className="fa-back"><ArrowLeft size={18} aria-hidden />Admin</Link><h1 ref={top} tabIndex={-1}><button type="button" onClick={() => go({ ...HOME })}>My Research Desk</button></h1>
        <form role="search" onSubmit={(e) => { e.preventDefault(); go({ tab: "library", open: null, list: null, write: false, q: words.trim() }); }}><label><Search size={19} aria-hidden /><span className="sr-only">Search all your research</span><input type="search" enterKeyHint="search" value={words} onChange={(e) => setWords(e.target.value)} placeholder="Search all your research, in English or ਪੰਜਾਬੀ" />{words && <button type="button" aria-label="Clear the search" onClick={() => { setWords(""); if (place.q) go({ q: "" }); }}><X size={18} aria-hidden /></button>}</label><button type="submit" className="fa-primary">Search</button></form>
      </header>
      <nav className="ds-tabs" aria-label="My Research Desk">{TABS.map(([k, name]) => <a key={k} href={k === "library" ? "/admin/research" : `/admin/research?tab=${k}`} aria-current={place.tab === k ? "page" : undefined} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go({ ...HOME, tab: k }); }}>{name}{k === "check" && waiting > 0 && <b>{waiting}</b>}</a>)}</nav>
      {leave && <div className="fa-alert ds-leave" role="alertdialog" aria-label="Words that are not saved"><span>You have words that are not saved as a version yet. A private draft of them is kept.</span><span className="fa-row"><button type="button" className="fa-primary" autoFocus onClick={() => setLeave(null)}>Stay and finish</button><button type="button" onClick={() => { held.current = false; const p = leave.to; setLeave(null); write(p); show(p); }}>Leave for now</button></span></div>}
      {problem && <p role="alert" className="fa-problem">{problem} <button type="button" onClick={() => void reload()}>Try again</button></p>}
      {!ctx ? !problem && <p role="status">Opening your desk…</p> : <C.Provider value={ctx}>
        {place.open ? <Paper key={place.open} id={place.open} /> : place.tab === "library" ? <Library /> : place.tab === "add" ? <AddResearch /> : place.tab === "progress" ? <Progress /> : place.tab === "check" ? <ToCheck /> : <KeepSafe />}
      </C.Provider>}
    </main>
  );
}
