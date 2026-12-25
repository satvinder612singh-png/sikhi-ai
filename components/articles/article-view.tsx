"use client";

import type { ReactNode } from "react";
import type { ArticleRecord } from "@/lib/articles-store";
import { ArticleMarkdownRenderer } from "@/components/articles/markdown-renderer";
import { readerLabel } from "@/lib/founder/article-types";
import "./article-view.css";

export type ShownArticle = Pick<ArticleRecord, "title" | "summary_short" | "content_markdown" | "cover_image_url" | "cover_alt" | "cover_credit" | "author_name" | "category" | "tags" | "created_at" | "publication_mode" | "verification" | "reader_note" | "review_status" | "reviewed_by_name" | "status" | "source_name" | "source_url">;
const date = (iso: string) => { const at = Date.parse(iso); return Number.isFinite(at) ? new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : ""; };
const PART: Record<string, string> = { excerpt: "These are selected passages from a longer article.", reference: "Only the reference is published. The full text is not available here." };

/** How far an article has been checked, in the same words everywhere. */
export function ArticleLabel({ article }: { article: Parameters<typeof readerLabel>[0] }) {
  const { tone, label, text } = readerLabel(article);
  return <span className="av-label" data-tone={tone} title={text}>{label}</span>;
}

/** An article as readers see it. The Founder's preview uses the same component, so the two cannot differ. */
export function ArticleView({ article, textClass = "", children, cover = true }: { article: ShownArticle; textClass?: string; children?: ReactNode; cover?: boolean }) {
  const mode = article.publication_mode ?? "full", label = readerLabel(article);
  return (
    <>
      {cover && article.cover_image_url && (
        <figure className="av-cover">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={article.cover_image_url} alt={article.cover_alt || ""} />
          {article.cover_credit && <figcaption>{article.cover_credit}</figcaption>}
        </figure>
      )}
      <div className="av">
        <header>
          <p className="av-line">{article.category && <span>{article.category}</span>}<ArticleLabel article={article} />{article.status !== "published" && <span className="av-state">Not published</span>}</p>
          <h1 dir="auto">{article.title}</h1>
          {article.summary_short && <p className="av-summary" dir="auto">{article.summary_short}</p>}
          <p className="av-by">{article.author_name && <span>By {article.author_name}</span>}{date(article.created_at) && <span>{date(article.created_at)}</span>}</p>
          {(label.tone !== "community" || PART[mode] || article.reader_note) && <div className="av-note" role="note"><p>{label.text}{PART[mode] ? ` ${PART[mode]}` : ""}</p>{article.reader_note && <p dir="auto">{article.reader_note}</p>}</div>}
        </header>
        {children}
        {article.content_markdown.trim() && <div className={textClass}><ArticleMarkdownRenderer content={article.content_markdown} contents={mode === "full"} /></div>}
        {article.tags.filter((t) => t !== "Featured").length > 0 && <ul className="av-tags" aria-label="Topics">{article.tags.filter((t) => t !== "Featured").map((t) => <li key={t}>{t}</li>)}</ul>}
        {(article.source_url || (article.source_name && !/^(learn ?sikhi|sikhstacks original)$/i.test(article.source_name))) && <p className="av-source"><strong>Source</strong> {article.source_url ? <a href={article.source_url} target="_blank" rel="noopener noreferrer">{article.source_name || article.source_url}</a> : article.source_name}</p>}
      </div>
    </>
  );
}
