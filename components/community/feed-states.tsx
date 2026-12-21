"use client";

import React from "react";
import { AlertTriangle, RotateCw } from "lucide-react";

/**
 * Shared loading / empty / error panels for public community feeds
 * (Publications and SikhInterest). They never show sample content: a feed
 * with nothing published says so, and a feed that failed to load says that.
 */

export function FeedLoadingState({ label, cards = 2 }: { label: string; cards?: number }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" data-feed-state="loading">
      <span className="sr-only">{label}</span>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-hidden="true">
        {Array.from({ length: cards }, (_, idx) => (
          <div
            key={idx}
            style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
            className="rounded-xl border p-6 space-y-3 animate-pulse"
          >
            <div className="h-3.5 w-28 rounded bg-current opacity-10" />
            <div className="h-6 w-3/4 rounded bg-current opacity-10" />
            <div className="h-4 w-full rounded bg-current opacity-10" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function FeedEmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <div
      data-feed-state="empty"
      style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
      className="rounded-2xl border p-8 sm:p-10 text-center space-y-3"
    >
      <p className="font-serif text-xl font-bold">{title}</p>
      {body && (
        <p style={{ color: "var(--theme-text-muted)" }} className="text-sm max-w-md mx-auto leading-relaxed">
          {body}
        </p>
      )}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function FeedErrorState({
  title,
  body,
  retryLabel,
  onRetry,
  retrying = false,
  compact = false,
}: {
  title: string;
  body?: string;
  retryLabel: string;
  onRetry: () => void;
  retrying?: boolean;
  compact?: boolean;
}) {
  return (
    <div
      role="alert"
      data-feed-state="error"
      style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
      className={
        compact
          ? "rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
          : "rounded-2xl border p-8 sm:p-10 text-center space-y-3"
      }
    >
      <div className={compact ? "flex items-center gap-2 min-w-0" : "space-y-2"}>
        <AlertTriangle
          aria-hidden="true"
          className={compact ? "h-4 w-4 shrink-0" : "h-6 w-6 mx-auto"}
          style={{ color: "var(--accent-text)" }}
        />
        <p className={compact ? "font-semibold" : "font-serif text-xl font-bold"}>{title}</p>
        {body && !compact && (
          <p style={{ color: "var(--theme-text-muted)" }} className="text-sm max-w-md mx-auto">
            {body}
          </p>
        )}
      </div>
      <div className={compact ? "" : "pt-2"}>
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold hover:border-gold disabled:opacity-50"
        >
          <RotateCw aria-hidden="true" className={`h-4 w-4 ${retrying ? "animate-spin" : ""}`} />
          {retryLabel}
        </button>
      </div>
    </div>
  );
}
