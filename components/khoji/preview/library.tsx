"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { useKhojiBase, useKhojiDesign } from "@/components/khoji/preview/design-context";
import { groupChapters } from "@/lib/khoji-design/topics";
import type { DocumentCard } from "@/lib/knowledge/views";

type Result = { slug: string; hits: number; passages: { before: string; hit: string; after: string }[] };
const LEVELS = ["Quick discovery", "Understand the story", "Explore deeply", "Research desk", "Become a Khoji"];
const minutes = (w: number) => `${Math.max(1, Math.round(w / 230))} min`;
const isPa = (s: string) => /[\u0A00-\u0A7F]/.test(s);

export function Library({ documents, corrections }: { documents: DocumentCard[]; corrections: Record<string, number> }) {
  const base = useKhojiBase(), { open: published } = useKhojiDesign();
  const [query, setQuery] = useState(""), [results, setResults] = useState<Result[] | null>(null), [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { setResults(null); setState("idle"); return; }
    setState("busy");
    const stop = new AbortController(), t = setTimeout(async () => {
      try { const r = await fetch(`${published ? "/api/khoji/public-search" : "/api/khoji/search"}?q=${encodeURIComponent(q)}`, { signal: stop.signal }), d = await r.json(); if (!d.ok) throw new Error(); setResults(d.results); setState("idle"); }
      catch { if (!stop.signal.aborted) setState("failed"); }
    }, 220);
    return () => { clearTimeout(t); stop.abort(); };
  }, [query]);

  const chapters = documents.filter((d) => !d.isAudit && !d.registerOnly && !d.extendsSlugs?.length), added = (slug: string) => documents.filter((d) => d.extendsSlugs?.includes(slug));
  const by = new Map(documents.map((d) => [d.slug, d])), working = documents.filter((d) => d.isAudit || d.registerOnly), shownOnce = new Set<string>();
  const Item = ({ d }: { d: DocumentCard }) => {
    const extra = added(d.slug), open = corrections[d.slug] ?? 0;
    return (
      <li className="ks-chapter">
        <h3><Link href={`${base}/research/${d.slug}`}>{d.title}</Link></h3>
        <p>{d.summary}</p>
        <p className="ks-meta">{minutes(d.wordCount)} read{d.levelNumbers.length > 0 && <>, {d.levelNumbers.length === 5 ? "all five levels" : d.levelNumbers.map((n) => LEVELS[n - 1].toLowerCase().replace("khoji", "Khoji")).join(", ")}</>}{open > 0 && <>, <Link href={`${base}/studio?tab=corrections&chapter=${d.slug}`}>{open} proposed {open === 1 ? "correction" : "corrections"}</Link></>}</p>
        {d.provenanceNote && <p className="ks-note">{d.provenanceNote}</p>}
        {extra.length > 0 && <p className="ks-meta">More on this: {extra.map((x, i) => <React.Fragment key={x.slug}>{i > 0 && "; "}<Link href={`${base}/research/${x.slug}`}>{x.title}</Link></React.Fragment>)}</p>}
      </li>
    );
  };
  return (
    <div className="ks-page ks-library">
      <div className="ks-title"><h1>Library</h1><p>{chapters.length} chapters and {documents.filter((d) => d.extendsSlugs?.length && !d.isAudit).length} additions to them. {published ? "All of it is draft research that no editor has checked yet." : "All of it is unpublished."}</p></div>
      <div className="ks-search ks-search-wide"><Search aria-hidden="true" /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search every chapter, in English or ਗੁਰਮੁਖੀ" aria-label="Search every chapter" /></div>
      {results || state !== "idle" ? (
        <section aria-live="polite"><h2>{state === "failed" ? "The search did not work. Try again." : state === "busy" && !results ? "Searching…" : results?.length ? `Found in ${results.length} ${results.length === 1 ? "text" : "texts"}` : "Nothing found. Try another spelling."}</h2>
          <ul className="ks-chapters">{results?.map((r) => { const d = by.get(r.slug); return d ? <li key={r.slug} className="ks-chapter"><h3><Link href={`${base}/research/${r.slug}?find=${encodeURIComponent(query.trim())}`}>{d.title}</Link></h3>{r.passages.map((p, i) => <p key={i} lang={isPa(p.hit) ? "pa" : undefined}>…{p.before}<mark>{p.hit}</mark>{p.after}…</p>)}<p className="ks-meta">{r.hits} {r.hits === 1 ? "place" : "places"}{d.isAudit ? ", audit" : ""}</p></li> : null; })}</ul></section>
      ) : (
        <>
          {groupChapters(chapters).map((g) => <section key={g.id}><h2>{g.label}</h2><ul className="ks-chapters">{g.list.map((d) => <Item key={d.slug} d={d} />)}</ul></section>)}
          {chapters.some((d) => !shownOnce.has(d.slug)) && <section><h2>New research</h2><ul className="ks-chapters">{chapters.filter((d) => !shownOnce.has(d.slug)).map((d) => <Item key={d.slug} d={d} />)}</ul></section>}
          {working.length > 0 && <details className="ks-details"><summary>Audits and registers ({working.length})</summary><p>Working papers behind the chapters.</p><ul className="ks-links">{working.map((d) => <li key={d.slug}><Link href={`${base}/research/${d.slug}`}>{d.title}</Link>{d.supersededBy && <small>Replaced by a newer version</small>}</li>)}</ul></details>}
        </>
      )}
    </div>
  );
}
