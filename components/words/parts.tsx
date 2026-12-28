"use client";

import { Bookmark, BookmarkCheck, Volume2, VolumeX } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import type { Hit, WordCard } from "@/lib/words/types";
import { many, useSavedWords, useWordsText, wordHref } from "./client";

const LETTER = /[\u0A05-\u0A39\u0A59-\u0A5E\u0A72-\u0A74]/;
/** A line of Gurbani, letter for letter. The buttons are around the words, so the text a reader copies is the source's text. */
export function Line({ text, word, onWord, quiet }: { text: string; word?: string; onWord?: (w: string) => void; quiet?: boolean }) {
  return <p lang="pa" className="font-gurmukhi dr-verse" data-quiet={quiet || undefined}><LineWords text={text} word={word} onWord={onWord} /></p>;
}
export function LineWords({ text, word, onWord, plain }: { text: string; word?: string; onWord?: (w: string) => void; plain?: boolean }) {
  return <>{text.split(/(\s+)/).map((t, i) => (LETTER.test(t) && onWord ? <button key={i} type="button" className={plain ? "dr-inline-word" : undefined} data-hit={t === word || undefined} onClick={() => onWord(t)}>{t}</button> : t === word ? <mark key={i}>{t}</mark> : t))}</>;
}
/** Plays a recording only if a named person has checked it. The website never makes up a voice. */
export function Speak({ word, by, small }: { word: string; by?: string | null; small?: boolean }) {
  const t = useWordsText(), sound = useRef<HTMLAudioElement | null>(null), [problem, setProblem] = useState(false), none = t("No checked recording yet", "ਹਾਲੇ ਕੋਈ ਜਾਂਚੀ ਹੋਈ ਰਿਕਾਰਡਿੰਗ ਨਹੀਂ");
  if (!by) return <span className="wd-speak" data-off><VolumeX size={18} aria-hidden /><small className={small ? "sr-only" : undefined}>{none}</small></span>;
  const play = () => { sound.current ??= new Audio(`/api/dictionary/audio?word=${encodeURIComponent(word)}`); sound.current.currentTime = 0; sound.current.play().then(() => setProblem(false), () => setProblem(true)); };
  return <span className="wd-speak"><button type="button" className="dr-icon" aria-label={t(`Hear ${word}`, `${word} ਸੁਣੋ`)} onClick={play}><Volume2 size={20} /></button><small className={small ? "sr-only" : undefined}>{problem ? t("The sound did not play", "ਆਵਾਜ਼ ਨਹੀਂ ਚੱਲੀ") : t(`Checked by ${by}`, `ਜਾਂਚਿਆ: ${by}`)}</small></span>;
}
export function Save({ w, r, meaning, ang }: { w: string; r: string; meaning: string; ang?: number }) {
  const t = useWordsText(), saved = useSavedWords(), on = saved.has(w);
  return <><button type="button" className="dr-button" aria-pressed={on} disabled={!saved.ready} onClick={() => void saved.toggle({ w, r, meaning, ang })}>{on ? <BookmarkCheck size={17} aria-hidden /> : <Bookmark size={17} aria-hidden />}{on ? t("Saved", "ਸੰਭਾਲਿਆ") : t("Save word", "ਸ਼ਬਦ ਸੰਭਾਲੋ")}</button>{saved.error && <p role="alert" className="dr-error">{saved.error}</p>}</>;
}
const OFTEN = [1, 5, 25, 100, 500];
/** Five small bars that show how often a word comes in the text. The number is beside them. */
function Often({ n }: { n: number }) {
  const t = useWordsText();
  return <span className="wd-often"><i aria-hidden="true">{OFTEN.map((x) => <b key={x} data-on={n >= x || undefined} />)}</i>{t(many(n, "time"), `${n.toLocaleString("en-GB")} ਵਾਰ`)}</span>;
}
/** One search result, as a picture of the word: its spelling, its sound, its meaning and a line of Gurbani with the word marked. */
export function FoundCard({ h }: { h: Hit }) {
  const t = useWordsText(), why = { spelling: t("Spelling", "ਅੱਖਰ"), sound: t("Sounds like it", "ਆਵਾਜ਼"), meaning: t("In the meaning", "ਅਰਥ") };
  return (
    <span className="wd-found" data-by={h.by}>
      <span className="wd-found-word"><b lang="pa" className="font-gurmukhi">{h.w}</b><small>{why[h.by]}</small></span>
      <span className="wd-found-text"><em>{h.r}</em>{h.plain ? <span data-none>{t("Meaning not written yet", "ਅਰਥ ਹਾਲੇ ਨਹੀਂ ਲਿਖਿਆ")}</span> : <span>{h.en}</span>}</span>
      {h.line && <span className="wd-found-line"><span lang="pa" className="font-gurmukhi"><LineWords text={h.line.t} word={h.w} /></span><small>{t(`Ang ${h.line.ang}`, `ਅੰਗ ${h.line.ang}`)}</small></span>}
      <Often n={h.n} />
    </span>
  );
}
export function Cards({ words, wide }: { words: WordCard[]; wide?: boolean }) {
  const t = useWordsText();
  return <ul className="dr-cards" data-wide={wide || undefined}>{words.map((w) => <li key={w.w}><Link href={wordHref(w.w)} prefetch={false} data-plain={w.plain || undefined}><b lang="pa" className="font-gurmukhi">{w.w}</b><span className="dr-card-roman">{w.r}</span><span className="dr-card-text">{w.plain ? t("Meaning not written yet", "ਅਰਥ ਹਾਲੇ ਨਹੀਂ ਲਿਖਿਆ") : w.en}</span><small>{t(many(w.n, "time"), `${w.n.toLocaleString("en-GB")} ਵਾਰ`)}{w.senses > 1 && t(`, ${w.senses} meanings`, `, ${w.senses} ਅਰਥ`)}{w.hidden && t(", hidden", ", ਲੁਕਿਆ")}</small></Link></li>)}</ul>;
}
