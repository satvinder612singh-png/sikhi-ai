"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BadgeCheck,
  Bookmark,
  CheckCircle2,
  EyeOff,
  MessageSquare,
  Plus,
  Search,
  Send,
  ThumbsUp,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { useCurrentUserRole } from "@/lib/admin-command";
import { ArticleMarkdownRenderer } from "@/components/articles/markdown-renderer";
import { BaniDbCitationPicker } from "@/components/articles/banidb-citation-picker";
import { LibraryCitationPicker } from "@/components/library/library-citation-picker";
import { QNA_CATEGORIES, type StructuredCitation } from "@/lib/citations";
import type { SangatQuestionRecord } from "@/app/api/qna/route";
import type { SangatAnswerRecord } from "@/app/api/qna/[id]/route";
import { CmsText } from "@/components/cms/editable-text";

type QnaFilter = "all" | "unanswered" | "scholar_answered" | "bookmarked";

export function SangatQnaHub() {
  const { user } = useAuth();
  const { isScholar, isModerator, isAdmin } = useCurrentUserRole();
  const searchParams = useSearchParams();
  const draftTitleParam = searchParams.get("draftTitle") || "";
  const askParam = searchParams.get("ask") || "";
  const questionParam = searchParams.get("question") || "";

  const [questions, setQuestions] = useState<SangatQuestionRecord[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [filter, setFilter] = useState<QnaFilter>("all");
  const [category, setCategory] = useState("");
  const [searchText, setSearchText] = useState("");

  // Ask composer state
  const [showAskForm, setShowAskForm] = useState(
    Boolean(draftTitleParam || askParam === "1" || askParam === "true")
  );
  const [askTitle, setAskTitle] = useState(draftTitleParam);
  const [askBody, setAskBody] = useState("");
  const [askCategory, setAskCategory] = useState<string>(QNA_CATEGORIES[0]);
  const [askTags, setAskTags] = useState("");
  const [askCitations, setAskCitations] = useState<StructuredCitation[]>([]);
  const [showAskBaniPicker, setShowAskBaniPicker] = useState(false);
  const [askBusy, setAskBusy] = useState(false);
  const [askMsg, setAskMsg] = useState<string | null>(null);

  // Selected question detail state
  const [selectedQuestion, setSelectedQuestion] =
    useState<SangatQuestionRecord | null>(null);
  const [answers, setAnswers] = useState<SangatAnswerRecord[]>([]);
  const [bookmarked, setBookmarked] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);

  // Answer composer state
  const [answerBody, setAnswerBody] = useState("");
  const [replyParentId, setReplyParentId] = useState<string | null>(null);
  const [answerCitations, setAnswerCitations] = useState<StructuredCitation[]>(
    []
  );
  const [showAnsBaniPicker, setShowAnsBaniPicker] = useState(false);
  const [showAnsLibPicker, setShowAnsLibPicker] = useState(false);
  const [ansBusy, setAnsBusy] = useState(false);
  const [detailMsg, setDetailMsg] = useState<string | null>(null);

  const loadQuestions = useCallback(
    async (cursor?: string | null) => {
      if (cursor) setLoadingMore(true);
      else setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set("limit", "25");
        if (filter !== "all") params.set("filter", filter);
        if (category) params.set("category", category);
        if (searchText.trim()) params.set("q", searchText.trim());
        if (cursor) params.set("cursor", cursor);

        const res = await fetch(`/api/qna?${params.toString()}`, {
          cache: "no-store",
          credentials: "include",
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.ok && Array.isArray(data.questions)) {
          const list = data.questions as SangatQuestionRecord[];
          setQuestions((prev) => (cursor ? [...prev, ...list] : list));
          setNextCursor(data.nextCursor ?? null);
          setHasMore(Boolean(data.hasMore));
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [filter, category, searchText]
  );

  useEffect(() => {
    void loadQuestions(null);
  }, [loadQuestions]);

  const initialQuestionOpenedRef = React.useRef<string | null>(null);
  useEffect(() => {
    if (!questionParam || initialQuestionOpenedRef.current === questionParam) {
      return;
    }
    initialQuestionOpenedRef.current = questionParam;
    void openQuestion(questionParam);
  }, [questionParam]);

  const openQuestion = async (qid: string) => {
    setDetailLoading(true);
    setDetailMsg(null);
    setReplyParentId(null);
    try {
      const res = await fetch(`/api/qna/${encodeURIComponent(qid)}`, {
        cache: "no-store",
        credentials: "include",
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok && data.question) {
        setSelectedQuestion(data.question as SangatQuestionRecord);
        setAnswers(Array.isArray(data.answers) ? data.answers : []);
        setBookmarked(Boolean(data.bookmarked));
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const handleAskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAskBusy(true);
    setAskMsg(null);
    try {
      const res = await fetch("/api/qna", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: askTitle,
          body: askBody,
          category: askCategory,
          tags: askTags,
          citations: askCitations,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data.question) {
        setAskMsg(data?.error || "Could not post question.");
        return;
      }
      const created = data.question as SangatQuestionRecord;
      setQuestions((prev) => [created, ...prev]);
      setAskTitle("");
      setAskBody("");
      setAskTags("");
      setAskCitations([]);
      setShowAskForm(false);
      void openQuestion(created.id);
    } finally {
      setAskBusy(false);
    }
  };

  const handlePostAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuestion) return;
    setAnsBusy(true);
    setDetailMsg(null);
    try {
      const res = await fetch(
        `/api/qna/${encodeURIComponent(selectedQuestion.id)}`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            body: answerBody,
            parent_answer_id: replyParentId,
            citations: answerCitations,
          }),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data.answer) {
        setDetailMsg(data?.error || "Could not post answer.");
        return;
      }
      setAnswers((prev) => [...prev, data.answer as SangatAnswerRecord]);
      setAnswerBody("");
      setReplyParentId(null);
      setAnswerCitations([]);
    } finally {
      setAnsBusy(false);
    }
  };

  const runPatchAction = async (
    payload: Record<string, unknown>,
    onSuccess?: (data: Record<string, unknown>) => void
  ) => {
    if (!selectedQuestion) return;
    setDetailMsg(null);
    const res = await fetch(
      `/api/qna/${encodeURIComponent(selectedQuestion.id)}`,
      {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      setDetailMsg(data?.error || "Action failed.");
      return;
    }
    if (onSuccess) onSuccess(data);
  };

  // Detail View
  if (selectedQuestion) {
    const topAnswers = answers.filter((a) => !a.parent_answer_id);
    const repliesByParent = new Map<string, SangatAnswerRecord[]>();
    for (const a of answers) {
      if (a.parent_answer_id) {
        const list = repliesByParent.get(a.parent_answer_id) || [];
        list.push(a);
        repliesByParent.set(a.parent_answer_id, list);
      }
    }
    const isAuthor = Boolean(user?.id && user.id === selectedQuestion.author_uid);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedQuestion(null)}
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold hover:border-[var(--accent-primary)]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All Questions
          </button>

          <div className="flex items-center gap-2">
            {user && (
              <button
                type="button"
                onClick={() =>
                  void runPatchAction({ action: "toggle_bookmark" }, (d) =>
                    setBookmarked(Boolean(d.bookmarked))
                  )
                }
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: bookmarked
                    ? "var(--accent-primary)"
                    : "var(--border-subtle)",
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold"
              >
                <Bookmark
                  className={`w-3.5 h-3.5 ${bookmarked ? "fill-current text-gold" : ""}`}
                />
                {bookmarked ? "Saved" : "Bookmark"}
              </button>
            )}
            {isModerator && (
              <button
                type="button"
                onClick={() =>
                  void runPatchAction(
                    {
                      action: "hide_question",
                      reason: "Hidden by community moderation",
                    },
                    () => {
                      setSelectedQuestion(null);
                      void loadQuestions(null);
                    }
                  )
                }
                className="inline-flex items-center gap-1 rounded-xl border border-red-500/40 px-3 py-1.5 text-xs font-bold text-red-400 hover:bg-red-500/10"
              >
                <EyeOff className="w-3.5 h-3.5" />
                Hide
              </button>
            )}
          </div>
        </div>

        <article
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
          className="rounded-2xl border p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full border px-2.5 py-0.5 font-bold text-gold border-amber-400/40 bg-amber-400/10">
              {selectedQuestion.category}
            </span>
            <span style={{ color: "var(--theme-text-muted)" }}>
              Asked by <strong>{selectedQuestion.author_name}</strong> ·{" "}
              {new Date(selectedQuestion.created_at).toLocaleDateString()}
            </span>
          </div>

          <h1 className="font-serif text-2xl sm:text-3xl font-bold">
            {selectedQuestion.title}
          </h1>

          <ArticleMarkdownRenderer content={selectedQuestion.body} />
        </article>

        {/* Answers */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif text-xl font-bold">
              Human &amp; Scholar Responses ({answers.length})
            </h2>
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-[11px]"
            >
              Helpful marks reflect the question author&apos;s preference, not a
              universal ruling.
            </p>
          </div>

          {detailLoading ? (
            <p className="text-xs opacity-70">Loading responses…</p>
          ) : topAnswers.length === 0 ? (
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-xs italic"
            >
              No answers yet — share a thoughtful, well-cited response below.
            </p>
          ) : (
            <div className="space-y-3">
              {topAnswers.map((ans) => {
                const isHelpful =
                  selectedQuestion.helpful_answer_id === ans.id;
                const replies = repliesByParent.get(ans.id) || [];
                const canEndorse =
                  (isScholar || isAdmin) && user?.id !== ans.author_uid;
                return (
                  <div
                    key={ans.id}
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: isHelpful
                        ? "rgba(16,185,129,0.5)"
                        : "var(--border-subtle)",
                    }}
                    className="rounded-2xl border p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">{ans.author_name}</span>
                        {ans.source_type === "scholar" ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-purple-400/50 bg-purple-500/15 px-2 py-0.5 text-[10px] font-bold text-purple-300">
                            <BadgeCheck className="w-3 h-3" />
                            Verified Scholar
                          </span>
                        ) : (
                          <span className="rounded-full border border-zinc-500/40 bg-zinc-500/10 px-2 py-0.5 text-[10px] font-semibold opacity-80">
                            Community Response
                          </span>
                        )}
                        {isHelpful && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                            <CheckCircle2 className="w-3 h-3" />
                            Marked Helpful by Author
                          </span>
                        )}
                      </div>
                      <span
                        style={{ color: "var(--theme-text-muted)" }}
                        className="text-[11px]"
                      >
                        {new Date(ans.created_at).toLocaleDateString()}
                      </span>
                    </div>

                    <ArticleMarkdownRenderer content={ans.body} />

                    {ans.scholar_endorsements.length > 0 && (
                      <div className="space-y-1 pt-1">
                        <div className="flex flex-wrap gap-1.5">
                          {ans.scholar_endorsements.map((end, idx) => (
                            <span
                              key={`${end.scholar_uid}-${idx}`}
                              className="inline-flex items-center gap-1 rounded-full border border-purple-400/40 bg-purple-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-purple-300"
                            >
                              <BadgeCheck className="w-3 h-3" />
                              Endorsed by {end.scholar_name}
                            </span>
                          ))}
                        </div>
                        <p
                          style={{ color: "var(--theme-text-muted)" }}
                          className="text-[10px]"
                        >
                          Scholar endorsements reflect an individual scholar&apos;s
                          review of sources, not universal religious or historical
                          agreement.
                        </p>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-2 text-xs">
                      {user && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void runPatchAction(
                                { action: "vote_answer", answerId: ans.id },
                                (d) =>
                                  setAnswers((prev) =>
                                    prev.map((a) =>
                                      a.id === ans.id
                                        ? {
                                            ...a,
                                            upvotes: Number(d.upvotes ?? a.upvotes),
                                          }
                                        : a
                                    )
                                  )
                              )
                            }
                            style={{ borderColor: "var(--border-subtle)" }}
                            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold hover:border-[var(--accent-primary)]"
                          >
                            <ThumbsUp className="w-3 h-3" />
                            {ans.upvotes}
                          </button>

                          <button
                            type="button"
                            onClick={() => setReplyParentId(ans.id)}
                            style={{ borderColor: "var(--border-subtle)" }}
                            className="rounded-lg border px-2.5 py-1 font-semibold hover:border-[var(--accent-primary)]"
                          >
                            Reply
                          </button>
                        </>
                      )}

                      {isAuthor && (
                        <button
                          type="button"
                          onClick={() =>
                            void runPatchAction(
                              { action: "mark_helpful", answerId: ans.id },
                              (d) =>
                                setSelectedQuestion((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        helpful_answer_id:
                                          (d.helpful_answer_id as string | null) ??
                                          null,
                                      }
                                    : null
                                )
                            )
                          }
                          className="rounded-lg border border-emerald-500/40 px-2.5 py-1 font-semibold text-emerald-400 hover:bg-emerald-500/10"
                        >
                          {isHelpful ? "Unmark Helpful" : "Mark Helpful"}
                        </button>
                      )}

                      {canEndorse && (
                        <button
                          type="button"
                          onClick={() =>
                            void runPatchAction(
                              { action: "endorse_answer", answerId: ans.id },
                              (d) =>
                                setAnswers((prev) =>
                                  prev.map((a) =>
                                    a.id === ans.id && Array.isArray(d.endorsements)
                                      ? {
                                          ...a,
                                          scholar_endorsements:
                                            d.endorsements as SangatAnswerRecord["scholar_endorsements"],
                                        }
                                      : a
                                  )
                                )
                            )
                          }
                          className="rounded-lg border border-purple-400/40 px-2.5 py-1 font-semibold text-purple-300 hover:bg-purple-500/10"
                        >
                          Endorse (Scholar)
                        </button>
                      )}
                    </div>

                    {/* Threaded replies */}
                    {replies.length > 0 && (
                      <div
                        style={{ borderColor: "var(--border-subtle)" }}
                        className="mt-3 pl-4 border-l-2 space-y-2"
                      >
                        {replies.map((rep) => (
                          <div
                            key={rep.id}
                            style={{
                              backgroundColor: "var(--bg-tertiary)",
                              borderColor: "var(--border-subtle)",
                            }}
                            className="rounded-xl border p-3 text-xs space-y-1"
                          >
                            <div className="flex items-center gap-2 font-semibold">
                              <span>{rep.author_name}</span>
                              {rep.source_type === "scholar" && (
                                <span className="text-[10px] text-purple-300">
                                  · Verified Scholar
                                </span>
                              )}
                            </div>
                            <ArticleMarkdownRenderer content={rep.body} />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Post Answer Form */}
          {user ? (
            <form
              onSubmit={handlePostAnswer}
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-2xl border p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold">
                  {replyParentId
                    ? "Replying to a thread"
                    : "Share Your Answer (Markdown & Gurbani citations supported)"}
                </p>
                <div className="flex items-center gap-2">
                  {replyParentId && (
                    <button
                      type="button"
                      onClick={() => setReplyParentId(null)}
                      className="text-[11px] underline opacity-75"
                    >
                      Cancel thread reply
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowAnsBaniPicker((v) => !v);
                      setShowAnsLibPicker(false);
                    }}
                    className="rounded-lg border border-amber-400/50 bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-gold"
                  >
                    + Insert Gurbani (BaniDB)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAnsLibPicker((v) => !v);
                      setShowAnsBaniPicker(false);
                    }}
                    className="rounded-lg border border-purple-400/50 bg-purple-500/15 px-2.5 py-1 text-[11px] font-bold text-purple-300"
                  >
                    + Cite Puratan Library
                  </button>
                </div>
              </div>

              {showAnsBaniPicker && (
                <BaniDbCitationPicker
                  onSelectCitation={(cit, snippet) => {
                    setAnswerCitations((prev) => [...prev, cit]);
                    setAnswerBody((prev) => `${prev}${prev ? "\n\n" : ""}${snippet}\n\n`);
                    setShowAnsBaniPicker(false);
                  }}
                />
              )}

              {showAnsLibPicker && (
                <LibraryCitationPicker
                  onSelectCitation={(cit, snippet) => {
                    setAnswerCitations((prev) => [...prev, cit]);
                    setAnswerBody((prev) => `${prev}${prev ? " " : ""}${snippet} `);
                    setShowAnsLibPicker(false);
                  }}
                />
              )}

              <textarea
                required
                minLength={5}
                rows={4}
                value={answerBody}
                onChange={(e) => setAnswerBody(e.target.value)}
                placeholder="Write a clear, respectful, source-backed answer..."
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                className="w-full rounded-xl border px-3.5 py-2.5 text-sm"
              />
              {detailMsg && <p className="text-xs text-red-400">{detailMsg}</p>}
              <button
                type="submit"
                disabled={ansBusy}
                style={{
                  backgroundColor: "var(--accent-primary)",
                  color: "var(--cta-text)",
                }}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold hover:brightness-105 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {ansBusy ? "Posting…" : "Post Response"}
              </button>
            </form>
          ) : (
            <p className="text-xs">
              <Link href="/login?next=/qna" className="font-bold text-gold underline">
                Sign in
              </Link>{" "}
              to answer questions or bookmark discussions.
            </p>
          )}
        </section>
      </div>
    );
  }

  // List View
  return (
    <div className="space-y-6">
      {/* Header & Ask CTA */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <CmsText
            slotKey="qna.hero.eyebrow"
            label="Q&A Hero Eyebrow"
            as="p"
            defaultText="Human-Led Sangat & Scholar Q&A"
            style={{ color: "var(--accent-text, var(--accent-primary))" }}
            className="text-xs font-extrabold uppercase tracking-[0.2em]"
          />
          <CmsText
            slotKey="qna.hero.title"
            label="Q&A Hero Title"
            as="h1"
            defaultText="Ask the Sangat & Verified Scholars"
            className="font-serif text-3xl sm:text-4xl font-bold"
          />
          <CmsText
            slotKey="qna.hero.subtitle"
            label="Q&A Hero Subtitle"
            as="p"
            defaultText="Ask questions about Gurbani, Sikh history, Rehat, and Puratan texts. Answered by real Sangat members and Verified Scholars — AI is never auto-posted here."
            style={{ color: "var(--theme-text-muted)" }}
            className="text-xs sm:text-sm max-w-2xl"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowAskForm((v) => !v)}
          style={{
            backgroundColor: "var(--accent-primary)",
            color: "var(--cta-text)",
          }}
          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold hover:brightness-105"
        >
          <Plus className="w-4 h-4" />
          <CmsText
            slotKey="qna.cta.ask"
            label="Q&A Ask Button"
            as="span"
            defaultText="Ask a Question"
          />
        </button>
      </div>

      {/* Ask Form */}
      {showAskForm && (
        <form
          onSubmit={handleAskSubmit}
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
          className="rounded-2xl border p-5 space-y-3"
        >
          {!user ? (
            <p className="text-xs">
              Please{" "}
              <Link href="/login?next=/qna" className="font-bold text-gold underline">
                sign in
              </Link>{" "}
              to post a question to the Sangat.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  minLength={8}
                  value={askTitle}
                  onChange={(e) => setAskTitle(e.target.value)}
                  placeholder="Your question title (at least 8 characters) *"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                  className="sm:col-span-2 rounded-xl border px-3.5 py-2 text-sm"
                />
                <select
                  value={askCategory}
                  onChange={(e) => setAskCategory(e.target.value)}
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                  className="rounded-xl border px-3 py-2 text-xs font-semibold"
                >
                  {QNA_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowAskBaniPicker((v) => !v)}
                  className="rounded-lg border border-amber-400/50 bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-gold"
                >
                  + Cite Gurbani (BaniDB)
                </button>
              </div>

              {showAskBaniPicker && (
                <BaniDbCitationPicker
                  onSelectCitation={(cit, snippet) => {
                    setAskCitations((prev) => [...prev, cit]);
                    setAskBody((prev) => `${prev}${prev ? "\n\n" : ""}${snippet}\n\n`);
                    setShowAskBaniPicker(false);
                  }}
                />
              )}

              <textarea
                required
                minLength={15}
                rows={4}
                value={askBody}
                onChange={(e) => setAskBody(e.target.value)}
                placeholder="Provide context, what you have already read, or specific Angs/sources you are asking about..."
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                className="w-full rounded-xl border px-3.5 py-2.5 text-sm"
              />
              <input
                type="text"
                value={askTags}
                onChange={(e) => setAskTags(e.target.value)}
                placeholder="Tags (optional, comma-separated: e.g. japji, hukam, history)"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                className="w-full rounded-xl border px-3.5 py-2 text-xs"
              />
              {askMsg && <p className="text-xs text-red-400">{askMsg}</p>}
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={askBusy}
                  style={{
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {askBusy ? "Posting…" : "Post Question to Sangat"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAskForm(false)}
                  className="text-xs opacity-70 hover:opacity-100 px-3 py-2"
                >
                  Cancel
                </button>
              </div>
            </>
          )}
        </form>
      )}

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "all", label: "All Questions" },
            { id: "unanswered", label: "Unanswered" },
            { id: "scholar_answered", label: "Scholar-Answered" },
            ...(user ? [{ id: "bookmarked" as const, label: "Bookmarked" }] : []),
          ] as { id: QnaFilter; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            style={{
              backgroundColor:
                filter === tab.id ? "var(--bg-tertiary)" : "var(--bg-surface)",
              borderColor:
                filter === tab.id
                  ? "var(--accent-primary)"
                  : "var(--border-subtle)",
            }}
            className="rounded-full border px-3.5 py-1.5 text-xs font-bold"
          >
            {tab.label}
          </button>
        ))}

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
          className="rounded-full border px-3 py-1.5 text-xs font-semibold"
        >
          <option value="">All Categories</option>
          {QNA_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <div className="relative basis-full sm:basis-auto sm:flex-1 sm:min-w-[200px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-60" />
          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search recent questions..."
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            className="w-full rounded-full border pl-8 pr-3 py-1.5 text-sm sm:text-xs"
          />
        </div>
      </div>

      {(searchText.trim() || category || filter === "unanswered" || filter === "scholar_answered") && (
        <p
          style={{ color: "var(--theme-text-muted)" }}
          className="text-[11px]"
        >
          Searching/filtering the 100 most recent questions. Clear filters to
          browse older questions via full cursor pagination.
        </p>
      )}

      {/* Question Cards */}
      {loading ? (
        <p className="text-xs opacity-70 py-8 text-center">
          Loading Sangat Q&amp;A…
        </p>
      ) : questions.length === 0 ? (
        <div
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
          className="rounded-2xl border p-8 text-center space-y-2"
        >
          <CmsText
            slotKey="qna.empty.title"
            label="Q&A Empty Title"
            as="p"
            defaultText="No questions yet"
            className="font-serif text-lg font-bold"
          />
          <CmsText
            slotKey="qna.empty.description"
            label="Q&A Empty Description"
            as="p"
            defaultText="Be the first to ask the Sangat and Verified Scholars a question!"
            style={{ color: "var(--theme-text-muted)" }}
            className="text-xs"
          />
        </div>
      ) : (
        <div className="space-y-3" data-cms-locked="members">
          {questions.map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() => void openQuestion(q.id)}
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="w-full text-left rounded-2xl border p-5 hover:border-[var(--accent-primary)] transition-colors space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-2.5 py-0.5 text-[10px] font-bold text-gold">
                    {q.category}
                  </span>
                  {q.has_scholar_answer && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-purple-400/40 bg-purple-500/15 px-2 py-0.5 text-[10px] font-bold text-purple-300">
                      <BadgeCheck className="w-3 h-3" />
                      Scholar Responded
                    </span>
                  )}
                  {q.answers_count === 0 && (
                    <span className="rounded-full border border-zinc-500/40 px-2 py-0.5 text-[10px] font-semibold opacity-75">
                      Unanswered
                    </span>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 opacity-75">
                  <MessageSquare className="w-3.5 h-3.5" />
                  {q.answers_count}
                </span>
              </div>
              <h2 className="font-serif text-lg font-bold">{q.title}</h2>
              <p
                style={{ color: "var(--theme-text-muted)" }}
                className="text-xs line-clamp-2"
              >
                {q.body}
              </p>
              <p
                style={{ color: "var(--theme-text-muted)" }}
                className="text-[11px]"
              >
                Asked by {q.author_name} ·{" "}
                {new Date(q.created_at).toLocaleDateString()}
              </p>
            </button>
          ))}

          {hasMore && nextCursor && (
            <div className="text-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadQuestions(nextCursor)}
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-xl border px-4 py-2 text-xs font-bold hover:border-[var(--accent-primary)] disabled:opacity-50"
              >
                {loadingMore ? "Loading…" : "Load older questions"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
