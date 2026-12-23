"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Home, List, Minus, Network, Plus } from "lucide-react";
import { neighboursOf, type Neighbour } from "@/lib/khoji/library";
import { KHOJI_CENTRE } from "@/lib/khoji/public-library";
import { KIND_META, KIND_ORDER, LINK_CLASS_LABEL, type KhojiKind, type KhojiLibrary, type KhojiLinkClass, type KhojiRecord } from "@/lib/khoji/types";
import { EvidenceMark, KindIcon, Name, short } from "./marks";
import { usePanZoom } from "./use-pan-zoom";

const HOME = { x: 0, y: 0, k: 1 };
/** The least certain of several links decides how a line is drawn, so the picture never overstates a connection. */
const RANK: KhojiLinkClass[] = ["disputed", "symbolic", "coincidence", "thematic", "tradition", "commemorative", "literary", "context", "documented"];
const weakest = (n: Neighbour) => [...n.links].sort((a, b) => RANK.indexOf(a.cls) - RANK.indexOf(b.cls))[0];

export function useIsPhone() {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 719px)");
    const update = () => setPhone(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return phone;
}

export function KhojiGraph({ library, focusId, trail, onFocus, onBack, onReset, pa }: {
  library: KhojiLibrary; focusId: string; trail: string[]; onFocus: (id: string) => void; onBack: () => void; onReset: () => void; pa: boolean;
}) {
  // The number of entries on the ring follows the room there is, so names never sit on top of each other.
  const [room, setRoom] = useState(800);
  const byId = useMemo(() => new Map(library.records.map((r) => [r.id, r])), [library]);
  const focus = byId.get(focusId) ?? byId.get(KHOJI_CENTRE)!;
  const all = useMemo(() => neighboursOf(library, focus.id), [library, focus.id]);
  const [kind, setKind] = useState<KhojiKind | null>(null);
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [asList, setAsList] = useState(false);
  const { ref, view, setView, zoomAt, pan, handlers } = usePanZoom({ min: 0.45, max: 2.6, initial: HOME });
  useEffect(() => { setKind(null); setPage(0); setOpen(null); setView(HOME); }, [focus.id, setView]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setRoom(el.clientWidth));
    watch.observe(el);
    return () => watch.disconnect();
  }, [ref, asList]);
  const phone = room < 560;

  const kinds = useMemo(() => KIND_ORDER.map((k) => [k, all.filter((n) => n.record.kind === k).length] as const).filter(([, n]) => n), [all]);
  const chosen = kind ? all.filter((n) => n.record.kind === kind) : all;
  const size = room < 345 ? 6 : phone ? 7 : room < 680 ? 9 : 11;
  // With many connections, take turns between kinds so the first ring shows variety rather than twelve places.
  const ordered = useMemo(() => {
    if (kind || chosen.length <= size) return chosen;
    const piles = kinds.map(([k]) => chosen.filter((n) => n.record.kind === k));
    const mixed: Neighbour[] = [];
    while (mixed.length < chosen.length) for (const p of piles) { const n = p.shift(); if (n) mixed.push(n); }
    return mixed;
  }, [chosen, kind, kinds, size]);
  const pages = Math.max(1, Math.ceil(ordered.length / size));
  const at = Math.min(page, pages - 1);
  const ring = useMemo(() => {
    const slice = ordered.slice(at * size, at * size + size);
    return kind ? slice : [...slice].sort((a, b) => KIND_ORDER.indexOf(a.record.kind) - KIND_ORDER.indexOf(b.record.kind));
  }, [ordered, at, size, kind]);

  // The circles sit on the ring and their names hang below, so the centre is a little above the middle of the box.
  const rx = phone ? 33 : 38, ry = phone ? 37 : 35, cy = 46;
  const points = ring.map((n, i) => {
    const angle = -Math.PI / 2 + (i / ring.length) * Math.PI * 2 + (ring.length === 2 ? Math.PI / 2 : 0);
    return { n, angle, x: 50 + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry, link: weakest(n) };
  });
  const opened = points.find((p) => p.n.record.id === open);
  const shown = new Set([focus.id, ...ring.map((n) => n.record.id)]);
  const further = opened ? neighboursOf(library, opened.n.record.id).filter((n) => !shown.has(n.record.id)) : [];
  const fan = opened ? further.slice(0, 5).map((n, i, a) => {
    const spread = a.length > 1 ? (i / (a.length - 1) - 0.5) * Math.PI * 0.8 : 0;
    return { n, x: opened.x + Math.cos(opened.angle + spread) * (phone ? 30 : 17), y: opened.y + Math.sin(opened.angle + spread) * (phone ? 15 : 22), link: weakest(n) };
  }) : [];

  const expand = (id: string) => {
    const next = open === id ? null : id;
    setOpen(next);
    const box = ref.current?.getBoundingClientRect();
    if (box) setView(next ? { k: 0.84, x: box.width * 0.08, y: box.height * 0.1 } : HOME);
  };
  const keys = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    const step = 40;
    const act: Record<string, () => void> = { ArrowLeft: () => pan(step, 0), ArrowRight: () => pan(-step, 0), ArrowUp: () => pan(0, step), ArrowDown: () => pan(0, -step), "+": () => zoomAt(1.25), "=": () => zoomAt(1.25), "-": () => zoomAt(0.8), "0": () => setView(HOME) };
    if (act[e.key]) { e.preventDefault(); act[e.key](); }
  };
  const name = (r: KhojiRecord) => (pa && r.titlePa) || r.title;

  return (
    <section aria-label={pa ? "ਗਿਆਨ ਜਾਲ" : "Connections"} className="kj-graph">
      <div className="kj-bar">
        <div className="kj-chips" role="group" aria-label="Show one kind of connection">
          <button type="button" className="kj-chip" aria-pressed={!kind} onClick={() => { setKind(null); setPage(0); setOpen(null); }}>{pa ? "ਸਭ" : "All"} <span>{all.length}</span></button>
          {kinds.length > 1 && kinds.map(([k, n]) => (
            <button key={k} type="button" className={`kj-chip kj-k-${k}`} aria-pressed={kind === k} onClick={() => { setKind(kind === k ? null : k); setPage(0); setOpen(null); }}>
              <KindIcon kind={k} size={14} />{pa ? KIND_META[k].pluralPa : KIND_META[k].plural} <span>{n}</span>
            </button>
          ))}
        </div>
        <button type="button" className="kj-tool" aria-pressed={asList} onClick={() => setAsList(!asList)}>
          {asList ? <><Network size={16} aria-hidden />{pa ? "ਜਾਲ" : "Show picture"}</> : <><List size={16} aria-hidden />{pa ? "ਸੂਚੀ" : "Show as list"}</>}
        </button>
      </div>

      {asList ? (
        <div className="kj-listview">
          <h3>{name(focus)}</h3>
          <ul>
            {chosen.map((n) => (
              <li key={n.record.id}><button type="button" onClick={() => onFocus(n.record.id)}>
                <span className={`kj-dot kj-k-${n.record.kind}`}><KindIcon kind={n.record.kind} size={16} /></span>
                <span><strong><Name text={name(n.record)} /></strong><small>{n.links.map((l) => l.label).join(" · ")}</small></span>
                <span className="kj-listclass"><EvidenceMark evidence={weakest(n).cls} size={12} />{LINK_CLASS_LABEL[weakest(n).cls]}</span>
              </button></li>
            ))}
          </ul>
          {!chosen.length && <p className="kj-quiet">No connections are recorded for this entry yet.</p>}
        </div>
      ) : (
        <div ref={ref} className="kj-canvas" tabIndex={0} role="group" onKeyDown={keys} {...handlers}
          aria-label={`${focus.title} and its connections. Use the arrow keys to move and plus or minus to zoom, or choose Show as list.`}>
          <div className="kj-stage" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
            <svg className="kj-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
              {[0.34, 0.62, 0.9, 1.22].map((r) => <ellipse key={r} cx="50" cy={cy} rx={rx * r} ry={ry * r} className="kj-ripple" />)}
              {points.map((p) => <path key={p.n.record.id} className={`kj-line-${p.link.cls}`} d={`M50 ${cy}Q${50 + (p.x - 50) * 0.55 - (p.y - cy) * 0.08} ${cy + (p.y - cy) * 0.55 + (p.x - 50) * 0.08} ${p.x} ${p.y}`} />)}
              {opened && fan.map((p) => <path key={p.n.record.id} className={`kj-line-${p.link.cls}`} d={`M${opened.x} ${opened.y}L${p.x} ${p.y}`} />)}
            </svg>
            <button key={focus.id} type="button" className={`kj-node kj-focus kj-k-${focus.kind}`} style={{ left: "50%", top: `${cy}%` }} onClick={() => onFocus(focus.id)} aria-label={`Read about ${focus.title}`}>
              <span className="kj-orb">{focus.titlePa ? <span lang="pa" className="kj-gurmukhi">{focus.titlePa}</span> : <KindIcon kind={focus.kind} size={34} />}</span>
              <span className="kj-name"><Name text={focus.title} /></span>
            </button>
            {points.map((p, i) => {
              const more = neighboursOf(library, p.n.record.id).filter((x) => !shown.has(x.record.id)).length;
              return (
                <div key={p.n.record.id} className={`kj-node kj-ring kj-k-${p.n.record.kind}${opened && opened !== p ? " kj-dim" : ""}`} style={{ left: `${p.x}%`, top: `${p.y}%`, animationDelay: `${i * 22}ms` }}>
                  <button type="button" className="kj-nodebtn" onClick={() => onFocus(p.n.record.id)}>
                    <span className="kj-orb"><KindIcon kind={p.n.record.kind} size={phone ? 18 : 22} /></span>
                    <span className="kj-name"><Name text={short(name(p.n.record))} /></span>
                    <span className="kj-rel">{p.link.label}</span>
                  </button>
                  {more > 0 && <button type="button" className="kj-more" aria-expanded={open === p.n.record.id} onClick={() => expand(p.n.record.id)} aria-label={`Show ${more} more connected with ${p.n.record.title}`}>{open === p.n.record.id ? "–" : `+${more}`}</button>}
                </div>
              );
            })}
            {fan.map((p) => (
              <button key={p.n.record.id} type="button" className={`kj-node kj-sat kj-k-${p.n.record.kind}`} style={{ left: `${p.x}%`, top: `${p.y}%` }} onClick={() => onFocus(p.n.record.id)}>
                <KindIcon kind={p.n.record.kind} size={15} />{short(name(p.n.record))}
              </button>
            ))}
            {!ring.length && <p className="kj-alone">No connections are recorded for this entry yet.</p>}
          </div>
          <div className="kj-zoom" role="group" aria-label="Zoom">
            <button type="button" onClick={() => zoomAt(1.25)} aria-label="Zoom in"><Plus size={18} aria-hidden /></button>
            <button type="button" onClick={() => zoomAt(0.8)} aria-label="Zoom out"><Minus size={18} aria-hidden /></button>
          </div>
        </div>
      )}

      <div className="kj-bar kj-foot">
        <div className="kj-chips">
          <button type="button" className="kj-tool" disabled={!trail.length} onClick={onBack}><ArrowLeft size={16} aria-hidden />{pa ? "ਪਿੱਛੇ" : "Previous"}</button>
          <button type="button" className="kj-tool" onClick={() => { setKind(null); setPage(0); setOpen(null); setView(HOME); onReset(); }}><Home size={16} aria-hidden />{pa ? "ਮੁੜ ਸ਼ੁਰੂ" : "Reset"}</button>
        </div>
        {!asList && pages > 1 && (
          <div className="kj-pager">
            <span aria-live="polite">{at * size + 1}–{Math.min(ordered.length, (at + 1) * size)} of {ordered.length}</span>
            <button type="button" className="kj-tool" onClick={() => { setOpen(null); setView(HOME); setPage((at + 1) % pages); }}>{at + 1 < pages ? (pa ? "ਹੋਰ" : "Show more") : (pa ? "ਮੁੱਢ ਤੋਂ" : "Back to first")}</button>
          </div>
        )}
      </div>
    </section>
  );
}
