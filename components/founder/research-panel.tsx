"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { ArticleMarkdownRenderer } from "@/components/articles/markdown-renderer";
import type { ResearchDetail, ResearchFile } from "@/lib/founder/research";
import { invalidDocument } from "@/lib/founder/research-files";
import { MISSING_RESEARCH_GAPS } from "@/lib/khoji/nanak-chronology";
import { STATUS_LABEL, type KhojiStatus } from "@/lib/khoji/types";
import { useNewArticle } from "./articles-panel";
import { founder, FounderError, messageOf } from "./client";
import "./founder.css";

const KhojiDesk = dynamic(() => import("@/components/khoji/khoji-desk").then((m) => m.KhojiDesk), { loading: () => <p role="status">Opening the records…</p> });
const statusOf = (s: string) => STATUS_LABEL[s as KhojiStatus] ?? s;
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;

export function ResearchPanel() {
  const [files, setFiles] = useState<ResearchFile[] | null>(null), [open, setOpen] = useState<string | null>(null), [records, setRecords] = useState(false), [query, setQuery] = useState(""), [problem, setProblem] = useState<{ text: string; details?: string[] } | null>(null), [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const load = useCallback(async () => { try { setFiles((await founder<{ files: ResearchFile[] }>("research")).files); } catch (e) { setProblem({ text: messageOf(e) }); } }, []);
  useEffect(() => { void load(); }, [load]);
  const add = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true); setProblem(null); setMessage("");
    const done: string[] = [];
    for (const file of list) {
      try {
        const raw = await file.text();
        if (/\.json$/i.test(file.name)) {
          let pack: unknown; try { pack = JSON.parse(raw); } catch { throw new Error("It is not a research package."); }
          const { result } = await founder<{ result: { added: number; updated: number; unchanged: number; kept: string[] } }>("research", { method: "POST", body: pack });
          done.push(`${file.name}: ${count(result.added, "entry", "entries")} added, ${result.updated} updated, ${result.unchanged} already here${result.kept.length ? `, ${result.kept.length} kept as you edited them` : ""}`);
        } else {
          const title = /^#\s+(.+)$/m.exec(raw)?.[1]?.replace(/[*_`]/g, "").trim().slice(0, 180) || file.name.replace(/\.\w+$/, ""), bad = invalidDocument({ title, markdown: raw });
          if (bad) throw new Error(bad);
          await founder("research", { method: "POST", body: { title, markdown: raw } }); done.push(`${file.name}: added as “${title}”`);
        }
      } catch (e) { setProblem({ text: `${file.name}: ${messageOf(e)}`, details: e instanceof FounderError ? (e.data.details as string[] | undefined) : undefined }); }
    }
    setMessage(done.join(". ")); setBusy(false); void load();
  };
  const shown = useMemo(() => { const q = query.trim().toLowerCase(); return (files ?? []).filter((f) => !q || `${f.title} ${f.batch}`.toLowerCase().includes(q)); }, [files, query]);
  const adder = <><button type="button" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Adding…" : "Add research files"}</button><input ref={input} type="file" className="sr-only" tabIndex={-1} aria-hidden accept=".json,.md,.markdown,.txt" multiple onChange={(e) => { void add(e.target.files); e.target.value = ""; }} /></>;

  if (open) return <ResearchReader id={open} onBack={() => { setOpen(null); void load(); }} />;
  if (records) return <section className="fa fa-panel"><button type="button" className="fa-link" onClick={() => setRecords(false)}><ArrowLeft size={17} aria-hidden />Research files</button><div className="kj-page"><KhojiDesk /></div></section>;
  return (
    <section className="fa fa-panel">
      <header className="fa-head"><div><h1>Research files</h1><p className="fa-quiet">Every dossier and comparative document, whatever its status. Only you can open them. Making an article from one never changes the file.</p></div><div className="fa-row">{adder}<button type="button" onClick={() => setRecords(true)}>Records and corrections</button></div></header>
      {(files?.length ?? 0) > 6 && <label className="fa-filter"><span className="sr-only">Search files</span><input type="search" placeholder="Search files" value={query} onChange={(e) => setQuery(e.target.value)} /></label>}
      <div aria-live="polite">{message && <p className="fa-toast">{message}</p>}{problem && <div role="alert" className="fa-problem"><p>{problem.text}</p>{problem.details && <ul>{problem.details.slice(0, 8).map((d) => <li key={d}>{d}</li>)}</ul>}</div>}</div>
      {!files && !problem ? <p role="status">Opening the files…</p> : files?.length === 0 ? <div className="fa-empty"><p>No research files have been added to this website yet.</p><p>Press “Add research files” and choose the research package (.json), or any Markdown or text file. They stay private.</p></div> : (
        <ul className="fa-list">{shown.map((f) => (
          <li key={f.id}>
            <div>{f.words ? <button type="button" className="fa-name" onClick={() => setOpen(f.id)}>{f.title}</button> : <p className="fa-name">{f.title}</p>}
              <p><span className="fa-pill" data-state={f.status === "published" ? "live" : f.status === "held" ? "off" : "draft"}>{statusOf(f.status)}</span><span>{f.words ? count(f.words, "word") : "Sources only, no text"}</span>
                {f.corrections.serious > 0 && <span className="fa-warnword">{count(f.corrections.serious, "serious correction")} open</span>}{f.corrections.other > 0 && <span>{count(f.corrections.other, f.corrections.serious ? "other correction" : "correction")} open</span>}</p>
              {f.articles.length > 0 && <p>{f.articles.map((a) => <Link key={a.id} href={`/admin/articles/${a.id}`}>Article: {a.title}{a.live ? " (on the website)" : " (draft)"}</Link>)}</p>}</div>
            {f.words ? <div className="fa-row fa-small"><button type="button" onClick={() => setOpen(f.id)}>Read</button></div> : null}
          </li>
        ))}</ul>
      )}
      <section className="fa-more" aria-labelledby="fa-missing-heading" style={{ marginTop: "1.5rem" }}>
        <h2 id="fa-missing-heading">Missing research dossiers</h2>
        <p className="fa-quiet">These original dossiers are not yet in the archive. No replacement narratives have been generated.</p>
        <ul className="fa-facts">
          {MISSING_RESEARCH_GAPS.map((g) => (
            <li key={g.id}>
              <p><b>{g.batch}: {g.title}</b> ({g.period})</p>
              <p className="fa-quiet">{g.detail}</p>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}

function ResearchReader({ id, onBack }: { id: string; onBack: () => void }) {
  const [file, setFile] = useState<ResearchDetail | null>(null), [tab, setTab] = useState<"text" | "corrections" | "sources" | "claims">("text"), [problem, setProblem] = useState("");
  const create = useNewArticle(), top = useRef<HTMLHeadingElement>(null);
  useEffect(() => { let live = true; founder<{ file: ResearchDetail }>(`research/${id}`).then((d) => { if (live) { setFile(d.file); requestAnimationFrame(() => top.current?.focus({ preventScroll: false })); } }).catch((e) => live && setProblem(messageOf(e))); return () => { live = false; }; }, [id]);
  const back = <button type="button" className="fa-link" onClick={onBack}><ArrowLeft size={17} aria-hidden />Research files</button>;
  if (!file) return <section className="fa fa-panel">{back}{problem ? <p role="alert" className="fa-problem">{problem}</p> : <p role="status">Opening the file…</p>}</section>;
  const open = file.corrections.filter((c) => c.status !== "resolved");
  const TABS = [["text", "Full text"], ["corrections", `Corrections ${file.corrections.length}`], ["sources", `Sources ${file.sources.length}`], ["claims", `Claims ${file.claims.length}`]] as const;
  return (
    <section className="fa fa-panel">
      {back}
      <header className="fa-head"><div><h1 ref={top} tabIndex={-1}>{file.title}</h1><p className="fa-quiet">Private. {statusOf(file.status)}.{open.length ? ` ${count(open.length, "correction")} open.` : ""}</p></div></header>
      <div className="fa-make"><div><b>Make an article from this file</b><p className="fa-quiet">You get a private draft to edit, shorten or publish. The file stays as it is.</p></div><div className="fa-row"><button type="button" className="fa-primary" disabled={create.busy} onClick={() => void create.start({ from: { id, part: "full" } })}>{create.busy ? "Making the draft…" : "Use the complete text"}</button>{file.hasLevels && <button type="button" disabled={create.busy} onClick={() => void create.start({ from: { id, part: "levels" } })}>Use the reader’s parts only</button>}</div>{create.problem && <p role="alert" className="fa-problem">{create.problem}</p>}</div>
      <div className="fa-tabs" role="tablist" aria-label="Parts of the file">{TABS.map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{label}</button>)}</div>
      {tab === "text" && <div className="fa-paper fa-text"><ArticleMarkdownRenderer content={file.markdown} contents /></div>}
      {tab === "corrections" && (file.corrections.length ? <ul className="fa-facts">{file.corrections.map((c) => <li key={c.id}><p><span className="fa-pill" data-state={c.status === "resolved" ? "live" : "newer"}>{c.status === "resolved" ? "Settled" : "Open"}</span> <b>{c.severity[0]?.toUpperCase()}{c.severity.slice(1)}</b> · {c.where.replace(/[*`]/g, "")}</p><ArticleMarkdownRenderer content={c.finding} />{c.correction && <><p><b>What to change</b></p><ArticleMarkdownRenderer content={c.correction} /></>}</li>)}</ul> : <p className="fa-empty">No corrections are recorded for this file.</p>)}
      {tab === "sources" && (file.sources.length ? <ul className="fa-facts">{file.sources.map((s) => <li key={s.id}><p><b>{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> : s.title}</b></p><p>{[s.creator, s.locator].filter(Boolean).join(" · ")}</p>{s.establishes && <p>Shows: {s.establishes}</p>}{s.limits && <p>Does not show: {s.limits}</p>}{s.inspection && <p className="fa-quiet">Checked: {s.inspection}</p>}</li>)}</ul> : <p className="fa-empty">No separate source list. The text may name its own.</p>)}
      {tab === "claims" && (file.claims.length ? <ul className="fa-facts">{file.claims.map((c) => <li key={c.id}><ArticleMarkdownRenderer content={c.claim} />{c.basis && <p className="fa-quiet">Rests on: {c.basis.replace(/[*`]/g, "")}</p>}{c.assessment && <p>{c.assessment.replace(/[*`]/g, "")}</p>}</li>)}</ul> : <p className="fa-empty">No separate list of claims.</p>)}
    </section>
  );
}
