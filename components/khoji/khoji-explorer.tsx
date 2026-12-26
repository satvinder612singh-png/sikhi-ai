"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { CalendarDays, Globe2, List, Map as MapIcon, Network, Search } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { entry, useCollection } from "@/components/cms/use-collection";
import { useDiscoverSaves } from "@/components/discover/use-discover-saves";
import { useLocale } from "@/components/locale-provider";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import { articlesForRecord, mergeLibrary, neighboursOf, searchLibrary } from "@/lib/khoji/library";
import { getPublicKhojiLibrary, KHOJI_CENTRE } from "@/lib/khoji/public-library";
import { KIND_META, KIND_ORDER, STATUS_LABEL, type KhojiArticleRef, type KhojiKind, type KhojiLibrary, type KhojiRecord, type KhojiResearch } from "@/lib/khoji/types";
import { HERITAGE_ATLAS_LOCATIONS } from "@/lib/sikh-heritage-atlas";
import { SIKH_HISTORY_TIMELINE } from "@/lib/sikh-history-data";
import { useLearningProgress } from "@/lib/use-learning-progress";
import { useVerifiedServerRole } from "@/lib/verified-role-client";
import { KhojiGraph, useIsPhone } from "./khoji-graph";
import { KhojiReader } from "./khoji-reader";
import { KhojiTimeline, KhojiWorld } from "./khoji-timeline";
import { EvidenceTag, KindIcon } from "./marks";
import "@/app/khoji/khoji.css";

/** The land and river outlines load only when the map is opened. */
const KhojiMap = dynamic(() => import("./khoji-map").then((m) => m.KhojiMap), { loading: () => <div className="kj-map" role="status" aria-label="Opening the map" /> });

export type KhojiView = "connections" | "map" | "timeline" | "world" | "all";
const VIEWS: { id: KhojiView; en: string; pa: string; Icon: typeof MapIcon }[] = [
  { id: "connections", en: "Connections", pa: "ਗਿਆਨ ਜਾਲ", Icon: Network },
  { id: "map", en: "Map", pa: "ਨਕਸ਼ਾ", Icon: MapIcon },
  { id: "timeline", en: "Timeline", pa: "ਸਮਾਂ-ਰੇਖਾ", Icon: CalendarDays },
  { id: "world", en: "World", pa: "ਸੰਸਾਰ", Icon: Globe2 },
  { id: "all", en: "All entries", pa: "ਸਾਰੇ ਇੰਦਰਾਜ਼", Icon: List },
];
const isView = (v: unknown): v is KhojiView => VIEWS.some((x) => x.id === v);
const PER_PAGE = 24;

function AllEntries({ library, onSelect, pa, editable }: { library: KhojiLibrary; onSelect: (id: string) => void; pa: boolean; editable: Set<string> }) {
  const [kind, setKind] = useState<KhojiKind | null>(null);
  const [limit, setLimit] = useState(PER_PAGE);
  const list = useMemo(() => library.records.filter((r) => !kind || r.kind === kind).sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || (a.yearStart ?? 9999) - (b.yearStart ?? 9999) || a.title.localeCompare(b.title)), [library, kind]);
  return (
    <section aria-label="All entries" className="kj-all">
      <div className="kj-chips">
        <button type="button" className="kj-chip" aria-pressed={!kind} onClick={() => { setKind(null); setLimit(PER_PAGE); }}>{pa ? "ਸਭ" : "All"} <span>{library.records.length}</span></button>
        {KIND_ORDER.map((k) => { const n = library.records.filter((r) => r.kind === k).length; return n > 0 && <button key={k} type="button" className={`kj-chip kj-k-${k}`} aria-pressed={kind === k} onClick={() => { setKind(k); setLimit(PER_PAGE); }}><KindIcon kind={k} size={14} />{pa ? KIND_META[k].pluralPa : KIND_META[k].plural} <span>{n}</span></button>; })}
      </div>
      <ul className="kj-cards">
        {list.slice(0, limit).map((r) => {
          const hasArticle = articlesForRecord(r, library.articles ?? []).length > 0;
          return (
            <li key={r.id} {...(editable.has(r.id) ? entry("khoji", r.id) : {})}>
              <button type="button" onClick={() => onSelect(r.id)}>
                <span className={`kj-dot kj-k-${r.kind}`}><KindIcon kind={r.kind} size={17} /></span>
                <span>
                  <strong>{(pa && r.titlePa) || r.title}</strong>
                  {r.period && <small>{r.period}</small>}
                  <span className="kj-cardtext">{r.summary}</span>
                  {hasArticle && <small className="kj-pill-read">Complete article</small>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {limit < list.length && <button type="button" className="kj-tool" onClick={() => setLimit(limit + PER_PAGE)}>Show more ({list.length - limit} left)</button>}
    </section>
  );
}

export function KhojiExplorer({ initialView, initialRecord }: { initialView?: string; initialRecord?: string }) {
  const { user } = useAuth();
  const { locale } = useLocale();
  const pa = locale === "pa";
  const role = useVerifiedServerRole(user?.id ?? null);
  const phone = useIsPhone();
  const timeline = useCollection("timeline", SIKH_HISTORY_TIMELINE), places = useCollection("places", HERITAGE_ATLAS_LOCATIONS);
  const site = useMemo(() => getPublicKhojiLibrary(timeline === SIKH_HISTORY_TIMELINE && places === HERITAGE_ATLAS_LOCATIONS ? undefined : { timeline, places }), [timeline, places]);
  const entries = useCollection("khoji", site.records);
  const base = useMemo(() => {
    if (entries === site.records) return site;
    // The page opens on Guru Nanak Dev Ji, so that entry is always there.
    const records = entries.some((r) => r.id === KHOJI_CENTRE) ? entries : [site.records.find((r) => r.id === KHOJI_CENTRE)!, ...entries], ids = new Set(records.map((r) => r.id));
    return { ...site, records, links: site.links.filter((l) => ids.has(l.from) && ids.has(l.to)) };
  }, [site, entries]);
  const editable = useMemo(() => new Set(site.records.map((r) => r.id)), [site]);
  const [published, setPublished] = useState<(KhojiLibrary & { documents: string[]; articles?: KhojiArticleRef[] }) | null>(null);
  const [research, setResearch] = useState<KhojiResearch | null>(null);
  const [researchState, setResearchState] = useState<"off" | "loading" | "on" | "error">("off");
  const [expanded, setExpanded] = useState(false);
  const founder = Boolean(user && role.isFounder);
  const showing = founder && researchState === "on" ? research : null;
  const library = useMemo(() => {
    const merged = showing ? mergeLibrary(base, showing) : published ? mergeLibrary(base, published) : base;
    if (showing && published?.articles?.length) {
      return { ...merged, articles: published.articles };
    }
    return merged;
  }, [base, published, showing]);
  const availableDocuments = useMemo(
    () => (showing ? showing.documents.map((d) => d.id) : published?.documents ?? []),
    [showing, published]
  );
  const byId = useMemo(() => new Map(library.records.flatMap((r) => [[r.id, r] as const, ...(r.research ?? []).map((x) => [x.id, r] as const)])), [library]);

  const [view, setView] = useState<KhojiView>(isView(initialView) ? initialView : "connections");
  const [selected, setSelected] = useState(initialRecord || KHOJI_CENTRE);
  const [trail, setTrail] = useState<string[]>([]);
  const [sheet, setSheet] = useState(false);
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<KhojiKind | "">("");
  const record: KhojiRecord = byId.get(selected) ?? byId.get(KHOJI_CENTRE)!;
  const headingId = useId();
  const sheetRef = useRef<HTMLDialogElement>(null);
  const hasWorld = library.records.some((r) => r.kind === "world" && r.zone && r.yearStart != null);
  const views = VIEWS.filter((v) => v.id !== "world" || hasWorld);
  const current: KhojiView = view === "world" && !hasWorld ? "connections" : view;

  useEffect(() => {
    let live = true;
    void fetch("/api/khoji/library")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (live && d?.ok && (d.records?.length || d.articles?.length || d.documents?.length)) {
          setPublished(d);
        }
      })
      .catch(() => {});
    return () => { live = false; };
  }, []);
  useEffect(() => { if (!founder) { setResearch(null); setResearchState("off"); } }, [founder]);
  const loadResearch = useCallback(async () => {
    setResearchState("loading");
    try {
      const res = await fetch("/api/khoji/research", { headers: await getFreshAuthHeaders(), cache: "no-store" });
      const data = res.ok ? await res.json() : null;
      if (!data?.ok) throw new Error();
      setResearch(data.research); setResearchState("on");
    } catch { setResearchState("error"); }
  }, []);

  // The address keeps the view and the entry, so Back works and a link opens the same thing.
  const write = useCallback((v: KhojiView, id: string, push: boolean) => {
    const params = new URLSearchParams();
    if (v !== "connections") params.set("view", v);
    if (id !== KHOJI_CENTRE) params.set("record", id);
    const url = `/khoji${params.size ? `?${params}` : ""}`;
    window.history[push ? "pushState" : "replaceState"](window.history.state, "", url);
  }, []);
  useEffect(() => {
    const back = () => {
      const p = new URLSearchParams(window.location.search);
      setView(isView(p.get("view")) ? (p.get("view") as KhojiView) : "connections");
      setSelected(p.get("record") || KHOJI_CENTRE);
      setSheet(false);
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);

  const select = useCallback((id: string, options: { view?: KhojiView; open?: boolean } = {}) => {
    const next = options.view ?? current, same = id === record.id;
    if (!same) setTrail((t) => [...t, record.id].slice(-30));
    setSelected(id); setView(next); setQuery("");
    if (!same || next !== current) write(next, id, true);
    if (options.open ?? true) setSheet(true);
  }, [current, record.id, write]);
  const back = () => { const last = trail[trail.length - 1]; if (!last) return; setTrail(trail.slice(0, -1)); setSelected(last); write(current, last, false); };
  const changeView = (v: KhojiView) => { setView(v); setExpanded(false); write(v, record.id, true); };

  // On a phone the reader is a full-screen sheet; on wider screens it sits beside the picture.
  const sheetOpen = phone && sheet;
  useEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    if (sheetOpen && !el.open) el.showModal(); else if (!sheetOpen && el.open) el.close();
  }, [sheetOpen]);
  useEffect(() => { if (sheetOpen) sheetRef.current?.scrollTo(0, 0); }, [record.id, sheetOpen]);

  const { isSaved, toggleSave, statusMessage } = useDiscoverSaves();
  const progress = useLearningProgress("khoji");
  const open = record.status === "published";
  const saveId = `khoji:${record.id}`;
  const readable = library.records.filter((r) => r.status === "published").length;
  const results = useMemo(() => searchLibrary(library, query, kindFilter ? new Set([kindFilter]) : undefined, 12), [library, query, kindFilter]);
  const reader = (
    <KhojiReader
      key={record.id}
      editable={editable.has(record.id)}
      record={record}
      library={library}
      research={showing}
      documents={availableDocuments}
      pa={pa}
      headingId={headingId}
      expanded={!phone && expanded}
      onToggleExpand={phone ? undefined : () => setExpanded((x) => !x)}
      onSelect={(id) => select(id)}
      onShow={(v, id) => { setExpanded(false); select(id, { view: v, open: false }); setSheet(false); }}
      onClose={phone ? () => setSheet(false) : undefined}
      saved={isSaved(saveId)}
      onSave={open ? () => void toggleSave({ id: saveId, kind: "history", title: record.title, href: `/khoji?record=${record.id}`, subtitle: `Khoji · ${KIND_META[record.kind].en}`, folder: "Khoji" }) : undefined}
      read={progress.ids.includes(record.id)}
      onRead={open && progress.ready ? () => void progress.save(progress.ids.includes(record.id) ? progress.ids.filter((x) => x !== record.id) : [...progress.ids, record.id]) : undefined}
    />
  );

  return (
    <div className="khoji">
      <header className="kj-hero">
        <div>
          <p className="kj-eyebrow">Khoji <span lang="pa" className="kj-gurmukhi">ਖੋਜੀ</span></p>
          <h1>{pa ? "ਸਿੱਖੀ ਦਾ ਜੀਵੰਤ ਇਤਿਹਾਸ" : "The Living History of Sikhi"}</h1>
          <p>{pa ? "ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ ਦੇ ਜੀਵਨ-ਕ੍ਰਮ ਤੋਂ ਸ਼ੁਰੂ ਕਰੋ। ਘਟਨਾਵਾਂ, ਅਸਥਾਨਾਂ, ਸ਼ਖ਼ਸੀਅਤਾਂ ਤੇ ਪੂਰੇ ਖੋਜ ਲੇਖਾਂ ਨੂੰ ਉਹਨਾਂ ਦੇ ਹਵਾਲਿਆਂ ਸਮੇਤ ਪੜ੍ਹੋ।" : "Study the life of Sri Guru Nanak Dev Ji and Sikh history chronologically, connected directly to complete research articles, people, places and references."}</p>
        </div>
        <div className="kj-search">
          <div>
            <Search size={18} aria-hidden />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={pa ? "ਖੋਜੋ" : "Search Khoji"} aria-label="Search Khoji" onKeyDown={(e) => { if (e.key === "Enter" && results[0]) select(results[0].id); if (e.key === "Escape") setQuery(""); }} />
            <select aria-label="Search in" value={kindFilter} onChange={(e) => setKindFilter(e.target.value as KhojiKind | "")}>
              <option value="">Everything</option>
              {KIND_ORDER.filter((k) => library.records.some((r) => r.kind === k)).map((k) => <option key={k} value={k}>{KIND_META[k].plural}</option>)}
            </select>
          </div>
          {query.trim() && (
            <ul className="kj-results">
              {results.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => select(r.id)}>
                    <span className={`kj-dot kj-k-${r.kind}`}><KindIcon kind={r.kind} size={15} /></span>
                    <span><strong>{r.title}</strong><small>{[KIND_META[r.kind].en, r.period].filter(Boolean).join(" · ")}</small></span>
                  </button>
                </li>
              ))}
              {!results.length && <li className="kj-quiet">Nothing matches “{query.trim()}”. Try a place, a person or a year.</li>}
            </ul>
          )}
          <p className="kj-quiet" role="status">{progress.ready && progress.ids.length > 0 ? `You have explored ${progress.ids.length} of ${readable} entries.` : statusMessage || ""}</p>
        </div>
      </header>

      {founder && (
        <div className="kj-founder">
          <label>
            <input type="checkbox" role="switch" checked={researchState === "on" || researchState === "loading"} disabled={researchState === "loading"} onChange={(e) => { if (e.target.checked) void loadResearch(); else { setResearchState("off"); setResearch(null); } }} />
            <span>
              <strong>Show the full research collection</strong>
              <small>{researchState === "loading" ? "Opening…" : researchState === "error" ? "It could not be opened. Try again." : showing ? (showing.records.length ? `${showing.records.length} research records, drafts and held entries included. Only you see these.` : "The collection is empty. Add the research package in the research desk.") : "Only you see this switch."}</small>
            </span>
          </label>
          <div className="kj-founder-links">
            <Link className="kj-tool" href="/admin?tab=articles">Articles</Link>
            <Link className="kj-tool" href="/khoji/research">Research desk</Link>
          </div>
        </div>
      )}

      <nav className="kj-views" aria-label="Khoji views">
        {views.map(({ id, en, pa: p, Icon }) => (
          <button key={id} type="button" aria-current={current === id ? "page" : undefined} onClick={() => changeView(id)}>
            <Icon size={17} aria-hidden />{pa ? p : en}
          </button>
        ))}
      </nav>

      <div className={`kj-body${!phone && expanded ? " kj-body-expanded" : ""}`}>
        {(!expanded || phone) && (
          <div className="kj-main">
            {current === "connections" && <KhojiGraph library={library} focusId={record.id} trail={trail} pa={pa} onFocus={(id) => select(id, { open: id === record.id })} onBack={back} onReset={() => { setTrail([]); setSelected(KHOJI_CENTRE); write("connections", KHOJI_CENTRE, false); }} />}
            {current === "map" && <KhojiMap library={library} selectedId={record.id === KHOJI_CENTRE ? null : record.id} pa={pa} onSelect={(id) => select(id, { open: false })} />}
            {current === "timeline" && <KhojiTimeline library={library} selectedId={record.id} pa={pa} documents={availableDocuments} founder={Boolean(showing)} onSelect={(id) => select(id)} />}
            {current === "world" && <KhojiWorld library={library} onSelect={(id) => select(id)} />}
            {current === "all" && <AllEntries library={library} editable={editable} pa={pa} onSelect={(id) => select(id)} />}
            {phone && (current === "connections" || current === "map") && !(current === "map" && record.id === KHOJI_CENTRE) && (
              <div className="kj-peek">
                <div><strong>{record.title}</strong><EvidenceTag evidence={record.evidence} pa={pa} /></div>
                <p>{record.summary}</p>
                <button type="button" className="kj-primary" onClick={() => setSheet(true)}>{pa ? "ਪੜ੍ਹੋ" : "Read"}</button>
              </div>
            )}
          </div>
        )}
        {!phone && <aside className={`kj-side${expanded ? " kj-side-expanded" : ""}`} aria-label="Reader">{reader}</aside>}
      </div>
      {phone && <dialog ref={sheetRef} className="kj-sheet khoji" aria-labelledby={headingId} onClose={() => setSheet(false)}>{sheetOpen && reader}</dialog>}
      {showing && <p className="kj-quiet">Status key: {Object.values(STATUS_LABEL).join(", ")}. {neighboursOf(library, KHOJI_CENTRE).length} direct connections with Guru Nanak Dev Ji.</p>}
    </div>
  );
}
