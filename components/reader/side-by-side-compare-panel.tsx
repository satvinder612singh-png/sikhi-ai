"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Link2,
  Link2Off,
  X,
} from "lucide-react";
import {
  DEFAULT_PURATAN_WORKS,
  type PuratanLibraryWorkRecord,
} from "@/lib/puratan-library";
import {
  loadInternetArchiveBook,
  resolveEditionSource,
  sanitizeCustomReaderUrl,
  type ReaderPageDescriptor,
} from "@/lib/book-reader";
import { LiveAngPanel } from "@/components/reader/live-ang-panel";

interface SideBySideComparePanelProps {
  primaryTitle: string;
  primaryPageImageUrl: string | null;
  primaryPageNumber: number;
  primaryPrintedLabel: string | null;
  currentWork: PuratanLibraryWorkRecord;
  availableWorks: PuratanLibraryWorkRecord[];
  initialAng?: number;
  onClose: () => void;
}

type CompareTargetMode = "edition" | "work" | "live_ang" | "custom_image";

export function SideBySideComparePanel({
  primaryTitle,
  primaryPageImageUrl,
  primaryPageNumber,
  primaryPrintedLabel,
  currentWork,
  availableWorks,
  initialAng = 1,
  onClose,
}: SideBySideComparePanelProps) {
  const catalog = availableWorks.length > 0 ? availableWorks : DEFAULT_PURATAN_WORKS;

  const [targetMode, setTargetMode] = useState<CompareTargetMode>(() =>
    currentWork.editions.length > 1
      ? "edition"
      : currentWork.supports_live_ang_reader
        ? "live_ang"
        : "work"
  );

  const [selectedEditionIdx, setSelectedEditionIdx] = useState(
    currentWork.editions.length > 1 ? 1 : 0
  );
  const [selectedWorkId, setSelectedWorkId] = useState(
    catalog.find((w) => w.id !== currentWork.id)?.id || catalog[0]?.id || ""
  );
  const [customImageUrl, setCustomImageUrl] = useState("");
  const [syncPages, setSyncPages] = useState(true);
  const [rightPage, setRightPage] = useState(primaryPageNumber);
  const [rightPages, setRightPages] = useState<ReaderPageDescriptor[]>([]);
  const [loadingRight, setLoadingRight] = useState(false);
  const [rightError, setRightError] = useState<string | null>(null);

  useEffect(() => {
    if (syncPages) {
      setRightPage(primaryPageNumber);
    }
  }, [syncPages, primaryPageNumber]);

  const targetEdition = useMemo(() => {
    if (targetMode === "edition") {
      return currentWork.editions[selectedEditionIdx] || currentWork.editions[0];
    }
    if (targetMode === "work") {
      const w = catalog.find((item) => item.id === selectedWorkId);
      return w?.editions[0] || null;
    }
    return null;
  }, [targetMode, currentWork, selectedEditionIdx, catalog, selectedWorkId]);

  const targetWorkObj = useMemo(() => {
    if (targetMode === "edition") return currentWork;
    return catalog.find((w) => w.id === selectedWorkId) || currentWork;
  }, [targetMode, currentWork, catalog, selectedWorkId]);

  useEffect(() => {
    if (targetMode !== "edition" && targetMode !== "work") {
      setRightPages([]);
      setRightError(null);
      return;
    }
    if (!targetEdition) {
      setRightPages([]);
      setRightError("No digital edition available for comparison.");
      return;
    }
    const resolved = resolveEditionSource(
      targetEdition,
      targetWorkObj.licensing_status
    );
    if (!resolved.archiveId) {
      setRightPages([]);
      setRightError(
        resolved.reason ||
          "This comparison edition does not expose IIIF page images."
      );
      return;
    }

    const controller = new AbortController();
    setLoadingRight(true);
    setRightError(null);
    void loadInternetArchiveBook(resolved.archiveId, controller.signal)
      .then((book) => {
        if (controller.signal.aborted) return;
        if (book.accessRestricted) {
          setRightError(
            book.restrictionReason || "Comparison edition is access-restricted."
          );
          setRightPages([]);
        } else {
          setRightPages(book.pages);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setRightError(
          err instanceof Error
            ? err.message
            : "Could not load comparison edition pages."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingRight(false);
      });

    return () => controller.abort();
  }, [targetMode, targetEdition, targetWorkObj.licensing_status]);

  const activeRightPage =
    rightPages[Math.max(0, Math.min(rightPages.length - 1, rightPage - 1))];

  return (
    <div className="h-full w-full grid grid-cols-1 lg:grid-cols-2 min-h-0">
      {/* Left Pane: Active Manuscript / Page */}
      <section
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-primary)",
        }}
        className="flex flex-col min-h-0 border-b lg:border-b-0 lg:border-r"
      >
        <div
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
          className="shrink-0 px-3 py-2 border-b flex items-center justify-between gap-2 text-xs"
        >
          <span className="font-bold truncate">
            Primary: {primaryTitle} · Leaf {primaryPageNumber}
            {primaryPrintedLabel ? ` (p. ${primaryPrintedLabel})` : ""}
          </span>
        </div>
        <div className="flex-1 min-h-0 overflow-auto flex items-center justify-center p-3">
          {primaryPageImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={primaryPageImageUrl}
              alt={`Primary leaf ${primaryPageNumber}`}
              className="max-h-full max-w-full object-contain rounded-lg shadow-md"
            />
          ) : (
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-xs text-center px-6"
            >
              No image frame on current mode; switch primary view to IIIF or PDF page to compare folio scans side-by-side.
            </p>
          )}
        </div>
      </section>

      {/* Right Pane: Comparison Recension / Live Ang / Custom Manuscript */}
      <section
        style={{ backgroundColor: "var(--bg-primary)" }}
        className="flex flex-col min-h-0"
      >
        <div
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
          className="shrink-0 px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Comparison source type"
              value={targetMode}
              onChange={(e) =>
                setTargetMode(e.target.value as CompareTargetMode)
              }
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-2 py-1 text-xs font-semibold"
            >
              {currentWork.editions.length > 1 && (
                <option value="edition">Alternate Edition</option>
              )}
              <option value="work">Another Granth / Recension</option>
              <option value="live_ang">Live Gurbani Ang + Darpan</option>
              <option value="custom_image">Custom Folio Image URL</option>
            </select>

            {targetMode === "edition" && (
              <select
                aria-label="Select comparison edition"
                value={selectedEditionIdx}
                onChange={(e) => setSelectedEditionIdx(Number(e.target.value))}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                className="h-7 truncate rounded-lg border px-2 py-0.5 text-xs max-w-[180px]"
              >
                {currentWork.editions.map((ed, idx) => (
                  <option key={ed.id} value={idx}>
                    {ed.label}
                  </option>
                ))}
              </select>
            )}

            {targetMode === "work" && (
              <select
                aria-label="Select comparison work"
                value={selectedWorkId}
                onChange={(e) => setSelectedWorkId(e.target.value)}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                className="rounded-lg border px-2 py-1 text-xs max-w-[200px]"
              >
                {catalog.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.title_english}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {(targetMode === "edition" || targetMode === "work") && (
              <>
                <button
                  type="button"
                  onClick={() => setSyncPages((s) => !s)}
                  title="Sync page turns with left pane"
                  style={
                    syncPages
                      ? {
                          backgroundColor: "var(--accent-primary)",
                          color: "var(--cta-text)",
                        }
                      : {
                          backgroundColor: "var(--bg-tertiary)",
                          color: "var(--text-primary)",
                        }
                  }
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold"
                >
                  {syncPages ? (
                    <Link2 className="w-3 h-3" />
                  ) : (
                    <Link2Off className="w-3 h-3" />
                  )}
                  Sync
                </button>
                <button
                  type="button"
                  disabled={rightPage <= 1}
                  onClick={() => setRightPage((p) => Math.max(1, p - 1))}
                  style={{ borderColor: "var(--border-subtle)" }}
                  className="rounded-lg border p-1 disabled:opacity-40"
                  aria-label="Previous comparison page"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-[11px]">
                  {rightPage}/{rightPages.length || 1}
                </span>
                <button
                  type="button"
                  disabled={rightPage >= rightPages.length}
                  onClick={() =>
                    setRightPage((p) => Math.min(rightPages.length, p + 1))
                  }
                  style={{ borderColor: "var(--border-subtle)" }}
                  className="rounded-lg border p-1 disabled:opacity-40"
                  aria-label="Next comparison page"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Exit side-by-side comparison"
              style={{ borderColor: "var(--border-subtle)" }}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold"
            >
              <X className="w-3 h-3" />
              Close Split
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto">
          {targetMode === "live_ang" ? (
            <LiveAngPanel
              workId={currentWork.id}
              supportsLiveAng
              initialAng={initialAng}
              chapters={currentWork.chapters || []}
              mode="ang"
            />
          ) : targetMode === "custom_image" ? (
            <div className="p-4 space-y-3 h-full flex flex-col">
              <input
                type="url"
                value={customImageUrl}
                onChange={(e) => setCustomImageUrl(e.target.value)}
                placeholder="Paste permitted folio image URL (https://...)..."
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                className="w-full rounded-xl border px-3 py-2 text-xs"
              />
              <div className="flex-1 flex items-center justify-center">
                {(() => {
                  const rawUrl = customImageUrl.trim();
                  if (!rawUrl) {
                    return (
                      <p
                        style={{ color: "var(--theme-text-muted)" }}
                        className="text-xs text-center max-w-sm"
                      >
                        Enter any permitted manuscript image URL (e.g., Wikimedia Commons or Kartarpuri/Banno folio scan) to compare side-by-side.
                      </p>
                    );
                  }
                  const safeUrl = sanitizeCustomReaderUrl(rawUrl);
                  if (!safeUrl) {
                    return (
                      <p
                        style={{ color: "#ef4444" }}
                        className="text-xs text-center max-w-sm"
                      >
                        Only public HTTPS image URLs are allowed for side-by-side comparison.
                      </p>
                    );
                  }
                  return (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={safeUrl}
                      alt="Custom comparison manuscript"
                      referrerPolicy="no-referrer"
                      className="max-h-full max-w-full object-contain rounded-lg"
                    />
                  );
                })()}
              </div>
            </div>
          ) : loadingRight ? (
            <div
              style={{ color: "var(--theme-text-muted)" }}
              className="h-full flex items-center justify-center text-xs"
            >
              Loading comparison manuscript pages…
            </div>
          ) : rightError ? (
            <div className="h-full flex items-center justify-center p-6 text-center text-xs">
              {rightError}
            </div>
          ) : activeRightPage ? (
            <div className="h-full flex items-center justify-center p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeRightPage.getImageUrl(1200)}
                alt={`Comparison leaf ${activeRightPage.physicalPage}`}
                className="max-h-full max-w-full object-contain rounded-lg shadow-md"
              />
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
