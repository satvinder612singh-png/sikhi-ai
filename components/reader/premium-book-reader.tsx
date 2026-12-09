"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Columns2,
  ExternalLink,
  HelpCircle,
  LayoutList,
  Maximize,
  Minimize,
  MoreHorizontal,
  Music,
  PanelLeft,
  PanelRight,
  RefreshCw,
  ScrollText,
  Sparkles,
  Square,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { permitsEdition } from "@/lib/library-rights";
import { PublishedBookText } from "@/components/reader/published-book-text";
import { useAuth } from "@/components/auth-provider";
import { useKirtanAudio } from "@/components/kirtan-audio-context";
import { useKirtanPlayerOptional } from "@/components/kirtan-player";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import {
  buildReaderDeepLink,
  formatByteSize,
  getResumeEntry,
  loadAnnotationsForWork,
  loadInternetArchiveBook,
  loadReaderPrefs,
  resolveEditionSource,
  resolvePrintedPageDisplay,
  saveAnnotationsForWork,
  saveReaderPrefs,
  saveResumeEntry,
  scopedReaderStorageKey,
  type InternetArchiveBookData,
  type PageLocation,
  type ReaderEngineMode,
  type ReaderFitMode,
  type ReaderLayoutMode,
  type ReaderPageAnnotation,
  type ReaderPageDescriptor,
} from "@/lib/book-reader";
import {
  LICENSING_LABELS,
  type PuratanLibraryWorkRecord,
} from "@/lib/puratan-library";
import {
  type GurbaniBookmarkItem,
  type PersonalNoteItem,
  type ReadingHistoryItem,
  type SavedWorkspaceItem,
} from "@/lib/user-workspace";
import { IiifPageCanvas } from "@/components/reader/iiif-page-canvas";
import { LiveAngPanel } from "@/components/reader/live-ang-panel";
import { ThumbnailSidebar } from "@/components/reader/thumbnail-sidebar";
import {
  ResearchDrawer,
  type ResearchDrawerTab,
} from "@/components/reader/research-drawer";
import { SideBySideComparePanel } from "@/components/reader/side-by-side-compare-panel";
import type { PdfTelemetry } from "@/components/reader/pdfjs-canvas-viewer";

const PdfjsCanvasViewer = dynamic(
  () =>
    import("@/components/reader/pdfjs-canvas-viewer").then(
      (m) => m.PdfjsCanvasViewer
    ),
  { ssr: false }
);

const OpenSeadragonManuscriptViewer = dynamic(
  () =>
    import("@/components/reader/openseadragon-manuscript-viewer").then(
      (m) => m.OpenSeadragonManuscriptViewer
    ),
  { ssr: false }
);

const READER_LOCAL_BOOKMARKS_KEY = "learnsikhi_reader_bookmarks_v1";

const GURBANI_LOCAL_BOOKMARKS_KEY = "learnsikhi_gurbani_bookmarks_v1";

function loadLocalGurbaniBookmarks(uid?: string | null): GurbaniBookmarkItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(
      scopedReaderStorageKey(GURBANI_LOCAL_BOOKMARKS_KEY, uid)
    );
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as GurbaniBookmarkItem[]) : [];
  } catch {
    return [];
  }
}

function saveLocalGurbaniBookmarks(
  items: GurbaniBookmarkItem[],
  uid?: string | null
) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      scopedReaderStorageKey(GURBANI_LOCAL_BOOKMARKS_KEY, uid),
      JSON.stringify(items.slice(0, 100))
    );
  } catch {
    // ignore
  }
}

interface LocalReaderBookmark {
  id: string;
  workId: string;
  editionId: string;
  page: number;
  ang: number | null;
  label: string;
  href: string;
  savedAt: string;
}

function loadReaderBookmarks(uid?: string | null): LocalReaderBookmark[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(
      scopedReaderStorageKey(READER_LOCAL_BOOKMARKS_KEY, uid)
    );
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalReaderBookmark[]) : [];
  } catch {
    return [];
  }
}

function saveReaderBookmarks(
  items: LocalReaderBookmark[],
  uid?: string | null
) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      scopedReaderStorageKey(READER_LOCAL_BOOKMARKS_KEY, uid),
      JSON.stringify(items.slice(0, 120))
    );
  } catch {
    // ignore
  }
}

interface PremiumBookReaderProps {
  work: PuratanLibraryWorkRecord;
  availableWorks: PuratanLibraryWorkRecord[];
  initialEditionId?: string;
  initialPage?: number;
  initialAng?: number;
  initialMode?: ReaderEngineMode;
  initialCompare?: boolean;
  returnHref?: string;
  returnLabel?: string;
}

export function PremiumBookReader(props: PremiumBookReaderProps) {
  const { user, authReady } = useAuth();
  if (!authReady) return null;
  return <ScopedPremiumBookReader key={JSON.stringify([user?.id, props.work.id])} {...props} />;
}

function ScopedPremiumBookReader({
  work,
  availableWorks,
  initialEditionId,
  initialPage,
  initialAng,
  initialMode,
  initialCompare = false,
  returnHref = "/granths?tab=granths",
  returnLabel = "Library",
}: PremiumBookReaderProps) {
  const { user } = useAuth();
  const kirtanAudio = useKirtanAudio();
  const drivePlayer = useKirtanPlayerOptional();
  const rootRef = useRef<HTMLDivElement | null>(null);

  const [prefs, setPrefs] = useState(() => loadReaderPrefs(user?.id));

  const initialEditionIndex = useMemo(() => {
    if (initialEditionId) {
      const idx = work.editions.findIndex((e) => e.id === initialEditionId);
      if (idx >= 0) return idx;
    }
    return 0;
  }, [work.editions, initialEditionId]);

  const [editionIdx, setEditionIdx] = useState(initialEditionIndex);
  const activeEdition = work.editions[editionIdx] || work.editions[0] || null;
  const resolvedSource = useMemo(
    () => resolveEditionSource(activeEdition, work.licensing_status),
    [activeEdition, work.licensing_status]
  );

  const defaultEngineForSource = useMemo<ReaderEngineMode>(() => {
    if (initialMode) return initialMode;
    if (resolvedSource.kind === "ia_iiif") return "iiif";
    if (resolvedSource.kind === "direct_pdf") return "pdfjs";
    if (resolvedSource.kind === "highres_image") return "openseadragon";
    if (resolvedSource.kind === "google_drive_pdf") return "embed";
    if (work.supports_live_ang_reader) return "ang";
    if (work.chapters && work.chapters.length > 0) return "chapters";
    return resolvedSource.embedUrl ? "embed" : "external";
  }, [initialMode, resolvedSource, work.supports_live_ang_reader, work.chapters]);

  const [requestedEngineMode, setEngineMode] = useState<ReaderEngineMode>(
    defaultEngineForSource
  );
  const engineMode: ReaderEngineMode = (() => {
    if (requestedEngineMode === "ang") return work.supports_live_ang_reader ? "ang" : "external";
    if (requestedEngineMode === "chapters") return work.chapters?.length ? "chapters" : "external";
    if (requestedEngineMode === "embed") return resolvedSource.embedUrl ? "embed" : "external";
    if (["iiif", "pdfjs", "openseadragon"].includes(requestedEngineMode) && !resolvedSource.canRenderNatively) {
      return resolvedSource.embedUrl ? "embed" : "external";
    }
    return requestedEngineMode;
  })();
  const [layoutMode, setLayoutMode] = useState<ReaderLayoutMode>(
    prefs.layoutMode
  );
  const [fitMode, setFitMode] = useState<ReaderFitMode>(prefs.fitMode);
  const [zoomPct, setZoomPct] = useState<number>(prefs.zoomPct);
  const [smoothTransitions, setSmoothTransitions] = useState<boolean>(
    prefs.smoothTransitions
  );

  const [currentPage, setCurrentPage] = useState<number>(initialPage || 1);
  const [pageInput, setPageInput] = useState<string>(String(initialPage || 1));
  const [activeAng, setActiveAng] = useState<number | null>(
    initialAng || (work.supports_live_ang_reader ? work.default_ang || 1 : null)
  );
  const [resumedBanner, setResumedBanner] = useState<string | null>(null);

  // Internet Archive book state
  const [iaLoading, setIaLoading] = useState(false);
  const [iaBook, setIaBook] = useState<InternetArchiveBookData | null>(null);
  const [iaError, setIaError] = useState<string | null>(null);
  const [iaRetryNonce, setIaRetryNonce] = useState(0);

  // PDF.js state
  const [pdfTelemetry, setPdfTelemetry] = useState<PdfTelemetry | null>(null);
  const [capturedPdfImage, setCapturedPdfImage] = useState<string | null>(null);

  // Panels & UI
  const [thumbsOpen, setThumbsOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<ResearchDrawerTab>("bookmarks");
  const [compareOpen, setCompareOpen] = useState(initialCompare);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [deepZoomOverride, setDeepZoomOverride] = useState<{
    imageUrl: string | null;
    infoJsonUrl: string | null;
    label: string;
  } | null>(null);

  // Bookmarks & Private Page Annotations
  const [bookmarks, setBookmarks] = useState<LocalReaderBookmark[]>([]);
  const [annotations, setAnnotations] = useState<ReaderPageAnnotation[]>([]);

  // Re-hydrate account-scoped bookmarks, annotations, prefs, and resume position
  useEffect(() => {
    const nextPrefs = loadReaderPrefs(user?.id);
    setPrefs(nextPrefs);
    setLayoutMode(nextPrefs.layoutMode);
    setFitMode(nextPrefs.fitMode);
    setZoomPct(nextPrefs.zoomPct);
    setSmoothTransitions(nextPrefs.smoothTransitions);
    setBookmarks(loadReaderBookmarks(user?.id));
    setAnnotations(loadAnnotationsForWork(work.id, user?.id));
    if (!initialPage && !initialMode) {
      const saved = getResumeEntry(work.id, user?.id);
      if (saved && saved.physicalPage > 1) {
        if (saved.editionId) {
          const idx = work.editions.findIndex((e) => e.id === saved.editionId);
          if (idx >= 0) setEditionIdx(idx);
        }
        setCurrentPage(saved.physicalPage);
        setPageInput(String(saved.physicalPage));
        if (saved.gurbaniAng) setActiveAng(saved.gurbaniAng);
        setResumedBanner(
          `Resumed at Leaf ${saved.physicalPage}${
            saved.printedPage ? ` (Printed p. ${saved.printedPage})` : ""
          }`
        );
        const timer = window.setTimeout(() => setResumedBanner(null), 5000);
        return () => window.clearTimeout(timer);
      }
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [work.id, user?.id]);

  // Load Internet Archive IIIF & Metadata when source is ia_iiif
  useEffect(() => {
    if (resolvedSource.kind !== "ia_iiif" || !resolvedSource.archiveId) {
      setIaBook(null);
      setIaError(null);
      setIaLoading(false);
      return;
    }

    const controller = new AbortController();
    setIaLoading(true);
    setIaError(null);
    void loadInternetArchiveBook(resolvedSource.archiveId, controller.signal)
      .then((book) => {
        if (controller.signal.aborted) return;
        setIaBook(book);
        if (book.accessRestricted) {
          setEngineMode("embed");
        } else if (book.pages.length === 0 && book.pdfDerivative?.url) {
          setEngineMode("pdfjs");
        } else if (book.pages.length === 0) {
          setEngineMode("embed");
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        const msg =
          err instanceof Error
            ? err.message
            : "Could not reach Internet Archive IIIF manifest.";
        setIaError(msg);
        if (resolvedSource.embedUrl) {
          setEngineMode("embed");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIaLoading(false);
      });

    return () => controller.abort();
  }, [resolvedSource.kind, resolvedSource.archiveId, resolvedSource.embedUrl, iaRetryNonce]);

  const totalPages = useMemo(() => {
    if (engineMode === "pdfjs" && pdfTelemetry?.numPages) {
      return pdfTelemetry.numPages;
    }
    if (iaBook?.totalPages) return iaBook.totalPages;
    if (resolvedSource.kind === "highres_image") return 1;
    return 1;
  }, [engineMode, pdfTelemetry, iaBook, resolvedSource.kind]);

  const currentDescriptor: ReaderPageDescriptor | null = useMemo(() => {
    if (!iaBook?.pages?.length) return null;
    const idx = Math.max(0, Math.min(iaBook.pages.length - 1, currentPage - 1));
    return iaBook.pages[idx] || null;
  }, [iaBook, currentPage]);

  const offsetKey = `${work.id}:${activeEdition?.id || "primary"}`;
  const printedOffset = prefs.printedOffsets[offsetKey] || 0;

  const pageLocation: PageLocation = useMemo(() => {
    const pdfLabel =
      engineMode === "pdfjs" && pdfTelemetry?.pageLabels
        ? pdfTelemetry.pageLabels[currentPage - 1] || null
        : null;
    return {
      physicalPage: currentPage,
      totalPages,
      printedPageLabel: pdfLabel || currentDescriptor?.printedPageLabel || null,
      printedPageOffset: printedOffset,
      gurbaniAng: activeAng,
    };
  }, [
    currentPage,
    totalPages,
    engineMode,
    pdfTelemetry,
    currentDescriptor,
    printedOffset,
    activeAng,
  ]);

  const printedDisplay = resolvePrintedPageDisplay(pageLocation);

  const currentImageUrl = useMemo(() => {
    if (currentDescriptor) return currentDescriptor.getImageUrl(1600);
    if (resolvedSource.imageUrl) return resolvedSource.imageUrl;
    if (capturedPdfImage) return capturedPdfImage;
    return null;
  }, [currentDescriptor, resolvedSource.imageUrl, capturedPdfImage]);

  const activePdfUrl = useMemo(() => {
    return resolvedSource.pdfUrl || iaBook?.pdfDerivative?.url || null;
  }, [resolvedSource.pdfUrl, iaBook?.pdfDerivative?.url]);

  // Persist user preferences (scoped per account)
  const updatePrefs = useCallback(
    (patch: Partial<typeof prefs>) => {
      setPrefs((prev) => {
        const next = { ...prev, ...patch };
        saveReaderPrefs(next, user?.id);
        return next;
      });
    },
    [user?.id]
  );

  const handleLayoutChange = useCallback(
    (next: ReaderLayoutMode) => {
      setLayoutMode(next);
      updatePrefs({ layoutMode: next });
      if (engineMode !== "iiif" && engineMode !== "pdfjs") {
        setEngineMode(resolvedSource.archiveId ? "iiif" : "pdfjs");
      }
    },
    [engineMode, resolvedSource.archiveId, updatePrefs]
  );

  const handleFitChange = useCallback(
    (nextFit: ReaderFitMode) => {
      setFitMode(nextFit);
      setZoomPct(100);
      updatePrefs({ fitMode: nextFit, zoomPct: 100 });
    },
    [updatePrefs]
  );

  const handleZoomChange = useCallback(
    (nextZoom: number) => {
      const clamped = Math.max(50, Math.min(400, Math.round(nextZoom)));
      setZoomPct(clamped);
      updatePrefs({ zoomPct: clamped });
    },
    [updatePrefs]
  );

  const goToPage = useCallback(
    (nextPage: number) => {
      const maxP = Math.max(1, totalPages);
      const clamped = Math.max(1, Math.min(maxP, nextPage));
      setCurrentPage(clamped);
      setPageInput(String(clamped));
    },
    [totalPages]
  );

  const stepPage = useCallback(
    (dir: -1 | 1) => {
      const step = layoutMode === "double" ? 2 : 1;
      goToPage(currentPage + dir * step);
    },
    [currentPage, goToPage, layoutMode]
  );

  // Sync pageInput when currentPage changes
  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  // Save Resume Reading locally + debounced Personal Workspace reading_history
  useEffect(() => {
    const entry = {
      workId: work.id,
      title: work.title_english,
      gurmukhiTitle: work.title_gurmukhi,
      author: work.author,
      editionId: activeEdition?.id || "primary",
      editionLabel: activeEdition?.label || "Primary Edition",
      physicalPage: currentPage,
      totalPages,
      printedPage: printedDisplay,
      gurbaniAng: activeAng,
      mode: engineMode,
      updatedAt: new Date().toISOString(),
    };
    saveResumeEntry(entry, user?.id);

    if (!user) return;
    const timer = window.setTimeout(async () => {
      try {
        const headers = await getFreshAuthHeaders();
        const wsRes = await fetch("/api/workspace", { headers, cache: "no-store" });
        const wsData = await wsRes.json().catch(() => null);
        if (!wsRes.ok || !wsData?.workspace) return;
        if (wsData.workspace.privacy?.record_reading_history === false) return;

        const existingHistory: ReadingHistoryItem[] = Array.isArray(
          wsData.workspace.reading_history
        )
          ? wsData.workspace.reading_history
          : [];
        const href = buildReaderDeepLink(work.id, {
          edition: activeEdition?.id,
          page: currentPage,
          ang: activeAng,
        });
        const newItem: ReadingHistoryItem = {
          id: `reader-${work.id}`,
          title: `${work.title_english} (Leaf ${currentPage}${
            printedDisplay ? ` · p. ${printedDisplay}` : ""
          })`,
          href,
          kind: "granth",
          viewed_at: new Date().toISOString(),
        };
        const merged = [
          newItem,
          ...existingHistory.filter((h) => h.id !== newItem.id),
        ].slice(0, 60);

        await fetch("/api/workspace", {
          method: "PATCH",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ reading_history: merged }),
        });
      } catch {
        // ignore background sync failures
      }
    }, 2200);

    return () => window.clearTimeout(timer);
  }, [
    work.id,
    work.title_english,
    work.title_gurmukhi,
    work.author,
    activeEdition,
    currentPage,
    totalPages,
    printedDisplay,
    activeAng,
    engineMode,
    user,
  ]);

  // Fullscreen sync
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (rootRef.current?.requestFullscreen) {
        await rootRef.current.requestFullscreen();
      }
    } catch {
      // ignore if fullscreen denied
    }
  }, []);

  // Bookmarks
  const workBookmarks = useMemo(
    () => bookmarks.filter((b) => b.workId === work.id),
    [bookmarks, work.id]
  );

  const isCurrentPageBookmarked = useMemo(
    () =>
      workBookmarks.some(
        (b) =>
          b.page === currentPage &&
          b.editionId === (activeEdition?.id || "primary")
      ),
    [workBookmarks, currentPage, activeEdition?.id]
  );

  const bookmarkedPagesSet = useMemo(
    () => new Set(workBookmarks.map((b) => b.page)),
    [workBookmarks]
  );
  const annotatedPagesSet = useMemo(
    () => new Set(annotations.map((a) => a.physicalPage)),
    [annotations]
  );

  const handleToggleBookmark = useCallback(async () => {
    const edId = activeEdition?.id || "primary";
    const bmId = `reader-${work.id}-${edId}-p${currentPage}`;
    const exists = bookmarks.some((b) => b.id === bmId);
    const href = buildReaderDeepLink(work.id, {
      edition: edId,
      page: currentPage,
      ang: activeAng,
    });
    const label = `${work.title_english} · Leaf ${currentPage}${
      printedDisplay ? ` (p. ${printedDisplay})` : ""
    }${activeAng ? ` · Ang ${activeAng}` : ""}`;

    const nextList = exists
      ? bookmarks.filter((b) => b.id !== bmId)
      : [
          {
            id: bmId,
            workId: work.id,
            editionId: edId,
            page: currentPage,
            ang: activeAng,
            label,
            href,
            savedAt: new Date().toISOString(),
          },
          ...bookmarks,
        ];

    setBookmarks(nextList);
    saveReaderBookmarks(nextList, user?.id);

    if (!user) return;
    try {
      const headers = await getFreshAuthHeaders();
      const wsRes = await fetch("/api/workspace", { headers, cache: "no-store" });
      const wsData = await wsRes.json().catch(() => null);
      if (!wsRes.ok || !wsData?.workspace) return;
      const savedItems: SavedWorkspaceItem[] = Array.isArray(
        wsData.workspace.saved_items
      )
        ? wsData.workspace.saved_items
        : [];
      const nextSaved = exists
        ? savedItems.filter((item) => item.id !== bmId)
        : [
            {
              id: bmId,
              kind: "granth" as const,
              title: label,
              href,
              subtitle: work.author,
              folder: "Granth Bookmarks",
              tags: [work.id, `leaf-${currentPage}`],
              saved_at: new Date().toISOString(),
            },
            ...savedItems.filter((item) => item.id !== bmId),
          ];

      await fetch("/api/workspace", {
        method: "PATCH",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ saved_items: nextSaved }),
      });
    } catch {
      // local copy already updated
    }
  }, [
    activeEdition?.id,
    work.id,
    work.title_english,
    work.author,
    currentPage,
    activeAng,
    printedDisplay,
    bookmarks,
    user,
  ]);

  const handleBookmarkAng = useCallback(
    async (angNum: number, line: string) => {
      const localList = loadLocalGurbaniBookmarks(user?.id);
      const id = `ang-${angNum}`;
      if (!localList.some((b) => b.ang === angNum)) {
        const nextLocal: GurbaniBookmarkItem[] = [
          {
            id,
            ang: angNum,
            label: `Ang ${angNum} (${work.title_english})`,
            shabad_line: line.slice(0, 220),
            folder: "Granths & Darpan",
            tags: ["granth-reader", work.id],
            created_at: new Date().toISOString(),
          },
          ...localList,
        ];
        saveLocalGurbaniBookmarks(nextLocal, user?.id);
      }

      if (!user) return;
      try {
        const headers = await getFreshAuthHeaders();
        const wsRes = await fetch("/api/workspace", { headers, cache: "no-store" });
        const wsData = await wsRes.json().catch(() => null);
        if (!wsRes.ok || !wsData?.workspace) return;
        const currentGurbani = Array.isArray(wsData.workspace.gurbani_bookmarks)
          ? wsData.workspace.gurbani_bookmarks
          : [];
        if (!currentGurbani.some((b: { ang: number }) => b.ang === angNum)) {
          await fetch("/api/workspace", {
            method: "PATCH",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({
              gurbani_bookmarks: [
                {
                  id,
                  ang: angNum,
                  label: `Ang ${angNum} · ${work.title_english}`,
                  shabad_line: line.slice(0, 220),
                  folder: "Granths & Darpan",
                  tags: ["granth-reader"],
                  created_at: new Date().toISOString(),
                },
                ...currentGurbani,
              ],
            }),
          });
        }
      } catch {
        // ignore
      }
    },
    [user, work.id, work.title_english]
  );

  // Private Page Annotations
  const handleAddAnnotation = useCallback(
    async (note: string, quote?: string) => {
      const now = new Date().toISOString();
      const newAnn: ReaderPageAnnotation = {
        id: `ann_${Date.now().toString(36)}`,
        workId: work.id,
        editionId: activeEdition?.id || "primary",
        physicalPage: currentPage,
        printedPageLabel: printedDisplay,
        gurbaniAng: activeAng,
        quote,
        note,
        createdAt: now,
        updatedAt: now,
        syncedToWorkspace: Boolean(user),
      };
      const next = [newAnn, ...annotations];
      setAnnotations(next);
      saveAnnotationsForWork(work.id, next, user?.id);

      if (!user) return;
      try {
        const headers = await getFreshAuthHeaders();
        const wsRes = await fetch("/api/workspace", { headers, cache: "no-store" });
        const wsData = await wsRes.json().catch(() => null);
        if (!wsRes.ok || !wsData?.workspace) return;
        const existingNotes: PersonalNoteItem[] = Array.isArray(
          wsData.workspace.personal_notes
        )
          ? wsData.workspace.personal_notes
          : [];
        const wsNote: PersonalNoteItem = {
          id: newAnn.id,
          title: `${work.title_english} · Leaf ${currentPage}${
            printedDisplay ? ` (p. ${printedDisplay})` : ""
          }`,
          body: quote ? `${quote}\n\n${note}` : note,
          target_href: buildReaderDeepLink(work.id, {
            edition: activeEdition?.id,
            page: currentPage,
            ang: activeAng,
          }),
          target_label: `${work.title_english} · Leaf ${currentPage}`,
          folder: "Granth Annotations",
          tags: [work.id, `leaf-${currentPage}`],
          is_private: true,
          updated_at: now,
        };
        await fetch("/api/workspace", {
          method: "PATCH",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            personal_notes: [wsNote, ...existingNotes].slice(0, 100),
          }),
        });
      } catch {
        // local copy saved
      }
    },
    [
      work.id,
      work.title_english,
      activeEdition?.id,
      currentPage,
      printedDisplay,
      activeAng,
      annotations,
      user,
    ]
  );

  const handleDeleteAnnotation = useCallback(
    async (annId: string) => {
      const next = annotations.filter((a) => a.id !== annId);
      setAnnotations(next);
      saveAnnotationsForWork(work.id, next, user?.id);

      if (!user) return;
      try {
        const headers = await getFreshAuthHeaders();
        const wsRes = await fetch("/api/workspace", { headers, cache: "no-store" });
        const wsData = await wsRes.json().catch(() => null);
        if (!wsRes.ok || !wsData?.workspace) return;
        const existingNotes: PersonalNoteItem[] = Array.isArray(
          wsData.workspace.personal_notes
        )
          ? wsData.workspace.personal_notes
          : [];
        await fetch("/api/workspace", {
          method: "PATCH",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            personal_notes: existingNotes.filter((n) => n.id !== annId),
          }),
        });
      } catch {
        // ignore
      }
    },
    [annotations, work.id, user]
  );

  // Calibrate printed page offset
  const handleCalibrateOffset = useCallback(
    (offset: number) => {
      updatePrefs({
        printedOffsets: {
          ...prefs.printedOffsets,
          [offsetKey]: offset,
        },
      });
    },
    [prefs.printedOffsets, offsetKey, updatePrefs]
  );

  // Reading music (25% ambient mode)
  const isReadingAudioOn = Boolean(
    drivePlayer?.isReadingMode || kirtanAudio.isReadingVolumePreset
  );
  const toggleReadingAudio = useCallback(() => {
    const next = !isReadingAudioOn;
    if (drivePlayer && drivePlayer.isReadingMode !== next) {
      drivePlayer.toggleReadingMode();
    }
    kirtanAudio.setVolume(next ? 0.25 : 1.0);
    if (next && !drivePlayer?.isPlaying && !kirtanAudio.isPlaying) {
      const firstTrack = kirtanAudio.tracks[0];
      if (firstTrack) kirtanAudio.playTrack(firstTrack);
    }
  }, [isReadingAudioOn, drivePlayer, kirtanAudio]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        if (e.key === "Escape") target.blur();
        return;
      }

      if (e.key === "Escape") {
        setShortcutsOpen(false);
        setMobileMenuOpen(false);
        if (engineMode === "openseadragon" && deepZoomOverride) {
          setDeepZoomOverride(null);
          setEngineMode(resolvedSource.archiveId ? "iiif" : "pdfjs");
        }
        return;
      }

      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        stepPage(1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        stepPage(-1);
      } else if (e.key === "Home") {
        e.preventDefault();
        goToPage(1);
      } else if (e.key === "End") {
        e.preventDefault();
        goToPage(totalPages);
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        handleZoomChange(zoomPct + 20);
      } else if (e.key === "-") {
        e.preventDefault();
        handleZoomChange(zoomPct - 20);
      } else if (e.key === "0") {
        e.preventDefault();
        handleFitChange("fit-width");
      } else if (e.key === "1") {
        handleLayoutChange("single");
      } else if (e.key === "2") {
        handleLayoutChange("double");
      } else if (e.key === "3") {
        handleLayoutChange("continuous");
      } else if (e.key.toLowerCase() === "t") {
        setThumbsOpen((v) => !v);
      } else if (e.key.toLowerCase() === "n") {
        setDrawerOpen(true);
        setDrawerTab("notes");
      } else if (e.key.toLowerCase() === "b") {
        void handleToggleBookmark();
      } else if (e.key.toLowerCase() === "c") {
        setCompareOpen((v) => !v);
      } else if (e.key.toLowerCase() === "f") {
        void toggleFullscreen();
      } else if (e.key === "?") {
        setShortcutsOpen((v) => !v);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    stepPage,
    goToPage,
    totalPages,
    handleZoomChange,
    zoomPct,
    handleFitChange,
    handleLayoutChange,
    handleToggleBookmark,
    toggleFullscreen,
    engineMode,
    deepZoomOverride,
    resolvedSource.archiveId,
  ]);

  const progressPct = totalPages > 0 ? Math.round((currentPage / totalPages) * 100) : 0;

  return (
    <div
      ref={rootRef}
      style={{
        backgroundColor: "var(--bg-primary)",
        color: "var(--text-primary)",
      }}
      className="h-[100dvh] w-full flex flex-col overflow-hidden select-none sm:select-auto"
    >
      {/* ================================================================
          MINIMAL TOP BAR (48px)
      ================================================================ */}
      <header
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
        className="h-12 shrink-0 border-b px-2.5 sm:px-4 flex items-center justify-between gap-2 z-40"
      >
        {/* Left: Return to library + Title/Author */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <Link
            href={returnHref}
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold hover:border-[var(--accent-primary)] shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{returnLabel}</span>
          </Link>

          <div className="min-w-0">
            <h1 className="font-serif text-sm sm:text-base font-bold truncate leading-tight">
              {work.title_english}
            </h1>
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-[11px] truncate leading-tight hidden sm:block"
            >
              {work.author}
              {work.composition_date ? ` · ${work.composition_date}` : ""}
            </p>
          </div>
        </div>

        {/* Right: Edition Picker + Primary Actions + ThemeSwitcher */}
        <div className="flex items-center gap-1.5 shrink-0">
          {work.editions.length > 1 && (
            <select
              aria-label="Select edition"
              value={editionIdx}
              onChange={(e) => {
                const nextIdx = Number(e.target.value);
                setEditionIdx(nextIdx);
                setCurrentPage(1);
                setPdfTelemetry(null);
              }}
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="hidden md:block h-8 truncate rounded-lg border px-2 py-1 text-xs font-semibold max-w-[190px]"
            >
              {work.editions.map((ed, idx) => (
                <option key={ed.id} value={idx}>
                  {ed.label}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => void handleToggleBookmark()}
            aria-pressed={isCurrentPageBookmarked}
            title="Bookmark this page (B)"
            style={
              isCurrentPageBookmarked
                ? {
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                    borderColor: "var(--accent-primary)",
                  }
                : {
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }
            }
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold hover:border-[var(--accent-primary)]"
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">
              {isCurrentPageBookmarked ? "Saved" : "Save"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setCompareOpen((v) => !v)}
            aria-pressed={compareOpen}
            title="Side-by-side comparison (C)"
            style={
              compareOpen
                ? {
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                    borderColor: "var(--accent-primary)",
                  }
                : {
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }
            }
            className="hidden sm:inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold hover:border-[var(--accent-primary)]"
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Compare</span>
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            aria-pressed={drawerOpen}
            title="Notes, Citations & Research Tools (N)"
            style={
              drawerOpen
                ? {
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                    borderColor: "var(--accent-primary)",
                  }
                : {
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }
            }
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold hover:border-[var(--accent-primary)]"
          >
            <PanelRight className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Research</span>
          </button>

          <button
            type="button"
            onClick={toggleReadingAudio}
            aria-pressed={isReadingAudioOn}
            title="Ambient Kirtan Reading Mode (25% volume)"
            style={
              isReadingAudioOn
                ? {
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                    borderColor: "var(--accent-primary)",
                  }
                : {
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }
            }
            className="hidden md:inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold"
          >
            <Music className="w-3.5 h-3.5" />
          </button>

          <ThemeSwitcher compactBelow2xl />
        </div>
      </header>

      {/* ================================================================
          MAXIMIZED READING CANVAS
      ================================================================ */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        <ThumbnailSidebar
          open={thumbsOpen}
          onClose={() => setThumbsOpen(false)}
          pages={iaBook?.pages || []}
          totalPages={totalPages}
          currentPage={currentPage}
          printedOffset={printedOffset}
          bookmarkedPages={bookmarkedPagesSet}
          annotatedPages={annotatedPagesSet}
          onSelectPage={(p) => {
            goToPage(p);
            if (engineMode === "openseadragon") {
              setDeepZoomOverride(null);
              setEngineMode(resolvedSource.archiveId ? "iiif" : "pdfjs");
            }
          }}
        />

        {/* Center Viewport */}
        <main className="flex-1 min-w-0 min-h-0 relative flex flex-col">
          {!compareOpen && (engineMode === "pdfjs" || engineMode === "iiif" || engineMode === "embed") && activeEdition && permitsEdition(activeEdition, "transcribe") && permitsEdition(activeEdition, "export") && <PublishedBookText workId={work.id} editionId={activeEdition.id} page={currentPage} />}
          {/* Resume toast */}
          {resumedBanner && (
            <div
              style={{
                backgroundColor: "var(--modal-bg)",
                borderColor: "var(--accent-primary)",
                color: "var(--text-primary)",
              }}
              className="absolute top-3 left-1/2 -translate-x-1/2 z-30 rounded-full border px-4 py-1.5 text-xs font-bold shadow-lg backdrop-blur-md"
            >
              {resumedBanner}
            </div>
          )}

          {/* Side-by-Side Comparison View */}
          {compareOpen ? (
            <SideBySideComparePanel
              primaryTitle={work.title_english}
              primaryPageImageUrl={currentImageUrl}
              primaryPageNumber={currentPage}
              primaryPrintedLabel={printedDisplay}
              currentWork={work}
              availableWorks={availableWorks}
              initialAng={activeAng || 1}
              onClose={() => setCompareOpen(false)}
            />
          ) : engineMode === "ang" || engineMode === "chapters" ? (
            <LiveAngPanel
              workId={work.id}
              supportsLiveAng={Boolean(work.supports_live_ang_reader)}
              initialAng={activeAng || 1}
              initialLarivaar={work.id === "puratan-sggs-manuscript"}
              chapters={work.chapters || []}
              mode={engineMode === "ang" ? "ang" : "chapters"}
              onAngChange={(ang) => setActiveAng(ang)}
              onBookmarkAng={handleBookmarkAng}
              onCiteAng={(ang) => {
                setActiveAng(ang);
                setDrawerOpen(true);
                setDrawerTab("cite");
              }}
            />
          ) : engineMode === "openseadragon" ? (
            <OpenSeadragonManuscriptViewer
              imageUrl={
                deepZoomOverride?.imageUrl ||
                currentDescriptor?.getImageUrl(2200) ||
                resolvedSource.imageUrl ||
                capturedPdfImage
              }
              infoJsonUrl={
                deepZoomOverride?.infoJsonUrl ??
                currentDescriptor?.infoJsonUrl ??
                resolvedSource.infoJsonUrl
              }
              label={
                deepZoomOverride?.label ||
                `${work.title_english} Leaf ${currentPage}`
              }
              onExitDeepZoom={
                resolvedSource.kind !== "highres_image"
                  ? () => {
                      setDeepZoomOverride(null);
                      setEngineMode(resolvedSource.archiveId ? "iiif" : "pdfjs");
                    }
                  : undefined
              }
            />
          ) : engineMode === "pdfjs" && activePdfUrl ? (
            <PdfjsCanvasViewer
              pdfUrl={activePdfUrl}
              currentPage={currentPage}
              layoutMode={layoutMode}
              fitMode={fitMode}
              zoomPct={zoomPct}
              coverSoloInDouble={prefs.coverSoloInDouble}
              onPageChange={goToPage}
              onZoomChange={handleZoomChange}
              onDocumentReady={(tel) => setPdfTelemetry(tel)}
              onProgress={(loaded, total) =>
                setPdfTelemetry((prev) => ({
                  numPages: prev?.numPages || 0,
                  pageLabels: prev?.pageLabels || null,
                  loadedBytes: loaded,
                  totalBytes: total,
                  rangeRequestsActive: prev?.rangeRequestsActive ?? false,
                }))
              }
              onCapturePageImage={permitsEdition(activeEdition, "modify") ? (dataUrl, pageNum) => {
                setCapturedPdfImage(dataUrl);
                setDeepZoomOverride({
                  imageUrl: dataUrl,
                  infoJsonUrl: null,
                  label: `${work.title_english} Page ${pageNum}`,
                });
                setEngineMode("openseadragon");
              } : undefined}
              onFallbackToEmbed={() =>
                setEngineMode(resolvedSource.embedUrl ? "embed" : "external")
              }
              originalSourceUrl={activePdfUrl}
            />
          ) : engineMode === "embed" && resolvedSource.embedUrl ? (
            <div className="flex-1 min-h-0 flex flex-col">
              {iaBook?.accessRestricted && (
                <div
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="shrink-0 border-b px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <span>
                    {iaBook.restrictionReason ||
                      "Borrow-protected item displayed in official Archive.org reader."}
                  </span>
                  <a
                    href={iaBook.detailsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: "var(--accent-text)" }}
                    className="inline-flex items-center gap-1 font-bold hover:underline"
                  >
                    Open on Archive.org <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
              {resolvedSource.kind === "google_drive_pdf" && (
                <div
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="shrink-0 border-b px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                >
                  <span style={{ color: "var(--theme-text-muted)" }}>
                    Google Drive PDF preview (streamed directly by Google without proxying through Firebase App Hosting).
                  </span>
                  <a
                    href={resolvedSource.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: "var(--accent-text)" }}
                    className="inline-flex items-center gap-1 font-bold hover:underline"
                  >
                    Open in Google Drive <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
              <iframe
                key={resolvedSource.embedUrl}
                src={resolvedSource.embedUrl}
                title={`${work.title_english} Reader`}
                className="w-full flex-1 border-0 bg-black/5"
                allowFullScreen
              />
            </div>
          ) : engineMode === "iiif" ? (
            iaLoading ? (
              <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-3">
                <div className="w-64 space-y-2">
                  <p className="text-xs font-bold">
                    Loading Internet Archive IIIF Manifest…
                  </p>
                  <div
                    style={{ backgroundColor: "var(--bg-tertiary)" }}
                    className="w-full h-1.5 rounded-full overflow-hidden"
                  >
                    <div
                      style={{ backgroundColor: "var(--accent-primary)" }}
                      className="h-full w-2/3 animate-pulse"
                    />
                  </div>
                  <p style={{ color: "var(--theme-text-muted)" }} className="text-[11px]">
                    Fetching page index directly from iiif.archive.org (CORS)
                  </p>
                </div>
              </div>
            ) : iaError ? (
              <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-3 max-w-md mx-auto">
                <AlertTriangle className="w-8 h-8 text-amber-500" />
                <h2 className="font-serif text-lg font-bold">
                  Could Not Load Native IIIF Pages
                </h2>
                <p style={{ color: "var(--theme-text-muted)" }} className="text-xs leading-relaxed">
                  {iaError}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIaRetryNonce((n) => n + 1)}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry
                  </button>
                  {resolvedSource.embedUrl && (
                    <button
                      type="button"
                      onClick={() => setEngineMode("embed")}
                      style={{
                        backgroundColor: "var(--accent-primary)",
                        color: "var(--cta-text)",
                      }}
                      className="rounded-xl px-4 py-2 text-xs font-bold"
                    >
                      Open Official Archive Embed
                    </button>
                  )}
                  <a
                    href={resolvedSource.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ borderColor: "var(--border-subtle)" }}
                    className="inline-flex items-center gap-1 rounded-xl border px-3.5 py-2 text-xs font-semibold"
                  >
                    Open Original Source
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ) : (
              <IiifPageCanvas
                pages={iaBook?.pages || []}
                currentPage={currentPage}
                layoutMode={layoutMode}
                fitMode={fitMode}
                zoomPct={zoomPct}
                coverSoloInDouble={prefs.coverSoloInDouble}
                smoothTransitions={smoothTransitions}
                onPageChange={goToPage}
                onZoomChange={handleZoomChange}
                onOpenDeepZoom={(page) => {
                  setDeepZoomOverride({
                    imageUrl: page.getImageUrl(2200),
                    infoJsonUrl: page.infoJsonUrl,
                    label: `${work.title_english} Leaf ${page.physicalPage}`,
                  });
                  setEngineMode("openseadragon");
                }}
                onFallbackToEmbed={() => setEngineMode("embed")}
                originalSourceUrl={resolvedSource.sourceUrl}
              />
            )
          ) : (
            /* External Reference Only / Non-Embeddable Source */
            <div className="h-full overflow-y-auto flex items-center justify-center p-6">
              <div
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                className="max-w-xl w-full rounded-2xl border p-6 sm:p-8 space-y-4"
              >
                <span
                  style={{ color: "var(--accent-text)" }}
                  className="text-[11px] font-bold uppercase tracking-[0.18em]"
                >
                  {LICENSING_LABELS[work.licensing_status]}
                </span>
                <h2 className="font-serif text-2xl font-bold">
                  {work.title_english}
                </h2>
                <p style={{ color: "var(--theme-text-muted)" }} className="text-sm leading-relaxed">
                  {resolvedSource.reason}
                </p>
                <div className="flex flex-wrap gap-2.5 pt-2">
                  {resolvedSource.sourceUrl && (
                    <a
                      href={resolvedSource.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      style={{
                        backgroundColor: "var(--accent-primary)",
                        color: "var(--cta-text)",
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold"
                    >
                      Open Original Source
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {work.chapters.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setEngineMode("chapters")}
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="rounded-xl border px-4 py-2.5 text-xs font-bold"
                    >
                      Read Curated Excerpts
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Keyboard Shortcuts Overlay */}
          {shortcutsOpen && (
            <div
              role="dialog"
              aria-label="Keyboard shortcuts"
              onClick={() => setShortcutsOpen(false)}
              className="absolute inset-0 z-40 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  backgroundColor: "var(--modal-bg)",
                  borderColor: "var(--modal-border)",
                  color: "var(--text-primary)",
                }}
                className="w-full max-w-md rounded-2xl border p-5 space-y-3 shadow-2xl text-xs"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-lg font-bold">
                    Reader Keyboard Shortcuts
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShortcutsOpen(false)}
                    className="font-bold opacity-75 hover:opacity-100"
                  >
                    ✕
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ["← / →", "Previous / Next page"],
                    ["Home / End", "First / Last leaf"],
                    ["1 / 2 / 3", "Single / 2-Up / Scroll"],
                    ["+ / - / 0", "Zoom in / out / Fit width"],
                    ["T", "Toggle thumbnails"],
                    ["B", "Bookmark current page"],
                    ["N", "Open private notes"],
                    ["C", "Side-by-side compare"],
                    ["F", "Toggle fullscreen"],
                    ["?", "Toggle this guide"],
                  ].map(([k, desc]) => (
                    <div
                      key={k}
                      style={{ backgroundColor: "var(--bg-tertiary)" }}
                      className="rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2"
                    >
                      <kbd className="font-mono font-bold text-[11px]">{k}</kbd>
                      <span style={{ color: "var(--theme-text-muted)" }}>{desc}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>

        <ResearchDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          activeTab={drawerTab}
          onTabChange={setDrawerTab}
          work={work}
          edition={activeEdition}
          resolvedSource={resolvedSource}
          engineMode={engineMode}
          onSwitchEngine={(m) => setEngineMode(m)}
          pageLocation={pageLocation}
          onCalibratePrintedOffset={handleCalibrateOffset}
          onJumpToPage={goToPage}
          currentImageUrl={currentImageUrl}
          annotations={annotations}
          onAddAnnotation={handleAddAnnotation}
          onDeleteAnnotation={handleDeleteAnnotation}
          bookmarkedPages={workBookmarks}
          isCurrentPageBookmarked={isCurrentPageBookmarked}
          onToggleBookmark={handleToggleBookmark}
          pdfDerivative={iaBook?.pdfDerivative}
          pdfTelemetry={pdfTelemetry}
        />
      </div>

      {/* ================================================================
          COMPACT BOTTOM READING TOOLBAR (48px)
      ================================================================ */}
      <footer
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
        className="relative h-12 shrink-0 border-t px-2 sm:px-4 flex items-center justify-between gap-2 z-40"
      >
        {/* Reading progress hairline */}
        <div
          style={{ backgroundColor: "var(--border-subtle)" }}
          className="absolute top-0 left-0 right-0 h-[2px]"
        >
          <div
            style={{
              width: `${progressPct}%`,
              backgroundColor: "var(--accent-primary)",
            }}
            className="h-full transition-all duration-200"
          />
        </div>

        {/* Left: Thumbnails + Layout Modes */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setThumbsOpen((v) => !v)}
            aria-pressed={thumbsOpen}
            title="Toggle Page Thumbnails (T)"
            style={
              thumbsOpen
                ? {
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                    borderColor: "var(--accent-primary)",
                  }
                : {
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }
            }
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold"
          >
            <PanelLeft className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Thumbs</span>
          </button>

          {/* Desktop layout switches */}
          <div className="hidden md:flex items-center gap-1">
            {(
              [
                { id: "single", label: "1-Up", icon: Square },
                { id: "double", label: "2-Up", icon: BookOpen },
                { id: "continuous", label: "Scroll", icon: LayoutList },
              ] as const
            ).map((opt) => {
              const IconComp = opt.icon;
              const active =
                (engineMode === "iiif" || engineMode === "pdfjs") &&
                layoutMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleLayoutChange(opt.id)}
                  style={
                    active
                      ? {
                          backgroundColor: "var(--accent-primary)",
                          color: "var(--cta-text)",
                          borderColor: "var(--accent-primary)",
                        }
                      : {
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }
                  }
                  className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold"
                >
                  <IconComp className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">{opt.label}</span>
                </button>
              );
            })}

            {currentImageUrl && (
              <button
                type="button"
                onClick={() => {
                  if (engineMode === "openseadragon") {
                    setDeepZoomOverride(null);
                    setEngineMode(resolvedSource.archiveId ? "iiif" : "pdfjs");
                  } else {
                    setDeepZoomOverride({
                      imageUrl: currentImageUrl,
                      infoJsonUrl: currentDescriptor?.infoJsonUrl || null,
                      label: `${work.title_english} Leaf ${currentPage}`,
                    });
                    setEngineMode("openseadragon");
                  }
                }}
                style={
                  engineMode === "openseadragon"
                    ? {
                        backgroundColor: "var(--accent-primary)",
                        color: "var(--cta-text)",
                        borderColor: "var(--accent-primary)",
                      }
                    : {
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }
                }
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold"
                title="OpenSeadragon Deep Zoom"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Zoom</span>
              </button>
            )}

            {(work.supports_live_ang_reader || work.chapters.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  if (engineMode === "ang" || engineMode === "chapters") {
                    setEngineMode(
                      resolvedSource.archiveId
                        ? "iiif"
                        : activePdfUrl
                          ? "pdfjs"
                          : "embed"
                    );
                  } else {
                    setEngineMode(
                      work.supports_live_ang_reader ? "ang" : "chapters"
                    );
                  }
                }}
                style={
                  engineMode === "ang" || engineMode === "chapters"
                    ? {
                        backgroundColor: "var(--accent-primary)",
                        color: "var(--cta-text)",
                        borderColor: "var(--accent-primary)",
                      }
                    : {
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }
                }
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold"
              >
                <ScrollText className="w-3.5 h-3.5" />
                <span>
                  {work.supports_live_ang_reader ? "Ang" : "Chapters"}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Center: Page Navigation & Triple Numbering */}
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => stepPage(-1)}
            aria-label="Previous page"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-lg border p-1.5 disabled:opacity-35 hover:border-[var(--accent-primary)]"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              goToPage(Number(pageInput) || 1);
            }}
            className="flex items-center gap-1 text-xs shrink-0 whitespace-nowrap"
          >
            <span
              style={{ color: "var(--theme-text-muted)" }}
              className="hidden sm:inline font-semibold"
            >
              Leaf
            </span>
            <input
              type="number"
              min={1}
              max={Math.max(1, totalPages)}
              aria-label="Physical leaf number"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="w-12 sm:w-14 rounded-lg border px-1.5 py-1 text-xs font-bold text-center"
            />
            <span
              style={{ color: "var(--theme-text-muted)" }}
              className="font-mono whitespace-nowrap"
            >
              /{totalPages || 1}
            </span>
          </form>

          {printedDisplay && (
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(true);
                setDrawerTab("cite");
              }}
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--accent-text)",
              }}
              className="hidden sm:inline-flex items-center rounded-lg border px-2 py-1 text-[11px] font-bold"
              title="Printed page number (click to calibrate)"
            >
              p. {printedDisplay}
            </button>
          )}

          {activeAng && (
            <button
              type="button"
              onClick={() => setEngineMode("ang")}
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--accent-text)",
              }}
              className="hidden sm:inline-flex items-center rounded-lg border px-2 py-1 text-[11px] font-bold"
              title="Open Live Gurbani Ang"
            >
              Ang {activeAng}
            </button>
          )}

          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => stepPage(1)}
            aria-label="Next page"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-lg border p-1.5 disabled:opacity-35 hover:border-[var(--accent-primary)]"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Right: Fit, Zoom, Fullscreen, Mobile More Menu */}
        <div className="flex items-center gap-1 shrink-0">
          <div className="hidden lg:flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleFitChange("fit-width")}
              style={
                fitMode === "fit-width"
                  ? {
                      backgroundColor: "var(--accent-primary)",
                      color: "var(--cta-text)",
                      borderColor: "var(--accent-primary)",
                    }
                  : {
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }
              }
              className="rounded-lg border px-2 py-1 text-[11px] font-bold"
            >
              Fit W
            </button>
            <button
              type="button"
              onClick={() => handleFitChange("fit-height")}
              style={
                fitMode === "fit-height"
                  ? {
                      backgroundColor: "var(--accent-primary)",
                      color: "var(--cta-text)",
                      borderColor: "var(--accent-primary)",
                    }
                  : {
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }
              }
              className="rounded-lg border px-2 py-1 text-[11px] font-bold"
            >
              Fit H
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleZoomChange(zoomPct - 20)}
            aria-label="Zoom out"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="hidden sm:inline-flex rounded-lg border p-1.5 hover:border-[var(--accent-primary)]"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="hidden sm:inline font-mono text-[11px] font-bold min-w-[38px] text-center">
            {zoomPct}%
          </span>
          <button
            type="button"
            onClick={() => handleZoomChange(zoomPct + 20)}
            aria-label="Zoom in"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="hidden sm:inline-flex rounded-lg border p-1.5 hover:border-[var(--accent-primary)]"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            title="Fullscreen (F)"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="hidden sm:inline-flex rounded-lg border p-1.5 hover:border-[var(--accent-primary)]"
          >
            {isFullscreen ? (
              <Minimize className="w-3.5 h-3.5" />
            ) : (
              <Maximize className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShortcutsOpen((v) => !v)}
            aria-label="Keyboard shortcuts and reader options"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="hidden sm:inline-flex rounded-lg border p-1.5 hover:border-[var(--accent-primary)]"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>

          {/* Mobile compact overflow controls */}
          <div className="relative md:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="More reader controls"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-lg border p-1.5"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {mobileMenuOpen && (
              <div
                style={{
                  backgroundColor: "var(--modal-bg)",
                  borderColor: "var(--modal-border)",
                  color: "var(--text-primary)",
                }}
                className="absolute bottom-11 right-0 w-64 rounded-2xl border p-3 shadow-2xl space-y-2.5 text-xs z-50"
              >
                {work.editions.length > 1 && (
                  <select
                    aria-label="Select edition"
                    value={editionIdx}
                    onChange={(e) => {
                      setEditionIdx(Number(e.target.value));
                      setCurrentPage(1);
                      setMobileMenuOpen(false);
                    }}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="w-full rounded-lg border px-2 py-1.5 text-xs"
                  >
                    {work.editions.map((ed, idx) => (
                      <option key={ed.id} value={idx}>
                        {ed.label}
                      </option>
                    ))}
                  </select>
                )}

                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      handleLayoutChange("single");
                      setMobileMenuOpen(false);
                    }}
                    style={{ backgroundColor: "var(--bg-tertiary)" }}
                    className="rounded-lg py-1.5 font-bold"
                  >
                    1-Up
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleLayoutChange("double");
                      setMobileMenuOpen(false);
                    }}
                    style={{ backgroundColor: "var(--bg-tertiary)" }}
                    className="rounded-lg py-1.5 font-bold"
                  >
                    2-Up
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleLayoutChange("continuous");
                      setMobileMenuOpen(false);
                    }}
                    style={{ backgroundColor: "var(--bg-tertiary)" }}
                    className="rounded-lg py-1.5 font-bold"
                  >
                    Scroll
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      handleFitChange("fit-width");
                      setMobileMenuOpen(false);
                    }}
                    style={{ backgroundColor: "var(--bg-tertiary)" }}
                    className="rounded-lg py-1.5 font-bold"
                  >
                    Fit Width
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleFitChange("fit-height");
                      setMobileMenuOpen(false);
                    }}
                    style={{ backgroundColor: "var(--bg-tertiary)" }}
                    className="rounded-lg py-1.5 font-bold"
                  >
                    Fit Height
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleZoomChange(zoomPct - 20)}
                    style={{ backgroundColor: "var(--bg-tertiary)" }}
                    className="rounded-lg px-3 py-1.5 font-bold"
                  >
                    −
                  </button>
                  <span className="font-mono font-bold">{zoomPct}%</span>
                  <button
                    type="button"
                    onClick={() => handleZoomChange(zoomPct + 20)}
                    style={{ backgroundColor: "var(--bg-tertiary)" }}
                    className="rounded-lg px-3 py-1.5 font-bold"
                  >
                    +
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setCompareOpen((v) => !v);
                      setMobileMenuOpen(false);
                    }}
                    style={{ backgroundColor: "var(--bg-tertiary)" }}
                    className="rounded-lg py-1.5 font-bold"
                  >
                    Compare
                  </button>
                  {(work.supports_live_ang_reader || work.chapters.length > 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setEngineMode(
                          work.supports_live_ang_reader ? "ang" : "chapters"
                        );
                        setMobileMenuOpen(false);
                      }}
                      style={{ backgroundColor: "var(--bg-tertiary)" }}
                      className="rounded-lg py-1.5 font-bold"
                    >
                      {work.supports_live_ang_reader ? "Live Ang" : "Chapters"}
                    </button>
                  )}
                </div>

                <label className="flex items-center justify-between pt-1 border-t border-[var(--border-subtle)]">
                  <span>Smooth transitions</span>
                  <input
                    type="checkbox"
                    checked={smoothTransitions}
                    onChange={(e) => {
                      setSmoothTransitions(e.target.checked);
                      updatePrefs({ smoothTransitions: e.target.checked });
                    }}
                  />
                </label>

                {iaBook?.pdfDerivative && (
                  <p style={{ color: "var(--theme-text-muted)" }} className="text-[10px]">
                    PDF Size: {formatByteSize(iaBook.pdfDerivative.sizeBytes)}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
