"use client";

import { ArrowLeft, ArrowUpRight, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ModalPortal } from "@/components/ui/modal-portal";
import type { WordView } from "@/lib/words/types";
import { api, many, useWordsText, wordHref } from "./client";
import { Save, Speak } from "./parts";
import "@/app/dictionary/dictionary.css";
import "@/app/dictionary/words.css";

/** The small panel over a page. The page behind it stays where it is and can still be scrolled and read. */
export function WordPanel({ word, onClose, onWord }: { word: string | null; onClose: () => void; onWord: (w: string) => void }) {
  const t = useWordsText(), [state, setState] = useState<{ word: string; view?: WordView; missing?: boolean; error?: string } | null>(null), [past, setPast] = useState<string[]>([]), box = useRef<HTMLElement>(null), from = useRef<HTMLElement | null>(null), last = useRef<string | null>(null);
  useEffect(() => {
    if (!word) { from.current?.focus({ preventScroll: true }); from.current = null; last.current = null; setPast([]); setState(null); return; }
    if (!last.current) from.current = document.activeElement as HTMLElement | null;
    last.current = word;
    const stop = new AbortController();
    api<{ view: WordView }>(new URLSearchParams({ word }).toString(), undefined, stop.signal).then((d) => setState({ word, view: d.view }), (e: Error) => { if (e.name !== "AbortError") setState({ word, missing: /not in the dictionary/.test(e.message), error: e.message }); });
    return () => stop.abort();
  }, [word]);
  useEffect(() => { if (!word) return; const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key); }, [word, onClose]);
  useEffect(() => { if (word) box.current?.focus({ preventScroll: true }); }, [word, state?.word]);
  if (!word) return null;
  const now = state?.word === word ? state : null, v = now?.view, goTo = (w: string) => { setPast([...past, word]); onWord(w); };
  return (
    <ModalPortal lockScroll={false}>
      <aside ref={box} tabIndex={-1} role="dialog" aria-label={t(`Meaning of ${word}`, `${word} ਦਾ ਅਰਥ`)} className="dictionary-study dr dr-panel">
        <header>
          {past.length > 0 && <button type="button" className="dr-icon" aria-label={t("Back to the last word", "ਪਿਛਲੇ ਸ਼ਬਦ ਵੱਲ")} onClick={() => { onWord(past[past.length - 1]); setPast(past.slice(0, -1)); }}><ArrowLeft size={18} /></button>}
          <h2 lang="pa" className="font-gurmukhi">{word}</h2>
          <button type="button" className="dr-icon" aria-label={t("Close", "ਬੰਦ ਕਰੋ")} onClick={onClose}><X size={18} /></button>
        </header>
        {!now ? <p className="dr-muted" role="status">{t("Looking it up", "ਲੱਭ ਰਹੇ ਹਾਂ")}</p> : !v ? <p className="dr-muted" role="status">{now.missing ? t("This word is not in the dictionary yet.", "ਇਹ ਸ਼ਬਦ ਹਾਲੇ ਸ਼ਬਦਕੋਸ਼ ਵਿੱਚ ਨਹੀਂ ਹੈ।") : now.error}</p> : <>
          <div className="wd-sound"><span className="ws-roman" lang="en">{v.r}</span><Speak word={v.w} by={v.audio?.by} small /></div>
          {v.plain && !v.note ? <><p className="dr-lead">{t("Nobody has written the meaning of this word here yet.", "ਇਸ ਸ਼ਬਦ ਦਾ ਅਰਥ ਇੱਥੇ ਹਾਲੇ ਨਹੀਂ ਲਿਖਿਆ ਗਿਆ।")}</p><p className="dr-small">{t(`It is in Sri Guru Granth Sahib Ji ${many(v.n, "time")}.`, `ਇਹ ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ ਵਿੱਚ ${v.n.toLocaleString("en-GB")} ਵਾਰ ਹੈ।`)}</p></> : v.plain && v.note ? <><p className="dr-lead">{v.note.en}</p><p lang="pa" className="font-gurmukhi dr-lead-pa">{v.note.pa}</p></> : v.m.length > 1 ? <><ol className="wd-short">{v.m.map((m, i) => <li key={m.id}><b>{i + 1}</b><div><strong>{m.t}</strong><p>{m.x}</p><p lang="pa" className="font-gurmukhi">{m.p}</p></div></li>)}</ol><p className="dr-small">{t("Which one it is depends on the line you are reading.", "ਕਿਹੜਾ ਅਰਥ ਹੈ, ਇਹ ਪੰਗਤੀ ਉੱਤੇ ਨਿਰਭਰ ਕਰਦਾ ਹੈ।")}</p></>
            : <>{v.en.map((x) => <p key={x} className="dr-lead">{x}</p>)}{v.pa?.length ? <p lang="pa" className="font-gurmukhi dr-lead-pa">{v.pa.join(" · ")}</p> : null}</>}
          {v.related.some((f) => f.n) && <p className="wd-more-words">{v.related.filter((f) => f.n).slice(0, 4).map((f) => <button key={f.w} type="button" lang="pa" className="font-gurmukhi" onClick={() => goTo(f.w)}>{f.w}</button>)}</p>}
          <div className="dr-panel-foot"><Link className="dr-button dr-main" href={wordHref(v.w)}>{t("Learn more", "ਹੋਰ ਜਾਣੋ")}<ArrowUpRight size={16} aria-hidden /></Link><Save w={v.w} r={v.r} meaning={v.en.join(" · ") || v.note?.en || ""} ang={v.m[0]?.v[0]?.ang ?? v.lines?.items[0]?.ang} /></div>
          {!v.plain && <p className="dr-small">{v.checked ? t(`Checked by ${v.checked}.`, `ਜਾਂਚਿਆ: ${v.checked}`) : t("Written with AI help. Not checked by a scholar yet.", "AI ਦੀ ਮਦਦ ਨਾਲ ਲਿਖਿਆ। ਹਾਲੇ ਕਿਸੇ ਵਿਦਵਾਨ ਨੇ ਨਹੀਂ ਜਾਂਚਿਆ।")}</p>}
        </>}
      </aside>
    </ModalPortal>
  );
}
