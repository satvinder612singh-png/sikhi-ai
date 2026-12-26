"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight, BookOpen } from "lucide-react";
import { articlesForRecord, DATE_CERTAINTY_LABEL, dateCertainty, neighboursOf, spans } from "@/lib/khoji/library";
import { GURU_NANAK_CHRONOLOGY } from "@/lib/khoji/nanak-chronology";
import { KHOJI_CENTRE } from "@/lib/khoji/public-library";
import { KIND_META, RELATION_META, WORLD_ZONES, type KhojiKind, type KhojiLibrary, type KhojiRecord } from "@/lib/khoji/types";
import { EvidenceMark, KindIcon } from "./marks";

const PERIODS = [
  { id: "life", en: "1469–1539", pa: "੧੪੬੯–੧੫੩੯", hint: "Life of Guru Nanak Dev Ji", from: 1469, to: 1539 },
  { id: "gurus", en: "1539–1708", pa: "੧੫੩੯–੧੭੦੮", hint: "The later Gurus", from: 1540, to: 1708 },
  { id: "later", en: "1709 to today", pa: "੧੭੦੯ ਤੋਂ ਅੱਜ", hint: "The Panth after 1708", from: 1709, to: 2100 },
  { id: "all", en: "All years", pa: "ਸਾਰੇ ਸਾਲ", hint: "Everything with a date", from: 0, to: 2100 },
];
/** Also the order of entries that share a year. */
const DATED: KhojiKind[] = ["event", "person", "place", "site", "journey", "manuscript", "world"];

const missingByRecordId = new Map(
  GURU_NANAK_CHRONOLOGY.flatMap((s) => (s.missingResearch ? s.recordIds.map((id) => [id, s.missingResearch!] as const) : []))
);

export function KhojiTimeline({
  library,
  selectedId,
  onSelect,
  pa,
  documents = [],
  founder = false,
}: {
  library: KhojiLibrary;
  selectedId: string | null;
  onSelect: (id: string) => void;
  pa: boolean;
  documents?: string[];
  founder?: boolean;
}) {
  const [period, setPeriod] = useState("life");
  const [topic, setTopic] = useState<KhojiKind | "">("");
  const [place, setPlace] = useState("");
  const [lane, setLane] = useState<"both" | "sikh" | "world">("both");
  const range = PERIODS.find((p) => p.id === period)!;
  const hasWorld = library.records.some((r) => r.kind === "world" && r.yearStart != null);
  const places = useMemo(() => library.records.filter((r) => (r.kind === "place" || r.kind === "site") && neighboursOf(library, r.id).some((n) => n.record.yearStart != null)).sort((a, b) => a.title.localeCompare(b.title)), [library]);
  const near = useMemo(() => (place ? new Set([place, ...neighboursOf(library, place).map((n) => n.record.id)]) : null), [library, place]);
  const entries = useMemo(() => library.records.filter((r) =>
    DATED.includes(r.kind) && r.yearStart != null && r.yearStart >= range.from && r.yearStart <= range.to &&
    (!topic || r.kind === topic) && (!near || near.has(r.id)) && (lane === "both" || (lane === "world") === (r.kind === "world")))
    .sort((a, b) => a.yearStart! - b.yearStart! || DATED.indexOf(a.kind) - DATED.indexOf(b.kind) || a.title.localeCompare(b.title)), [library, range, topic, near, lane]);
  const undated = useMemo(() => library.records.filter((r) => (r.kind === "event" || r.kind === "journey") && r.yearStart == null && (!topic || r.kind === topic) && (!near || near.has(r.id))), [library, topic, near]);
  const available = DATED.filter((k) => library.records.some((r) => r.kind === k && spans(r, range.from, range.to)));
  const step = period === "life" ? 10 : period === "gurus" ? 25 : 50;
  const groups = new Map<number, KhojiRecord[]>();
  for (const r of entries) { const g = Math.floor(r.yearStart! / step) * step; groups.set(g, [...(groups.get(g) ?? []), r]); }
  const docSet = useMemo(() => new Set(documents), [documents]);

  return (
    <section aria-label={pa ? "ਸਮਾਂ-ਰੇਖਾ" : "Timeline"} className="kj-timeline">
      <div className="kj-periods" role="group" aria-label="Period">
        {PERIODS.map((p) => <button key={p.id} type="button" aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}><strong>{pa ? p.pa : p.en}</strong><small>{p.hint}</small></button>)}
      </div>

      {period === "life" && (
        <div className="kj-guide-banner">
          <div>
            <strong>{pa ? "ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ ਦਾ ਪੂਰਾ ਜੀਵਨ-ਕ੍ਰਮ (੧੪੬੯–੧੫੩੯)" : "Read Sri Guru Nanak Dev Ji’s life chronologically (1469–1539)"}</strong>
            <p className="kj-quiet">Follow each stage from Talwandi to Kartarpur Sahib, connected to full published articles and missing-research notes.</p>
          </div>
          <button type="button" className="kj-primary kj-btn-sm" onClick={() => onSelect(KHOJI_CENTRE)}>
            <BookOpen size={15} aria-hidden />
            {pa ? "ਜੀਵਨ-ਕ੍ਰਮ ਖੋਲ੍ਹੋ" : "Open reading guide"}
          </button>
        </div>
      )}

      <div className="kj-filters">
        <label>{pa ? "ਵਿਸ਼ਾ" : "Topic"}<select value={topic} onChange={(e) => setTopic(e.target.value as KhojiKind | "")}><option value="">Everything</option>{available.map((k) => <option key={k} value={k}>{KIND_META[k].plural}</option>)}</select></label>
        <label>{pa ? "ਅਸਥਾਨ" : "Place"}<select value={place} onChange={(e) => setPlace(e.target.value)}><option value="">Everywhere</option>{places.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</select></label>
        {hasWorld && <label>Show<select value={lane} onChange={(e) => setLane(e.target.value as typeof lane)}><option value="both">Sikh and world history</option><option value="sikh">Sikh history only</option><option value="world">World history only</option></select></label>}
        <p className="kj-quiet" role="status">{entries.length} {entries.length === 1 ? "entry" : "entries"}</p>
      </div>
      <ul className="kj-datekey" aria-label="How dates are marked"><li className="kj-d-stated">{DATE_CERTAINTY_LABEL.stated}</li><li className="kj-d-approximate">{DATE_CERTAINTY_LABEL.approximate}</li><li className="kj-d-differs">{DATE_CERTAINTY_LABEL.differs}</li></ul>
      {[...groups].map(([g, list]) => (
        <div key={g} className="kj-decade">
          <h3>{g}s</h3>
          <ol>{list.map((r) => {
            const sure = dateCertainty(r);
            const articles = articlesForRecord(r, library.articles ?? []);
            const hasDoc = [r.docId, ...(r.research ?? []).map((x) => x.docId)].some((d) => Boolean(d && docSet.has(d)));
            const missing = missingByRecordId.get(r.id);
            return (
              <li key={r.id} className={`kj-d-${sure}${r.kind === "world" ? " kj-world" : ""}`}>
                <div className="kj-timeline-row">
                  <button type="button" aria-current={selectedId === r.id || undefined} onClick={() => onSelect(r.id)}>
                    <span className="kj-when">{r.period || r.yearStart}{sure !== "stated" && <small>{DATE_CERTAINTY_LABEL[sure]}</small>}</span>
                    <span className="kj-what">
                      <strong>{(pa && r.titlePa) || r.title}</strong>
                      <span>{r.summary}</span>
                      <small className="kj-row-meta">
                        <span className="kj-row-kind"><KindIcon kind={r.kind} size={13} />{r.kind === "world" && r.relation?.length ? RELATION_META[r.relation[0]]?.label : KIND_META[r.kind].en}{r.region ? ` · ${r.region}` : ""}</span>
                        {articles.length > 0 ? (
                          <span className="kj-pill-read">Complete article</span>
                        ) : hasDoc ? (
                          <span className="kj-pill-read">{founder ? "Research draft (Founder)" : "Full narrative"}</span>
                        ) : missing ? (
                          <span className="kj-pill-missing">Missing research ({missing.batch})</span>
                        ) : null}
                      </small>
                    </span>
                  </button>
                  {articles[0] && (
                    <Link className="kj-timeline-article-link" href={`/sikhstacks/${encodeURIComponent(articles[0].slug)}`} title={`Open article: ${articles[0].title}`}>
                      <BookOpen size={14} aria-hidden />
                      <span>{pa ? "ਲੇਖ" : "Read article"}</span>
                      <ArrowUpRight size={13} aria-hidden />
                    </Link>
                  )}
                </div>
              </li>
            );
          })}</ol>
        </div>
      ))}
      {!entries.length && <p className="kj-quiet">No entries match. Choose another period, topic or place.</p>}
      {undated.length > 0 && (
        <div className="kj-decade kj-undated"><h3>{DATE_CERTAINTY_LABEL.unknown}</h3><ul>{undated.map((r) => <li key={r.id}><button type="button" onClick={() => onSelect(r.id)}><EvidenceMark evidence={r.evidence} size={13} />{r.title}</button></li>)}</ul></div>
      )}
    </section>
  );
}

export function KhojiWorld({ library, onSelect }: { library: KhojiLibrary; onSelect: (id: string) => void }) {
  const events = library.records.filter((r) => r.kind === "world" && r.zone && r.yearStart != null);
  const zones = WORLD_ZONES.map(([id, label]) => ({ id, label, list: events.filter((r) => r.zone === id).sort((a, b) => a.yearStart! - b.yearStart!) }));
  const used = Object.keys(RELATION_META).filter((k) => events.some((e) => e.relation?.includes(k)));
  return (
    <section aria-label="Meanwhile in the world" className="kj-worldview">
      <header><h2>Meanwhile in the world</h2><p>What was happening elsewhere between 1469 and 1539. Each entry says how it relates to Sikh history. Most simply happened in the same years.</p></header>
      {used.length > 0 && <dl className="kj-relkey">{used.map((k) => <div key={k}><dt className={`kj-relchip kj-rel-${k}`}>{RELATION_META[k].label}</dt><dd>{RELATION_META[k].blurb}</dd></div>)}</dl>}
      <div className="kj-zones">{zones.filter((z) => z.list.length).map((z) => (
        <details key={z.id} open={z.id === "punjab"}>
          <summary><h3>{z.label}</h3><span>{z.list.length}</span></summary>
          <ol>{z.list.map((r) => <li key={r.id}><button type="button" onClick={() => onSelect(r.id)}><span>{r.period}</span><strong>{r.title}</strong>{r.relation?.map((k) => RELATION_META[k] && <small key={k} className={`kj-relchip kj-rel-${k}`}>{RELATION_META[k].label}</small>)}</button></li>)}</ol>
        </details>
      ))}</div>
    </section>
  );
}
