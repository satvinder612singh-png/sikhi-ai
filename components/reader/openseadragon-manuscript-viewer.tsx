"use client";

import React, { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  Maximize2,
  RotateCcw,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

interface OpenSeadragonManuscriptViewerProps {
  imageUrl?: string | null;
  infoJsonUrl?: string | null;
  label?: string;
  onExitDeepZoom?: () => void;
}

export function OpenSeadragonManuscriptViewer({
  imageUrl,
  infoJsonUrl,
  label,
  onExitDeepZoom,
}: OpenSeadragonManuscriptViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<import("openseadragon").Viewer | null>(null);
  const systemReducedMotion = useReducedMotion();

  const [zoomPct, setZoomPct] = useState(100);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let destroyed = false;
    let osdViewer: import("openseadragon").Viewer | null = null;

    async function init() {
      if (!containerRef.current) return;
      setLoading(true);
      setErrorMsg(null);

      try {
        const OpenSeadragonModule = await import("openseadragon");
        if (destroyed || !containerRef.current) return;
        const OSD = OpenSeadragonModule.default;

        const domRm =
          document.documentElement.getAttribute("data-reduced-motion") === "true";
        const reduced = Boolean(systemReducedMotion || domRm);

        // Prefer IIIF info.json when available, with automatic fallback to imageUrl
        const primarySource: string | { type: string; url: string } | null =
          infoJsonUrl
            ? infoJsonUrl
            : imageUrl
              ? { type: "image", url: imageUrl }
              : null;

        if (!primarySource) {
          setErrorMsg("No high-resolution manuscript image URL available.");
          setLoading(false);
          return;
        }

        let triedImageFallback = false;

        osdViewer = OSD({
          element: containerRef.current,
          tileSources: primarySource as never,
          showNavigationControl: false,
          animationTime: reduced ? 0 : 0.45,
          blendTime: reduced ? 0 : 0.1,
          minZoomLevel: 0.4,
          maxZoomPixelRatio: 3,
          visibilityRatio: 0.7,
          constrainDuringPan: true,
          gestureSettingsMouse: {
            clickToZoom: true,
            dblClickToZoom: true,
            scrollToZoom: true,
          },
          gestureSettingsTouch: {
            pinchToZoom: true,
            flickEnabled: true,
          },
          crossOriginPolicy: "Anonymous",
        });

        osdViewer.addHandler("open", () => {
          if (destroyed) return;
          setLoading(false);
          setErrorMsg(null);
          setZoomPct(100);
        });

        osdViewer.addHandler("open-failed", () => {
          if (destroyed) return;
          if (!triedImageFallback && infoJsonUrl && imageUrl && osdViewer) {
            triedImageFallback = true;
            osdViewer.open({ type: "image", url: imageUrl } as never);
            return;
          }
          setLoading(false);
          setErrorMsg(
            "Deep zoom could not fetch high-resolution tiles from this host."
          );
        });

        osdViewer.addHandler("zoom", (ev) => {
          if (destroyed || !osdViewer) return;
          const home = osdViewer.viewport.getHomeZoom() || 1;
          const current = ev.zoom || home;
          setZoomPct(Math.round((current / home) * 100));
        });

        viewerRef.current = osdViewer;
      } catch (err) {
        if (!destroyed) {
          setLoading(false);
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "Could not initialise OpenSeadragon viewer."
          );
        }
      }
    }

    void init();

    return () => {
      destroyed = true;
      try {
        osdViewer?.destroy();
      } catch {
        // ignore
      }
      viewerRef.current = null;
    };
  }, [imageUrl, infoJsonUrl, systemReducedMotion]);

  const zoomBy = (factor: number) => {
    const v = viewerRef.current;
    if (!v) return;
    v.viewport.zoomBy(factor);
    v.viewport.applyConstraints();
  };

  const resetView = () => {
    const v = viewerRef.current;
    if (!v) return;
    setRotationDeg(0);
    v.viewport.setRotation(0);
    v.viewport.goHome();
  };

  const rotateRight = () => {
    const v = viewerRef.current;
    if (!v) return;
    const next = (rotationDeg + 90) % 360;
    setRotationDeg(next);
    v.viewport.setRotation(next);
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label={label || "OpenSeadragon manuscript deep zoom canvas"}
      />

      {/* Clean theme-aware floating OpenSeadragon controls */}
      <div
        style={{
          backgroundColor: "var(--modal-bg)",
          borderColor: "var(--modal-border)",
          color: "var(--text-primary)",
        }}
        className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 backdrop-blur-md shadow-lg text-xs"
      >
        <span
          style={{ color: "var(--accent-text)" }}
          className="font-bold px-1.5 hidden sm:inline"
        >
          Deep Zoom
        </span>
        <button
          type="button"
          onClick={() => zoomBy(0.75)}
          aria-label="Zoom out deep zoom"
          style={{ borderColor: "var(--border-subtle)" }}
          className="rounded-lg border p-1.5 hover:border-[var(--accent-primary)]"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <span className="min-w-[44px] text-center font-mono font-bold">
          {zoomPct}%
        </span>
        <button
          type="button"
          onClick={() => zoomBy(1.35)}
          aria-label="Zoom in deep zoom"
          style={{ borderColor: "var(--border-subtle)" }}
          className="rounded-lg border p-1.5 hover:border-[var(--accent-primary)]"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={rotateRight}
          aria-label="Rotate 90 degrees"
          style={{ borderColor: "var(--border-subtle)" }}
          className="rounded-lg border p-1.5 hover:border-[var(--accent-primary)]"
        >
          <RotateCw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={resetView}
          aria-label="Reset fit"
          style={{ borderColor: "var(--border-subtle)" }}
          className="rounded-lg border p-1.5 hover:border-[var(--accent-primary)]"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        {onExitDeepZoom && (
          <button
            type="button"
            onClick={onExitDeepZoom}
            style={{
              backgroundColor: "var(--accent-primary)",
              color: "var(--cta-text)",
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold ml-1"
          >
            <Maximize2 className="w-3 h-3" />
            Page View
          </button>
        )}
      </div>

      {loading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
          <div
            style={{
              backgroundColor: "var(--modal-bg)",
              borderColor: "var(--modal-border)",
              color: "var(--text-primary)",
            }}
            className="rounded-xl border px-4 py-2 text-xs font-semibold shadow-md"
          >
            Loading high-resolution manuscript tiles…
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center gap-2">
          <AlertTriangle className="w-7 h-7 text-amber-500" />
          <p className="text-xs font-bold max-w-sm">{errorMsg}</p>
          {onExitDeepZoom && (
            <button
              type="button"
              onClick={onExitDeepZoom}
              style={{
                backgroundColor: "var(--accent-primary)",
                color: "var(--cta-text)",
              }}
              className="rounded-xl px-4 py-2 text-xs font-bold"
            >
              Return to Standard Page View
            </button>
          )}
        </div>
      )}
    </div>
  );
}
