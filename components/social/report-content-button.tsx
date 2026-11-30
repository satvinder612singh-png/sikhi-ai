"use client";

import React, { useState } from "react";
import { Check, Flag, Loader2, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import {
  submitModerationReport,
  type ReportTargetType,
} from "@/lib/admin-command";

const REPORT_REASONS = [
  "Hate speech or slurs",
  "Mockery / disrespect of Gurbani or Gurus",
  "Harassment or personal attack",
  "Spam, scam, or off-topic promotion",
] as const;

export function ReportContentButton({
  targetType,
  targetId,
  targetTitle,
  contentExcerpt,
  targetAuthorUid,
  targetAuthorName,
  compact = false,
}: {
  targetType: ReportTargetType;
  targetId: string;
  targetTitle: string;
  contentExcerpt: string;
  targetAuthorUid?: string | null;
  targetAuthorName?: string;
  compact?: boolean;
}) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [selectedReason, setSelectedReason] = useState<string>(REPORT_REASONS[0]);
  const [extraNote, setExtraNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) {
      setErrorMsg("Please sign in to submit a report.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const fullReason = extraNote.trim()
        ? `${selectedReason} — ${extraNote.trim()}`
        : selectedReason;
      await submitModerationReport({
        targetType,
        targetId,
        targetTitle,
        contentExcerpt,
        targetAuthorUid,
        targetAuthorName,
        reason: fullReason,
        reporterUid: user.id,
        reporterName: user.email?.split("@")[0] || "Sangat Member",
      });
      setSubmitted(true);
      setExtraNote("");
      window.setTimeout(() => {
        setOpen(false);
      }, 1200);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not submit report."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
          setErrorMsg(null);
        }}
        title="Report abusive content (respectful debates are always welcome)"
        style={
          compact
            ? { color: "var(--theme-text-muted)" }
            : {
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--card-border)",
                color: "var(--theme-text-muted)",
              }
        }
        className={
          compact
            ? "inline-flex items-center gap-1 text-xs font-medium hover:text-red-400 transition-colors"
            : "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold hover:border-red-500/50 hover:text-red-400 transition-colors"
        }
      >
        {submitted ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-500" />
            <span>Reported</span>
          </>
        ) : (
          <>
            <Flag className="h-3.5 w-3.5" />
            <span>Report</span>
          </>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Report content to LearnSikhi Sevadars"
          onClick={(e) => {
            e.stopPropagation();
            if (e.target === e.currentTarget) setOpen(false);
          }}
          className="fixed inset-0 z-[105] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: "var(--card-bg)",
              borderColor: "var(--card-border)",
              color: "var(--text-primary)",
            }}
            className="w-full max-w-md rounded-2xl border p-5 sm:p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#C59B27]">
                  Sangat Moderation
                </p>
                <h3 className="font-serif text-lg font-bold">
                  Report Abusive Content
                </h3>
                <p
                  style={{ color: "var(--theme-text-muted)" }}
                  className="text-xs mt-0.5 leading-relaxed"
                >
                  Respectful Sikh debates &amp; historical questions are always
                  welcome. Only report hate speech, Gurbani mockery, harassment,
                  or spam.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close report dialog"
                className="rounded-lg p-1 opacity-75 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {submitted ? (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs font-semibold text-emerald-500 flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0" />
                Report sent to LearnSikhi Sevadars for review. Thank you!
              </div>
            ) : !user ? (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs">
                Please sign in first to submit a moderation report.
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
                <div className="space-y-1.5">
                  {REPORT_REASONS.map((r) => (
                    <label
                      key={r}
                      style={{
                        backgroundColor:
                          selectedReason === r
                            ? "var(--card-hover)"
                            : "var(--bg-tertiary)",
                        borderColor:
                          selectedReason === r
                            ? "var(--accent-primary)"
                            : "var(--card-border)",
                      }}
                      className="flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer"
                    >
                      <input
                        type="radio"
                        name="report-reason"
                        checked={selectedReason === r}
                        onChange={() => setSelectedReason(r)}
                        className="accent-[#C59B27]"
                      />
                      <span>{r}</span>
                    </label>
                  ))}
                </div>

                <textarea
                  rows={2}
                  maxLength={240}
                  value={extraNote}
                  onChange={(e) => setExtraNote(e.target.value)}
                  placeholder="Optional context for Sevadars…"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--card-border)",
                    color: "var(--text-primary)",
                  }}
                  className="w-full rounded-xl border px-3 py-2 text-xs focus:border-[var(--accent-primary)] focus:outline-none"
                />

                {errorMsg && (
                  <p className="text-xs font-semibold text-red-400">
                    {errorMsg}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    style={{ borderColor: "var(--card-border)" }}
                    className="rounded-xl border px-3.5 py-2 text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-50"
                  >
                    {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Submit Report
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
