"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  FileText,
  Globe2,
  Search,
  ShieldAlert,
} from "lucide-react";
import {
  EDITORIAL_APPROVAL_META,
  VERIFICATION_STATUS_META,
  type CanonicalEntity,
  type HistoricalClaim,
  type ResearchDocumentRecord,
} from "@/lib/knowledge/schema";

type LibraryFilter =
  | "all"
  | "Batch_03A"
  | "Batch_03B"
  | "Historical_Audit"
  | "world_history";

interface KhojiResearchLibraryProps {
  documents: ResearchDocumentRecord[];
  entities: CanonicalEntity[];
  claims: HistoricalClaim[];
  inventoryStats: {
    draftDocuments: number;
    draftBytes: number;
    auditDocuments: number;
    auditBytes: number;
    totalWordCount: number;
    duplicatePairs: number;
  };
  onFocusEntityInMap: (entityId: string) => void;
}

export function KhojiResearchLibrary({
  documents,
  entities,
  claims,
  inventoryStats,
  onFocusEntityInMap,
}: KhojiResearchLibraryProps) {
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [query, setQuery] = useState("");

  const entityLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of entities) map.set(e.id, e.label);
    return map;
  }, [entities]);

  const claimsCountByDoc = useMemo(() => {
    const map = new Map<string, { total: number; flagged: number }>();
    for (const c of claims) {
      if (!c.sourceDocumentSlug) continue;
      const cur = map.get(c.sourceDocumentSlug) ?? { total: 0, flagged: 0 };
      cur.total += 1;
      if (
        c.verificationStatus === "flagged_erratum" ||
        c.verificationStatus === "held"
      ) {
        cur.flagged += 1;
      }
      map.set(c.sourceDocumentSlug, cur);
    }
    return map;
  }, [claims]);

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((doc) => {
      if (filter === "world_history") {
        if (!doc.slug.includes("parallel-world-history")) return false;
      } else if (filter !== "all" && doc.batch !== filter) {
        return false;
      }
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.filename.toLowerCase().includes(q) ||
        doc.summary.toLowerCase().includes(q) ||
        doc.openFlags.some((f) => f.toLowerCase().includes(q))
      );
    });
  }, [documents, filter, query]);

  const tabs: { id: LibraryFilter; label: string }[] = [
    { id: "all", label: `All (${documents.length})` },
    {
      id: "Batch_03A",
      label: `Batch 03A (${documents.filter((d) => d.batch === "Batch_03A").length})`,
    },
    {
      id: "Batch_03B",
      label: `Batch 03B (${documents.filter((d) => d.batch === "Batch_03B").length})`,
    },
    {
      id: "Historical_Audit",
      label: `Audits (${documents.filter((d) => d.isAudit).length})`,
    },
    { id: "world_history", label: "Parallel World History (1469–1539)" },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div
          style={{
            backgroundColor: "var(--dp-surface)",
            borderColor: "var(--dp-border)",
          }}
          className="rounded-2xl border p-4"
        >
          <p style={{ color: "var(--dp-ink-muted)" }} className="text-[11px] font-bold uppercase tracking-wider">
            Research Drafts
          </p>
          <p className="mt-1 font-serif text-2xl font-bold tabular-nums">
            {inventoryStats.draftDocuments}
          </p>
          <p style={{ color: "var(--dp-ink-muted)" }} className="text-[11px]">
            {inventoryStats.draftBytes.toLocaleString("en-GB")} bytes
          </p>
        </div>

        <div
          style={{
            backgroundColor: "var(--dp-surface)",
            borderColor: "var(--dp-border)",
          }}
          className="rounded-2xl border p-4"
        >
          <p style={{ color: "var(--dp-ink-muted)" }} className="text-[11px] font-bold uppercase tracking-wider">
            Historical Audits
          </p>
          <p className="mt-1 font-serif text-2xl font-bold tabular-nums">
            {inventoryStats.auditDocuments}
          </p>
          <p style={{ color: "var(--dp-ink-muted)" }} className="text-[11px]">
            {inventoryStats.auditBytes.toLocaleString("en-GB")} bytes
          </p>
        </div>

        <div
          style={{
            backgroundColor: "var(--dp-surface)",
            borderColor: "var(--dp-border)",
          }}
          className="rounded-2xl border p-4"
        >
          <p style={{ color: "var(--dp-ink-muted)" }} className="text-[11px] font-bold uppercase tracking-wider">
            Total Words
          </p>
          <p className="mt-1 font-serif text-2xl font-bold tabular-nums">
            {inventoryStats.totalWordCount.toLocaleString("en-GB")}
          </p>
          <p style={{ color: "var(--dp-ink-muted)" }} className="text-[11px]">
            Verbatim originals
          </p>
        </div>

        <div
          style={{
            backgroundColor: "var(--dp-surface)",
            borderColor: "var(--dp-border)",
          }}
          className="rounded-2xl border p-4"
        >
          <p style={{ color: "var(--dp-ink-muted)" }} className="text-[11px] font-bold uppercase tracking-wider">
            Claims Indexed
          </p>
          <p className="mt-1 font-serif text-2xl font-bold tabular-nums">
            {claims.length}
          </p>
          <p style={{ color: "var(--dp-ink-muted)" }} className="text-[11px]">
            All unpublished in preview
          </p>
        </div>
      </div>

      <div
        style={{
          backgroundColor: "var(--dp-surface)",
          borderColor: "var(--dp-border)",
        }}
        className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border p-3.5 sm:p-4"
      >
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => {
            const active = filter === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                aria-pressed={active}
                style={{
                  backgroundColor: active
                    ? "var(--dp-pill-active-bg)"
                    : "var(--dp-surface-subtle)",
                  color: active ? "var(--dp-pill-active-fg)" : "var(--dp-ink)",
                }}
                className="discover-focus-ring rounded-full px-3 py-1.5 text-xs font-semibold transition"
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <label className="relative min-w-[210px] flex-1 max-w-xs">
          <span className="sr-only">Search research library</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 opacity-55"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter documents or flags…"
            style={{
              backgroundColor: "var(--dp-bg)",
              borderColor: "var(--dp-border)",
              color: "var(--dp-ink)",
            }}
            className="discover-focus-ring w-full rounded-full border py-1.5 pl-9 pr-3 text-xs sm:text-sm"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filteredDocs.map((doc) => {
          const docClaims = claimsCountByDoc.get(doc.slug) ?? {
            total: 0,
            flagged: 0,
          };
          const isParallel = doc.slug.includes("parallel-world-history");
          return (
            <article
              key={doc.slug}
              style={{
                backgroundColor: "var(--dp-surface)",
                borderColor: "var(--dp-border)",
              }}
              className="flex flex-col justify-between gap-4 rounded-3xl border p-5 shadow-sm"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    style={{
                      backgroundColor: "var(--dp-surface-subtle)",
                      color: "var(--dp-ink)",
                    }}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                  >
                    {isParallel ? (
                      <Globe2 className="h-3 w-3" aria-hidden="true" />
                    ) : doc.isAudit ? (
                      <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <FileText className="h-3 w-3" aria-hidden="true" />
                    )}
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
                    className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                  >
                    {doc.hasErratum
                      ? "Erratum flagged"
                      : EDITORIAL_APPROVAL_META[doc.editorialApproval].shortLabel}
                  </span>

                  <span
                    style={{ color: "var(--dp-ink-muted)" }}
                    className="text-[11px] font-medium tabular-nums"
                  >
                    {doc.wordCount.toLocaleString("en-GB")} words ·{" "}
                    {doc.byteCount.toLocaleString("en-GB")} B
                  </span>
                </div>

                <h3 className="font-serif text-xl font-bold leading-snug">
                  <Link
                    href={`/khoji-preview/research/${doc.slug}`}
                    className="discover-focus-ring rounded hover:underline underline-offset-4"
                  >
                    {doc.title}
                  </Link>
                </h3>

                <p
                  style={{ color: "var(--dp-ink-muted)" }}
                  className="text-sm leading-relaxed line-clamp-3"
                >
                  {doc.summary}
                </p>

                {doc.openFlags.length > 0 && (
                  <p
                    style={{
                      color: doc.hasErratum
                        ? "var(--kp-badge-held-fg)"
                        : "var(--kp-badge-draft-fg)",
                    }}
                    className="flex items-start gap-1.5 text-[11px] leading-snug"
                  >
                    <AlertTriangle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{doc.openFlags[0]}</span>
                  </p>
                )}

                {doc.connectedEntityIds.filter((eid) => entityLabelById.has(eid)).length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {doc.connectedEntityIds
                      .filter((eid) => entityLabelById.has(eid))
                      .slice(0, 4)
                      .map((eid) => (
                        <button
                          key={eid}
                          type="button"
                          onClick={() => onFocusEntityInMap(eid)}
                          style={{
                            backgroundColor: "var(--dp-bg)",
                            borderColor: "var(--dp-border)",
                            color: "var(--dp-ink-muted)",
                          }}
                          className="discover-focus-ring rounded-full border px-2.5 py-0.5 text-[10px] font-semibold hover:opacity-90"
                        >
                          {entityLabelById.get(eid)}
                        </button>
                      ))}
                  </div>
                )}
              </div>

              <div
                style={{ borderColor: "var(--dp-border)" }}
                className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs"
              >
                <span style={{ color: "var(--dp-ink-muted)" }}>
                  {doc.levels.length > 0 ? `${doc.levels.length}/5 levels` : "Audit / Register"}{" "}
                  · {docClaims.total} claims
                  {docClaims.flagged > 0 ? ` (${docClaims.flagged} held/erratum)` : ""} ·{" "}
                  {VERIFICATION_STATUS_META[doc.verificationStatus].shortLabel}
                </span>

                <Link
                  href={`/khoji-preview/research/${doc.slug}`}
                  style={{
                    backgroundColor: "var(--kp-cta-bg)",
                    color: "var(--kp-cta-fg)",
                  }}
                  className="discover-focus-ring inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition hover:brightness-95"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Read full dossier</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
