"use client";

import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  Columns2,
  Eye,
  MapPin,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type {
  ManuscriptAnnotation,
  ResearchCollectionItem,
} from "@/lib/research-studio";

interface ManuscriptViewerProps {
  item: ResearchCollectionItem;
  canAnnotate?: boolean;
  onSaveChanges?: (patch: Partial<ResearchCollectionItem>) => Promise<void> | void;
}

/**
 * Browser-native high-resolution Manuscript & Archival Folio Viewer.
 * Supports zoom (50%-300%), focal pan, side-by-side comparison,
 * coordinate-pinned folio annotations, Gurmukhi + translation transcription notes,
 * and strict provenance flagging for future client-side Tesseract.js Gurmukhi OCR.
 */
export function ManuscriptViewer({
  item,
  canAnnotate = false,
  onSaveChanges,
}: ManuscriptViewerProps) {
  const [zoom, setZoom] = useState(100);
  const [panX, setPanX] = useState(50);
  const [panY, setPanY] = useState(50);
  const [compareMode, setCompareMode] = useState<
    "transcription" | "side_by_side_image"
  >("transcription");
  const [compareImageUrl, setCompareImageUrl] = useState("");
  const [activePageLabel, setActivePageLabel] = useState("Folio 1");
  const [pinDraft, setPinDraft] = useState<{ x: number; y: number } | null>(null);
  const [pinNote, setPinNote] = useState("");
  const [pinGurmukhi, setPinGurmukhi] = useState("");
  const [gurmukhiText, setGurmukhiText] = useState(item.gurmukhi_text || "");
  const [translationText, setTranslationText] = useState(item.translation || "");
  const [transcriptionNote, setTranscriptionNote] = useState(
    item.transcription_note || ""
  );
  const [ocrStatus, setOcrStatus] = useState<
    NonNullable<ResearchCollectionItem["ocr_status"]>
  >(item.ocr_status || "none");
  const [saving, setSaving] = useState(false);

  const imgContainerRef = useRef<HTMLDivElement | null>(null);

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canAnnotate || !imgContainerRef.current) return;
    const rect = imgContainerRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setPinDraft({
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
    });
  };

  const handleSavePin = async () => {
    if (!pinDraft || !pinNote.trim() || !onSaveChanges) return;
    setSaving(true);
    try {
      const nextAnn: ManuscriptAnnotation = {
        id: `ann_${Date.now().toString(36)}`,
        pageLabel: activePageLabel.trim() || "Folio 1",
        xPercent: pinDraft.x,
        yPercent: pinDraft.y,
        note: pinNote.trim(),
        gurmukhiExcerpt: pinGurmukhi.trim() || null,
        authorUid: "self",
        authorName: "Researcher",
        createdAt: new Date().toISOString(),
      };
      await onSaveChanges({
        annotations: [...(item.annotations || []), nextAnn],
      });
      setPinDraft(null);
      setPinNote("");
      setPinGurmukhi("");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTranscription = async () => {
    if (!onSaveChanges) return;
    setSaving(true);
    try {
      await onSaveChanges({
        gurmukhi_text: gurmukhiText.trim() || null,
        translation: translationText.trim() || null,
        transcription_note: transcriptionNote.trim() || null,
        ocr_status: ocrStatus,
      });
    } finally {
      setSaving(false);
    }
  };

  const removeAnnotation = async (annId: string) => {
    if (!onSaveChanges || !canAnnotate) return;
    setSaving(true);
    try {
      await onSaveChanges({
        annotations: (item.annotations || []).filter((a) => a.id !== annId),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-primary)",
      }}
      className="rounded-2xl border p-4 sm:p-5 space-y-4"
    >
      {/* Provenance & Zoom Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div className="min-w-0">
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#C59B27]">
            Manuscript &amp; Source Inspector · {item.kind.replaceAll("_", " ")}
          </span>
          <h3 className="font-serif text-lg sm:text-xl font-bold truncate">
            {item.title}
          </h3>
          <p style={{ color: "var(--theme-text-muted)" }} className="text-xs">
            Attribution: {item.source_attribution} · Rights: {item.copyright_status}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(50, z - 25))}
            aria-label="Zoom out manuscript"
            className="rounded-lg border border-[var(--border-subtle)] p-1.5 hover:border-[#C59B27]"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="min-w-[44px] text-center font-mono font-semibold">
            {zoom}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(300, z + 25))}
            aria-label="Zoom in manuscript"
            className="rounded-lg border border-[var(--border-subtle)] p-1.5 hover:border-[#C59B27]"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(100);
              setPanX(50);
              setPanY(50);
            }}
            aria-label="Reset zoom and pan"
            className="rounded-lg border border-[var(--border-subtle)] p-1.5 hover:border-[#C59B27]"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              setCompareMode((m) =>
                m === "transcription" ? "side_by_side_image" : "transcription"
              )
            }
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 font-semibold hover:border-[#C59B27]"
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span>
              {compareMode === "transcription"
                ? "Compare Image"
                : "Gurmukhi Split"}
            </span>
          </button>
        </div>
      </div>

      {/* Main Side-by-Side Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Left: High-Res Interactive Folio Canvas */}
        <div className="space-y-2.5">
          <div
            ref={imgContainerRef}
            onClick={handleCanvasClick}
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
            }}
            className={`relative h-[320px] sm:h-[400px] rounded-xl border overflow-hidden flex items-center justify-center ${
              canAnnotate ? "cursor-crosshair" : "cursor-default"
            }`}
          >
            {item.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={item.image_url}
                alt={item.title}
                loading="lazy"
                decoding="async"
                style={{
                  objectPosition: `${panX}% ${panY}%`,
                  transform: `scale(${(zoom / 100).toFixed(2)})`,
                  transformOrigin: `${panX}% ${panY}%`,
                }}
                className="max-h-full max-w-full object-contain transition-transform duration-150 select-none"
              />
            ) : (
              <div className="p-6 text-center space-y-2 max-w-sm">
                <Eye className="w-8 h-8 mx-auto opacity-50 text-[#C59B27]" />
                <p className="font-serif text-base font-bold">
                  No Manuscript Image Attached Yet
                </p>
                <p style={{ color: "var(--theme-text-muted)" }} className="text-xs">
                  Add a high-resolution Wikimedia Commons, GurmatVeechar, or approved institutional folio image URL to inspect, zoom, and pin page annotations.
                </p>
              </div>
            )}

            {/* Existing Coordinate Pins */}
            {(item.annotations || []).map((ann, idx) => (
              <div
                key={ann.id}
                style={{ left: `${ann.xPercent}%`, top: `${ann.yPercent}%` }}
                title={`${ann.pageLabel}: ${ann.note}`}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-10 h-6 w-6 rounded-full bg-amber-400 text-[#14120F] border-2 border-white shadow-md flex items-center justify-center text-[11px] font-extrabold"
              >
                {idx + 1}
              </div>
            ))}

            {pinDraft && (
              <div
                style={{ left: `${pinDraft.x}%`, top: `${pinDraft.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-20 h-6 w-6 rounded-full bg-emerald-400 text-[#14120F] border-2 border-white shadow flex items-center justify-center"
              >
                <MapPin className="w-3.5 h-3.5" />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <label className="space-y-0.5">
              <span>Pan X ({panX}%)</span>
              <input
                type="range"
                min={0}
                max={100}
                value={panX}
                onChange={(e) => setPanX(Number(e.target.value))}
                className="w-full"
              />
            </label>
            <label className="space-y-0.5">
              <span>Pan Y ({panY}%)</span>
              <input
                type="range"
                min={0}
                max={100}
                value={panY}
                onChange={(e) => setPanY(Number(e.target.value))}
                className="w-full"
              />
            </label>
          </div>

          {canAnnotate && (
            <div className="rounded-xl border border-[var(--border-subtle)] p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold">
                  {pinDraft
                    ? `New Pin at (${pinDraft.x}%, ${pinDraft.y}%)`
                    : "Click anywhere on the folio viewer above to place an annotation pin"}
                </span>
                <input
                  type="text"
                  value={activePageLabel}
                  onChange={(e) => setActivePageLabel(e.target.value)}
                  placeholder="Folio / Ang"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="w-28 rounded-lg border px-2 py-1 text-xs"
                />
              </div>
              {pinDraft && (
                <>
                  <input
                    type="text"
                    value={pinGurmukhi}
                    onChange={(e) => setPinGurmukhi(e.target.value)}
                    lang="pa"
                    placeholder="Optional Gurmukhi word/line at this locus..."
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="w-full rounded-lg border px-2.5 py-1.5 font-gurmukhi text-sm"
                  />
                  <textarea
                    rows={2}
                    value={pinNote}
                    onChange={(e) => setPinNote(e.target.value)}
                    placeholder="Orthographic / scriptural observation..."
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="w-full rounded-lg border px-2.5 py-1.5 text-xs"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={saving || !pinNote.trim()}
                      onClick={() => void handleSavePin()}
                      className="rounded-lg bg-gradient-to-r from-[#C59B27] to-[#D97706] px-3 py-1.5 font-bold text-[#14120F] disabled:opacity-50"
                    >
                      Save Folio Pin
                    </button>
                    <button
                      type="button"
                      onClick={() => setPinDraft(null)}
                      className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5"
                    >
                      Cancel
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Right: Transcription + Translation OR Side-by-Side Comparison */}
        <div className="space-y-3">
          {compareMode === "side_by_side_image" ? (
            <div className="space-y-2">
              <input
                type="url"
                value={compareImageUrl}
                onChange={(e) => setCompareImageUrl(e.target.value)}
                placeholder="Paste 2nd manuscript / edition URL (https://... or /...)"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="w-full rounded-lg border px-3 py-1.5 text-xs"
              />
              <div
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="h-[320px] sm:h-[360px] rounded-xl border flex items-center justify-center overflow-hidden p-2"
              >
                {compareImageUrl.trim() ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={compareImageUrl.trim()}
                    alt="Side-by-side comparison manuscript"
                    loading="lazy"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <p style={{ color: "var(--theme-text-muted)" }} className="text-xs text-center px-6">
                    Enter an image URL from an alternate recension (e.g., Kartarpuri Bir vs Banno Bir or folio variant) for side-by-side palaeographic comparison.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-2.5 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">
                    Gurmukhi OCR Readiness &amp; Scriptural Integrity
                  </p>
                  <p className="opacity-85 leading-snug">
                    Future client-side Tesseract.js (`pan.traineddata`) output is always tagged{" "}
                    <code className="font-mono">unverified_ocr</code> and is never treated as canonical Gurbani until scholar verification.
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-bold uppercase tracking-wider text-[10px]">
                  Original Gurmukhi Text
                </label>
                <textarea
                  rows={3}
                  lang="pa"
                  readOnly={!canAnnotate}
                  value={gurmukhiText}
                  onChange={(e) => setGurmukhiText(e.target.value)}
                  placeholder="Enter exact original Gurmukhi text (preserved verbatim)..."
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="w-full rounded-xl border px-3 py-2 font-gurmukhi text-base"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold uppercase tracking-wider text-[10px]">
                  English Translation
                </label>
                <textarea
                  rows={3}
                  readOnly={!canAnnotate}
                  value={translationText}
                  onChange={(e) => setTranslationText(e.target.value)}
                  placeholder="Scholarly translation or paraphrase..."
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="w-full rounded-xl border px-3 py-2 text-xs leading-relaxed"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold uppercase tracking-wider text-[10px]">
                  Transcription / Palaeographic Notes
                </label>
                <textarea
                  rows={2}
                  readOnly={!canAnnotate}
                  value={transcriptionNote}
                  onChange={(e) => setTranscriptionNote(e.target.value)}
                  placeholder="Lariwar spacing, lagan-matra observations, colophon date..."
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="w-full rounded-xl border px-3 py-2 text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2">
                  <span className="font-semibold">OCR / Verification Tag:</span>
                  <select
                    disabled={!canAnnotate}
                    value={ocrStatus}
                    onChange={(e) =>
                      setOcrStatus(
                        e.target.value as NonNullable<ResearchCollectionItem["ocr_status"]>
                      )
                    }
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="rounded-lg border px-2 py-1 text-xs"
                  >
                    <option value="none">Manual Entry</option>
                    <option value="unverified_ocr">Unverified OCR Draft (Future Tesseract.js)</option>
                    <option value="human_verified">Human Scholar Verified</option>
                  </select>
                </label>

                {canAnnotate && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveTranscription()}
                    className="rounded-xl bg-gradient-to-r from-[#C59B27] to-[#D97706] px-4 py-1.5 font-bold text-[#14120F] disabled:opacity-50"
                  >
                    {saving ? "Saving…" : "Save Transcription"}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Annotations List */}
          {(item.annotations || []).length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
              <p className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                Page Annotations ({item.annotations.length})
              </p>
              <ul className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
                {item.annotations.map((ann, idx) => (
                  <li
                    key={ann.id}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="rounded-lg border p-2 flex items-start justify-between gap-2"
                  >
                    <div>
                      <span className="font-bold text-[#C59B27]">
                        #{idx + 1} · {ann.pageLabel}
                      </span>
                      {ann.gurmukhiExcerpt && (
                        <p lang="pa" className="font-gurmukhi text-sm mt-0.5">
                          {ann.gurmukhiExcerpt}
                        </p>
                      )}
                      <p className="mt-0.5 opacity-90">{ann.note}</p>
                    </div>
                    {canAnnotate && (
                      <button
                        type="button"
                        onClick={() => void removeAnnotation(ann.id)}
                        className="text-[11px] text-rose-400 hover:underline shrink-0"
                      >
                        Remove
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
