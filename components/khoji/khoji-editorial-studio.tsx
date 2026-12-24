"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileWarning,
  Feather,
  History,
  Lock,
  Search,
  ShieldAlert,
} from "lucide-react";
import {
  EDITORIAL_APPROVAL_META,
  EVIDENCE_CLASSIFICATION_META,
  SOURCE_INSPECTION_META,
  VERIFICATION_STATUS_META,
  VERIFICATION_WORKSTREAM_META,
  type ClaimUpdatePatch,
  type DocumentReviewPatch,
  type EditorialApproval,
  type HistoricalClaim,
  type KnowledgeDataset,
  type SourceInspectionStatus,
  type VerificationQueueWorkstream,
  type VerificationStatus,
  type VerificationUpdatePatch,
} from "@/lib/knowledge/schema";

export type StudioSubTab =
  | "review"
  | "coverage"
  | "verification"
  | "essays"
  | "missing";

interface KhojiEditorialStudioProps {
  dataset: KnowledgeDataset;
  activeSubTab: StudioSubTab;
  onChangeSubTab: (tab: StudioSubTab) => void;
  onUpdateDocumentReview: (
    slug: string,
    patch: DocumentReviewPatch
  ) => Promise<{ ok: boolean; error?: string }>;
  onUpdateClaim: (claimId: string, patch: ClaimUpdatePatch) => Promise<void>;
  onUpdateVerification: (
    itemId: string,
    patch: VerificationUpdatePatch
  ) => Promise<{ ok: boolean; error?: string }>;
  onFocusEntityInMap: (entityId: string) => void;
  onOpenInParallel: (themeCode?: string) => void;
}

export function KhojiEditorialStudio({
  dataset,
  activeSubTab,
  onChangeSubTab,
  onUpdateDocumentReview,
  onUpdateClaim,
  onUpdateVerification,
  onFocusEntityInMap,
  onOpenInParallel,
}: KhojiEditorialStudioProps) {
  const [docSearch, setDocSearch] = useState("");
  const [claimSearch, setClaimSearch] = useState("");
  const [workstreamFilter, setWorkstreamFilter] = useState<
    "all" | VerificationQueueWorkstream
  >("all");
  const [editingDocSlug, setEditingDocSlug] = useState<string | null>(null);
  const [docDraftApproval, setDocDraftApproval] = useState<EditorialApproval>("draft");
  const [docDraftVerif, setDocDraftVerif] = useState<VerificationStatus>("unreviewed");
  const [docDraftNote, setDocDraftNote] = useState("");
  const [docFeedback, setDocFeedback] = useState<string | null>(null);
  const [docBusySlug, setDocBusySlug] = useState<string | null>(null);

  const [editingClaimId, setEditingClaimId] = useState<string | null>(null);
  const [claimDraftVerif, setClaimDraftVerif] = useState<VerificationStatus>("in_review");
  const [claimDraftNote, setClaimDraftNote] = useState("");

  const [editingVqId, setEditingVqId] = useState<string | null>(null);
  const [vqDraftStatus, setVqDraftStatus] =
    useState<SourceInspectionStatus>("partially_inspected");
  const [vqDraftEdition, setVqDraftEdition] = useState("");
  const [vqDraftLocator, setVqDraftLocator] = useState("");
  const [vqDraftNote, setVqDraftNote] = useState("");
  const [vqFeedback, setVqFeedback] = useState<string | null>(null);
  const [vqBusyId, setVqBusyId] = useState<string | null>(null);

  const subTabs: { id: StudioSubTab; label: string; icon: React.ReactNode }[] = [
    { id: "review", label: "Corpus & Claims", icon: <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: "coverage", label: "Coverage", icon: <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: "verification", label: `Verification Queue (${dataset.verificationQueue?.length ?? 0})`, icon: <BookOpenCheck className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: "essays", label: `SikhStacks Essays (${dataset.sikhStacksEssays?.length ?? 0})`, icon: <Feather className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: "missing", label: `Missing & Unresolved (${dataset.missingResearch?.length ?? 0})`, icon: <FileWarning className="h-3.5 w-3.5" aria-hidden="true" /> },
  ];

  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return dataset.documents.filter((d) => {
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.filename.toLowerCase().includes(q) ||
        d.batch.toLowerCase().includes(q)
      );
    });
  }, [dataset.documents, docSearch]);

  const filteredClaims = useMemo(() => {
    const q = claimSearch.trim().toLowerCase();
    const list = dataset.claims.filter((c) => {
      if (!q) return true;
      return (
        c.assertion.toLowerCase().includes(q) ||
        (c.sourceClaimRef ?? "").toLowerCase().includes(q) ||
        (c.sourceDocumentSlug ?? "").toLowerCase().includes(q)
      );
    });
    return list.slice(0, 30);
  }, [dataset.claims, claimSearch]);

  const verificationItems = useMemo(() => {
    const all = dataset.verificationQueue ?? [];
    if (workstreamFilter === "all") return all;
    return all.filter((v) => v.workstream === workstreamFilter);
  }, [dataset.verificationQueue, workstreamFilter]);

  const workstreamCounts = useMemo(() => {
    const map = new Map<VerificationQueueWorkstream, number>();
    for (const v of dataset.verificationQueue ?? []) {
      map.set(v.workstream, (map.get(v.workstream) ?? 0) + 1);
    }
    return map;
  }, [dataset.verificationQueue]);

  const unresolvedQuestions = useMemo(() => {
    const out: { docTitle: string; slug: string; question: string }[] = [];
    for (const doc of dataset.documents) {
      for (const q of doc.investigationQuestions) {
        out.push({ docTitle: doc.title, slug: doc.slug, question: q });
      }
    }
    return out.slice(0, 24);
  }, [dataset.documents]);

  const submitDocReview = async (slug: string) => {
    setDocBusySlug(slug);
    setDocFeedback(null);
    const res = await onUpdateDocumentReview(slug, {
      editorialApproval: docDraftApproval,
      verificationStatus: docDraftVerif,
      reviewerNotes: docDraftNote,
    });
    setDocBusySlug(null);
    if (!res.ok) {
      setDocFeedback(res.error || "Review update blocked by integrity guardrails.");
      return;
    }
    setEditingDocSlug(null);
    setDocFeedback("Document review recorded in preview session.");
  };

  const submitVqReview = async (itemId: string) => {
    setVqBusyId(itemId);
    setVqFeedback(null);
    const res = await onUpdateVerification(itemId, {
      inspectionStatus: vqDraftStatus,
      edition: vqDraftEdition,
      passageOrLocator: vqDraftLocator,
      inspectorNotes: vqDraftNote,
    });
    setVqBusyId(null);
    if (!res.ok) {
      setVqFeedback(res.error || "Verification update rejected.");
      return;
    }
    setEditingVqId(null);
    setVqFeedback("Source inspection update recorded in preview session.");
  };

  return (
    <div className="space-y-5">
      {/* Private Editorial Governance Banner */}
      <div
        style={{
          backgroundColor: "var(--kp-badge-draft-bg)",
          borderColor: "var(--kp-badge-draft-border)",
          color: "var(--kp-badge-draft-fg)",
        }}
        className="flex flex-wrap items-start gap-2.5 rounded-2xl border p-4 text-xs sm:text-sm"
      >
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="font-bold">
            Private Editorial Review Studio · Zero Auto-Approval Active
          </p>
          <p className="leading-relaxed opacity-90">
            Historical certainty and editorial approval are tracked separately. All{" "}
            {dataset.inventoryStats.draftDocuments} research drafts remain unpublished, and
            preview edits stay strictly in server memory without altering production Firestore or
            archived originals.
          </p>
        </div>
      </div>

      {/* Sub-tab Strip */}
      <div
        role="tablist"
        aria-label="Editorial Studio sections"
        style={{
          backgroundColor: "var(--dp-surface)",
          borderColor: "var(--dp-border)",
        }}
        className="flex flex-wrap items-center gap-1 rounded-2xl border p-1.5"
      >
        {subTabs.map((t) => {
          const active = activeSubTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChangeSubTab(t.id)}
              style={{
                backgroundColor: active
                  ? "var(--dp-pill-active-bg)"
                  : "transparent",
                color: active ? "var(--dp-pill-active-fg)" : "var(--dp-ink)",
              }}
              className="discover-focus-ring inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition whitespace-nowrap"
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. CORPUS & CLAIMS REVIEW */}
      {activeSubTab === "review" && (
        <div className="space-y-6">
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-2xl font-bold">
                Document-Level Editorial Review ({dataset.documents.length})
              </h2>
              <label className="relative min-w-[200px] max-w-xs flex-1">
                <span className="sr-only">Search dossiers</span>
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 opacity-50"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                  placeholder="Filter dossiers…"
                  style={{
                    backgroundColor: "var(--dp-surface)",
                    borderColor: "var(--dp-border)",
                    color: "var(--dp-ink)",
                  }}
                  className="discover-focus-ring w-full rounded-full border py-1.5 pl-9 pr-3 text-xs"
                />
              </label>
            </div>

            {docFeedback && (
              <p
                role="status"
                style={{
                  backgroundColor: "var(--dp-surface)",
                  borderColor: "var(--dp-border)",
                  color: "var(--dp-link)",
                }}
                className="rounded-xl border px-3.5 py-2 text-xs font-bold"
              >
                {docFeedback}
              </p>
            )}

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {filteredDocs.map((doc) => {
                const isEditing = editingDocSlug === doc.slug;
                const driveUrl = doc.driveFileId
                  ? `https://drive.google.com/open?id=${doc.driveFileId}`
                  : null;
                const docClaimsCount = dataset.claims.filter(
                  (c) => c.sourceDocumentSlug === doc.slug
                ).length;

                return (
                  <article
                    key={doc.slug}
                    style={{
                      backgroundColor: "var(--dp-surface)",
                      borderColor: "var(--dp-border)",
                    }}
                    className="rounded-3xl border p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                      <span
                        style={{
                          backgroundColor: "var(--dp-surface-subtle)",
                          color: "var(--dp-ink)",
                        }}
                        className="rounded-full px-2.5 py-0.5"
                      >
                        {doc.batch.replace(/_/g, " ")}
                      </span>
                      <span
                        style={{
                          backgroundColor:
                            doc.editorialApproval === "approved"
                              ? "var(--kp-badge-ok-bg)"
                              : doc.editorialApproval === "held"
                              ? "var(--kp-badge-held-bg)"
                              : "var(--kp-badge-draft-bg)",
                          color:
                            doc.editorialApproval === "approved"
                              ? "var(--kp-badge-ok-fg)"
                              : doc.editorialApproval === "held"
                              ? "var(--kp-badge-held-fg)"
                              : "var(--kp-badge-draft-fg)",
                        }}
                        className="rounded-full px-2.5 py-0.5"
                      >
                        Approval: {EDITORIAL_APPROVAL_META[doc.editorialApproval].shortLabel}
                      </span>
                      <span
                        style={{
                          backgroundColor:
                            doc.verificationStatus === "verified"
                              ? "var(--kp-badge-ok-bg)"
                              : doc.verificationStatus === "flagged_erratum" ||
                                doc.verificationStatus === "held"
                              ? "var(--kp-badge-held-bg)"
                              : "var(--dp-bg)",
                          borderColor: "var(--dp-border)",
                          color: "var(--dp-ink)",
                        }}
                        className="rounded-full border px-2.5 py-0.5"
                      >
                        Certainty: {VERIFICATION_STATUS_META[doc.verificationStatus].shortLabel}
                      </span>
                    </div>

                    <div>
                      <h3 className="font-serif text-lg font-bold leading-snug">
                        {doc.title}
                      </h3>
                      <p
                        style={{ color: "var(--dp-ink-muted)" }}
                        className="text-[11px] font-mono mt-0.5 break-all"
                      >
                        {doc.wordCount.toLocaleString("en-GB")}w · {doc.byteCount.toLocaleString("en-GB")} B · {docClaimsCount} claims · SHA-256 {doc.sha256.slice(0, 12)}
                      </p>
                    </div>

                    {doc.openFlags.length > 0 && (
                      <p
                        style={{
                          color: doc.hasErratum
                            ? "var(--kp-badge-held-fg)"
                            : "var(--kp-badge-draft-fg)",
                        }}
                        className="flex items-start gap-1.5 text-[11px] leading-snug"
                      >
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{doc.openFlags[0]}</span>
                      </p>
                    )}

                    {doc.approvalHistory && doc.approvalHistory.length > 0 && (
                      <div
                        style={{
                          backgroundColor: "var(--dp-bg)",
                          borderColor: "var(--dp-border)",
                          color: "var(--dp-ink-muted)",
                        }}
                        className="rounded-xl border p-2.5 text-[11px] space-y-1"
                      >
                        <p className="inline-flex items-center gap-1 font-bold" style={{ color: "var(--dp-ink)" }}>
                          <History className="h-3 w-3" aria-hidden="true" />
                          Approval history ({doc.approvalHistory.length})
                        </p>
                        <p>
                          {doc.approvalHistory[doc.approvalHistory.length - 1].actor}:{" "}
                          {doc.approvalHistory[doc.approvalHistory.length - 1].note}
                        </p>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                      <Link
                        href={`/khoji-preview/research/${doc.slug}`}
                        style={{ color: "var(--dp-link)" }}
                        className="discover-focus-ring inline-flex items-center gap-1 font-semibold hover:underline"
                      >
                        <span>Read dossier</span>
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                      {driveUrl && (
                        <a
                          href={driveUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: "var(--dp-ink-muted)" }}
                          className="discover-focus-ring inline-flex items-center gap-1 font-semibold hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          <span>Archived Drive original</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditing) {
                            setEditingDocSlug(null);
                          } else {
                            setEditingDocSlug(doc.slug);
                            setDocDraftApproval(doc.editorialApproval);
                            setDocDraftVerif(doc.verificationStatus);
                            setDocDraftNote(doc.reviewerNotes ?? "");
                          }
                        }}
                        style={{ color: "var(--dp-link)" }}
                        className="discover-focus-ring font-bold hover:underline"
                      >
                        {isEditing ? "Cancel" : "Review status"}
                      </button>
                    </div>

                    {isEditing && (
                      <div
                        style={{ borderColor: "var(--dp-border)" }}
                        className="space-y-2.5 border-t pt-3 text-xs"
                      >
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <label className="space-y-1">
                            <span className="font-bold opacity-75">Editorial approval</span>
                            <select
                              value={docDraftApproval}
                              onChange={(e) =>
                                setDocDraftApproval(e.target.value as EditorialApproval)
                              }
                              style={{
                                backgroundColor: "var(--dp-bg)",
                                borderColor: "var(--dp-border)",
                                color: "var(--dp-ink)",
                              }}
                              className="w-full rounded-lg border px-2 py-1.5"
                            >
                              {(Object.keys(EDITORIAL_APPROVAL_META) as EditorialApproval[]).map(
                                (k) => (
                                  <option key={k} value={k}>
                                    {EDITORIAL_APPROVAL_META[k].label}
                                  </option>
                                )
                              )}
                            </select>
                          </label>
                          <label className="space-y-1">
                            <span className="font-bold opacity-75">Historical certainty</span>
                            <select
                              value={docDraftVerif}
                              onChange={(e) =>
                                setDocDraftVerif(e.target.value as VerificationStatus)
                              }
                              style={{
                                backgroundColor: "var(--dp-bg)",
                                borderColor: "var(--dp-border)",
                                color: "var(--dp-ink)",
                              }}
                              className="w-full rounded-lg border px-2 py-1.5"
                            >
                              {(Object.keys(VERIFICATION_STATUS_META) as VerificationStatus[]).map(
                                (k) => (
                                  <option key={k} value={k}>
                                    {VERIFICATION_STATUS_META[k].label}
                                  </option>
                                )
                              )}
                            </select>
                          </label>
                        </div>
                        <textarea
                          rows={2}
                          value={docDraftNote}
                          onChange={(e) => setDocDraftNote(e.target.value)}
                          placeholder="Reviewer rationale (min 10 chars required for approval; blocked if erratum open)…"
                          style={{
                            backgroundColor: "var(--dp-bg)",
                            borderColor: "var(--dp-border)",
                            color: "var(--dp-ink)",
                          }}
                          className="w-full rounded-lg border px-3 py-1.5"
                        />
                        <button
                          type="button"
                          disabled={docBusySlug === doc.slug}
                          onClick={() => submitDocReview(doc.slug)}
                          style={{
                            backgroundColor: "var(--kp-cta-bg)",
                            color: "var(--kp-cta-fg)",
                          }}
                          className="discover-focus-ring rounded-full px-4 py-1.5 text-xs font-bold disabled:opacity-50"
                        >
                          {docBusySlug === doc.slug ? "Saving…" : "Save preview review"}
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          {/* Individual Claim-Level Review */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-2xl font-bold">
                Claim-Level Review ({dataset.claims.length} total, showing {filteredClaims.length})
              </h2>
              <label className="relative min-w-[200px] max-w-xs flex-1">
                <span className="sr-only">Search historical claims</span>
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 opacity-50"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={claimSearch}
                  onChange={(e) => setClaimSearch(e.target.value)}
                  placeholder="Search claim ID or text…"
                  style={{
                    backgroundColor: "var(--dp-surface)",
                    borderColor: "var(--dp-border)",
                    color: "var(--dp-ink)",
                  }}
                  className="discover-focus-ring w-full rounded-full border py-1.5 pl-9 pr-3 text-xs"
                />
              </label>
            </div>

            <div className="space-y-2.5">
              {filteredClaims.map((claim: HistoricalClaim) => {
                const isEditing = editingClaimId === claim.id;
                return (
                  <div
                    key={claim.id}
                    style={{
                      backgroundColor: "var(--dp-surface)",
                      borderColor: "var(--dp-border)",
                    }}
                    className="rounded-2xl border p-4 text-xs space-y-2"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-bold opacity-80">
                        {claim.sourceClaimRef || claim.id}
                      </span>
                      <span
                        style={{ backgroundColor: "var(--dp-surface-subtle)" }}
                        className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                      >
                        {EVIDENCE_CLASSIFICATION_META[claim.evidenceClassification].shortLabel}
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
                      {claim.aiGeneratedCitation && (
                        <span
                          style={{
                            backgroundColor: "var(--kp-badge-held-bg)",
                            color: "var(--kp-badge-held-fg)",
                          }}
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                        >
                          AI citation blocked
                        </span>
                      )}
                    </div>
                    <p className="text-sm leading-relaxed">{claim.assertion}</p>
                    <div
                      style={{ color: "var(--dp-ink-muted)" }}
                      className="flex flex-wrap gap-x-4 gap-y-1 text-[11px]"
                    >
                      <span>Supporting refs: {claim.supportingSourceIds.length}</span>
                      <span>Contradicting refs: {claim.contradictingSourceIds.length}</span>
                      <span>Revisions: {claim.revisionHistory.length}</span>
                    </div>
                    {claim.reviewerNotes && (
                      <p style={{ color: "var(--dp-ink-muted)" }} className="italic">
                        Reviewer note: {claim.reviewerNotes}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (isEditing) setEditingClaimId(null);
                        else {
                          setEditingClaimId(claim.id);
                          setClaimDraftVerif(claim.verificationStatus);
                          setClaimDraftNote(claim.reviewerNotes ?? "");
                        }
                      }}
                      style={{ color: "var(--dp-link)" }}
                      className="discover-focus-ring font-bold hover:underline"
                    >
                      {isEditing ? "Cancel" : "Review / propose correction"}
                    </button>
                    {isEditing && (
                      <div className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--dp-border)" }}>
                        <select
                          aria-label="Claim verification status"
                          value={claimDraftVerif}
                          onChange={(e) =>
                            setClaimDraftVerif(e.target.value as VerificationStatus)
                          }
                          style={{
                            backgroundColor: "var(--dp-bg)",
                            borderColor: "var(--dp-border)",
                            color: "var(--dp-ink)",
                          }}
                          className="rounded-lg border px-2.5 py-1 text-xs"
                        >
                          {(Object.keys(VERIFICATION_STATUS_META) as VerificationStatus[]).map(
                            (s) => (
                              <option key={s} value={s}>
                                {VERIFICATION_STATUS_META[s].label}
                              </option>
                            )
                          )}
                        </select>
                        <textarea
                          rows={2}
                          value={claimDraftNote}
                          onChange={(e) => setClaimDraftNote(e.target.value)}
                          placeholder="Proposed correction or reviewer evidence note…"
                          style={{
                            backgroundColor: "var(--dp-bg)",
                            borderColor: "var(--dp-border)",
                            color: "var(--dp-ink)",
                          }}
                          className="w-full rounded-lg border px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            await onUpdateClaim(claim.id, {
                              verificationStatus: claimDraftVerif,
                              reviewerNotes: claimDraftNote,
                            });
                            setEditingClaimId(null);
                          }}
                          style={{
                            backgroundColor: "var(--kp-cta-bg)",
                            color: "var(--kp-cta-fg)",
                          }}
                          className="discover-focus-ring rounded-full px-4 py-1.5 text-xs font-bold"
                        >
                          Save claim update
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* 2. HISTORICAL RESEARCH COVERAGE DASHBOARD */}
      {activeSubTab === "coverage" && (
        <div className="space-y-5">
          <div className="space-y-1">
            <h2 className="font-serif text-2xl font-bold">
              Historical Research Coverage (Real Counts Only)
            </h2>
            <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs sm:text-sm">
              Completion percentages are intentionally omitted so coverage reflects actual imported
              dossiers, verified approvals, and open blockers without fabricated metrics.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {(dataset.periodCoverage ?? []).map((p) => (
              <article
                key={p.id}
                style={{
                  backgroundColor: "var(--dp-surface)",
                  borderColor: "var(--dp-border)",
                }}
                className="flex flex-col gap-3 rounded-3xl border p-5"
              >
                <div>
                  <p
                    style={{ color: "var(--dp-ink-muted)" }}
                    className="text-[11px] font-bold uppercase tracking-wider"
                  >
                    {p.years}
                  </p>
                  <h3 className="font-serif text-xl font-bold leading-snug mt-0.5">
                    {p.periodLabel}
                  </h3>
                  <span
                    style={{
                      backgroundColor:
                        p.approvedDossiers > 0
                          ? "var(--kp-badge-ok-bg)"
                          : p.dedicatedDossiers > 0
                          ? "var(--kp-badge-draft-bg)"
                          : "var(--dp-surface-subtle)",
                      color:
                        p.approvedDossiers > 0
                          ? "var(--kp-badge-ok-fg)"
                          : p.dedicatedDossiers > 0
                          ? "var(--kp-badge-draft-fg)"
                          : "var(--dp-ink-muted)",
                    }}
                    className="mt-2 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                  >
                    {p.statusLabel}
                  </span>
                </div>

                <dl
                  style={{
                    backgroundColor: "var(--dp-bg)",
                    borderColor: "var(--dp-border)",
                  }}
                  className="grid grid-cols-2 gap-2.5 rounded-2xl border p-3 text-xs"
                >
                  <div>
                    <dt style={{ color: "var(--dp-ink-muted)" }}>Dedicated dossiers</dt>
                    <dd className="font-serif text-xl font-bold tabular-nums">
                      {p.dedicatedDossiers}
                    </dd>
                  </div>
                  <div>
                    <dt style={{ color: "var(--dp-ink-muted)" }}>Approved</dt>
                    <dd className="font-serif text-xl font-bold tabular-nums">
                      {p.approvedDossiers}
                    </dd>
                  </div>
                  <div>
                    <dt style={{ color: "var(--dp-ink-muted)" }}>Baseline entities</dt>
                    <dd className="font-bold tabular-nums">{p.baselineEntities}</dd>
                  </div>
                  <div>
                    <dt style={{ color: "var(--dp-ink-muted)" }}>Indexed claims</dt>
                    <dd className="font-bold tabular-nums">{p.indexedClaims}</dd>
                  </div>
                </dl>

                <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs leading-relaxed">
                  {p.summary}
                </p>

                {p.openBlockers.length > 0 && (
                  <ul
                    className="list-disc pl-4 space-y-1 text-[11px]"
                    style={{ color: "var(--kp-badge-draft-fg)" }}
                  >
                    {p.openBlockers.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                )}
              </article>
            ))}
          </div>

          <section
            style={{
              backgroundColor: "var(--dp-surface)",
              borderColor: "var(--dp-border)",
            }}
            className="rounded-3xl border p-5 space-y-3"
          >
            <h3 className="font-serif text-xl font-bold">Corpus Inventory by Batch</h3>
            <div className="kp-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Batch</th>
                    <th>Dossiers</th>
                    <th>Words</th>
                    <th>Approved</th>
                    <th>Draft / Held</th>
                    <th>Errata</th>
                  </tr>
                </thead>
                <tbody>
                  {(["Batch_03A", "Batch_03B", "Historical_Audit"] as const).map((b) => {
                    const docs = dataset.documents.filter((d) => d.batch === b);
                    return (
                      <tr key={b}>
                        <td className="font-bold">{b.replace(/_/g, " ")}</td>
                        <td className="tabular-nums">{docs.length}</td>
                        <td className="tabular-nums">
                          {docs.reduce((acc, d) => acc + d.wordCount, 0).toLocaleString("en-GB")}
                        </td>
                        <td className="tabular-nums">
                          {docs.filter((d) => d.editorialApproval === "approved").length}
                        </td>
                        <td className="tabular-nums">
                          {docs.filter((d) => d.editorialApproval !== "approved").length}
                        </td>
                        <td className="tabular-nums">
                          {docs.filter((d) => d.hasErratum).length}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* 3. INDEPENDENT SOURCE VERIFICATION QUEUE */}
      {activeSubTab === "verification" && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-serif text-2xl font-bold">
              Independent Source Verification Queue ({verificationItems.length})
            </h2>
            <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs sm:text-sm">
              No source may be marked &ldquo;Directly Inspected&rdquo; unless an examiner
              records the specific edition, passage/locator, and examination notes.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={workstreamFilter === "all"}
              onClick={() => setWorkstreamFilter("all")}
              style={{
                backgroundColor:
                  workstreamFilter === "all"
                    ? "var(--dp-pill-active-bg)"
                    : "var(--dp-surface)",
                borderColor: "var(--dp-border)",
                color:
                  workstreamFilter === "all"
                    ? "var(--dp-pill-active-fg)"
                    : "var(--dp-ink)",
              }}
              className="discover-focus-ring rounded-full border px-3 py-1 text-xs font-bold"
            >
              All ({dataset.verificationQueue?.length ?? 0})
            </button>
            {(Object.keys(VERIFICATION_WORKSTREAM_META) as VerificationQueueWorkstream[]).map(
              (ws) => (
                <button
                  key={ws}
                  type="button"
                  aria-pressed={workstreamFilter === ws}
                  onClick={() => setWorkstreamFilter(ws)}
                  style={{
                    backgroundColor:
                      workstreamFilter === ws
                        ? "var(--dp-pill-active-bg)"
                        : "var(--dp-surface)",
                    borderColor: "var(--dp-border)",
                    color:
                      workstreamFilter === ws
                        ? "var(--dp-pill-active-fg)"
                        : "var(--dp-ink)",
                  }}
                  className="discover-focus-ring rounded-full border px-3 py-1 text-xs font-semibold"
                >
                  {VERIFICATION_WORKSTREAM_META[ws].shortLabel} ({workstreamCounts.get(ws) ?? 0})
                </button>
              )
            )}
          </div>

          {vqFeedback && (
            <p
              role="status"
              style={{
                backgroundColor: "var(--dp-surface)",
                borderColor: "var(--dp-border)",
                color: "var(--dp-link)",
              }}
              className="rounded-xl border px-3.5 py-2 text-xs font-bold"
            >
              {vqFeedback}
            </p>
          )}

          <div className="space-y-2.5">
            {verificationItems.map((item) => {
              const isEditing = editingVqId === item.id;
              return (
                <article
                  key={item.id}
                  style={{
                    backgroundColor: "var(--dp-surface)",
                    borderColor: "var(--dp-border)",
                  }}
                  className="rounded-2xl border p-4 text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-bold">{item.code}</span>
                    <span
                      style={{
                        backgroundColor:
                          item.inspectionStatus === "directly_inspected"
                            ? "var(--kp-badge-ok-bg)"
                            : item.inspectionStatus === "unresolved" ||
                              item.inspectionStatus === "erratum_confirmed"
                            ? "var(--kp-badge-held-bg)"
                            : "var(--kp-badge-draft-bg)",
                        color:
                          item.inspectionStatus === "directly_inspected"
                            ? "var(--kp-badge-ok-fg)"
                            : item.inspectionStatus === "unresolved" ||
                              item.inspectionStatus === "erratum_confirmed"
                            ? "var(--kp-badge-held-fg)"
                            : "var(--kp-badge-draft-fg)",
                      }}
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                    >
                      {SOURCE_INSPECTION_META[item.inspectionStatus].label}
                    </span>
                    <span style={{ color: "var(--dp-ink-muted)" }} className="text-[10px]">
                      {VERIFICATION_WORKSTREAM_META[item.workstream].label}
                    </span>
                  </div>

                  <p className="font-serif text-base font-bold leading-snug">
                    {item.author} — <em>{item.work}</em>
                  </p>
                  <div
                    style={{ color: "var(--dp-ink-muted)" }}
                    className="grid grid-cols-1 gap-1 sm:grid-cols-2 text-[11px]"
                  >
                    <p>
                      <strong style={{ color: "var(--dp-ink)" }}>Edition:</strong> {item.edition}
                    </p>
                    <p>
                      <strong style={{ color: "var(--dp-ink)" }}>Locator:</strong> {item.passageOrLocator}
                    </p>
                  </div>
                  <p style={{ color: "var(--dp-ink-muted)" }} className="leading-relaxed">
                    {item.remainingUncertainties}
                  </p>
                  {item.supportedClaimIds.length > 0 && (
                    <p className="text-[11px] font-mono opacity-75">
                      Supports: {item.supportedClaimIds.slice(0, 6).join(", ")}
                      {item.supportedClaimIds.length > 6 ? "…" : ""}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {item.directUrl && (
                      <a
                        href={item.directUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: "var(--dp-link)" }}
                        className="discover-focus-ring inline-flex items-center gap-1 font-semibold hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        <span>Open source link</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (isEditing) setEditingVqId(null);
                        else {
                          setEditingVqId(item.id);
                          setVqDraftStatus(item.inspectionStatus);
                          setVqDraftEdition(item.edition);
                          setVqDraftLocator(item.passageOrLocator);
                          setVqDraftNote(item.inspectorNotes ?? "");
                        }
                      }}
                      style={{ color: "var(--dp-link)" }}
                      className="discover-focus-ring font-bold hover:underline"
                    >
                      {isEditing ? "Cancel" : "Log inspection"}
                    </button>
                  </div>

                  {isEditing && (
                    <div
                      style={{ borderColor: "var(--dp-border)" }}
                      className="space-y-2 border-t pt-3"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <select
                          aria-label="Source inspection status"
                          value={vqDraftStatus}
                          onChange={(e) =>
                            setVqDraftStatus(e.target.value as SourceInspectionStatus)
                          }
                          style={{
                            backgroundColor: "var(--dp-bg)",
                            borderColor: "var(--dp-border)",
                            color: "var(--dp-ink)",
                          }}
                          className="rounded-lg border px-2 py-1.5 text-xs"
                        >
                          {(Object.keys(SOURCE_INSPECTION_META) as SourceInspectionStatus[]).map(
                            (k) => (
                              <option key={k} value={k}>
                                {SOURCE_INSPECTION_META[k].label}
                              </option>
                            )
                          )}
                        </select>
                        <input
                          type="text"
                          value={vqDraftEdition}
                          onChange={(e) => setVqDraftEdition(e.target.value)}
                          placeholder="Concrete examined edition…"
                          style={{
                            backgroundColor: "var(--dp-bg)",
                            borderColor: "var(--dp-border)",
                            color: "var(--dp-ink)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={vqDraftLocator}
                          onChange={(e) => setVqDraftLocator(e.target.value)}
                          placeholder="Page / folio / Ang locator…"
                          style={{
                            backgroundColor: "var(--dp-bg)",
                            borderColor: "var(--dp-border)",
                            color: "var(--dp-ink)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={vqDraftNote}
                        onChange={(e) => setVqDraftNote(e.target.value)}
                        placeholder="Inspector findings (min 12 chars required for 'Directly Inspected')…"
                        style={{
                          backgroundColor: "var(--dp-bg)",
                          borderColor: "var(--dp-border)",
                          color: "var(--dp-ink)",
                        }}
                        className="w-full rounded-lg border px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={vqBusyId === item.id}
                        onClick={() => submitVqReview(item.id)}
                        style={{
                          backgroundColor: "var(--kp-cta-bg)",
                          color: "var(--kp-cta-fg)",
                        }}
                        className="discover-focus-ring rounded-full px-4 py-1.5 text-xs font-bold disabled:opacity-50"
                      >
                        {vqBusyId === item.id ? "Saving…" : "Save inspection log"}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. SIKHSTACKS COMPARATIVE ESSAYS WORKFLOW */}
      {activeSubTab === "essays" && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-serif text-2xl font-bold">
              SikhStacks Comparative Essay Editorial Workflow ({dataset.sikhStacksEssays?.length ?? 0})
            </h2>
            <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs sm:text-sm">
              Every essay separates 7 epistemological layers and stays blocked from drafting or
              publishing until its prerequisite Khoji dossiers and source checks are approved.
            </p>
          </div>

          <div className="space-y-4">
            {(dataset.sikhStacksEssays ?? []).map((essay) => (
              <article
                key={essay.id}
                style={{
                  backgroundColor: "var(--dp-surface)",
                  borderColor: "var(--dp-border)",
                }}
                className="rounded-3xl border p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span
                        style={{ backgroundColor: "var(--dp-surface-subtle)" }}
                        className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                      >
                        Essay {essay.number} of 6
                      </span>
                      <span
                        style={{
                          backgroundColor:
                            essay.status === "ready_for_drafting"
                              ? "var(--kp-badge-ok-bg)"
                              : "var(--kp-badge-held-bg)",
                          color:
                            essay.status === "ready_for_drafting"
                              ? "var(--kp-badge-ok-fg)"
                              : "var(--kp-badge-held-fg)",
                        }}
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                      >
                        {essay.status === "ready_for_drafting" ? (
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <Lock className="h-3 w-3" aria-hidden="true" />
                        )}
                        {essay.status === "ready_for_drafting"
                          ? "Ready for drafting"
                          : "Blocked — prerequisite approval pending"}
                      </span>
                    </div>
                    <h3 className="font-serif text-2xl font-bold leading-snug">
                      {essay.title}
                    </h3>
                    <p style={{ color: "var(--dp-ink-muted)" }} className="text-sm mt-0.5">
                      {essay.subtitle}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {essay.linkedThemeCodes.map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => onOpenInParallel(code.toLowerCase())}
                        style={{
                          backgroundColor: "var(--dp-bg)",
                          borderColor: "var(--dp-border)",
                          color: "var(--dp-link)",
                        }}
                        className="discover-focus-ring rounded-full border px-2.5 py-0.5 text-[11px] font-bold hover:underline"
                      >
                        {code}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 text-xs">
                  {[
                    ["1. Established historical evidence", essay.sections.establishedEvidence],
                    ["2. Sikh teachings & Gurbani", essay.sections.sikhTeachingsAndGurbani],
                    ["3. Historical context", essay.sections.historicalContext],
                    ["4. Comparative interpretation", essay.sections.comparativeInterpretation],
                    ["5. Chronological coincidence", essay.sections.chronologicalCoincidence],
                    ["6. Documented historical influence", essay.sections.documentedInfluence],
                    ["7. Modern relevance", essay.sections.modernRelevance],
                  ].map(([title, body]) => (
                    <div
                      key={title}
                      style={{
                        backgroundColor: "var(--dp-bg)",
                        borderColor: "var(--dp-border)",
                      }}
                      className="rounded-2xl border p-3 space-y-1"
                    >
                      <p className="font-bold">{title}</p>
                      <p style={{ color: "var(--dp-ink-muted)" }} className="leading-relaxed">
                        {body}
                      </p>
                    </div>
                  ))}
                  <div
                    style={{
                      backgroundColor: "var(--kp-badge-draft-bg)",
                      borderColor: "var(--kp-badge-draft-border)",
                      color: "var(--kp-badge-draft-fg)",
                    }}
                    className="rounded-2xl border p-3 space-y-1"
                  >
                    <p className="font-bold">Editorial Anti-Superiority Guardrail</p>
                    <p className="leading-relaxed">{essay.antiSuperiorityGuardrail}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
                  {essay.linkedEntityIds.slice(0, 3).map((eid) => (
                    <button
                      key={eid}
                      type="button"
                      onClick={() => onFocusEntityInMap(eid)}
                      style={{ color: "var(--dp-link)" }}
                      className="discover-focus-ring font-semibold hover:underline"
                    >
                      Inspect {eid} in Map
                    </button>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* 5. MISSING RESEARCH & UNRESOLVED QUESTIONS */}
      {activeSubTab === "missing" && (
        <div className="space-y-5">
          <section className="space-y-3">
            <h2 className="font-serif text-2xl font-bold">
              Missing Research Recovery Register ({dataset.missingResearch?.length ?? 0})
            </h2>
            <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs sm:text-sm">
              Forensic search completed across authorised Google Drive (including Trash, Docs, and
              Colab notebooks) and local Downloads. Zero missing originals were regenerated.
            </p>
            <div className="space-y-3">
              {(dataset.missingResearch ?? []).map((m) => (
                <article
                  key={m.id}
                  style={{
                    backgroundColor: "var(--dp-surface)",
                    borderColor: "var(--dp-border)",
                  }}
                  className="rounded-3xl border p-5 space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      style={{
                        backgroundColor: "var(--kp-badge-held-bg)",
                        color: "var(--kp-badge-held-fg)",
                      }}
                      className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase"
                    >
                      Status: {m.status}
                    </span>
                    <h3 className="font-serif text-lg font-bold">{m.item}</h3>
                  </div>
                  <p style={{ color: "var(--dp-ink-muted)" }}>{m.scope}</p>
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                    <div
                      style={{ backgroundColor: "var(--dp-bg)", borderColor: "var(--dp-border)" }}
                      className="rounded-xl border p-3 space-y-1"
                    >
                      <p className="font-bold">Locations searched</p>
                      <ul className="list-disc pl-4 space-y-0.5" style={{ color: "var(--dp-ink-muted)" }}>
                        {m.locationsSearched.map((loc, i) => (
                          <li key={i}>{loc}</li>
                        ))}
                      </ul>
                    </div>
                    <div
                      style={{ backgroundColor: "var(--dp-bg)", borderColor: "var(--dp-border)" }}
                      className="rounded-xl border p-3 space-y-1"
                    >
                      <p className="font-bold">Excluded unrelated artefacts</p>
                      <ul className="list-disc pl-4 space-y-0.5" style={{ color: "var(--dp-ink-muted)" }}>
                        {m.excludedUnrelatedArtefacts.map((ex, i) => (
                          <li key={i}>{ex}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  {m.supportingArtefactsFound.length > 0 && (
                    <div
                      style={{
                        backgroundColor: "var(--kp-badge-draft-bg)",
                        color: "var(--kp-badge-draft-fg)",
                      }}
                      className="rounded-xl p-3 space-y-1"
                    >
                      <p className="font-bold">Supporting calculation artefacts found (not original dossier)</p>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {m.supportingArtefactsFound.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <p className="font-medium leading-relaxed">{m.guidance}</p>
                </article>
              ))}
            </div>
          </section>

          <section
            style={{
              backgroundColor: "var(--dp-surface)",
              borderColor: "var(--dp-border)",
            }}
            className="rounded-3xl border p-5 space-y-3"
          >
            <h2 className="font-serif text-2xl font-bold">
              Unresolved Historical Questions Across Corpus ({unresolvedQuestions.length})
            </h2>
            <ul className="space-y-2 text-xs sm:text-sm">
              {unresolvedQuestions.map((uq, i) => (
                <li
                  key={i}
                  style={{
                    backgroundColor: "var(--dp-bg)",
                    borderColor: "var(--dp-border)",
                  }}
                  className="rounded-xl border p-3 space-y-1"
                >
                  <Link
                    href={`/khoji-preview/research/${uq.slug}`}
                    style={{ color: "var(--dp-link)" }}
                    className="text-[11px] font-bold hover:underline"
                  >
                    {uq.docTitle}
                  </Link>
                  <p className="leading-relaxed">{uq.question}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
