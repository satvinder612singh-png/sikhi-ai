"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import {
  GUEST, dismissGuestProgress, loadProgress, migratableGuestSteps, migrateGuestProgress, saveProgress, type ProgressMap,
} from "@/lib/learn-progress";

type Source = { title: string; url: string };
type Quote = { text: string; reference: string; sourceTitle: string };
export type PublicItem = {
  id: string; kind: string; category: string; difficulty: string; language: string;
  question?: string; options?: string[]; correctIndex?: number; front?: string; back?: string;
  title?: string; body?: string; explanation?: string; sources: Source[]; gurbaniQuotes?: Quote[];
  perspectives?: { view: string }[];
};
type Pathway = { id: string; title: string; description: string; difficulty: string; language?: string; steps: string[] };
type Tab = "quiz" | "flashcards" | "lessons" | "pathways";
const KIND_LABEL: Record<string, string> = { quiz: "question", daily: "question", flashcard: "card", lesson: "lesson", faq: "question and answer", timeline: "history" };
const LEVELS = ["beginner", "intermediate", "advanced"] as const;

// One fetch per visit: switching pages and coming back reuses it.
let catalogue: Promise<{ items: PublicItem[]; pathways: Pathway[] }> | null = null;
function loadCatalogue() {
  catalogue ??= fetch("/api/learning")
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error("unavailable"))))
    .catch((e) => { catalogue = null; throw e; });
  return catalogue;
}

const btn = "rounded-lg border px-3 py-2 text-sm transition-colors hover:bg-[var(--card-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50";
const card = { borderColor: "var(--card-border)", background: "var(--card-bg)" } as const;

function Sources({ item }: { item: PublicItem }) {
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer">Sources</summary>
      <ul className="mt-1 list-disc pl-5">
        {item.sources.map((s) => <li key={s.url}><a className="underline" href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></li>)}
      </ul>
      {item.perspectives?.map((p, n) => <p key={n} className="mt-1">Note: {p.view}</p>)}
    </details>
  );
}

function Quotes({ item }: { item: PublicItem }) {
  if (!item.gurbaniQuotes?.length) return null;
  return (
    <div className="mt-2 space-y-1">
      {item.gurbaniQuotes.map((q, n) => (
        <blockquote key={n} className="border-l-2 pl-3" style={{ borderColor: "var(--accent-primary)" }}>
          <p lang="pa" className="text-lg">{q.text}</p>
          <footer className="text-xs">{q.reference} · {q.sourceTitle}</footer>
        </blockquote>
      ))}
    </div>
  );
}

function Quiz({ items }: { items: PublicItem[] }) {
  const pool = useMemo(() => items.filter((i) => i.kind === "quiz" || i.kind === "daily"), [items]);
  const [order, setOrder] = useState<PublicItem[]>([]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  useEffect(() => { setOrder([...pool].sort(() => Math.random() - 0.5).slice(0, 10)); }, [pool]);
  if (pool.length === 0) return <p>No quiz questions are published yet.</p>;
  const cur = order[idx];
  if (!cur) return (
    <div role="status">
      <p className="text-lg font-semibold">Finished: {score} of {order.length}</p>
      <button className={`${btn} mt-3`} onClick={() => { setOrder([...pool].sort(() => Math.random() - 0.5).slice(0, 10)); setIdx(0); setScore(0); setPicked(null); }}>Play again</button>
    </div>
  );
  const answered = picked !== null;
  return (
    <div data-record={cur.id}>
      <p className="text-xs">Question {idx + 1} of {order.length} · {cur.category}</p>
      <h2 className="mt-1 text-lg font-semibold">{cur.question}</h2>
      <ul className="mt-3 space-y-2">
        {cur.options?.map((o, n) => {
          const right = n === cur.correctIndex;
          return (
            <li key={n}>
              <button disabled={answered} onClick={() => { setPicked(n); if (right) setScore((s) => s + 1); }} className={`${btn} w-full text-left`}
                style={answered && right ? { background: "rgba(22,101,52,0.15)" } : answered && picked === n ? { background: "rgba(185,28,28,0.12)" } : undefined}>
                {o}{answered && right ? " ✓ correct" : answered && picked === n ? " ✗" : ""}
              </button>
            </li>
          );
        })}
      </ul>
      {answered && (
        <div role="status" className="mt-3 rounded-xl border p-3 text-sm" style={card}>
          <p>{cur.explanation}</p>
          <Quotes item={cur} />
          <Sources item={cur} />
          <button className={`${btn} mt-3`} onClick={() => { setIdx(idx + 1); setPicked(null); }}>{idx + 1 === order.length ? "See result" : "Next question"}</button>
        </div>
      )}
    </div>
  );
}

function Flashcards({ items }: { items: PublicItem[] }) {
  const cards = useMemo(() => items.filter((i) => i.kind === "flashcard"), [items]);
  const [i, setI] = useState(0);
  const [flip, setFlip] = useState(false);
  if (cards.length === 0) return <p>No flashcards are published yet.</p>;
  const c = cards[i % cards.length]!;
  const go = (d: number) => { setI((i + d + cards.length) % cards.length); setFlip(false); };
  return (
    <div data-record={c.id}>
      <p className="text-xs">Card {(i % cards.length) + 1} of {cards.length} · {c.category}</p>
      <button onClick={() => setFlip(!flip)} aria-label={flip ? "Show front" : "Show answer"} className="mt-2 flex min-h-40 w-full items-center justify-center rounded-2xl border p-6 text-center text-xl transition-transform duration-300" style={card}>
        <span lang={c.language}>{flip ? c.back : c.front}</span>
      </button>
      {flip && <Quotes item={c} />}
      <div className="mt-3 flex gap-2"><button className={btn} onClick={() => go(-1)}>Previous</button><button className={btn} onClick={() => go(1)}>Next</button></div>
      <Sources item={c} />
    </div>
  );
}

function Lessons({ items }: { items: PublicItem[] }) {
  const lessons = items.filter((i) => ["lesson", "faq", "timeline"].includes(i.kind));
  if (lessons.length === 0) return <p>No lessons are published yet.</p>;
  return (
    <div className="space-y-3">
      {lessons.map((l) => (
        <article key={l.id} data-record={l.id} className="rounded-2xl border p-4" style={card}>
          <h2 className="font-semibold">{l.title}</h2>
          <p className="text-xs">{l.kind} · {l.category} · {l.difficulty}</p>
          {(l.body ?? "").split(/\n\s*\n/).map((p, n) => <p key={n} className="mt-2">{p}</p>)}
          <Quotes item={l} />
          <Sources item={l} />
        </article>
      ))}
    </div>
  );
}

/** One pathway step, opened in place: the lesson, card or question itself. */
function StepView({ it }: { it: PublicItem }) {
  const [picked, setPicked] = useState<number | null>(null);
  if (it.kind === "quiz" || it.kind === "daily") {
    return (
      <div data-record={it.id}>
        <p className="font-medium" lang={it.language}>{it.question}</p>
        <ul className="mt-2 space-y-1">
          {it.options?.map((o, n) => (
            <li key={n}>
              <button disabled={picked !== null} onClick={() => setPicked(n)} className={`${btn} w-full text-left`} lang={it.language}
                style={picked !== null && n === it.correctIndex ? { background: "rgba(22,101,52,0.15)" } : picked === n ? { background: "rgba(185,28,28,0.12)" } : undefined}>
                {o}{picked !== null && n === it.correctIndex ? " ✓" : picked === n ? " ✗" : ""}
              </button>
            </li>
          ))}
        </ul>
        {picked !== null && <p className="mt-2" lang={it.language}>{it.explanation}</p>}
        <Quotes item={it} />
        <Sources item={it} />
      </div>
    );
  }
  if (it.kind === "flashcard") {
    return (
      <div data-record={it.id} lang={it.language}>
        <p className="font-medium">{it.front}</p>
        <p className="mt-1">{it.back}</p>
        <Quotes item={it} />
        <Sources item={it} />
      </div>
    );
  }
  return (
    <div data-record={it.id} lang={it.language}>
      {(it.body ?? "").split(/\n\s*\n/).map((para, n) => <p key={n} className="mt-2 first:mt-0">{para}</p>)}
      <Quotes item={it} />
      <Sources item={it} />
    </div>
  );
}

function Pathways({ items, pathways }: { items: PublicItem[]; pathways: Pathway[] }) {
  const { user, authReady } = useAuth();
  const identity = user?.id ?? GUEST;
  const [done, setDone] = useState<ProgressMap>({});
  const [offer, setOffer] = useState(0);
  // Reload whenever the identity changes (sign in, sign out, switch account).
  useEffect(() => {
    if (!authReady) return;
    setDone(loadProgress(identity));
    setOffer(migratableGuestSteps(identity).length);
  }, [identity, authReady]);
  const mark = (id: string) => {
    const n = { ...done, [id]: !done[id] };
    setDone(n);
    saveProgress(identity, n);
  };
  if (pathways.length === 0) return <p>No learning pathways are published yet.</p>;
  const byId = new Map(items.map((i) => [i.id, i]));
  return (
    <div className="space-y-4">
      {offer > 0 && (
        <div role="region" aria-label="Guest progress" className="rounded-xl border p-3 text-sm" style={card}>
          <p>You made progress on {offer} step{offer === 1 ? "" : "s"} before signing in. Add it to this account?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button className={btn} onClick={() => { migrateGuestProgress(identity, true); setDone(loadProgress(identity)); setOffer(0); }}>Add to my account</button>
            <button className={btn} onClick={() => { dismissGuestProgress(); setOffer(0); }}>No, discard it</button>
            <button className={btn} onClick={() => setOffer(0)}>Ask me later</button>
          </div>
        </div>
      )}
      {pathways.map((p) => {
        const finished = p.steps.filter((s) => done[`${p.id}:${s}`]).length;
        return (
          <section key={p.id} className="rounded-2xl border p-4" style={card} aria-labelledby={`p-${p.id}`}>
            <h2 id={`p-${p.id}`} className="font-semibold">{p.title}</h2>
            <p className="text-sm">{p.description}</p>
            <progress className="mt-2 w-full" max={p.steps.length} value={finished} aria-label={`${finished} of ${p.steps.length} steps done`} />
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              {p.steps.map((s) => {
                const it = byId.get(s);
                return it ? (
                  <li key={s} id={`step-${s}`}>
                    <div className="flex items-start gap-2">
                      <input type="checkbox" className="mt-1.5" aria-label={`Mark “${it.title ?? it.question ?? it.front}” done`} checked={Boolean(done[`${p.id}:${s}`])} onChange={() => mark(`${p.id}:${s}`)} />
                      <details className="min-w-0 flex-1">
                        <summary className="cursor-pointer py-1" lang={it.language}>{it.title ?? it.question ?? it.front} <span className="text-xs" style={{ color: "var(--theme-text-muted)" }}>· {KIND_LABEL[it.kind] ?? it.kind}</span></summary>
                        <div className="mb-3 mt-1 rounded-xl border p-3" style={card}><StepView it={it} /></div>
                      </details>
                    </div>
                  </li>
                ) : null;
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

export function LearnHub() {
  const [tab, setTab] = useState<Tab | null>(null);
  const [data, setData] = useState<{ items: PublicItem[]; pathways: Pathway[] } | null>(null);
  const [err, setErr] = useState(false);
  const [lang, setLang] = useState<"all" | "en" | "pa">("all");
  const [level, setLevel] = useState<string>("all");
  const [topic, setTopic] = useState<string>("all");
  useEffect(() => {
    let live = true;
    loadCatalogue().then((d) => { if (live) setData(d); }).catch(() => { if (live) setErr(true); });
    return () => { live = false; };
  }, []);
  const empty = Boolean(data && (data.items?.length ?? 0) === 0 && (data.pathways?.length ?? 0) === 0);
  const topics = useMemo(() => [...new Set((data?.items ?? []).map((i) => i.category))].sort(), [data]);
  const items = useMemo(() => (data?.items ?? []).filter((i) =>
    (lang === "all" || i.language === lang) && (level === "all" || i.difficulty === level) && (topic === "all" || i.category === topic)
  ), [data, lang, level, topic]);
  const pathways = useMemo(() => (data?.pathways ?? []).filter((p) =>
    (lang === "all" || !p.language || p.language === lang) && (level === "all" || p.difficulty === level)
  ), [data, lang, level]);
  const count = (k: Tab) => k === "pathways" ? pathways.length
    : k === "quiz" ? items.filter((i) => i.kind === "quiz" || i.kind === "daily").length
    : k === "flashcards" ? items.filter((i) => i.kind === "flashcard").length
    : items.filter((i) => ["lesson", "faq", "timeline"].includes(i.kind)).length;
  const tabs = ([["pathways", "Pathways"], ["lessons", "Lessons"], ["flashcards", "Flashcards"], ["quiz", "Quiz"]] as [Tab, string][])
    .filter(([k]) => k !== "pathways" || (data?.pathways.length ?? 0) > 0);
  const current: Tab = tab ?? tabs[0]?.[0] ?? "lessons";
  const select = "w-full rounded-lg border px-2 py-2 text-sm sm:w-auto";
  return (
    <section aria-labelledby="learn-activities-title" data-cms-locked="learning">
      <h2 id="learn-activities-title" className="font-serif text-2xl font-semibold">Lessons, flashcards and quizzes</h2>
      {!err && !data && <p className="mt-3" style={{ color: "var(--theme-text-muted)" }}>Loading…</p>}
      {(err || empty) && (
        // Nothing approved yet (or it could not be fetched): say so plainly and point to what already works.
        <div className="mt-3 rounded-2xl border p-5" style={card}>
          <p className="font-semibold">{err ? "Lessons can’t be shown right now." : "Lessons are on their way."}</p>
          <p className="mt-1 text-sm leading-relaxed" style={{ color: "var(--theme-text-muted)" }}>
            {err
              ? "Please try again a little later. Gurmukhi, the Dictionary and Exhibitions above work as usual."
              : "Every lesson and quiz is checked by a reviewer before it appears here. Until then, Gurmukhi, the Dictionary and Exhibitions above are ready to use."}
          </p>
        </div>
      )}
      {data && !empty && (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="Show">
            <select className={select} style={card} aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value as typeof lang)}>
              <option value="all">English and ਪੰਜਾਬੀ</option><option value="en">English</option><option value="pa">ਪੰਜਾਬੀ</option>
            </select>
            <select className={select} style={card} aria-label="Level" value={level} onChange={(e) => setLevel(e.target.value)}>
              <option value="all">All levels</option>
              {LEVELS.map((l) => <option key={l} value={l}>{l[0]!.toUpperCase() + l.slice(1)}</option>)}
            </select>
            {topics.length > 1 && (
              <select className={select} style={card} aria-label="Topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
                <option value="all">All topics</option>
                {topics.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            )}
          </div>
          <div role="tablist" aria-label="Learning activities" className="mt-3 flex flex-wrap gap-2">
            {tabs.map(([k, label]) => (
              <button key={k} role="tab" aria-selected={current === k} onClick={() => setTab(k)} className={`${btn} ${current === k ? "font-semibold" : ""}`} style={current === k ? { background: "var(--bg-tertiary)" } : undefined}>
                {label} <span className="text-xs" style={{ color: "var(--theme-text-muted)" }}>{count(k)}</span>
              </button>
            ))}
          </div>
          <div role="tabpanel" className="mt-5">
            {current === "quiz" && <Quiz key={`${lang}-${level}-${topic}`} items={items} />}
            {current === "flashcards" && <Flashcards key={`${lang}-${level}-${topic}`} items={items} />}
            {current === "lessons" && <Lessons items={items} />}
            {current === "pathways" && <Pathways items={data.items} pathways={pathways} />}
          </div>
        </>
      )}
    </section>
  );
}
