"use client";

import { CmsSection } from "@/components/cms/editable-text";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  ExternalLink,
  Eye,
  FolderOpen,
  FolderPlus,
  Grid2x2,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { useAuth } from "@/components/auth-provider";
import { DiscoverHeader } from "@/components/discover/discover-header";
import {
  normalizeBoardName,
  useDiscoverSaves,
} from "@/components/discover/use-discover-saves";
import {
  ArtworkDetailModal,
  BoardPickerModal,
  CreateBoardModal,
} from "@/components/discover/sikhinterest-modals";
import {
  arrangeArtColumns,
  buildSikhInterestCatalog,
  filterArtworkBoards,
  filterSikhInterestArtworks,
  findBoardNameCollision,
  getArtworkCloseHistoryAction,
  getArtworkOpenHistoryAction,
  getRelatedArtworks,
  getSearchSuggestions,
  getSikhInterestTopicFilters,
  groupArtworkBoards,
  isArtworkSavedItem,
  runBatchBoardOperations,
  sortArtworkBoards,
  sortBoardItems,
  summarizeBatchBoardResult,
  type BoardItemSortId,
  type BoardSortId,
  type SikhInterestArtwork,
  type SikhInterestTopicId,
} from "@/lib/sikhinterest";
import type { SikhInterestPostRecord } from "@/app/api/sikhinterest/route";
import type { SavedWorkspaceItem } from "@/lib/user-workspace";
import "@/app/discover.css";
import "@/app/sikhinterest/sikhinterest.css";

function useSikhInterestColumnCount(): 2 | 3 | 4 {
  const [cols, setCols] = useState<2 | 3 | 4>(4);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const compute = (): 2 | 3 | 4 => {
      const w = window.innerWidth;
      if (w >= 1280) return 4;
      if (w >= 768) return 3;
      return 2;
    };
    const update = () => setCols(compute());
    update();
    window.addEventListener("resize", update, { passive: true });
    return () => window.removeEventListener("resize", update);
  }, []);

  return cols;
}

function buildSikhInterestUrl(params: {
  artId?: string | null;
  view?: "grid" | "boards";
  board?: string | null;
}): string {
  const search = new URLSearchParams();
  if (params.artId) {
    search.set("art", params.artId);
  }
  if (params.view === "boards") {
    search.set("view", "boards");
    if (params.board) {
      search.set("board", params.board);
    }
  }
  const qs = search.toString();
  return qs ? `/sikhinterest?${qs}` : "/sikhinterest";
}

function BoardFallbackTile({ slot }: { slot: number }) {
  const bgVars = [
    "var(--si-marigold-bg)",
    "var(--si-lilac-bg)",
    "var(--si-peach-bg)",
    "var(--si-sage-bg)",
  ];
  return (
    <div
      style={{ backgroundColor: bgVars[slot % bgVars.length] }}
      className="h-full min-h-0 w-full"
    />
  );
}

function PinCard({
  item,
  locale,
  savedBoard,
  priority,
  onOpenArtwork,
  onOpenBoardPicker,
}: {
  item: SikhInterestArtwork;
  locale: "en" | "pa";
  savedBoard: string | null;
  priority: boolean;
  onOpenArtwork: (item: SikhInterestArtwork, opener: HTMLElement | null) => void;
  onOpenBoardPicker: (item: SikhInterestArtwork) => void;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [imageUnavailable, setImageUnavailable] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const gurmukhiClass = locale === "pa" ? "font-gurmukhi" : "";

  useEffect(() => {
    setImageUnavailable(false);
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setImageLoaded(true);
    } else {
      setImageLoaded(false);
    }
  }, [item.imageUrl]);

  const showImage = Boolean(item.imageUrl) && !imageUnavailable;

  return (
    <article
      style={
        showImage
          ? undefined
          : {
              backgroundColor: "var(--si-sage-bg)",
              borderColor: "var(--si-sage-border)",
              color: "var(--si-sage-fg)",
            }
      }
      className="si-pin-card overflow-hidden"
    >
      {showImage && item.imageUrl && (
        <div
          className={`si-pin-media min-h-[82px] ${
            !imageLoaded ? "si-media-loading" : ""
          }`}
        >
          <button
            type="button"
            onClick={(e) => onOpenArtwork(item, e.currentTarget)}
            aria-label={`${locale === "pa" ? "ਕਲਾਕ੍ਰਿਤੀ ਖੋਲ੍ਹੋ" : "Open artwork"} — ${item.title}`}
            className="discover-focus-ring block w-full text-left focus-visible:outline-offset-[-2px]"
          >
            <img
              ref={imgRef}
              src={item.imageUrl}
              alt={item.title}
              loading={priority ? "eager" : "lazy"}
              decoding="async"
              referrerPolicy="no-referrer"
              data-loaded={imageLoaded ? "true" : "false"}
              onLoad={() => setImageLoaded(true)}
              onError={() => {
                setImageUnavailable(true);
                setImageLoaded(true);
              }}
              className="si-pin-image"
            />
          </button>

          <div className="si-pin-scrim" aria-hidden="true" />

          <button
            type="button"
            data-saved={savedBoard ? "true" : "false"}
            onClick={(e) => {
              e.stopPropagation();
              onOpenBoardPicker(item);
            }}
            aria-pressed={Boolean(savedBoard)}
            aria-label={
              savedBoard
                ? `${locale === "pa" ? "ਬੋਰਡ ਬਦਲੋ" : "Saved in board"} (${savedBoard}) — ${item.title}`
                : `${locale === "pa" ? "ਬੋਰਡ ਵਿੱਚ ਸੰਭਾਲੋ" : "Save to board"} — ${item.title}`
            }
            className="si-pin-save discover-focus-ring absolute right-2 top-2 z-10 inline-flex min-h-[34px] max-w-[calc(100%-1rem)] items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-sm backdrop-blur-sm"
          >
            <Bookmark
              className={`h-3.5 w-3.5 shrink-0 ${savedBoard ? "fill-current" : ""}`}
              aria-hidden="true"
            />
            <span className="truncate">
              {savedBoard ? savedBoard : locale === "pa" ? "ਸੰਭਾਲੋ" : "Save"}
            </span>
          </button>

          <span
            aria-hidden="true"
            style={{
              backgroundColor: "var(--si-save-glass)",
              color: "var(--si-save-glass-fg)",
              borderColor: "var(--si-save-glass-border)",
            }}
            className="si-pin-inspect-cue absolute bottom-2 left-2 z-10 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold shadow-sm backdrop-blur-sm"
          >
            <Eye className="h-3 w-3" />
            <span>{locale === "pa" ? "ਵੇਖੋ" : "View pin"}</span>
          </span>
        </div>
      )}

      <div className="p-2.5 sm:p-3.5">
        {!showImage && (
          <div className="mb-2 flex items-center justify-between gap-1.5">
            <span
              style={{
                backgroundColor: "var(--dp-surface)",
                borderColor: "var(--dp-border)",
                color: "var(--dp-ink)",
              }}
              className="inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold"
            >
              {locale === "pa" ? "ਪਾਠ ਕਾਰਡ" : "Text record"}
            </span>
            <button
              type="button"
              data-saved={savedBoard ? "true" : "false"}
              onClick={() => onOpenBoardPicker(item)}
              aria-pressed={Boolean(savedBoard)}
              aria-label={
                savedBoard
                  ? `${locale === "pa" ? "ਬੋਰਡ ਬਦਲੋ" : "Saved in board"} (${savedBoard}) — ${item.title}`
                  : `${locale === "pa" ? "ਬੋਰਡ ਵਿੱਚ ਸੰਭਾਲੋ" : "Save to board"} — ${item.title}`
              }
              className="si-pin-save discover-focus-ring inline-flex min-h-[34px] max-w-[130px] items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold"
            >
              <Bookmark
                className={`h-3 w-3 shrink-0 ${savedBoard ? "fill-current" : ""}`}
                aria-hidden="true"
              />
              <span className="truncate">
                {savedBoard ? savedBoard : locale === "pa" ? "ਸੰਭਾਲੋ" : "Save"}
              </span>
            </button>
          </div>
        )}

        <h2 className="font-serif text-[0.98rem] sm:text-[1.12rem] font-bold leading-[1.2] tracking-[-0.015em]">
          <button
            type="button"
            onClick={(e) => onOpenArtwork(item, e.currentTarget)}
            lang={item.id.startsWith("exhibit-") ? "en" : undefined}
            className="discover-focus-ring rounded text-left hover:underline underline-offset-4"
          >
            {item.title}
          </button>
        </h2>

        {!showImage && item.description && (
          <p
            style={{ color: "var(--dp-ink-muted)" }}
            className="mt-1.5 line-clamp-3 text-xs leading-relaxed"
          >
            {item.description}
          </p>
        )}

        <div className="mt-1.5 flex items-end justify-between gap-2">
          <p
            style={{ color: "var(--dp-ink-muted)" }}
            lang={item.id.startsWith("exhibit-") ? "en" : undefined}
            className="text-[11px] leading-snug line-clamp-1 [overflow-wrap:anywhere] min-w-0"
            title={item.sourceCredit || item.creator}
          >
            {item.sourceCredit || item.creator}
          </p>

          {item.sourceUrl && (
            <a
              href={item.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "var(--dp-link)" }}
              className={`discover-focus-ring inline-flex shrink-0 items-center gap-0.5 rounded text-[11px] font-semibold hover:underline underline-offset-4 ${gurmukhiClass}`}
            >
              <span>{locale === "pa" ? "ਸਰੋਤ" : "Source"}</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

export function SikhInterest() {
  const { locale } = useLocale();
  const { user } = useAuth();
  const columnCount = useSikhInterestColumnCount();

  const {
    savedItems,
    savedIds,
    getSavedItem,
    saveToFolder,
    removeSaved,
    loadState: savesLoadState,
    loadError: savesLoadError,
    retryLoad: retryLoadSaves,
    statusMessage,
    capacityMessage,
    clearCapacityNotice,
    maxSavedItems,
  } = useDiscoverSaves(undefined, { capacityAnnouncedByDialog: true });

  const [posts, setPosts] = useState<SikhInterestPostRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTopic, setActiveTopic] = useState<SikhInterestTopicId>("all");

  const [viewMode, setViewMode] = useState<"grid" | "boards">("grid");
  const [selectedBoardName, setSelectedBoardName] = useState<string | null>(null);
  const [boardSearchQuery, setBoardSearchQuery] = useState("");
  const [boardSortBy, setBoardSortBy] = useState<BoardSortId>("recent");
  const [boardItemSortBy, setBoardItemSortBy] = useState<BoardItemSortId>("recent");

  const [requestedArtId, setRequestedArtId] = useState<string | null>(null);
  const [boardPickerArtwork, setBoardPickerArtwork] =
    useState<SikhInterestArtwork | null>(null);
  const [createBoardOpen, setCreateBoardOpen] = useState(false);
  const [addToBoardName, setAddToBoardName] = useState<string | null>(null);

  // Inline rename state for an opened board
  const [renamingBoard, setRenamingBoard] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");
  const [renameBusy, setRenameBusy] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [pendingRenameRetry, setPendingRenameRetry] = useState<{
    fromBoard: string;
    toBoard: string;
    failedItems: SavedWorkspaceItem[];
    movedCount: number;
    total: number;
  } | null>(null);
  const [boardActionNotice, setBoardActionNotice] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const ignoreNextSlashAtRef = useRef<number>(0);
  const openerButtonRef = useRef<HTMLElement | null>(null);
  const scrollBeforeModalRef = useRef<number>(0);
  const detailHistoryDepthRef = useRef<number>(0);
  const closingViaBackRef = useRef<boolean>(false);

  const syncFromLocation = useCallback(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const art = sp.get("art");
    const view = sp.get("view");
    const board = sp.get("board");

    setRequestedArtId(art && art.trim() ? art.trim() : null);
    setViewMode(view === "boards" ? "boards" : "grid");
    setSelectedBoardName(board && board.trim() ? board.trim() : null);
    setRenamingBoard(false);
  }, []);

  useEffect(() => {
    syncFromLocation();
    const onPopState = () => {
      const sp = new URLSearchParams(window.location.search);
      const art = sp.get("art");
      syncFromLocation();
      if (!art) {
        detailHistoryDepthRef.current = 0;
        closingViaBackRef.current = false;
        window.requestAnimationFrame(() => {
          window.scrollTo(0, scrollBeforeModalRef.current);
          if (openerButtonRef.current && openerButtonRef.current.isConnected) {
            openerButtonRef.current.focus({ preventScroll: true });
          }
        });
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [syncFromLocation]);

  // Press "/" to focus search without inserting a stray slash character
  useEffect(() => {
    if (viewMode !== "grid" || requestedArtId || boardPickerArtwork || createBoardOpen) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      ignoreNextSlashAtRef.current = Date.now();
      window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 0);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [boardPickerArtwork, createBoardOpen, requestedArtId, viewMode]);

  // Optionally load live /api/sikhinterest posts (never fails the 6 cleared exhibits)
  useEffect(() => {
    let active = true;
    fetch("/api/sikhinterest?limit=24", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (Array.isArray(data?.posts)) {
          setPosts(data.posts);
        }
      })
      .catch(() => {
        // Keep the 6 curated public-domain exhibits intact
      });
    return () => {
      active = false;
    };
  }, []);

  const catalog = useMemo(() => buildSikhInterestCatalog(posts), [posts]);

  const catalogById = useMemo(() => {
    const map = new Map<string, SikhInterestArtwork>();
    for (const art of catalog) {
      map.set(art.id, art);
    }
    return map;
  }, [catalog]);

  const topicFilters = useMemo(() => getSikhInterestTopicFilters(catalog), [catalog]);
  const searchSuggestions = useMemo(() => getSearchSuggestions(catalog), [catalog]);

  useEffect(() => {
    if (!topicFilters.some((f) => f.id === activeTopic)) {
      setActiveTopic("all");
    }
  }, [activeTopic, topicFilters]);

  const filteredArtworks = useMemo(
    () =>
      filterSikhInterestArtworks(catalog, {
        query: searchQuery,
        category: activeTopic,
      }),
    [activeTopic, catalog, searchQuery]
  );

  const columns = useMemo(
    () => arrangeArtColumns(filteredArtworks, columnCount),
    [columnCount, filteredArtworks]
  );

  const artworkSavedItems = useMemo(
    () => savedItems.filter(isArtworkSavedItem),
    [savedItems]
  );

  const savedBoardById = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of artworkSavedItems) {
      map.set(item.id, normalizeBoardName(item.folder));
    }
    return map;
  }, [artworkSavedItems]);

  const remainingCapacity = Math.max(0, maxSavedItems - savedItems.length);

  const allBoards = useMemo(() => groupArtworkBoards(savedItems), [savedItems]);

  const visibleBoards = useMemo(
    () => sortArtworkBoards(filterArtworkBoards(allBoards, boardSearchQuery), boardSortBy),
    [allBoards, boardSearchQuery, boardSortBy]
  );

  const activeBoardGroup = useMemo(() => {
    if (!selectedBoardName) return null;
    return allBoards.find((b) => b.name === selectedBoardName) || null;
  }, [allBoards, selectedBoardName]);

  const sortedActiveBoardItems = useMemo(
    () => (activeBoardGroup ? sortBoardItems(activeBoardGroup.items, boardItemSortBy) : []),
    [activeBoardGroup, boardItemSortBy]
  );

  const activeBoardSavedIds = useMemo(
    () => new Set(activeBoardGroup ? activeBoardGroup.items.map((i) => i.id) : []),
    [activeBoardGroup]
  );

  const selectedArtwork = requestedArtId
    ? catalogById.get(requestedArtId) || null
    : null;

  const relatedWorks = useMemo(
    () => (selectedArtwork ? getRelatedArtworks(selectedArtwork, catalog, 4) : []),
    [catalog, selectedArtwork]
  );

  const openArtworkDetail = useCallback(
    (item: SikhInterestArtwork, opener?: HTMLElement | null) => {
      if (typeof window !== "undefined") {
        const action = getArtworkOpenHistoryAction(Boolean(requestedArtId));
        const nextUrl = buildSikhInterestUrl({
          artId: item.id,
          view: viewMode,
          board: selectedBoardName,
        });
        // Only capture scroll/opener and push history when entering from feed/board.
        // Switching between Related works replaces the current entry so closing via
        // history.back() returns directly to the feed and Browser Back never reopens it.
        if (action === "push") {
          scrollBeforeModalRef.current = window.scrollY;
          openerButtonRef.current =
            opener ??
            (document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null);
          window.history.pushState(
            { sikhinterestModal: true, artId: item.id },
            "",
            nextUrl
          );
          detailHistoryDepthRef.current = 1;
        } else {
          window.history.replaceState(
            { sikhinterestModal: true, artId: item.id },
            "",
            nextUrl
          );
        }
      }
      setRequestedArtId(item.id);
    },
    [requestedArtId, selectedBoardName, viewMode]
  );

  const closeArtworkDetail = useCallback(() => {
    setRequestedArtId(null);
    if (typeof window !== "undefined") {
      const action = getArtworkCloseHistoryAction(detailHistoryDepthRef.current);
      if (action === "back") {
        detailHistoryDepthRef.current = 0;
        closingViaBackRef.current = true;
        window.history.back();
      } else {
        window.history.replaceState(
          {},
          "",
          buildSikhInterestUrl({
            artId: null,
            view: viewMode,
            board: selectedBoardName,
          })
        );
        window.requestAnimationFrame(() => {
          window.scrollTo(0, scrollBeforeModalRef.current);
          if (openerButtonRef.current && openerButtonRef.current.isConnected) {
            openerButtonRef.current.focus({ preventScroll: true });
          }
        });
      }
    }
  }, [selectedBoardName, viewMode]);

  const switchViewMode = useCallback(
    (nextView: "grid" | "boards", nextBoard: string | null = null) => {
      setViewMode(nextView);
      setSelectedBoardName(nextBoard);
      setRenamingBoard(false);
      setRenameError(null);
      if (typeof window !== "undefined") {
        const nextUrl = buildSikhInterestUrl({
          artId: null,
          view: nextView,
          board: nextBoard,
        });
        if (detailHistoryDepthRef.current > 0) {
          detailHistoryDepthRef.current = 0;
          setRequestedArtId(null);
          window.history.replaceState({}, "", nextUrl);
        } else {
          window.history.pushState({}, "", nextUrl);
        }
      }
    },
    []
  );

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBoardGroup) return;
    const prevName = activeBoardGroup.name;
    const collision = findBoardNameCollision({
      candidateName: renameDraft,
      existingBoardNames: allBoards.map((b) => b.name),
      currentBoardName: prevName,
    });

    if (!collision.normalized) {
      setRenameError(
        locale === "pa"
          ? "ਕਿਰਪਾ ਕਰਕੇ ਬੋਰਡ ਦਾ ਨਾਂ ਲਿਖੋ।"
          : "Please enter a board name."
      );
      return;
    }

    if (collision.isNoOp) {
      setRenamingBoard(false);
      setRenameError(null);
      return;
    }

    if (collision.collidingBoardName) {
      setRenameError(
        locale === "pa"
          ? `"${collision.collidingBoardName}" ਨਾਂ ਦਾ ਬੋਰਡ ਪਹਿਲਾਂ ਹੀ ਮੌਜੂਦ ਹੈ। ਦੋਵੇਂ ਬੋਰਡ ਵੱਖਰੇ ਰੱਖਣ ਲਈ ਕੋਈ ਹੋਰ ਨਾਂ ਚੁਣੋ।`
          : `A board named "${collision.collidingBoardName}" already exists. Choose another name so the two boards are not merged.`
      );
      return;
    }

    const nextName = collision.normalized;
    setRenameError(null);
    setRenameBusy(true);
    const itemsToMove = [...activeBoardGroup.items];
    const total = itemsToMove.length;

    const { succeeded, failed } = await runBatchBoardOperations(
      itemsToMove,
      async (saved) =>
        saveToFolder(
          {
            id: saved.id,
            kind: saved.kind,
            title: saved.title,
            href: saved.href,
            subtitle: saved.subtitle,
            folder: nextName,
          },
          nextName
        )
    );

    setRenameBusy(false);

    const summary = summarizeBatchBoardResult({
      total,
      savedCount: succeeded.length,
      failedTitles: failed.map((item) => item.title),
      boardName: nextName,
      previousBoardName: prevName,
      action: "rename",
    });

    if (summary.status === "all") {
      setRenamingBoard(false);
      setPendingRenameRetry(null);
      setBoardActionNotice(null);
      switchViewMode("boards", nextName);
      return;
    }

    setRenamingBoard(false);
    setPendingRenameRetry({
      fromBoard: prevName,
      toBoard: nextName,
      failedItems: failed,
      movedCount: succeeded.length,
      total,
    });
    setBoardActionNotice(locale === "pa" ? summary.messagePa : summary.messageEn);
    if (summary.status === "partial") {
      switchViewMode("boards", nextName);
    }
  };

  const handleRetryPendingRename = async () => {
    if (!pendingRenameRetry || renameBusy) return;
    const { fromBoard, toBoard, failedItems, movedCount, total } = pendingRenameRetry;
    setRenameBusy(true);

    const { succeeded, failed } = await runBatchBoardOperations(
      failedItems,
      async (saved) =>
        saveToFolder(
          {
            id: saved.id,
            kind: saved.kind,
            title: saved.title,
            href: saved.href,
            subtitle: saved.subtitle,
            folder: toBoard,
          },
          toBoard
        )
    );

    setRenameBusy(false);
    const totalMoved = movedCount + succeeded.length;
    const summary = summarizeBatchBoardResult({
      total,
      savedCount: totalMoved,
      failedTitles: failed.map((item) => item.title),
      boardName: toBoard,
      previousBoardName: fromBoard,
      action: "rename",
    });

    if (failed.length === 0) {
      setPendingRenameRetry(null);
      setBoardActionNotice(null);
      switchViewMode("boards", toBoard);
      return;
    }

    setPendingRenameRetry({
      fromBoard,
      toBoard,
      failedItems: failed,
      movedCount: totalMoved,
      total,
    });
    setBoardActionNotice(locale === "pa" ? summary.messagePa : summary.messageEn);
  };

  const hasActiveFilter = Boolean(searchQuery.trim() || activeTopic !== "all");
  const gurmukhiClass = locale === "pa" ? "font-gurmukhi" : "";

  const handleSaveFromSavedRecord = (saved: SavedWorkspaceItem) => {
    const known = catalogById.get(saved.id);
    if (known) {
      setBoardPickerArtwork(known);
      return;
    }
    setBoardPickerArtwork({
      id: saved.id,
      kind: "artwork",
      filterCategories: ["heritage"],
      title: saved.title,
      description: saved.subtitle || "",
      imageUrl: null,
      creator: saved.subtitle || "Saved work",
      sourceCredit: saved.subtitle || "Saved artwork",
      sourceUrl: null,
      licence: null,
      modificationNote: null,
      captionReviewHeld: false,
      dateLabel: null,
      provenancePlace: null,
      transcriptionNote: null,
      reviewLabel: null,
      gurmukhiCalligraphy: null,
      href: saved.href,
      saveKind: saved.kind,
      category: "community",
      subjects: [],
      aspectWeight: 1,
    });
  };

  return (
    <div className="discover-preview-root sikhinterest-scope min-h-screen flex flex-col">
      <DiscoverHeader
        activeSection="sikhinterest"
        savedCount={artworkSavedItems.length}
        onOpenSaved={() => switchViewMode("boards", null)}
      />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-3 pt-4 pb-20 sm:px-6 sm:pt-6 lg:px-8">
        {/* Warm Editorial Hero Band: Title, Mode Switch, Search & Colourful Topic Chips */}
        <CmsSection sectionKey="sikhinterest.header" label="Heading, search and topics" defaultOrder={0}>
        <section
          aria-labelledby="sikhinterest-heading"
          className="si-hero-band mb-5 p-4 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1
                id="sikhinterest-heading"
                className={`font-serif text-[1.85rem] sm:text-[2.55rem] font-bold tracking-[-0.025em] ${
                  locale === "pa" ? "leading-[1.32]" : "leading-[1.06]"
                } ${gurmukhiClass}`}
              >
                {locale === "pa" ? "ਸਿੱਖ ਇੰਟਰਸਟ · ਵਿਰਾਸਤੀ ਕਲਾ" : "SikhInterest"}
              </h1>
              <p
                style={{ color: "var(--dp-ink-muted)" }}
                className={`mt-1 text-xs sm:text-sm max-w-2xl ${gurmukhiClass}`}
              >
                {locale === "pa"
                  ? "ਸਿੱਖ ਕਲਾ, ਹੱਥ-ਲਿਖਤਾਂ ਅਤੇ ਇਤਿਹਾਸਕ ਚਿੱਤਰ — ਆਪਣੇ ਨਿੱਜੀ ਬੋਰਡਾਂ ਵਿੱਚ ਸੰਭਾਲੋ।"
                  : "Explore rights-cleared Sikh art, manuscripts and historical works — collect favourites in private boards."}
              </p>
            </div>

            {/* Explore / Boards Switcher */}
            <div
              role="group"
              aria-label={locale === "pa" ? "ਦ੍ਰਿਸ਼ ਚੁਣੋ" : "Browse or view boards"}
              className="flex flex-wrap items-center gap-2 shrink-0"
            >
              <button
                type="button"
                aria-pressed={viewMode === "grid"}
                onClick={() => switchViewMode("grid", null)}
                style={{
                  backgroundColor:
                    viewMode === "grid"
                      ? "var(--dp-pill-active-bg)"
                      : "var(--dp-surface)",
                  color:
                    viewMode === "grid"
                      ? "var(--dp-pill-active-fg)"
                      : "var(--dp-ink)",
                  borderColor:
                    viewMode === "grid"
                      ? "var(--dp-pill-active-bg)"
                      : "var(--dp-border-strong)",
                }}
                className={`discover-focus-ring inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs sm:text-sm font-semibold ${gurmukhiClass}`}
              >
                <Grid2x2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{locale === "pa" ? "ਕਲਾ ਵੇਖੋ" : "Browse art"}</span>
              </button>

              <button
                type="button"
                aria-pressed={viewMode === "boards"}
                onClick={() => switchViewMode("boards", null)}
                style={{
                  backgroundColor:
                    viewMode === "boards"
                      ? "var(--dp-pill-active-bg)"
                      : "var(--dp-surface)",
                  color:
                    viewMode === "boards"
                      ? "var(--dp-pill-active-fg)"
                      : "var(--dp-ink)",
                  borderColor:
                    viewMode === "boards"
                      ? "var(--dp-pill-active-bg)"
                      : "var(--dp-border-strong)",
                }}
                className={`discover-focus-ring inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs sm:text-sm font-semibold ${gurmukhiClass}`}
              >
                <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {locale === "pa"
                    ? `ਮੇਰੇ ਬੋਰਡ (${allBoards.length})`
                    : `Boards (${allBoards.length})`}
                </span>
              </button>
            </div>
          </div>

          {/* Search & Populated-Only Colourful Topic Filters */}
          {viewMode === "grid" && (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[220px] max-w-xl">
                  <Search
                    style={{ color: "var(--dp-ink-muted)" }}
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      let next = e.target.value;
                      if (
                        next === "/" &&
                        Date.now() - ignoreNextSlashAtRef.current < 150
                      ) {
                        next = "";
                      }
                      setSearchQuery(next);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape" && searchQuery) {
                        e.preventDefault();
                        setSearchQuery("");
                      }
                    }}
                    aria-label={
                      locale === "pa"
                        ? "ਵਿਸ਼ੇ, ਰਚਨਾਕਾਰ, ਸਥਾਨ ਜਾਂ ਸਮੇਂ ਨਾਲ ਖੋਜੋ"
                        : "Search by subject, creator, location, or historical period"
                    }
                    placeholder={
                      locale === "pa"
                        ? "ਵਿਸ਼ਾ, ਰਚਨਾਕਾਰ, ਸਥਾਨ ਜਾਂ ਸਦੀ ਖੋਜੋ…"
                        : "Search subject, creator, location or era…"
                    }
                    style={{
                      backgroundColor: "var(--dp-surface)",
                      borderColor: "var(--dp-border-strong)",
                      color: "var(--dp-ink)",
                    }}
                    className={`discover-focus-ring min-h-[44px] w-full rounded-full border pl-10 pr-12 py-2 text-sm ${gurmukhiClass}`}
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label={locale === "pa" ? "ਖੋਜ ਸਾਫ਼ ਕਰੋ" : "Clear search"}
                      style={{ color: "var(--dp-ink-muted)" }}
                      className="discover-focus-ring absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : (
                    <kbd
                      aria-hidden="true"
                      className="si-search-kbd hidden sm:inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold absolute right-3 top-1/2 -translate-y-1/2"
                    >
                      /
                    </kbd>
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span
                    style={{ color: "var(--dp-ink-muted)" }}
                    className={`font-medium ${gurmukhiClass}`}
                  >
                    {locale === "pa"
                      ? `${catalog.length} ਵਿੱਚੋਂ ${filteredArtworks.length} ਕਲਾਕ੍ਰਿਤੀਆਂ`
                      : `Showing ${filteredArtworks.length} of ${catalog.length} works`}
                  </span>

                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setActiveTopic("all");
                      }}
                      style={{
                        backgroundColor: "var(--dp-surface)",
                        borderColor: "var(--dp-border-strong)",
                        color: "var(--dp-ink)",
                      }}
                      className={`discover-focus-ring inline-flex min-h-[32px] items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold ${gurmukhiClass}`}
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                      <span>{locale === "pa" ? "ਸਭ ਹਟਾਓ" : "Reset"}</span>
                    </button>
                  )}
                </div>
              </div>

              <div
                role="tablist"
                aria-label={locale === "pa" ? "ਕਲਾ ਵਿਸ਼ੇ" : "Populated art topics"}
                className="flex flex-nowrap items-center gap-2 overflow-x-auto no-scrollbar py-1 -mx-1 px-1 sm:flex-wrap"
              >
                {topicFilters.map((opt) => {
                  const selected = activeTopic === opt.id;
                  const label = locale === "pa" ? opt.labelPa : opt.labelEn;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      data-tone={opt.tone}
                      aria-selected={selected}
                      onClick={() => setActiveTopic(opt.id)}
                      className={`si-topic-chip discover-focus-ring inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs sm:text-[13px] transition ${
                        selected ? "font-semibold shadow-xs" : "font-medium hover:brightness-95"
                      } ${gurmukhiClass}`}
                    >
                      <span>{label}</span>
                      <span
                        style={{
                          backgroundColor: selected
                            ? "var(--si-chip-count-active-bg)"
                            : "var(--si-chip-count-bg)",
                        }}
                        className="inline-flex min-w-[1.2rem] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none"
                      >
                        {opt.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
        </CmsSection>

        {/* Status announcement for assistive tech */}
        <div role="status" aria-live="polite" className="sr-only">
          {statusMessage || ""}
        </div>

        {/* Visible warning when a batch board operation only partially saved/moved */}
        {boardActionNotice && (
          <div
            role="alert"
            style={{
              backgroundColor: "var(--si-marigold-bg)",
              borderColor: "var(--si-marigold-border)",
              color: "var(--si-marigold-fg)",
            }}
            className="mb-4 flex flex-wrap items-start justify-between gap-3 rounded-2xl border p-4 text-xs sm:text-sm font-medium"
          >
            <div className="flex items-start gap-2.5 flex-1 min-w-[220px]">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <p className={`leading-relaxed ${gurmukhiClass}`}>{boardActionNotice}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {pendingRenameRetry && pendingRenameRetry.failedItems.length > 0 && (
                <button
                  type="button"
                  disabled={renameBusy}
                  onClick={() => void handleRetryPendingRename()}
                  style={{
                    backgroundColor: "var(--dp-link)",
                    color: "var(--dp-on-link, #ffffff)",
                  }}
                  className={`discover-focus-ring inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold disabled:opacity-50 ${gurmukhiClass}`}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {renameBusy
                      ? locale === "pa"
                        ? "ਮੁੜ ਕੋਸ਼ਿਸ਼…"
                        : "Retrying…"
                      : locale === "pa"
                        ? `ਬਾਕੀ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ (${pendingRenameRetry.failedItems.length})`
                        : `Retry remaining (${pendingRenameRetry.failedItems.length})`}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setBoardActionNotice(null);
                  setPendingRenameRetry(null);
                }}
                aria-label={locale === "pa" ? "ਚੇਤਾਵਨੀ ਬੰਦ ਕਰੋ" : "Dismiss warning"}
                className="discover-focus-ring rounded-full p-1 shrink-0"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Workspace Error Guard */}
        {savesLoadState === "error" && (
          <div
            role="alert"
            style={{
              backgroundColor: "var(--dp-surface)",
              borderColor: "var(--dp-border-strong)",
            }}
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-xs sm:text-sm"
          >
            <div>
              <p className="font-semibold">
                {savesLoadError ||
                  (locale === "pa"
                    ? "ਤੁਹਾਡੇ ਬੋਰਡ ਲੋਡ ਨਹੀਂ ਹੋ ਸਕੇ।"
                    : "Could not load your saved boards.")}
              </p>
              <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs">
                {locale === "pa"
                  ? "ਸੰਭਾਲਣ ਤੋਂ ਪਹਿਲਾਂ ਦੁਬਾਰਾ ਲੋਡ ਕਰੋ ਤਾਂ ਜੋ ਪੁਰਾਣੇ ਬੋਰਡ ਸੁਰੱਖਿਅਤ ਰਹਿਣ।"
                  : "Saving is paused until your existing boards load cleanly."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void retryLoadSaves()}
              style={{ backgroundColor: "var(--dp-link)", color: "var(--dp-on-link, #ffffff)" }}
              className="discover-focus-ring inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{locale === "pa" ? "ਦੁਬਾਰਾ ਲੋਡ ਕਰੋ" : "Retry loading"}</span>
            </button>
          </div>
        )}

        {/* VIEW 1: Height-Balanced Pinterest-Style Staggered Art Grid */}
        {viewMode === "grid" && (
          <section aria-label={locale === "pa" ? "ਕਲਾ ਗਰਿੱਡ" : "SikhInterest artwork grid"}>
            {filteredArtworks.length === 0 ? (
              <div className="si-empty-card p-8 sm:p-10 text-center max-w-xl mx-auto my-6">
                <h2 className={`font-serif text-2xl font-bold ${gurmukhiClass}`}>
                  {locale === "pa"
                    ? "ਕੋਈ ਮਿਲਦੀ ਕਲਾਕ੍ਰਿਤੀ ਨਹੀਂ ਮਿਲੀ"
                    : "No matching artworks found"}
                </h2>
                <p
                  style={{ color: "var(--dp-ink-muted)" }}
                  className={`mt-2 text-sm ${gurmukhiClass}`}
                >
                  {locale === "pa"
                    ? "ਇਹਨਾਂ ਸਥਾਨਾਂ, ਸਦੀਆਂ ਜਾਂ ਰਚਨਾਕਾਰਾਂ ਨਾਲ ਖੋਜ ਕੇ ਵੇਖੋ:"
                    : "Try one of these searches from the existing heritage catalogue:"}
                </p>

                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {searchSuggestions.slice(0, 6).map((sug) => (
                    <button
                      key={sug.query}
                      type="button"
                      onClick={() => {
                        setActiveTopic("all");
                        setSearchQuery(sug.query);
                      }}
                      style={{
                        backgroundColor: "var(--dp-surface)",
                        borderColor: "var(--dp-border-strong)",
                        color: "var(--dp-ink)",
                      }}
                      className={`discover-focus-ring rounded-full border px-3.5 py-1.5 text-xs font-semibold ${gurmukhiClass}`}
                    >
                      {locale === "pa" ? sug.labelPa : sug.labelEn}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setActiveTopic("all");
                  }}
                  style={{ backgroundColor: "var(--dp-link)", color: "var(--dp-on-link, #ffffff)" }}
                  className={`discover-focus-ring mt-5 inline-flex min-h-[42px] items-center rounded-full px-5 py-2 text-sm font-semibold ${gurmukhiClass}`}
                >
                  {locale === "pa" ? "ਸਭ ਕਲਾ ਵੇਖੋ" : "Show all art"}
                </button>
              </div>
            ) : (
              <div className="flex items-start gap-3 sm:gap-4 lg:gap-5">
                {columns.map((colItems, colIndex) => (
                  <div
                    key={`art-col-${columnCount}-${colIndex}`}
                    className="flex min-w-0 flex-1 flex-col gap-3 sm:gap-4 lg:gap-5"
                  >
                    {colItems.map((item, cardIdx) => {
                      const saved = getSavedItem(item.id);
                      return (
                        <PinCard
                          key={item.id}
                          item={item}
                          locale={locale}
                          savedBoard={saved ? normalizeBoardName(saved.folder) : null}
                          priority={cardIdx === 0 && colIndex < 3}
                          onOpenArtwork={openArtworkDetail}
                          onOpenBoardPicker={(art) => setBoardPickerArtwork(art)}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* VIEW 2: Private Artwork Boards */}
        {viewMode === "boards" && (
          <section aria-label={locale === "pa" ? "ਸੰਭਾਲੇ ਬੋਰਡ" : "Saved artwork boards"}>
            {selectedBoardName ? (
              <div>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => switchViewMode("boards", null)}
                    style={{
                      backgroundColor: "var(--dp-surface)",
                      borderColor: "var(--dp-border-strong)",
                      color: "var(--dp-ink)",
                    }}
                    className={`discover-focus-ring inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs sm:text-sm font-semibold ${gurmukhiClass}`}
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    <span>{locale === "pa" ? "ਸਭ ਬੋਰਡ" : "All boards"}</span>
                  </button>

                  {renamingBoard ? (
                    <div className="flex flex-col items-end gap-2 max-w-full">
                      <form
                        onSubmit={(e) => void handleRenameSubmit(e)}
                        className="flex flex-wrap items-center gap-2"
                      >
                        <input
                          type="text"
                          value={renameDraft}
                          onChange={(e) => {
                            setRenameDraft(e.target.value);
                            setRenameError(null);
                          }}
                          maxLength={50}
                          aria-invalid={Boolean(renameError)}
                          aria-label={
                            locale === "pa" ? "ਬੋਰਡ ਦਾ ਨਵਾਂ ਨਾਂ" : "New board name"
                          }
                          style={{
                            backgroundColor: "var(--dp-surface)",
                            borderColor: "var(--dp-border-strong)",
                            color: "var(--dp-ink)",
                          }}
                          className="discover-focus-ring min-h-[38px] rounded-full border px-3.5 py-1 text-sm"
                        />
                        <button
                          type="submit"
                          disabled={renameBusy || !renameDraft.trim()}
                          style={{
                            backgroundColor: "var(--dp-link)",
                            color: "var(--dp-on-link, #ffffff)",
                          }}
                          className={`discover-focus-ring inline-flex min-h-[38px] items-center gap-1 rounded-full px-3.5 py-1 text-xs font-semibold disabled:opacity-50 ${gurmukhiClass}`}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{locale === "pa" ? "ਸੰਭਾਲੋ" : "Save name"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingBoard(false);
                            setRenameError(null);
                          }}
                          style={{
                            borderColor: "var(--dp-border-strong)",
                            color: "var(--dp-ink)",
                          }}
                          className={`discover-focus-ring inline-flex min-h-[38px] items-center rounded-full border px-3 py-1 text-xs font-semibold ${gurmukhiClass}`}
                        >
                          {locale === "pa" ? "ਰੱਦ ਕਰੋ" : "Cancel"}
                        </button>
                      </form>
                      {renameError && (
                        <div
                          role="alert"
                          style={{
                            backgroundColor: "var(--si-marigold-bg)",
                            borderColor: "var(--si-marigold-border)",
                            color: "var(--si-marigold-fg)",
                          }}
                          className={`flex items-start gap-2 rounded-2xl border px-3.5 py-2 text-xs font-semibold max-w-md ${gurmukhiClass}`}
                        >
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{renameError}</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-serif text-2xl font-bold mr-1">
                        {selectedBoardName}{" "}
                        <span
                          style={{ color: "var(--dp-ink-muted)" }}
                          className="text-sm font-sans font-semibold"
                        >
                          ({activeBoardGroup?.items.length ?? 0})
                        </span>
                      </h2>

                      <button
                        type="button"
                        disabled={savesLoadState !== "ready"}
                        onClick={() => {
                          setAddToBoardName(selectedBoardName);
                          setCreateBoardOpen(true);
                        }}
                        style={{
                          backgroundColor: "var(--dp-link)",
                          color: "var(--dp-on-link, #ffffff)",
                        }}
                        className={`discover-focus-ring inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold disabled:opacity-50 ${gurmukhiClass}`}
                      >
                        <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{locale === "pa" ? "ਕਲਾ ਜੋੜੋ" : "Add art"}</span>
                      </button>

                      {activeBoardGroup && activeBoardGroup.items.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setRenameDraft(selectedBoardName);
                              setRenameError(null);
                              setRenamingBoard(true);
                            }}
                            style={{
                              backgroundColor: "var(--dp-surface)",
                              borderColor: "var(--dp-border-strong)",
                              color: "var(--dp-ink)",
                            }}
                            className={`discover-focus-ring inline-flex min-h-[36px] items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold ${gurmukhiClass}`}
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            <span>{locale === "pa" ? "ਨਾਂ ਬਦਲੋ" : "Rename"}</span>
                          </button>

                          <select
                            aria-label={
                              locale === "pa"
                                ? "ਕਲਾਕ੍ਰਿਤੀਆਂ ਦੀ ਤਰਤੀਬ"
                                : "Sort board artworks"
                            }
                            value={boardItemSortBy}
                            onChange={(e) =>
                              setBoardItemSortBy(e.target.value as BoardItemSortId)
                            }
                            style={{
                              backgroundColor: "var(--dp-surface)",
                              borderColor: "var(--dp-border-strong)",
                              color: "var(--dp-ink)",
                            }}
                            className="discover-focus-ring min-h-[36px] rounded-full border px-3 py-1 text-xs font-semibold"
                          >
                            <option value="recent">
                              {locale === "pa" ? "ਨਵੀਨਤਮ ਪਹਿਲਾਂ" : "Newest saved"}
                            </option>
                            <option value="title">
                              {locale === "pa" ? "ਨਾਮ ਅਨੁਸਾਰ (A–Z)" : "Title (A–Z)"}
                            </option>
                          </select>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {!activeBoardGroup || sortedActiveBoardItems.length === 0 ? (
                  <div className="si-empty-card p-8 text-center max-w-md mx-auto">
                    <p className={`font-semibold ${gurmukhiClass}`}>
                      {locale === "pa"
                        ? "ਇਸ ਬੋਰਡ ਵਿੱਚ ਕੋਈ ਕਲਾਕ੍ਰਿਤੀ ਨਹੀਂ ਹੈ।"
                        : "This board has no saved artworks yet."}
                    </p>
                    <button
                      type="button"
                      onClick={() => switchViewMode("grid", null)}
                      style={{ backgroundColor: "var(--dp-link)", color: "var(--dp-on-link, #ffffff)" }}
                      className={`discover-focus-ring mt-4 inline-flex min-h-[40px] items-center rounded-full px-5 py-2 text-sm font-semibold ${gurmukhiClass}`}
                    >
                      {locale === "pa"
                        ? "ਕਲਾ ਸੰਗ੍ਰਹਿ ਤੇ ਜਾਓ"
                        : "Return to art catalogue"}
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {sortedActiveBoardItems.map((saved) => {
                      const catalogItem = catalogById.get(saved.id);
                      return (
                        <article
                          key={saved.id}
                          style={{
                            backgroundColor: "var(--dp-surface)",
                            borderColor: "var(--dp-border)",
                          }}
                          className="si-pin-card overflow-hidden flex flex-col"
                        >
                          {catalogItem?.imageUrl ? (
                            <button
                              type="button"
                              onClick={(e) =>
                                openArtworkDetail(catalogItem, e.currentTarget)
                              }
                              aria-label={`${locale === "pa" ? "ਕਲਾਕ੍ਰਿਤੀ ਖੋਲ੍ਹੋ" : "Open artwork"} — ${saved.title}`}
                              style={{ backgroundColor: "var(--si-gallery-mat)" }}
                              className="discover-focus-ring block w-full overflow-hidden rounded-t-[19px] p-1.5"
                            >
                              <img
                                src={catalogItem.imageUrl}
                                alt={saved.title}
                                loading="eager"
                                decoding="sync"
                                referrerPolicy="no-referrer"
                                className="block max-h-60 w-full object-contain"
                              />
                            </button>
                          ) : (
                            <div
                              style={{ backgroundColor: "var(--si-sage-bg)" }}
                              className="p-4 text-xs font-semibold"
                            >
                              {locale === "pa"
                                ? "ਪਾਠ ਕਲਾ ਰਿਕਾਰਡ"
                                : "Text artwork record"}
                            </div>
                          )}

                          <div className="p-4 flex flex-1 flex-col justify-between gap-3">
                            <div>
                              <h3
                                className="font-serif text-lg font-bold leading-snug"
                                lang={
                                  saved.id.startsWith("exhibit-") ? "en" : undefined
                                }
                              >
                                {catalogItem ? (
                                  <button
                                    type="button"
                                    onClick={(e) =>
                                      openArtworkDetail(catalogItem, e.currentTarget)
                                    }
                                    className="discover-focus-ring rounded text-left hover:underline"
                                  >
                                    {saved.title}
                                  </button>
                                ) : (
                                  saved.title
                                )}
                              </h3>
                              {saved.subtitle && (
                                <p
                                  style={{ color: "var(--dp-ink-muted)" }}
                                  className="mt-1 text-xs line-clamp-2"
                                >
                                  {saved.subtitle}
                                </p>
                              )}
                            </div>

                            <div
                              style={{ borderColor: "var(--dp-border)" }}
                              className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t"
                            >
                              <button
                                type="button"
                                onClick={() => handleSaveFromSavedRecord(saved)}
                                style={{ color: "var(--dp-link)" }}
                                className={`discover-focus-ring inline-flex items-center gap-1 rounded text-xs font-semibold hover:underline ${gurmukhiClass}`}
                              >
                                {locale === "pa" ? "ਬੋਰਡ ਬਦਲੋ" : "Move board"}
                              </button>

                              <button
                                type="button"
                                onClick={() => void removeSaved(saved.id)}
                                style={{ color: "var(--dp-kirtan-crimson)" }}
                                aria-label={`${locale === "pa" ? "ਹਟਾਓ" : "Remove"} — ${saved.title}`}
                                className={`discover-focus-ring inline-flex items-center gap-1 rounded text-xs font-semibold hover:underline ${gurmukhiClass}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{locale === "pa" ? "ਹਟਾਓ" : "Remove"}</span>
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : allBoards.length === 0 ? (
              <div className="si-empty-card p-8 sm:p-11 text-center max-w-lg mx-auto my-6">
                <h2 className={`font-serif text-2xl font-bold ${gurmukhiClass}`}>
                  {locale === "pa"
                    ? "ਹਾਲੇ ਕੋਈ ਕਲਾ ਬੋਰਡ ਨਹੀਂ ਹੈ"
                    : "No artwork boards yet"}
                </h2>
                <p
                  style={{ color: "var(--dp-ink-muted)" }}
                  className={`mt-2 text-sm leading-relaxed ${gurmukhiClass}`}
                >
                  {locale === "pa"
                    ? "ਇੱਕ ਨਿੱਜੀ ਬੋਰਡ ਬਣਾਓ ਜਾਂ ਕਿਸੇ ਵੀ ਕਲਾਕ੍ਰਿਤੀ ਉੱਤੇ ਸੰਭਾਲੋ ਬਟਨ ਦਬਾ ਕੇ ਸੰਗ੍ਰਹਿ ਸ਼ੁਰੂ ਕਰੋ।"
                    : "Create a private board now, or tap Save on any artwork while exploring the catalogue."}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    disabled={savesLoadState !== "ready"}
                    onClick={() => {
                      setAddToBoardName(null);
                      setCreateBoardOpen(true);
                    }}
                    style={{ backgroundColor: "var(--dp-link)", color: "var(--dp-on-link, #ffffff)" }}
                    className={`discover-focus-ring inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-5 py-2 text-sm font-semibold disabled:opacity-50 ${gurmukhiClass}`}
                  >
                    <FolderPlus className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {locale === "pa"
                        ? "ਪਹਿਲਾ ਬੋਰਡ ਬਣਾਓ"
                        : "Create your first board"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchViewMode("grid", null)}
                    style={{
                      backgroundColor: "var(--dp-surface)",
                      borderColor: "var(--dp-border-strong)",
                      color: "var(--dp-ink)",
                    }}
                    className={`discover-focus-ring inline-flex min-h-[42px] items-center gap-1.5 rounded-full border px-5 py-2 text-sm font-semibold ${gurmukhiClass}`}
                  >
                    <span>
                      {locale === "pa"
                        ? "ਕਲਾ ਸੰਗ੍ਰਹਿ ਵੇਖੋ"
                        : "Explore the catalogue"}
                    </span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                    <div className="relative flex-1 max-w-xs">
                      <Search
                        style={{ color: "var(--dp-ink-muted)" }}
                        className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={boardSearchQuery}
                        onChange={(e) => setBoardSearchQuery(e.target.value)}
                        aria-label={
                          locale === "pa"
                            ? "ਬੋਰਡ ਜਾਂ ਕਲਾਕ੍ਰਿਤੀ ਖੋਜੋ"
                            : "Filter boards"
                        }
                        placeholder={
                          locale === "pa" ? "ਬੋਰਡ ਖੋਜੋ…" : "Filter boards…"
                        }
                        style={{
                          backgroundColor: "var(--dp-surface)",
                          borderColor: "var(--dp-border-strong)",
                          color: "var(--dp-ink)",
                        }}
                        className="discover-focus-ring min-h-[38px] w-full rounded-full border pl-9 pr-3 py-1 text-xs sm:text-sm"
                      />
                    </div>

                    <select
                      aria-label={
                        locale === "pa" ? "ਬੋਰਡਾਂ ਦੀ ਤਰਤੀਬ" : "Sort boards"
                      }
                      value={boardSortBy}
                      onChange={(e) => setBoardSortBy(e.target.value as BoardSortId)}
                      style={{
                        backgroundColor: "var(--dp-surface)",
                        borderColor: "var(--dp-border-strong)",
                        color: "var(--dp-ink)",
                      }}
                      className="discover-focus-ring min-h-[38px] rounded-full border px-3 py-1 text-xs sm:text-sm font-semibold"
                    >
                      <option value="recent">
                        {locale === "pa" ? "ਨਵੀਨਤਮ ਬਦਲਾਅ" : "Recently updated"}
                      </option>
                      <option value="most">
                        {locale === "pa" ? "ਵੱਧ ਕਲਾਕ੍ਰਿਤੀਆਂ" : "Most works"}
                      </option>
                      <option value="alpha">
                        {locale === "pa" ? "ਨਾਮ (A–Z)" : "Name (A–Z)"}
                      </option>
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={savesLoadState !== "ready"}
                    onClick={() => {
                      setAddToBoardName(null);
                      setCreateBoardOpen(true);
                    }}
                    style={{
                      backgroundColor: "var(--dp-link)",
                      color: "var(--dp-on-link, #ffffff)",
                    }}
                    className={`discover-focus-ring inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs sm:text-sm font-semibold disabled:opacity-50 ${gurmukhiClass}`}
                  >
                    <FolderPlus className="h-4 w-4" aria-hidden="true" />
                    <span>{locale === "pa" ? "ਨਵਾਂ ਬੋਰਡ" : "Create board"}</span>
                  </button>
                </div>

                {visibleBoards.length === 0 ? (
                  <p
                    style={{ color: "var(--dp-ink-muted)" }}
                    className={`py-8 text-center text-sm ${gurmukhiClass}`}
                  >
                    {locale === "pa"
                      ? "ਇਸ ਖੋਜ ਨਾਲ ਕੋਈ ਬੋਰਡ ਨਹੀਂ ਮਿਲਿਆ।"
                      : "No boards match your filter."}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {visibleBoards.map((board, boardIdx) => {
                      const [first, second, third] = board.items;
                      const renderTile = (
                        savedEntry: SavedWorkspaceItem | undefined,
                        slotOffset: number,
                        className: string
                      ) => {
                        const art = savedEntry
                          ? catalogById.get(savedEntry.id)
                          : null;
                        if (art?.imageUrl) {
                          return (
                            <div
                              style={{ backgroundColor: "var(--si-gallery-mat)" }}
                              className={`overflow-hidden flex items-center justify-center p-0.5 ${className}`}
                            >
                              <img
                                src={art.imageUrl}
                                alt={savedEntry!.title}
                                loading="eager"
                                decoding="sync"
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-contain"
                              />
                            </div>
                          );
                        }
                        return <BoardFallbackTile slot={boardIdx + slotOffset} />;
                      };

                      return (
                        <button
                          key={board.name}
                          type="button"
                          onClick={() => switchViewMode("boards", board.name)}
                          style={{ color: "var(--dp-ink)" }}
                          className="si-board-card discover-focus-ring group flex flex-col overflow-hidden p-3.5 text-left"
                        >
                          <div className="grid h-44 w-full grid-cols-[1.35fr_1fr] grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-1.5 overflow-hidden rounded-2xl">
                            {renderTile(first, 0, "h-full min-h-0 w-full row-span-2")}
                            {renderTile(second, 1, "h-full min-h-0 w-full")}
                            {renderTile(third, 2, "h-full min-h-0 w-full")}
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2 w-full px-0.5">
                            <div>
                              <h2 className="font-serif text-lg font-bold group-hover:underline">
                                {board.name}
                              </h2>
                              <p
                                style={{ color: "var(--dp-ink-muted)" }}
                                className={`text-xs ${gurmukhiClass}`}
                              >
                                {board.items.length}{" "}
                                {locale === "pa"
                                  ? "ਸੰਭਾਲੀਆਂ ਕਲਾਕ੍ਰਿਤੀਆਂ"
                                  : board.items.length === 1
                                    ? "saved artwork"
                                    : "saved artworks"}
                              </p>
                            </div>
                            <ArrowRight
                              style={{ color: "var(--dp-link)" }}
                              className="h-4 w-4 shrink-0"
                              aria-hidden="true"
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </main>

      <footer
        style={{
          borderColor: "var(--dp-border)",
          color: "var(--dp-ink-muted)",
        }}
        className="border-t py-6 px-4 sm:px-6 lg:px-8 text-xs"
      >
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          <p className={gurmukhiClass}>
            LearnSikhi · SikhInterest
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/privacy" className="discover-focus-ring rounded hover:underline underline-offset-4">
              {locale === "pa" ? "ਪਰਦੇਦਾਰੀ" : "Privacy"}
            </Link>
            <Link
              href="/"
              style={{ color: "var(--dp-link)" }}
              className="discover-focus-ring rounded font-semibold hover:underline underline-offset-4"
            >
              {locale === "pa" ? "ਖੋਜੋ" : "Back to Discover"}
            </Link>
            <Link
              href="/sangat?tab=sikhinterest"
              className="discover-focus-ring rounded hover:underline underline-offset-4"
            >
              {locale === "pa" ? "ਸੰਗਤ" : "Community gallery"}
            </Link>
          </div>
        </div>
      </footer>

      <ArtworkDetailModal
        open={Boolean(requestedArtId)}
        artwork={selectedArtwork}
        requestedMissingId={requestedArtId}
        relatedWorks={relatedWorks}
        locale={locale}
        savedItem={selectedArtwork ? getSavedItem(selectedArtwork.id) : undefined}
        onOpenBoardPicker={(item) => setBoardPickerArtwork(item)}
        onSelectArtwork={(nextArt) => openArtworkDetail(nextArt)}
        onClose={closeArtworkDetail}
      />

      <BoardPickerModal
        artwork={boardPickerArtwork}
        open={Boolean(boardPickerArtwork)}
        locale={locale}
        boards={allBoards}
        currentSavedItem={
          boardPickerArtwork ? getSavedItem(boardPickerArtwork.id) : undefined
        }
        savesLoadState={savesLoadState}
        savesLoadError={savesLoadError}
        capacityMessage={capacityMessage}
        maxSavedItems={maxSavedItems}
        isSignedIn={Boolean(user)}
        onRetryLoad={retryLoadSaves}
        onClearCapacity={clearCapacityNotice}
        onSaveToBoard={saveToFolder}
        onRemove={(id) => removeSaved(id)}
        onClose={() => setBoardPickerArtwork(null)}
      />

      <CreateBoardModal
        open={createBoardOpen}
        locale={locale}
        catalog={catalog}
        savesLoadState={savesLoadState}
        isSignedIn={Boolean(user)}
        presetBoardName={addToBoardName}
        alreadyInBoardIds={addToBoardName ? activeBoardSavedIds : undefined}
        existingBoardNames={allBoards.map((b) => b.name)}
        savedBoardById={savedBoardById}
        allSavedIds={savedIds}
        currentSavedCount={savedItems.length}
        maxSavedItems={maxSavedItems}
        capacityMessage={capacityMessage}
        onClearCapacity={clearCapacityNotice}
        remainingCapacity={remainingCapacity}
        onSaveToBoard={saveToFolder}
        onCreated={(name, partialWarning) => {
          setBoardActionNotice(partialWarning || null);
          setAddToBoardName(null);
          switchViewMode("boards", name);
        }}
        onClose={() => {
          setAddToBoardName(null);
          setCreateBoardOpen(false);
        }}
      />
    </div>
  );
}
