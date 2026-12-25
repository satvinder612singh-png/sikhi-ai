"use client";

import { CmsSection } from "@/components/cms/editable-text";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { discoveryHref } from "@/lib/discovery-links";
import {
  AlertCircle,
  ArrowRight,
  Bookmark,
  ExternalLink,
  RotateCcw,
  X,
} from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { KhojiPanel } from "./khoji-panel";
import { useAuth } from "@/components/auth-provider";
import { DiscoverHeader } from "@/components/discover/discover-header";
import { renderDiscoverCard } from "@/components/discover/discover-cards";
import { useDiscoverSaves } from "@/components/discover/use-discover-saves";
import { DiscoveryDialogPortal } from "@/components/discover/use-dialog-focus";
import {
  arrangeMasonryColumns,
  buildDiscoverFeed,
  getAvailableFilters,
  type DiscoverArtworkItem,
  type DiscoverFilterId,
  type DiscoverKirtanItem,
  type PlayableKirtanEntry,
  type SourceLoadStatus,
} from "@/lib/discover-feed";
import type { ArticleRecord } from "@/lib/articles-store";
import type { SangatQuestionRecord } from "@/app/api/qna/route";
import type { SikhInterestPostRecord } from "@/app/api/sikhinterest/route";
import type { StudyCircleDirectorySummary } from "@/lib/study-circles";
import type { LearningItem } from "@/lib/learning-content";
import "@/app/discover.css";

function useResponsiveColumnCount(): 1 | 2 | 4 {
  const [cols, setCols] = useState<1 | 2 | 4>(4);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const compute = () => {
      const w = window.innerWidth;
      if (w < 768) return 1;
      if (w < 1280) return 2;
      return 4;
    };
    const update = () => setCols(compute());
    update();
    window.addEventListener("resize", update, { passive: true });
    return () => window.removeEventListener("resize", update);
  }, []);

  return cols;
}

const NO_TRACKS: PlayableKirtanEntry[] = [];

export function DiscoverFeed({
  initialPlayableKirtan = NO_TRACKS,
}: {
  /** Tests can explicitly supply audio fixtures. The homepage has no tracks. */
  initialPlayableKirtan?: PlayableKirtanEntry[];
}) {
  const { locale } = useLocale();
  const { user } = useAuth();
  const [savedDrawerOpen, setSavedDrawerOpen] = useState(false);
  useEffect(() => {
    if (window.location.hash === "#saved") {
      setSavedDrawerOpen(true);
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
  }, []);

  const {
    savedItems,
    isSaved,
    toggleSave,
    loadState: savesLoadState,
    loadError: savesLoadError,
    retryLoad: retryLoadSaves,
    statusMessage,
    capacityMessage,
    clearCapacityNotice,
    maxSavedItems,
  } = useDiscoverSaves(() => setSavedDrawerOpen(true));

  const columnCount = useResponsiveColumnCount();

  const [activeFilter, setActiveFilter] = useState<DiscoverFilterId>("all");
  const [articles, setArticles] = useState<ArticleRecord[]>([]);
  const [articlesStatus, setArticlesStatus] = useState<SourceLoadStatus>("loading");
  const [questions, setQuestions] = useState<SangatQuestionRecord[]>([]);
  const [questionsStatus, setQuestionsStatus] = useState<SourceLoadStatus>("loading");
  const [sikhInterestPosts, setSikhInterestPosts] = useState<SikhInterestPostRecord[]>([]);
  const [studyCircles, setStudyCircles] = useState<StudyCircleDirectorySummary[]>([]);
  const [learningItems, setLearningItems] = useState<Partial<LearningItem>[]>([]);
  const [reloadTick, setReloadTick] = useState(0);

  const [inspectedArtwork, setInspectedArtwork] = useState<DiscoverArtworkItem | null>(
    null
  );
  const [modalImageUnavailable, setModalImageUnavailable] = useState(false);
  const artworkPanelRef = useRef<HTMLDivElement>(null);
  const artworkCloseBtnRef = useRef<HTMLButtonElement>(null);
  const savedPanelRef = useRef<HTMLDivElement>(null);
  const savedCloseBtnRef = useRef<HTMLButtonElement>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [activePlayingTrackId, setActivePlayingTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    setModalImageUnavailable(false);
  }, [inspectedArtwork]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const handleTogglePlayKirtan = useCallback(
    (kirtan: DiscoverKirtanItem) => {
      const { track } = kirtan;
      if (!track.audioUrl) return;

      if (activePlayingTrackId === track.id && audioRef.current) {
        if (audioRef.current.paused) {
          void audioRef.current.play().catch(() => setIsPlaying(false));
        } else {
          audioRef.current.pause();
        }
        return;
      }

      if (audioRef.current) {
        audioRef.current.pause();
      }
      const nextAudio = new Audio(track.audioUrl);
      nextAudio.onplay = () => setIsPlaying(true);
      nextAudio.onpause = () => setIsPlaying(false);
      nextAudio.onended = () => setIsPlaying(false);
      nextAudio.onerror = () => setIsPlaying(false);
      audioRef.current = nextAudio;
      setActivePlayingTrackId(track.id);
      void nextAudio.play().catch(() => setIsPlaying(false));
    },
    [activePlayingTrackId]
  );

  const handleToggleSaveFromCard = useCallback(
    (saveInput: Parameters<typeof toggleSave>[0]) => {
      if (savesLoadState === "error") {
        setSavedDrawerOpen(true);
        return;
      }
      void toggleSave(saveInput);
    },
    [savesLoadState, toggleSave]
  );

  // Fetch strictly public community & educational data (Kirtan audio providers remain isolated)
  useEffect(() => {
    let active = true;
    setArticlesStatus("loading");
    setQuestionsStatus("loading");

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    const fetchJsonWithStatus = async (url: string) => {
      try {
        const res = await fetch(url, { cache: "no-store", signal: controller.signal });
        if (!res.ok) return { ok: false as const, data: null };
        const data = await res.json().catch(() => null);
        return { ok: true as const, data };
      } catch {
        return { ok: false as const, data: null };
      }
    };

    Promise.all([
      fetchJsonWithStatus("/api/articles?status=published&limit=12"),
      fetchJsonWithStatus("/api/qna?limit=12"),
      fetchJsonWithStatus("/api/sikhinterest?limit=12"),
      fetchJsonWithStatus("/api/study-circles?limit=8"),
      fetchJsonWithStatus("/api/learning"),
    ]).then(([artRes, qnaRes, siRes, circleRes, learnRes]) => {
      window.clearTimeout(timeout);
      if (!active) return;

      if (artRes.ok && Array.isArray(artRes.data?.articles)) {
        setArticles(artRes.data.articles);
        setArticlesStatus("ready");
      } else {
        setArticles([]);
        setArticlesStatus("error");
      }

      if (qnaRes.ok && Array.isArray(qnaRes.data?.questions)) {
        setQuestions(qnaRes.data.questions);
        setQuestionsStatus("ready");
      } else {
        setQuestions([]);
        setQuestionsStatus("error");
      }

      if (siRes.ok && Array.isArray(siRes.data?.posts)) {
        setSikhInterestPosts(siRes.data.posts);
      }
      if (circleRes.ok && Array.isArray(circleRes.data?.circles)) {
        setStudyCircles(circleRes.data.circles);
      }
      if (learnRes.ok && Array.isArray(learnRes.data?.items)) {
        setLearningItems(learnRes.data.items);
      }
    });

    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [reloadTick]);

  const handleRetryFeed = useCallback(() => {
    setReloadTick((n) => n + 1);
  }, []);

  const feedItems = useMemo(
    () =>
      buildDiscoverFeed({
        articles,
        articlesStatus,
        questions,
        questionsStatus,
        sikhInterestPosts,
        studyCircles,
        learningItems,
        playableKirtanTracks: initialPlayableKirtan,
      }),
    [
      articles,
      articlesStatus,
      initialPlayableKirtan,
      learningItems,
      questions,
      questionsStatus,
      sikhInterestPosts,
      studyCircles,
    ]
  );

  const availableFilters = useMemo(() => getAvailableFilters(feedItems), [feedItems]);

  useEffect(() => {
    if (!availableFilters.some((f) => f.id === activeFilter)) {
      setActiveFilter("all");
    }
  }, [activeFilter, availableFilters]);

  const columns = useMemo(
    () => arrangeMasonryColumns(feedItems, columnCount, activeFilter),
    [activeFilter, columnCount, feedItems]
  );

  const closeArtworkModal = useCallback(() => setInspectedArtwork(null), []);
  const closeSavedDrawer = useCallback(() => setSavedDrawerOpen(false), []);

  const gurmukhiClass = locale === "pa" ? "font-gurmukhi" : "";
  const headingText =
    locale === "pa" ? "ਸਿੱਖੀ ਨੂੰ ਇਕੱਠੇ ਖੋਜੋ" : "Explore Sikhi together";

  return (
    <div className="discover-preview-root min-h-screen flex flex-col">
      <DiscoverHeader
        savedCount={savedItems.length}
        onOpenSaved={() => setSavedDrawerOpen(true)}
      />

      <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pt-5 pb-20 sm:px-6 sm:pt-6 lg:px-8">
        {/* Compact Heading Band */}
        <CmsSection sectionKey="home.discover.heading" label="Heading and links" defaultOrder={0}>
        <section aria-labelledby="discover-heading" className="mb-4 sm:mb-5">
          <h1
            id="discover-heading"
            className={`font-serif text-[1.9rem] sm:text-[2.7rem] font-bold tracking-[-0.025em] leading-[1.08] ${gurmukhiClass}`}
          >
            <span>{headingText}</span>
            <svg
              width="66"
              height="18"
              viewBox="0 0 66 18"
              fill="none"
              aria-hidden="true"
              className="ml-2.5 inline-block h-[14px] w-[46px] sm:h-[18px] sm:w-[66px] align-middle"
            >
              <path
                d="M2 13 C18 4, 34 15, 50 7 C55 4.5, 60 3, 64 3.5"
                stroke="#F59E0B"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
          </h1>

          {/* Keep discovery destinations visible without crowding the topic filters. */}
          <div className="mt-3 sm:mt-4 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <div
              role="tablist"
              aria-label={locale === "pa" ? "ਵਿਸ਼ਾ ਫਿਲਟਰ" : "Discover topic filters"}
              className="flex flex-nowrap items-center gap-2 overflow-x-auto no-scrollbar py-2 -mx-4 px-4 sm:mx-0 sm:px-0 sm:py-1 sm:flex-wrap"
            >
              {availableFilters.map((filterOpt) => {
                const selected = activeFilter === filterOpt.id;
                const label = locale === "pa" ? filterOpt.labelPa : filterOpt.labelEn;
                return (
                  <button
                    key={filterOpt.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveFilter(filterOpt.id)}
                    style={{
                      backgroundColor: selected
                        ? "var(--dp-pill-active-bg)"
                        : "var(--dp-surface)",
                      color: selected ? "var(--dp-pill-active-fg)" : "var(--dp-ink)",
                      borderColor: selected
                        ? "var(--dp-pill-active-bg)"
                        : "var(--dp-border)",
                    }}
                    className={`discover-focus-ring inline-flex min-h-[38px] shrink-0 whitespace-nowrap items-center justify-center rounded-full border px-4 py-1.5 text-sm transition ${
                      selected ? "font-semibold" : "font-medium hover:opacity-90"
                    } ${gurmukhiClass}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 lg:shrink-0 max-sm:gap-1.5 max-sm:[&>a]:px-2.5 max-sm:[&>a]:text-[13px] max-sm:[&>a>svg]:hidden">
              <Link
                href="/sikhinterest"
                style={{
                  backgroundColor: "var(--dp-lilac-bg)",
                  borderColor: "var(--dp-lilac-border)",
                  color: "var(--dp-ink)",
                }}
                className={`discover-focus-ring inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-semibold whitespace-nowrap transition hover:brightness-95 ${gurmukhiClass}`}
              >
                <span>SikhInterest<span className="hidden xl:inline">{locale === "pa" ? " · ਕਲਾ ਵੇਖੋ" : " · Browse art"}</span></span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                href="/sikhstacks"
                style={{
                  backgroundColor: "var(--dp-sage-bg)",
                  borderColor: "var(--dp-sage-border)",
                  color: "var(--dp-ink)",
                }}
                className={`discover-focus-ring inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-semibold whitespace-nowrap transition hover:brightness-95 ${gurmukhiClass}`}
              >
                <span>SikhStacks<span className="hidden xl:inline">{locale === "pa" ? " · ਲੇਖ ਪੜ੍ਹੋ" : " · Read stories"}</span></span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                href="/dictionary"
                style={{ backgroundColor: "var(--dp-marigold-bg)", borderColor: "var(--dp-marigold-border)" }}
                className={`discover-focus-ring inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition hover:brightness-95 ${gurmukhiClass}`}
              >
                {locale === "pa" ? "ਸ਼ਬਦਕੋਸ਼" : "Dictionary"}
                <ArrowRight className="hidden h-3.5 w-3.5 sm:block" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
        </CmsSection>

        <CmsSection sectionKey="home.discover.khoji" label="Khoji panel" defaultOrder={1}>
        <KhojiPanel className="mb-6" />
        </CmsSection>

        {/* Non-blocking articles error banner (never substitutes starter articles) */}
        {articlesStatus === "error" && (
          <div
            role="status"
            style={{
              backgroundColor: "var(--dp-surface)",
              borderColor: "var(--dp-border-strong)",
              color: "var(--dp-ink)",
            }}
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs sm:text-sm"
          >
            <span className="inline-flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <span className={gurmukhiClass}>
                {locale === "pa"
                  ? "ਪ੍ਰਕਾਸ਼ਿਤ ਲੇਖ ਇਸ ਵੇਲੇ ਲੋਡ ਨਹੀਂ ਹੋ ਸਕੇ।"
                  : "Published stories could not be loaded right now."}
              </span>
            </span>
            <button
              type="button"
              onClick={handleRetryFeed}
              style={{
                borderColor: "var(--dp-border)",
                backgroundColor: "var(--dp-surface-subtle)",
              }}
              className="discover-focus-ring inline-flex min-h-[34px] items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>{locale === "pa" ? "ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼" : "Retry"}</span>
            </button>
          </div>
        )}

        {/* Beginner direct activities strip when "New to Sikhi" filter is active */}
        {activeFilter === "new" && (
          <section
            aria-label={locale === "pa" ? "ਸ਼ੁਰੂਆਤੀ ਅਧਿਐਨ" : "Start learning activities"}
            style={{
              backgroundColor: "var(--dp-lilac-bg)",
              borderColor: "var(--dp-lilac-border)",
            }}
            className="mb-6 flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
          >
            <div>
              <h2
                className={`font-serif text-lg sm:text-xl font-bold leading-snug ${gurmukhiClass}`}
              >
                {locale === "pa"
                  ? "ਸਿੱਖ ਇਤਿਹਾਸ ਤੇ ਖੋਜ ਦੀ ਸ਼ੁਰੂਆਤ"
                  : "Begin with Sikh History, Gurmukhi and the Dictionary"}
              </h2>
              <p
                style={{ color: "var(--dp-ink-muted)" }}
                className={`mt-0.5 text-sm ${gurmukhiClass}`}
              >
                {locale === "pa"
                  ? "ਖੋਜੀ, ਗੁਰਮੁਖੀ ਅੱਖਰ ਅਭਿਆਸ ਅਤੇ ਪ੍ਰਮਾਣਿਤ ਸ਼ਬਦ ਕੋਸ਼ ਵੇਖੋ।"
                  : "Explore credited historical records, the Painti Akhar alphabet, and bilingual vocabulary."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                href="/khoji"
                style={{
                  backgroundColor: "var(--dp-link)",
                  color: "#ffffff",
                }}
                className={`discover-focus-ring inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold ${gurmukhiClass}`}
              >
                <span>{locale === "pa" ? "ਖੋਜੀ" : "Explore Khoji"}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                href="/gurmukhi"
                style={{
                  backgroundColor: "var(--dp-surface)",
                  color: "var(--dp-ink)",
                  borderColor: "var(--dp-border-strong)",
                }}
                className={`discover-focus-ring inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold ${gurmukhiClass}`}
              >
                <span>{locale === "pa" ? "ਗੁਰਮੁਖੀ" : "Gurmukhi"}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                href="/dictionary"
                style={{
                  backgroundColor: "var(--dp-surface)",
                  color: "var(--dp-ink)",
                  borderColor: "var(--dp-border)",
                }}
                className={`discover-focus-ring inline-flex min-h-[40px] items-center rounded-full border px-4 py-2 text-sm font-medium ${gurmukhiClass}`}
              >
                <span>{locale === "pa" ? "ਸ਼ਬਦ ਕੋਸ਼" : "Dictionary"}</span>
              </Link>
            </div>
          </section>
        )}

        {/* Screen-reader polite status announcement for saves / feed sync */}
        <div role="status" aria-live="polite" className="sr-only">
          {statusMessage || ""}
        </div>

        {/* Staggered Masonry Feed (1 col mobile / 2 col tablet / 4 col wide desktop) */}
        <CmsSection sectionKey="home.discover.cards" label="Cards" defaultOrder={3}>
        <section
          aria-label={locale === "pa" ? "ਖੋਜ ਫੀਡ" : "Discover feed"}
          aria-busy={articlesStatus === "loading" || questionsStatus === "loading"}
        >
          <div className="flex items-start gap-4 sm:gap-5">
            {columns.map((columnItems, colIndex) => (
              <div
                key={`col-${columnCount}-${colIndex}`}
                className="flex min-w-0 flex-1 flex-col gap-4 sm:gap-5"
              >
                {columnItems.map((item, cardIdx) =>
                  renderDiscoverCard(item, {
                    locale,
                    isSaved,
                    onToggleSave: handleToggleSaveFromCard,
                    onOpenArtwork: setInspectedArtwork,
                    onRetryQuestions: handleRetryFeed,
                    activePlayingTrackId,
                    isPlaying,
                    onTogglePlayKirtan: handleTogglePlayKirtan,
                    priorityImage: cardIdx === 0 && colIndex < 3,
                  })
                )}
              </div>
            ))}
          </div>
        </section>
        </CmsSection>
      </main>

      {/* Discover footer */}
      <footer
        style={{
          borderColor: "var(--dp-border)",
          color: "var(--dp-ink-muted)",
        }}
        className="border-t py-6 px-4 sm:px-6 lg:px-8 text-xs"
      >
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3">
          <p className={gurmukhiClass}>
            LearnSikhi · Discover
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/privacy" className="discover-focus-ring rounded hover:underline underline-offset-4">
              {locale === "pa" ? "ਪਰਦੇਦਾਰੀ" : "Privacy"}
            </Link>
            <Link
              href="/khoji"
              style={{ color: "var(--dp-link)" }}
              className="discover-focus-ring rounded font-semibold hover:underline underline-offset-4"
            >
              {locale === "pa" ? "ਖੋਜੀ" : "Khoji"}
            </Link>
            <Link
              href="/research"
              className="discover-focus-ring rounded hover:underline underline-offset-4"
            >
              {locale === "pa" ? "ਖੋਜ ਸਟੂਡੀਓ" : "Research Studio"}
            </Link>
            <Link
              href="/sources"
              className="discover-focus-ring rounded hover:underline underline-offset-4"
            >
              {locale === "pa" ? "ਸਰੋਤ" : "Sources"}
            </Link>
          </div>
        </div>
      </footer>

      {/* Artwork Details Modal */}
      {inspectedArtwork && (
        <DiscoveryDialogPortal
          open={Boolean(inspectedArtwork)}
          panelRef={artworkPanelRef}
          initialFocusRef={artworkCloseBtnRef}
          onClose={closeArtworkModal}
          ariaLabelledBy="artwork-modal-title"
          backdropClassName="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs overscroll-contain"
        >
          <div
            ref={artworkPanelRef}
            tabIndex={-1}
            style={{
              backgroundColor: "var(--dp-panel-surface)",
              color: "var(--dp-ink)",
              borderColor: "var(--dp-border-strong)",
            }}
            className="discover-preview-root relative max-h-[90vh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-3xl border p-5 sm:p-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
              <button
                ref={artworkCloseBtnRef}
                type="button"
                onClick={closeArtworkModal}
                aria-label={locale === "pa" ? "ਕਲਾਕ੍ਰਿਤੀ ਦੇ ਵੇਰਵੇ ਬੰਦ ਕਰੋ" : "Close artwork details"}
                style={{
                  backgroundColor: "var(--dp-surface-subtle)",
                  color: "var(--dp-ink)",
                }}
                className="discover-focus-ring absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>

              {inspectedArtwork.imageUrl && !modalImageUnavailable && (
                <div className="mb-5 overflow-hidden rounded-2xl border border-black/10">
                  <img
                    src={inspectedArtwork.imageUrl}
                    alt={inspectedArtwork.title}
                    referrerPolicy="no-referrer"
                    onError={() => setModalImageUnavailable(true)}
                    className="block max-h-[52vh] w-full object-contain bg-black/5"
                  />
                </div>
              )}

              <h2
                id="artwork-modal-title"
                className="mt-2 font-serif text-2xl sm:text-3xl font-bold leading-tight"
              >
                {inspectedArtwork.title}
              </h2>

              <p
                style={{ color: "var(--dp-ink-muted)" }}
                className="mt-2 text-sm leading-relaxed"
              >
                {inspectedArtwork.description}
              </p>

              <dl
                style={{ borderColor: "var(--dp-border)" }}
                className="mt-4 space-y-2 border-t pt-4 text-xs sm:text-sm"
              >
                <div>
                  <dt className="font-semibold inline">{locale === "pa" ? "ਰਚਨਾਕਾਰ" : "Creator"}{" "}</dt>
                  <dd className="inline" style={{ color: "var(--dp-ink-muted)" }}>
                    {inspectedArtwork.creator}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold inline">{locale === "pa" ? "ਕ੍ਰੈਡਿਟ" : "Credit"}{" "}</dt>
                  <dd className="inline" style={{ color: "var(--dp-ink-muted)" }}>
                    {inspectedArtwork.sourceCredit}
                  </dd>
                </div>
                {inspectedArtwork.licence && (
                  <div>
                    <dt className="font-semibold inline">{locale === "pa" ? "ਲਾਇਸੈਂਸ" : "Licence"}{" "}</dt>
                    <dd className="inline" style={{ color: "var(--dp-ink-muted)" }}>
                      {inspectedArtwork.licence}
                    </dd>
                  </div>
                )}
                {inspectedArtwork.modificationNote && (
                  <div>
                    <dt className="font-semibold inline">{locale === "pa" ? "ਤਬਦੀਲੀਆਂ" : "Modifications"}{" "}</dt>
                    <dd className="inline" style={{ color: "var(--dp-ink-muted)" }}>
                      {inspectedArtwork.modificationNote}
                    </dd>
                  </div>
                )}
                {inspectedArtwork.captionReviewHeld && (
                  <div>
                    <dt className="font-semibold inline">{locale === "pa" ? "ਵੇਰਵੇ ਦੀ ਸਥਿਤੀ" : "Caption status"}{" "}</dt>
                    <dd className="inline" style={{ color: "var(--dp-ink-muted)" }}>
                      {locale === "pa"
                        ? "ਇਤਿਹਾਸਕ ਵੇਰਵਿਆਂ ਦੀ ਸਮੀਖਿਆ ਹਾਲੇ ਬਾਕੀ ਹੈ।"
                        : "Some historical details are awaiting review."}
                    </dd>
                  </div>
                )}
                {inspectedArtwork.dateLabel && (
                  <div>
                    <dt className="font-semibold inline">{locale === "pa" ? "ਮਿਤੀ ਜਾਂ ਸਮਾਂ" : "Date / era"}{" "}</dt>
                    <dd className="inline" style={{ color: "var(--dp-ink-muted)" }}>
                      {inspectedArtwork.dateLabel}
                    </dd>
                  </div>
                )}
                {inspectedArtwork.provenancePlace && (
                  <div>
                    <dt className="font-semibold inline">{locale === "pa" ? "ਮੂਲ ਅਤੇ ਇਤਿਹਾਸ" : "Provenance"}{" "}</dt>
                    <dd className="inline" style={{ color: "var(--dp-ink-muted)" }}>
                      {inspectedArtwork.provenancePlace}
                    </dd>
                  </div>
                )}
                {inspectedArtwork.transcriptionNote && (
                  <div>
                    <dt className="font-semibold inline">{locale === "pa" ? "ਸੰਪਾਦਕੀ ਟਿੱਪਣੀ" : "Curatorial note"}{" "}</dt>
                    <dd className="inline" style={{ color: "var(--dp-ink-muted)" }}>
                      {inspectedArtwork.transcriptionNote}
                    </dd>
                  </div>
                )}
              </dl>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Link
                  href={inspectedArtwork.href}
                  style={{
                    backgroundColor: "var(--dp-link)",
                    color: "#ffffff",
                  }}
                  className="discover-focus-ring inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-5 py-2 text-sm font-semibold"
                >
                  <span>{locale === "pa" ? "ਸੰਗ੍ਰਹਿ ਵੇਖੋ" : "Explore archive"}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                {inspectedArtwork.sourceUrl && (
                  <a
                    href={inspectedArtwork.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      borderColor: "var(--dp-border-strong)",
                      color: "var(--dp-ink)",
                    }}
                    className="discover-focus-ring inline-flex min-h-[42px] items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold"
                  >
                    <span>{locale === "pa" ? "ਅਸਲ ਸਰੋਤ ਵੇਖੋ" : "View source record"}</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>
        </DiscoveryDialogPortal>
      )}

      {/* Saved Items Drawer */}
      <DiscoveryDialogPortal
        open={savedDrawerOpen}
        panelRef={savedPanelRef}
        initialFocusRef={savedCloseBtnRef}
        onClose={closeSavedDrawer}
        ariaLabelledBy="saved-drawer-title"
        backdropClassName="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs overscroll-contain"
      >
        <div
          ref={savedPanelRef}
          tabIndex={-1}
          style={{
            backgroundColor: "var(--dp-panel-surface)",
            color: "var(--dp-ink)",
            borderColor: "var(--dp-border-strong)",
          }}
          className="discover-preview-root flex h-full w-full max-w-md flex-col border-l p-6 shadow-2xl overscroll-contain"
          onClick={(e) => e.stopPropagation()}
        >
              <div
                style={{ borderColor: "var(--dp-border)" }}
                className="flex items-center justify-between gap-2 pb-4 border-b"
              >
                <div className="flex items-center gap-2">
                  <Bookmark className="h-5 w-5" aria-hidden="true" />
                  <h2 id="saved-drawer-title" className="font-serif text-xl font-bold">
                    {locale === "pa" ? "ਸੰਭਾਲੇ ਗਏ ਲੇਖ ਤੇ ਕਲਾ" : "Saved items"}{" "}
                    <span className="text-sm font-sans font-semibold opacity-70">
                      ({savedItems.length}/{maxSavedItems})
                    </span>
                  </h2>
                </div>
                <button
                  ref={savedCloseBtnRef}
                  type="button"
                  onClick={closeSavedDrawer}
                  aria-label={locale === "pa" ? "ਸੰਭਾਲੀਆਂ ਆਈਟਮਾਂ ਬੰਦ ਕਰੋ" : "Close saved items"}
                  style={{
                    backgroundColor: "var(--dp-surface-subtle)",
                    color: "var(--dp-ink)",
                  }}
                  className="discover-focus-ring inline-flex h-10 w-10 items-center justify-center rounded-full"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <p
                style={{ color: "var(--dp-ink-muted)" }}
                className="mt-3 text-xs leading-relaxed"
              >
                {user
                  ? "Synced privately to your Personal Workspace."
                  : "Saved on this browser (no sign-in required)."}
              </p>

              {/* Capacity limit alert letting the reader inspect & remove chosen entries */}
              {capacityMessage && (
                <div
                  role="alert"
                  style={{
                    backgroundColor: "var(--dp-marigold-bg)",
                    borderColor: "var(--dp-marigold-border)",
                    color: "var(--dp-ink)",
                  }}
                  className="mt-3 flex items-start justify-between gap-2 rounded-2xl border p-3.5 text-xs leading-relaxed"
                >
                  <span>{capacityMessage}</span>
                  <button
                    type="button"
                    onClick={clearCapacityNotice}
                    aria-label="Dismiss capacity notice"
                    className="discover-focus-ring shrink-0 rounded-full p-1"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* Workspace load error guard */}
              {savesLoadState === "error" && (
                <div
                  role="alert"
                  style={{
                    backgroundColor: "var(--dp-surface-subtle)",
                    borderColor: "var(--dp-border-strong)",
                  }}
                  className="mt-3 rounded-2xl border p-4 text-xs space-y-2"
                >
                  <p className="font-semibold">
                    {savesLoadError || "Could not load your saved workspace items."}
                  </p>
                  <p style={{ color: "var(--dp-ink-muted)" }}>
                    Saving is paused until your existing list finishes loading so nothing is overwritten.
                  </p>
                  <button
                    type="button"
                    onClick={() => void retryLoadSaves()}
                    style={{
                      backgroundColor: "var(--dp-link)",
                      color: "#ffffff",
                    }}
                    className="discover-focus-ring inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Retry loading saved items</span>
                  </button>
                </div>
              )}

              <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto pr-1">
                {savesLoadState === "loading" ? (
                  <p
                    style={{ color: "var(--dp-ink-muted)" }}
                    className="text-xs py-4"
                  >
                    Loading saved items…
                  </p>
                ) : savedItems.length === 0 ? (
                  <div
                    style={{
                      backgroundColor: "var(--dp-surface-subtle)",
                      borderColor: "var(--dp-border)",
                    }}
                    className="rounded-2xl border p-5 text-sm"
                  >
                    <p className="font-semibold">Nothing saved yet.</p>
                    <p
                      style={{ color: "var(--dp-ink-muted)" }}
                      className="mt-1 text-xs leading-relaxed"
                    >
                      Use the bookmark button on any story or heritage item to keep it handy.
                    </p>
                  </div>
                ) : (
                  savedItems.map((saved) => (
                    <div
                      key={saved.id}
                      style={{
                        backgroundColor: "var(--dp-surface-subtle)",
                        borderColor: "var(--dp-border)",
                      }}
                      className="flex items-start justify-between gap-3 rounded-2xl border p-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <Link
                          href={discoveryHref(saved.href)}
                          onClick={() => setSavedDrawerOpen(false)}
                          style={{ color: "var(--dp-ink)" }}
                          className="discover-focus-ring font-serif text-base font-bold leading-snug hover:underline underline-offset-4"
                        >
                          {saved.title}
                        </Link>
                        {saved.subtitle && (
                          <p
                            style={{ color: "var(--dp-ink-muted)" }}
                            className="mt-1 text-xs truncate"
                          >
                            {saved.subtitle}
                          </p>
                        )}
                        {(saved.folder || (saved.tags && saved.tags.length > 0)) && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px]">
                            {saved.folder && (
                              <span
                                style={{
                                  borderColor: "var(--dp-border)",
                                  backgroundColor: "var(--dp-surface)",
                                }}
                                className="rounded-full border px-2 py-0.5 font-semibold"
                              >
                                {saved.folder}
                              </span>
                            )}
                            {saved.tags?.map((tag) => (
                              <span
                                key={tag}
                                style={{ color: "var(--dp-ink-muted)" }}
                                className="rounded-full px-1.5 py-0.5"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void toggleSave({
                            id: saved.id,
                            kind: saved.kind,
                            title: saved.title,
                            href: saved.href,
                            subtitle: saved.subtitle,
                            storyId: saved.id.replace(/^story-/, ""),
                          })
                        }
                        aria-label={`Remove ${saved.title}`}
                        style={{ color: "var(--dp-ink-muted)" }}
                        className="discover-focus-ring rounded-full p-1.5 text-xs hover:bg-black/5"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {user && (
                <div
                  style={{ borderColor: "var(--dp-border)" }}
                  className="mt-4 pt-4 border-t"
                >
                  <Link
                    href="/workspace"
                    onClick={() => setSavedDrawerOpen(false)}
                    style={{
                      backgroundColor: "var(--dp-link)",
                      color: "#ffffff",
                    }}
                    className="discover-focus-ring flex min-h-[42px] w-full items-center justify-center rounded-full text-sm font-semibold"
                  >
                    Open Personal Workspace
                  </Link>
                </div>
              )}
            </div>
      </DiscoveryDialogPortal>
    </div>
  );
}
