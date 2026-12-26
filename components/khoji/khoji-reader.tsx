"use client";

import { entry } from "@/components/cms/use-collection";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, ArrowUpRight, Bookmark, BookmarkCheck, BookOpen,
  Check, Map as MapIcon, Maximize2, Minimize2, Network, X,
} from "lucide-react";
import { ArticleLabel } from "@/components/articles/article-view";
import { ArticleMarkdownRenderer } from "@/components/articles/markdown-renderer";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import { angHref } from "@/lib/ang-reference";
import type { ArticleRecord } from "@/lib/articles-store";
import { formatCitationHarvard, sanitizeSafeExternalUrl } from "@/lib/citations";
import {
  articlesForRecord, chronologicalSequence, DATE_CERTAINTY_LABEL, dateCertainty, neighboursOf, spans,
} from "@/lib/khoji/library";
import { GURU_NANAK_CHRONOLOGY, resolveStageMatches } from "@/lib/khoji/nanak-chronology";
import { KHOJI_CENTRE } from "@/lib/khoji/public-library";
import {
  EVIDENCE_META, KIND_META, LINK_CLASS_LABEL, RELATION_META, STATUS_LABEL,
  type KhojiArticleRef, type KhojiKind, type KhojiLevels, type KhojiLibrary, type KhojiLink,
  type KhojiRecord, type KhojiResearch, type KhojiSource,
} from "@/lib/khoji/types";
import { story } from "@/lib/story-feed";
import { Markdown } from "./markdown";
import { EvidenceMark, EvidenceTag, KindIcon, Name } from "./marks";

const NARRATIVE_SECTIONS: { n: 1 | 2 | 3 | 5; en: string; pa: string }[] = [
  { n: 1, en: "Overview", pa: "ਸੰਖੇਪ" },
  { n: 2, en: "Historical narrative", pa: "ਇਤਿਹਾਸਕ ਬਿਰਤਾਂਤ" },
  { n: 3, en: "Context and evidence", pa: "ਪ੍ਰਸੰਗ ਅਤੇ ਸਬੂਤ" },
  { n: 5, en: "Questions to investigate", pa: "ਖੋਜ ਲਈ ਸਵਾਲ" },
];

const CONNECTION_GROUPS: { id: string; en: string; pa: string; kinds: KhojiKind[] }[] = [
  { id: "events", en: "Related events", pa: "ਸਬੰਧਤ ਘਟਨਾਵਾਂ", kinds: ["event"] },
  { id: "journeys", en: "Related journeys", pa: "ਸਬੰਧਤ ਯਾਤਰਾਵਾਂ", kinds: ["journey"] },
  { id: "places", en: "Places and sites", pa: "ਅਸਥਾਨ ਅਤੇ ਗੁਰਦੁਆਰੇ", kinds: ["place", "site"] },
  { id: "people", en: "People connected", pa: "ਸਬੰਧਤ ਸ਼ਖ਼ਸੀਅਤਾਂ", kinds: ["person"] },
  { id: "texts", en: "Gurbani and texts", pa: "ਗੁਰਬਾਣੀ ਅਤੇ ਗ੍ਰੰਥ", kinds: ["bani", "manuscript", "idea", "tradition"] },
  { id: "world", en: "Wider world", pa: "ਉਸ ਸਮੇਂ ਦਾ ਸੰਸਾਰ", kinds: ["world"] },
];

type DocPayload = { levels: KhojiLevels | null; markdown: string | null };
const docCache = new Map<string, Promise<DocPayload | null>>();
const articleCache = new Map<string, Promise<ArticleRecord | null>>();

function useDocumentText(docId: string | null, founder: boolean) {
  const [state, setState] = useState<{ key: string; data: DocPayload | null; ready: boolean }>({ key: "", data: null, ready: false });
  const key = docId ? `${founder ? "all" : "public"}:${docId}` : "";
  useEffect(() => {
    if (!docId) return;
    let live = true;
    const load = docCache.get(key) ?? (async () => {
      const res = await fetch(
        founder ? `/api/khoji/research/text?id=${encodeURIComponent(docId)}` : `/api/khoji/levels?id=${encodeURIComponent(docId)}`,
        founder ? { headers: await getFreshAuthHeaders(), cache: "no-store" } : undefined
      );
      if (!res.ok) return null;
      const body = await res.json();
      return {
        levels: (body.levels as KhojiLevels | undefined) ?? null,
        markdown: typeof body.markdown === "string" ? body.markdown : null,
      };
    })().catch(() => null);
    docCache.set(key, load);
    void load.then((data) => {
      if (!data) docCache.delete(key);
      if (live) setState({ key, data, ready: true });
    });
    return () => { live = false; };
  }, [docId, founder, key]);
  return !docId ? { levels: null, markdown: null, ready: true } : state.key === key ? { levels: state.data?.levels ?? null, markdown: state.data?.markdown ?? null, ready: state.ready } : { levels: null, markdown: null, ready: false };
}

function useFullArticle(slug: string | null) {
  const [state, setState] = useState<{ slug: string; article: ArticleRecord | null; ready: boolean }>({ slug: "", article: null, ready: false });
  useEffect(() => {
    if (!slug) return;
    let live = true;
    const controller = new AbortController();
    const load = articleCache.get(slug) ?? story(slug, controller.signal).catch(() => null);
    articleCache.set(slug, load);
    void load.then((article) => {
      if (!article) articleCache.delete(slug);
      if (live) setState({ slug, article, ready: true });
    });
    return () => { live = false; controller.abort(); };
  }, [slug]);
  return !slug ? { article: null, ready: true } : state.slug === slug ? state : { article: null, ready: false };
}

export const forgetLevels = () => {
  docCache.clear();
  articleCache.clear();
};

const join = (other: KhojiRecord, l: KhojiLink, self: KhojiRecord) => (l.from === self.id ? [self.title, l.label, other.title] : [other.title, l.label, self.title]);

function WeighEvidence({ record, library }: { record: KhojiRecord; library: KhojiLibrary }) {
  const items = useMemo(() => {
    const flat = neighboursOf(library, record.id).flatMap((n) => n.links.map((l) => ({ l, words: join(n.record, l, record) })));
    const groupOf = (c: string) => (c === "documented" ? "documented" : c === "disputed" ? "disputed" : ["literary", "tradition", "commemorative", "symbolic"].includes(c) ? "tradition" : "");
    return flat.map((x) => ({ ...x, group: groupOf(x.l.cls) })).filter((x) => x.group).sort((a, b) => Number(Boolean(b.l.cite || b.l.note)) - Number(Boolean(a.l.cite || a.l.note))).slice(0, 5);
  }, [library, record]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const item = items[index];
  if (!item) return null;
  const options = [["documented", "Documented in the sources"], ["tradition", "Held in tradition or early accounts"], ["disputed", "Accounts differ"]];
  return (
    <details className="kj-weigh-wrap">
      <summary>Check the evidence behind these connections</summary>
      <div className="kj-weigh">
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
    </details>
  );
}

function SourceList({ sources }: { sources: KhojiSource[] }) {
  return (
    <ul className="kj-sources">
      {sources.map((s) => {
        const safeUrl = sanitizeSafeExternalUrl(s.url);
        return (
          <li key={s.id}>
            <strong>{safeUrl ? <a href={safeUrl} target="_blank" rel="noopener noreferrer">{s.title}<ArrowUpRight size={13} aria-hidden /></a> : s.title}</strong>
            {(s.creator || s.locator) && <span>{[s.creator, s.locator?.replace(/[*`]/g, "")].filter(Boolean).join(" · ")}</span>}
            {s.establishes && <span>Supports: {s.establishes.replace(/[*`]/g, "")}</span>}
            {s.limits && <span>Limits: {s.limits.replace(/[*`]/g, "")}</span>}
          </li>
        );
      })}
    </ul>
  );
}

function ArticleReadingBody({
  article,
  candidates,
  activeSlug,
  onPickSlug,
  loading,
  pa,
}: {
  article: ArticleRecord | null;
  candidates: KhojiArticleRef[];
  activeSlug: string | null;
  onPickSlug: (slug: string) => void;
  loading: boolean;
  pa: boolean;
}) {
  if (!candidates.length) return null;
  return (
    <section className="kj-full-article" aria-label={pa ? "ਪੂਰਾ ਖੋਜ ਲੇਖ" : "Complete research article"}>
      {candidates.length > 1 && (
        <div className="kj-article-switch" role="tablist" aria-label="Connected articles">
          {candidates.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={c.slug === activeSlug}
              onClick={() => onPickSlug(c.slug)}
            >
              <BookOpen size={14} aria-hidden />
              <span>{c.title}</span>
            </button>
          ))}
        </div>
      )}
      {loading && !article ? (
        <p className="kj-quiet" role="status">{pa ? "ਪੂਰਾ ਲੇਖ ਖੁੱਲ੍ਹ ਰਿਹਾ ਹੈ…" : "Opening the complete article…"}</p>
      ) : article ? (
        <div className="kj-article-card">
          <div className="kj-article-head">
            <div className="kj-article-meta">
              <ArticleLabel article={article} />
              {article.publication_mode === "excerpt" && <span className="kj-tag">Selected excerpts</span>}
              {article.publication_mode === "reference" && <span className="kj-tag">Reference only</span>}
            </div>
            <h3>{article.title}</h3>
            {article.summary_short && <p className="kj-lead">{article.summary_short}</p>}
            <p className="kj-quiet">
              {article.author_name ? `By ${article.author_name}` : ""}
              {article.category ? `${article.author_name ? " · " : ""}${article.category}` : ""}
            </p>
            <div className="kj-article-links">
              <Link className="kj-link" href={`/sikhstacks/${encodeURIComponent(article.slug)}`}>
                {pa ? "ਪੂਰਾ ਲੇਖ ਪੰਨੇ ’ਤੇ ਪੜ੍ਹੋ" : "Open full article page"}
                <ArrowUpRight size={15} aria-hidden />
              </Link>
            </div>
          </div>
          {article.reader_note && (
            <p className="kj-note-box" role="note">{article.reader_note}</p>
          )}
          {article.content_markdown.trim() ? (
            <div className="kj-article-prose">
              <ArticleMarkdownRenderer content={article.content_markdown} contents={article.publication_mode === "full"} />
            </div>
          ) : (
            <p className="kj-quiet">Only the reference and source list are published for this article.</p>
          )}
          {(article.citations ?? []).length > 0 && (
            <div className="kj-article-cites">
              <h4>{pa ? "ਲੇਖ ਦੇ ਹਵਾਲੇ" : "References cited in this article"}</h4>
              <ol className="kj-cites">
                {article.citations!.map((c) => {
                  const safeUrl = sanitizeSafeExternalUrl(c.url);
                  return (
                    <li key={c.id}>
                      {safeUrl ? (
                        <a href={safeUrl} target="_blank" rel="noopener noreferrer">
                          {formatCitationHarvard(c)}
                          <ArrowUpRight size={13} aria-hidden />
                        </a>
                      ) : (
                        formatCitationHarvard(c)
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}

function GuruNanakChronologyView({
  library,
  documents,
  research,
  pa,
  onSelect,
  onOpenArticle,
}: {
  library: KhojiLibrary;
  documents: string[];
  research: KhojiResearch | null;
  pa: boolean;
  onSelect: (id: string) => void;
  onOpenArticle: (recordId: string) => void;
}) {
  const availableDocIds = useMemo(
    () => (research ? research.documents.map((d) => d.id) : documents),
    [research, documents]
  );
  const stages = useMemo(
    () => GURU_NANAK_CHRONOLOGY.map((stage) => resolveStageMatches(stage, library, library.articles ?? [], availableDocIds)),
    [library, availableDocIds]
  );

  return (
    <section className="kj-chronology" aria-label={pa ? "ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ ਦਾ ਜੀਵਨ-ਕ੍ਰਮ" : "Chronological reading guide: Sri Guru Nanak Dev Ji"}>
      <div className="kj-chronology-intro">
        <p className="kj-lead">
          {pa
            ? "੧੪੬੯ ਤੋਂ ੧੫੩੯ ਤੱਕ ਸ੍ਰੀ ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ ਦੇ ਜੀਵਨ ਨੂੰ ਸਮੇਂ ਦੇ ਕ੍ਰਮ ਵਿੱਚ ਪੜ੍ਹੋ। ਹਰ ਅਧਿਆਇ ਉਪਲਬਧ ਪੂਰੇ ਖੋਜ ਲੇਖਾਂ, ਅਸਥਾਨਾਂ, ਸ਼ਖ਼ਸੀਅਤਾਂ ਅਤੇ ਯਾਤਰਾਵਾਂ ਨਾਲ ਜੁੜਿਆ ਹੋਇਆ ਹੈ।"
            : "Read the life of Sri Guru Nanak Dev Ji in chronological order from 1469 to 1539 CE. Each chapter links directly to available full research articles, events, places, people and journeys—and clearly marks where original research is still missing."}
        </p>
        <nav className="kj-stage-jumps" aria-label="Chapters">
          {stages.map(({ stage }) => (
            <a key={stage.id} href={`#${stage.id}`}>
              <span>{stage.order}</span>
              <small>{stage.period}</small>
            </a>
          ))}
        </nav>
      </div>

      <ol className="kj-chapters">
        {stages.map(({ stage, records, articles, draftDocIds }) => {
          const primaryArticle = articles[0] ?? null;
          const primaryRecord = records[0] ?? null;
          const linkedPeople = records.filter((r) => r.kind === "person");
          const linkedPlaces = records.filter((r) => r.kind === "place" || r.kind === "site");
          const linkedEvents = records.filter((r) => r.kind === "event" || r.kind === "journey" || r.kind === "bani");
          const linkedWorldCount = records.filter((r) => r.kind === "world").length;
          return (
            <li key={stage.id} id={stage.id} className="kj-chapter">
              <div className="kj-chapter-head">
                <span className="kj-chapter-num">{stage.order}</span>
                <div>
                  <p className="kj-chapter-period">{pa ? stage.periodPa : stage.period}</p>
                  <h3>{pa ? stage.titlePa : stage.title}</h3>
                </div>
              </div>
              <p className="kj-chapter-summary">{stage.summary}</p>
              {stage.caution && <p className="kj-chapter-caution">{stage.caution}</p>}

              {primaryArticle ? (
                <div className="kj-chapter-actions">
                  <Link className="kj-primary kj-btn-sm" href={`/sikhstacks/${encodeURIComponent(primaryArticle.slug)}`}>
                    <BookOpen size={15} aria-hidden />
                    {pa ? "ਪੂਰਾ ਲੇਖ ਪੜ੍ਹੋ" : `Read full article: ${primaryArticle.title}`}
                  </Link>
                  {primaryRecord && (
                    <button type="button" className="kj-tool kj-btn-sm" onClick={() => onOpenArticle(primaryRecord.id)}>
                      Read in Khoji
                    </button>
                  )}
                </div>
              ) : draftDocIds.length > 0 && research ? (
                <div className="kj-chapter-actions">
                  {primaryRecord && (
                    <button type="button" className="kj-primary kj-btn-sm" onClick={() => onOpenArticle(primaryRecord.id)}>
                      <BookOpen size={15} aria-hidden />
                      Read draft dossier (Founder)
                    </button>
                  )}
                  <Link className="kj-tool kj-btn-sm" href="/admin?tab=research">
                    Manage in Admin
                    <ArrowUpRight size={14} aria-hidden />
                  </Link>
                </div>
              ) : null}

              {articles.length > 1 && (
                <ul className="kj-article-list">
                  {articles.slice(1).map((a) => (
                    <li key={a.id}>
                      <Link href={`/sikhstacks/${encodeURIComponent(a.slug)}`}>
                        <BookOpen size={13} aria-hidden />
                        <span>{a.title}</span>
                        <ArrowUpRight size={13} aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}

              {stage.missingResearch && !primaryArticle && draftDocIds.length === 0 && (
                <div className="kj-missing-box" role="note">
                  <strong>Missing research · {stage.missingResearch.batch}: {stage.missingResearch.title}</strong>
                  <p>{stage.missingResearch.detail}</p>
                </div>
              )}

              {(linkedEvents.length > 0 || linkedPlaces.length > 0 || linkedPeople.length > 0 || linkedWorldCount > 0) && (
                <div className="kj-chapter-links">
                  {linkedEvents.length > 0 && (
                    <div className="kj-chip-row">
                      {linkedEvents.map((r) => (
                        <button key={r.id} type="button" className={`kj-chip kj-k-${r.kind}`} onClick={() => onSelect(r.id)}>
                          <KindIcon kind={r.kind} size={13} />
                          {(pa && r.titlePa) || r.title}
                        </button>
                      ))}
                    </div>
                  )}
                  {linkedPlaces.length > 0 && (
                    <div className="kj-chip-row">
                      {linkedPlaces.map((r) => (
                        <button key={r.id} type="button" className={`kj-chip kj-k-${r.kind}`} onClick={() => onSelect(r.id)}>
                          <KindIcon kind={r.kind} size={13} />
                          {(pa && r.titlePa) || r.title}
                        </button>
                      ))}
                    </div>
                  )}
                  {linkedPeople.length > 0 && (
                    <div className="kj-chip-row">
                      {linkedPeople.map((r) => (
                        <button key={r.id} type="button" className={`kj-chip kj-k-${r.kind}`} onClick={() => onSelect(r.id)}>
                          <KindIcon kind={r.kind} size={13} />
                          {(pa && r.titlePa) || r.title}
                        </button>
                      ))}
                    </div>
                  )}
                  {linkedWorldCount > 0 && (
                    <p className="kj-quiet">
                      {linkedWorldCount} contemporary world {linkedWorldCount === 1 ? "event" : "events"} linked in this period.
                    </p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function KhojiReader({
  editable = false,
  record,
  library,
  research,
  documents,
  onSelect,
  onShow,
  onClose,
  saved,
  onSave,
  read,
  onRead,
  pa,
  headingId,
  expanded = false,
  onToggleExpand,
}: {
  editable?: boolean;
  record: KhojiRecord;
  library: KhojiLibrary;
  research: KhojiResearch | null;
  documents: string[];
  onSelect: (id: string) => void;
  onShow: (view: "connections" | "map", id: string) => void;
  onClose?: () => void;
  saved: boolean;
  onSave?: () => void;
  read: boolean;
  onRead?: () => void;
  pa: boolean;
  headingId: string;
  expanded?: boolean;
  onToggleExpand?: () => void;
}) {
  const top = useRef<HTMLDivElement>(null);
  const layers = [record, ...(record.research ?? [])];
  const main = layers.find((r) => r.docRole === "main" && r.docId) ?? layers.find((r) => r.docId);
  const docId = main?.docId && (research ? research.documents.some((d) => d.id === main.docId) : documents.includes(main.docId)) ? main.docId : null;
  const { levels, markdown, ready: docReady } = useDocumentText(docId, Boolean(research));

  const linkedArticles = useMemo(
    () => articlesForRecord(record, library.articles ?? []),
    [record, library.articles]
  );
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  useEffect(() => {
    setActiveSlug(linkedArticles[0]?.slug ?? null);
  }, [record.id, linkedArticles]);
  const { article: fullArticle, ready: articleReady } = useFullArticle(activeSlug);

  const near = useMemo(() => neighboursOf(library, record.id), [library, record.id]);
  const notes = layers.filter((r) => r.note);
  const why = layers.filter((r) => r.why);
  const sure = dateCertainty(record);
  const sameYears = useMemo(
    () =>
      record.yearStart == null
        ? []
        : library.records
            .filter(
              (r) =>
                r.id !== record.id &&
                ["event", "world"].includes(r.kind) &&
                spans(r, record.yearStart! - 3, (record.yearEnd && record.yearEnd - record.yearStart! < 40 ? record.yearEnd : record.yearStart!) + 3) &&
                !near.some((n) => n.record.id === r.id)
            )
            .slice(0, 6),
    [library, record, near]
  );

  const sequence = useMemo(() => chronologicalSequence(library), [library]);
  const seqIdx = sequence.findIndex((r) => r.id === record.id);
  const prevRecord = seqIdx > 0 ? sequence[seqIdx - 1] : null;
  const nextRecord = seqIdx >= 0 && seqIdx + 1 < sequence.length ? sequence[seqIdx + 1] : null;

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
  const corrections = research
    ? research.corrections.filter((c) => c.status === "open" && c.docId && docIds.has(c.docId) && (docId === c.docId || layers.some((r) => r.blockers?.includes(c.id))))
    : [];

  const isNanak = record.id === KHOJI_CENTRE;
  const mapped = record.lat != null;
  const hasFullText = Boolean(fullArticle) || Boolean(research && markdown) || Boolean(levels && Object.values(levels).some(Boolean));
  const missingStage = useMemo(
    () =>
      GURU_NANAK_CHRONOLOGY.find(
        (s) => s.missingResearch && s.recordIds.includes(record.id)
      )?.missingResearch ?? null,
    [record.id]
  );

  return (
    <article className={`kj-reader${expanded ? " kj-reader-expanded" : ""}`} aria-labelledby={headingId}>
      <div ref={top} className="kj-readhead" {...(editable ? entry("khoji", record.id) : {})}>
        <div className="kj-readtools">
          <span className={`kj-kind kj-k-${record.kind}`}>
            <KindIcon kind={record.kind} size={15} />
            {pa ? KIND_META[record.kind].pa : KIND_META[record.kind].en}
          </span>
          {onToggleExpand && (
            <button
              type="button"
              className="kj-icon"
              aria-pressed={expanded}
              onClick={onToggleExpand}
              aria-label={expanded ? "Return to split view" : "Expand reading view"}
              title={expanded ? "Split view" : "Expand reading view"}
            >
              {expanded ? <Minimize2 size={17} aria-hidden /> : <Maximize2 size={17} aria-hidden />}
            </button>
          )}
          {onSave && (
            <button
              type="button"
              className="kj-icon"
              aria-pressed={saved}
              onClick={onSave}
              aria-label={saved ? `Remove ${record.title} from Saved` : `Save ${record.title}`}
            >
              {saved ? <BookmarkCheck size={18} aria-hidden /> : <Bookmark size={18} aria-hidden />}
            </button>
          )}
          {onClose && (
            <button type="button" className="kj-icon" onClick={onClose} aria-label="Close">
              <X size={18} aria-hidden />
            </button>
          )}
        </div>
        <h2 id={headingId} tabIndex={-1}><Name text={record.title} /></h2>
        {record.titlePa && <p lang="pa" className="kj-gurmukhi kj-titlepa">{record.titlePa}</p>}
        <p className="kj-facts">
          {record.period && <span>{record.period}</span>}
          {record.region && <span>{record.region}</span>}
        </p>
        <div className="kj-tags">
          <EvidenceTag evidence={record.evidence} pa={pa} />
          {record.yearStart != null && sure !== "stated" && <span className="kj-tag">{DATE_CERTAINTY_LABEL[sure]}</span>}
          {(record.relation ?? []).map((k) => RELATION_META[k] && (
            <span key={k} className="kj-tag" title={RELATION_META[k].blurb}>{RELATION_META[k].label}</span>
          ))}
          {research && layers.filter((r) => r.status !== "published").map((r) => (
            <span key={r.id} className={`kj-status kj-s-${r.status}`}>{STATUS_LABEL[r.status]}</span>
          ))}
        </div>
        {!isNanak && (
          <div className="kj-quick-actions">
            <button type="button" className="kj-tool kj-btn-sm" onClick={() => onShow("connections", record.id)}>
              <Network size={14} aria-hidden />Connections
            </button>
            {mapped && (
              <button type="button" className="kj-tool kj-btn-sm" onClick={() => onShow("map", record.id)}>
                <MapIcon size={14} aria-hidden />Map
              </button>
            )}
            {record.ang && (
              <Link className="kj-tool kj-btn-sm" href={angHref(record.ang)}>
                Ang {record.ang}
              </Link>
            )}
          </div>
        )}
      </div>

      <div className="kj-level">
        {record.image && (
          <figure>
            <a href={record.image.page} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={record.image.src} alt={record.image.alt} loading="lazy" />
            </a>
            <figcaption>{record.image.credit}. {record.image.licence}.</figcaption>
          </figure>
        )}

        {/* Sri Guru Nanak Dev Ji: coherent chronological 1469–1539 reading guide */}
        {isNanak ? (
          <GuruNanakChronologyView
            library={library}
            documents={documents}
            research={research}
            pa={pa}
            onSelect={onSelect}
            onOpenArticle={onSelect}
          />
        ) : (
          <>
            {/* 1. Complete published Founder article(s), rendered directly in full */}
            <ArticleReadingBody
              article={fullArticle}
              candidates={linkedArticles}
              activeSlug={activeSlug}
              onPickSlug={setActiveSlug}
              loading={Boolean(activeSlug && !articleReady)}
              pa={pa}
            />

            {/* 2. Complete Founder draft dossier (Founder only) */}
            {!fullArticle && research && docId && (
              <section className="kj-dossier-view" aria-label="Full research dossier (Founder)">
                <div className="kj-dossier-bar">
                  <span>Full research dossier (Founder view)</span>
                  <Link className="kj-link" href="/admin?tab=research">
                    Edit or publish in Admin
                    <ArrowUpRight size={14} aria-hidden />
                  </Link>
                </div>
                {!docReady ? (
                  <p className="kj-quiet" role="status">Opening the full research text…</p>
                ) : markdown ? (
                  <div className="kj-article-prose">
                    <ArticleMarkdownRenderer content={markdown} contents />
                  </div>
                ) : null}
              </section>
            )}

            {/* 3. Published Khoji document narrative sections */}
            {!fullArticle && !research && docId && (
              <section className="kj-dossier-view" aria-label="Historical narrative">
                {!docReady ? (
                  <p className="kj-quiet" role="status">Opening the historical narrative…</p>
                ) : levels ? (
                  NARRATIVE_SECTIONS.filter((s) => Boolean(levels[s.n])).map((s) => (
                    <div key={s.n} className="kj-narrative-section">
                      <h3>{pa ? s.pa : s.en}</h3>
                      <Markdown text={levels[s.n]!} />
                    </div>
                  ))
                ) : null}
              </section>
            )}

            {/* 4. Historical context when no full narrative is published yet */}
            {!fullArticle && (!docId || (!research && docReady && !levels)) && (
              <section className="kj-context-block">
                <p className="kj-lead">{record.summary}</p>
                {(record.research ?? []).map((r) => (
                  <div key={r.id} className="kj-extra">
                    {research && <p className="kj-quiet">From the research collection, {STATUS_LABEL[r.status].toLowerCase()}</p>}
                    <p>{r.summary}</p>
                  </div>
                ))}
                {missingStage ? (
                  <div className="kj-missing-box" role="note">
                    <strong>Missing research · {missingStage.batch}: {missingStage.title}</strong>
                    <p>{missingStage.detail}</p>
                  </div>
                ) : !hasFullText && (
                  <p className="kj-quiet kj-unwritten">
                    {pa
                      ? "ਇਸ ਇੰਦਰਾਜ਼ ਲਈ ਪੂਰਾ ਖੋਜ ਲੇਖ ਅਜੇ ਪ੍ਰਕਾਸ਼ਿਤ ਨਹੀਂ ਹੋਇਆ।"
                      : "A complete research article has not yet been published for this entry."}
                  </p>
                )}
              </section>
            )}
          </>
        )}

        {/* Historiographical context & differences */}
        {!isNanak && (why.length > 0 || notes.length > 0 || near.flatMap((n) => n.links).some((l) => l.note) || record.aka?.length || record.modern || record.coordNote) && (
          <section className="kj-historiography">
            <h3>{pa ? "ਇਤਿਹਾਸਕ ਪ੍ਰਸੰਗ ਅਤੇ ਮਤਭੇਦ" : "Historical context and uncertainties"}</h3>
            {why.map((r) => <p key={r.id}>{r.why}</p>)}
            {notes.length > 0 && (
              <>
                <h4>{pa ? "ਕੀ ਅਨਿਸ਼ਚਿਤ ਹੈ" : "What is uncertain"}</h4>
                {notes.map((r) => <p key={r.id}>{r.note}</p>)}
              </>
            )}
            {near.flatMap((n) => n.links).filter((l) => l.note).length > 0 && (
              <>
                <h4>{pa ? "ਜਿੱਥੇ ਬਿਰਤਾਂਤ ਵੱਖਰੇ ਹਨ" : "Where accounts differ"}</h4>
                {near.flatMap((n) => n.links.filter((l) => l.note).map((l) => (
                  <p key={l.id}><strong>{n.record.title}.</strong> {l.note}</p>
                )))}
              </>
            )}
            {record.aka && record.aka.length > 0 && <p><strong>Other names:</strong> {record.aka.join(" · ")}</p>}
            {record.modern && record.modern !== record.title && <p>Known today as {record.modern}.</p>}
            {record.coordNote && <p className="kj-quiet">{record.coordNote}.</p>}
          </section>
        )}

        {!isNanak && record.href && !(record.ang && record.href === angHref(record.ang)) && !record.href.startsWith("/sources") && (
          <p><Link className="kj-link" href={record.href}>{record.hrefLabel || "Read more on LearnSikhi"}<ArrowRight size={15} aria-hidden /></Link></p>
        )}

        {/* Natural connections grouped by kind */}
        {!isNanak && near.length > 0 && (
          <section className="kj-connections">
            <h3>{pa ? "ਜੁੜੇ ਹੋਏ ਅਸਥਾਨ, ਸ਼ਖ਼ਸੀਅਤਾਂ ਤੇ ਘਟਨਾਵਾਂ" : "Connected events, places and people"}</h3>
            {CONNECTION_GROUPS.map((group) => {
              const items = near.filter((n) => group.kinds.includes(n.record.kind));
              if (!items.length) return null;
              return (
                <div key={group.id} className="kj-conn-group">
                  <h4>{pa ? group.pa : group.en}</h4>
                  <ul className="kj-story">
                    {items.slice(0, 12).map((n) => (
                      <li key={n.record.id}>
                        <button type="button" onClick={() => onSelect(n.record.id)}>
                          <span className={`kj-dot kj-k-${n.record.kind}`}><KindIcon kind={n.record.kind} size={15} /></span>
                          <span>
                            <strong>{(pa && n.record.titlePa) || n.record.title}</strong>
                            <small>{[...new Set(n.links.map((l) => l.label))].join(" · ")}</small>
                          </span>
                          <EvidenceMark evidence={n.links[0].cls} size={13} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </section>
        )}

        {!isNanak && sameYears.length > 0 && (
          <section className="kj-same-years">
            <h3>{pa ? "ਉਸੇ ਸਮੇਂ ਦੇ ਆਸ-ਪਾਸ" : "Around the same years"}</h3>
            <p className="kj-quiet">Listed by date only. No historical influence is claimed.</p>
            <ul className="kj-plain">
              {sameYears.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => onSelect(r.id)}>
                    <span>{(pa && r.titlePa) || r.title}</span>
                    <small>{r.period}</small>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Clickable references inline inside the reader */}
        {((record.citations ?? []).length > 0 || sources.length > 0 || near.some((n) => n.links.some((l) => l.cite))) && (
          <section className="kj-refs">
            <h3>{pa ? "ਹਵਾਲੇ" : "References"}</h3>
            {(record.citations ?? []).length > 0 && (
              <ul className="kj-cites">
                {record.citations!.map((c, i) => {
                  const safeUrl = sanitizeSafeExternalUrl(c.url);
                  return (
                    <li key={i}>
                      {c.kind && <small>{c.kind === "primary" ? "Primary" : "Secondary"}</small>}
                      {safeUrl ? (
                        <a href={safeUrl} target="_blank" rel="noopener noreferrer">
                          {c.text}<ArrowUpRight size={13} aria-hidden />
                        </a>
                      ) : c.text}
                    </li>
                  );
                })}
              </ul>
            )}
            {near.some((n) => n.links.some((l) => l.cite)) && (
              <>
                <h4>References for connected entries</h4>
                <ul className="kj-cites">
                  {near.flatMap((n) => n.links.filter((l) => l.cite).map((l) => (
                    <li key={l.id}><small>{n.record.title}</small>{l.cite}</li>
                  )))}
                </ul>
              </>
            )}
            {sources.length > 0 && <SourceList sources={sources} />}
            <p className="kj-quiet">{EVIDENCE_META[record.evidence].en}: {EVIDENCE_META[record.evidence].blurb}</p>
          </section>
        )}

        {/* Founder editorial detail */}
        {research && corrections.length > 0 && (
          <section className="kj-refs">
            <h3>Open corrections</h3>
            <ul className="kj-corrections">
              {corrections.map((c) => (
                <li key={c.id}>
                  <strong>{c.id}</strong> <span className={`kj-sev kj-sev-${c.severity}`}>{c.severity}</span>
                  <Markdown text={c.correction} />
                  {c.check && <p>{c.check}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}
        {research && claims.length > 0 && (
          <details className="kj-weigh-wrap">
            <summary>Claims and assessments ({claims.length})</summary>
            <ul className="kj-claims">
              {claims.map((c) => (
                <li key={c.id}>
                  <small>{c.id}{c.classification ? ` · ${c.classification}` : ""}</small>
                  <Markdown text={c.claim} />
                  {c.assessment && <div className="kj-assess"><Markdown text={c.assessment} /></div>}
                </li>
              ))}
            </ul>
          </details>
        )}

        {!isNanak && <WeighEvidence key={record.id} record={record} library={library} />}
      </div>

      <div className="kj-readfoot">
        {!isNanak && (prevRecord || nextRecord) ? (
          <div className="kj-seq-nav">
            {prevRecord ? (
              <button type="button" className="kj-tool kj-btn-sm" onClick={() => onSelect(prevRecord.id)}>
                <ArrowLeft size={15} aria-hidden />
                <span>{prevRecord.period || prevRecord.yearStart}</span>
              </button>
            ) : <span />}
            {nextRecord ? (
              <button type="button" className="kj-tool kj-btn-sm" onClick={() => onSelect(nextRecord.id)}>
                <span>{nextRecord.period || nextRecord.yearStart}</span>
                <ArrowRight size={15} aria-hidden />
              </button>
            ) : null}
          </div>
        ) : (
          <button type="button" className="kj-tool kj-btn-sm" onClick={() => onShow("connections", record.id)}>
            <Network size={15} aria-hidden />
            {pa ? "ਗਿਆਨ ਜਾਲ" : "View connections"}
          </button>
        )}
        {onRead && (
          <button type="button" className="kj-primary kj-btn-sm" aria-pressed={read} onClick={onRead}>
            <Check size={15} aria-hidden />
            {read ? (pa ? "ਪੜ੍ਹ ਲਿਆ" : "Explored") : (pa ? "ਪੜ੍ਹਿਆ ਨਿਸ਼ਾਨਬੱਧ ਕਰੋ" : "Mark as explored")}
          </button>
        )}
      </div>
    </article>
  );
}
