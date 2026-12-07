"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Bookmark, StickyNote, X } from "lucide-react";
import type { ReaderPageDescriptor } from "@/lib/book-reader";

interface ThumbnailSidebarProps {
  open: boolean;
  onClose: () => void;
  pages: ReaderPageDescriptor[];
  totalPages: number;
  currentPage: number;
  printedOffset: number;
  bookmarkedPages: Set<number>;
  annotatedPages: Set<number>;
  onSelectPage: (page: number) => void;
}

function LazyThumbTile({
  pageNumber,
  thumbnailUrl,
  printedLabel,
  active,
  isBookmarked,
  hasNote,
  onSelect,
}: {
  pageNumber: number;
  thumbnailUrl: string | null;
  printedLabel: string | null;
  active: boolean;
  isBookmarked: boolean;
  hasNote: boolean;
  onSelect: () => void;
}) {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const [visible, setVisible] = useState(pageNumber <= 12);

  useEffect(() => {
    const el = btnRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { rootMargin: "320px 0px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (active && btnRef.current) {
      btnRef.current.scrollIntoView({ block: "nearest" });
    }
  }, [active]);

  return (
    <button
      ref={btnRef}
      type="button"
      onClick={onSelect}
      style={{
        backgroundColor: active ? "var(--bg-tertiary)" : "var(--bg-surface)",
        borderColor: active ? "var(--accent-primary)" : "var(--border-subtle)",
        color: "var(--text-primary)",
      }}
      className={`w-full rounded-xl border p-2 text-left transition-colors space-y-1.5 ${
        active ? "ring-1 ring-[var(--accent-primary)]" : "hover:border-[var(--accent-primary)]"
      }`}
    >
      <div
        style={{ backgroundColor: "var(--bg-secondary)" }}
        className="w-full aspect-[3/4] rounded-lg overflow-hidden flex items-center justify-center relative"
      >
        {visible && thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={thumbnailUrl}
            alt={`Leaf ${pageNumber}`}
            loading="lazy"
            className="w-full h-full object-contain"
          />
        ) : (
          <span
            style={{ color: "var(--theme-text-muted)" }}
            className="text-xs font-mono font-bold"
          >
            {pageNumber}
          </span>
        )}
        {(isBookmarked || hasNote) && (
          <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
            {isBookmarked && (
              <span
                title="Bookmarked page"
                style={{
                  backgroundColor: "var(--accent-primary)",
                  color: "var(--cta-text)",
                }}
                className="rounded-full p-1 shadow"
              >
                <Bookmark className="w-2.5 h-2.5" />
              </span>
            )}
            {hasNote && (
              <span
                title="Has private note"
                className="rounded-full bg-emerald-600 text-white p-1 shadow"
              >
                <StickyNote className="w-2.5 h-2.5" />
              </span>
            )}
          </div>
        )}
      </div>
      <div className="flex items-center justify-between gap-1 text-[11px] font-semibold">
        <span>Leaf {pageNumber}</span>
        {printedLabel && (
          <span style={{ color: "var(--accent-text)" }} className="text-[10px]">
            p. {printedLabel}
          </span>
        )}
      </div>
    </button>
  );
}

export function ThumbnailSidebar({
  open,
  onClose,
  pages,
  totalPages,
  currentPage,
  printedOffset,
  bookmarkedPages,
  annotatedPages,
  onSelectPage,
}: ThumbnailSidebarProps) {
  const [filterMode, setFilterMode] = useState<"all" | "marked">("all");
  const [windowOffset, setWindowOffset] = useState(0);
  const WINDOW_SIZE = 120;

  useEffect(() => {
    const nextStart = Math.floor((Math.max(1, currentPage) - 1) / WINDOW_SIZE) * WINDOW_SIZE;
    setWindowOffset(nextStart);
  }, [currentPage]);

  const items = useMemo(() => {
    const count = pages.length > 0 ? pages.length : totalPages;
    const list: Array<{
      pageNumber: number;
      thumbnailUrl: string | null;
      printedLabel: string | null;
      isBookmarked: boolean;
      hasNote: boolean;
    }> = [];

    for (let i = 1; i <= count; i += 1) {
      const desc = pages[i - 1];
      const computedPrinted =
        desc?.printedPageLabel ||
        (printedOffset !== 0 && i - printedOffset > 0
          ? String(i - printedOffset)
          : null);
      const isBookmarked = bookmarkedPages.has(i);
      const hasNote = annotatedPages.has(i);
      if (filterMode === "marked" && !isBookmarked && !hasNote) continue;
      list.push({
        pageNumber: i,
        thumbnailUrl: desc?.thumbnailUrl || null,
        printedLabel: computedPrinted,
        isBookmarked,
        hasNote,
      });
    }
    return list;
  }, [pages, totalPages, printedOffset, bookmarkedPages, annotatedPages, filterMode]);

  const visibleItems = useMemo(() => {
    if (filterMode === "marked" || items.length <= WINDOW_SIZE) return items;
    const safeStart = Math.max(0, Math.min(items.length - WINDOW_SIZE, windowOffset));
    return items.slice(safeStart, safeStart + WINDOW_SIZE);
  }, [items, filterMode, windowOffset]);

  if (!open) return null;

  return (
    <aside
      aria-label="Page thumbnails"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-primary)",
      }}
      className="fixed inset-y-12 left-0 z-30 w-60 sm:static sm:z-auto sm:w-56 lg:w-60 shrink-0 border-r flex flex-col min-h-0 shadow-xl sm:shadow-none"
    >
      <div
        style={{ borderColor: "var(--border-subtle)" }}
        className="shrink-0 px-3 py-2.5 border-b flex items-center justify-between gap-2"
      >
        <div className="flex items-center gap-1 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setFilterMode("all")}
            style={
              filterMode === "all"
                ? {
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                  }
                : {
                    backgroundColor: "var(--bg-tertiary)",
                    color: "var(--text-primary)",
                  }
            }
            className="rounded-lg px-2 py-1"
          >
            All ({pages.length || totalPages})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("marked")}
            style={
              filterMode === "marked"
                ? {
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                  }
                : {
                    backgroundColor: "var(--bg-tertiary)",
                    color: "var(--text-primary)",
                  }
            }
            className="rounded-lg px-2 py-1"
          >
            Marked
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close thumbnails"
          className="rounded-lg p-1 hover:opacity-80"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2.5">
        {filterMode === "all" && items.length > WINDOW_SIZE && windowOffset > 0 && (
          <button
            type="button"
            onClick={() => setWindowOffset((o) => Math.max(0, o - WINDOW_SIZE))}
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
            }}
            className="w-full rounded-lg border py-1.5 text-[11px] font-bold hover:border-[var(--accent-primary)]"
          >
            ↑ Previous {WINDOW_SIZE} leaves
          </button>
        )}

        {visibleItems.length === 0 ? (
          <p
            style={{ color: "var(--theme-text-muted)" }}
            className="text-xs text-center py-8 px-2"
          >
            No bookmarked or annotated pages yet.
          </p>
        ) : (
          visibleItems.map((item) => (
            <LazyThumbTile
              key={item.pageNumber}
              pageNumber={item.pageNumber}
              thumbnailUrl={item.thumbnailUrl}
              printedLabel={item.printedLabel}
              active={item.pageNumber === currentPage}
              isBookmarked={item.isBookmarked}
              hasNote={item.hasNote}
              onSelect={() => {
                onSelectPage(item.pageNumber);
                if (typeof window !== "undefined" && window.innerWidth < 640) {
                  onClose();
                }
              }}
            />
          ))
        )}

        {filterMode === "all" &&
          items.length > WINDOW_SIZE &&
          windowOffset + WINDOW_SIZE < items.length && (
            <button
              type="button"
              onClick={() =>
                setWindowOffset((o) =>
                  Math.min(items.length - WINDOW_SIZE, o + WINDOW_SIZE)
                )
              }
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="w-full rounded-lg border py-1.5 text-[11px] font-bold hover:border-[var(--accent-primary)]"
            >
              ↓ Next {WINDOW_SIZE} leaves
            </button>
          )}
      </div>
    </aside>
  );
}
