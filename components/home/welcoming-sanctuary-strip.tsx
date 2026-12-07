"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Compass,
  Eye,
  EyeOff,
  GraduationCap,
  Headphones,
  History,
  Landmark,
  Music,
  Pause,
  Play,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  CmsMagneticCard,
  CmsSection,
  CmsText,
} from "@/components/cms/editable-text";
import { useAuth } from "@/components/auth-provider";
import { useLocale } from "@/components/locale-provider";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import { useKirtanPlayerOptional } from "@/components/kirtan-player";
import {
  CURATED_DAILY_GURBANI,
  CURATED_SIKH_HISTORY_HIGHLIGHTS,
  clearGuestReadingHistory,
  getDailyGurbani,
  getDailyHistory,
  getDayOfYearIndex,
  readGuestReadingHistory,
  type DailyGurbaniEntry,
  type DailyHistoryEntry,
  type GuestReadingEntry,
} from "@/lib/daily-sikhi-content";
import {
  DEFAULT_EDUCATIONAL_INTERESTS,
  DEFAULT_HOME_WIDGET_ORDER,
  EDUCATIONAL_INTEREST_OPTIONS,
  HOME_WIDGET_LABELS,
  sanitizeEducationalInterests,
  sanitizeHomeHiddenWidgets,
  sanitizeHomeWidgetOrder,
  type EducationalInterestId,
  type HomeWidgetId,
} from "@/lib/user-workspace";
import {
  QuoteCardModal,
  type QuoteCardPayload,
} from "@/components/shared/quote-card-modal";

const HOME_PREFS_STORAGE_KEY = "learnsikhi_home_prefs_v1";
const GURMUKHI_PROGRESS_STORAGE_KEY = "learnsikhi_gurmukhi_progress_v1";
const LAST_KIRTAN_STORAGE_KEY = "learnsikhi_last_kirtan_v1";

interface HomePrefsState {
  order: HomeWidgetId[];
  hidden: HomeWidgetId[];
  interests: EducationalInterestId[];
}

interface LastPlayedKirtanRecord {
  id: string;
  title: string;
  ragi: string;
  raagName?: string | null;
  ang?: number | null;
  streamUrl: string;
}

const DEFAULT_HOME_PREFS: HomePrefsState = {
  order: [...DEFAULT_HOME_WIDGET_ORDER],
  hidden: [],
  interests: [...DEFAULT_EDUCATIONAL_INTERESTS],
};

function readLocalHomePrefs(): HomePrefsState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(HOME_PREFS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      order: sanitizeHomeWidgetOrder(parsed.order),
      hidden: sanitizeHomeHiddenWidgets(parsed.hidden),
      interests: sanitizeEducationalInterests(parsed.interests),
    };
  } catch {
    return null;
  }
}

export function WelcomingSanctuaryStrip() {
  const { user, authReady } = useAuth();
  const { t } = useLocale();
  const drivePlayer = useKirtanPlayerOptional();

  const [dailyGurbani, setDailyGurbani] = useState<DailyGurbaniEntry>(
    CURATED_DAILY_GURBANI[0]
  );
  const [dailyHistory, setDailyHistory] = useState<DailyHistoryEntry>(
    CURATED_SIKH_HISTORY_HIGHLIGHTS[0]
  );
  const [dayIdx, setDayIdx] = useState(0);
  const [guestHistory, setGuestHistory] = useState<GuestReadingEntry[]>([]);
  const [workspaceHistory, setWorkspaceHistory] = useState<
    { id: string; title: string; href: string; label?: string }[]
  >([]);
  const [gurmukhiPractisedCount, setGurmukhiPractisedCount] = useState(0);
  const [lastKirtan, setLastKirtan] = useState<LastPlayedKirtanRecord | null>(
    null
  );
  const [prefs, setPrefs] = useState<HomePrefsState>(DEFAULT_HOME_PREFS);
  const [showCustomiser, setShowCustomiser] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [quoteModal, setQuoteModal] = useState<QuoteCardPayload | null>(null);

  useEffect(() => {
    const now = new Date();
    setDailyGurbani(getDailyGurbani(now));
    setDailyHistory(getDailyHistory(now));
    setDayIdx(getDayOfYearIndex(now));
    setGuestHistory(readGuestReadingHistory());

    const localPrefs = readLocalHomePrefs();
    if (localPrefs) setPrefs(localPrefs);

    try {
      const gRaw = window.localStorage.getItem(GURMUKHI_PROGRESS_STORAGE_KEY);
      const gParsed = gRaw ? (JSON.parse(gRaw) as unknown) : [];
      if (Array.isArray(gParsed)) {
        setGurmukhiPractisedCount(gParsed.length);
      }
    } catch {
      // ignore
    }

    const syncLastKirtan = () => {
      try {
        const kRaw = window.localStorage.getItem(LAST_KIRTAN_STORAGE_KEY);
        if (!kRaw) return;
        const parsed = JSON.parse(kRaw) as LastPlayedKirtanRecord;
        if (parsed?.id && parsed?.title && parsed?.streamUrl) {
          setLastKirtan(parsed);
        }
      } catch {
        // ignore
      }
    };
    syncLastKirtan();
    window.addEventListener("learnsikhi-last-kirtan-updated", syncLastKirtan);
    return () => {
      window.removeEventListener("learnsikhi-last-kirtan-updated", syncLastKirtan);
    };
  }, []);

  useEffect(() => {
    if (!authReady || !user?.id) {
      setWorkspaceHistory([]);
      return;
    }
    let active = true;
    void (async () => {
      try {
        const headers = await getFreshAuthHeaders();
        const res = await fetch("/api/workspace", { headers, cache: "no-store" });
        if (!res.ok || !active) return;
        const data = await res.json();
        const ws = data?.workspace;
        if (!ws || !active) return;

        const combined: { id: string; title: string; href: string; label?: string }[] = [];
        if (Array.isArray(ws.reading_history)) {
          for (const h of ws.reading_history.slice(0, 3)) {
            if (h?.title && h?.href) {
              combined.push({
                id: String(h.id || h.href),
                title: String(h.title),
                href: String(h.href),
                label: "Recent",
              });
            }
          }
        }
        if (combined.length < 3 && Array.isArray(ws.gurbani_bookmarks)) {
          for (const b of ws.gurbani_bookmarks.slice(0, 3 - combined.length)) {
            if (b?.ang) {
              combined.push({
                id: String(b.id || b.ang),
                title: String(b.label || `Ang ${b.ang}`),
                href: `/granths?ang=${b.ang}`,
                label: `Ang ${b.ang}`,
              });
            }
          }
        }
        setWorkspaceHistory(combined);

        const completedTopics: unknown = ws?.learning_progress?.completed_topics;
        if (Array.isArray(completedTopics)) {
          const wsGurmukhi = completedTopics
            .map(String)
            .filter((id) => id.startsWith("gurmukhi:"));
          if (wsGurmukhi.length > 0) {
            setGurmukhiPractisedCount((prev) => Math.max(prev, wsGurmukhi.length));
          }
        }

        const dl = ws?.dashboard_layout;
        if (dl && typeof dl === "object") {
          const nextServerPrefs: HomePrefsState = {
            order: sanitizeHomeWidgetOrder(dl.home_widget_order),
            hidden: sanitizeHomeHiddenWidgets(dl.home_hidden_widgets),
            interests: sanitizeEducationalInterests(dl.educational_interests),
          };
          const localPrefs = readLocalHomePrefs();
          if (localPrefs) {
            const isDefaultServer =
              JSON.stringify(nextServerPrefs) === JSON.stringify(DEFAULT_HOME_PREFS);
            const isCustomLocal =
              JSON.stringify(localPrefs) !== JSON.stringify(DEFAULT_HOME_PREFS);
            if (isDefaultServer && isCustomLocal) {
              void fetch("/api/workspace", {
                method: "PATCH",
                headers: { ...headers, "Content-Type": "application/json" },
                body: JSON.stringify({
                  dashboard_layout: {
                    home_widget_order: localPrefs.order,
                    home_hidden_widgets: localPrefs.hidden,
                    educational_interests: localPrefs.interests,
                  },
                }),
              });
              setPrefs(localPrefs);
              return;
            }
          }
          setPrefs(nextServerPrefs);
          try {
            window.localStorage.setItem(
              HOME_PREFS_STORAGE_KEY,
              JSON.stringify(nextServerPrefs)
            );
          } catch {
            // ignore
          }
        }
      } catch {
        // Non-fatal fallback to local state
      }
    })();
    return () => {
      active = false;
    };
  }, [authReady, user?.id]);

  const persistPrefs = async (next: HomePrefsState, noticeText: string) => {
    setPrefs(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(HOME_PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
    if (user?.id) {
      try {
        const headers = await getFreshAuthHeaders();
        const res = await fetch("/api/workspace", {
          method: "PATCH",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            dashboard_layout: {
              home_widget_order: next.order,
              home_hidden_widgets: next.hidden,
              educational_interests: next.interests,
            },
          }),
        });
        if (res.ok) {
          setStatusMessage(`${noticeText} (synced privately to Personal Workspace)`);
          window.setTimeout(() => setStatusMessage(null), 2600);
          return;
        }
      } catch {
        // fallback cleanly to local browser persistence
      }
    }
    setStatusMessage(`${noticeText} (saved locally in this browser)`);
    window.setTimeout(() => setStatusMessage(null), 2600);
  };

  const moveWidget = (widgetId: HomeWidgetId, dir: -1 | 1) => {
    const idx = prefs.order.indexOf(widgetId);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= prefs.order.length) return;
    const nextOrder = [...prefs.order];
    [nextOrder[idx], nextOrder[swapIdx]] = [nextOrder[swapIdx], nextOrder[idx]];
    void persistPrefs(
      { ...prefs, order: nextOrder },
      `Moved ${HOME_WIDGET_LABELS[widgetId]}`
    );
  };

  const toggleHideWidget = (widgetId: HomeWidgetId) => {
    const isHidden = prefs.hidden.includes(widgetId);
    const nextHidden = isHidden
      ? prefs.hidden.filter((id) => id !== widgetId)
      : [...prefs.hidden, widgetId];
    void persistPrefs(
      { ...prefs, hidden: nextHidden },
      isHidden
        ? `Shown ${HOME_WIDGET_LABELS[widgetId]}`
        : `Hidden ${HOME_WIDGET_LABELS[widgetId]}`
    );
  };

  const toggleInterest = (interestId: EducationalInterestId) => {
    const active = prefs.interests.includes(interestId);
    const nextInterests = active
      ? prefs.interests.filter((id) => id !== interestId)
      : [...prefs.interests, interestId];
    void persistPrefs(
      { ...prefs, interests: nextInterests },
      "Updated study interests"
    );
  };

  const resetHomePersonalisation = () => {
    void persistPrefs(DEFAULT_HOME_PREFS, "Reset homepage widgets to default");
  };

  const kirtanTracks = drivePlayer?.tracks || [];
  const kirtanOfDay = useMemo(() => {
    if (kirtanTracks.length === 0) return null;
    return kirtanTracks[dayIdx % kirtanTracks.length] || kirtanTracks[0];
  }, [kirtanTracks, dayIdx]);

  const isDailyKirtanPlaying = Boolean(
    kirtanOfDay &&
      drivePlayer?.activeTrack?.id === kirtanOfDay.id &&
      drivePlayer?.isPlaying
  );

  const continueItems =
    workspaceHistory.length > 0
      ? workspaceHistory
      : guestHistory.slice(0, 3).map((g) => ({
          id: g.id,
          title: g.title,
          href: g.href,
          label: g.kind === "granth" ? "Scripture" : "Essay",
        }));

  const formatRaagName = (raw?: string | null) => {
    const clean = (raw || "").trim();
    if (!clean) return "Gurmat Kirtan";
    return /^raag\b/i.test(clean) ? clean : `Raag ${clean}`;
  };

  const visibleWidgets = prefs.order.filter((id) => !prefs.hidden.includes(id));
  const selectedInterestsMeta = EDUCATIONAL_INTEREST_OPTIONS.filter((opt) =>
    prefs.interests.includes(opt.id)
  );
  const gridWidgets = visibleWidgets.filter((id) => id !== "continue_activity");
  const showContinueWidget =
    visibleWidgets.includes("continue_activity") &&
    (continueItems.length > 0 || gurmukhiPractisedCount > 0 || lastKirtan !== null);

  return (
    <CmsSection
      sectionKey="home.sanctuary_welcome"
      label="Welcoming Starting Points & Daily Sanctuary"
      defaultOrder={0}
      className="space-y-4"
    >
      {/* Clear Pathways Strip + Personalise Toggle */}
      <div
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
        className="rounded-2xl border p-4 sm:p-5 space-y-3.5"
      >
        <div className="flex flex-col gap-3.5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#C59B27]">
                <Compass className="h-3.5 w-3.5 shrink-0" />
                <CmsText
                  slotKey="home.welcome.eyebrow"
                  label="Welcome Eyebrow"
                  as="span"
                  defaultText="Welcome to Learn Sikhi · Open Access Learning"
                  defaultTextPa={t("home.welcome_eyebrow")}
                />
              </div>
              <h2 className="font-serif text-xl sm:text-2xl font-bold tracking-tight">
                <CmsText
                  slotKey="home.welcome.heading"
                  label="Welcome Path Heading"
                  as="span"
                  defaultText="Begin your Sikhi study at your own pace"
                  defaultTextPa={t("home.welcome_heading")}
                />
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setShowCustomiser((v) => !v)}
              aria-expanded={showCustomiser}
              aria-controls="home-personalise-panel"
              style={{
                backgroundColor: showCustomiser
                  ? "var(--accent-primary)"
                  : "var(--bg-tertiary)",
                color: showCustomiser ? "var(--cta-text)" : "var(--text-primary)",
                borderColor: showCustomiser
                  ? "var(--accent-primary)"
                  : "var(--border-subtle)",
              }}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition hover:border-[#C59B27] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
              <span>{t("home.personalise")}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap gap-2">
            <Link
              href="/foundations#pathways"
              style={{
                backgroundColor: "var(--accent-primary)",
                color: "var(--cta-text)",
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold shadow-sm hover:brightness-105 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27]"
            >
              <GraduationCap className="h-4 w-4 shrink-0" />
              <span>{t("home.cta_learning_path")}</span>
            </Link>
            <Link
              href="/nitnem"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-semibold hover:border-[#C59B27] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27]"
            >
              <BookOpen className="h-4 w-4 text-[#C59B27] shrink-0" />
              <span>{t("home.cta_nitnem")}</span>
            </Link>
            <Link
              href="/gurmukhi"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-semibold hover:border-[#C59B27] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27]"
            >
              <Sparkles className="h-4 w-4 text-[#C59B27] shrink-0" />
              <span>{t("home.cta_gurmukhi")}</span>
            </Link>
            <Link
              href="/dictionary"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-semibold hover:border-[#C59B27] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27]"
            >
              <BookOpen className="h-4 w-4 text-[#C59B27] shrink-0" />
              <span>{t("home.cta_dictionary")}</span>
            </Link>
            <Link
              href="/circles"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-semibold hover:border-[#C59B27] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27]"
            >
              <Compass className="h-4 w-4 text-[#C59B27] shrink-0" />
              <span>{t("home.cta_circles")}</span>
            </Link>
            <Link
              href="/history"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-semibold hover:border-[#C59B27] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27]"
            >
              <Landmark className="h-4 w-4 text-[#C59B27] shrink-0" />
              <span>{t("home.cta_history")}</span>
            </Link>
            <Link
              href="/exhibitions"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-semibold hover:border-[#C59B27] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27]"
            >
              <BookOpen className="h-4 w-4 text-[#C59B27] shrink-0" />
              <span>{t("home.cta_exhibitions")}</span>
            </Link>
            <Link
              href="/knowledge-graph"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-semibold hover:border-[#C59B27] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27]"
            >
              <Compass className="h-4 w-4 text-[#C59B27] shrink-0" />
              <span>{t("home.cta_knowledge_graph")}</span>
            </Link>
            <Link
              href="/library"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-semibold hover:border-[#C59B27] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27]"
            >
              <BookOpen className="h-4 w-4 text-[#C59B27] shrink-0" />
              <span>{t("home.cta_library")}</span>
            </Link>
          </div>
        </div>

        {/* Accessible Personalise Homepage Drawer */}
        {showCustomiser && (
          <div
            id="home-personalise-panel"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-2xl border p-4 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">
                  Customise Your Homepage Sanctuary
                </h3>
                <p
                  style={{ color: "var(--theme-text-muted)" }}
                  className="text-xs"
                >
                  {user
                    ? "Your choices sync privately to your Personal Workspace."
                    : "Works immediately without registration — saved privately in this browser."}
                </p>
              </div>
              <button
                type="button"
                onClick={resetHomePersonalisation}
                style={{ borderColor: "var(--border-subtle)" }}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold hover:border-[#C59B27] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset to Default
              </button>
            </div>

            {statusMessage && (
              <p
                role="status"
                aria-live="polite"
                className="text-xs font-semibold text-emerald-500"
              >
                {statusMessage}
              </p>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#C59B27]">
                  Widget Order &amp; Visibility
                </p>
                <ul className="space-y-1.5">
                  {prefs.order.map((widgetId, idx) => {
                    const isHidden = prefs.hidden.includes(widgetId);
                    return (
                      <li
                        key={widgetId}
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                      >
                        <span className={isHidden ? "opacity-55 line-through" : "font-medium"}>
                          {HOME_WIDGET_LABELS[widgetId]}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveWidget(widgetId, -1)}
                            disabled={idx === 0}
                            aria-label={`Move ${HOME_WIDGET_LABELS[widgetId]} up`}
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-transparent hover:border-[#C59B27] disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveWidget(widgetId, 1)}
                            disabled={idx === prefs.order.length - 1}
                            aria-label={`Move ${HOME_WIDGET_LABELS[widgetId]} down`}
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-transparent hover:border-[#C59B27] disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleHideWidget(widgetId)}
                            aria-pressed={isHidden}
                            aria-label={
                              isHidden
                                ? `Show ${HOME_WIDGET_LABELS[widgetId]}`
                                : `Hide ${HOME_WIDGET_LABELS[widgetId]}`
                            }
                            className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold hover:border-[#C59B27]"
                            style={{ borderColor: "var(--border-subtle)" }}
                          >
                            {isHidden ? (
                              <>
                                <Eye className="h-3.5 w-3.5" /> Show
                              </>
                            ) : (
                              <>
                                <EyeOff className="h-3.5 w-3.5" /> Hide
                              </>
                            )}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#C59B27]">
                  Select Educational Interests
                </p>
                <div className="flex flex-wrap gap-2">
                  {EDUCATIONAL_INTEREST_OPTIONS.map((opt) => {
                    const selected = prefs.interests.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleInterest(opt.id)}
                        aria-pressed={selected}
                        style={{
                          backgroundColor: selected
                            ? "var(--accent-primary)"
                            : "var(--bg-surface)",
                          color: selected ? "var(--cta-text)" : "var(--text-primary)",
                          borderColor: selected
                            ? "var(--accent-primary)"
                            : "var(--border-subtle)",
                        }}
                        className="min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition hover:border-[#C59B27]"
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Continue Learning, Reading & Listening Strip */}
        {showContinueWidget && (
          <div
            style={{ borderColor: "var(--border-subtle)" }}
            className="border-t pt-3 flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#C59B27] shrink-0">
                <History className="h-3.5 w-3.5" />
                {t("home.continue_study")}
              </span>
              {gurmukhiPractisedCount > 0 && (
                <Link
                  href="/gurmukhi"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium hover:border-[#C59B27]"
                >
                  <span>Gurmukhi: {gurmukhiPractisedCount} / 41</span>
                  <ArrowUpRight className="h-3 w-3 shrink-0 opacity-65" />
                </Link>
              )}
              {lastKirtan && drivePlayer && (
                <button
                  type="button"
                  onClick={() =>
                    drivePlayer.playTrack({
                      id: lastKirtan.id,
                      title: lastKirtan.title,
                      ragi: lastKirtan.ragi,
                      raagName: lastKirtan.raagName || null,
                      ang: lastKirtan.ang || null,
                      streamUrl: lastKirtan.streamUrl,
                      source: "external-approved",
                    })
                  }
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium hover:border-[#C59B27] max-w-[240px]"
                >
                  <Headphones className="h-3 w-3 text-[#C59B27] shrink-0" />
                  <span className="truncate">Resume: {lastKirtan.title}</span>
                </button>
              )}
              {continueItems.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium hover:border-[#C59B27] max-w-[230px]"
                >
                  <span className="truncate">{item.title}</span>
                  <ArrowUpRight className="h-3 w-3 shrink-0 opacity-65" />
                </Link>
              ))}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {user && (
                <Link
                  href="/workspace"
                  className="text-xs font-semibold text-[#C59B27] hover:underline"
                >
                  Open Workspace →
                </Link>
              )}
              {!user && guestHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    clearGuestReadingHistory();
                    setGuestHistory([]);
                  }}
                  className="inline-flex items-center gap-1 text-xs opacity-75 hover:opacity-100"
                  title="Clear local reading history"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Reorderable Daily Sanctuary & Interest Widgets */}
      {gridWidgets.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {gridWidgets.map((widgetId) => {
            if (widgetId === "daily_gurbani") {
              return (
                <CmsMagneticCard
                  key={widgetId}
                  className="rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-3"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#C59B27]">
                        <Sparkles className="h-3.5 w-3.5" />
                        {t("home.today_gurbani")}
                      </span>
                      <span
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-full border px-2 py-0.5 text-[10px] font-bold"
                      >
                        Ang {dailyGurbani.ang}
                      </span>
                    </div>
                    <p
                      lang="pa"
                      className="font-gurmukhi text-base sm:text-lg font-bold leading-relaxed"
                    >
                      {dailyGurbani.gurmukhi}
                    </p>
                    <p
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-xs leading-relaxed"
                    >
                      &ldquo;{dailyGurbani.translation}&rdquo;
                    </p>
                  </div>
                  <div
                    style={{ borderColor: "var(--border-subtle)" }}
                    className="border-t pt-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <Link
                      href={`/granths?ang=${dailyGurbani.ang}`}
                      className="font-bold text-[#C59B27] hover:underline inline-flex items-center gap-1"
                    >
                      Read Ang {dailyGurbani.ang} <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        setQuoteModal({
                          title: "Today's Gurbani",
                          gurmukhi: dailyGurbani.gurmukhi,
                          quoteText: dailyGurbani.translation,
                          citation: dailyGurbani.context,
                        })
                      }
                      className="inline-flex items-center gap-1 font-semibold opacity-85 hover:opacity-100"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share Card
                    </button>
                  </div>
                </CmsMagneticCard>
              );
            }

            if (widgetId === "daily_kirtan") {
              return (
                <CmsMagneticCard
                  key={widgetId}
                  className="rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-3"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#C59B27]">
                        <Music className="h-3.5 w-3.5" />
                        {t("home.kirtan_day")}
                      </span>
                      {kirtanOfDay?.peharLabel && (
                        <span
                          style={{
                            backgroundColor: "var(--bg-tertiary)",
                            borderColor: "var(--border-subtle)",
                          }}
                          className="rounded-full border px-2 py-0.5 text-[10px] font-bold truncate max-w-[120px]"
                        >
                          {kirtanOfDay.peharLabel}
                        </span>
                      )}
                    </div>
                    {kirtanOfDay ? (
                      <>
                        <h3 className="font-serif text-base font-bold leading-snug line-clamp-2">
                          {kirtanOfDay.title}
                        </h3>
                        <p
                          style={{ color: "var(--theme-text-muted)" }}
                          className="text-xs"
                        >
                          {kirtanOfDay.ragi} · {formatRaagName(kirtanOfDay.raagName)}
                        </p>
                      </>
                    ) : (
                      <>
                        <h3 className="font-serif text-base font-bold leading-snug">
                          Traditional 31 Raags &amp; 8-Pehar Gurmat Sangeet
                        </h3>
                        <p
                          style={{ color: "var(--theme-text-muted)" }}
                          className="text-xs leading-relaxed"
                        >
                          {drivePlayer?.loadingTracks
                            ? "Syncing approved Kirtan recordings…"
                            : "Explore traditional Raag Shabads arranged by the eight 3-hour watches of the day."}
                        </p>
                      </>
                    )}
                  </div>
                  <div
                    style={{ borderColor: "var(--border-subtle)" }}
                    className="border-t pt-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    {kirtanOfDay && drivePlayer ? (
                      <button
                        type="button"
                        onClick={() =>
                          isDailyKirtanPlaying
                            ? drivePlayer.togglePlayPause()
                            : drivePlayer.playTrack(kirtanOfDay)
                        }
                        style={{
                          backgroundColor: "var(--accent-primary)",
                          color: "var(--cta-text)",
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold hover:brightness-105"
                      >
                        {isDailyKirtanPlaying ? (
                          <>
                            <Pause className="h-3.5 w-3.5" /> Pause Kirtan
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5" /> Play in Mini-Player
                          </>
                        )}
                      </button>
                    ) : (
                      <span className="text-[11px] opacity-75">
                        8-Pehar Audio Sanctuary
                      </span>
                    )}
                    <Link
                      href="/granths?tab=kirtan"
                      className="font-bold text-[#C59B27] hover:underline inline-flex items-center gap-1"
                    >
                      Open Library <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </CmsMagneticCard>
              );
            }

            if (widgetId === "daily_history") {
              return (
                <CmsMagneticCard
                  key={widgetId}
                  className="rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-3"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#C59B27]">
                        <Landmark className="h-3.5 w-3.5" />
                        {t("home.sikh_history")}
                      </span>
                      <span
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-full border px-2 py-0.5 text-[10px] font-semibold truncate max-w-[140px]"
                      >
                        {dailyHistory.dateLabel}
                      </span>
                    </div>
                    <h3 className="font-serif text-base font-bold leading-snug">
                      {dailyHistory.title}
                    </h3>
                    <p
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-xs leading-relaxed line-clamp-3"
                    >
                      {dailyHistory.summary}
                    </p>
                  </div>
                  <div
                    style={{ borderColor: "var(--border-subtle)" }}
                    className="border-t pt-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <Link
                      href={dailyHistory.exploreHref}
                      className="font-bold text-[#C59B27] hover:underline inline-flex items-center gap-1"
                    >
                      Explore Archive <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        setQuoteModal({
                          title: `Sikh History · ${dailyHistory.dateLabel}`,
                          quoteText: `${dailyHistory.title} — ${dailyHistory.summary}`,
                          citation: dailyHistory.sourceAttribution,
                        })
                      }
                      className="inline-flex items-center gap-1 font-semibold opacity-85 hover:opacity-100"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Cite Card
                    </button>
                  </div>
                </CmsMagneticCard>
              );
            }

            if (widgetId === "interest_picks") {
              if (selectedInterestsMeta.length === 0) return null;
              return (
                <div
                  key={widgetId}
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="md:col-span-3 rounded-2xl border p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#C59B27]">
                      <Compass className="h-3.5 w-3.5" />
                      {t("home.interests_heading")}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCustomiser(true)}
                      className="text-xs font-semibold text-[#C59B27] hover:underline"
                    >
                      Edit Interests
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {selectedInterestsMeta.map((opt) => (
                      <Link
                        key={opt.id}
                        href={opt.href}
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-xl border p-3 flex items-start justify-between gap-2 hover:border-[#C59B27] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27]"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="text-xs font-bold">{opt.label}</div>
                          <p
                            style={{ color: "var(--theme-text-muted)" }}
                            className="text-[11px] leading-snug"
                          >
                            {opt.description}
                          </p>
                        </div>
                        <ArrowUpRight className="h-4 w-4 text-[#C59B27] shrink-0 mt-0.5" />
                      </Link>
                    ))}
                  </div>
                </div>
              );
            }

            return null;
          })}
        </div>
      )}

      <QuoteCardModal
        open={Boolean(quoteModal)}
        quote={quoteModal}
        onClose={() => setQuoteModal(null)}
      />
    </CmsSection>
  );
}
