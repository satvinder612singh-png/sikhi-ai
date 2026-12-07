"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  Compass,
  GraduationCap,
  History,
  Landmark,
  Music,
  Pause,
  Play,
  Share2,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  CmsMagneticCard,
  CmsSection,
  CmsText,
} from "@/components/cms/editable-text";
import { useAuth } from "@/components/auth-provider";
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
  QuoteCardModal,
  type QuoteCardPayload,
} from "@/components/shared/quote-card-modal";

export function WelcomingSanctuaryStrip() {
  const { user, authReady } = useAuth();
  const drivePlayer = useKirtanPlayerOptional();

  // Keep SSR/initial render deterministic, then apply local calendar day after mount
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
  const [quoteModal, setQuoteModal] = useState<QuoteCardPayload | null>(null);

  useEffect(() => {
    const now = new Date();
    setDailyGurbani(getDailyGurbani(now));
    setDailyHistory(getDailyHistory(now));
    setDayIdx(getDayOfYearIndex(now));
    setGuestHistory(readGuestReadingHistory());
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
      } catch {
        // Non-fatal fallback to local reading history
      }
    })();
    return () => {
      active = false;
    };
  }, [authReady, user?.id]);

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

  return (
    <CmsSection
      sectionKey="home.sanctuary_welcome"
      label="Welcoming Starting Points & Daily Sanctuary"
      defaultOrder={0}
      className="space-y-4"
    >
      {/* Clear Pathways Strip for Beginners vs. Experienced Learners */}
      <div
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
        className="rounded-2xl border p-4 sm:p-5 space-y-3.5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#C59B27]">
              <Compass className="h-3.5 w-3.5 shrink-0" />
              <CmsText
                slotKey="home.welcome.eyebrow"
                label="Welcome Eyebrow"
                as="span"
                defaultText="Welcome to Learn Sikhi · Open Access Learning"
              />
            </div>
            <h2 className="font-serif text-xl sm:text-2xl font-bold tracking-tight">
              <CmsText
                slotKey="home.welcome.heading"
                label="Welcome Path Heading"
                as="span"
                defaultText="Begin your Sikhi study at your own pace"
              />
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap gap-2 shrink-0">
            <Link
              href="/foundations#pathways"
              style={{
                backgroundColor: "var(--accent-primary)",
                color: "var(--cta-text)",
              }}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold shadow-sm hover:brightness-105 transition"
            >
              <GraduationCap className="h-4 w-4 shrink-0" />
              <span>New to Sikhi? Start Learning Path</span>
            </Link>
            <Link
              href="/granths"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-semibold hover:border-[#C59B27] transition"
            >
              <BookOpen className="h-4 w-4 text-[#C59B27] shrink-0" />
              <span>Scriptures &amp; Raag Kirtan</span>
            </Link>
            <Link
              href="/gurmukhi"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-semibold hover:border-[#C59B27] transition"
            >
              <Sparkles className="h-4 w-4 text-[#C59B27] shrink-0" />
              <span>Gurmukhi Academy</span>
            </Link>
            <Link
              href="/history"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-semibold hover:border-[#C59B27] transition"
            >
              <Landmark className="h-4 w-4 text-[#C59B27] shrink-0" />
              <span>History Timeline</span>
            </Link>
            <Link
              href="/exhibitions"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs sm:text-sm font-semibold hover:border-[#C59B27] transition"
            >
              <BookOpen className="h-4 w-4 text-[#C59B27] shrink-0" />
              <span>Exhibitions</span>
            </Link>
          </div>
        </div>

        {/* Continue Reading Strip (Guest localStorage OR Signed-in Personal Workspace) */}
        {continueItems.length > 0 && (
          <div
            style={{ borderColor: "var(--border-subtle)" }}
            className="border-t pt-3 flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#C59B27] shrink-0">
                <History className="h-3.5 w-3.5" />
                Continue Reading:
              </span>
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
                  className="inline-flex items-center gap-1 text-[11px] opacity-70 hover:opacity-100"
                  title="Clear local reading history"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Today's Gurbani · Kirtan of the Day · This Day in Sikh History */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {/* Card 1: Today's Gurbani */}
        <CmsMagneticCard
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
                Today&apos;s Gurbani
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
              className="inline-flex items-center gap-1 font-semibold opacity-80 hover:opacity-100"
            >
              <Share2 className="h-3.5 w-3.5" />
              Share Card
            </button>
          </div>
        </CmsMagneticCard>

        {/* Card 2: Kirtan of the Day */}
        <CmsMagneticCard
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
                Kirtan of the Day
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
              <span className="text-[11px] opacity-70">8-Pehar Audio Sanctuary</span>
            )}
            <Link
              href="/granths?tab=kirtan"
              className="font-bold text-[#C59B27] hover:underline inline-flex items-center gap-1"
            >
              Open Library <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </CmsMagneticCard>

        {/* Card 3: This Day in Sikh History */}
        <CmsMagneticCard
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
                In Sikh History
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
              className="inline-flex items-center gap-1 font-semibold opacity-80 hover:opacity-100"
            >
              <Share2 className="h-3.5 w-3.5" />
              Cite Card
            </button>
          </div>
        </CmsMagneticCard>
      </div>

      <QuoteCardModal
        open={Boolean(quoteModal)}
        quote={quoteModal}
        onClose={() => setQuoteModal(null)}
      />
    </CmsSection>
  );
}
