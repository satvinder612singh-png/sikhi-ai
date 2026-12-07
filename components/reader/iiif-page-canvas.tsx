"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, ExternalLink, RefreshCw, Sparkles } from "lucide-react";
import type {
  ReaderFitMode,
  ReaderLayoutMode,
  ReaderPageDescriptor,
} from "@/lib/book-reader";

interface IiifPageCanvasProps {
  pages: ReaderPageDescriptor[];
  currentPage: number;
  layoutMode: ReaderLayoutMode;
  fitMode: ReaderFitMode;
  zoomPct: number;
  coverSoloInDouble: boolean;
  smoothTransitions: boolean;
  onPageChange: (nextPage: number) => void;
  onZoomChange?: (nextZoom: number) => void;
  onOpenDeepZoom?: (page: ReaderPageDescriptor) => void;
  onFallbackToEmbed?: () => void;
  originalSourceUrl?: string;
}

function chooseTargetWidth(zoomPct: number, layoutMode: ReaderLayoutMode): number {
  if (zoomPct >= 180) return 2200;
  if (zoomPct >= 125 || layoutMode === "single") return 1400;
  return 1000;
}

function PageImageTile({
  page,
  targetWidth,
  fitMode,
  zoomPct,
  isDoubleSpread,
  onOpenDeepZoom,
}: {
  page: ReaderPageDescriptor;
  targetWidth: number;
  fitMode: ReaderFitMode;
  zoomPct: number;
  isDoubleSpread: boolean;
  onOpenDeepZoom?: (page: ReaderPageDescriptor) => void;
}) {
  const [status, setStatus] = useState<"loading" | "loaded" | "error">("loading");
  const [retryToken, setRetryToken] = useState(0);
  const src = useMemo(() => {
    const base = page.getImageUrl(targetWidth);
    if (!retryToken) return base;
    return `${base}${base.includes("?") ? "&" : "?"}retry=${retryToken}`;
  }, [page, targetWidth, retryToken]);

  useEffect(() => {
    setStatus("loading");
  }, [src]);

  const scaleFactor = zoomPct / 100;
  const imgStyle: React.CSSProperties =
    fitMode === "fit-height"
      ? {
          height: `calc((100dvh - 148px) * ${scaleFactor.toFixed(2)})`,
          width: "auto",
          maxWidth: isDoubleSpread && zoomPct <= 105 ? "100%" : "none",
        }
      : fitMode === "fit-width"
        ? {
            width: isDoubleSpread
              ? `calc(min(46vw, 680px) * ${scaleFactor.toFixed(2)})`
              : `calc(min(92vw, 960px) * ${scaleFactor.toFixed(2)})`,
            maxWidth: zoomPct <= 105 ? "100%" : "none",
            height: "auto",
          }
        : {
            width: `${Math.round(760 * scaleFactor)}px`,
            height: "auto",
          };

  return (
    <div
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
      className={`relative rounded-xl border shadow-lg overflow-hidden flex flex-col items-center justify-center shrink-0 ${
        isDoubleSpread && zoomPct <= 105 ? "lg:max-w-[calc(50%-8px)]" : "max-w-full"
      }`}
    >
      {status === "loading" && (
        <div
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--theme-text-muted)",
            aspectRatio: `${page.width || 3} / ${page.height || 4}`,
            minHeight: "340px",
            minWidth: isDoubleSpread ? "260px" : "300px",
          }}
          className="flex flex-col items-center justify-center gap-2 px-6 py-12 animate-pulse"
        >
          <span className="text-xs font-semibold">
            Loading Leaf {page.physicalPage}…
          </span>
        </div>
      )}

      {status === "error" ? (
        <div
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-primary)",
          }}
          className="flex flex-col items-center justify-center gap-3 p-8 text-center max-w-sm min-h-[300px]"
        >
          <AlertTriangle className="w-7 h-7 text-amber-500" />
          <p className="text-xs font-bold">
            Could not load Leaf {page.physicalPage} image from Internet Archive IIIF.
          </p>
          <button
            type="button"
            onClick={() => setRetryToken((r) => r + 1)}
            style={{
              backgroundColor: "var(--accent-primary)",
              color: "var(--cta-text)",
            }}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry Page
          </button>
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={`Page ${page.physicalPage}${
            page.printedPageLabel ? ` (Printed ${page.printedPageLabel})` : ""
          }`}
          draggable={false}
          onLoad={() => setStatus("loaded")}
          onError={() => setStatus("error")}
          style={imgStyle}
          className={`select-none object-contain transition-opacity duration-200 ${
            status === "loading" ? "opacity-0 absolute inset-0" : "opacity-100"
          }`}
        />
      )}

      {status === "loaded" && (
        <div
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
            color: "var(--theme-text-muted)",
          }}
          className="w-full border-t px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]"
        >
          <span>
            Leaf {page.physicalPage}
            {page.printedPageLabel ? ` · Printed p. ${page.printedPageLabel}` : ""}
          </span>
          {onOpenDeepZoom && (
            <button
              type="button"
              onClick={() => onOpenDeepZoom(page)}
              style={{ color: "var(--accent-text)" }}
              className="inline-flex items-center gap-1 font-semibold hover:underline"
            >
              <Sparkles className="w-3 h-3" />
              Deep Zoom
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function ContinuousLazySlot({
  page,
  targetWidth,
  fitMode,
  zoomPct,
  onBecameVisible,
  onOpenDeepZoom,
}: {
  page: ReaderPageDescriptor;
  targetWidth: number;
  fitMode: ReaderFitMode;
  zoomPct: number;
  onBecameVisible: (pageNum: number) => void;
  onOpenDeepZoom?: (page: ReaderPageDescriptor) => void;
}) {
  const slotRef = useRef<HTMLDivElement | null>(null);
  const [activated, setActivated] = useState(page.physicalPage <= 3);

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
              onBecameVisible(page.physicalPage);
            }
          }
        }
      },
      { rootMargin: "700px 0px", threshold: [0.01, 0.45] }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [page.physicalPage, onBecameVisible]);

  return (
    <div
      ref={slotRef}
      data-reader-page={page.physicalPage}
      className="flex justify-center py-2"
    >
      {activated ? (
        <PageImageTile
          page={page}
          targetWidth={targetWidth}
          fitMode={fitMode}
          zoomPct={zoomPct}
          isDoubleSpread={false}
          onOpenDeepZoom={onOpenDeepZoom}
        />
      ) : (
        <div
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--theme-text-muted)",
            aspectRatio: `${page.width || 3} / ${page.height || 4}`,
          }}
          className="w-[min(92vw,760px)] rounded-xl border flex items-center justify-center text-xs font-medium"
        >
          Leaf {page.physicalPage}
          {page.printedPageLabel ? ` (Printed ${page.printedPageLabel})` : ""}
        </div>
      )}
    </div>
  );
}

export function IiifPageCanvas({
  pages,
  currentPage,
  layoutMode,
  fitMode,
  zoomPct,
  coverSoloInDouble,
  smoothTransitions,
  onPageChange,
  onZoomChange,
  onOpenDeepZoom,
  onFallbackToEmbed,
  originalSourceUrl,
}: IiifPageCanvasProps) {
  const systemReducedMotion = useReducedMotion();
  const [domReducedMotion, setDomReducedMotion] = useState(false);

  useEffect(() => {
    const syncRm = () => {
      setDomReducedMotion(
        document.documentElement.getAttribute("data-reduced-motion") === "true"
      );
    };
    syncRm();
    window.addEventListener("learnsikhi-a11y-changed", syncRm);
    return () => window.removeEventListener("learnsikhi-a11y-changed", syncRm);
  }, []);

  const reducedMotion = Boolean(systemReducedMotion || domReducedMotion || !smoothTransitions);
  const targetWidth = useMemo(
    () => chooseTargetWidth(zoomPct, layoutMode),
    [zoomPct, layoutMode]
  );

  // Compute pages to show in single or double spread
  const spreadPages = useMemo(() => {
    if (pages.length === 0) return [];
    const idx = Math.max(0, Math.min(pages.length - 1, currentPage - 1));
    if (layoutMode === "single") {
      return [pages[idx]];
    }
    if (layoutMode === "double") {
      if (coverSoloInDouble && idx === 0) {
        return [pages[0]];
      }
      const leftIdx = coverSoloInDouble
        ? idx % 2 === 1
          ? idx
          : idx - 1
        : idx % 2 === 0
          ? idx
          : idx - 1;
      const safeLeft = Math.max(0, leftIdx);
      const rightIdx = safeLeft + 1;
      return rightIdx < pages.length
        ? [pages[safeLeft], pages[rightIdx]]
        : [pages[safeLeft]];
    }
    return [];
  }, [pages, currentPage, layoutMode, coverSoloInDouble]);

  // Gentle preloading of next 1-2 pages with cleanup
  useEffect(() => {
    if (layoutMode === "continuous" || pages.length === 0) return;
    const step = layoutMode === "double" ? 2 : 1;
    const nextIndexes = [currentPage - 1 + step, currentPage - 1 + step + 1];
    const preloaded: HTMLImageElement[] = [];
    for (const ni of nextIndexes) {
      if (ni >= 0 && ni < pages.length) {
        const img = new window.Image();
        img.src = pages[ni].getImageUrl(targetWidth);
        preloaded.push(img);
      }
    }
    return () => {
      for (const img of preloaded) {
        img.src = "";
      }
    };
  }, [currentPage, layoutMode, pages, targetWidth]);

  // Pan & touch gestures for single / double canvas
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const touchRef = useRef<{
    startX: number;
    startY: number;
    pinchStartDist: number | null;
    pinchStartZoom: number;
  }>({ startX: 0, startY: 0, pinchStartDist: null, pinchStartZoom: zoomPct });

  // Reset pan offset on page or fit reset
  useEffect(() => {
    setPanOffset({ x: 0, y: 0 });
  }, [currentPage, fitMode, layoutMode]);

  // Scroll to target page in continuous mode when page is jumped externally
  const lastVisibleRef = useRef<number>(currentPage);
  const handleContinuousVisible = useCallback(
    (visiblePage: number) => {
      if (visiblePage !== lastVisibleRef.current) {
        lastVisibleRef.current = visiblePage;
        onPageChange(visiblePage);
      }
    },
    [onPageChange]
  );

  useEffect(() => {
    if (layoutMode !== "continuous" || !viewportRef.current) return;
    if (Math.abs(lastVisibleRef.current - currentPage) <= 1) return;
    const target = viewportRef.current.querySelector<HTMLElement>(
      `[data-reader-page="${currentPage}"]`
    );
    if (target) {
      lastVisibleRef.current = currentPage;
      target.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
    }
  }, [currentPage, layoutMode, reducedMotion]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if ((e.ctrlKey || e.metaKey) && onZoomChange) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 15 : -15;
      onZoomChange(Math.max(50, Math.min(400, zoomPct + delta)));
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoomPct <= 105 || layoutMode === "continuous") return;
    if ((e.target as HTMLElement).closest("button,a")) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: panOffset.x,
      origY: panOffset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    setPanOffset({
      x: dragStateRef.current.origX + (e.clientX - dragStateRef.current.startX),
      y: dragStateRef.current.origY + (e.clientY - dragStateRef.current.startY),
    });
  };

  const handlePointerUp = () => {
    dragStateRef.current.active = false;
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      touchRef.current.pinchStartDist = Math.hypot(dx, dy);
      touchRef.current.pinchStartZoom = zoomPct;
    } else if (e.touches.length === 1) {
      touchRef.current.startX = e.touches[0].clientX;
      touchRef.current.startY = e.touches[0].clientY;
      touchRef.current.pinchStartDist = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && touchRef.current.pinchStartDist && onZoomChange) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / touchRef.current.pinchStartDist;
      const next = Math.round(
        Math.max(50, Math.min(400, touchRef.current.pinchStartZoom * ratio))
      );
      onZoomChange(next);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (
      layoutMode !== "continuous" &&
      zoomPct <= 105 &&
      e.changedTouches.length === 1 &&
      touchRef.current.pinchStartDist === null
    ) {
      const dx = e.changedTouches[0].clientX - touchRef.current.startX;
      const dy = e.changedTouches[0].clientY - touchRef.current.startY;
      if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        const step = layoutMode === "double" ? 2 : 1;
        if (dx < 0 && currentPage < pages.length) {
          onPageChange(Math.min(pages.length, currentPage + step));
        } else if (dx > 0 && currentPage > 1) {
          onPageChange(Math.max(1, currentPage - step));
        }
      }
    }
    touchRef.current.pinchStartDist = null;
  };

  if (pages.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
        <AlertTriangle className="w-8 h-8 text-amber-500" />
        <p className="text-sm font-bold">No IIIF pages available for this edition.</p>
        <div className="flex flex-wrap gap-2 justify-center">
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
              Open Official Archive.org Viewer
            </button>
          )}
          {originalSourceUrl && (
            <a
              href={originalSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ borderColor: "var(--border-subtle)" }}
              className="inline-flex items-center gap-1 rounded-xl border px-4 py-2 text-xs font-semibold"
            >
              Open Original Source
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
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
        {pages.map((page) => (
          <ContinuousLazySlot
            key={page.physicalPage}
            page={page}
            targetWidth={targetWidth}
            fitMode={fitMode}
            zoomPct={zoomPct}
            onBecameVisible={handleContinuousVisible}
            onOpenDeepZoom={onOpenDeepZoom}
          />
        ))}
      </div>
    );
  }

  return (
    <div
      ref={viewportRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className={`h-full w-full overflow-auto flex p-2 sm:p-4 ${
        zoomPct > 105 ? "cursor-grab active:cursor-grabbing" : ""
      }`}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${layoutMode}-${spreadPages.map((p) => p.physicalPage).join("-")}`}
          initial={reducedMotion ? false : { opacity: 0.45, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducedMotion ? undefined : { opacity: 0.45 }}
          transition={{ duration: reducedMotion ? 0 : 0.16, ease: "easeOut" }}
          style={{
            transform:
              panOffset.x !== 0 || panOffset.y !== 0
                ? `translate3d(${panOffset.x}px, ${panOffset.y}px, 0)`
                : undefined,
          }}
          className={`m-auto flex items-start justify-center gap-3 sm:gap-4 ${
            layoutMode === "double" && spreadPages.length === 2
              ? "flex-col lg:flex-row max-w-full"
              : "flex-row"
          }`}
        >
          {spreadPages.map((page) => (
            <PageImageTile
              key={page.physicalPage}
              page={page}
              targetWidth={targetWidth}
              fitMode={fitMode}
              zoomPct={zoomPct}
              isDoubleSpread={layoutMode === "double" && spreadPages.length === 2}
              onOpenDeepZoom={onOpenDeepZoom}
            />
          ))}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
