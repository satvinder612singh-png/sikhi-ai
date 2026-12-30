"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { AdminOverviewStats } from "@/app/api/admin/overview/route";
import type { ArticleListItem } from "@/lib/founder/articles-store";
import { StatePill, useNewArticle } from "./articles-panel";
import { founder, when } from "./client";
import "./founder.css";

/** Where the Founder starts: write, edit the website, carry on, and see what is waiting. */
export function HomePanel({ stats, onOpen }: { stats: AdminOverviewStats | null; onOpen: (section: string) => void }) {
  const [recent, setRecent] = useState<ArticleListItem[] | null>(null), create = useNewArticle(), router = useRouter();
  useEffect(() => { let live = true; founder<{ articles: ArticleListItem[] }>("articles").then((d) => live && setRecent(d.articles.filter((a) => a.mine && a.state !== "archived").slice(0, 5))).catch(() => live && setRecent([])); return () => { live = false; }; }, []);
  const waiting = ([["editorial", stats?.pendingArticles?.count, "article waiting for review", "articles waiting for review"], ["applications", stats?.pendingRoleApps?.count, "application to help", "applications to help"], ["moderation", stats?.pendingReports?.count, "report from a member", "reports from members"]] as const).filter(([, n]) => (n ?? 0) > 0);
  return (
    <section className="fa fa-panel">
      <header className="fa-head"><div><h1>What would you like to do?</h1></div></header>
      <div className="fa-start">
        <button type="button" disabled={create.busy} onClick={() => void create.start()}><b>{create.busy ? "Opening…" : "Write an article"}</b><span>Start with an empty page</span></button>
        <button type="button" onClick={() => router.push("/admin/research")}><b>My Research Desk</b><span>All your research: read, write, search, upload and back up</span></button>
        <button type="button" onClick={() => onOpen("research")}><b>Use a research file</b><span>Read a dossier, or turn it into an article</span></button>
        <button type="button" onClick={() => onOpen("pages")}><b>Edit or hide a page</b><span>Change its words and pictures, or take it off the website</span></button>
        <button type="button" onClick={() => onOpen("collections")}><b>Edit a collection</b><span>Timeline, places, women of Sikh history and more</span></button>
        <button type="button" onClick={() => onOpen("articles")}><b>Remove an article</b><span>Take one off the website, or put it back</span></button>
        <button type="button" onClick={() => onOpen("websites")}><b>Remove an outside website</b><span>Choose which sites LearnSikhi names as sources</span></button>
        <button type="button" onClick={() => router.push("/dictionary/words/manage")}><b>Show or hide the dictionary</b><span>Upload the words, then switch it on for everyone</span></button>
        <button type="button" onClick={() => router.push("/gurus/manage")}><b>Research on the Gurus</b><span>Read it in private, edit it, and choose what to publish</span></button>
      </div>
      {create.problem && <p role="alert" className="fa-problem">{create.problem}</p>}
      {waiting.length > 0 && <div><h2>Waiting for you</h2><ul className="fa-list fa-tight">{waiting.map(([section, n, one, many]) => <li key={section}><button type="button" className="fa-name" onClick={() => onOpen(section)}>{n} {n === 1 ? one : many}</button></li>)}</ul></div>}
      <div><h2>Carry on writing</h2>
        {!recent ? <p role="status">Opening…</p> : !recent.length ? <p className="fa-empty">Your articles will appear here.</p> : <ul className="fa-list fa-tight">{recent.map((a) => <li key={a.id}><div><Link href={`/admin/articles/${a.id}`} className="fa-name">{a.title}</Link><p><StatePill a={a} /><span>{when(a.updated_at)}</span></p></div></li>)}</ul>}
      </div>
    </section>
  );
}
