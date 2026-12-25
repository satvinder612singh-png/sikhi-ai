"use client";

import { entry } from "@/components/cms/use-collection";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Bookmark, BookmarkCheck, Check, Map as MapIcon, Network, X } from "lucide-react";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import { DATE_CERTAINTY_LABEL, dateCertainty, neighboursOf, spans } from "@/lib/khoji/library";
import {
  EVIDENCE_META, KIND_META, LINK_CLASS_LABEL, RELATION_META, STATUS_LABEL,
  type KhojiLevels, type KhojiLibrary, type KhojiLink, type KhojiRecord, type KhojiResearch, type KhojiSource,
} from "@/lib/khoji/types";
import { EvidenceMark, EvidenceTag, KindIcon, Name } from "./marks";
import { Markdown } from "./markdown";
import { angHref } from "@/lib/ang-reference";

export const LEVELS = [
  { n: 1, en: "Quick Discovery", pa: "ਝਲਕ" }, { n: 2, en: "Understand the Story", pa: "ਕਹਾਣੀ ਸਮਝੋ" }, { n: 3, en: "Explore Deeply", pa: "ਡੂੰਘੀ ਖੋਜ" },
  { n: 4, en: "Research Desk", pa: "ਖੋਜ ਮੇਜ਼" }, { n: 5, en: "Become a Khoji", pa: "ਖੋਜੀ ਬਣੋ" },
] as const;
type Level = (typeof LEVELS)[number]["n"];

const textCache = new Map<string, Promise<KhojiLevels | null>>();
/** The long reading levels load only when someone opens the record they belong to. */
function useLevels(docId: string | null, founder: boolean) {
  const [state, setState] = useState<{ key: string; levels: KhojiLevels | null; ready: boolean }>({ key: "", levels: null, ready: false });
  const key = docId ? `${founder ? "all" : "public"}:${docId}` : "";
  useEffect(() => {
    if (!docId) return;
    let live = true;
    const load = textCache.get(key) ?? (async () => {
      const res = await fetch(founder ? `/api/khoji/research/text?id=${docId}` : `/api/khoji/levels?id=${docId}`, founder ? { headers: await getFreshAuthHeaders(), cache: "no-store" } : undefined);
      return res.ok ? ((await res.json()).levels as KhojiLevels) : null;
    })().catch(() => null);
    textCache.set(key, load);
    void load.then((levels) => { if (!levels) textCache.delete(key); if (live) setState({ key, levels, ready: true }); });
    return () => { live = false; };
  }, [docId, founder, key]);
  return !docId ? { levels: null, ready: true } : state.key === key ? state : { levels: null, ready: false };
}
export const forgetLevels = () => textCache.clear();

const join = (other: KhojiRecord, l: KhojiLink, self: KhojiRecord) => l.from === self.id ? [self.title, l.label, other.title] : [other.title, l.label, self.title];

function WeighEvidence({ record, library }: { record: KhojiRecord; library: KhojiLibrary }) {
  const items = useMemo(() => {
    const flat = neighboursOf(library, record.id).flatMap((n) => n.links.map((l) => ({ l, words: join(n.record, l, record) })));
    const groupOf = (c: string) => c === "documented" ? "documented" : c === "disputed" ? "disputed" : ["literary", "tradition", "commemorative", "symbolic"].includes(c) ? "tradition" : "";
    return flat.map((x) => ({ ...x, group: groupOf(x.l.cls) })).filter((x) => x.group).sort((a, b) => Number(Boolean(b.l.cite || b.l.note)) - Number(Boolean(a.l.cite || a.l.note))).slice(0, 5);
  }, [library, record]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const item = items[index];
  if (!item) return null;
  const options = [["documented", "Documented in the sources"], ["tradition", "Held in tradition or early accounts"], ["disputed", "Accounts differ"]];
  return (
    <div className="kj-weigh">
      <h4>Weigh the evidence</h4>
      <p className="kj-quiet">Connection {index + 1} of {items.length}</p>
      <p className="kj-claim"><strong>{item.words[0]}</strong><span>{item.words[1]}</span><strong>{item.words[2]}</strong></p>
      <p>How does LearnSikhi mark this connection?</p>
      <div className="kj-options">{options.map(([id, label]) => <button key={id} type="button" disabled={Boolean(picked)} className={picked ? (id === item.group ? "kj-right" : id === picked ? "kj-wrong" : "") : ""} onClick={() => setPicked(id)}>{label}</button>)}</div>
      <div role="status">{picked && <div className="kj-answer">
        <p><strong>{picked === item.group ? "Yes." : "Not quite."}</strong> It is marked “{LINK_CLASS_LABEL[item.l.cls]}”.{item.l.cite ? ` Source: ${item.l.cite}.` : ""}</p>
        {item.l.note && <p>{item.l.note}</p>}
        {index + 1 < items.length && <button type="button" className="kj-tool" onClick={() => { setIndex(index + 1); setPicked(null); }}>Next connection<ArrowRight size={16} aria-hidden /></button>}
      </div>}</div>
    </div>
  );
}

function SourceList({ sources }: { sources: KhojiSource[] }) {
  return <ul className="kj-sources">{sources.map((s) => (
    <li key={s.id}><strong>{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}<ArrowUpRight size={13} aria-hidden /></a> : s.title}</strong>
      {(s.creator || s.locator) && <span>{[s.creator, s.locator?.replace(/[*`]/g, "")].filter(Boolean).join(" · ")}</span>}
      {s.establishes && <span>Supports: {s.establishes.replace(/[*`]/g, "")}</span>}{s.limits && <span>Limits: {s.limits.replace(/[*`]/g, "")}</span>}</li>
  ))}</ul>;
}

export function KhojiReader({ editable = false, record, library, research, documents, onSelect, onShow, onClose, saved, onSave, read, onRead, pa, headingId }: { editable?: boolean;
  record: KhojiRecord; library: KhojiLibrary; research: KhojiResearch | null; documents: string[];
  onSelect: (id: string) => void; onShow: (view: "connections" | "map", id: string) => void; onClose?: () => void;
  saved: boolean; onSave?: () => void; read: boolean; onRead?: () => void; pa: boolean; headingId: string;
}) {
  const [level, setLevel] = useState<Level>(1);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { setLevel(1); }, [record.id]);
  const layers = [record, ...(record.research ?? [])];
  const main = layers.find((r) => r.docRole === "main" && r.docId);
  const docId = main?.docId && (research ? research.documents.some((d) => d.id === main.docId) : documents.includes(main.docId)) ? main.docId : null;
  const { levels, ready } = useLevels(docId, Boolean(research));
  const near = useMemo(() => neighboursOf(library, record.id), [library, record.id]);
  const notes = layers.filter((r) => r.note);
  const why = layers.filter((r) => r.why);
  const sure = dateCertainty(record);
  const sameYears = useMemo(() => record.yearStart == null ? [] : library.records.filter((r) => r.id !== record.id && ["event", "world"].includes(r.kind) && spans(r, record.yearStart! - 3, (record.yearEnd && record.yearEnd - record.yearStart! < 40 ? record.yearEnd : record.yearStart!) + 3) && !near.some((n) => n.record.id === r.id)).slice(0, 6), [library, record, near]);
  const sources = useMemo(() => {
    const byId = new Map(library.sources.map((s) => [s.id, s]));
    const ids = layers.flatMap((r) => r.sourceIds ?? []);
    const own = [...new Set(ids)].map((id) => byId.get(id)).filter((s): s is KhojiSource => Boolean(s));
    const fromDoc = research && docId ? research.sources.filter((s) => s.docId === docId && !own.includes(s)) : [];
    return [...own, ...fromDoc];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library.sources, record, research, docId]);
  const docIds = new Set(layers.map((r) => r.docId).filter(Boolean));
  const claims = research && docId ? research.claims.filter((c) => c.docId === docId) : [];
  const corrections = research ? research.corrections.filter((c) => c.status === "open" && c.docId && docIds.has(c.docId) && (docId === c.docId || layers.some((r) => r.blockers?.includes(c.id)))) : [];
  const go = (n: Level) => { setLevel(n); top.current?.scrollIntoView({ block: "nearest" }); };
  const mapped = record.lat != null;
  const longText = (n: Level) => docId ? (ready ? (levels?.[n] ? <Markdown text={levels[n]!} /> : null) : <p className="kj-quiet" role="status">Opening the full text…</p>) : null;

  return (
    <article className="kj-reader" aria-labelledby={headingId}>
      <div ref={top} className="kj-readhead" {...(editable ? entry("khoji", record.id) : {})}>
        <div className="kj-readtools">
          <span className={`kj-kind kj-k-${record.kind}`}><KindIcon kind={record.kind} size={15} />{pa ? KIND_META[record.kind].pa : KIND_META[record.kind].en}</span>
          {onSave && <button type="button" className="kj-icon" aria-pressed={saved} onClick={onSave} aria-label={saved ? `Remove ${record.title} from Saved` : `Save ${record.title}`}>{saved ? <BookmarkCheck size={18} aria-hidden /> : <Bookmark size={18} aria-hidden />}</button>}
          {onClose && <button type="button" className="kj-icon" onClick={onClose} aria-label="Close"><X size={18} aria-hidden /></button>}
        </div>
        <h2 id={headingId} tabIndex={-1}><Name text={record.title} /></h2>
        {record.titlePa && <p lang="pa" className="kj-gurmukhi kj-titlepa">{record.titlePa}</p>}
        <p className="kj-facts">{record.period && <span>{record.period}</span>}{record.region && <span>{record.region}</span>}</p>
        <div className="kj-tags"><EvidenceTag evidence={record.evidence} pa={pa} />{record.yearStart != null && sure !== "stated" && <span className="kj-tag">{DATE_CERTAINTY_LABEL[sure]}</span>}
          {(record.relation ?? []).map((k) => RELATION_META[k] && <span key={k} className="kj-tag" title={RELATION_META[k].blurb}>{RELATION_META[k].label}</span>)}
          {research && layers.filter((r) => r.status !== "published").map((r) => <span key={r.id} className={`kj-status kj-s-${r.status}`}>{STATUS_LABEL[r.status]}</span>)}</div>
      </div>

      <div className="kj-levels" role="group" aria-label="Reading level">
        {LEVELS.map((l) => <button key={l.n} type="button" aria-current={level === l.n ? "step" : undefined} onClick={() => go(l.n)} className={l.n <= level ? "kj-reached" : ""}><span>{l.n}</span><small>{pa ? l.pa : l.en}</small></button>)}
      </div>

      <div className="kj-level">
        <h3>{pa ? LEVELS[level - 1].pa : LEVELS[level - 1].en}</h3>
        {level === 1 && <>
          {record.image && <figure><a href={record.image.page} target="_blank" rel="noopener noreferrer">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={record.image.src} alt={record.image.alt} loading="lazy" /></a><figcaption>{record.image.credit}. {record.image.licence}.</figcaption></figure>}
          <p className="kj-lead">{record.summary}</p>
          {(record.research ?? []).map((r) => <div key={r.id} className="kj-extra">{research && <p className="kj-quiet">From the research collection, {STATUS_LABEL[r.status].toLowerCase()}</p>}<p>{r.summary}</p></div>)}
          {record.ang && <p><Link className="kj-link" href={angHref(record.ang)}>Open Ang {record.ang}<ArrowRight size={15} aria-hidden /></Link></p>}
          {record.href && !(record.ang && record.href === angHref(record.ang)) && <p><Link className="kj-link" href={record.href}>{record.hrefLabel || "Read more on LearnSikhi"}<ArrowRight size={15} aria-hidden /></Link></p>}
        </>}
        {level === 2 && <>
          {longText(2)}
          {near.length > 0 ? <><h4>{docId ? "How it connects" : "How this fits the story"}</h4><ul className="kj-story">{near.slice(0, 14).map((n) => <li key={n.record.id}><button type="button" onClick={() => onSelect(n.record.id)}>
            <span className={`kj-dot kj-k-${n.record.kind}`}><KindIcon kind={n.record.kind} size={15} /></span><span><strong>{n.record.title}</strong><small>{[...new Set(n.links.map((l) => l.label))].join(" · ")}</small></span><EvidenceMark evidence={n.links[0].cls} size={13} /></button></li>)}</ul></>
            : !docId && <p className="kj-quiet">This entry has no connections yet.</p>}
        </>}
        {level === 3 && <>
          {longText(3)}
          {why.map((r) => <p key={r.id}>{r.why}</p>)}
          {notes.length > 0 && <><h4>What is uncertain</h4>{notes.map((r) => <p key={r.id}>{r.note}</p>)}</>}
          {near.flatMap((n) => n.links).filter((l) => l.note).length > 0 && <><h4>Where accounts differ</h4>{near.flatMap((n) => n.links.filter((l) => l.note).map((l) => <p key={l.id}><strong>{n.record.title}.</strong> {l.note}</p>))}</>}
          {record.aka && record.aka.length > 0 && <><h4>Other names</h4><p>{record.aka.join(" · ")}</p></>}
          {record.modern && record.modern !== record.title && <p>Known today as {record.modern}.</p>}
          {(mapped || record.coordNote) && <><h4>On the map</h4><p>{record.coordNote ? `${record.coordNote}.` : ""}</p></>}
          {sameYears.length > 0 && <><h4>Around the same years</h4><p className="kj-quiet">Listed by date only. No connection is claimed.</p><ul className="kj-plain">{sameYears.map((r) => <li key={r.id}><button type="button" onClick={() => onSelect(r.id)}>{r.title}<small>{r.period}</small></button></li>)}</ul></>}
          {!docId && !why.length && !notes.length && !sameYears.length && !record.aka?.length && !mapped && <p className="kj-quiet">There is nothing further to add at this level yet. The Research Desk lists the sources.</p>}
        </>}
        {level === 4 && <>
          {(record.citations ?? []).length > 0 && <><h4>Sources for this entry</h4><ul className="kj-cites">{record.citations!.map((c, i) => <li key={i}>{c.kind && <small>{c.kind === "primary" ? "Primary" : "Secondary"}</small>}{c.text}</li>)}</ul></>}
          {near.some((n) => n.links.some((l) => l.cite)) && <><h4>Sources for its connections</h4><ul className="kj-cites">{near.flatMap((n) => n.links.filter((l) => l.cite).map((l) => <li key={l.id}><small>{n.record.title}</small>{l.cite}</li>))}</ul></>}
          {sources.length > 0 && <><h4>Source register</h4><SourceList sources={sources} /></>}
          {corrections.length > 0 && <><h4>Open corrections</h4><ul className="kj-corrections">{corrections.map((c) => <li key={c.id}><strong>{c.id}</strong> <span className={`kj-sev kj-sev-${c.severity}`}>{c.severity}</span><Markdown text={c.correction} />{c.check && <p>{c.check}</p>}</li>)}</ul></>}
          {claims.length > 0 && <><h4>Claims and how well they stand</h4><ul className="kj-claims">{claims.map((c) => <li key={c.id}><small>{c.id}{c.classification ? ` · ${c.classification}` : ""}</small><Markdown text={c.claim} />{c.assessment && <div className="kj-assess"><Markdown text={c.assessment} /></div>}</li>)}</ul></>}
          {longText(4) && <details className="kj-full"><summary>Full research notes</summary>{longText(4)}</details>}
          <p className="kj-quiet">{EVIDENCE_META[record.evidence].en}: {EVIDENCE_META[record.evidence].blurb}</p>
        </>}
        {level === 5 && <>
          {longText(5)}
          <WeighEvidence key={record.id} record={record} library={library} />
          <h4>Follow the trail</h4>
          <div className="kj-trail"><button type="button" className="kj-tool" onClick={() => onShow("connections", record.id)}><Network size={16} aria-hidden />See its connections</button>{mapped && <button type="button" className="kj-tool" onClick={() => onShow("map", record.id)}><MapIcon size={16} aria-hidden />Find it on the map</button>}</div>
        </>}
      </div>

      <div className="kj-readfoot">
        <button type="button" className="kj-tool" disabled={level === 1} onClick={() => go((level - 1) as Level)}><ArrowLeft size={16} aria-hidden />{pa ? "ਪਿੱਛੇ" : "Back"}</button>
        {level < 5 ? <button type="button" className="kj-primary" onClick={() => go((level + 1) as Level)}>{LEVELS.filter((l) => l.n === level + 1).map((l) => (pa ? l.pa : l.en))}<ArrowRight size={16} aria-hidden /></button>
          : onRead && <button type="button" className="kj-primary" aria-pressed={read} onClick={onRead}><Check size={16} aria-hidden />{read ? "Explored" : "Mark as explored"}</button>}
      </div>
    </article>
  );
}
