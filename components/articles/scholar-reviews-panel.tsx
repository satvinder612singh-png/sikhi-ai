"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowUpRight,
  BadgeCheck,
  BookOpen,
  ChevronDown,
  ChevronUp,
  History,
  Send,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { useCurrentUserRole } from "@/lib/admin-command";
import {
  CITATION_TYPE_LABELS,
  type StructuredCitation,
} from "@/lib/citations";
import type { ArticleRevisionRecord } from "@/lib/articles-store";
import type {
  ScholarReviewNoteRecord,
  ScholarReviewType,
} from "@/app/api/articles/[slug]/reviews/route";

const REVIEW_TYPE_LABELS: Record<
  ScholarReviewType,
  { label: string; badgeClass: string }
> = {
  source_verification: {
    label: "Source Verification",
    badgeClass: "border-emerald-500/40 bg-emerald-500/15 text-emerald-400",
  },
  historical_context: {
    label: "Historical Context",
    badgeClass: "border-sky-500/40 bg-sky-500/15 text-sky-400",
  },
  alternative_interpretation: {
    label: "Alternative Interpretation",
    badgeClass: "border-purple-400/50 bg-purple-500/15 text-purple-300",
  },
  suggested_correction: {
    label: "Suggested Correction",
    badgeClass: "border-amber-500/50 bg-amber-500/15 text-amber-400",
  },
};

interface Props {
  articleSlug: string;
  articleAuthorId: string | null;
  citations: StructuredCitation[];
  currentRevision: number;
  /** The editor has checked the sources, which the article already says. */
  checked?: boolean;
}

export function ScholarReviewsPanel({
  articleSlug,
  articleAuthorId,
  citations,
  currentRevision,
  checked = false,
}: Props) {
  const { user } = useAuth();
  const { isScholar, isAdmin } = useCurrentUserRole();
  const [reviews, setReviews] = useState<ScholarReviewNoteRecord[]>([]);
  const [revisions, setRevisions] = useState<ArticleRevisionRecord[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  // New review note form (Verified Scholars & Founders, non-author only)
  const [reviewType, setReviewType] =
    useState<ScholarReviewType>("historical_context");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const isOwnArticle = Boolean(
    user?.id && articleAuthorId && user.id === articleAuthorId
  );
  const canSubmitReview = Boolean((isScholar || isAdmin) && !isOwnArticle);

  useEffect(() => {
    let active = true;
    fetch(`/api/articles/${encodeURIComponent(articleSlug)}/reviews`, {
      cache: "no-store",
      credentials: "include",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.ok) return;
        if (Array.isArray(data.reviews)) {
          setReviews(data.reviews as ScholarReviewNoteRecord[]);
        }
        if (Array.isArray(data.revisions)) {
          setRevisions(data.revisions as ArticleRevisionRecord[]);
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [articleSlug]);

  const handleSubmitNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (note.trim().length < 10) return;
    setSubmitting(true);
    setMsg(null);
    try {
      const res = await fetch(
        `/api/articles/${encodeURIComponent(articleSlug)}/reviews`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            review_type: reviewType,
            note: note.trim(),
          }),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data.review) {
        setMsg({
          type: "err",
          text: data?.error || "Could not post scholarly review note.",
        });
        return;
      }
      setReviews((prev) => [data.review as ScholarReviewNoteRecord, ...prev]);
      setNote("");
      setMsg({
        type: "ok",
        text: `Independent note attached to Revision #${currentRevision}.`,
      });
    } catch {
      setMsg({ type: "err", text: "Network error submitting review note." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Structured Multi-Source Bibliography */}
      {citations.length > 0 && (
        <section
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
          className="rounded-2xl border p-6 space-y-3"
        >
          <h2 className="font-serif text-xl font-bold flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-gold" />
            Primary &amp; Scholarly Citations ({citations.length})
          </h2>
          <ol className="space-y-2.5 text-xs sm:text-sm">
            {citations.map((cit, idx) => (
              <li
                key={cit.id || idx}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-xl border p-3.5 space-y-1"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-gold">[{idx + 1}]</span>
                  <span className="rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase opacity-80">
                    {CITATION_TYPE_LABELS[cit.type]}
                  </span>
                  {cit.verification_source === "banidb_verified" ? (
                    <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                      BaniDB Text Retrieved
                    </span>
                  ) : checked ? null : (
                    <span className="rounded-full border border-zinc-500/40 bg-zinc-500/10 px-2 py-0.5 text-[10px] font-semibold opacity-75">
                      Author-Submitted (Unverified)
                    </span>
                  )}
                  <span className="font-bold">{cit.title}</span>
                </div>
                {cit.gurmukhi_quote && (
                  <p
                    lang="pa"
                    className="font-gurmukhi text-base font-bold pt-1 leading-relaxed"
                  >
                    {cit.gurmukhi_quote}
                  </p>
                )}
                <p style={{ color: "var(--theme-text-muted)" }} className="text-xs">
                  {[
                    cit.author,
                    cit.edition,
                    cit.year,
                    cit.page ? `p. ${cit.page}` : null,
                    cit.ang ? `SGGS Ang ${cit.ang}` : null,
                    cit.shabad_id ? `Shabad #${cit.shabad_id}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {cit.url && (
                  <a
                    href={cit.url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    style={{ color: "var(--accent-text, var(--accent-primary))" }}
                    className="inline-flex items-center gap-1 text-xs font-semibold underline hover:opacity-80"
                  >
                    View Reference Source
                    <ArrowUpRight className="w-3 h-3" />
                  </a>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Independent Scholarly Perspectives & Reviews */}
      <section
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
        className="rounded-2xl border p-6 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-serif text-xl font-bold flex items-center gap-2">
              <BadgeCheck className="w-4 h-4 text-purple-400" />
              Scholarly Perspectives &amp; Independent Notes ({reviews.length})
            </h2>
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-xs leading-relaxed"
            >
              Multiple scholarly perspectives may coexist respectfully. A
              scholar&apos;s note reflects an independent source check or
              interpretation, not universal religious or historical agreement.
            </p>
          </div>
          {revisions.length > 0 && (
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold hover:border-[var(--accent-primary)]"
            >
              <History className="w-3.5 h-3.5" />
              Revision #{currentRevision} ({revisions.length})
              {showHistory ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>

        {showHistory && revisions.length > 0 && (
          <div
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-xl border p-3.5 space-y-2 text-xs"
          >
            <p className="font-bold uppercase tracking-wider text-[10px] opacity-75">
              Article Revision History (Original Authorship Preserved)
            </p>
            {revisions.map((rev) => (
              <div
                key={rev.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b last:border-b-0 pb-1.5 last:pb-0"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div>
                  <span className="font-bold">Rev #{rev.revision_number}</span>
                  {" — "}
                  <span>{rev.title}</span>
                  <span className="opacity-65">
                    {" "}
                    ({rev.citations_count} citations)
                  </span>
                </div>
                <span style={{ color: "var(--theme-text-muted)" }}>
                  {new Date(rev.created_at).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        )}

        {reviews.length === 0 ? (
          <p
            style={{ color: "var(--theme-text-muted)" }}
            className="text-xs italic"
          >
            No independent scholarly notes attached yet.
          </p>
        ) : (
          <div className="space-y-3">
            {reviews.map((rev) => {
              const meta = REVIEW_TYPE_LABELS[rev.review_type];
              return (
                <article
                  key={rev.id}
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="rounded-xl border p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold inline-flex items-center gap-1">
                        <BadgeCheck className="w-3.5 h-3.5 text-purple-400" />
                        {rev.reviewer_name}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <span
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-[11px]"
                    >
                      {rev.matches_current_revision
                        ? `Reviewed Rev #${rev.reviewed_revision_number}`
                        : `From earlier Rev #${rev.reviewed_revision_number} (current: #${currentRevision})`}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">
                    {rev.note}
                  </p>
                </article>
              );
            })}
          </div>
        )}

        {canSubmitReview && (
          <form
            onSubmit={handleSubmitNote}
            style={{ borderColor: "var(--border-subtle)" }}
            className="pt-4 border-t space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold">
                Add Independent Scholarly Note (Rev #{currentRevision})
              </p>
              <select
                value={reviewType}
                onChange={(e) =>
                  setReviewType(e.target.value as ScholarReviewType)
                }
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                className="rounded-lg border px-2.5 py-1 text-xs font-semibold"
              >
                <option value="source_verification">Source Verification</option>
                <option value="historical_context">Historical Context</option>
                <option value="alternative_interpretation">
                  Alternative Interpretation
                </option>
                <option value="suggested_correction">
                  Suggested Correction
                </option>
              </select>
            </div>
            <textarea
              required
              minLength={10}
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Share source verification, historical context, an alternative interpretation, or a respectful suggested correction..."
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="w-full rounded-xl border px-3 py-2 text-xs sm:text-sm"
            />
            {msg && (
              <p
                className={`text-xs font-medium ${
                  msg.type === "ok" ? "text-emerald-400" : "text-red-400"
                }`}
              >
                {msg.text}
              </p>
            )}
            <button
              type="submit"
              disabled={submitting}
              style={{
                backgroundColor: "var(--accent-primary)",
                color: "var(--cta-text)",
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold hover:brightness-105 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {submitting ? "Posting…" : "Attach Independent Note"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
