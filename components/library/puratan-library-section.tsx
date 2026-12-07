"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Info,
  MessageSquare,
  PenLine,
  Plus,
  Search,
  Send,
} from "lucide-react";
import { useCurrentUserRole } from "@/lib/admin-command";
import {
  DEFAULT_PURATAN_WORKS,
  LIBRARY_CATEGORIES,
  LICENSING_LABELS,
  SOURCE_KIND_LABELS,
  type LicensingStatus,
  type LibraryCategory,
  type LibrarySourceKind,
  type PuratanLibraryWorkRecord,
} from "@/lib/puratan-library";

interface Props {
  onOpenReader?: (work: PuratanLibraryWorkRecord, mode: "bookreader" | "native") => void;
}

export function PuratanLibrarySection({ onOpenReader: _onOpenReader }: Props) {
  const { isScholar, isAdmin } = useCurrentUserRole();
  const canSubmit = isScholar || isAdmin;

  const [works, setWorks] = useState<PuratanLibraryWorkRecord[]>(
    DEFAULT_PURATAN_WORKS
  );
  const [authors, setAuthors] = useState<string[]>(() =>
    Array.from(new Set(DEFAULT_PURATAN_WORKS.map((w) => w.author))).sort()
  );
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  // Filters
  const [searchQ, setSearchQ] = useState("");
  const [category, setCategory] = useState("");
  const [authorFilter, setAuthorFilter] = useState("");
  const [sourceKind, setSourceKind] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Scholar submission form state
  const [showSubmit, setShowSubmit] = useState(false);

  // Per-card Scholar inline panel ("add_edition" | "update_metadata")
  const [cardPanel, setCardPanel] = useState<{
    workId: string;
    mode: "add_edition" | "update_metadata";
  } | null>(null);
  const [edLabel, setEdLabel] = useState("");
  const [edKind, setEdKind] = useState<LibrarySourceKind>("translation");
  const [edDate, setEdDate] = useState("");
  const [edPublisher, setEdPublisher] = useState("");
  const [edLang, setEdLang] = useState("");
  const [edTranslator, setEdTranslator] = useState("");
  const [edRef, setEdRef] = useState("");
  const [edUrl, setEdUrl] = useState("");
  const [edEmbedUrl, setEdEmbedUrl] = useState("");
  const [edLicensing, setEdLicensing] =
    useState<LicensingStatus>("public_domain");
  const [edNotes, setEdNotes] = useState("");
  const [metaCompDate, setMetaCompDate] = useState("");
  const [metaEdDate, setMetaEdDate] = useState("");
  const [metaPublisher, setMetaPublisher] = useState("");
  const [metaLang, setMetaLang] = useState("");
  const [metaRef, setMetaRef] = useState("");
  const [metaUrl, setMetaUrl] = useState("");
  const [metaContext, setMetaContext] = useState("");
  const [metaNotes, setMetaNotes] = useState("");
  const [metaDisputed, setMetaDisputed] = useState("");
  const [metaChangeNote, setMetaChangeNote] = useState("");
  const [cardBusy, setCardBusy] = useState(false);
  const [cardMsg, setCardMsg] = useState<{
    workId: string;
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const openAddEditionPanel = (work: PuratanLibraryWorkRecord) => {
    setCardMsg(null);
    setEdLabel("");
    setEdKind("translation");
    setEdDate("");
    setEdPublisher("");
    setEdLang("");
    setEdTranslator("");
    setEdRef("");
    setEdUrl("");
    setEdEmbedUrl("");
    setEdLicensing("public_domain");
    setEdNotes("");
    setCardPanel({ workId: work.id, mode: "add_edition" });
  };

  const openMetadataPanel = (work: PuratanLibraryWorkRecord) => {
    setCardMsg(null);
    setMetaCompDate(work.composition_date || "");
    setMetaEdDate(work.edition_publication_date || "");
    setMetaPublisher(work.publisher || "");
    setMetaLang(work.language_script || "");
    setMetaRef(work.manuscript_archive_ref || "");
    setMetaUrl(work.source_url || "");
    setMetaContext(work.historical_context || "");
    setMetaNotes(work.scholarly_notes || "");
    setMetaDisputed(work.disputed_notes || "");
    setMetaChangeNote("");
    setCardPanel({ workId: work.id, mode: "update_metadata" });
  };

  const handleSubmitEdition = async (
    e: React.FormEvent,
    work: PuratanLibraryWorkRecord
  ) => {
    e.preventDefault();
    setCardBusy(true);
    setCardMsg(null);
    try {
      const res = await fetch(`/api/library/${encodeURIComponent(work.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_edition",
          edition: {
            label: edLabel,
            source_kind: edKind,
            edition_date: edDate,
            publisher: edPublisher,
            language_script: edLang,
            translator_or_editor: edTranslator,
            archive_reference: edRef,
            source_url: edUrl,
            embed_url: edEmbedUrl || undefined,
            licensing_status: edLicensing,
            notes: edNotes,
          },
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setCardMsg({
          workId: work.id,
          type: "err",
          text: data?.error || "Could not submit proposed edition.",
        });
        return;
      }
      setCardPanel(null);
      setCardMsg({
        workId: work.id,
        type: "ok",
        text: "Proposed edition queued for independent editorial review. The published work and existing editions remain live.",
      });
    } finally {
      setCardBusy(false);
    }
  };

  const handleSubmitMetadata = async (
    e: React.FormEvent,
    work: PuratanLibraryWorkRecord
  ) => {
    e.preventDefault();
    setCardBusy(true);
    setCardMsg(null);
    try {
      const res = await fetch(`/api/library/${encodeURIComponent(work.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_metadata",
          composition_date: metaCompDate,
          edition_publication_date: metaEdDate,
          publisher: metaPublisher,
          language_script: metaLang,
          manuscript_archive_ref: metaRef,
          source_url: metaUrl || null,
          historical_context: metaContext,
          scholarly_notes: metaNotes,
          disputed_notes: metaDisputed,
          change_note: metaChangeNote,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setCardMsg({
          workId: work.id,
          type: "err",
          text: data?.error || "Could not submit metadata proposal.",
        });
        return;
      }
      setCardPanel(null);
      setCardMsg({
        workId: work.id,
        type: "ok",
        text: "Proposed metadata revision queued for independent editorial review. Existing approved metadata remains live until approved.",
      });
    } finally {
      setCardBusy(false);
    }
  };
  const [subTitleEn, setSubTitleEn] = useState("");
  const [subTitlePa, setSubTitlePa] = useState("");
  const [subAuthor, setSubAuthor] = useState("");
  const [subCategory, setSubCategory] = useState<LibraryCategory>(
    LIBRARY_CATEGORIES[1]
  );
  const [subSourceKind, setSubSourceKind] =
    useState<LibrarySourceKind>("printed_edition");
  const [subLicensing, setSubLicensing] =
    useState<LicensingStatus>("public_domain");
  const [subCompDate, setSubCompDate] = useState("");
  const [subEdDate, setSubEdDate] = useState("");
  const [subPublisher, setSubPublisher] = useState("");
  const [subLang, setSubLang] = useState("Punjabi (Gurmukhi script)");
  const [subRef, setSubRef] = useState("");
  const [subUrl, setSubUrl] = useState("");
  const [subEmbedUrl, setSubEmbedUrl] = useState("");
  const [subSummary, setSubSummary] = useState("");
  const [subContext, setSubContext] = useState("");
  const [subNotes, setSubNotes] = useState("");
  const [subDisputed, setSubDisputed] = useState("");
  const [subBusy, setSubBusy] = useState(false);
  const [subMsg, setSubMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const loadWorks = useCallback(
    async (cursor?: string | null) => {
      if (cursor) setLoadingMore(true);
      else setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set("limit", "24");
        if (category) params.set("category", category);
        if (authorFilter) params.set("author", authorFilter);
        if (sourceKind) params.set("sourceKind", sourceKind);
        if (searchQ.trim()) params.set("q", searchQ.trim());
        if (cursor) params.set("cursor", cursor);

        const res = await fetch(`/api/library?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.ok && Array.isArray(data.works)) {
          const list = data.works as PuratanLibraryWorkRecord[];
          setWorks((prev) => (cursor ? [...prev, ...list] : list));
          if (Array.isArray(data.authors) && !cursor) {
            setAuthors(data.authors as string[]);
          }
          setNextCursor(data.nextCursor ?? null);
          setHasMore(Boolean(data.hasMore));
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [category, authorFilter, sourceKind, searchQ]
  );

  useEffect(() => {
    void loadWorks(null);
  }, [loadWorks]);

  const handleSubmitWork = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubBusy(true);
    setSubMsg(null);
    try {
      const editions = subUrl.trim()
        ? [
            {
              label: `${SOURCE_KIND_LABELS[subSourceKind]}${subEdDate ? ` (${subEdDate})` : ""}`,
              source_kind: subSourceKind,
              edition_date: subEdDate.trim() || null,
              publisher: subPublisher.trim() || null,
              language_script: subLang.trim() || null,
              archive_reference: subRef.trim() || null,
              source_url: subUrl.trim(),
              embed_url: subEmbedUrl.trim() || null,
              licensing_status: subLicensing,
            },
          ]
        : [];

      const res = await fetch("/api/library", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title_english: subTitleEn,
          title_gurmukhi: subTitlePa,
          author: subAuthor,
          category: subCategory,
          source_kind: subSourceKind,
          licensing_status: subLicensing,
          composition_date: subCompDate,
          edition_publication_date: subEdDate,
          publisher: subPublisher,
          language_script: subLang,
          manuscript_archive_ref: subRef,
          source_url: subUrl || null,
          summary: subSummary,
          historical_context: subContext,
          scholarly_notes: subNotes,
          disputed_notes: subDisputed,
          editions,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setSubMsg({
          type: "err",
          text: data?.error || "Could not submit historical work.",
        });
        return;
      }
      setSubTitleEn("");
      setSubTitlePa("");
      setSubAuthor("");
      setSubCompDate("");
      setSubEdDate("");
      setSubPublisher("");
      setSubRef("");
      setSubUrl("");
      setSubEmbedUrl("");
      setSubSummary("");
      setSubContext("");
      setSubNotes("");
      setSubDisputed("");
      setSubMsg({
        type: "ok",
        text: "Submitted for independent editorial approval! It will appear in the public library once reviewed.",
      });
    } finally {
      setSubBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Scholar Submission Trigger */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <p
            style={{ color: "var(--accent-text, var(--accent-primary))" }}
            className="text-xs font-extrabold uppercase tracking-[0.2em]"
          >
            Puratan Literature &amp; Digital Research Library
          </p>
          <p
            style={{ color: "var(--theme-text-muted)" }}
            className="text-xs max-w-2xl leading-relaxed"
          >
            Curated Puratan Granths, manuscripts, editions, translations, and
            historical sources. Inclusion in the library does not automatically
            certify historical or theological consensus — scholars document
            provenance, disputed dating, and multiple interpretations below.
          </p>
        </div>

        {canSubmit && (
          <button
            type="button"
            onClick={() => setShowSubmit((v) => !v)}
            style={{
              backgroundColor: "var(--accent-primary)",
              color: "var(--cta-text)",
            }}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold hover:brightness-105 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Submit Historical Work (Scholar)
          </button>
        )}
      </div>

      {/* Scholar Submission Form */}
      {showSubmit && canSubmit && (
        <form
          onSubmit={handleSubmitWork}
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
          className="rounded-2xl border p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-serif text-lg font-bold">
              Submit Historical Source / Edition for Editorial Review
            </h3>
            <span className="text-[11px] opacity-70">
              External links only — no copyrighted bulk uploads
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={subTitleEn}
              onChange={(e) => setSubTitleEn(e.target.value)}
              placeholder="Title in English *"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-3 py-2 text-sm sm:text-xs"
            />
            <input
              type="text"
              value={subTitlePa}
              onChange={(e) => setSubTitlePa(e.target.value)}
              placeholder="Original Title in Gurmukhi (optional)"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-3 py-2 text-sm sm:text-xs font-gurmukhi"
            />
            <input
              type="text"
              required
              value={subAuthor}
              onChange={(e) => setSubAuthor(e.target.value)}
              placeholder="Author / Traditional Attribution *"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-3 py-2 text-sm sm:text-xs"
            />
            <select
              value={subCategory}
              onChange={(e) => setSubCategory(e.target.value as LibraryCategory)}
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-3 py-2 text-sm sm:text-xs font-semibold"
            >
              {LIBRARY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              value={subSourceKind}
              onChange={(e) =>
                setSubSourceKind(e.target.value as LibrarySourceKind)
              }
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-3 py-2 text-sm sm:text-xs font-semibold"
            >
              {(
                Object.entries(SOURCE_KIND_LABELS) as [
                  LibrarySourceKind,
                  string,
                ][]
              ).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <select
              value={subLicensing}
              onChange={(e) =>
                setSubLicensing(e.target.value as LicensingStatus)
              }
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-3 py-2 text-sm sm:text-xs font-semibold"
            >
              {(
                Object.entries(LICENSING_LABELS) as [LicensingStatus, string][]
              ).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={subCompDate}
              onChange={(e) => setSubCompDate(e.target.value)}
              placeholder="Approx. Composition Date (e.g., c. 1711 CE)"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-3 py-2 text-sm sm:text-xs"
            />
            <input
              type="text"
              value={subEdDate}
              onChange={(e) => setSubEdDate(e.target.value)}
              placeholder="Edition / Publication Date"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-3 py-2 text-sm sm:text-xs"
            />
            <input
              type="text"
              value={subPublisher}
              onChange={(e) => setSubPublisher(e.target.value)}
              placeholder="Publisher / Press"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-3 py-2 text-sm sm:text-xs"
            />
            <input
              type="text"
              value={subLang}
              onChange={(e) => setSubLang(e.target.value)}
              placeholder="Language & Script (e.g., Braj Bhasha, Gurmukhi)"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-3 py-2 text-sm sm:text-xs"
            />
            <input
              type="text"
              value={subRef}
              onChange={(e) => setSubRef(e.target.value)}
              placeholder="Manuscript / Archive Reference (shelfmark or IA ID)"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-3 py-2 text-sm sm:text-xs"
            />
            <input
              type="url"
              value={subUrl}
              onChange={(e) => setSubUrl(e.target.value)}
              placeholder="External Source URL (https://...)"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-3 py-2 text-sm sm:text-xs"
            />
            <input
              type="url"
              value={subEmbedUrl}
              onChange={(e) => setSubEmbedUrl(e.target.value)}
              placeholder="Optional Archive.org Embed URL (https://archive.org/embed/...)"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="sm:col-span-2 rounded-lg border px-3 py-2 text-sm sm:text-xs"
            />
          </div>

          <textarea
            required
            minLength={15}
            rows={2}
            value={subSummary}
            onChange={(e) => setSubSummary(e.target.value)}
            placeholder="Concise summary of the historical work *"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            className="w-full rounded-lg border px-3 py-2 text-sm sm:text-xs"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <textarea
              rows={2}
              value={subContext}
              onChange={(e) => setSubContext(e.target.value)}
              placeholder="Historical context (optional)"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="w-full rounded-lg border px-3 py-2 text-sm sm:text-xs"
            />
            <textarea
              rows={2}
              value={subDisputed}
              onChange={(e) => setSubDisputed(e.target.value)}
              placeholder="Disputed authorship, dating, or alternative scholarly interpretations (optional)"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="w-full rounded-lg border px-3 py-2 text-sm sm:text-xs"
            />
          </div>
          <textarea
            rows={2}
            value={subNotes}
            onChange={(e) => setSubNotes(e.target.value)}
            placeholder="Additional scholarly notes (optional)"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            className="w-full rounded-lg border px-3 py-2 text-sm sm:text-xs"
          />

          {subMsg && (
            <p
              className={`text-xs font-semibold ${
                subMsg.type === "ok" ? "text-emerald-400" : "text-red-400"
              }`}
            >
              {subMsg.text}
            </p>
          )}

          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={subBusy}
              style={{
                backgroundColor: "var(--accent-primary)",
                color: "var(--cta-text)",
              }}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {subBusy ? "Submitting…" : "Submit for Editorial Review"}
            </button>
            <button
              type="button"
              onClick={() => setShowSubmit(false)}
              className="text-xs opacity-70 hover:opacity-100 px-3 py-2"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative basis-full sm:basis-auto sm:flex-1 sm:min-w-[210px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-60" />
          <input
            type="search"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Search titles, Gurmukhi, authors, archive refs..."
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            className="w-full rounded-full border pl-8 pr-3 py-1.5 text-sm sm:text-xs"
          />
        </div>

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
          {LIBRARY_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={sourceKind}
          onChange={(e) => setSourceKind(e.target.value)}
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
          className="rounded-full border px-3 py-1.5 text-xs font-semibold"
        >
          <option value="">All Source Types</option>
          {(
            Object.entries(SOURCE_KIND_LABELS) as [LibrarySourceKind, string][]
          ).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>

        <select
          value={authorFilter}
          onChange={(e) => setAuthorFilter(e.target.value)}
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
          className="rounded-full border px-3 py-1.5 text-xs font-semibold max-w-[200px]"
        >
          <option value="">All Authors</option>
          {authors.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>

      {/* Works Grid */}
      {loading ? (
        <p className="text-xs opacity-70 py-8 text-center">
          Loading Puratan Digital Library…
        </p>
      ) : works.length === 0 ? (
        <div
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
          className="rounded-2xl border p-8 text-center text-xs opacity-75"
        >
          No library works matched your current filter. Clear filters to view
          all approved Puratan sources.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {works.map((work) => {
            const hasBookReader = work.editions.some((e) => Boolean(e.embed_url));
            const isExpanded = expandedId === work.id;
            return (
              <article
                key={work.id}
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-2xl border p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-tertiary)",
                        color: "var(--accent-text)",
                      }}
                      className="rounded-full border px-2.5 py-0.5 font-bold"
                    >
                      {work.category}
                    </span>
                    <span
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-tertiary)",
                        color: "var(--text-primary)",
                      }}
                      className="rounded-full border px-2.5 py-0.5 font-bold"
                    >
                      {SOURCE_KIND_LABELS[work.source_kind]}
                    </span>
                    <span
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--theme-text-muted)",
                      }}
                      className="rounded-full border px-2 py-0.5 font-semibold"
                    >
                      {LICENSING_LABELS[work.licensing_status]}
                    </span>
                    {work.review_kind === "independent_scholarly_review" && (
                      <span className="rounded-full border border-emerald-600/40 bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                        Independently Reviewed
                      </span>
                    )}
                    {work.review_kind === "administrative_publication" && (
                      <span className="rounded-full border border-sky-600/40 bg-sky-500/15 px-2 py-0.5 font-semibold text-sky-700 dark:text-sky-300">
                        Administratively Published
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="font-serif text-lg sm:text-xl font-bold leading-snug">
                      {work.title_english}
                    </h3>
                    {work.title_gurmukhi && (
                      <p
                        lang="pa"
                        style={{ color: "var(--accent-text, var(--accent-primary))" }}
                        className="font-gurmukhi text-sm sm:text-base font-bold mt-0.5"
                      >
                        {work.title_gurmukhi}
                      </p>
                    )}
                  </div>

                  <p
                    style={{ color: "var(--theme-text-muted)" }}
                    className="text-xs font-medium"
                  >
                    {work.author} · {work.composition_date}
                  </p>

                  <p className="text-xs sm:text-sm leading-relaxed">
                    {work.summary}
                  </p>

                  {/* Expandable Full Bibliographic & Critical Notes */}
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedId(isExpanded ? null : work.id)
                    }
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#C59B27] hover:underline"
                  >
                    <Info className="w-3.5 h-3.5" />
                    {isExpanded
                      ? "Hide Bibliographic & Critical Notes"
                      : `Bibliographic Metadata, Editions (${work.editions.length}) & Critical Notes`}
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {isExpanded && (
                    <div
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="rounded-xl border p-3.5 space-y-2 text-xs"
                    >
                      {work.edition_publication_date && (
                        <p>
                          <strong>Edition / Publication:</strong>{" "}
                          {work.edition_publication_date}
                        </p>
                      )}
                      {work.publisher && (
                        <p>
                          <strong>Publisher:</strong> {work.publisher}
                        </p>
                      )}
                      {work.language_script && (
                        <p>
                          <strong>Language &amp; Script:</strong>{" "}
                          {work.language_script}
                        </p>
                      )}
                      {work.manuscript_archive_ref && (
                        <p>
                          <strong>Archive / Manuscript Ref:</strong>{" "}
                          {work.manuscript_archive_ref}
                        </p>
                      )}
                      {work.historical_context && (
                        <p>
                          <strong>Historical Context:</strong>{" "}
                          {work.historical_context}
                        </p>
                      )}
                      {work.scholarly_notes && (
                        <p>
                          <strong>Scholarly Notes:</strong>{" "}
                          {work.scholarly_notes}
                        </p>
                      )}
                      {work.disputed_notes && (
                        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] leading-relaxed">
                          <strong>
                            Authorship, Dating &amp; Interpretive Perspectives:
                          </strong>{" "}
                          {work.disputed_notes}
                        </p>
                      )}
                      {work.editions.length > 0 && (
                        <div className="pt-1 space-y-1">
                          <p className="font-bold">
                            Editions &amp; Translations ({work.editions.length}):
                          </p>
                          {work.editions.map((ed) => (
                            <div
                              key={ed.id}
                              className="flex flex-wrap items-center justify-between gap-1 text-[11px]"
                            >
                              <span>
                                • {ed.label}{" "}
                                <span className="opacity-70">
                                  ({SOURCE_KIND_LABELS[ed.source_kind]})
                                </span>
                              </span>
                              <a
                                href={ed.source_url}
                                target="_blank"
                                rel="noopener noreferrer nofollow"
                                className="inline-flex items-center gap-0.5 font-semibold text-[#C59B27] hover:underline"
                              >
                                External Source
                                <ArrowUpRight className="w-3 h-3" />
                              </a>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Action Bar */}
                <div
                  style={{ borderColor: "var(--border-subtle)" }}
                  className="pt-3 border-t flex flex-wrap items-center gap-2"
                >
                  {hasBookReader && (
                    <Link
                      href={`/granths/read/${encodeURIComponent(work.id)}`}
                      style={{
                        backgroundColor: "var(--accent-primary)",
                        color: "var(--cta-text)",
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold hover:brightness-105"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      Open Full-Page Reader →
                    </Link>
                  )}
                  {(work.chapters.length > 0 || work.supports_live_ang_reader) && (
                    <Link
                      href={`/granths/read/${encodeURIComponent(work.id)}?mode=${
                        work.supports_live_ang_reader ? "ang" : "chapters"
                      }`}
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                      className="rounded-xl border px-3 py-2 text-xs font-semibold hover:border-[var(--accent-primary)]"
                    >
                      {work.supports_live_ang_reader
                        ? "Live Ang Reader"
                        : "Sample Chapters"}
                    </Link>
                  )}
                  {!hasBookReader && work.source_url && (
                    <a
                      href={work.source_url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      style={{
                        backgroundColor: "var(--accent-primary)",
                        color: "var(--cta-text)",
                      }}
                      className="inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold hover:brightness-105"
                    >
                      Open External Archive
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <Link
                    href={`/qna?draftTitle=${encodeURIComponent(`Question about ${work.title_english}`)}`}
                    style={{ borderColor: "var(--border-subtle)" }}
                    className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-semibold hover:border-[var(--accent-primary)]"
                  >
                    <MessageSquare className="w-3 h-3" />
                    Discuss in Q&amp;A
                  </Link>
                  <Link
                    href="/studio"
                    style={{ borderColor: "var(--border-subtle)" }}
                    className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-semibold hover:border-[var(--accent-primary)]"
                  >
                    <PenLine className="w-3 h-3" />
                    Cite in SikhStacks
                  </Link>
                  {canSubmit && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          cardPanel?.workId === work.id &&
                          cardPanel.mode === "add_edition"
                            ? setCardPanel(null)
                            : openAddEditionPanel(work)
                        }
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--accent-text)",
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-semibold hover:border-[var(--accent-primary)]"
                      >
                        <Plus className="w-3 h-3" />
                        Add Edition
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          cardPanel?.workId === work.id &&
                          cardPanel.mode === "update_metadata"
                            ? setCardPanel(null)
                            : openMetadataPanel(work)
                        }
                        style={{ borderColor: "var(--border-subtle)" }}
                        className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-semibold hover:border-[var(--accent-primary)]"
                      >
                        <PenLine className="w-3 h-3" />
                        Propose Metadata Update
                      </button>
                    </>
                  )}
                </div>

                {cardMsg && cardMsg.workId === work.id && (
                  <p
                    className={`text-xs font-semibold ${
                      cardMsg.type === "ok"
                        ? "text-emerald-400"
                        : "text-red-400"
                    }`}
                  >
                    {cardMsg.text}
                  </p>
                )}

                {canSubmit &&
                  cardPanel?.workId === work.id &&
                  cardPanel.mode === "add_edition" && (
                    <form
                      onSubmit={(e) => void handleSubmitEdition(e, work)}
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="rounded-xl border p-3.5 space-y-2.5 text-xs"
                    >
                      <p className="font-bold text-[#C59B27]">
                        Add Edition / Translation (Pending Independent Review)
                      </p>
                      <p className="text-[11px] opacity-75">
                        The live work and existing editions remain available while
                        this addition awaits editorial review.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          required
                          value={edLabel}
                          onChange={(e) => setEdLabel(e.target.value)}
                          placeholder="Edition label * (e.g. 1998 English Translation)"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                        />
                        <select
                          value={edKind}
                          onChange={(e) =>
                            setEdKind(e.target.value as LibrarySourceKind)
                          }
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                        >
                          {(
                            Object.entries(SOURCE_KIND_LABELS) as [
                              LibrarySourceKind,
                              string,
                            ][]
                          ).map(([k, l]) => (
                            <option key={k} value={k}>
                              {l}
                            </option>
                          ))}
                        </select>
                        <input
                          required
                          type="url"
                          value={edUrl}
                          onChange={(e) => setEdUrl(e.target.value)}
                          placeholder="External source URL * (https://...)"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                        />
                        <input
                          type="url"
                          value={edEmbedUrl}
                          onChange={(e) => setEdEmbedUrl(e.target.value)}
                          placeholder="Archive.org BookReader embed URL (optional)"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                        />
                        <input
                          value={edDate}
                          onChange={(e) => setEdDate(e.target.value)}
                          placeholder="Publication date (e.g. 1967)"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                        />
                        <input
                          value={edPublisher}
                          onChange={(e) => setEdPublisher(e.target.value)}
                          placeholder="Publisher / Archive institution"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                        />
                        <input
                          value={edLang}
                          onChange={(e) => setEdLang(e.target.value)}
                          placeholder="Language & script (e.g. English / Gurmukhi)"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                        />
                        <input
                          value={edTranslator}
                          onChange={(e) => setEdTranslator(e.target.value)}
                          placeholder="Translator / Editor (optional)"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                        />
                        <input
                          value={edRef}
                          onChange={(e) => setEdRef(e.target.value)}
                          placeholder="Manuscript / Archive call number"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                        />
                        <select
                          value={edLicensing}
                          onChange={(e) =>
                            setEdLicensing(e.target.value as LicensingStatus)
                          }
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                        >
                          {(
                            Object.entries(LICENSING_LABELS) as [
                              LicensingStatus,
                              string,
                            ][]
                          ).map(([k, l]) => (
                            <option key={k} value={k}>
                              {l}
                            </option>
                          ))}
                        </select>
                      </div>
                      <textarea
                        rows={2}
                        value={edNotes}
                        onChange={(e) => setEdNotes(e.target.value)}
                        placeholder="Edition notes (e.g. foliation, translation methodology)"
                        style={{
                          backgroundColor: "var(--bg-secondary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                        className="w-full rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={cardBusy}
                          style={{
                            backgroundColor: "var(--accent-primary)",
                            color: "var(--cta-text)",
                          }}
                          className="rounded-lg px-3.5 py-1.5 text-xs font-bold disabled:opacity-50"
                        >
                          {cardBusy ? "Submitting…" : "Propose Edition"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCardPanel(null)}
                          className="px-2.5 py-1.5 text-xs opacity-70 hover:opacity-100"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                {canSubmit &&
                  cardPanel?.workId === work.id &&
                  cardPanel.mode === "update_metadata" && (
                    <form
                      onSubmit={(e) => void handleSubmitMetadata(e, work)}
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="rounded-xl border p-3.5 space-y-2.5 text-xs"
                    >
                      <p className="font-bold text-[#C59B27]">
                        Propose Metadata Update (Pending Independent Review)
                      </p>
                      <p className="text-[11px] opacity-75">
                        Approved bibliographic details remain live until your
                        proposed revision is reviewed.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          value={metaCompDate}
                          onChange={(e) => setMetaCompDate(e.target.value)}
                          placeholder="Approx. composition date"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                        />
                        <input
                          value={metaEdDate}
                          onChange={(e) => setMetaEdDate(e.target.value)}
                          placeholder="Edition / publication date"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                        />
                        <input
                          value={metaPublisher}
                          onChange={(e) => setMetaPublisher(e.target.value)}
                          placeholder="Publisher"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                        />
                        <input
                          value={metaLang}
                          onChange={(e) => setMetaLang(e.target.value)}
                          placeholder="Language & script"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                        />
                        <input
                          value={metaRef}
                          onChange={(e) => setMetaRef(e.target.value)}
                          placeholder="Manuscript / archive reference"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                        />
                        <input
                          type="url"
                          value={metaUrl}
                          onChange={(e) => setMetaUrl(e.target.value)}
                          placeholder="External source URL (https://...)"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={metaContext}
                        onChange={(e) => setMetaContext(e.target.value)}
                        placeholder="Historical context"
                        style={{
                          backgroundColor: "var(--bg-secondary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                        className="w-full rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                      />
                      <textarea
                        rows={2}
                        value={metaNotes}
                        onChange={(e) => setMetaNotes(e.target.value)}
                        placeholder="Scholarly notes"
                        style={{
                          backgroundColor: "var(--bg-secondary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                        className="w-full rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                      />
                      <textarea
                        rows={2}
                        value={metaDisputed}
                        onChange={(e) => setMetaDisputed(e.target.value)}
                        placeholder="Disputed authorship, dating, or alternative interpretations"
                        style={{
                          backgroundColor: "var(--bg-secondary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                        className="w-full rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                      />
                      <input
                        value={metaChangeNote}
                        onChange={(e) => setMetaChangeNote(e.target.value)}
                        placeholder="Brief summary of proposed changes (for reviewers)"
                        style={{
                          backgroundColor: "var(--bg-secondary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                        className="w-full rounded-lg border px-2.5 py-1.5 text-sm sm:text-xs"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={cardBusy}
                          style={{
                            backgroundColor: "var(--accent-primary)",
                            color: "var(--cta-text)",
                          }}
                          className="rounded-lg px-3.5 py-1.5 text-xs font-bold disabled:opacity-50"
                        >
                          {cardBusy ? "Submitting…" : "Propose Revision"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCardPanel(null)}
                          className="px-2.5 py-1.5 text-xs opacity-70 hover:opacity-100"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
              </article>
            );
          })}
        </div>
      )}

      {hasMore && nextCursor && (
        <div className="text-center pt-2">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => void loadWorks(nextCursor)}
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-xl border px-4 py-2 text-xs font-bold hover:border-[var(--accent-primary)] disabled:opacity-50"
          >
            {loadingMore ? "Loading…" : "Load more historical works"}
          </button>
        </div>
      )}
    </div>
  );
}
