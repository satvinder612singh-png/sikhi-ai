"use client";

import { entry } from "@/components/cms/use-collection";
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
import { ArticleView } from "@/components/articles/article-view";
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

export function ArticleReaderPage() {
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
              href="/sikhstacks"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="sanctuary-interactive inline-flex items-center gap-2 rounded-[var(--radius-control)] border px-4 py-2 text-sm font-semibold hover:border-gold"
            >
              <span aria-hidden="true">←</span>
              <span>All articles</span>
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
                    href={isAdmin ? `/admin/articles/${encodeURIComponent(article.id)}` : `/studio?edit=${encodeURIComponent(article.slug)}`}
                    style={{ borderColor: "var(--border-subtle)" }}
                    className="sanctuary-interactive rounded-[var(--radius-control)] border px-3.5 py-2 text-xs font-bold hover:border-gold"
                  >
                    Edit this article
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
                  ? "It may not be published yet, or the link may be out of date. Every published article is listed in SikhStacks."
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
                  href="/sikhstacks"
                  className="sanctuary-interactive inline-flex min-h-[44px] items-center rounded-[var(--radius-control)] bg-gradient-to-r from-gold to-saffron px-6 py-2.5 text-sm font-extrabold text-on-gold"
                >
                  Browse articles
                </Link>
              </div>
            </div>
          ) : (
            <motion.article
              {...entry("article", article.id)}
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
              <ArticleView article={article} textClass={proseSizeClass} cover={!focusMode}>
                {article.content_markdown.trim() && <VoiceReaderBar
                  title={article.title}
                  text={`${article.title}. ${article.summary_short || ""} ${article.content_markdown}`}
                  sourceKey={`article-${article.slug}`}
                  label="Listen to Essay"
                />}
              </ArticleView>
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
                  <Link href="/learn" className="text-gold hover:underline">
                    Education Hub →
                  </Link>
                  <Link href="/sources" className="text-gold hover:underline">
                    Primary Sources →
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
                      {...entry("article", rel.id)}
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
              checked={article.verification === "sources_checked"}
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
