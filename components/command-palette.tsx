"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { discoveryHref } from "@/lib/discovery-links";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Compass,
  FileText,
  History,
  Loader2,
  MessageSquare,
  Music2,
  ScrollText,
  Search,
  UserCheck,
  X,
} from "lucide-react";
import { ModalPortal } from "@/components/ui/modal-portal";
import { useAuth } from "@/components/auth-provider";
import { useLocale } from "@/components/locale-provider";
import {
  SEARCH_CATEGORY_LABELS,
  SEARCH_SUGGESTIONS,
  buildStaticUniversalSearchIndex,
  detectAngNavigation,
  scoreSearchMatch,
  splitHighlightSegments,
  type SourceFilterType,
  type UniversalSearchCategory,
  type UniversalSearchItem,
} from "@/lib/universal-search";

type SearchFilterTab = "all" | UniversalSearchCategory;

interface CachedPaletteStore {
  dynamicItems: UniversalSearchItem[];
  kirtanTracks: { id: string; title: string; ragi: string }[];
}

let inFlightSearchFetch: Promise<CachedPaletteStore> | null = null;

async function loadDynamicSearchStore(): Promise<CachedPaletteStore> {
  if (inFlightSearchFetch) return inFlightSearchFetch;

  inFlightSearchFetch = (async () => {
    try {
      const [searchRes, kirtanRes] = await Promise.all([
        fetch("/api/search", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch("/api/kirtan-list", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);

      const next: CachedPaletteStore = {
        dynamicItems:
          searchRes?.ok && Array.isArray(searchRes.items)
            ? (searchRes.items as UniversalSearchItem[])
            : [],
        kirtanTracks:
          kirtanRes?.ok && Array.isArray(kirtanRes.tracks)
            ? (kirtanRes.tracks as { id: string; title: string; ragi: string }[])
            : [],
      };
      return next;
    } finally {
      inFlightSearchFetch = null;
    }
  })();

  return inFlightSearchFetch;
}

function HighlightText({ text, query }: { text: string; query: string }) {
  const segments = splitHighlightSegments(text, query);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.match ? (
          <mark
            key={idx}
            className="rounded px-0.5 bg-amber-400/30 text-inherit font-bold"
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        )
      )}
    </>
  );
}

export function CommandPalette({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const { locale, t } = useLocale();
  const prefersReducedMotion = useReducedMotion();

  const [queryText, setQueryText] = useState("");
  const [activeTab, setActiveTab] = useState<SearchFilterTab>("all");
  const [sourceFilter, setSourceFilter] = useState<SourceFilterType>("all");
  const [authorFilter, setAuthorFilter] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(false);

  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [pauseRecentHistory, setPauseRecentHistory] = useState(false);

  const [store, setStore] = useState<CachedPaletteStore>(() => ({
    dynamicItems: [],
    kirtanTracks: [],
  }));

  const inputRef = useRef<HTMLInputElement | null>(null);
  const recentStorageKey = user?.id
    ? `learnsikhi_recent_searches_${user.id}`
    : "learnsikhi_recent_searches_guest";
  const pauseStorageKey = user?.id
    ? `learnsikhi_pause_search_${user.id}`
    : "learnsikhi_pause_search_guest";

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const paused = window.localStorage.getItem(pauseStorageKey) === "1";
      setPauseRecentHistory(paused);
      const raw = window.localStorage.getItem(recentStorageKey);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      setRecentSearches(
        Array.isArray(parsed)
          ? parsed.map((s) => String(s)).filter(Boolean).slice(0, 6)
          : []
      );
    } catch {
      setRecentSearches([]);
    }
  }, [recentStorageKey, pauseStorageKey, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setQueryText("");
    setSelectedIndex(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 30);

    let requestId = 0;
    const refresh = () => {
      const id = ++requestId;
      setStore({ dynamicItems: [], kirtanTracks: [] });
      setLoading(true);
      void loadDynamicSearchStore()
        .then((next) => {
          if (requestId === id) setStore(next);
        })
        .finally(() => {
          if (requestId === id) setLoading(false);
        });
    };
    const onCatalogUpdate = () => {
      if (inFlightSearchFetch) {
        const id = ++requestId;
        setStore({ dynamicItems: [], kirtanTracks: [] });
        void inFlightSearchFetch.finally(() => { if (requestId === id) refresh(); });
      } else {
        refresh();
      }
    };
    refresh();
    window.addEventListener("learnsikhi-kirtan-catalog-updated", onCatalogUpdate);
    window.addEventListener("focus", onCatalogUpdate);

    return () => {
      requestId++;
      window.clearTimeout(t);
      window.removeEventListener("learnsikhi-kirtan-catalog-updated", onCatalogUpdate);
      window.removeEventListener("focus", onCatalogUpdate);
    };
  }, [isOpen]);

  const staticItems = useMemo<UniversalSearchItem[]>(() => {
    const items = buildStaticUniversalSearchIndex();
    const pages: UniversalSearchItem[] = [
      { id: "page-home", title: "Discover", subtitle: "LearnSikhi", href: "/", keywords: "home", category: "pages" },
      { id: "page-sikhinterest", title: "SikhInterest", subtitle: "Art & Heritage", href: "/sangat?tab=sikhinterest", category: "pages" },
      { id: "page-sikhstacks", title: "SikhStacks", subtitle: "Publications", href: "/publications", category: "pages" },
      { id: "page-dictionary", title: "Sikh Dictionary", subtitle: "Gurbani vocabulary", href: "/dictionary", keywords: "glossary", category: "pages" },
    ];
    return [...pages, ...items.filter(item =>
      !pages.some(page => page.href === item.href) && !item.id.startsWith("art-")
    )];
  }, []);

  const allItems = useMemo<UniversalSearchItem[]>(() => {
    const driveTracks: UniversalSearchItem[] = store.kirtanTracks.map((tr) => ({
      id: `drive-${tr.id}`,
      category: "kirtan",
      title: tr.title,
      author: tr.ragi,
      subtitle: `Puratan Kirtan Recording · ${tr.ragi}`,
      href: "/granths#granths-playlist-canvas",
      sourceType: "primary",
      keywords: `kirtan recording ${tr.ragi}`,
      badge: "Kirtan Audio",
    }));

    const seenTitleHrefs = new Set<string>();
    const combined: UniversalSearchItem[] = [];
    for (const item of [...store.dynamicItems, ...driveTracks, ...staticItems]) {
      const sig = `${item.title.toLowerCase()}::${item.href}`;
      if (seenTitleHrefs.has(sig)) continue;
      seenTitleHrefs.add(sig);
      combined.push(item);
    }
    return combined;
  }, [store, staticItems]);

  const availableAuthors = useMemo(() => {
    const set = new Set<string>();
    for (const item of allItems) {
      if (item.author && item.author.trim()) {
        set.add(item.author.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b)).slice(0, 40);
  }, [allItems]);

  const results = useMemo(() => {
    const angHits = detectAngNavigation(queryText);
    const q = queryText.trim();

    const filteredPool = allItems.filter((item) => {
      if (activeTab !== "all" && item.category !== activeTab) return false;
      if (sourceFilter !== "all" && item.sourceType !== sourceFilter) return false;
      if (
        authorFilter &&
        !(item.author || "").toLowerCase().includes(authorFilter.toLowerCase())
      ) {
        return false;
      }
      return true;
    });

    if (!q && !authorFilter && sourceFilter === "all") {
      const picks: UniversalSearchItem[] = [];
      if (activeTab === "all") {
        for (const cat of [
          "pages",
          "gurbani",
          "history",
          "research",
          "kirtan",
          "qna",
          "news",
          "researchers",
        ] as const) {
          picks.push(...filteredPool.filter((i) => i.category === cat).slice(0, 3));
        }
        return picks;
      }
      return filteredPool.slice(0, 18);
    }

    const scored = filteredPool
      .map((item) => ({ item, score: scoreSearchMatch(item, q) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 28)
      .map((entry) => entry.item);

    return activeTab === "all" && sourceFilter === "all" && !authorFilter
      ? [...angHits, ...scored]
      : scored;
  }, [allItems, activeTab, sourceFilter, authorFilter, queryText]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [queryText, activeTab, sourceFilter, authorFilter]);

  const saveRecentSearchTerm = (term: string) => {
    if (pauseRecentHistory || !term.trim() || typeof window === "undefined") return;
    const clean = term.trim().slice(0, 80);
    const next = [clean, ...recentSearches.filter((r) => r !== clean)].slice(0, 6);
    setRecentSearches(next);
    try {
      window.localStorage.setItem(recentStorageKey, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(recentStorageKey);
      } catch {
        // ignore
      }
    }
  };

  const togglePauseHistory = () => {
    const next = !pauseRecentHistory;
    setPauseRecentHistory(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(pauseStorageKey, next ? "1" : "0");
      } catch {
        // ignore
      }
    }
  };

  const activateItem = (item: UniversalSearchItem) => {
    if (queryText.trim()) saveRecentSearchTerm(queryText);
    onClose();
    if (item.href) {
      router.push(discoveryHref(item.href));
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          results.length === 0 ? 0 : (prev + 1) % results.length
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          results.length === 0
            ? 0
            : (prev - 1 + results.length) % results.length
        );
      } else if (e.key === "Enter" && results[selectedIndex]) {
        e.preventDefault();
        activateItem(results[selectedIndex]);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  });

  const renderIcon = (cat: UniversalSearchCategory) => {
    if (cat === "pages") return <Compass className="h-4 w-4 text-amber-400" />;
    if (cat === "gurbani") return <ScrollText className="h-4 w-4 text-gold" />;
    if (cat === "history") return <BookOpen className="h-4 w-4 text-amber-500" />;
    if (cat === "research") return <FileText className="h-4 w-4 text-gold" />;
    if (cat === "kirtan") return <Music2 className="h-4 w-4 text-emerald-400" />;
    if (cat === "qna") return <MessageSquare className="h-4 w-4 text-purple-400" />;
    if (cat === "researchers") return <UserCheck className="h-4 w-4 text-teal-400" />;
    return <Calendar className="h-4 w-4 text-sky-400" />;
  };

  return (
    <ModalPortal lockScroll={isOpen}>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="command-palette-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Universal LearnSikhi Search"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.08 : 0.16 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) onClose();
            }}
            className="fixed inset-0 z-[200] h-[100dvh] w-full flex items-stretch md:items-start justify-center bg-black/80 p-0 md:p-4 md:pt-[7vh] backdrop-blur-md"
          >
            <motion.div
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: -12, scale: 0.98 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: -8, scale: 0.98 }
              }
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              style={{
                backgroundColor: "var(--card-bg)",
                borderColor: "var(--brand-pill-border, var(--card-border))",
                color: "var(--theme-text-primary)",
              }}
              className="w-full max-w-[100vw] h-[100dvh] md:h-auto md:max-h-[85dvh] md:max-w-3xl overflow-hidden rounded-none md:rounded-2xl border-0 md:border shadow-2xl flex flex-col pb-[env(safe-area-inset-bottom)]"
            >
              {/* Search Bar */}
              <div
                style={{ borderColor: "var(--card-border)" }}
                className="flex items-center gap-3 border-b px-4 py-3 shrink-0"
              >
                <Search className="h-4 w-4 text-gold shrink-0" />
                <input
                  ref={inputRef}
                  type="text"
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  placeholder={t("search.placeholder")}
                  style={{ color: "var(--theme-text-primary)" }}
                  className="w-full min-w-0 bg-transparent text-sm sm:text-base focus:outline-none border-0"
                />
                {loading && (
                  <Loader2 className="h-4 w-4 animate-spin text-gold shrink-0" />
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close search"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--card-border)",
                  }}
                  className="inline-flex h-10 w-10 md:h-8 md:w-8 shrink-0 items-center justify-center rounded-lg border hover:border-gold"
                >
                  <X className="h-4 w-4 md:h-3.5 md:w-3.5" />
                </button>
              </div>

              {/* Category Tabs */}
              <div
                style={{
                  borderColor: "var(--card-border)",
                  backgroundColor: "var(--bg-tertiary)",
                }}
                className="flex flex-wrap items-center gap-1.5 border-b px-3.5 py-2 shrink-0"
              >
                {(
                  Object.entries(SEARCH_CATEGORY_LABELS) as [
                    SearchFilterTab,
                    string,
                  ][]
                ).map(([id, label]) => {
                  const active = activeTab === id;
                  const localizedTabMap: Record<string, string> = {
                    all: t("search.all"),
                    gurbani: t("search.gurbani"),
                    foundations: t("search.foundations"),
                    history: t("search.history"),
                    granths: t("search.granths"),
                    publications: t("search.publications"),
                    collections: t("search.collections"),
                    kirtan: t("search.kirtan"),
                    qna: t("search.qna"),
                    news: t("nav.news"),
                    research: t("nav.research_studio"),
                    researchers: "ਖੋਜਕਰਤਾ",
                    pages: t("search.pages"),
                  };
                  const localizedTabLabel =
                    locale === "pa" ? localizedTabMap[id] || label : label;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActiveTab(id)}
                      style={
                        active
                          ? {
                              backgroundColor: "var(--accent-primary)",
                              color: "var(--cta-text)",
                              borderColor: "transparent",
                            }
                          : {
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--card-border)",
                              color: "var(--theme-text-muted)",
                            }
                      }
                      className="shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-bold transition-colors hover:text-[var(--theme-text-primary)]"
                    >
                      {localizedTabLabel}
                    </button>
                  );
                })}
              </div>

              {/* Source & Author Facet Strip */}
              <div
                style={{ borderColor: "var(--card-border)" }}
                className="flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-1.5 text-[11px] shrink-0"
              >
                <div className="flex items-center gap-1.5">
                  <span className="opacity-70 font-semibold">Source:</span>
                  {(["all", "primary", "secondary"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSourceFilter(st)}
                      className={`rounded-md px-2 py-0.5 font-bold capitalize ${
                        sourceFilter === st
                          ? "bg-amber-400/25 text-gold"
                          : "opacity-70 hover:opacity-100"
                      }`}
                    >
                      {st === "all" ? t("search.filter_source_all") : `${st}`}
                    </button>
                  ))}
                </div>

                <select
                  aria-label="Filter by author or contributor"
                  value={authorFilter}
                  onChange={(e) => setAuthorFilter(e.target.value)}
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--card-border)",
                  }}
                  className="max-w-[180px] rounded-md border px-2 py-0.5 text-[11px]"
                >
                  <option value="">All Authors / Scholars</option>
                  {availableAuthors.map((auth) => (
                    <option key={auth} value={auth}>
                      {auth}
                    </option>
                  ))}
                </select>
              </div>

              {/* Search Suggestions & Recent Searches */}
              {!queryText.trim() && (
                <div
                  style={{ borderColor: "var(--card-border)" }}
                  className="border-b px-3.5 py-2 space-y-1.5 text-[11px] shrink-0"
                >
                  {recentSearches.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <History className="w-3 h-3 opacity-60" />
                        {recentSearches.map((term) => (
                          <button
                            key={term}
                            type="button"
                            onClick={() => setQueryText(term)}
                            style={{
                              backgroundColor: "var(--bg-tertiary)",
                              borderColor: "var(--card-border)",
                            }}
                            className="rounded-md border px-2 py-0.5 font-semibold hover:border-gold"
                          >
                            {term}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={clearRecentSearches}
                        className="text-[10px] opacity-70 hover:opacity-100 underline"
                      >
                        Clear Recent
                      </button>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="opacity-65 font-semibold">Try:</span>
                      {SEARCH_SUGGESTIONS.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setQueryText(s)}
                          className="rounded-md border border-[var(--card-border)] px-2 py-0.5 hover:border-gold"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={togglePauseHistory}
                      className="text-[10px] opacity-70 hover:opacity-100"
                    >
                      {pauseRecentHistory ? "Resume History" : "Pause History"}
                    </button>
                  </div>
                </div>
              )}

              {/* Results */}
              <div className="flex-1 md:max-h-[48vh] overflow-y-auto overscroll-contain p-2.5 space-y-1">
                {results.length === 0 ? (
                  <div className="py-10 text-center space-y-1.5">
                    <p className="text-sm font-semibold">No matching results</p>
                    <p
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-xs"
                    >
                      Try searching for Ang 473, Japji Sahib, Mai Bhago, Raag Asa, or Gurmukhi terms.
                    </p>
                  </div>
                ) : (
                  results.map((item, idx) => {
                    const selected = idx === selectedIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={() => activateItem(item)}
                        style={
                          selected
                            ? {
                                backgroundColor: "var(--card-hover)",
                                borderColor: "var(--accent-primary)",
                              }
                            : {
                                backgroundColor: "transparent",
                                borderColor: "transparent",
                              }
                        }
                        className="w-full flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            style={{
                              backgroundColor: "var(--bg-tertiary)",
                              borderColor: "var(--card-border)",
                            }}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
                          >
                            {renderIcon(item.category)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-sm font-semibold truncate">
                                <HighlightText text={item.title} query={queryText} />
                              </p>
                              {item.badge && (
                                <span className="rounded px-1.5 py-0.5 text-[10px] font-bold bg-amber-400/15 text-gold">
                                  {item.badge}
                                </span>
                              )}
                            </div>
                            {item.gurmukhi && (
                              <p lang="pa" className="font-gurmukhi text-xs text-gold truncate">
                                <HighlightText text={item.gurmukhi} query={queryText} />
                              </p>
                            )}
                            <p
                              style={{ color: "var(--theme-text-muted)" }}
                              className="text-xs truncate"
                            >
                              <HighlightText text={item.subtitle} query={queryText} />
                            </p>
                          </div>
                        </div>
                        <ArrowRight
                          style={{ color: "var(--theme-text-muted)" }}
                          className="h-3.5 w-3.5 shrink-0"
                        />
                      </button>
                    );
                  })
                )}
              </div>

              {/* Footer Shortcuts */}
              <div
                style={{
                  borderColor: "var(--card-border)",
                  backgroundColor: "var(--bg-tertiary)",
                  color: "var(--theme-text-muted)",
                }}
                className="flex items-center justify-between border-t px-4 py-2 text-[11px] shrink-0"
              >
                <span>↑↓ navigate · ↵ open · Esc close</span>
                <span className="font-semibold text-gold">Ctrl + K</span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}
