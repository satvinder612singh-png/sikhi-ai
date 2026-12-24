"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Globe2,
  List,
  Network,
  ShieldCheck,
} from "lucide-react";
import "@/app/khoji-preview/khoji-preview.css";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { KhojiMarkdown } from "@/components/khoji/khoji-markdown";
import {
  EDITORIAL_APPROVAL_META,
  EVIDENCE_CLASSIFICATION_META,
  PARALLEL_RELATION_LABELS,
  VERIFICATION_STATUS_META,
  WORLD_HISTORY_REGION_LABELS,
  type CanonicalEntity,
  type ClaimUpdatePatch,
  type HistoricalClaim,
  type ParallelRelationClass,
  type ResearchDocumentRecord,
  type VerificationStatus,
  type WorldHistoryRegion,
} from "@/lib/knowledge/schema";

interface RelatedDocSummary {
  slug: string;
  title: string;
  batch: ResearchDocumentRecord["batch"];
  wordCount: number;
  isAudit: boolean;
  hasErratum: boolean;
  summary: string;
}

interface KhojiResearchReaderProps {
  document: ResearchDocumentRecord;
  initialClaims: HistoricalClaim[];
  connectedEntities: CanonicalEntity[];
  relatedDocuments?: RelatedDocSummary[];
}

export function KhojiResearchReader({
  document: doc,
  initialClaims,
  connectedEntities,
  relatedDocuments = [],
}: KhojiResearchReaderProps) {
  const [readerMode, setReaderMode] = useState<"reading" | "research">("reading");
  const [claims, setClaims] = useState<HistoricalClaim[]>(initialClaims);
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const [showRawFull, setShowRawFull] = useState(doc.levels.length === 0);
  const [selectedRegion, setSelectedRegion] = useState<"all" | WorldHistoryRegion>("all");
  const [selectedClass, setSelectedClass] = useState<"all" | ParallelRelationClass>("all");
  const [editingClaimId, setEditingClaimId] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<VerificationStatus>("in_review");
  const [draftNote, setDraftNote] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [highlightedRef, setHighlightedRef] = useState<string | null>(null);

  useEffect(() => {
    const onScroll = () => {
      const total =
        document.documentElement.scrollHeight - window.innerHeight;
      if (total <= 0) {
        setScrollProgress(0);
        return;
      }
      setScrollProgress(Math.min(100, Math.max(0, (window.scrollY / total) * 100)));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const isResearchMode = readerMode === "research";
  const claimsPanelExpanded = isResearchMode || evidenceOpen;

  const handleCitationClick = useCallback((ref: string) => {
    setEvidenceOpen(true);
    setHighlightedRef(ref);
    window.setTimeout(() => {
      const target = document.getElementById("evidence-register");
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  }, []);

  const filteredWorldHistory = useMemo(() => {
    return doc.relatedWorldHistory.filter((w) => {
      if (selectedRegion !== "all" && w.region !== selectedRegion) return false;
      if (selectedClass !== "all" && w.parallelClass !== selectedClass) return false;
      return true;
    });
  }, [doc.relatedWorldHistory, selectedRegion, selectedClass]);

  const populatedRegions = useMemo(() => {
    const set = new Set<WorldHistoryRegion>();
    for (const w of doc.relatedWorldHistory) set.add(w.region);
    return Array.from(set);
  }, [doc.relatedWorldHistory]);

  const populatedClasses = useMemo(() => {
    const counts = new Map<ParallelRelationClass, number>();
    for (const w of doc.relatedWorldHistory) {
      counts.set(w.parallelClass, (counts.get(w.parallelClass) ?? 0) + 1);
    }
    return (["A", "B", "C", "D", "E", "F"] as ParallelRelationClass[])
      .filter((c) => (counts.get(c) ?? 0) > 0)
      .map((c) => ({ cls: c, count: counts.get(c)! }));
  }, [doc.relatedWorldHistory]);

  const tocItems = useMemo(() => {
    if (doc.levels.length > 0 && !showRawFull) {
      return [
        ...doc.levels.map((lvl) => ({
          id: `level-${lvl.level}`,
          label: lvl.title,
          meta: `${lvl.wordCount.toLocaleString("en-GB")}w`,
        })),
        ...(doc.relatedWorldHistory.length > 0
          ? [
              {
                id: "parallel-world-history",
                label: `Parallel World History (${doc.relatedWorldHistory.length})`,
                meta: "A–F",
              },
            ]
          : []),
        ...(claims.length > 0
          ? [
              {
                id: "evidence-register",
                label: `Evidence & Claims (${claims.length})`,
                meta: "Audit",
              },
            ]
          : []),
        ...(doc.gurbaniReferences.length > 0
          ? [
              {
                id: "gurbani-locators",
                label: `Gurbani Locators (${doc.gurbaniReferences.length})`,
                meta: "Angs",
              },
            ]
          : []),
        ...(doc.investigationQuestions.length > 0
          ? [
              {
                id: "investigation-questions",
                label: "Investigation Questions",
                meta: "Khoji",
              },
            ]
          : []),
      ];
    }
    return (doc.toc ?? []).slice(0, 18).map((item) => ({
      id: item.id,
      label: item.title,
      meta: item.level === 2 ? "Sec" : "Sub",
    }));
  }, [doc, showRawFull, claims.length]);

  const handleSaveClaim = async (claimId: string, patch: ClaimUpdatePatch) => {
    setBusyId(claimId);
    setFeedback(null);
    try {
      const res = await fetch("/api/khoji/claims", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ claimId, patch }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        claim?: HistoricalClaim;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.claim) {
        setFeedback(data.error || "Unable to save claim update.");
        return;
      }
      setClaims((prev) =>
        prev.map((c) => (c.id === data.claim!.id ? data.claim! : c))
      );
      setEditingClaimId(null);
      setFeedback("Claim updated — synced with Knowledge Map & Research Library.");
    } catch {
      setFeedback("Network error while saving claim.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="discover-preview-root khoji-preview-root kp-reader-surface min-h-screen">
      {/* Live top reading progress bar */}
      <div
        aria-hidden="true"
        className="fixed left-0 top-0 z-50 h-[3px] w-full pointer-events-none"
        style={{ backgroundColor: "transparent" }}
      >
        <div
          className="h-full transition-[width] duration-150 ease-out"
          style={{
            width: `${scrollProgress}%`,
            backgroundColor: "var(--dp-link)",
          }}
        />
      </div>

      <header
        style={{
          backgroundColor: "var(--dp-bg)",
          borderColor: "var(--dp-border)",
        }}
        className="sticky top-0 z-40 w-full border-b backdrop-blur-md"
      >
        <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-2.5 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/khoji-preview?view=library"
              className="discover-focus-ring inline-flex shrink-0 items-center gap-2 rounded-xl"
            >
              <BrandLogo size="sm" adaptiveBackdrop={false} />
              <span className="hidden sm:inline font-serif text-xl font-bold tracking-tight">
                LearnSikhi
              </span>
            </Link>
            <Link
              href="/khoji-preview?view=library"
              style={{
                backgroundColor: "var(--dp-surface)",
                borderColor: "var(--dp-border)",
                color: "var(--dp-ink)",
              }}
              className="discover-focus-ring inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Library</span>
            </Link>
          </div>

          {/* Reading vs Advanced Research Mode Toggle */}
          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Reader mode"
              style={{
                backgroundColor: "var(--dp-surface-subtle)",
                borderColor: "var(--dp-border)",
              }}
              className="inline-flex rounded-full border p-0.5"
            >
              <button
                type="button"
                aria-pressed={readerMode === "reading"}
                onClick={() => setReaderMode("reading")}
                style={{
                  backgroundColor:
                    readerMode === "reading" ? "var(--dp-surface)" : "transparent",
                  color: "var(--dp-ink)",
                }}
                className="discover-focus-ring inline-flex items-center gap-1 rounded-full px-2.5 sm:px-3 py-1 text-[11px] font-bold"
              >
                <BookOpen className="h-3 w-3" aria-hidden="true" />
                <span className="hidden sm:inline">Reading</span>
              </button>
              <button
                type="button"
                aria-pressed={readerMode === "research"}
                onClick={() => {
                  setReaderMode("research");
                  setEvidenceOpen(true);
                }}
                style={{
                  backgroundColor:
                    readerMode === "research" ? "var(--dp-surface)" : "transparent",
                  color: "var(--dp-ink)",
                }}
                className="discover-focus-ring inline-flex items-center gap-1 rounded-full px-2.5 sm:px-3 py-1 text-[11px] font-bold"
              >
                <FlaskConical className="h-3 w-3" aria-hidden="true" />
                <span className="hidden sm:inline">Research Mode</span>
              </button>
            </div>
            <ThemeSwitcher />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1380px] px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        {/* Mobile Collapsible Table of Contents */}
        {tocItems.length > 0 && (
          <div className="mb-5 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileTocOpen((o) => !o)}
              aria-expanded={mobileTocOpen}
              style={{
                backgroundColor: "var(--dp-surface)",
                borderColor: "var(--dp-border)",
                color: "var(--dp-ink)",
              }}
              className="discover-focus-ring flex w-full items-center justify-between rounded-2xl border px-4 py-2.5 text-xs font-bold"
            >
              <span className="inline-flex items-center gap-1.5">
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Contents ({Math.round(scrollProgress)}% read)</span>
              </span>
              {mobileTocOpen ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            {mobileTocOpen && (
              <nav
                aria-label="Document table of contents"
                style={{
                  backgroundColor: "var(--dp-surface)",
                  borderColor: "var(--dp-border)",
                }}
                className="mt-2 rounded-2xl border p-3"
              >
                <ul className="space-y-1">
                  {tocItems.map((item) => (
                    <li key={item.id}>
                      <a
                        href={`#${item.id}`}
                        onClick={() => setMobileTocOpen(false)}
                        style={{ color: "var(--dp-ink)" }}
                        className="discover-focus-ring flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-black/5"
                      >
                        <span className="truncate font-medium">{item.label}</span>
                        <span style={{ color: "var(--dp-ink-muted)" }} className="shrink-0 text-[10px]">
                          {item.meta}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[248px_minmax(0,1fr)]">
          {/* Desktop Sticky Table of Contents */}
          <aside className="hidden lg:block">
            <div className="sticky top-24 space-y-4">
              <div
                style={{
                  backgroundColor: "var(--dp-surface)",
                  borderColor: "var(--dp-border)",
                }}
                className="rounded-3xl border p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                    Contents
                  </p>
                  <span
                    style={{ color: "var(--dp-ink-muted)" }}
                    className="text-[11px] font-semibold tabular-nums"
                  >
                    {Math.round(scrollProgress)}%
                  </span>
                </div>
                <div
                  className="h-1 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: "var(--dp-surface-subtle)" }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${scrollProgress}%`,
                      backgroundColor: "var(--dp-link)",
                    }}
                  />
                </div>
                <nav aria-label="Document table of contents">
                  <ul className="space-y-1">
                    {tocItems.map((item) => (
                      <li key={item.id}>
                        <a
                          href={`#${item.id}`}
                          style={{ color: "var(--dp-ink)" }}
                          className="discover-focus-ring flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs hover:bg-black/5"
                        >
                          <span className="truncate font-medium">{item.label}</span>
                          <span
                            style={{ color: "var(--dp-ink-muted)" }}
                            className="shrink-0 text-[10px] tabular-nums"
                          >
                            {item.meta}
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </nav>
              </div>

              {/* Epistemic Evidence Legend */}
              <div
                style={{
                  backgroundColor: "var(--dp-surface)",
                  borderColor: "var(--dp-border)",
                }}
                className="rounded-3xl border p-4 space-y-2 text-[11px]"
              >
                <p className="font-bold uppercase tracking-wider opacity-75">
                  Reading Guide
                </p>
                <div className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: "var(--kp-badge-ok-fg)" }}
                  />
                  <span>Documented / contemporary evidence</span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: "var(--kp-badge-draft-fg)" }}
                  />
                  <span>Traditional account / unreviewed draft</span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: "var(--kp-badge-held-fg)" }}
                  />
                  <span>Disputed / held for editorial audit</span>
                </div>
              </div>
            </div>
          </aside>

          {/* Main Encyclopaedia Article Column */}
          <article className="min-w-0 space-y-7 max-w-[820px]">
            <header className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  style={{
                    backgroundColor: "var(--dp-surface-subtle)",
                    color: "var(--dp-ink)",
                  }}
                  className="rounded-full px-3 py-0.5 text-xs font-bold"
                >
                  {doc.batch.replace(/_/g, " ")}
                </span>
                <span
                  style={{
                    backgroundColor:
                      doc.hasErratum || doc.isAudit
                        ? "var(--kp-badge-held-bg)"
                        : "var(--kp-badge-draft-bg)",
                    color:
                      doc.hasErratum || doc.isAudit
                        ? "var(--kp-badge-held-fg)"
                        : "var(--kp-badge-draft-fg)",
                  }}
                  className="inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-bold"
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {doc.hasErratum
                    ? "Erratum flagged — review pending"
                    : EDITORIAL_APPROVAL_META[doc.editorialApproval].label}
                </span>
                <span
                  style={{ color: "var(--dp-ink-muted)" }}
                  className="text-xs font-medium tabular-nums"
                >
                  {doc.wordCount.toLocaleString("en-GB")} words
                </span>
              </div>

              <div className="space-y-2">
                <h1 className="font-serif text-3xl sm:text-[46px] font-bold leading-[1.08] tracking-tight">
                  {doc.title}
                </h1>
                {doc.subtitle && (
                  <p style={{ color: "var(--dp-ink-muted)" }} className="text-base sm:text-lg">
                    {doc.subtitle}
                  </p>
                )}
              </div>

              {isResearchMode && (
                <dl
                  style={{
                    backgroundColor: "var(--dp-surface)",
                    borderColor: "var(--dp-border)",
                  }}
                  className="grid grid-cols-2 gap-3 rounded-2xl border p-4 text-xs sm:grid-cols-4"
                >
                  <div>
                    <dt style={{ color: "var(--dp-ink-muted)" }} className="font-semibold">
                      Canonical / Split / WS
                    </dt>
                    <dd className="mt-0.5 font-bold tabular-nums">
                      {doc.wordCount.toLocaleString("en-GB")}
                      {doc.hyphenSplitWordCount ? ` / ${doc.hyphenSplitWordCount.toLocaleString("en-GB")}` : ""}
                      {doc.whitespaceWordCount ? ` / ${doc.whitespaceWordCount.toLocaleString("en-GB")}` : ""}
                    </dd>
                  </div>
                  <div>
                    <dt style={{ color: "var(--dp-ink-muted)" }} className="font-semibold">
                      Original bytes
                    </dt>
                    <dd className="mt-0.5 font-bold tabular-nums">
                      {doc.byteCount.toLocaleString("en-GB")} B
                    </dd>
                  </div>
                  <div>
                    <dt style={{ color: "var(--dp-ink-muted)" }} className="font-semibold">
                      Verification
                    </dt>
                    <dd className="mt-0.5 font-bold">
                      {VERIFICATION_STATUS_META[doc.verificationStatus].label}
                    </dd>
                  </div>
                  <div>
                    <dt style={{ color: "var(--dp-ink-muted)" }} className="font-semibold">
                      SHA-256 (prefix)
                    </dt>
                    <dd className="mt-0.5 font-mono font-semibold">
                      {doc.sha256.slice(0, 12)}
                    </dd>
                  </div>
                </dl>
              )}

              {doc.openFlags.length > 0 && (
                <div
                  style={{
                    backgroundColor: doc.hasErratum
                      ? "var(--kp-badge-held-bg)"
                      : "var(--kp-badge-draft-bg)",
                    borderColor: doc.hasErratum
                      ? "var(--kp-badge-held-border)"
                      : "var(--kp-badge-draft-border)",
                    color: doc.hasErratum
                      ? "var(--kp-badge-held-fg)"
                      : "var(--kp-badge-draft-fg)",
                  }}
                  className="space-y-1.5 rounded-2xl border p-4 text-sm"
                >
                  <p className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Editorial &amp; Historical Review Notes</span>
                  </p>
                  <ul className="list-disc pl-5 text-xs sm:text-sm space-y-1">
                    {doc.openFlags.map((flag, idx) => (
                      <li key={idx}>{flag}</li>
                    ))}
                  </ul>
                </div>
              )}

              {connectedEntities.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span
                    style={{ color: "var(--dp-ink-muted)" }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider mr-1"
                  >
                    <Network className="h-3 w-3" aria-hidden="true" />
                    Map:
                  </span>
                  {connectedEntities.slice(0, 8).map((ent) => (
                    <Link
                      key={ent.id}
                      href={`/khoji-preview?view=map&node=${encodeURIComponent(ent.id)}`}
                      style={{
                        backgroundColor: "var(--dp-surface)",
                        borderColor: "var(--dp-border)",
                        color: "var(--dp-link)",
                      }}
                      className="discover-focus-ring inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold hover:underline"
                    >
                      <span>{ent.label}</span>
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              )}

              {doc.levels.length > 0 && (
                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => setShowRawFull((p) => !p)}
                    style={{ color: "var(--dp-link)" }}
                    className="discover-focus-ring rounded text-xs font-bold hover:underline"
                  >
                    {showRawFull
                      ? "Switch to structured reading levels"
                      : "View complete verbatim markdown"}
                  </button>
                </div>
              )}
            </header>

            {/* Body Content — calm, dot-free encyclopaedia cards */}
            {!showRawFull && doc.levels.length > 0 ? (
              <div className="space-y-6">
                {doc.levels.map((lvl) => (
                  <section
                    key={lvl.level}
                    id={`level-${lvl.level}`}
                    style={{
                      backgroundColor: "var(--kp-reader-paper)",
                      borderColor: "var(--dp-border)",
                    }}
                    className="scroll-mt-24 rounded-3xl border p-6 sm:p-10 shadow-sm"
                  >
                    <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2 border-b pb-3" style={{ borderColor: "var(--dp-border)" }}>
                      <h2 className="font-serif text-2xl sm:text-3xl font-bold leading-tight">
                        {lvl.title}
                      </h2>
                      <span
                        style={{ color: "var(--dp-ink-muted)" }}
                        className="text-xs font-medium tabular-nums"
                      >
                        {lvl.wordCount.toLocaleString("en-GB")} words
                      </span>
                    </div>
                    <KhojiMarkdown
                      markdown={lvl.markdown}
                      onCitationClick={handleCitationClick}
                    />
                  </section>
                ))}
              </div>
            ) : (
              <section
                style={{
                  backgroundColor: "var(--kp-reader-paper)",
                  borderColor: "var(--dp-border)",
                }}
                className="rounded-3xl border p-6 sm:p-10 shadow-sm"
              >
                <div className="mb-5 flex items-center gap-2 border-b pb-3" style={{ borderColor: "var(--dp-border)" }}>
                  <BookOpen className="h-4 w-4 opacity-70" aria-hidden="true" />
                  <h2 className="font-serif text-2xl font-bold">
                    Complete Verbatim Document ({doc.wordCount.toLocaleString("en-GB")} words)
                  </h2>
                </div>
                <KhojiMarkdown
                  markdown={doc.fullMarkdown}
                  onCitationClick={handleCitationClick}
                />
              </section>
            )}

            {/* Parallel World History Register (A–F) */}
            {doc.relatedWorldHistory.length > 0 && (
              <section
                id="parallel-world-history"
                style={{
                  backgroundColor: "var(--kp-reader-paper)",
                  borderColor: "var(--dp-border)",
                }}
                className="scroll-mt-24 space-y-4 rounded-3xl border p-5 sm:p-8"
              >
                <div className="space-y-1">
                  <h2 className="flex items-center gap-2 font-serif text-2xl sm:text-3xl font-bold">
                    <Globe2 className="h-6 w-6 shrink-0" aria-hidden="true" />
                    <span>Parallel World History Register (1469–1539)</span>
                  </h2>
                  <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs sm:text-sm">
                    Chronological coincidence (Classes C–E) strictly never implies
                    documented historical influence (Classes A–B).
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedRegion("all")}
                      aria-pressed={selectedRegion === "all"}
                      style={{
                        backgroundColor:
                          selectedRegion === "all"
                            ? "var(--dp-pill-active-bg)"
                            : "var(--dp-surface-subtle)",
                        color:
                          selectedRegion === "all"
                            ? "var(--dp-pill-active-fg)"
                            : "var(--dp-ink)",
                      }}
                      className="discover-focus-ring rounded-full px-3 py-1 text-xs font-semibold"
                    >
                      All regions ({doc.relatedWorldHistory.length})
                    </button>
                    {populatedRegions.map((reg) => (
                      <button
                        key={reg}
                        type="button"
                        onClick={() => setSelectedRegion(reg)}
                        aria-pressed={selectedRegion === reg}
                        style={{
                          backgroundColor:
                            selectedRegion === reg
                              ? "var(--dp-pill-active-bg)"
                              : "var(--dp-surface-subtle)",
                          color:
                            selectedRegion === reg
                              ? "var(--dp-pill-active-fg)"
                              : "var(--dp-ink)",
                        }}
                        className="discover-focus-ring rounded-full px-3 py-1 text-xs font-semibold"
                      >
                        {WORLD_HISTORY_REGION_LABELS[reg]}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedClass("all")}
                      aria-pressed={selectedClass === "all"}
                      style={{
                        backgroundColor:
                          selectedClass === "all"
                            ? "var(--dp-surface)"
                            : "transparent",
                        borderColor: "var(--dp-border)",
                        color: "var(--dp-ink)",
                      }}
                      className="discover-focus-ring rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                    >
                      All classes
                    </button>
                    {populatedClasses.map(({ cls, count }) => (
                      <button
                        key={cls}
                        type="button"
                        onClick={() => setSelectedClass(cls)}
                        aria-pressed={selectedClass === cls}
                        title={PARALLEL_RELATION_LABELS[cls]}
                        style={{
                          backgroundColor:
                            selectedClass === cls
                              ? cls === "A" || cls === "B"
                                ? "var(--kp-badge-ok-bg)"
                                : "var(--kp-badge-draft-bg)"
                              : "var(--dp-bg)",
                          borderColor: "var(--dp-border)",
                          color:
                            selectedClass === cls
                              ? cls === "A" || cls === "B"
                                ? "var(--kp-badge-ok-fg)"
                                : "var(--kp-badge-draft-fg)"
                              : "var(--dp-ink)",
                        }}
                        className="discover-focus-ring rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                      >
                        Class {cls} ({count})
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {filteredWorldHistory.map((item) => {
                    const isDirect =
                      item.parallelClass === "A" || item.parallelClass === "B";
                    return (
                      <div
                        key={item.id}
                        style={{
                          backgroundColor: "var(--dp-bg)",
                          borderColor: "var(--dp-border)",
                        }}
                        className="rounded-2xl border p-4 text-xs space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-bold opacity-75">
                            {item.id.toUpperCase()}
                          </span>
                          <span className="font-bold">{item.yearLabel}</span>
                          <span
                            style={{
                              backgroundColor: isDirect
                                ? "var(--kp-badge-ok-bg)"
                                : "var(--dp-surface-subtle)",
                              color: isDirect
                                ? "var(--kp-badge-ok-fg)"
                                : "var(--dp-ink-muted)",
                            }}
                            className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                          >
                            Class {item.parallelClass} ·{" "}
                            {isDirect ? "Direct / network" : "Coincidence / parallel"}
                          </span>
                        </div>
                        <h3 className="font-serif text-lg font-bold leading-snug">
                          {item.title}
                        </h3>
                        <p style={{ color: "var(--dp-ink-muted)" }} className="leading-relaxed">
                          {item.summary}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Collapsible Research Evidence & Claims Register */}
            {claims.length > 0 && (
              <section
                id="evidence-register"
                style={{
                  backgroundColor: "var(--kp-reader-paper)",
                  borderColor: "var(--dp-border)",
                }}
                className="scroll-mt-24 overflow-hidden rounded-3xl border"
              >
                <button
                  type="button"
                  onClick={() => setEvidenceOpen((o) => !o)}
                  aria-expanded={claimsPanelExpanded}
                  className="discover-focus-ring flex w-full items-center justify-between gap-3 px-5 py-4 text-left sm:px-7"
                >
                  <h2 className="font-serif text-2xl font-bold">
                    Historical Evidence &amp; Claims Register ({claims.length})
                  </h2>
                  {claimsPanelExpanded ? (
                    <ChevronUp className="h-5 w-5 shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-5 w-5 shrink-0" aria-hidden="true" />
                  )}
                </button>

                {claimsPanelExpanded && (
                  <div
                    style={{ borderColor: "var(--dp-border)" }}
                    className="space-y-3 border-t px-5 py-5 sm:px-7"
                  >
                    {highlightedRef && (
                      <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs">
                        Showing register after jumping from citation{" "}
                        <span className="font-mono font-bold">{highlightedRef}</span>.
                      </p>
                    )}
                    {feedback && (
                      <p role="status" style={{ color: "var(--dp-link)" }} className="text-xs font-bold">
                        {feedback}
                      </p>
                    )}
                    {claims.map((claim) => {
                      const isEditing = editingClaimId === claim.id;
                      const isHighlighted =
                        highlightedRef &&
                        claim.sourceClaimRef &&
                        claim.sourceClaimRef
                          .toLowerCase()
                          .includes(highlightedRef.toLowerCase());
                      return (
                        <div
                          key={claim.id}
                          style={{
                            backgroundColor: "var(--dp-bg)",
                            borderColor: isHighlighted
                              ? "var(--dp-link)"
                              : "var(--dp-border)",
                          }}
                          className="rounded-2xl border p-4 text-xs sm:text-sm space-y-2"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px] font-bold opacity-80">
                              {claim.sourceClaimRef || claim.id}
                            </span>
                            <span
                              style={{ backgroundColor: "var(--dp-surface-subtle)" }}
                              className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                            >
                              {EVIDENCE_CLASSIFICATION_META[claim.evidenceClassification].label}
                            </span>
                            <span
                              style={{
                                backgroundColor:
                                  claim.verificationStatus === "verified"
                                    ? "var(--kp-badge-ok-bg)"
                                    : claim.verificationStatus === "flagged_erratum" ||
                                      claim.verificationStatus === "held"
                                    ? "var(--kp-badge-held-bg)"
                                    : "var(--kp-badge-draft-bg)",
                                color:
                                  claim.verificationStatus === "verified"
                                    ? "var(--kp-badge-ok-fg)"
                                    : claim.verificationStatus === "flagged_erratum" ||
                                      claim.verificationStatus === "held"
                                    ? "var(--kp-badge-held-fg)"
                                    : "var(--kp-badge-draft-fg)",
                              }}
                              className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                            >
                              {VERIFICATION_STATUS_META[claim.verificationStatus].label}
                            </span>
                          </div>
                          <p className="leading-relaxed">{claim.assertion}</p>
                          {claim.uncertaintyNote && (
                            <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs">
                              {claim.uncertaintyNote}
                            </p>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditing) {
                                setEditingClaimId(null);
                              } else {
                                setEditingClaimId(claim.id);
                                setDraftStatus(claim.verificationStatus);
                                setDraftNote(claim.reviewerNotes ?? "");
                              }
                            }}
                            style={{ color: "var(--dp-link)" }}
                            className="discover-focus-ring rounded text-xs font-semibold hover:underline"
                          >
                            {isEditing ? "Cancel" : "Review / update claim"}
                          </button>
                          {isEditing && (
                            <div className="space-y-2 pt-2 border-t border-black/10">
                              <select
                                aria-label="Verification status"
                                value={draftStatus}
                                onChange={(e) =>
                                  setDraftStatus(e.target.value as VerificationStatus)
                                }
                                style={{
                                  backgroundColor: "var(--dp-surface)",
                                  borderColor: "var(--dp-border)",
                                  color: "var(--dp-ink)",
                                }}
                                className="rounded-lg border px-2.5 py-1 text-xs"
                              >
                                {(Object.keys(VERIFICATION_STATUS_META) as VerificationStatus[]).map(
                                  (st) => (
                                    <option key={st} value={st}>
                                      {VERIFICATION_STATUS_META[st].label}
                                    </option>
                                  )
                                )}
                              </select>
                              <textarea
                                rows={2}
                                value={draftNote}
                                onChange={(e) => setDraftNote(e.target.value)}
                                style={{
                                  backgroundColor: "var(--dp-surface)",
                                  borderColor: "var(--dp-border)",
                                  color: "var(--dp-ink)",
                                }}
                                className="w-full rounded-lg border px-3 py-1.5 text-xs"
                              />
                              <button
                                type="button"
                                disabled={busyId === claim.id}
                                onClick={() =>
                                  handleSaveClaim(claim.id, {
                                    verificationStatus: draftStatus,
                                    reviewerNotes: draftNote,
                                  })
                                }
                                style={{
                                  backgroundColor: "var(--kp-cta-bg)",
                                  color: "var(--kp-cta-fg)",
                                }}
                                className="discover-focus-ring rounded-full px-4 py-1.5 text-xs font-semibold disabled:opacity-50"
                              >
                                {busyId === claim.id ? "Saving…" : "Save preview update"}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {doc.gurbaniReferences.length > 0 && (
              <section
                id="gurbani-locators"
                style={{
                  backgroundColor: "var(--kp-reader-paper)",
                  borderColor: "var(--dp-border)",
                }}
                className="scroll-mt-24 rounded-3xl border p-5 sm:p-7 space-y-3"
              >
                <h2 className="font-serif text-2xl font-bold">
                  Gurbani Locators Cited in Draft ({doc.gurbaniReferences.length})
                </h2>
                <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs">
                  Verify every verse and attribution against an authoritative
                  printed edition before editorial publication.
                </p>
                <ul className="space-y-2">
                  {doc.gurbaniReferences.map((ref) => (
                    <li
                      key={ref.id}
                      style={{
                        backgroundColor: "var(--dp-bg)",
                        borderColor: "var(--dp-border)",
                      }}
                      className="rounded-xl border p-3 text-xs leading-relaxed"
                    >
                      <span className="font-bold mr-2">{ref.locator}</span>
                      <span style={{ color: "var(--dp-ink-muted)" }}>{ref.excerpt}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {doc.investigationQuestions.length > 0 && (
              <section
                id="investigation-questions"
                style={{
                  backgroundColor: "var(--dp-marigold-bg)",
                  borderColor: "var(--dp-marigold-border)",
                  color: "var(--kp-badge-draft-fg)",
                }}
                className="scroll-mt-24 rounded-3xl border p-5 sm:p-7 space-y-2.5"
              >
                <h2 className="font-serif text-2xl font-bold">
                  Independent Investigation Questions
                </h2>
                <ul className="list-disc pl-5 text-sm space-y-1.5 leading-relaxed">
                  {doc.investigationQuestions.map((q, idx) => (
                    <li key={idx}>{q}</li>
                  ))}
                </ul>
              </section>
            )}

            {/* Connected Research Recommendations */}
            {relatedDocuments.length > 0 && (
              <section className="space-y-3 pt-2">
                <h2 className="font-serif text-2xl font-bold">
                  Connected Research Dossiers
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {relatedDocuments.map((rel) => (
                    <Link
                      key={rel.slug}
                      href={`/khoji-preview/research/${rel.slug}`}
                      style={{
                        backgroundColor: "var(--kp-reader-paper)",
                        borderColor: "var(--dp-border)",
                      }}
                      className="discover-focus-ring group flex flex-col justify-between gap-2 rounded-2xl border p-4 transition hover:shadow-sm"
                    >
                      <div className="space-y-1">
                        <span
                          style={{ color: "var(--dp-ink-muted)" }}
                          className="text-[10px] font-bold uppercase tracking-wider"
                        >
                          {rel.batch.replace(/_/g, " ")} ·{" "}
                          {rel.wordCount.toLocaleString("en-GB")}w
                        </span>
                        <h3 className="font-serif text-lg font-bold leading-snug group-hover:underline">
                          {rel.title}
                        </h3>
                        <p
                          style={{ color: "var(--dp-ink-muted)" }}
                          className="text-xs leading-relaxed line-clamp-2"
                        >
                          {rel.summary}
                        </p>
                      </div>
                      <span
                        style={{ color: "var(--dp-link)" }}
                        className="inline-flex items-center gap-1 text-xs font-semibold"
                      >
                        <span>Open dossier</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </article>
        </div>
      </div>
    </div>
  );
}
