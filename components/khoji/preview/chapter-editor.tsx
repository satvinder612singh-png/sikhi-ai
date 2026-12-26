"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { quotedGurmukhi, type ChapterBlock } from "@/lib/knowledge/chapter-blocks";
import type { DocumentCard } from "@/lib/knowledge/views";
import type { NormalizedVerse } from "@/lib/banidb";

type Edit = { id: string; start: number; end: number; text: string };
/** The words without the file’s own marks, for reading. The marks stay in the edit box. */
const plain = (s: string) => s.replace(/^#{1,6}\s+/gm, "").replace(/^>\s?/gm, "").replace(/\*\*|`/g, "").replace(/^\|\s*|\s*\|$/gm, "").replace(/\s*\|\s*/g, "  ·  ");
const Text = ({ children }: { children: string }) => <>{children.split(/([\u0A00-\u0A7F][\u0A00-\u0A7F\s।॥]*)/).map((t, i) => (/[\u0A00-\u0A7F]/.test(t) ? <span key={i} lang="pa">{t}</span> : t))}</>;

/** The founder’s own editing desk. The original chapter is never overwritten: each change is kept beside it. */
export function ChapterEditor({ cards, chapter }: { cards: DocumentCard[]; chapter: string | null }) {
  const chapters = useMemo(() => cards.filter((c) => !c.isAudit).sort((a, b) => a.title.localeCompare(b.title)), [cards]);
  const [slug, setSlug] = useState(chapter && chapters.some((c) => c.slug === chapter) ? chapter : ""), [blocks, setBlocks] = useState<ChapterBlock[]>([]), [edits, setEdits] = useState<Edit[]>([]), [show, setShow] = useState<"all" | "citation" | "gurbani">("all"), [query, setQuery] = useState(""), [open, setOpen] = useState<number | null>(null), [error, setError] = useState<string | null>(null), [done, setDone] = useState<string | null>(null), [count, setCount] = useState(40);
  const load = useCallback(async (s: string) => { setError(null); try { const r = await fetch(`/api/khoji/edits?slug=${encodeURIComponent(s)}`), d = await r.json(); if (!d.ok) throw new Error(d.error); setBlocks(d.blocks); setEdits(d.edits); } catch (e) { setError((e as Error).message); } }, []);
  useEffect(() => { setBlocks([]); setOpen(null); setCount(40); if (slug) void load(slug); }, [slug, load]);
  const q = query.trim().toLowerCase(), shown = blocks.filter((b) => (show === "all" || b[show]) && (!q || b.text.toLowerCase().includes(q)));
  return (
    <section>
      <p className="ks-lead">Choose a chapter, then change its words, a citation or a shabad. The original stays as it is; your change is kept beside it and can always be undone.</p>
      <div className="ks-filters">
        <label className="ks-select"><span>Chapter</span><select value={slug} onChange={(e) => { setSlug(e.target.value); setDone(null); }}><option value="">Choose a chapter</option>{chapters.map((c) => <option key={c.slug} value={c.slug}>{c.title}</option>)}</select></label>
        <label className="ks-select"><span>Show</span><select value={show} onChange={(e) => { setShow(e.target.value as typeof show); setOpen(null); }}><option value="all">Everything</option><option value="citation">Citations and references</option><option value="gurbani">Gurbani</option></select></label>
        <label className="ks-select"><span>Find</span><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Words in the chapter" /></label>
        {slug && <Link className="ks-button" href={`/khoji-preview/research/${slug}?version=reviewed`}>Read with your changes</Link>}
      </div>
      {error && <p className="ks-warning" role="alert">{error}</p>}{done && <p className="ks-done" role="status">{done}</p>}
      {slug && blocks.length > 0 && <p className="ks-meta" role="status">{shown.length} {shown.length === 1 ? "passage" : "passages"}</p>}
      <ul className="ks-blocks">{shown.slice(0, count).map((b) => { const mine = edits.filter((e) => e.start >= b.start && e.end <= b.end).sort((x, y) => y.start - x.start), now = mine.reduce((t, e) => t.slice(0, e.start - b.start) + e.text + t.slice(e.end - b.start), b.text); return (
        <li key={b.start} data-changed={mine.length || undefined}>
          {open === b.start ? <BlockForm slug={slug} block={b} onClose={() => setOpen(null)} onSaved={(m) => { setOpen(null); setDone(m); void load(slug); }} />
            : <><div className="ks-blocktext" data-heading={/^#/.test(now) || undefined}><Text>{plain(now)}</Text></div><p className="ks-actions">{mine.length ? <><span className="ks-status">Changed by you</span><Link href={`/khoji-preview/studio?tab=corrections&chapter=${slug}`} onClick={() => setTimeout(() => window.location.reload(), 0)}>See or undo {mine.map((m) => m.id).join(", ")}</Link></> : <button type="button" className="ks-button" onClick={() => { setOpen(b.start); setDone(null); }}>Edit</button>}</p></>}
        </li>); })}</ul>
      {shown.length > count && <button type="button" className="ks-button" onClick={() => setCount(count + 60)}>Show more</button>}
    </section>
  );
}

function BlockForm({ slug, block, onClose, onSaved }: { slug: string; block: ChapterBlock; onClose: () => void; onSaved: (message: string) => void }) {
  const [text, setText] = useState(block.text), [reason, setReason] = useState(""), [checked, setChecked] = useState(false), [shabads, setShabads] = useState<number[]>([]), [picker, setPicker] = useState(false), [target, setTarget] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [ang, setAng] = useState<number | null>(null);
  const area = useRef<HTMLTextAreaElement>(null), quotes = quotedGurmukhi(text), sacred = block.gurbani || quotes.length > 0 || /\b(Angs?|SGGS|Pannaa?|Pauri|Vaar|Shabad|Mahalla)\b|ਅੰਗ/i.test(block.text + text);
  const put = (lines: NormalizedVerse[]) => {
    const words = lines.map((l) => l.gurmukhiUnicode.trim()).join(" "), run = quotes[target];
    if (run) setText(text.slice(0, run.at) + words + text.slice(run.at + run.text.length));
    else { const at = area.current?.selectionStart ?? text.length; setText(`${text.slice(0, at)}${words}${text.slice(at)}`); }
    setShabads([...shabads, lines[0].shabadId]); setAng(lines[0].pageNo); setPicker(false); setChecked(false);
  };
  const save = async (accept: boolean) => {
    setBusy(true); setError(null);
    try { const r = await fetch("/api/khoji/edits", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, start: block.start, end: block.end, original: block.text, text, reason, shabads, accept, gurbaniChecked: checked }) }), d = await r.json(); if (!d.ok) { setError(d.error); return; } onSaved(accept ? `Saved as ${d.correction.id}. The original is unchanged.` : `Kept for later as ${d.correction.id}, under Corrections.`); }
    catch { setError("This was not saved. Check that the preview is still running, then try again."); } finally { setBusy(false); }
  };
  const refs = [...new Set(text.match(/\bAng\s*\d+/g) ?? [])], stale = ang ? refs.filter((r) => Number(r.replace(/\D/g, "")) !== ang) : [];
  return (
    <div className="ks-blockform">
      <textarea ref={area} value={text} onChange={(e) => setText(e.target.value)} rows={Math.min(16, Math.max(4, Math.ceil(block.text.length / 90)))} aria-label="New text" />
      <p className="ks-actions">
        {quotes.length > 1 && <label className="ks-select"><span>Which lines</span><select value={target} onChange={(e) => setTarget(Number(e.target.value))}>{quotes.map((x, i) => <option key={x.at} value={i}>{x.text.slice(0, 40)}</option>)}</select></label>}
        <button type="button" className="ks-button" aria-expanded={picker} onClick={() => setPicker(!picker)}>{picker ? "Close the search" : quotes.length ? "Find the right shabad" : "Add a line of Gurbani"}</button>
      </p>
      {picker && <ShabadPicker replacing={quotes[target]?.text ?? null} onPick={put} />}
      {ang && <p className="ks-note">The lines you picked are on Ang {ang}. {stale.map((r) => <button key={r} type="button" className="ks-textbutton" onClick={() => setText(text.replace(new RegExp(`\\b${r}\\b`), `Ang ${ang}`))}>Change “{r}” to “Ang {ang}”. </button>)}{!stale.length && refs.length > 0 && "The reference here matches."}</p>}
      <label className="ks-select ks-notefield"><span>Why you changed it (optional)</span><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: wrong Ang, better source" /></label>
      {sacred && <label className="ks-check ks-gurbani"><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />I have checked the Gurbani and its Ang here against Sri Guru Granth Sahib Ji myself.</label>}
      {error && <p className="ks-warning" role="alert">{error}</p>}
      <p className="ks-actions"><button type="button" className="ks-button ks-primary" disabled={busy || text === block.text} onClick={() => save(true)}>Save change</button><button type="button" className="ks-button" disabled={busy || text === block.text} onClick={() => save(false)}>Keep for later</button><button type="button" className="ks-button" onClick={onClose}>Cancel</button></p>
    </div>
  );
}

function ShabadPicker({ replacing, onPick }: { replacing: string | null; onPick: (lines: NormalizedVerse[]) => void }) {
  const [query, setQuery] = useState(""), [found, setFound] = useState<NormalizedVerse[]>([]), [shabad, setShabad] = useState<NormalizedVerse[] | null>(null), [chosen, setChosen] = useState<number[]>([]), [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const ask = async (path: string) => { setBusy(true); setNote(null); try { const r = await fetch(`/api/banidb?${path}`), d = await r.json(); if (!d.ok) { setNote(d.error); return null; } return d; } catch { setNote("The Gurbani search needs the internet. Check your connection."); return null; } finally { setBusy(false); } };
  const search = async () => { const q = query.trim(); if (!q) return; setShabad(null); setChosen([]); const d = await ask(/^\d{1,4}$/.test(q) ? `ang=${q}` : `q=${encodeURIComponent(q)}`); setFound(d ? d.verses ?? d.ang?.verses ?? d.page?.verses ?? [] : []); };
  const openShabad = async (id: number) => { const d = await ask(`shabadId=${id}`); if (d) { setShabad(d.shabad.verses); setChosen([]); } };
  return (
    <div className="ks-picker">
      {replacing && <p className="ks-meta">These lines will be replaced: <span lang="pa">{replacing}</span></p>}
      <div className="ks-presetnew"><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void search(); } }} placeholder="First letters, words in ਗੁਰਮੁਖੀ or English, or an Ang number" aria-label="Search Gurbani" /><button type="button" className="ks-button" disabled={busy || !query.trim()} onClick={search}>{busy ? "Searching" : "Search"}</button></div>
      {note && <p className="ks-warning">{note}</p>}
      {shabad ? <><p className="ks-meta">Ang {shabad[0]?.pageNo}, {shabad[0]?.raag}, {shabad[0]?.writer}. Tick the lines you want.</p><ul className="ks-verses">{shabad.map((v) => <li key={v.verseId}><label><input type="checkbox" checked={chosen.includes(v.verseId)} onChange={() => setChosen((c) => (c.includes(v.verseId) ? c.filter((x) => x !== v.verseId) : [...c, v.verseId]))} /><span><span lang="pa">{v.gurmukhiUnicode}</span>{v.englishTranslation && <small>{v.englishTranslation} ({v.englishTranslationSource})</small>}</span></label></li>)}</ul><p className="ks-actions"><button type="button" className="ks-button ks-primary" disabled={!chosen.length} onClick={() => onPick(shabad.filter((v) => chosen.includes(v.verseId)))}>Use {chosen.length === 1 ? "this line" : "these lines"}</button><button type="button" className="ks-button" onClick={() => setShabad(null)}>Back to results</button></p></>
        : found.length > 0 && <ul className="ks-verses">{found.map((v) => <li key={v.verseId}><button type="button" onClick={() => openShabad(v.shabadId)}><span lang="pa">{v.gurmukhiUnicode}</span><small>Ang {v.pageNo}, {v.writer}, {v.raag}</small></button></li>)}</ul>}
      <p className="ks-meta">Gurbani and translations come from BaniDB.</p>
    </div>
  );
}
