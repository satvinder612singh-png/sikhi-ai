"use client";

import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { LETTERS } from "@/lib/words/gurmukhi";
import { api, many, wordHref } from "./client";

type Blank = { w: string; r: string; n: number; line: { t: string; ang: number } | null };
type List = { total: number; page: number; pages: number; words: Blank[] };

/** One word waiting for its meaning. What is written here is shown to visitors as soon as it is saved. */
function One({ b }: { b: Blank }) {
  const [en, setEn] = useState(""), [pa, setPa] = useState(""), [kept, setKept] = useState<{ en: string; pa: string } | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(""), same = kept && kept.en === en.trim() && kept.pa === pa.trim();
  const save = async () => { setBusy(true); setError(""); try { await api("", { method: "PUT", body: JSON.stringify({ word: b.w, set: { en: en.trim() || null, pa: pa.trim() || null } }) }); setKept({ en: en.trim(), pa: pa.trim() }); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  return <li className="wd-blank" data-done={same || undefined}>
    <div><Link href={wordHref(b.w)} prefetch={false} lang="pa" className="font-gurmukhi">{b.w}</Link><span>{b.r}</span><small>{many(b.n, "time")} in Gurbani</small>{b.line && <p lang="pa" className="font-gurmukhi">{b.line.t.split(/(\s+)/).map((t, i) => (t === b.w ? <mark key={i}>{t}</mark> : t))} <small lang="en">Ang {b.line.ang}</small></p>}</div>
    <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <label className="wd-field"><span>Meaning in English</span><input value={en} maxLength={600} onChange={(e) => setEn(e.target.value)} autoComplete="off" /></label>
      <label className="wd-field"><span>Meaning in Punjabi</span><input value={pa} maxLength={600} lang="pa" className="font-gurmukhi" onChange={(e) => setPa(e.target.value)} autoComplete="off" /></label>
      <p className="wd-actions"><button className="dr-button dr-main" disabled={busy || Boolean(same) || (!kept && !en.trim())}>{busy ? "Saving…" : kept ? "Save again" : "Save"}</button><span role="status">{same && <><Check size={17} aria-hidden /> Saved. Visitors can read it now.</>}</span></p>
      {error && <p role="alert" className="dr-error">{error}</p>}
    </form></li>;
}
export function FillWords() {
  const [l, setL] = useState<List | null>(null), [at, setAt] = useState({ page: 0, letter: "" }), [error, setError] = useState("");
  const read = useCallback(async (page: number, letter: string) => { setError(""); try { const r = await api<{ list: List }>(new URLSearchParams({ blanks: "1", page: String(page), ...(letter ? { letter } : {}) }).toString()); setL(r.list); } catch (e) { setError((e as Error).message); } }, []);
  useEffect(() => { void read(at.page, at.letter); }, [at, read]);
  const go = (page: number) => { setAt({ ...at, page }); window.scrollTo({ top: 0 }); };
  return <section aria-labelledby="fill"><div className="dr-head"><h1 id="fill">Missing meanings</h1>{l && <p className="dr-muted">{many(l.total, "word")} to go</p>}</div>
    <p className="dr-muted">The words that Gurbani uses most come first. Write what you know and press Save. You can change it later on the word’s own page, where every change can also be put back.</p>
    <p className="wd-actions"><label className="wd-letter">First letter <select value={at.letter} onChange={(e) => setAt({ page: 0, letter: e.target.value })}><option value="">Every letter</option>{LETTERS.map(([id, c, name]) => <option key={id} value={id}>{c} {name}</option>)}</select></label></p>
    {error && <p role="alert" className="dr-error">{error}</p>}
    {!l ? !error && <p role="status">Opening the words…</p> : l.words.length ? <ul className="wd-blanks">{l.words.map((b) => <One key={b.w} b={b} />)}</ul> : <p>Every word here has a meaning.</p>}
    {l && l.pages > 1 && <nav className="dr-pages" aria-label="Pages">{l.page > 0 ? <button type="button" className="dr-button" onClick={() => go(l.page - 1)}><ArrowLeft size={16} aria-hidden />Earlier</button> : <span />}<span>Page {l.page + 1} of {l.pages.toLocaleString("en-GB")}</span>{l.page + 1 < l.pages ? <button type="button" className="dr-button" onClick={() => go(l.page + 1)}>Next<ArrowRight size={16} aria-hidden /></button> : <span />}</nav>}
  </section>;
}
