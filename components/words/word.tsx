"use client";

import { ArrowLeft, ArrowRight, ArrowUpRight, Pencil } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { angHref } from "@/lib/ang-reference";
import type { Sense, WordLine, WordView } from "@/lib/words/types";
import { many, useWordsText, wordHref } from "./client";
import { EditWord } from "./edit";
import { Line, Save, Speak } from "./parts";
import { useWordPanel } from "./shell";

type T = (en: string, pa: string) => string;
const MK: [RegExp, string][] = [[/^directly/, "Mahan Kosh has an entry for this spelling."], [/^resolved/, "Mahan Kosh explains this word under another spelling."], [/cross_reference_stub/, "Mahan Kosh points to another spelling."], [/^headword_empty/, "The digital Mahan Kosh lists this spelling but has no text for it. The printed book still needs to be checked."], [/^headword_not/, "This spelling was not found on its own in the digital Mahan Kosh. The printed book still needs to be checked."], [/./, "Mahan Kosh could not be opened for this word."]];
const HOW: Record<Sense["s"], string> = { computer: "A computer matched the word to its lines and found the commentaries for them.", part: "A computer matched the word to its lines, but could not match every source.", differ: "Scholars read this word in different ways here.", draft: "This is a first draft. The sources do not support it yet." };

function Passage({ v, word, t }: { v: WordLine; word: string; t: T }) {
  const open = useWordPanel(), [around, setAround] = useState(false);
  return (
    <li className="dr-passage">
      {around && v.b && <Line text={v.b} onWord={open} quiet />}
      <Line text={v.t} word={word} onWord={open} />
      {around && v.n && <Line text={v.n} onWord={open} quiet />}
      <p className="dr-cite"><b>{t(`Ang ${v.ang}`, `ਅੰਗ ${v.ang}`)}</b>{v.by && <span>{v.by}</span>}{(v.b || v.n) && <button type="button" aria-expanded={around} onClick={() => setAround(!around)}>{around ? t("This line only", "ਕੇਵਲ ਇਹ ਪੰਗਤੀ") : t("Lines around it", "ਨਾਲ ਦੀਆਂ ਪੰਗਤੀਆਂ")}</button>}<Link href={angHref(v.ang)}>{t("Read this Ang", "ਇਹ ਅੰਗ ਪੜ੍ਹੋ")}<ArrowUpRight size={14} aria-hidden /></Link></p>
    </li>
  );
}
function Facts({ rows }: { rows: [string, string | undefined][] }) {
  const shown = rows.filter(([, v]) => v);
  return shown.length ? <dl className="dr-facts">{shown.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl> : null;
}
const LEVEL = "learnsikhi_words_level";

export function WordPage({ first, editor, scholarsShown }: { first: WordView; editor: boolean; scholarsShown: boolean }) {
  const t = useWordsText(), [v, setV] = useState(first), [level, setLevel] = useState(1), [editing, setEditing] = useState(false), g = v.g ?? {}, several = v.m.length > 1;
  useEffect(() => { try { setLevel(Math.min(3, Math.max(1, Number(window.localStorage.getItem(LEVEL)) || 1))); } catch { /* starts simple */ } }, []);
  const choose = (n: number) => { setLevel(n); try { window.localStorage.setItem(LEVEL, String(n)); } catch { /* this page only */ } };
  const forms = v.related.filter((f) => f.how), like = v.related.filter((f) => !f.how && f.n);
  return (
    <div className="dr-word">
      {v.hidden && <p className="wd-hidden">{t("You have hidden this word. Visitors cannot see it.", "ਇਹ ਸ਼ਬਦ ਲੁਕਿਆ ਹੋਇਆ ਹੈ। ਲੋਕ ਇਸ ਨੂੰ ਨਹੀਂ ਵੇਖ ਸਕਦੇ।")}</p>}
      <div className="wd-levels" role="group" aria-label={t("How much to show", "ਕਿੰਨਾ ਵਿਖਾਉਣਾ ਹੈ")}>
        {[t("Simple", "ਸੌਖਾ"), t("More detail", "ਹੋਰ ਵੇਰਵਾ"), t("Research", "ਖੋਜ")].map((x, i) => <button key={x} type="button" aria-pressed={level === i + 1} onClick={() => choose(i + 1)}>{x}</button>)}
      </div>
      <div className="ws-spread" data-color="gold">
        <div className="ws-word">
          <h1 lang="pa" className="font-gurmukhi">{v.w}</h1>
          <div className="wd-sound"><span className="ws-roman" lang="en">{v.r}</span></div>
          <Speak word={v.w} by={v.audio?.by} />
          <div className="ws-gloss">
            {v.en.length > 1 ? <ul className="wd-list" lang="en">{v.en.map((x) => <li key={x}>{x}</li>)}</ul> : <p lang="en">{v.en[0]}</p>}
            {v.pa?.length ? <p lang="pa" className="font-gurmukhi">{v.pa.join(" · ")}</p> : null}
          </div>
          <div className="dr-save"><Save w={v.w} r={v.r} meaning={v.en.join(" · ")} ang={v.m[0]?.v[0]?.ang} />{editor && <button type="button" className="dr-button" aria-expanded={editing} onClick={() => setEditing(!editing)}><Pencil size={16} aria-hidden />{editing ? t("Close editing", "ਸੋਧ ਬੰਦ ਕਰੋ") : t("Edit or hide", "ਸੋਧੋ ਜਾਂ ਲੁਕਾਓ")}</button>}</div>
          <p className="wd-checked">{v.checked ? t(`Checked by ${v.checked}.`, `ਜਾਂਚਿਆ: ${v.checked}`) : t("Written with AI help. Not checked by a scholar yet.", "AI ਦੀ ਮਦਦ ਨਾਲ ਲਿਖਿਆ। ਹਾਲੇ ਕਿਸੇ ਵਿਦਵਾਨ ਨੇ ਨਹੀਂ ਜਾਂਚਿਆ।")}</p>
          <nav className="dr-near" aria-label={t("Words beside this one", "ਨਾਲ ਦੇ ਸ਼ਬਦ")}>{v.before ? <Link href={wordHref(v.before)}><ArrowLeft size={16} aria-hidden /><span lang="pa" className="font-gurmukhi">{v.before}</span></Link> : <span />}{v.after && <Link href={wordHref(v.after)}><span lang="pa" className="font-gurmukhi">{v.after}</span><ArrowRight size={16} aria-hidden /></Link>}</nav>
        </div>
        <div className="ws-evidence">
          <h2>{several ? t("The meaning depends on the line", "ਅਰਥ ਪੰਗਤੀ ਉੱਤੇ ਨਿਰਭਰ ਕਰਦਾ ਹੈ") : t("See it in Gurbani", "ਗੁਰਬਾਣੀ ਵਿੱਚ ਵੇਖੋ")}</h2>
          <p className="dr-muted">{t("Tap any word in a line to see what it means.", "ਕਿਸੇ ਵੀ ਸ਼ਬਦ ਦਾ ਅਰਥ ਵੇਖਣ ਲਈ ਉਸ ਨੂੰ ਛੂਹੋ।")}</p>
          {several ? <ol className="wd-senses">{v.m.map((m, i) => <li key={m.id}><div className="wd-sense"><b aria-hidden="true">{i + 1}</b><div><h3>{m.t}</h3>{m.x && <p>{m.x}</p>}{m.p && <p lang="pa" className="font-gurmukhi">{m.p}</p>}{m.s === "differ" && <p className="wd-differ">{t("Scholars differ about this line.", "ਇਸ ਪੰਗਤੀ ਬਾਰੇ ਵਿਦਵਾਨਾਂ ਵਿੱਚ ਮਤਭੇਦ ਹੈ।")}</p>}{m.s === "draft" && <p className="wd-differ">{t("First draft. Not supported by the sources yet.", "ਪਹਿਲਾ ਖਰੜਾ।")}</p>}</div></div><ul>{m.v.slice(0, level > 1 ? 3 : 1).map((x) => <Passage key={x.id} v={x} word={v.w} t={t} />)}</ul></li>)}</ol>
            : <>{["differ", "draft"].includes(v.m[0]?.s) && <p className="wd-differ">{v.m[0].s === "differ" ? t("Scholars differ about this word.", "ਇਸ ਸ਼ਬਦ ਬਾਰੇ ਵਿਦਵਾਨਾਂ ਵਿੱਚ ਮਤਭੇਦ ਹੈ।") : t("First draft. Not supported by the sources yet.", "ਪਹਿਲਾ ਖਰੜਾ।")}</p>}<ul>{v.m[0]?.v.map((x) => <Passage key={x.id} v={x} word={v.w} t={t} />)}</ul>{level > 1 && v.m[0]?.why && <p className="wd-why">{v.m[0].why}</p>}</>}
        </div>
      </div>
      {editing && <EditWord view={v} onView={setV} />}

      {level === 1 ? <p className="wd-next"><button type="button" className="dr-button" onClick={() => choose(2)}>{t("Show grammar, forms and history", "ਵਿਆਕਰਨ, ਰੂਪ ਅਤੇ ਇਤਿਹਾਸ ਵਿਖਾਓ")}<ArrowRight size={16} aria-hidden /></button></p> : <div className="wd-deep">
        {(v.read || v.now) && <section><h2>{t("Easy to misread", "ਭੁਲੇਖੇ ਤੋਂ ਬਚੋ")}</h2>{v.read && <p>{v.read}</p>}{v.now && <><h3>{t("In Punjabi today", "ਅੱਜ ਦੀ ਪੰਜਾਬੀ ਵਿੱਚ")}</h3><p>{v.now}</p></>}</section>}
        <section><h2>{t("Grammar", "ਵਿਆਕਰਨ")}</h2><Facts rows={[[t("Kind of word", "ਸ਼ਬਦ ਦੀ ਕਿਸਮ"), g.kind], [t("Gender", "ਲਿੰਗ"), g.gender], [t("Number", "ਵਚਨ"), g.number], [t("Case", "ਕਾਰਕ"), g.case], [t("Person", "ਪੁਰਖ"), g.person], [t("Tense", "ਕਾਲ"), g.tense], [t("How it is formed", "ਬਣਤਰ"), g.made], [t("Note", "ਨੋਟ"), g.note]]} /></section>
        {(v.root || v.hist) && <section><h2>{t("Where the word comes from", "ਸ਼ਬਦ ਕਿੱਥੋਂ ਆਇਆ")}</h2><Facts rows={[[t("Root", "ਮੂਲ"), v.root], [t("Language", "ਭਾਸ਼ਾ"), v.lang], [t("History", "ਇਤਿਹਾਸ"), v.hist !== v.root ? v.hist : undefined]]} /></section>}
        {(forms.length > 0 || like.length > 0) && <section><h2>{t("Related words", "ਸੰਬੰਧਿਤ ਸ਼ਬਦ")}</h2><ul className="dr-forms">{forms.map((f) => <li key={f.w}>{f.n ? <Link href={wordHref(f.w)}><b lang="pa" className="font-gurmukhi">{f.w}</b></Link> : <span><b lang="pa" className="font-gurmukhi">{f.w}</b></span>}<p>{f.how}</p></li>)}</ul>{like.length > 0 && <><h3>{t("Similar spellings", "ਮਿਲਦੇ-ਜੁਲਦੇ ਸ਼ਬਦ")}</h3><p className="dr-muted">{t("Grouped by a computer from their letters. Some are different words.", "ਕੰਪਿਊਟਰ ਨੇ ਅੱਖਰਾਂ ਤੋਂ ਜੋੜੇ ਹਨ। ਕੁਝ ਵੱਖਰੇ ਸ਼ਬਦ ਹਨ।")}</p><ul className="dr-forms">{like.map((f) => <li key={f.w}><Link href={wordHref(f.w)}><b lang="pa" className="font-gurmukhi">{f.w}</b></Link></li>)}</ul></>}</section>}
        <p className="dr-small">{t(`${v.w} is in Sri Guru Granth Sahib Ji ${many(v.n, "time")}, on ${many(v.a, "Ang")}.`, `${v.w} ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ ਵਿੱਚ ${v.n.toLocaleString("en-GB")} ਵਾਰ, ${v.a.toLocaleString("en-GB")} ਅੰਗਾਂ ਉੱਤੇ ਹੈ।`)}</p>
        {level === 2 ? <p className="wd-next"><button type="button" className="dr-button" onClick={() => choose(3)}>{t("Show the research", "ਖੋਜ ਵਿਖਾਓ")}<ArrowRight size={16} aria-hidden /></button></p> : <>
          {v.sch && <section><h2>{t("What the scholars say", "ਵਿਦਵਾਨ ਕੀ ਕਹਿੰਦੇ ਹਨ")}</h2>{!scholarsShown && <p className="wd-hidden">{t("Hidden from visitors. The Founder can show it in Settings.", "ਲੋਕਾਂ ਤੋਂ ਲੁਕਿਆ ਹੋਇਆ ਹੈ।")}</p>}<ul className="dr-compare">{v.sch.map((s, i) => <li key={i}><h3>{s.t}</h3><p>{s.x}</p></li>)}</ul></section>}
          <section><h2>{t("How this was researched", "ਇਹ ਖੋਜ ਕਿਵੇਂ ਹੋਈ")}</h2><ul className="dr-compare">{v.m.map((m) => <li key={m.id}>{several && <h3>{m.t}</h3>}<p>{HOW[m.s]}</p></li>)}</ul><Facts rows={[["Mahan Kosh", MK.find(([rx]) => rx.test(v.mk ?? ""))?.[1]], [t("Commentaries found for these lines", "ਇਨ੍ਹਾਂ ਪੰਗਤੀਆਂ ਦੇ ਟੀਕੇ"), v.cov?.join(", ")], [t("Checked by a person", "ਕਿਸੇ ਵਿਅਕਤੀ ਨੇ ਜਾਂਚਿਆ"), v.checked ?? t("Not yet", "ਹਾਲੇ ਨਹੀਂ")]]} /></section>
        </>}
      </div>}
    </div>
  );
}
