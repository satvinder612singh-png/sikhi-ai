"use client";

import Link from "next/link";
import { ChapterLink } from "./chapter-index";
import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { groupOf, GROUPS, KIND_NAME, type Node } from "@/lib/khoji-one/types";
import { yearsIn } from "@/lib/khoji-one/text";
import { Marks } from "./panel";
import { canRead } from "@/lib/khoji-one/story";
import { neighbours, readJson, useKhoji } from "./state";

/** One search for everything: English, Gurmukhi, Punjabi in English letters, old and new spellings, and years. */
export function SearchBar() {
  const { net, look, set, pick } = useKhoji(), [q, setQ] = useState(look.q), [open, setOpen] = useState(false), [at, setAt] = useState(-1), box = useRef<HTMLDivElement>(null), hits = useMemo(() => (open && q.trim().length > 1 ? net.find(q).slice(0, 8) : []), [net, q, open]);
  useEffect(() => setQ(look.q), [look.q]); useEffect(() => { const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as globalThis.Node)) setOpen(false); }; document.addEventListener("pointerdown", out); return () => document.removeEventListener("pointerdown", out); }, []);
  const choose = (n: Node) => { setOpen(false); if (n.kind === "chapter") { pick(n.id); return; } setQ(""); pick(n.id, ["search", "library", "desk"].includes(look.view) ? "atlas" : look.view); if (look.q) set({ q: "" }); }, all = () => { if (!q.trim()) return; setOpen(false); set({ view: "search", q: q.trim() }, true); };
  return (
    <div ref={box} className="kx-search" role="search"><Search aria-hidden="true" />
      <input type="search" role="combobox" aria-expanded={open && hits.length > 0} aria-controls="kx-hits" aria-autocomplete="list" aria-activedescendant={at >= 0 ? `kx-hit-${at}` : undefined} value={q} placeholder="Explore Sikh history, people, places and teachings..." aria-label="Search Khoji" onChange={(e) => { setQ(e.target.value); setOpen(true); setAt(-1); }} onFocus={() => setOpen(true)}
        onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setAt(Math.min(hits.length - 1, at + 1)); } else if (e.key === "ArrowUp") { e.preventDefault(); setAt(Math.max(-1, at - 1)); } else if (e.key === "Escape") setOpen(false); else if (e.key === "Enter") { if (at >= 0 && hits[at]) choose(hits[at].n); else all(); } }} />
      {open && q.trim().length > 1 && <div className="kx-hits"><ul id="kx-hits" role="listbox" aria-label="Found">{hits.map(({ n }, i) => <li key={n.id} id={`kx-hit-${i}`} role="option" aria-selected={i === at} onPointerDown={(e) => { e.preventDefault(); choose(n); }}><i data-group={groupOf(n.kind)} /><b>{n.label}</b><small>{KIND_NAME[n.kind]}{n.date ? `, ${n.date}` : ""}</small></li>)}</ul>{!hits.length && <p>Nothing by that name yet.</p>}<button type="button" className="kx-btn" onClick={all}>Search everything for “{q.trim()}”</button></div>}
    </div>
  );
}
/** The full answer: the best match, what it is linked with, and every place the words are found. */
export function SearchView() {
  const { net, look, set, pick, asVisitor } = useKhoji(), hits = useMemo(() => net.find(look.q), [net, look.q]), top = hits[0]?.n, [text, setText] = useState<{ q: string; found: { id: string; say: string }[] } | null>(null), years = yearsIn(look.q);
  useEffect(() => { let live = true; setText(null); if (look.q.trim().length > 2) readJson<{ found: { id: string; say: string }[] }>(`/api/khoji/one?q=${encodeURIComponent(look.q)}${asVisitor ? "&as=visitor" : ""}`).then((r) => { if (live) setText({ q: look.q, found: r.found }); }).catch(() => { if (live) setText({ q: look.q, found: [] }); }); return () => { live = false; }; }, [look.q, asVisitor]);
  // Everything the first few matches are linked with: a search for langar brings the people and places of langar.
  const round = useMemo(() => { const m = new Map<string, { n: Node; w: number }>(), had = new Set(hits.slice(0, 8).map((h) => h.n.id)); hits.slice(0, 8).forEach((h, i) => neighbours(net, h.n.id, (t) => ["part", "in", "same_time"].includes(t.e.t)).slice(0, 24).forEach((t) => { if (had.has(t.to.id)) return; const o = m.get(t.to.id) ?? { n: t.to, w: 0 }; o.w += (9 - i) * (t.to.kind === "guru" ? 3 : ["person", "place"].includes(t.to.kind) ? 2 : 1); m.set(t.to.id, o); })); return [...m.values()].sort((a, b) => b.w - a.w).slice(0, 24).map((x) => x.n); }, [hits, net]);
  const go = (n: Node) => <span className="kx-goes">{canRead(n) && <button type="button" className="kx-link" onClick={() => set({ read: n.id }, true)}>Read about it</button>}{(n.lat !== undefined || (net.ties.get(n.id) ?? []).some((t) => t.to.lat !== undefined)) && <button type="button" className="kx-link" onClick={() => pick(n.id, "atlas")}>Map</button>}{n.y0 !== undefined && <button type="button" className="kx-link" onClick={() => { set({ from: n.y0!, to: n.y1 ?? n.y0! }); pick(n.id, "timeline"); }}>Timeline</button>}{n.href && !n.priv && (n.kind === "chapter" ? <ChapterLink chapter={n}>Read</ChapterLink> : <Link className="kx-link" href={n.href}>Read</Link>)}</span>;
  return (
    <div className="kx-page"><div className="kx-row"><h1>“{look.q}”</h1><button type="button" className="kx-btn" onClick={() => set({ view: "atlas", q: "" }, true)}><X />Close the search</button></div>
      {!hits.length && !years && <p>No record has this name. {text?.found.length ? "The words are in these chapters." : "Try another spelling."}</p>}{years && <p><button type="button" className="kx-btn" onClick={() => set({ view: "timeline", from: years[0], to: years[1], q: "" }, true)}>Open {years[0] === years[1] ? years[0] : `${years[0]} to ${years[1]}`} on the timeline</button></p>}
      {top && <section className="kx-top"><p className="kx-kind">{KIND_NAME[top.kind]}{top.date && `, ${top.date}`}</p><h2><button type="button" onClick={() => pick(top.id)}>{top.label}</button></h2>{top.sum && <p>{top.sum}</p>}<Marks n={top} />{go(top)}</section>}
      {round.length > 0 && <section><h2>Linked with this</h2><ul className="kx-chips">{round.map((n) => <li key={n.id}><button type="button" onClick={() => pick(n.id)}><i data-group={groupOf(n.kind)} />{n.label}</button></li>)}</ul></section>}
      {GROUPS.map((g) => { const l = hits.slice(1).map((h) => h.n).filter((n) => groupOf(n.kind) === g.id).slice(0, 12); return l.length ? <section key={g.id}><h2>{g.label}</h2><ul className="kx-items">{l.map((n) => <li key={n.id}><button type="button" className="kx-link" onClick={() => pick(n.id)}>{n.label}</button>{(n.date || n.sum) && <small>{n.date && <b>{n.date}. </b>}{n.sum}</small>}<Marks n={n} />{go(n)}</li>)}</ul></section> : null; })}
      <section><h2>In the chapters</h2>{!text ? <p>Reading the chapters…</p> : text.found.length ? <ul className="kx-items">{text.found.map((f) => { const n = net.byId.get(f.id); return n ? <li key={f.id}>{n.href && !n.priv ? <ChapterLink chapter={n}>{n.label}</ChapterLink> : <b>{n.label}</b>}<small>{f.say}</small></li> : null; })}</ul> : <p>The words are in no chapter.</p>}</section>
    </div>
  );
}
