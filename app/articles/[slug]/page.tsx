"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { MotionConfig, motion } from "framer-motion";
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Maximize2,
  Minimize2,
  RotateCcw,
  Share2,
  ThumbsUp,
  Type,
} from "lucide-react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { ArticleMarkdownRenderer } from "@/components/articles/markdown-renderer";
import { ScholarReviewsPanel } from "@/components/articles/scholar-reviews-panel";
import { ThreadedComments } from "@/components/sikhstacks/threaded-comments";
import { VoiceReaderBar } from "@/components/interactive/voice-reader-bar";
import { useAuth } from "@/components/auth-provider";
import { useCurrentUserRole } from "@/lib/admin-command";
import type { ArticleRecord } from "@/lib/articles-store";
import { appendGuestReadingHistory } from "@/lib/daily-sikhi-content";
import {
  QuoteCardModal,
  type QuoteCardPayload,
} from "@/components/shared/quote-card-modal";

type ReaderFontSize = "standard" | "large" | "relaxed";

const ARTICLE_FEEDBACK_KEY = "learnsikhi_article_feedback_v1";

function formatLongDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  return new Date(ts).toLocaleDateString(undefined, {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export default function ArticleReaderPage() {
  const { user, authReady } = useAuth();
  return <ArticleReader key={authReady ? user?.id || "guest" : "loading"} />;
}

function ArticleReader() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug || "";
  const { user, authReady } = useAuth();
  const feedbackKey = ARTICLE_FEEDBACK_KEY + "_" + (user?.id || "guest");
  const { isAdmin } = useCurrentUserRole();
  const [article, setArticle] = useState<ArticleRecord | null>(null);
  const [allArticles, setAllArticles] = useState<ArticleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [fontSize, setFontSize] = useState<ReaderFontSize>("standard");
  const [quoteModal, setQuoteModal] = useState<QuoteCardPayload | null>(null);
  const [feedbackVote, setFeedbackVote] = useState<"helpful" | "improve" | null>(
    null
  );

  const canEditArticle = Boolean(
    article &&
      (isAdmin || (user?.id && article.author_id && user.id === article.author_id))
  );

  const loadArticle = useCallback(() => {
    if (!slug || !authReady) return;
    let active = true;
    setLoading(true);
    setError(null);
    setNotFound(false);

    void Promise.all([
      fetch(`/api/articles/${encodeURIComponent(slug)}${user ? "?preview=true" : ""}`, {
        cache: "no-store",
      }),
      fetch("/api/articles?limit=14", { cache: "no-store" }).catch(() => null),
    ])
      .then(async ([articleRes, listRes]) => {
        const data = (await articleRes.json().catch(() => null)) as {
          ok?: boolean;
          article?: ArticleRecord;
          error?: string;
        } | null;
        if (!active) return;
        if (!articleRes.ok || !data?.ok || !data.article) {
          if (articleRes.status === 404) setNotFound(true);
          setError(data?.error || "Article not found.");
          setArticle(null);
        } else {
          setArticle(data.article);
          if (authReady && !user && data.article.status === "published") appendGuestReadingHistory({
            id: `article-${data.article.slug}`,
            title: data.article.title,
            href: `/articles/${encodeURIComponent(data.article.slug)}`,
            kind: "article",
          });
        }

        if (listRes && listRes.ok) {
          const listData = (await listRes.json().catch(() => null)) as {
            articles?: ArticleRecord[];
          } | null;
          if (active && Array.isArray(listData?.articles)) {
            setAllArticles(listData.articles);
          }
        }
      })
      .catch(() => {
        if (active) setError("Unable to load article. Check your connection and retry.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, authReady, user?.id]);

  useEffect(() => {
    const cancel = loadArticle();
    return cancel;
  }, [loadArticle]);

  useEffect(() => {
    if (!focusMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFocusMode(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [focusMode]);

  useEffect(() => {
    setFeedbackVote(null);
    if (!authReady || !slug || typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(feedbackKey);
      const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
      const val = map[slug];
      if (val === "helpful" || val === "improve") {
        setFeedbackVote(val);
      }
    } catch {
      // ignore
    }
  }, [slug, authReady, feedbackKey]);

  const handleFeedback = (choice: "helpful" | "improve") => {
    if (!authReady) return;
    setFeedbackVote(choice);
    if (typeof window === "undefined" || !slug) return;
    try {
      const raw = window.localStorage.getItem(feedbackKey);
      const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
      map[slug] = choice;
      window.localStorage.setItem(feedbackKey, JSON.stringify(map));
    } catch {
      // ignore
    }
  };

  // Deterministic related recommendations using shared tags/category (zero AI)
  const relatedArticles = useMemo(() => {
    if (!article) return [];
    // Only published articles. Pre-launch samples are under editorial review.
    const pool = allArticles;
    const targetTags = new Set((article.tags || []).map((t) => t.toLowerCase()));
    return pool
      .filter((candidate) => candidate.slug !== article.slug)
      .map((candidate) => {
        let score = candidate.category === article.category ? 3 : 0;
        for (const tag of candidate.tags || []) {
          if (targetTags.has(tag.toLowerCase())) score += 2;
        }
        return { candidate, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((entry) => entry.candidate);
  }, [article, allArticles]);

  const proseSizeClass =
    fontSize === "relaxed"
      ? "text-lg sm:text-xl leading-loose"
      : fontSize === "large"
        ? "text-base sm:text-lg leading-relaxed"
        : "";

  return (
    <MotionConfig reducedMotion="user">
      <div
        style={{
          backgroundColor: focusMode ? "var(--bg-primary)" : "transparent",
          color: "var(--text-primary)",
        }}
        className="min-h-screen flex flex-col"
      >
        {!focusMode && <Header solid />}

        <main
          className={`flex-1 w-full mx-auto px-4 sm:px-6 lg:px-8 pb-28 space-y-8 ${
            focusMode ? "max-w-3xl py-6 sm:py-10" : "max-w-4xl py-10 sm:py-14"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <Link
              href="/"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="sanctuary-interactive inline-flex items-center gap-2 rounded-[var(--radius-control)] border px-4 py-2 text-sm font-semibold hover:border-gold"
            >
              <span aria-hidden="true">←</span>
              <span>Back to Home</span>
            </Link>

            {article && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setFontSize((prev) =>
                      prev === "standard"
                        ? "large"
                        : prev === "large"
                          ? "relaxed"
                          : "standard"
                    )
                  }
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border px-3 py-2 text-xs font-semibold hover:border-gold"
                  title="Adjust reading text size"
                >
                  <Type className="h-3.5 w-3.5 text-gold" />
                  Text:{" "}
                  {fontSize === "standard"
                    ? "Default"
                    : fontSize === "large"
                      ? "Large"
                      : "Relaxed"}
                </button>
                <button
                  type="button"
                  onClick={() => setFocusMode((v) => !v)}
                  aria-pressed={focusMode}
                  style={{
                    backgroundColor: focusMode
                      ? "var(--accent-primary)"
                      : "var(--bg-surface)",
                    color: focusMode
                      ? "var(--cta-text)"
                      : "var(--text-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border px-3 py-2 text-xs font-bold hover:border-gold"
                >
                  {focusMode ? (
                    <>
                      <Minimize2 className="h-3.5 w-3.5" />
                      Exit Focus Mode
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3.5 w-3.5 text-gold" />
                      Focus Mode
                    </>
                  )}
                </button>
                {article.status === "published" && article.summary_short?.trim() && <button
                  type="button"
                  onClick={() =>
                    setQuoteModal({
                      title: article.title,
                      quoteText: article.summary_short,
                      citation: `${article.author_name} • ${article.source_name || "Learn Sikhi"} (${formatLongDate(article.created_at) || "Archive"})`,
                      sourceUrl:
                        typeof window !== "undefined" ? window.location.href : "",
                    })
                  }
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border px-3 py-2 text-xs font-semibold hover:border-gold"
                >
                  <Share2 className="h-3.5 w-3.5 text-gold" />
                  Quote Card
                </button>}
                {canEditArticle && (
                  <Link
                    href={`/studio?edit=${encodeURIComponent(article.slug)}`}
                    style={{ borderColor: "var(--border-subtle)" }}
                    className="sanctuary-interactive rounded-[var(--radius-control)] border px-3.5 py-2 text-xs font-bold hover:border-gold"
                  >
                    ✎ Edit in Studio
                  </Link>
                )}
              </div>
            )}
          </div>

          {loading ? (
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-[var(--radius-card)] border p-8 sm:p-12 space-y-5 animate-pulse"
            >
              <div className="h-5 w-44 rounded-full bg-current opacity-15" />
              <div className="h-10 w-5/6 rounded-xl bg-current opacity-15" />
              <div className="h-60 w-full rounded-2xl bg-current opacity-10" />
              <div className="space-y-3">
                <div className="h-4 w-full rounded bg-current opacity-10" />
                <div className="h-4 w-11/12 rounded bg-current opacity-10" />
                <div className="h-4 w-4/5 rounded bg-current opacity-10" />
              </div>
            </div>
          ) : error || !article ? (
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="sanctuary-glass rounded-[var(--radius-card)] border p-10 text-center space-y-4"
            >
              <h1 className="font-serif text-3xl font-bold text-balance">
                {notFound || !error
                  ? "This article is not available"
                  : "The article could not load"}
              </h1>
              <p style={{ color: "var(--theme-text-muted)" }} className="text-base max-w-lg mx-auto">
                {notFound || !error
                  ? "It may not be published yet, or the link may be out of date. Every published article is listed in Publications."
                  : "This is usually a brief connection problem. Check your connection and try again."}
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                {!notFound && error && (
                  <button
                    type="button"
                    onClick={() => {
                      loadArticle();
                    }}
                    style={{ borderColor: "var(--border-subtle)" }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-control)] border px-5 py-2.5 text-sm font-semibold hover:border-gold"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Try again
                  </button>
                )}
                <Link
                  href="/publications"
                  className="sanctuary-interactive inline-flex min-h-[44px] items-center rounded-[var(--radius-control)] bg-gradient-to-r from-gold to-saffron px-6 py-2.5 text-sm font-extrabold text-on-gold"
                >
                  Browse publications
                </Link>
              </div>
            </div>
          ) : (
            <motion.article
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              style={{
                backgroundColor: focusMode
                  ? "var(--bg-primary)"
                  : "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="sanctuary-glass rounded-[var(--radius-card)] border overflow-hidden"
            >
              {!focusMode && article.cover_image_url && (
                <div className="w-full max-h-[26rem] overflow-hidden bg-zinc-950">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={article.cover_image_url}
                    alt={article.title}
                    className="w-full h-full max-h-[26rem] object-cover"
                  />
                </div>
              )}

              <div className="p-6 sm:p-10 md:p-12 space-y-8">
                <header
                  className="space-y-4 border-b pb-6"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="flex flex-wrap items-center gap-2.5 text-xs">
                    <span
                      style={{
                        backgroundColor: "var(--theme-card-darker)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--accent-text, var(--accent-primary))",
                      }}
                      className="rounded-full border px-3 py-1 font-extrabold uppercase tracking-wider"
                    >
                      Source: {article.source_name || "Learn Sikhi Original"}
                    </span>
                    <span
                      style={{
                        backgroundColor: "var(--theme-card-darker)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="rounded-full border px-3 py-1 font-bold"
                    >
                      {article.category}
                    </span>
                    {article.review_status === "independently_reviewed" && (
                      <span className="rounded-full border border-emerald-500/50 bg-emerald-500/15 px-3 py-1 font-bold text-emerald-400">
                        Independently Reviewed
                        {article.reviewed_by_name
                          ? ` · ${article.reviewed_by_name}`
                          : ""}
                      </span>
                    )}
                    {article.status !== "published" && (
                      <span className="rounded-full bg-amber-500/20 border border-amber-500 px-3 py-1 font-extrabold uppercase">
                        Status: {article.status.replace("_", " ")}
                      </span>
                    )}
                  </div>

                  <h1 className="font-serif text-3xl sm:text-5xl font-bold leading-tight tracking-tight">
                    {article.title}
                  </h1>

                  <p
                    style={{ color: "var(--theme-text-muted)" }}
                    className="text-lg sm:text-xl leading-relaxed"
                  >
                    {article.summary_short}
                  </p>

                  <div
                    style={{ color: "var(--theme-text-muted)" }}
                    className="flex flex-wrap items-center gap-3 text-sm font-medium pt-1"
                  >
                    <span>By {article.author_name}</span>
                    <span>•</span>
                    <span>{formatLongDate(article.created_at)}</span>
                  </div>
                </header>

                <VoiceReaderBar
                  title={article.title}
                  text={`${article.title}. ${article.summary_short || ""} ${article.content_markdown}`}
                  sourceKey={`article-${article.slug}`}
                  label="Listen to Essay"
                />

                <div className={proseSizeClass}>
                  <ArticleMarkdownRenderer content={article.content_markdown} />
                </div>

                {article.tags.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-4">
                    {article.tags.map((tag) => (
                      <span
                        key={tag}
                        style={{
                          backgroundColor: "var(--theme-card-darker)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-full border px-3 py-1 text-xs font-semibold"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                <footer
                  style={{
                    backgroundColor: "var(--theme-card-darker)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="rounded-2xl border border-l-4 border-l-gold p-6 space-y-3"
                >
                  <p
                    style={{ color: "var(--accent-text, var(--accent-primary))" }}
                    className="text-xs font-extrabold uppercase tracking-[0.2em]"
                  >
                    ✦ Citations &amp; References
                  </p>
                  <div className="space-y-1.5 text-sm leading-relaxed">
                    <p>
                      <strong>Primary Source Attribution:</strong>{" "}
                      {article.source_name || "Learn Sikhi Original"}
                    </p>
                    <p style={{ color: "var(--theme-text-muted)" }}>
                      Author / Contributor: {article.author_name} • Published on
                      Learn Sikhi ({formatLongDate(article.created_at)})
                    </p>
                    {article.source_url && (
                      <p className="pt-1">
                        <a
                          href={article.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            color: "var(--accent-text, var(--accent-primary))",
                          }}
                          className="font-bold underline hover:opacity-85"
                        >
                          Optional Original Reference Link (
                          {article.source_name}) ↗
                        </a>
                      </p>
                    )}
                  </div>
                </footer>
              </div>
            </motion.article>
          )}

          {/* Optional Privacy-Friendly Visitor Feedback */}
          {article && !focusMode && (
            <section
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              aria-label="Reader feedback"
            >
              <div className="space-y-0.5">
                <p className="font-serif text-base font-bold">
                  Was this resource clear and helpful?
                </p>
                <p
                  style={{ color: "var(--theme-text-muted)" }}
                  className="text-xs"
                >
                  Saved privately in this browser with zero tracking cookies.
                </p>
              </div>
              {feedbackVote ? (
                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1.5 text-emerald-500">
                    <CheckCircle2 className="h-4 w-4" />
                    Thank you for your feedback!
                  </span>
                  {feedbackVote === "improve" && (
                    <Link
                      href="/research?tab=verification"
                      className="text-gold underline font-bold"
                    >
                      Submit source correction →
                    </Link>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleFeedback("helpful")}
                    style={{ borderColor: "var(--border-subtle)" }}
                    className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold hover:border-gold"
                  >
                    <ThumbsUp className="h-3.5 w-3.5 text-gold" />
                    Yes, helpful
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFeedback("improve")}
                    style={{ borderColor: "var(--border-subtle)" }}
                    className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold hover:border-gold"
                  >
                    Suggest Improvement
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Related Articles & Contextual Study Recommendations */}
          {article && !focusMode && (
            <section
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-2xl border p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-serif text-xl font-bold flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-gold" />
                  <span>Related Readings &amp; Next Steps</span>
                </h2>
                <div className="flex flex-wrap gap-2 text-xs font-semibold">
                  <Link href="/foundations#pathways" className="text-gold hover:underline">
                    Learning Pathways →
                  </Link>
                  <Link href="/granths" className="text-gold hover:underline">
                    Granths &amp; Kirtan →
                  </Link>
                </div>
              </div>
              {relatedArticles.length === 0 ? (
                <p style={{ color: "var(--theme-text-muted)" }} className="text-xs">
                  Explore more essays on the homepage or ask scholars in the Q&amp;A forum.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {relatedArticles.map((rel) => (
                    <Link
                      key={rel.slug}
                      href={`/articles/${encodeURIComponent(rel.slug)}`}
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="rounded-xl border p-4 flex flex-col justify-between gap-2 hover:border-gold transition"
                    >
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-gold">
                          {rel.category}
                        </span>
                        <h3 className="font-serif text-sm font-bold leading-snug line-clamp-2">
                          {rel.title}
                        </h3>
                        <p
                          style={{ color: "var(--theme-text-muted)" }}
                          className="text-xs line-clamp-2"
                        >
                          {rel.summary_short}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-gold">
                        Read Article <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          )}

          {article && !focusMode && (
            <ScholarReviewsPanel
              articleSlug={article.slug}
              articleAuthorId={article.author_id}
              citations={article.citations || []}
              currentRevision={article.current_revision_number || 1}
            />
          )}

          {article && !focusMode && <ThreadedComments postId={article.id} />}
        </main>

        {!focusMode && <Footer />}

        <QuoteCardModal
          open={Boolean(quoteModal)}
          quote={quoteModal}
          onClose={() => setQuoteModal(null)}
        />
      </div>
    </MotionConfig>
  );
}
