"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BookMarked,
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  Info,
  Network,
  ScanText,
  StickyNote,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import {
  exportCitationsBibTeX,
  exportCitationsRIS,
  formatCitationChicago,
  formatCitationHarvard,
  formatCitationMla,
  type StructuredCitation,
} from "@/lib/citations";
import {
  LICENSING_LABELS,
  SOURCE_KIND_LABELS,
  type PuratanEditionRecord,
  type PuratanLibraryWorkRecord,
} from "@/lib/puratan-library";
import {
  buildReaderDeepLink,
  formatByteSize,
  formatScholarlyPageSummary,
  getRelatedKnowledgeNodesForWork,
  resolvePrintedPageDisplay,
  type InternetArchivePdfDerivative,
  type PageLocation,
  type ReaderEngineMode,
  type ReaderPageAnnotation,
  type ResolvedEditionSource,
} from "@/lib/book-reader";
import type { StudyCircleDirectorySummary } from "@/lib/study-circles";
import { KNOWLEDGE_NODE_META } from "@/lib/sikh-knowledge-graph";

export type ResearchDrawerTab =
  | "bookmarks"
  | "notes"
  | "cite"
  | "studio"
  | "info";

interface ResearchDrawerProps {
  open: boolean;
  onClose: () => void;
  activeTab: ResearchDrawerTab;
  onTabChange: (tab: ResearchDrawerTab) => void;
  work: PuratanLibraryWorkRecord;
  edition: PuratanEditionRecord | null;
  resolvedSource: ResolvedEditionSource;
  engineMode: ReaderEngineMode;
  onSwitchEngine: (mode: ReaderEngineMode) => void;
  pageLocation: PageLocation;
  onCalibratePrintedOffset: (offset: number) => void;
  onJumpToPage: (page: number) => void;
  currentImageUrl: string | null;
  annotations: ReaderPageAnnotation[];
  onAddAnnotation: (note: string, quote?: string) => Promise<void> | void;
  onDeleteAnnotation: (id: string) => Promise<void> | void;
  bookmarkedPages: Array<{
    id: string;
    page: number;
    label: string;
    ang: number | null;
    href: string;
  }>;
  isCurrentPageBookmarked: boolean;
  onToggleBookmark: () => Promise<void> | void;
  pdfDerivative?: InternetArchivePdfDerivative | null;
  pdfTelemetry?: {
    loadedBytes: number;
    totalBytes: number;
    rangeRequestsActive: boolean;
  } | null;
}

export function ResearchDrawer({
  open,
  onClose,
  activeTab,
  onTabChange,
  work,
  edition,
  resolvedSource,
  engineMode,
  onSwitchEngine,
  pageLocation,
  onCalibratePrintedOffset,
  onJumpToPage,
  currentImageUrl,
  annotations,
  onAddAnnotation,
  onDeleteAnnotation,
  bookmarkedPages,
  isCurrentPageBookmarked,
  onToggleBookmark,
  pdfDerivative,
  pdfTelemetry,
}: ResearchDrawerProps) {
  const { user } = useAuth();
  const [noteInput, setNoteInput] = useState("");
  const [quoteInput, setQuoteInput] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  const [printedInput, setPrintedInput] = useState("");
  const [copiedStyle, setCopiedStyle] = useState<string | null>(null);
  const [savingCitation, setSavingCitation] = useState(false);
  const [citationStatus, setCitationStatus] = useState<string | null>(null);

  const [circles, setCircles] = useState<StudyCircleDirectorySummary[]>([]);
  const [loadingCircles, setLoadingCircles] = useState(false);
  const [circleStatus, setCircleStatus] = useState<string | null>(null);

  const printedDisplay = resolvePrintedPageDisplay(pageLocation);
  const pageSummary = formatScholarlyPageSummary(pageLocation);

  const structuredCitation: StructuredCitation = useMemo(() => {
    const pageParts: string[] = [`Leaf ${pageLocation.physicalPage}`];
    if (printedDisplay) pageParts.push(`Printed p. ${printedDisplay}`);
    if (pageLocation.gurbaniAng) pageParts.push(`Ang ${pageLocation.gurbaniAng}`);

    return {
      id: `cit_${work.id}_p${pageLocation.physicalPage}`,
      type:
        work.source_kind === "original_manuscript"
          ? "manuscript"
          : "puratan_granth",
      title: work.title_english,
      author: work.author,
      publisher: edition?.publisher || work.publisher || null,
      edition: edition?.label || null,
      year: edition?.edition_date || work.edition_publication_date || null,
      page: pageParts.join(", "),
      ang: pageLocation.gurbaniAng,
      url:
        typeof window !== "undefined"
          ? `${window.location.origin}${buildReaderDeepLink(work.id, {
              edition: edition?.id,
              page: pageLocation.physicalPage,
              ang: pageLocation.gurbaniAng,
            })}`
          : edition?.source_url || work.source_url,
      source_classification:
        work.source_kind === "modern_scholarship" ? "secondary" : "primary",
      copyright_status: LICENSING_LABELS[work.licensing_status],
      notes: work.manuscript_archive_ref || null,
    };
  }, [work, edition, pageLocation, printedDisplay]);

  const knowledge = useMemo(() => getRelatedKnowledgeNodesForWork(work), [work]);

  useEffect(() => {
    if (!open || activeTab !== "studio" || !user) return;
    let active = true;
    setLoadingCircles(true);
    void getFreshAuthHeaders()
      .then((headers) =>
        fetch("/api/study-circles?limit=25", { headers, cache: "no-store" })
      )
      .then((r) => r.json().catch(() => null))
      .then((data) => {
        if (!active || !data?.ok || !Array.isArray(data.circles)) return;
        const list = (data.circles as StudyCircleDirectorySummary[]).filter(
          (c) => c.is_member || c.is_host
        );
        setCircles(list);
      })
      .finally(() => {
        if (active) setLoadingCircles(false);
      });
    return () => {
      active = false;
    };
  }, [open, activeTab, user]);

  if (!open) return null;

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedStyle(label);
      window.setTimeout(() => setCopiedStyle(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSaveCitationToStudio = async () => {
    if (!user) {
      setCitationStatus("Sign in to save citations directly to Research Studio.");
      return;
    }
    setSavingCitation(true);
    setCitationStatus(null);
    try {
      const headers = await getFreshAuthHeaders();
      const res = await fetch("/api/research/references", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          citation: structuredCitation,
          tags: [work.id, `leaf-${pageLocation.physicalPage}`],
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not save citation.");
      }
      setCitationStatus("Saved to Research Studio References!");
    } catch (err) {
      setCitationStatus(
        err instanceof Error ? err.message : "Failed to save citation."
      );
    } finally {
      setSavingCitation(false);
    }
  };

  const handleAddToStudyCircle = async (circleId: string, circleTitle: string) => {
    setCircleStatus(null);
    try {
      const headers = await getFreshAuthHeaders();
      const href = buildReaderDeepLink(work.id, {
        edition: edition?.id,
        page: pageLocation.physicalPage,
        ang: pageLocation.gurbaniAng,
      });
      const res = await fetch(
        `/api/study-circles/${encodeURIComponent(circleId)}`,
        {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "add_reading_item",
            title: `${work.title_english} (${pageSummary})`,
            citation: `${work.author} — ${pageSummary}`,
            href,
          }),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not add to Study Circle.");
      }
      setCircleStatus(`Added to "${circleTitle}" reading list.`);
    } catch (err) {
      setCircleStatus(
        err instanceof Error ? err.message : "Failed to update reading list."
      );
    }
  };

  const digitisationHref = currentImageUrl
    ? `/digitisation?imageUrl=${encodeURIComponent(currentImageUrl)}&title=${encodeURIComponent(
        `${work.title_english} · ${pageSummary}`
      )}&source=${encodeURIComponent(
        edition?.archive_reference || work.manuscript_archive_ref || work.author
      )}&rights=${encodeURIComponent(LICENSING_LABELS[work.licensing_status])}`
    : "/digitisation";

  const tabs: Array<{ id: ResearchDrawerTab; label: string }> = [
    { id: "bookmarks", label: "Marks" },
    { id: "notes", label: "Notes" },
    { id: "cite", label: "Cite" },
    { id: "studio", label: "Research" },
    { id: "info", label: "Info" },
  ];

  return (
    <aside
      aria-label="Research & Study Drawer"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-primary)",
      }}
      className="fixed inset-y-12 right-0 z-30 w-[88vw] max-w-sm sm:static sm:z-auto sm:w-80 lg:w-96 shrink-0 border-l flex flex-col min-h-0 shadow-2xl sm:shadow-none"
    >
      {/* Header & Tabs */}
      <div
        style={{ borderColor: "var(--border-subtle)" }}
        className="shrink-0 border-b px-3 py-2 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span
            style={{ color: "var(--accent-text)" }}
            className="text-[11px] font-extrabold uppercase tracking-wider truncate"
          >
            {pageSummary}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close research drawer"
            className="rounded-lg p-1 hover:opacity-80"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-5 gap-1">
          {tabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onTabChange(t.id)}
                style={
                  active
                    ? {
                        backgroundColor: "var(--accent-primary)",
                        color: "var(--cta-text)",
                      }
                    : {
                        backgroundColor: "var(--bg-tertiary)",
                        color: "var(--text-primary)",
                      }
                }
                className="rounded-lg py-1.5 text-[11px] font-bold transition-colors"
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4 text-xs">
        {activeTab === "bookmarks" && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => void onToggleBookmark()}
              style={
                isCurrentPageBookmarked
                  ? {
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--accent-primary)",
                      color: "var(--accent-text)",
                    }
                  : {
                      backgroundColor: "var(--accent-primary)",
                      color: "var(--cta-text)",
                      borderColor: "var(--accent-primary)",
                    }
              }
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 font-bold"
            >
              <Bookmark className="w-3.5 h-3.5" />
              {isCurrentPageBookmarked
                ? `Remove Bookmark (${pageSummary})`
                : `Bookmark ${pageSummary}`}
            </button>

            <div className="flex items-center justify-between">
              <span className="font-bold">Saved Bookmarks ({bookmarkedPages.length})</span>
              <Link
                href="/workspace"
                style={{ color: "var(--accent-text)" }}
                className="font-semibold hover:underline"
              >
                Personal Workspace →
              </Link>
            </div>

            {bookmarkedPages.length === 0 ? (
              <p style={{ color: "var(--theme-text-muted)" }} className="leading-relaxed">
                Bookmark any leaf, printed page, or Ang to jump back immediately or manage it in your Personal Workspace.
              </p>
            ) : (
              <ul className="space-y-2">
                {bookmarkedPages.map((bm) => (
                  <li
                    key={bm.id}
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="rounded-xl border p-2.5 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => onJumpToPage(bm.page)}
                      className="text-left min-w-0 flex-1 hover:underline font-semibold truncate"
                    >
                      {bm.label}
                    </button>
                    <span
                      style={{ color: "var(--accent-text)" }}
                      className="text-[11px] font-bold shrink-0"
                    >
                      Leaf {bm.page}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {activeTab === "notes" && (
          <div className="space-y-3">
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-xl border p-3 space-y-2"
            >
              <p className="font-bold flex items-center gap-1.5">
                <StickyNote className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                Private Page Annotation · {pageSummary}
              </p>
              <input
                type="text"
                value={quoteInput}
                onChange={(e) => setQuoteInput(e.target.value)}
                placeholder="Optional Gurmukhi or passage excerpt..."
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-gurmukhi"
              />
              <textarea
                rows={3}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Write a private study note for this page (saved privately to your Workspace)..."
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={savingNote || !noteInput.trim()}
                onClick={async () => {
                  if (!noteInput.trim()) return;
                  setSavingNote(true);
                  try {
                    await onAddAnnotation(noteInput.trim(), quoteInput.trim() || undefined);
                    setNoteInput("");
                    setQuoteInput("");
                  } finally {
                    setSavingNote(false);
                  }
                }}
                style={{
                  backgroundColor: "var(--accent-primary)",
                  color: "var(--cta-text)",
                }}
                className="w-full rounded-xl py-2 font-bold disabled:opacity-50"
              >
                {savingNote ? "Saving…" : "Save Private Page Note"}
              </button>
            </div>

            <div className="space-y-2">
              <p className="font-bold">
                Annotations for This Work ({annotations.length})
              </p>
              {annotations.length === 0 ? (
                <p style={{ color: "var(--theme-text-muted)" }}>
                  No private annotations yet. Notes are stored privately (`is_private: true`) and never published to public search.
                </p>
              ) : (
                annotations.map((ann) => (
                  <article
                    key={ann.id}
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor:
                        ann.physicalPage === pageLocation.physicalPage
                          ? "var(--accent-primary)"
                          : "var(--border-subtle)",
                    }}
                    className="rounded-xl border p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onJumpToPage(ann.physicalPage)}
                        style={{ color: "var(--accent-text)" }}
                        className="font-bold hover:underline"
                      >
                        Leaf {ann.physicalPage}
                        {ann.printedPageLabel ? ` · p. ${ann.printedPageLabel}` : ""}
                        {ann.gurbaniAng ? ` · Ang ${ann.gurbaniAng}` : ""}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteAnnotation(ann.id)}
                        aria-label="Delete note"
                        className="text-rose-500 hover:opacity-80"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {ann.quote && (
                      <p
                        lang="pa"
                        style={{ color: "var(--theme-text-muted)" }}
                        className="font-gurmukhi italic border-l-2 border-[var(--accent-primary)] pl-2"
                      >
                        {ann.quote}
                      </p>
                    )}
                    <p className="leading-relaxed">{ann.note}</p>
                  </article>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === "cite" && (
          <div className="space-y-3">
            {/* Triple Page Numbering Distinction & Calibration */}
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-xl border p-3 space-y-2"
            >
              <p className="font-bold">Page Numbering Distinction</p>
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div
                  style={{ backgroundColor: "var(--bg-tertiary)" }}
                  className="rounded-lg p-1.5"
                >
                  <span
                    style={{ color: "var(--theme-text-muted)" }}
                    className="block text-[10px]"
                  >
                    Physical Leaf
                  </span>
                  <strong className="text-xs">
                    {pageLocation.physicalPage}/{pageLocation.totalPages || "?"}
                  </strong>
                </div>
                <div
                  style={{ backgroundColor: "var(--bg-tertiary)" }}
                  className="rounded-lg p-1.5"
                >
                  <span
                    style={{ color: "var(--theme-text-muted)" }}
                    className="block text-[10px]"
                  >
                    Printed Page
                  </span>
                  <strong className="text-xs">{printedDisplay || "—"}</strong>
                </div>
                <div
                  style={{ backgroundColor: "var(--bg-tertiary)" }}
                  className="rounded-lg p-1.5"
                >
                  <span
                    style={{ color: "var(--theme-text-muted)" }}
                    className="block text-[10px]"
                  >
                    Gurbani Ang
                  </span>
                  <strong className="text-xs">
                    {pageLocation.gurbaniAng || "—"}
                  </strong>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const num = Number(printedInput);
                  if (Number.isInteger(num) && num > 0) {
                    onCalibratePrintedOffset(pageLocation.physicalPage - num);
                    setPrintedInput("");
                  }
                }}
                className="flex items-center gap-1.5 pt-1"
              >
                <input
                  type="number"
                  min={1}
                  value={printedInput}
                  onChange={(e) => setPrintedInput(e.target.value)}
                  placeholder="Printed p. # here"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                  className="flex-1 rounded-lg border px-2 py-1 text-xs"
                />
                <button
                  type="submit"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="rounded-lg border px-2.5 py-1 font-bold hover:border-[var(--accent-primary)]"
                >
                  Set Offset
                </button>
              </form>
            </div>

            {/* Citation Formats */}
            {[
              { id: "Chicago", value: formatCitationChicago(structuredCitation) },
              { id: "Harvard", value: formatCitationHarvard(structuredCitation) },
              { id: "MLA", value: formatCitationMla(structuredCitation) },
            ].map((fmt) => (
              <div
                key={fmt.id}
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-xl border p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold">{fmt.id}</span>
                  <button
                    type="button"
                    onClick={() => void copyText(fmt.id, fmt.value)}
                    style={{ color: "var(--accent-text)" }}
                    className="inline-flex items-center gap-1 font-bold"
                  >
                    {copiedStyle === fmt.id ? (
                      <>
                        <Check className="w-3 h-3" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" /> Copy
                      </>
                    )}
                  </button>
                </div>
                <p
                  style={{ color: "var(--theme-text-muted)" }}
                  className="text-[11px] leading-relaxed"
                >
                  {fmt.value}
                </p>
              </div>
            ))}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  void copyText("BibTeX", exportCitationsBibTeX([structuredCitation]))
                }
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-xl border py-2 font-bold"
              >
                {copiedStyle === "BibTeX" ? "Copied BibTeX" : "Copy BibTeX"}
              </button>
              <button
                type="button"
                onClick={() =>
                  void copyText("RIS", exportCitationsRIS([structuredCitation]))
                }
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-xl border py-2 font-bold"
              >
                {copiedStyle === "RIS" ? "Copied RIS" : "Copy RIS"}
              </button>
            </div>

            <button
              type="button"
              disabled={savingCitation}
              onClick={() => void handleSaveCitationToStudio()}
              style={{
                backgroundColor: "var(--accent-primary)",
                color: "var(--cta-text)",
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 font-bold disabled:opacity-50"
            >
              <BookMarked className="w-3.5 h-3.5" />
              {savingCitation ? "Saving…" : "Save Citation to Research Studio"}
            </button>

            {citationStatus && (
              <p
                style={{ color: "var(--accent-text)" }}
                className="text-[11px] font-semibold"
              >
                {citationStatus}
              </p>
            )}

            <Link
              href="/research"
              style={{ color: "var(--accent-text)" }}
              className="inline-flex items-center gap-1 font-semibold hover:underline"
            >
              Open Research Studio →
            </Link>
          </div>
        )}

        {activeTab === "studio" && (
          <div className="space-y-4">
            {/* Manuscript Digitisation Studio */}
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-xl border p-3 space-y-2"
            >
              <p className="font-bold flex items-center gap-1.5">
                <ScanText className="w-4 h-4 text-[var(--accent-text)]" />
                Manuscript Digitisation Studio
              </p>
              <p style={{ color: "var(--theme-text-muted)" }} className="text-[11px]">
                Send this folio image to the Digitisation Studio for cropping, rotation, manual Gurmukhi transcription, or optional OCR.
              </p>
              {work.licensing_status !== "external_reference_only" &&
              work.transcription_permitted !== false ? (
                <Link
                  href={digitisationHref}
                  style={{
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                  }}
                  className="inline-flex items-center justify-center gap-1.5 w-full rounded-xl py-2 font-bold"
                >
                  Open in Digitisation Studio →
                </Link>
              ) : (
                <p
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--theme-text-muted)",
                  }}
                  className="rounded-xl border px-3 py-2 text-[11px] font-semibold"
                >
                  Transcription Restricted (Copyright / Archive Permissions Unconfirmed)
                </p>
              )}
            </div>

            {/* Study Circle Reading Lists */}
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-xl border p-3 space-y-2"
            >
              <div className="flex items-center justify-between">
                <p className="font-bold flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[var(--accent-text)]" />
                  Study Circle Reading Lists
                </p>
                <Link
                  href="/circles"
                  style={{ color: "var(--accent-text)" }}
                  className="text-[11px] font-semibold hover:underline"
                >
                  All Circles →
                </Link>
              </div>
              {!user ? (
                <p style={{ color: "var(--theme-text-muted)" }} className="text-[11px]">
                  Sign in to add this page or Granth directly to a Study Circle reading list.
                </p>
              ) : loadingCircles ? (
                <p style={{ color: "var(--theme-text-muted)" }} className="text-[11px]">
                  Loading your Study Circles…
                </p>
              ) : circles.length === 0 ? (
                <p style={{ color: "var(--theme-text-muted)" }} className="text-[11px]">
                  Join or host a Study Circle at{" "}
                  <Link href="/circles" className="underline">
                    /circles
                  </Link>{" "}
                  to share reading lists.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {circles.slice(0, 6).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => void handleAddToStudyCircle(c.id, c.title)}
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="w-full rounded-lg border px-2.5 py-1.5 text-left flex items-center justify-between gap-2 hover:border-[var(--accent-primary)]"
                    >
                      <span className="truncate font-semibold">{c.title}</span>
                      <span
                        style={{ color: "var(--accent-text)" }}
                        className="text-[10px] font-bold shrink-0"
                      >
                        + Add Page
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {circleStatus && (
                <p style={{ color: "var(--accent-text)" }} className="text-[11px] font-semibold">
                  {circleStatus}
                </p>
              )}
            </div>

            {/* Knowledge Graph Connections */}
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-xl border p-3 space-y-2"
            >
              <p className="font-bold flex items-center gap-1.5">
                <Network className="w-4 h-4 text-[var(--accent-text)]" />
                Knowledge Graph Connections
              </p>
              <div className="space-y-1.5">
                {knowledge.nodes.map((node) => (
                  <Link
                    key={node.id}
                    href={`/knowledge-graph?node=${encodeURIComponent(node.id)}`}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="block rounded-lg border p-2 hover:border-[var(--accent-primary)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold truncate">{node.labelEn}</span>
                      <span
                        style={{ color: "var(--accent-text)" }}
                        className="text-[10px] font-semibold shrink-0"
                      >
                        {KNOWLEDGE_NODE_META[node.type].labelEn}
                      </span>
                    </div>
                    <p
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-[11px] line-clamp-2 mt-0.5"
                    >
                      {node.summary}
                    </p>
                  </Link>
                ))}
              </div>
              {knowledge.edges.length > 0 && (
                <p style={{ color: "var(--theme-text-muted)" }} className="text-[10px]">
                  {knowledge.edges.length} cited historical relationships linked in Knowledge Graph.
                </p>
              )}
            </div>
          </div>
        )}

        {activeTab === "info" && (
          <div className="space-y-3">
            {/* Engine Switcher */}
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-xl border p-3 space-y-2"
            >
              <p className="font-bold flex items-center gap-1.5">
                <Info className="w-4 h-4 text-[var(--accent-text)]" />
                Reader Engine &amp; Diagnostics
              </p>
              <p style={{ color: "var(--theme-text-muted)" }} className="text-[11px] leading-relaxed">
                {resolvedSource.reason}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {resolvedSource.archiveId && (
                  <button
                    type="button"
                    onClick={() => onSwitchEngine("iiif")}
                    style={
                      engineMode === "iiif"
                        ? {
                            backgroundColor: "var(--accent-primary)",
                            color: "var(--cta-text)",
                          }
                        : { backgroundColor: "var(--bg-tertiary)" }
                    }
                    className="rounded-lg px-2.5 py-1 text-[11px] font-bold"
                  >
                    IIIF Page Reader
                  </button>
                )}
                {(resolvedSource.pdfUrl || pdfDerivative?.url) && (
                  <button
                    type="button"
                    onClick={() => onSwitchEngine("pdfjs")}
                    style={
                      engineMode === "pdfjs"
                        ? {
                            backgroundColor: "var(--accent-primary)",
                            color: "var(--cta-text)",
                          }
                        : { backgroundColor: "var(--bg-tertiary)" }
                    }
                    className="rounded-lg px-2.5 py-1 text-[11px] font-bold"
                  >
                    PDF.js Range Stream
                    {pdfDerivative?.sizeBytes
                      ? ` (${formatByteSize(pdfDerivative.sizeBytes)})`
                      : ""}
                  </button>
                )}
                {resolvedSource.embedUrl && (
                  <button
                    type="button"
                    onClick={() => onSwitchEngine("embed")}
                    style={
                      engineMode === "embed"
                        ? {
                            backgroundColor: "var(--accent-primary)",
                            color: "var(--cta-text)",
                          }
                        : { backgroundColor: "var(--bg-tertiary)" }
                    }
                    className="rounded-lg px-2.5 py-1 text-[11px] font-bold"
                  >
                    Official Embed
                  </button>
                )}
              </div>

              {pdfTelemetry && engineMode === "pdfjs" && (
                <div
                  style={{ backgroundColor: "var(--bg-tertiary)" }}
                  className="rounded-lg p-2 text-[11px] space-y-0.5"
                >
                  <p className="font-semibold">
                    Range Requests:{" "}
                    {pdfTelemetry.rangeRequestsActive ? "Active (256 KB chunks)" : "Standard"}
                  </p>
                  <p style={{ color: "var(--theme-text-muted)" }}>
                    Loaded {formatByteSize(pdfTelemetry.loadedBytes)}
                    {pdfTelemetry.totalBytes > 0
                      ? ` of ${formatByteSize(pdfTelemetry.totalBytes)}`
                      : ""}
                  </p>
                </div>
              )}
            </div>

            {/* Bibliographic Provenance */}
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-xl border p-3 space-y-1.5"
            >
              <p className="font-bold">{work.title_english}</p>
              {work.title_gurmukhi && (
                <p lang="pa" className="font-gurmukhi text-sm" style={{ color: "var(--accent-text)" }}>
                  {work.title_gurmukhi}
                </p>
              )}
              <p><strong>Author:</strong> {work.author}</p>
              <p><strong>Date:</strong> {work.composition_date}</p>
              {work.publisher && <p><strong>Publisher:</strong> {work.publisher}</p>}
              <p><strong>Source Kind:</strong> {SOURCE_KIND_LABELS[work.source_kind]}</p>
              <p><strong>Rights:</strong> {LICENSING_LABELS[work.licensing_status]}</p>
              {work.manuscript_archive_ref && (
                <p><strong>Archive Ref:</strong> {work.manuscript_archive_ref}</p>
              )}
              {work.historical_context && (
                <p style={{ color: "var(--theme-text-muted)" }} className="pt-1">
                  {work.historical_context}
                </p>
              )}
              {work.disputed_notes && (
                <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] leading-relaxed">
                  <strong>Historiography Note:</strong> {work.disputed_notes}
                </p>
              )}
              {(edition?.source_url || work.source_url) && (
                <a
                  href={edition?.source_url || work.source_url || "#"}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  style={{ color: "var(--accent-text)" }}
                  className="inline-flex items-center gap-1 pt-1 font-bold hover:underline"
                >
                  Open Original Archive Source
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
