"use client";

import { ArrowRight, Check, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { StudyCard, WordCard } from "@/lib/words/types";
import { api, ROOT, useLearning, useSavedWords, useWordsText, wordHref } from "./client";
import { Line, LineWords } from "./parts";

const shuffle = <X,>(list: X[]) => { const a = [...list]; for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const terms = (s: string) => new Set(s.toLowerCase().match(/[a-z]{3,}/g) ?? []);
const alike = (a: string, b: string) => { const x = terms(a); return a === b || [...terms(b)].some((w) => x.has(w)); };
type Question = { card: StudyCard; options: string[] };
/** Wrong answers are real meanings of other words, and none of them shares a word with the right one. */
export function makeQuiz(cards: StudyCard[], length = 8): Question[] {
  const sure = cards.filter((c) => c.sure && c.line);
  return shuffle(sure).flatMap((card) => { const own = cards.filter((c) => c.w === card.w).map((c) => c.meaning), wrong: string[] = []; for (const c of shuffle(sure)) { if (wrong.length === 3) break; if (c.w !== card.w && ![...own, ...wrong].some((m) => alike(m, c.meaning))) wrong.push(c.meaning); } return wrong.length === 3 ? [{ card, options: shuffle([card.meaning, ...wrong]) }] : []; }).slice(0, length);
}

function Flashcards({ cards, known }: { cards: StudyCard[]; known: ReturnType<typeof useLearning> }) {
  const t = useWordsText(), [queue, setQueue] = useState<StudyCard[]>(() => { const due = cards.filter((c) => known.due(c.key)); return due.slice(0, 15); }), [turned, setTurned] = useState(false), [seen, setSeen] = useState(0), c = queue[0];
  if (!c) return <div className="wd-finish"><h3>{seen ? t("Well done. That is all for now.", "ਸ਼ਾਬਾਸ਼। ਹੁਣ ਲਈ ਏਨਾ ਹੀ।") : t("You know all of these for today.", "ਅੱਜ ਲਈ ਇਹ ਸਾਰੇ ਤੁਹਾਨੂੰ ਆਉਂਦੇ ਹਨ।")}</h3><p>{t("The cards come back when it is time to remember them again.", "ਯਾਦ ਕਰਨ ਦਾ ਸਮਾਂ ਆਉਣ ਤੇ ਕਾਰਡ ਫਿਰ ਆਉਣਗੇ।")}</p><button type="button" className="dr-button" onClick={() => { setQueue(shuffle(cards).slice(0, 15)); setTurned(false); }}><RotateCcw size={16} aria-hidden />{t("Practise anyway", "ਫਿਰ ਵੀ ਅਭਿਆਸ ਕਰੋ")}</button></div>;
  const mark = (knew: boolean) => { known.mark(c.key, knew); setQueue(knew ? queue.slice(1) : [...queue.slice(1), c]); setTurned(false); setSeen(seen + 1); };
  return (
    <div className="wd-flash">
      <p className="dr-muted">{t(`${queue.length} left`, `${queue.length} ਬਾਕੀ`)}</p>
      <div className="wd-card"><b lang="pa" className="font-gurmukhi">{c.w}</b><span className="wd-sound"><span className="ws-roman" lang="en">{c.r}</span></span>
        {c.line && <><p lang="pa" className="font-gurmukhi wd-card-line"><LineWords text={c.line.t} word={c.w} /></p><small>{t(`Ang ${c.line.ang}`, `ਅੰਗ ${c.line.ang}`)}</small></>}
        {turned ? <div className="wd-answer" role="status"><strong>{c.meaning}</strong><p lang="pa" className="font-gurmukhi">{c.pa}</p></div> : null}
      </div>
      {turned ? <div className="wd-two"><button type="button" className="dr-button" onClick={() => mark(false)}><RotateCcw size={16} aria-hidden />{t("Show me again", "ਫਿਰ ਵਿਖਾਓ")}</button><button type="button" className="dr-button dr-main" onClick={() => mark(true)}><Check size={16} aria-hidden />{t("I knew it", "ਮੈਨੂੰ ਪਤਾ ਸੀ")}</button></div> : <div className="wd-two"><button type="button" className="dr-button dr-main" onClick={() => setTurned(true)}>{t("Show the meaning", "ਅਰਥ ਵਿਖਾਓ")}</button></div>}
    </div>
  );
}
function Quiz({ cards, known }: { cards: StudyCard[]; known: ReturnType<typeof useLearning> }) {
  const t = useWordsText(), [quiz, setQuiz] = useState(() => makeQuiz(cards)), [at, setAt] = useState(0), [picked, setPicked] = useState<string | null>(null), [right, setRight] = useState(0), q = quiz[at];
  if (!quiz.length) return <p>{t("Save a few more words to make a quiz from them.", "ਕੁਇਜ਼ ਲਈ ਕੁਝ ਹੋਰ ਸ਼ਬਦ ਸੰਭਾਲੋ।")}</p>;
  if (!q) return <div className="wd-finish"><h3>{t(`${right} out of ${quiz.length}`, `${quiz.length} ਵਿੱਚੋਂ ${right}`)}</h3><p>{right === quiz.length ? t("Every one right.", "ਸਾਰੇ ਠੀਕ।") : t("Each try helps you remember.", "ਹਰ ਕੋਸ਼ਿਸ਼ ਯਾਦ ਰੱਖਣ ਵਿੱਚ ਮਦਦ ਕਰਦੀ ਹੈ।")}</p><button type="button" className="dr-button dr-main" onClick={() => { setQuiz(makeQuiz(cards)); setAt(0); setRight(0); setPicked(null); }}>{t("Another quiz", "ਇੱਕ ਹੋਰ ਕੁਇਜ਼")}</button></div>;
  const pick = (o: string) => { if (picked) return; setPicked(o); const ok = o === q.card.meaning; if (ok) setRight(right + 1); known.mark(q.card.key, ok); }, next = () => { if (at + 1 === quiz.length) known.score(Math.round((right / quiz.length) * 100)); setAt(at + 1); setPicked(null); };
  return (
    <div className="wd-flash">
      <p className="dr-muted">{t(`Question ${at + 1} of ${quiz.length}`, `ਸਵਾਲ ${at + 1} / ${quiz.length}`)}</p>
      <Line text={q.card.line!.t} word={q.card.w} />
      <h3>{t("What does", "ਇੱਥੇ")} <span lang="pa" className="font-gurmukhi">{q.card.w}</span> {t("mean here?", "ਦਾ ਕੀ ਅਰਥ ਹੈ?")}</h3>
      <div className="wd-options">{q.options.map((o) => <button key={o} type="button" disabled={Boolean(picked) && o !== picked && o !== q.card.meaning} data-right={picked && o === q.card.meaning ? "" : undefined} data-wrong={picked === o && o !== q.card.meaning ? "" : undefined} onClick={() => pick(o)}>{o}{picked && o === q.card.meaning && <Check size={18} aria-hidden />}{picked === o && o !== q.card.meaning && <X size={18} aria-hidden />}</button>)}</div>
      {picked && <div className="wd-two" role="status"><p>{picked === q.card.meaning ? t("Right.", "ਠੀਕ।") : t(`It means: ${q.card.meaning}.`, `ਅਰਥ ਹੈ: ${q.card.pa || q.card.meaning}`)}</p><button type="button" className="dr-button dr-main" onClick={next} autoFocus>{at + 1 === quiz.length ? t("See the score", "ਨਤੀਜਾ ਵੇਖੋ") : t("Next", "ਅੱਗੇ")}<ArrowRight size={16} aria-hidden /></button></div>}
    </div>
  );
}

export function LearnWords({ day }: { day: WordCard | null }) {
  const t = useWordsText(), saved = useSavedWords(), known = useLearning(), [set, setSet] = useState<"start" | "saved">("start"), [cards, setCards] = useState<StudyCard[] | null>(null), [mode, setMode] = useState<"cards" | "quiz">("cards"), [error, setError] = useState(""), [sure, setSure] = useState(false), words = saved.items.map((x) => x.gurmukhi), key = words.join(",");
  const load = useCallback(() => { setCards(null); api<{ cards: StudyCard[] }>(new URLSearchParams({ study: set === "saved" ? key : "" }).toString()).then((d) => { setCards(d.cards); setError(""); }, (e: Error) => setError(e.message)); }, [set, key]);
  useEffect(() => { if (set === "saved" && !key) { setCards([]); return; } load(); }, [load, set, key]);
  const learned = Object.values(known.state.cards).filter((c) => c.box >= 3).length, started = Object.keys(known.state.cards).length;
  return (
    <div className="wd-learn">
      <h1>{t("Learn the words", "ਸ਼ਬਦ ਸਿੱਖੋ")}</h1>
      <p className="dr-muted">{t("Each card shows a word in its own line of Gurbani. Know the word, and the line begins to open.", "ਹਰ ਕਾਰਡ ਸ਼ਬਦ ਨੂੰ ਗੁਰਬਾਣੀ ਦੀ ਪੰਗਤੀ ਵਿੱਚ ਵਿਖਾਉਂਦਾ ਹੈ।")}</p>
      <div className="wd-choose">
        <div className="wd-levels" role="group" aria-label={t("Which words", "ਕਿਹੜੇ ਸ਼ਬਦ")}><button type="button" aria-pressed={set === "start"} onClick={() => setSet("start")}>{t("Common words", "ਆਮ ਸ਼ਬਦ")}</button><button type="button" aria-pressed={set === "saved"} onClick={() => setSet("saved")}>{t(`My saved words (${words.length})`, `ਮੇਰੇ ਸ਼ਬਦ (${words.length})`)}</button></div>
        <div className="wd-levels" role="group" aria-label={t("How to practise", "ਕਿਵੇਂ ਸਿੱਖਣਾ ਹੈ")}><button type="button" aria-pressed={mode === "cards"} onClick={() => setMode("cards")}>{t("Flashcards", "ਕਾਰਡ")}</button><button type="button" aria-pressed={mode === "quiz"} onClick={() => setMode("quiz")}>{t("Quiz", "ਕੁਇਜ਼")}</button></div>
      </div>
      {error ? <p role="alert" className="dr-error">{error}</p> : !cards ? <p role="status" className="dr-muted">{t("Getting the words", "ਸ਼ਬਦ ਆ ਰਹੇ ਹਨ")}</p> : !cards.length ? <p>{t("Save a word while you read, and it will be here to practise.", "ਪੜ੍ਹਦੇ ਸਮੇਂ ਸ਼ਬਦ ਸੰਭਾਲੋ, ਫਿਰ ਇੱਥੇ ਅਭਿਆਸ ਕਰੋ।")} <Link className="wd-link" href={ROOT}>{t("Look at the words", "ਸ਼ਬਦ ਵੇਖੋ")}</Link></p> : mode === "cards" ? <Flashcards key={`${set}${cards.length}`} cards={cards} known={known} /> : <Quiz key={`${set}${cards.length}`} cards={cards} known={known} />}
      <section><h2>{t("Your progress", "ਤੁਹਾਡੀ ਤਰੱਕੀ")}</h2>
        <dl className="wd-stats"><div><dt>{t("Words you know well", "ਚੰਗੀ ਤਰ੍ਹਾਂ ਆਉਂਦੇ ਸ਼ਬਦ")}</dt><dd>{learned}</dd></div><div><dt>{t("Words you have started", "ਸ਼ੁਰੂ ਕੀਤੇ ਸ਼ਬਦ")}</dt><dd>{started}</dd></div><div><dt>{t("Days you practised", "ਅਭਿਆਸ ਦੇ ਦਿਨ")}</dt><dd>{known.state.days.length}</dd></div><div><dt>{t("Best quiz", "ਵਧੀਆ ਕੁਇਜ਼")}</dt><dd>{known.state.quizzes ? `${known.state.best}%` : "0"}</dd></div></dl>
        <p className="dr-small">{t("A word counts as known after you remember it three times over several days. Progress is kept in this browser.", "ਕਈ ਦਿਨਾਂ ਵਿੱਚ ਤਿੰਨ ਵਾਰ ਯਾਦ ਰਹਿਣ ਤੇ ਸ਼ਬਦ ਆਇਆ ਮੰਨਿਆ ਜਾਂਦਾ ਹੈ। ਤਰੱਕੀ ਇਸੇ ਬ੍ਰਾਊਜ਼ਰ ਵਿੱਚ ਰਹਿੰਦੀ ਹੈ।")} {started > 0 && (sure ? <><button type="button" className="wd-link" onClick={() => { known.clear(); setSure(false); }}>{t("Yes, clear it", "ਹਾਂ, ਮਿਟਾਓ")}</button> <button type="button" className="wd-link" onClick={() => setSure(false)}>{t("Keep it", "ਰਹਿਣ ਦਿਓ")}</button></> : <button type="button" className="wd-link" onClick={() => setSure(true)}>{t("Start again", "ਮੁੜ ਸ਼ੁਰੂ ਕਰੋ")}</button>)}</p>
      </section>
      {day && <section><h2>{t("Word of the day", "ਅੱਜ ਦਾ ਸ਼ਬਦ")}</h2><Link className="wd-day" href={wordHref(day.w)}><b lang="pa" className="font-gurmukhi">{day.w}</b><span><strong>{day.r}</strong>{day.en}</span><ArrowRight size={20} aria-hidden /></Link></section>}
    </div>
  );
}
export function SavedWords() {
  const t = useWordsText(), saved = useSavedWords();
  return (
    <div className="wd-learn"><div className="dr-head"><h1>{t("Saved words", "ਸੰਭਾਲੇ ਸ਼ਬਦ")}</h1>{saved.items.length > 0 && <Link className="dr-button dr-main" href={`${ROOT}/learn`}>{t("Practise", "ਅਭਿਆਸ ਕਰੋ")}</Link>}</div>
      {saved.error && <p role="alert" className="dr-error">{saved.error}</p>}
      {saved.ready && !saved.items.length && <p>{t("No words yet. Open a word and choose “Save word”.", "ਹਾਲੇ ਕੋਈ ਸ਼ਬਦ ਨਹੀਂ। ਕੋਈ ਸ਼ਬਦ ਖੋਲ੍ਹੋ ਅਤੇ “ਸ਼ਬਦ ਸੰਭਾਲੋ” ਚੁਣੋ।")}</p>}
      <ul className="dr-saved">{saved.items.map((w) => <li key={w.id}><Link href={wordHref(w.gurmukhi)} prefetch={false}><b lang="pa" className="font-gurmukhi">{w.gurmukhi}</b><span>{w.meaning}</span></Link><button type="button" className="dr-icon" aria-label={t(`Remove ${w.gurmukhi}`, `${w.gurmukhi} ਹਟਾਓ`)} onClick={() => void saved.toggle({ w: w.gurmukhi, r: "", meaning: "" })}><X size={16} /></button></li>)}</ul>
    </div>
  );
}
