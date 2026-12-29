"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Maximize2, Minimize2, MoveHorizontal, X } from "lucide-react";
import { HighlightButton } from "@/components/reading/highlighter";
import { ReadingLook } from "@/components/reading/reading-look";
import { PaperLinks } from "@/components/khoji/paper-links";
import { useKhojiBase, useKhojiDesign } from "@/components/khoji/preview/design-context";
import { EvidenceBadge } from "@/components/khoji/preview/record-panel";
import { num } from "@/lib/khoji-design/settings";
import type { PublicNote } from "@/lib/knowledge/public-export";
import type { ChapterPart } from "@/lib/knowledge/chapter-html";
import type { DocumentCard } from "@/lib/knowledge/views";
import type { EvidenceClassification, ResearchVisualAsset } from "@/lib/knowledge/schema";

export interface ReaderPart extends ChapterPart { key: string; label: string; from?: { slug: string; title: string } | null }
export interface ReaderSource { n: number; ref: string; title: string; author: string | null; locator: string | null; urls: string[]; establishes: string | null; inspection: string | null }
export interface ReaderClaim { id: string; ref: string | null; assertion: string; evidence: EvidenceClassification; note: string | null }
export interface ReaderRecord { id: string; label: string; hasPlace: boolean; relation: string }
export interface ReaderProps {
  /** Where the reader sits beside a panel, a reference opens there and not in a small box over the text. */
  onRef?: (ref: string) => void;
  following?: { slug: string; title: string } | null;
  preceding?: { slug: string; title: string } | null;
  document: DocumentCard & { originalTitle: string | null }; parts: ReaderPart[]; sources: ReaderSource[]; claims: ReaderClaim[]; places: ReaderRecord[]; records: ReaderRecord[]; visuals: ResearchVisualAsset[];
  related: { slug: string; title: string; why: string }[]; version: "original" | "reviewed" | "file" | "staged"; accepted: { placed: string[]; byHand: string[] }; proposed: number; find: string | null;
  /** Set in the public edition only: what a reader must know before trusting the chapter. */
  notice?: PublicNote | null;
  /** A corrected copy that waits for a person’s approval. */
  staged?: { awaiting: string[]; corrections: string[]; removed: number; added: number } | null;
}
const WIDTHS = [52, 60, 68, 78, 92];

export function Reader({ onRef, following, preceding, document: doc, parts, sources, claims, places, records, visuals, related, version, accepted, proposed, find, notice, staged }: ReaderProps) {
  const { settings } = useKhojiDesign(), base = useKhojiBase();
  const [part, setPart] = useState(notice !== undefined || find ? "whole" : parts[0].key), [width, setWidth] = useState<number | null>(null), [quiet, setQuiet] = useState(false), [progress, setProgress] = useState(0), [here, setHere] = useState<string | null>(null), [note, setNote] = useState<{ ref: string; top: number } | null>(null), [allRefs, setAllRefs] = useState(false);
  const body = useRef<HTMLDivElement>(null), shell = useRef<HTMLDivElement>(null), current = parts.find((p) => p.key === part) ?? parts[0];
  const shownSize = notice === undefined ? `${num(settings, "articleSize")}px` : "var(--read-size)", shownWidth = width ?? num(settings, "readingWidth");
  const lookup = useMemo(() => new Map<string, { kind: "source"; s: ReaderSource } | { kind: "claim"; c: ReaderClaim } | { kind: "visual"; v: ResearchVisualAsset }>([...sources.map((s) => [s.ref, { kind: "source" as const, s }] as const), ...claims.filter((c) => c.ref).map((c) => [c.ref!, { kind: "claim" as const, c }] as const), ...visuals.map((v) => [v.ref, { kind: "visual" as const, v }] as const)]), [sources, claims, visuals]);

  useEffect(() => { try { const w = Number(localStorage.getItem("khoji-width")); if (w >= 45 && w <= 100) setWidth(w); } catch { /* private window */ } }, []);
  const keep = (key: string, value: number) => { try { localStorage.setItem(key, String(value)); } catch { /* private window */ } };
  useEffect(() => {
    const onScroll = () => {
      const el = body.current;
      if (!el) return;
      const r = el.getBoundingClientRect(), span = r.height - window.innerHeight * 0.6;
      setProgress(span <= 0 ? 100 : Math.max(0, Math.min(100, ((-r.top + 120) / span) * 100)));
      let last: string | null = null;
      for (const h of el.querySelectorAll<HTMLElement>("[id]")) { if (h.getBoundingClientRect().top < 170) last = h.id; else break; }
      setHere(last);
    };
    onScroll(); window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [part]);
  useEffect(() => { const leave = (e: KeyboardEvent) => { if (e.key === "Escape") { setNote(null); setQuiet(false); } }; window.addEventListener("keydown", leave); return () => window.removeEventListener("keydown", leave); }, []);
  useEffect(() => { document.documentElement.toggleAttribute("data-khoji-quiet", quiet); return () => document.documentElement.removeAttribute("data-khoji-quiet"); }, [quiet]);

  // A search result opens at the words that were searched for.
  useEffect(() => {
    if (!find || !body.current) return;
    const walk = document.createTreeWalker(body.current, NodeFilter.SHOW_TEXT), want = find.normalize("NFC").toLowerCase();
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const i = (n.textContent ?? "").normalize("NFC").toLowerCase().indexOf(want);
      if (i === -1) continue;
      const range = document.createRange(); range.setStart(n, i); range.setEnd(n, Math.min(n.textContent!.length, i + want.length));
      const mark = document.createElement("mark"); try { range.surroundContents(mark); } catch { /* the match crosses an element */ }
      (mark.isConnected ? mark : n.parentElement!).scrollIntoView({ block: "center" });
      return;
    }
  }, [find, part]);

  const onText = useCallback((e: React.MouseEvent) => {
    const own = (e.target as HTMLElement).closest<HTMLElement>("[data-note]"); if (own) { const say = own.nextElementSibling as HTMLElement | null, open = own.getAttribute("aria-expanded") !== "true"; own.setAttribute("aria-expanded", String(open)); if (say) say.hidden = !open; return; }
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-ref]");
    if (!b) { setNote(null); return; }
    if (onRef) { onRef(b.dataset.ref!); return; }
    const top = b.getBoundingClientRect().bottom - shell.current!.getBoundingClientRect().top + 8;
    setNote((n) => (n?.ref === b.dataset.ref ? null : { ref: b.dataset.ref!, top }));
  }, [onRef]);
  const change = (key: string) => { setPart(key); setNote(null); requestAnimationFrame(() => shell.current?.scrollIntoView({ block: "start" })); };
  const goFirst = (ref: string) => body.current?.querySelector(`[data-ref="${ref}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  const open = note ? lookup.get(note.ref) : null;
  const html = useMemo(() => ({ __html: current.html }), [current.html]);
  const refs = allRefs ? sources : sources.slice(0, 6), versionLink = (v: string) => `${base}/research/${doc.slug}${v === "original" ? "" : `?version=${v}`}`;

  return (
    <div className="ks-reader" ref={shell} data-quiet={quiet || undefined} style={{ "--ks-article-size": shownSize, "--ks-measure": `${shownWidth}ch` } as React.CSSProperties}>
      <div className="ks-progress" role="progressbar" aria-label="Read so far" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${progress}%` }} /></div>
      <div className="ks-readbar">
        <Link href={`${base}/library`} className="ks-textbutton">Library</Link>
        <div className="ks-toolbuttons">
          {notice !== undefined && <HighlightButton />}
          <ReadingLook />
          <button type="button" className="ks-icon" aria-label="Change the reading width" title="Reading width" onClick={() => { const v = WIDTHS[(WIDTHS.findIndex((w) => w >= shownWidth) + 1) % WIDTHS.length]; setWidth(v); keep("khoji-width", v); }}><MoveHorizontal /></button>
          <button type="button" className="ks-button" aria-pressed={quiet} onClick={() => setQuiet(!quiet)}>{quiet ? <Minimize2 /> : <Maximize2 />}{quiet ? "Show everything" : "Just the text"}</button>
        </div>
      </div>
      <div className="ks-readgrid">
        <nav className="ks-toc" aria-label="Contents">
          {notice === undefined && parts.length > 1 && <><h2>Read as</h2><ul>{parts.map((p) => <li key={p.key}><button type="button" className="ks-textbutton" aria-current={p.key === part || undefined} onClick={() => change(p.key)}>{p.label}</button></li>)}</ul></>}
          {current.toc.length > 1 && <><h2>On this page</h2><ul>{current.toc.map((t) => <li key={t.id} data-depth={t.depth}><a href={`#${t.id}`} aria-current={here === t.id || undefined}>{t.title}</a></li>)}</ul></>}
        </nav>
        <article {...(notice !== undefined && !onRef ? { "data-hl-page": `/khoji?read=${encodeURIComponent(`doc-${doc.slug}`)}`, "data-hl-title": doc.title } : {})}>
          <header className="ks-articlehead">
            <h1>{doc.title}</h1>
            <p className="ks-badges"><span className="ks-status">{doc.isAudit ? "Audit" : doc.registerOnly ? "Register" : notice === undefined ? "Unpublished draft" : "Research draft, not yet checked"}</span><span className="ks-meta">{Math.max(1, Math.round(doc.wordCount / 230))} min read in full</span>{!doc.isAudit && notice === undefined && <Link href={`${base}/studio?tab=edit&chapter=${doc.slug}`}>Edit this chapter</Link>}</p>
            <PaperLinks chapter={doc.slug} />
            {notice !== undefined && <section className="ks-caution" aria-label="Before you read">
              <p><strong>This is a research draft.</strong> No editor has checked it yet, so please do not quote it as fact.{notice?.unopened && " Its sources had not been opened when it was written."} Read any Gurbani in a verified source, because lines here may be copied wrongly.</p>
              {notice && notice.found.length > 0 && <details open={notice.gurbani}><summary>{notice.found.length} {notice.found.length === 1 ? "mistake" : "mistakes"} already found in this chapter</summary><ul>{notice.found.map((f) => <li key={f}>{f}</li>)}</ul><p>The text has not been corrected yet. Where we could find the exact words, they carry a “Known mistake” label.</p></details>}
              {notice?.left && <p>Some passages are not shown here while they are being checked.</p>}
              {notice && notice.open > 0 && <p>{notice.open} more {notice.open === 1 ? "point waits" : "points wait"} to be checked.</p>}
            </section>}
            {doc.provenanceNote && <p className="ks-note">{doc.provenanceNote}</p>}
            {notice === undefined && (staged || proposed > 0 || accepted.placed.length + accepted.byHand.length > 0 || version !== "original") && <p className="ks-versions">
              <Link href={versionLink("original")} aria-current={version === "original" || undefined}>Original</Link>
              {accepted.placed.length + accepted.byHand.length > 0 && <Link href={versionLink("reviewed")} aria-current={version === "reviewed" || undefined}>With your accepted corrections</Link>}
              {staged && <Link href={versionLink("staged")} aria-current={version === "staged" || undefined}>Corrected copy, not approved</Link>}
              {proposed > 0 && <Link href={`${base}/studio?tab=corrections&chapter=${doc.slug}`}>{proposed} {proposed === 1 ? "correction waits" : "corrections wait"} for you</Link>}
            </p>}
            {version === "staged" && staged && <section className="ks-caution" aria-label="Before you read"><p><strong>This corrected copy is not approved.</strong> It was prepared for a person to check. {staged.awaiting.length} critical Gurbani {staged.awaiting.length === 1 ? "correction waits" : "corrections wait"} for approval ({staged.awaiting.join(", ")}). The original chapter is unchanged.</p><p>Choose “What changed” to see every line that differs: {staged.removed} taken out, {staged.added} put in.</p></section>}
            {version === "reviewed" && <p className="ks-note">{accepted.placed.length} accepted {accepted.placed.length === 1 ? "correction is" : "corrections are"} shown in this copy{accepted.placed.length > 0 && ` (${accepted.placed.join(", ")})`}. {accepted.byHand.length > 0 && `${accepted.byHand.length} more must be placed by hand: ${accepted.byHand.join(", ")}. `}The original is unchanged.</p>}
            {current.from && <p className="ks-note">This level comes from <Link href={`${base}/research/${current.from.slug}`}>{current.from.title}</Link>.</p>}
          </header>
          {notice === undefined && parts.length > 1 && <label className="ks-select ks-partselect"><span>Read as</span><select value={part} onChange={(e) => change(e.target.value)}>{parts.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}</select></label>}
          {!doc.isAudit && />\s*(<strong>)?Verified/i.test(current.html) && <p className="ks-note">“Verified” in these tables is the research’s own word. No editor has confirmed it yet.</p>}
          <div ref={body} className="ks-article" onClick={onText} dangerouslySetInnerHTML={html} />
          {(following || preceding) && <nav className="ls-turn" aria-label="Chapters in order">
            {preceding && <Link rel="prev" href={base + "/research/" + preceding.slug}><small>← Previous chapter</small>{preceding.title}</Link>}
            {following && <Link rel="next" href={base + "/research/" + following.slug}><small>Next chapter →</small>{following.title}</Link>}
          </nav>}
          {sources.length > 0 && <section className="ks-refs" aria-label="References"><h2>References</h2><ol>{refs.map((s) => <li key={s.ref} value={s.n}><details><summary>{s.author && `${s.author}, `}<em>{s.title}</em></summary>{s.locator && <p>Where: {s.locator}</p>}{s.establishes && <p>{s.establishes}</p>}{s.inspection && <p className="ks-meta">Recorded check: {s.inspection}</p>}{s.urls.map((u) => <p key={u}><a href={u} target="_blank" rel="noopener noreferrer">{u.replace(/^https?:\/\/(www\.)?/, "").slice(0, 70)}</a></p>)}{current.html.includes(`data-ref="${s.ref}"`) && <button type="button" className="ks-textbutton" onClick={() => goFirst(s.ref)}>Go to where it is cited</button>}</details></li>)}</ol>{sources.length > 6 && <button type="button" className="ks-textbutton" onClick={() => setAllRefs(!allRefs)}>{allRefs ? "Show fewer" : `Show all ${sources.length}`}</button>}</section>}
          {claims.length > 0 && <details className="ks-details"><summary>Claims and their evidence ({claims.length})</summary><ul className="ks-claims">{claims.map((c) => <li key={c.id}><p>{c.assertion}</p><EvidenceBadge value={c.evidence} />{c.note && <small>{c.note}</small>}</li>)}</ul></details>}
          {visuals.length > 0 && <details className="ks-details"><summary>Pictures recorded for this chapter ({visuals.length})</summary><ul className="ks-links">{visuals.map((v) => <li key={v.id}>{v.pageUrl && v.clearance !== "blocked" ? <a href={v.pageUrl} target="_blank" rel="noopener noreferrer">{v.title}</a> : v.title}<small>{v.licence}{v.clearance && v.clearance !== "eligible" && `. ${v.clearance === "blocked" ? "Never use" : "Not cleared for use"}: ${v.clearanceNote}`}</small></li>)}</ul></details>}
          {version !== "file" && !doc.isAudit && notice === undefined && <p className="ks-meta"><Link href={versionLink("file")}>Show the complete original file</Link>, including the research notes this page leaves out.</p>}
        </article>
        <aside className="ks-side" aria-label="Connected research">
          {places.length > 0 && <section><h2>Places</h2><ul className="ks-links">{places.slice(0, 12).map((p) => <li key={p.id}>{p.hasPlace ? <Link href={`${base}/atlas?place=${encodeURIComponent(p.id)}`}>{p.label}</Link> : p.label}</li>)}</ul></section>}
          {records.length > 0 && <section><h2>On the Knowledge Map</h2><ul className="ks-links">{records.slice(0, 12).map((p) => <li key={p.id}><Link href={`${base}/map?node=${encodeURIComponent(p.id)}`}>{p.label}</Link></li>)}</ul></section>}
          {related.length > 0 && <section><h2>Read next</h2><ul className="ks-links">{related.map((r) => <li key={r.slug}><Link href={`${base}/research/${r.slug}`}>{r.title}</Link><small>{r.why}</small></li>)}</ul></section>}
        </aside>
      </div>
      {note && <div className="ks-popover" role="dialog" aria-label={note.ref} style={{ top: note.top }}>
        <button type="button" className="ks-icon" aria-label="Close" onClick={() => setNote(null)}><X /></button>
        {!open ? <p>{note.ref} is recorded in another chapter or register.</p> : open.kind === "source" ? <><p className="ks-kind">Source {open.s.n}, {open.s.ref}</p><p><em>{open.s.title}</em>{open.s.author && `, ${open.s.author}`}</p>{open.s.locator && <p>{open.s.locator}</p>}{open.s.urls[0] && <p><a href={open.s.urls[0]} target="_blank" rel="noopener noreferrer">Open the source</a></p>}</> : open.kind === "claim" ? <><p className="ks-kind">Claim {open.c.ref}</p><p>{open.c.assertion}</p><EvidenceBadge value={open.c.evidence} /></> : <><p className="ks-kind">Picture {open.v.ref}</p><p>{open.v.title}</p><p>{open.v.licence}</p></>}
      </div>}
    </div>
  );
}
