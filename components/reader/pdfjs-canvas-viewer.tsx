"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ExternalLink, RefreshCw, Sparkles } from "lucide-react";
import type { ReaderFitMode, ReaderLayoutMode } from "@/lib/book-reader";

export interface PdfTelemetry {
  numPages: number;
  pageLabels: string[] | null;
  loadedBytes: number;
  totalBytes: number;
  rangeRequestsActive: boolean;
}

interface PdfjsCanvasViewerProps {
  pdfUrl: string;
  currentPage: number;
  layoutMode: ReaderLayoutMode;
  fitMode: ReaderFitMode;
  zoomPct: number;
  coverSoloInDouble: boolean;
  onPageChange: (nextPage: number) => void;
  onZoomChange?: (nextZoom: number) => void;
  onDocumentReady?: (telemetry: PdfTelemetry) => void;
  onProgress?: (loaded: number, total: number) => void;
  onCapturePageImage?: (dataUrl: string, pageNum: number) => void;
  onError?: (message: string) => void;
  onFallbackToEmbed?: () => void;
  originalSourceUrl?: string;
}

type PdfDocProxy = Awaited<
  ReturnType<typeof import("pdfjs-dist")["getDocument"]>["promise"]
>;

function PdfPageCanvasSlot({
  pdfDoc,
  pageNumber,
  pageLabel,
  fitMode,
  zoomPct,
  containerWidth,
  containerHeight,
  isDoubleSpread,
  onCapturePageImage,
}: {
  pdfDoc: PdfDocProxy;
  pageNumber: number;
  pageLabel: string | null;
  fitMode: ReaderFitMode;
  zoomPct: number;
  containerWidth: number;
  containerHeight: number;
  isDoubleSpread: boolean;
  onCapturePageImage?: (dataUrl: string, pageNum: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rendering, setRendering] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let activeRenderTask: { cancel: () => void; promise: Promise<void> } | null =
      null;

    async function draw() {
      const canvas = canvasRef.current;
      if (!canvas) return;
      setRendering(true);
      setPageError(null);

      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const availW = Math.max(
          280,
          isDoubleSpread ? containerWidth * 0.46 : containerWidth * 0.9
        );
        const availH = Math.max(320, containerHeight - 72);

        let baseScale = 1.1;
        if (fitMode === "fit-height") {
          baseScale = availH / baseViewport.height;
        } else if (fitMode === "fit-width") {
          baseScale = availW / baseViewport.width;
        } else {
          baseScale = 760 / baseViewport.width;
        }

        const cssScale = Math.max(0.25, Math.min(4, baseScale * (zoomPct / 100)));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const renderViewport = page.getViewport({ scale: cssScale * dpr });
        const cssViewport = page.getViewport({ scale: cssScale });

        canvas.width = Math.floor(renderViewport.width);
        canvas.height = Math.floor(renderViewport.height);
        canvas.style.width = `${Math.floor(cssViewport.width)}px`;
        canvas.style.height = `${Math.floor(cssViewport.height)}px`;

        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas 2D context unavailable.");

        activeRenderTask = page.render({
          canvasContext: ctx,
          canvas,
          viewport: renderViewport,
        });
        await activeRenderTask.promise;
        if (!cancelled) setRendering(false);
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : "";
        if (!msg.toLowerCase().includes("cancel")) {
          setPageError(msg || "Unable to render PDF page.");
          setRendering(false);
        }
      }
    }

    void draw();
    return () => {
      cancelled = true;
      try {
        activeRenderTask?.cancel();
      } catch {
        // ignore cancel
      }
      if (canvasRef.current) {
        canvasRef.current.width = 0;
        canvasRef.current.height = 0;
      }
    };
  }, [
    pdfDoc,
    pageNumber,
    fitMode,
    zoomPct,
    containerWidth,
    containerHeight,
    isDoubleSpread,
  ]);

  return (
    <div
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
      className="relative rounded-xl border shadow-lg overflow-hidden flex flex-col items-center shrink-0"
    >
      {pageError ? (
        <div className="p-8 text-center text-xs space-y-2 max-w-sm">
          <AlertTriangle className="w-6 h-6 mx-auto text-amber-500" />
          <p className="font-semibold">{pageError}</p>
        </div>
      ) : (
        <div className="relative bg-white">
          <canvas ref={canvasRef} className="block select-none" />
          {rendering && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/10 backdrop-blur-[1px] text-xs font-bold text-zinc-900">
              Rendering Page {pageNumber}…
            </div>
          )}
        </div>
      )}

      <div
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
          color: "var(--theme-text-muted)",
        }}
        className="w-full border-t px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]"
      >
        <span>
          PDF Page {pageNumber}
          {pageLabel && pageLabel !== String(pageNumber)
            ? ` · Printed p. ${pageLabel}`
            : ""}
        </span>
        {onCapturePageImage && !pageError && !rendering && (
          <button
            type="button"
            onClick={() => {
              if (!canvasRef.current) return;
              try {
                onCapturePageImage(
                  canvasRef.current.toDataURL("image/png"),
                  pageNumber
                );
              } catch {
                // ignore canvas read error
              }
            }}
            style={{ color: "var(--accent-text)" }}
            className="inline-flex items-center gap-1 font-semibold hover:underline"
          >
            <Sparkles className="w-3 h-3" />
            Deep Zoom
          </button>
        )}
      </div>
    </div>
  );
}

function ContinuousPdfSlot({
  pdfDoc,
  pageNumber,
  pageLabel,
  fitMode,
  zoomPct,
  containerWidth,
  containerHeight,
  onBecameVisible,
  onCapturePageImage,
}: {
  pdfDoc: PdfDocProxy;
  pageNumber: number;
  pageLabel: string | null;
  fitMode: ReaderFitMode;
  zoomPct: number;
  containerWidth: number;
  containerHeight: number;
  onBecameVisible: (pageNum: number) => void;
  onCapturePageImage?: (dataUrl: string, pageNum: number) => void;
}) {
  const slotRef = useRef<HTMLDivElement | null>(null);
  const [activated, setActivated] = useState(pageNumber <= 2);

  useEffect(() => {
    const el = slotRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setActivated(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActivated(true);
            if (entry.intersectionRatio >= 0.45) {
              onBecameVisible(pageNumber);
            }
          } else {
            // Unload far-off canvases to keep memory bounded on >1 GB documents
            setActivated(false);
          }
        }
      },
      { rootMargin: "550px 0px", threshold: [0.01, 0.45] }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [pageNumber, onBecameVisible]);

  return (
    <div
      ref={slotRef}
      data-pdf-page={pageNumber}
      className="flex justify-center py-2"
    >
      {activated ? (
        <PdfPageCanvasSlot
          pdfDoc={pdfDoc}
          pageNumber={pageNumber}
          pageLabel={pageLabel}
          fitMode={fitMode}
          zoomPct={zoomPct}
          containerWidth={containerWidth}
          containerHeight={containerHeight}
          isDoubleSpread={false}
          onCapturePageImage={onCapturePageImage}
        />
      ) : (
        <div
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--theme-text-muted)",
          }}
          className="w-[min(90vw,740px)] h-[760px] rounded-xl border flex items-center justify-center text-xs"
        >
          PDF Page {pageNumber}
        </div>
      )}
    </div>
  );
}

export function PdfjsCanvasViewer({
  pdfUrl,
  currentPage,
  layoutMode,
  fitMode,
  zoomPct,
  coverSoloInDouble,
  onPageChange,
  onZoomChange,
  onDocumentReady,
  onProgress,
  onCapturePageImage,
  onError,
  onFallbackToEmbed,
  originalSourceUrl,
}: PdfjsCanvasViewerProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PdfDocProxy | null>(null);
  const [pageLabels, setPageLabels] = useState<string[] | null>(null);
  const [loadPct, setLoadPct] = useState<number>(0);
  const [loadedBytes, setLoadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [boxSize, setBoxSize] = useState({ width: 960, height: 680 });

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setBoxSize({ width: rect.width, height: rect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let destroyed = false;
    const probe = new AbortController();
    let loadingTask: ReturnType<
      typeof import("pdfjs-dist")["getDocument"]
    > | null = null;

    async function loadPdf() {
      setPdfDoc(null);
      setErrorMsg(null);
      setLoadPct(0);
      setLoadedBytes(0);
      setTotalBytes(0);

      try {
        const pdfjs = await import("pdfjs-dist");
        if (destroyed) return;
        const rangeInfo = await fetch(pdfUrl, {
          method: "HEAD", credentials: "omit", referrerPolicy: "no-referrer",
          signal: AbortSignal.any([probe.signal, AbortSignal.timeout(2500)]),
        }).catch(() => null);
        if (destroyed) return;
        const size = Number(rangeInfo?.headers.get("content-length"));
        const ranges = rangeInfo?.headers.get("accept-ranges")?.toLowerCase() === "bytes";
        if (rangeInfo?.ok && size > 20 * 1024 * 1024 && !ranges) {
          throw new Error("This large PDF’s host does not expose byte-range access. Open the original source to read it.");
        }
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        loadingTask = pdfjs.getDocument({
          url: pdfUrl,
          rangeChunkSize: 256 * 1024,
          disableAutoFetch: true,
          disableStream: true,
        });

        loadingTask.onProgress = (p: { loaded: number; total: number }) => {
          if (destroyed) return;
          setLoadedBytes(p.loaded || 0);
          setTotalBytes(p.total || 0);
          if (p.total > 0) {
            setLoadPct(Math.min(100, Math.round((p.loaded / p.total) * 100)));
          }
          onProgress?.(p.loaded || 0, p.total || 0);
        };

        const doc = await loadingTask.promise;
        if (destroyed) {
          await doc.cleanup();
          return;
        }
        setPdfDoc(doc);
        const labels = await doc.getPageLabels().catch(() => null);
        if (destroyed) return;

        setPageLabels(labels);
        onDocumentReady?.({
          numPages: doc.numPages,
          pageLabels: labels,
          loadedBytes,
          totalBytes,
          rangeRequestsActive: ranges,
        });
      } catch (err) {
        if (destroyed) return;
        const raw = err instanceof Error ? err.message : "Failed to load PDF.";
        const friendly =
          raw.toLowerCase().includes("cors") ||
          raw.toLowerCase().includes("failed to fetch") ||
          raw.toLowerCase().includes("network")
            ? "The external host blocked direct cross-origin PDF byte-range streaming (CORS) or timed out. Use the official embed or open the original source directly."
            : raw;
        setErrorMsg(friendly);
        onError?.(friendly);
      }
    }

    void loadPdf();
    return () => {
      destroyed = true;
      probe.abort();
      void loadingTask?.destroy().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfUrl, reloadNonce]);

  const totalPages = pdfDoc?.numPages || 0;
  const visiblePageNumbers = useMemo(() => {
    if (!totalPages) return [];
    const safePage = Math.max(1, Math.min(totalPages, currentPage));
    if (layoutMode === "single") return [safePage];
    if (layoutMode === "double") {
      if (coverSoloInDouble && safePage === 1) return [1];
      const left = coverSoloInDouble
        ? safePage % 2 === 0
          ? safePage
          : safePage - 1
        : safePage % 2 === 1
          ? safePage
          : safePage - 1;
      const safeLeft = Math.max(1, left);
      return safeLeft + 1 <= totalPages ? [safeLeft, safeLeft + 1] : [safeLeft];
    }
    return [];
  }, [totalPages, currentPage, layoutMode, coverSoloInDouble]);

  const lastVisibleRef = useRef(currentPage);
  const handleContinuousVisible = useCallback(
    (p: number) => {
      if (p !== lastVisibleRef.current) {
        lastVisibleRef.current = p;
        onPageChange(p);
      }
    },
    [onPageChange]
  );

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if ((e.ctrlKey || e.metaKey) && onZoomChange) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 15 : -15;
      onZoomChange(Math.max(50, Math.min(350, zoomPct + delta)));
    }
  };

  if (errorMsg) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-3 max-w-lg mx-auto">
        <AlertTriangle className="w-9 h-9 text-amber-500" />
        <h3 className="font-serif text-lg font-bold">PDF Streaming Fallback</h3>
        <p style={{ color: "var(--theme-text-muted)" }} className="text-xs leading-relaxed">
          {errorMsg}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry Range Stream
          </button>
          {onFallbackToEmbed && (
            <button
              type="button"
              onClick={onFallbackToEmbed}
              style={{
                backgroundColor: "var(--accent-primary)",
                color: "var(--cta-text)",
              }}
              className="rounded-xl px-4 py-2 text-xs font-bold"
            >
              Switch to Official Embed
            </button>
          )}
          {originalSourceUrl && (
            <a
              href={originalSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ borderColor: "var(--border-subtle)" }}
              className="inline-flex items-center gap-1 rounded-xl border px-3.5 py-2 text-xs font-semibold"
            >
              Open Original PDF
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>
    );
  }

  if (!pdfDoc) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-3">
        <div className="w-64 space-y-2">
          <p className="text-xs font-bold">
            Initialising PDF.js HTTP Range Stream…
          </p>
          <div
            style={{ backgroundColor: "var(--bg-tertiary)" }}
            className="w-full h-2 rounded-full overflow-hidden"
          >
            <div
              style={{
                width: `${Math.max(8, loadPct)}%`,
                backgroundColor: "var(--accent-primary)",
              }}
              className="h-full transition-all duration-200"
            />
          </div>
          <p style={{ color: "var(--theme-text-muted)" }} className="text-[11px]">
            {totalBytes > 0
              ? `Fetched ${(loadedBytes / (1024 * 1024)).toFixed(2)} MB of ${(totalBytes / (1024 * 1024)).toFixed(2)} MB (${loadPct}%) — displaying Page 1 without full download`
              : "Requesting initial 256 KB byte range…"}
          </p>
        </div>
      </div>
    );
  }

  if (layoutMode === "continuous") {
    return (
      <div
        ref={viewportRef}
        onWheel={handleWheel}
        className="h-full w-full overflow-y-auto overflow-x-auto px-3 sm:px-6 py-4 space-y-4"
      >
        {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
          <ContinuousPdfSlot
            key={pageNum}
            pdfDoc={pdfDoc}
            pageNumber={pageNum}
            pageLabel={pageLabels?.[pageNum - 1] ?? null}
            fitMode={fitMode}
            zoomPct={zoomPct}
            containerWidth={boxSize.width}
            containerHeight={boxSize.height}
            onBecameVisible={handleContinuousVisible}
            onCapturePageImage={onCapturePageImage}
          />
        ))}
      </div>
    );
  }

  return (
    <div
      ref={viewportRef}
      onWheel={handleWheel}
      className="h-full w-full overflow-auto flex items-center justify-center p-2 sm:p-4"
    >
      <div
        className={`flex items-start justify-center gap-3 sm:gap-4 ${
          layoutMode === "double" && visiblePageNumbers.length === 2
            ? "flex-col lg:flex-row"
            : "flex-row"
        }`}
      >
        {visiblePageNumbers.map((pageNum) => (
          <PdfPageCanvasSlot
            key={pageNum}
            pdfDoc={pdfDoc}
            pageNumber={pageNum}
            pageLabel={pageLabels?.[pageNum - 1] ?? null}
            fitMode={fitMode}
            zoomPct={zoomPct}
            containerWidth={boxSize.width}
            containerHeight={boxSize.height}
            isDoubleSpread={
              layoutMode === "double" && visiblePageNumbers.length === 2
            }
            onCapturePageImage={onCapturePageImage}
          />
        ))}
      </div>
    </div>
  );
}
