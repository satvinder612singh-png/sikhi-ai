"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MODES, readerLabel } from "@/lib/founder/article-types";
import type { ArticleListItem } from "@/lib/founder/articles-store";
import { founder, messageOf, when } from "./client";
import "./founder.css";

const VIEWS = { all: "All", draft: "Drafts", live: "On the website", review: "Waiting for review", archived: "Archived" } as const;
type View = keyof typeof VIEWS;
const inView = (a: ArticleListItem, v: View) => (v === "all" ? a.state !== "archived" : v === "draft" ? a.state === "draft" : v === "archived" ? a.state === "archived" || a.state === "hidden" : a.state === v);
export const STATE: Record<ArticleListItem["state"], [string, string]> = { draft: ["Draft", "draft"], live: ["On the website", "live"], review: ["Waiting for review", "newer"], hidden: ["Hidden by a moderator", "off"], archived: ["Archived", "off"] };
export const StatePill = ({ a }: { a: Pick<ArticleListItem, "state" | "changed"> }) => <span className="fa-pill" data-state={a.changed ? "newer" : STATE[a.state][1]}>{a.changed ? "On the website, with newer changes" : STATE[a.state][0]}</span>;

/** Starts an empty article and opens it. */
export function useNewArticle() {
  const router = useRouter(), [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  const start = async (body: object = {}) => {
    setBusy(true); setProblem("");
    try { const { id } = await founder<{ id: string }>("articles", { method: "POST", body }); router.push(`/admin/articles/${id}`); }
    catch (error) { setProblem(messageOf(error)); setBusy(false); }
  };
  return { start, busy, problem };
}

export function ArticlesPanel() {
  const [list, setList] = useState<ArticleListItem[] | null>(null), [view, setView] = useState<View>("all"), [query, setQuery] = useState(""), [problem, setProblem] = useState(""), [message, setMessage] = useState(""), [busy, setBusy] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const create = useNewArticle();
  const importMarkdown = async (file: File | undefined) => {
    if (!file) return;
    const raw = await file.text();
    const title = /^#\s+(.+)$/m.exec(raw)?.[1]?.replace(/[*_`]/g, "").trim().slice(0, 180) || file.name.replace(/\.\w+$/, "");
    await create.start({ import: { title, body: raw } });
  };
  const load = useCallback(async () => { try { setList((await founder<{ articles: ArticleListItem[] }>("articles")).articles); setProblem(""); } catch (e) { setProblem(messageOf(e)); } }, []);
  useEffect(() => { void load(); }, [load]);
  const shown = useMemo(() => { const q = query.trim().toLowerCase(); return (list ?? []).filter((a) => inView(a, view) && (!q || `${a.title} ${a.author_name} ${a.category}`.toLowerCase().includes(q))); }, [list, view, query]);
  const act = async (a: ArticleListItem, action: string, done: string, extra: object = {}) => {
    setBusy(a.id); setProblem(""); setMessage("");
    // Opening an article written by a member first makes the Founder's private copy, which these actions need.
    try { await founder(`articles/${a.id}`); await founder(`articles/${a.id}`, { method: "POST", body: { action, ...extra } }); setMessage(done); await load(); } catch (e) { setProblem(messageOf(e)); }
    setBusy("");
  };
  return (
    <section className="fa fa-panel">
      <header className="fa-head"><div><h1>Articles</h1><p className="fa-quiet">Everything written for LearnSikhi. Drafts are private until you publish them.</p></div><div className="fa-row"><button type="button" disabled={create.busy} onClick={() => fileInput.current?.click()}>Import Markdown</button><input ref={fileInput} type="file" className="sr-only" tabIndex={-1} aria-hidden accept=".md,.markdown,.txt" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void importMarkdown(f); }} /><button type="button" className="fa-primary" disabled={create.busy} onClick={() => void create.start()}>{create.busy ? "Opening…" : "Write an article"}</button></div></header>
      <div className="fa-filter"><div className="fa-row" role="group" aria-label="Show">{(Object.keys(VIEWS) as View[]).map((v) => { const n = (list ?? []).filter((a) => inView(a, v)).length; return <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{VIEWS[v]}{list ? ` ${n}` : ""}</button>; })}</div>
        <label><span className="sr-only">Search articles</span><input type="search" placeholder="Search by title, author or category" value={query} onChange={(e) => setQuery(e.target.value)} /></label></div>
      <div aria-live="polite">{message && <p className="fa-toast">{message}</p>}{(problem || create.problem) && <p role="alert" className="fa-problem">{problem || create.problem}</p>}</div>
      {!list && !problem ? <p role="status">Opening the articles…</p> : shown.length === 0 ? <p className="fa-empty">{list?.length ? "No article matches." : "No articles yet. Write the first one, or make one from a research file."}</p> : (
        <ul className="fa-list">{shown.map((a) => (
          <li key={a.id}>
            <div><Link href={`/admin/articles/${a.id}`} className="fa-name">{a.title}</Link>
              <p><StatePill a={a} />{a.state === "live" && <span>{MODES[a.mode].label}</span>}{a.state === "live" && <span>{readerLabel({ review_status: a.reviewed ? "independently_reviewed" : "", verification: a.verification }).label}</span>}{a.featured && <span>Featured</span>}{!a.mine && a.author_name && <span>By {a.author_name}</span>}{a.category && <span>{a.category}</span>}{a.words ? <span>{a.words.toLocaleString("en-GB")} words</span> : null}<span>{when(a.updated_at)}</span></p></div>
            <div className="fa-row fa-small">
              <Link className="fa-do" href={`/admin/articles/${a.id}`}>Edit</Link>
              {a.state === "live" && <Link className="fa-do" href={`/articles/${a.slug}`}>View</Link>}
              {a.state === "live" && <button type="button" disabled={busy === a.id} onClick={() => void act(a, "unpublish", `“${a.title}” is off the website. Its text is kept.`)}>Take down</button>}
              {a.state === "archived" ? <button type="button" disabled={busy === a.id} onClick={() => void act(a, "restore", `“${a.title}” is back as a draft.`)}>Restore</button> : a.state !== "live" && a.state !== "hidden" && <button type="button" disabled={busy === a.id} onClick={() => void act(a, "archive", `“${a.title}” is in the archive.`)}>Archive</button>}
            </div>
          </li>
        ))}</ul>
      )}
    </section>
  );
}
