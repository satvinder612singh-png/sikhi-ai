"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Maximize, Minimize, X } from "lucide-react";
import { ModalPortal } from "@/components/ui/modal-portal";
import { sanitizeArchiveEmbedUrl } from "@/lib/puratan-library";

export const readerControl =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-sm font-semibold hover:border-[var(--accent-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] aria-pressed:border-[var(--accent-primary)] aria-pressed:bg-[var(--bg-tertiary)] aria-pressed:text-[var(--accent-text)] disabled:opacity-40";

export function GranthReadingWindow(props: {
  title: string;
  description: string;
  onClose: () => void;
  controls: ReactNode;
  children: ReactNode;
}) {
  return (
    <ModalPortal>
      <ReadingDialog {...props} />
    </ModalPortal>
  );
}

function ReadingDialog({ title, description, onClose, controls, children }: Parameters<typeof GranthReadingWindow>[0]) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const titleId = useId();
  const [expanded, setExpanded] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    const panel = panelRef.current;
    const trigger = document.activeElement;
    if (!dialog) return;
    const updateFullscreen = () => setFullscreen(document.fullscreenElement === panel);
    dialog.showModal();
    document.addEventListener("fullscreenchange", updateFullscreen);
    return () => {
      document.removeEventListener("fullscreenchange", updateFullscreen);
      if (document.fullscreenElement === panel) void document.exitFullscreen().catch(() => {});
      dialog.close();
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    };
  }, []);

  async function toggleFullscreen() {
    const panel = panelRef.current;
    if (!panel) return;
    try {
      if (document.fullscreenElement === panel) await document.exitFullscreen();
      else await panel.requestFullscreen();
    } catch {
      setExpanded(true);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="fixed inset-0 m-0 h-[100dvh] max-h-none w-full max-w-none overflow-hidden bg-transparent p-0 text-[var(--text-primary)] backdrop:bg-black/80"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
    >
      <div
        className={`flex h-full min-h-0 items-center justify-center ${expanded || fullscreen ? "" : "md:p-4"}`}
        onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      >
        <section ref={panelRef} className={`flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden bg-[var(--bg-primary)] ${expanded || fullscreen ? "" : "md:max-w-6xl md:rounded-2xl md:border md:border-[var(--border-subtle)]"}`}>
          <header className="shrink-0 space-y-2 border-b border-[var(--border-subtle)] px-3 py-2 sm:px-5 sm:py-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 id={titleId} title={title} className="line-clamp-2 break-words font-serif text-base font-bold leading-tight sm:text-xl">{title}</h2>
                <p className="hidden text-xs text-[var(--theme-text-muted)] sm:block">{description}</p>
              </div>
              <div className="flex shrink-0 gap-1.5">
                <button type="button" className={`${readerControl} hidden md:inline-flex`} aria-pressed={expanded} onClick={() => setExpanded((value) => !value)}>
                  {expanded ? "Standard size" : "Expand"}
                </button>
                <button type="button" className={readerControl} aria-label={fullscreen ? "Exit full screen" : "Full screen"} title={fullscreen ? "Exit full screen" : "Full screen"} onClick={() => void toggleFullscreen()}>
                  {fullscreen ? <Minimize size={17} aria-hidden /> : <Maximize size={17} aria-hidden />}
                </button>
                <button type="button" autoFocus className={readerControl} aria-label="Close reader modal" onClick={onClose}>
                  <X size={18} aria-hidden />
                  <span className="hidden sm:inline">Close</span>
                </button>
              </div>
            </div>
            {controls}
          </header>
          {children}
        </section>
      </div>
    </dialog>
  );
}

export function ArchiveBookReader({
  title,
  embedUrl,
}: {
  title: string;
  embedUrl: string;
}) {
  const src = sanitizeArchiveEmbedUrl(embedUrl);
  if (!src) {
    return <p className="p-4" role="status">An interactive scan is unavailable for this edition. Use the reading or source links above.</p>;
  }

  // Start legacy embeds in single-page mode to fit the reader and request one scan at a time.
  // Keep explicit page paths and anchors supplied with library editions.
  const url = new URL(src);
  if (url.hash === "#mode/2up") {
    url.hash = "";
    if (url.searchParams.get("ui") === "embed") url.searchParams.delete("ui");
    if (/^\/embed\/[^/]+\/?$/.test(url.pathname)) url.pathname = url.pathname.replace(/\/$/, "") + "/mode/1up";
  }
  const archiveId = url.pathname.split("/")[2];
  return <ArchiveViewer key={url.href} title={title} src={url.href} archiveId={archiveId} />;
}

function ArchiveViewer({ title, src, archiveId }: { title: string; src: string; archiveId: string }) {
  const [showScans, setShowScans] = useState(false);
  if (showScans) return <ArchiveScanReader archiveId={archiveId} onBack={() => setShowScans(false)} />;
  return <ArchiveFrame title={title} src={src} onShowScans={() => setShowScans(true)} />;
}

function ArchiveFrame({ title, src, onShowScans }: { title: string; src: string; onShowScans: () => void }) {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"loading" | "loaded" | "slow" | "error">("loading");

  useEffect(() => {
    if (status !== "loading") return;
    const timer = window.setTimeout(() => setStatus("slow"), 8000);
    return () => window.clearTimeout(timer);
  }, [attempt, status]);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-[var(--border-subtle)] px-3 py-1 sm:px-5">
        <p role="status" className="text-xs text-[var(--theme-text-muted)]">
          {status === "loading" ? "Loading the Internet Archive viewer…"
            : status === "slow" ? "Internet Archive is taking longer than expected. Retry or open the source above."
            : status === "error" ? "The viewer failed to load. Retry or open the source above."
            : "Blank pages? Retry the viewer or open the source above."}
        </p>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={readerControl} onClick={() => { setStatus("loading"); setAttempt((value) => value + 1); }}>
            Retry viewer
          </button>
          <button type="button" className={readerControl} onClick={onShowScans}>Read individual scans</button>
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1">
        <iframe
          key={attempt}
          src={src}
          title={`${title} Interactive BookReader`}
          allow="autoplay 'none'"
          allowFullScreen
          className="block min-h-0 w-full flex-1 border-0 bg-[var(--bg-primary)]"
          onLoad={() => setStatus((value) => value === "error" ? value : "loaded")}
          onError={() => setStatus("error")}
        />
        {status === "loading" && (
          <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center bg-[var(--bg-primary)] p-4 text-center text-sm">
            Loading the Internet Archive viewer…
          </div>
        )}
      </div>
    </div>
  );
}

function ArchiveScanReader({ archiveId, onBack }: { archiveId: string; onBack: () => void }) {
  const [scan, setScan] = useState(1);
  const scanArea = useRef<HTMLDivElement>(null);
  function turnScan(direction: number) {
    setScan((value) => value + direction);
    scanArea.current?.scrollTo(0, 0);
  }
  const src = `https://archive.org/download/${archiveId}/page/n${scan - 1}`;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[var(--border-subtle)] px-3 py-2 sm:px-5">
        <button type="button" className={readerControl} onClick={onBack}>Interactive viewer</button>
        <button type="button" className={readerControl} aria-label="Previous scan" disabled={scan === 1} onClick={() => turnScan(-1)}>←</button>
        <span className="px-1 text-sm" role="status">Scan {scan}</span>
        <button type="button" className={readerControl} aria-label="Next scan" onClick={() => turnScan(1)}>→</button>
        <a className={readerControl} href={src} target="_blank" rel="noopener noreferrer">Open scan ↗</a>
      </div>
      <div ref={scanArea} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 text-center" role="region" aria-label="Archive scan reading area" tabIndex={0}>
        <ArchiveScan key={src} src={src} scan={scan} />
      </div>
    </div>
  );
}

function ArchiveScan({ src, scan }: { src: string; scan: number }) {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"loading" | "loaded" | "slow" | "error">("loading");

  useEffect(() => {
    if (status !== "loading") return;
    const timer = window.setTimeout(() => setStatus("slow"), 8000);
    return () => window.clearTimeout(timer);
  }, [attempt, status]);
  return (
    <>
      {status === "loading" && <p role="status">Loading scan {scan}…</p>}
      {(status === "slow" || status === "error") && (
        <div className="space-y-2">
          <p role="status">
            {status === "slow"
              ? "This scan is taking longer than expected."
              : "This scan could not be loaded here."}
          </p>
          <button type="button" className={readerControl} onClick={() => {
            setStatus("loading");
            setAttempt((value) => value + 1);
          }}>
            Retry scan
          </button>
        </div>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={attempt} src={src} alt={`Archive scan ${scan}`} className={`mx-auto max-w-full ${status === "loaded" ? "block" : "hidden"}`} onLoad={() => setStatus("loaded")} onError={() => setStatus("error")} />
    </>
  );
}
