"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  FolderPlus,
  Headphones,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  Trash2,
} from "lucide-react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { CmsSection, CmsText } from "@/components/cms/editable-text";
import { useAuth } from "@/components/auth-provider";
import { useLocale } from "@/components/locale-provider";
import { useKirtanPlayerOptional } from "@/components/kirtan-player";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import {
  NITNEM_BANIS,
  NITNEM_TIME_SLOTS,
  NITNEM_TRADITIONS,
  type NitnemBaniEntry,
  type NitnemTimeSlot,
  type NitnemTraditionId,
} from "@/lib/nitnem-data";
import {
  sanitizeNitnemPrefs,
  type NitnemCustomCollection,
  type WorkspaceNitnemPrefs,
} from "@/lib/user-workspace";
import { WordExplorerDrawer } from "@/components/dictionary/word-explorer-drawer";

const NITNEM_STORAGE_KEY = "learnsikhi_nitnem_prefs_v1";

interface NormalizedVerse {
  verseId: number;
  shabadId: number;
  pageNo: number;
  writer: string;
  raag: string;
  gurmukhiUnicode: string;
  larivaarUnicode: string;
  transliteration: string;
  punjabiViakhia: string;
  englishTranslation: string;
  existsSGPC?: boolean;
  existsTaksal?: boolean;
  existsBuddhaDal?: boolean;
}

interface BaniSectionPage {
  sectionIndex: number;
  title: string;
  gurmukhiTitle: string;
  verses: NormalizedVerse[];
}

interface BaniPayloadResponse {
  ok: boolean;
  source?: string;
  baniInfo?: {
    baniId: number;
    nameGurmukhi: string;
    nameEnglish: string;
    writer: string;
    raag: string;
  };
  sections?: BaniSectionPage[];
  totalVerses?: number;
}

type FontSizeOpt = "sm" | "md" | "lg" | "xl";
type SpacingOpt = "normal" | "relaxed" | "spacious";
type WidthOpt = "narrow" | "comfortable" | "wide";

const DEFAULT_PREFS: WorkspaceNitnemPrefs = {
  tradition: "sgpc",
  custom_collections: [],
  reminder_enabled: false,
  reminder_time: "05:30",
};

function readLocalNitnemPrefs(): WorkspaceNitnemPrefs {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(NITNEM_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    return sanitizeNitnemPrefs(JSON.parse(raw), DEFAULT_PREFS);
  } catch {
    return DEFAULT_PREFS;
  }
}

export function NitnemSanctuary() {
  const { user, authReady } = useAuth();
  const { locale, t } = useLocale();
  const drivePlayer = useKirtanPlayerOptional();

  const [activeSlot, setActiveSlot] = useState<NitnemTimeSlot>("morning");
  const [selectedBaniId, setSelectedBaniId] = useState<number>(2);
  const [sectionIdx, setSectionIdx] = useState<number>(1);
  const [baniData, setBaniData] = useState<BaniPayloadResponse | null>(null);
  const [loadingBani, setLoadingBani] = useState<boolean>(true);
  const [baniNotice, setBaniNotice] = useState<string | null>(null);

  // Reading comfort controls
  const [scriptMode, setScriptMode] = useState<"pad_chhed" | "larivaar">("pad_chhed");
  const [fontSize, setFontSize] = useState<FontSizeOpt>("lg");
  const [lineSpacing, setLineSpacing] = useState<SpacingOpt>("relaxed");
  const [readingWidth, setReadingWidth] = useState<WidthOpt>("comfortable");
  const [showTransliteration, setShowTransliteration] = useState<boolean>(true);
  const [showEnglish, setShowEnglish] = useState<boolean>(true);
  const [showPunjabiViakhia, setShowPunjabiViakhia] = useState<boolean>(false);
  const [fullscreenMode, setFullscreenMode] = useState<boolean>(false);

  // Personal collections & workspace state
  const [prefs, setPrefs] = useState<WorkspaceNitnemPrefs>(DEFAULT_PREFS);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [showCollectionsPanel, setShowCollectionsPanel] = useState(false);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(
    null
  );
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [reminderStatus, setReminderStatus] = useState<string | null>(null);

  // Word explorer
  const [inspectedWord, setInspectedWord] = useState<{
    word: string;
    line?: string;
    ang?: number;
  } | null>(null);

  const persistPrefs = useCallback(
    async (next: WorkspaceNitnemPrefs, showMessage = true) => {
      setPrefs(next);
      try {
        window.localStorage.setItem(NITNEM_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      if (user?.id) {
        try {
          const headers = await getFreshAuthHeaders();
          const res = await fetch("/api/workspace", {
            method: "PATCH",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({ nitnem_prefs: next }),
          });
          if (res.ok && showMessage) {
            setSyncNotice(t("status.saved_workspace"));
            window.setTimeout(() => setSyncNotice(null), 2200);
          }
          return;
        } catch {
          // fallback cleanly
        }
      }
      if (showMessage) {
        setSyncNotice(t("status.saved_guest"));
        window.setTimeout(() => setSyncNotice(null), 2200);
      }
    },
    [user?.id, t]
  );

  // Hydrate guest / signed-in workspace prefs
  useEffect(() => {
    setPrefs(readLocalNitnemPrefs());
  }, []);

  useEffect(() => {
    if (!authReady || !user?.id) return;
    let active = true;
    void (async () => {
      try {
        const headers = await getFreshAuthHeaders();
        const res = await fetch("/api/workspace", { headers, cache: "no-store" });
        if (!res.ok || !active) return;
        const data = await res.json();
        const wsPrefs = data?.workspace?.nitnem_prefs;
        if (wsPrefs && active) {
          const sanitized = sanitizeNitnemPrefs(wsPrefs, DEFAULT_PREFS);
          const local = readLocalNitnemPrefs();
          if (
            sanitized.custom_collections.length === 0 &&
            local.custom_collections.length > 0
          ) {
            void persistPrefs(
              { ...sanitized, custom_collections: local.custom_collections },
              false
            );
            return;
          }
          setPrefs(sanitized);
          window.localStorage.setItem(
            NITNEM_STORAGE_KEY,
            JSON.stringify(sanitized)
          );
        }
      } catch {
        // non-fatal
      }
    })();
    return () => {
      active = false;
    };
  }, [authReady, user?.id, persistPrefs]);

  // Fetch Bani verses via verified /api/banidb endpoint
  useEffect(() => {
    let active = true;
    setLoadingBani(true);
    setBaniNotice(null);
    void (async () => {
      try {
        const res = await fetch(`/api/banidb?baniId=${selectedBaniId}`, {
          cache: "force-cache",
        });
        const data = (await res.json()) as BaniPayloadResponse;
        if (!active) return;
        setBaniData(data);
        if (data.source === "curated-archive") {
          setBaniNotice(t("status.load_error"));
        }
      } catch {
        if (active) setBaniNotice(t("status.load_error"));
      } finally {
        if (active) setLoadingBani(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedBaniId, t]);

  // Escape exits distraction-free fullscreen cleanly
  useEffect(() => {
    if (!fullscreenMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreenMode(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullscreenMode]);

  const activeBaniMeta: NitnemBaniEntry =
    NITNEM_BANIS.find((b) => b.baniId === selectedBaniId) || NITNEM_BANIS[0];

  const activeTraditionMeta =
    NITNEM_TRADITIONS.find((tr) => tr.id === prefs.tradition) ||
    NITNEM_TRADITIONS[0];

  const rawSections = baniData?.sections || [];

  // Apply BaniDB authentic tradition metadata without fabricating missing verses
  const filteredSections = useMemo(() => {
    if (prefs.tradition === "all" || rawSections.length === 0) return rawSections;
    const checkVerse = (v: NormalizedVerse) => {
      if (prefs.tradition === "sgpc") return v.existsSGPC !== false;
      if (prefs.tradition === "taksal") return v.existsTaksal !== false;
      if (prefs.tradition === "buddha_dal") return v.existsBuddhaDal !== false;
      return true;
    };
    const filtered = rawSections
      .map((sec) => ({
        ...sec,
        verses: sec.verses.filter(checkVerse),
      }))
      .filter((sec) => sec.verses.length > 0);
    return filtered.length > 0 ? filtered : rawSections;
  }, [rawSections, prefs.tradition]);

  const safeSectionIdx = Math.max(
    1,
    Math.min(sectionIdx, Math.max(1, filteredSections.length))
  );
  const currentSection =
    filteredSections[safeSectionIdx - 1] || filteredSections[0] || null;

  // Save reading position automatically when changing section or Bani
  const updateReadingPosition = useCallback(
    (nextBaniId: number, nextSection: number, nextTitle: string) => {
      const nextPrefs: WorkspaceNitnemPrefs = {
        ...prefs,
        last_position: {
          bani_id: nextBaniId,
          section_index: nextSection,
          bani_title: nextTitle,
          updated_at: new Date().toISOString(),
        },
      };
      void persistPrefs(nextPrefs, false);
    },
    [prefs, persistPrefs]
  );

  const selectBani = (entry: NitnemBaniEntry, targetSection = 1) => {
    setSelectedBaniId(entry.baniId);
    setActiveSlot(entry.slot);
    setSectionIdx(targetSection);
    updateReadingPosition(entry.baniId, targetSection, entry.titleEn);
  };

  const changeSection = (nextIdx: number) => {
    const bounded = Math.max(1, Math.min(filteredSections.length, nextIdx));
    setSectionIdx(bounded);
    updateReadingPosition(
      selectedBaniId,
      bounded,
      activeBaniMeta.titleEn
    );
  };

  // Match authentic audio recordings in Kirtan Library when available
  const matchingAudioTrack = useMemo(() => {
    const list = drivePlayer?.tracks || [];
    if (list.length === 0) return null;
    const kws = activeBaniMeta.keywords;
    return (
      list.find((tr) => {
        const hay = `${tr.title} ${tr.raagName || ""} ${tr.shabadTitle || ""}`.toLowerCase();
        return kws.some((k) => hay.includes(k.toLowerCase()));
      }) || null
    );
  }, [drivePlayer?.tracks, activeBaniMeta.keywords]);

  const isMatchedTrackPlaying = Boolean(
    matchingAudioTrack &&
      drivePlayer?.activeTrack?.id === matchingAudioTrack.id &&
      drivePlayer?.isPlaying
  );

  // Custom collection handlers
  const createCollection = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newCollectionName.trim().slice(0, 80);
    if (!cleanName) return;
    const col: NitnemCustomCollection = {
      id: `ncol-${Date.now()}`,
      name: cleanName,
      bani_ids: [selectedBaniId],
    };
    setNewCollectionName("");
    setSelectedCollectionId(col.id);
    void persistPrefs({
      ...prefs,
      custom_collections: [...prefs.custom_collections, col].slice(0, 15),
    });
  };

  const toggleBaniInCollection = (colId: string, baniId: number) => {
    const nextCols = prefs.custom_collections.map((c) => {
      if (c.id !== colId) return c;
      const exists = c.bani_ids.includes(baniId);
      return {
        ...c,
        bani_ids: exists
          ? c.bani_ids.filter((id) => id !== baniId)
          : [...c.bani_ids, baniId],
      };
    });
    void persistPrefs({ ...prefs, custom_collections: nextCols });
  };

  const deleteCollection = (colId: string) => {
    const nextCols = prefs.custom_collections.filter((c) => c.id !== colId);
    if (selectedCollectionId === colId) setSelectedCollectionId(null);
    void persistPrefs({ ...prefs, custom_collections: nextCols });
  };

  // Optional local reminder (explicit opt-in permission)
  const toggleReminder = async () => {
    const nextEnable = !prefs.reminder_enabled;
    if (nextEnable && typeof window !== "undefined" && "Notification" in window) {
      if (Notification.permission === "default") {
        try {
          const perm = await Notification.requestPermission();
          if (perm !== "granted") {
            setReminderStatus(
              `Saved quietly in-app for ${prefs.reminder_time} (browser notifications declined).`
            );
          } else {
            setReminderStatus(
              `Local reminder enabled for ${prefs.reminder_time} when tab is open.`
            );
          }
        } catch {
          setReminderStatus(`Saved locally for ${prefs.reminder_time}.`);
        }
      } else if (Notification.permission === "denied") {
        setReminderStatus(
          `Saved quietly in-app for ${prefs.reminder_time} (browser alerts blocked).`
        );
      } else {
        setReminderStatus(`Local reminder active for ${prefs.reminder_time}.`);
      }
    } else if (!nextEnable) {
      setReminderStatus("Local reminder turned off.");
    } else {
      setReminderStatus(`Reminder time ${prefs.reminder_time} saved locally.`);
    }
    void persistPrefs({ ...prefs, reminder_enabled: nextEnable });
  };

  const fontSizeClass =
    fontSize === "sm"
      ? "text-lg sm:text-xl"
      : fontSize === "md"
        ? "text-xl sm:text-2xl"
        : fontSize === "lg"
          ? "text-2xl sm:text-3xl"
          : "text-3xl sm:text-4xl";

  const spacingClass =
    lineSpacing === "normal"
      ? "leading-[1.75] space-y-3"
      : lineSpacing === "relaxed"
        ? "leading-[1.95] space-y-5"
        : "leading-[2.15] space-y-7";

  const widthClass =
    readingWidth === "narrow"
      ? "max-w-2xl"
      : readingWidth === "comfortable"
        ? "max-w-4xl"
        : "max-w-6xl";

  const banisInSlot = NITNEM_BANIS.filter((b) => b.slot === activeSlot);

  const readerCard = (
    <div
      style={{
        backgroundColor: fullscreenMode ? "var(--bg-primary)" : "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
      className={
        fullscreenMode
          ? "fixed inset-0 z-[950] overflow-y-auto px-4 py-6 sm:px-8"
          : "rounded-3xl border p-4 sm:p-7 space-y-6"
      }
    >
      <div className={`mx-auto ${widthClass} space-y-6`}>
        {/* Reader Header & Distraction-free Controls */}
        <div
          style={{ borderColor: "var(--border-subtle)" }}
          className="flex flex-wrap items-center justify-between gap-3 border-b pb-4"
        >
          <div className="space-y-0.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#C59B27]">
              {activeBaniMeta.sourceRef}
            </p>
            <h2 className="font-serif text-xl sm:text-2xl font-bold flex flex-wrap items-center gap-2">
              <span lang="pa" className="font-gurmukhi">
                {baniData?.baniInfo?.nameGurmukhi || activeBaniMeta.titlePa}
              </span>
              <span className="opacity-70 text-base sm:text-lg">
                · {activeBaniMeta.titleEn}
              </span>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Script Toggle: Pad Chhed / Larivaar */}
            <div
              role="group"
              aria-label="Script format"
              style={{ borderColor: "var(--border-subtle)" }}
              className="inline-flex rounded-xl border p-0.5"
            >
              {(["pad_chhed", "larivaar"] as const).map((mode) => {
                const active = scriptMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setScriptMode(mode)}
                    aria-pressed={active}
                    style={{
                      backgroundColor: active
                        ? "var(--accent-primary)"
                        : "transparent",
                      color: active ? "var(--cta-text)" : "var(--text-primary)",
                    }}
                    className="min-h-[38px] rounded-lg px-3 py-1 text-xs font-bold"
                  >
                    {mode === "pad_chhed" ? t("nitnem.pad_chhed") : t("nitnem.larivaar")}
                  </button>
                );
              })}
            </div>

            {matchingAudioTrack && drivePlayer ? (
              <button
                type="button"
                onClick={() =>
                  isMatchedTrackPlaying
                    ? drivePlayer.togglePlayPause()
                    : drivePlayer.playTrack(matchingAudioTrack)
                }
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold hover:border-[#C59B27]"
              >
                {isMatchedTrackPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5 text-[#C59B27]" /> Pause Audio
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 text-[#C59B27]" /> Play Recording
                  </>
                )}
              </button>
            ) : (
              <Link
                href="/granths?tab=kirtan"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold hover:border-[#C59B27]"
              >
                <Headphones className="h-3.5 w-3.5 text-[#C59B27]" /> Audio Library
              </Link>
            )}

            <button
              type="button"
              onClick={() => setFullscreenMode((v) => !v)}
              style={{
                backgroundColor: fullscreenMode
                  ? "var(--accent-primary)"
                  : "var(--bg-tertiary)",
                color: fullscreenMode ? "var(--cta-text)" : "var(--text-primary)",
                borderColor: "var(--border-subtle)",
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold hover:border-[#C59B27]"
            >
              {fullscreenMode ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" /> {t("nitnem.exit_fullscreen")}
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" /> {t("nitnem.fullscreen")}
                </>
              )}
            </button>
          </div>
        </div>

        {/* Reading Comfort Bar: Font Size, Line Spacing, Width, Translations */}
        <div
          style={{
            backgroundColor: "var(--bg-tertiary)",
            borderColor: "var(--border-subtle)",
          }}
          className="rounded-2xl border p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold opacity-75">Size:</span>
            {(["sm", "md", "lg", "xl"] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setFontSize(sz)}
                aria-pressed={fontSize === sz}
                style={{
                  backgroundColor:
                    fontSize === sz ? "var(--accent-primary)" : "var(--bg-surface)",
                  color: fontSize === sz ? "var(--cta-text)" : "var(--text-primary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="min-h-[34px] rounded-lg border px-2.5 py-1 uppercase font-bold"
              >
                {sz}
              </button>
            ))}

            <span className="font-semibold opacity-75 ml-1">Spacing:</span>
            {(["normal", "relaxed", "spacious"] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setLineSpacing(sp)}
                aria-pressed={lineSpacing === sp}
                style={{
                  backgroundColor:
                    lineSpacing === sp ? "var(--accent-primary)" : "var(--bg-surface)",
                  color: lineSpacing === sp ? "var(--cta-text)" : "var(--text-primary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="min-h-[34px] rounded-lg border px-2.5 py-1 capitalize font-semibold"
              >
                {sp}
              </button>
            ))}

            <span className="font-semibold opacity-75 ml-1">Width:</span>
            {(["narrow", "comfortable", "wide"] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setReadingWidth(w)}
                aria-pressed={readingWidth === w}
                style={{
                  backgroundColor:
                    readingWidth === w ? "var(--accent-primary)" : "var(--bg-surface)",
                  color: readingWidth === w ? "var(--cta-text)" : "var(--text-primary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="min-h-[34px] rounded-lg border px-2.5 py-1 capitalize font-semibold"
              >
                {w}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              {
                label: t("nitnem.transliteration"),
                active: showTransliteration,
                toggle: () => setShowTransliteration((v) => !v),
              },
              {
                label: t("nitnem.english"),
                active: showEnglish,
                toggle: () => setShowEnglish((v) => !v),
              },
              {
                label: t("nitnem.punjabi_viakhia"),
                active: showPunjabiViakhia,
                toggle: () => setShowPunjabiViakhia((v) => !v),
              },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={opt.toggle}
                aria-pressed={opt.active}
                style={{
                  backgroundColor: opt.active
                    ? "var(--accent-primary)"
                    : "var(--bg-surface)",
                  color: opt.active ? "var(--cta-text)" : "var(--text-primary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="min-h-[34px] rounded-lg border px-2.5 py-1 font-semibold"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Source & Audio Timing Transparency */}
        <div
          style={{ color: "var(--theme-text-muted)" }}
          className="text-xs flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            {scriptMode === "pad_chhed"
              ? t("nitnem.word_hint")
              : "Continuous Larivaar script preserved cleanly."}
          </span>
          <span>
            Audio verse highlighting is disabled unless verified timing metadata is attached.
          </span>
        </div>

        {baniNotice && (
          <p
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-xl border px-3 py-2 text-xs"
          >
            {baniNotice}
          </p>
        )}

        {/* Section Navigator */}
        {filteredSections.length > 1 && (
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={safeSectionIdx <= 1}
              onClick={() => changeSection(safeSectionIdx - 1)}
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold disabled:opacity-40 hover:border-[#C59B27]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Previous Pauri
            </button>
            <div className="text-center">
              <span lang="pa" className="font-gurmukhi font-bold text-sm">
                {currentSection?.gurmukhiTitle}
              </span>
              <span
                style={{ color: "var(--theme-text-muted)" }}
                className="block text-xs"
              >
                {currentSection?.title} ({safeSectionIdx} / {filteredSections.length})
              </span>
            </div>
            <button
              type="button"
              disabled={safeSectionIdx >= filteredSections.length}
              onClick={() => changeSection(safeSectionIdx + 1)}
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold disabled:opacity-40 hover:border-[#C59B27]"
            >
              Next Pauri <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Verses */}
        {loadingBani ? (
          <div className="py-12 text-center space-y-2 text-sm opacity-75">
            <p>{t("status.loading_banis")}</p>
          </div>
        ) : currentSection ? (
          <div className={spacingClass}>
            {currentSection.verses.map((v) => {
              const tokens =
                scriptMode === "pad_chhed"
                  ? v.gurmukhiUnicode.split(/\s+/).filter(Boolean)
                  : [];
              return (
                <article
                  key={v.verseId}
                  style={{ borderColor: "var(--border-subtle)" }}
                  className="rounded-2xl border p-4 sm:p-5 space-y-2"
                >
                  {scriptMode === "pad_chhed" ? (
                    <p
                      lang="pa"
                      className={`font-gurmukhi font-semibold ${fontSizeClass} leading-[1.9] flex flex-wrap gap-x-2 gap-y-1`}
                    >
                      {tokens.map((tok, i) => (
                        <button
                          key={`${v.verseId}-${i}`}
                          type="button"
                          onClick={() =>
                            setInspectedWord({
                              word: tok,
                              line: v.gurmukhiUnicode,
                              ang: v.pageNo,
                            })
                          }
                          className="rounded px-0.5 hover:bg-amber-400/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27] transition-colors text-left"
                          title="Inspect word meaning"
                        >
                          {tok}
                        </button>
                      ))}
                    </p>
                  ) : (
                    <p
                      lang="pa"
                      className={`font-gurmukhi font-semibold ${fontSizeClass} leading-[1.95] break-words`}
                    >
                      {v.larivaarUnicode}
                    </p>
                  )}

                  {showTransliteration && v.transliteration && (
                    <p
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-sm italic leading-relaxed"
                    >
                      {v.transliteration}
                    </p>
                  )}

                  {showEnglish && v.englishTranslation && (
                    <p className="text-sm sm:text-base leading-relaxed">
                      {v.englishTranslation}
                    </p>
                  )}

                  {showPunjabiViakhia && v.punjabiViakhia && (
                    <p
                      lang="pa"
                      style={{ color: "var(--theme-text-muted)" }}
                      className="font-gurmukhi text-sm leading-relaxed border-t pt-2"
                    >
                      {v.punjabiViakhia}
                    </p>
                  )}

                  <div
                    style={{ color: "var(--theme-text-muted)" }}
                    className="text-[11px] flex items-center justify-between pt-1 opacity-75"
                  >
                    <span>
                      {v.writer} · {v.raag}
                    </span>
                    <span>Ang {v.pageNo}</span>
                  </div>
                </article>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 mx-auto w-full max-w-[1440px] px-3 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
        <CmsSection
          sectionKey="nitnem.hero"
          label="Personal Nitnem Sanctuary Header"
          defaultOrder={0}
          className="space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2 max-w-3xl">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#C59B27]">
                Daily Gurbani Study · No Streaks or Competition
              </p>
              <h1 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight">
                <CmsText
                  slotKey="nitnem.hero.title"
                  label="Nitnem Title"
                  as="span"
                  defaultText="Personal Nitnem Sanctuary"
                  defaultTextPa={t("nitnem.title")}
                />
              </h1>
              <p
                style={{ color: "var(--theme-text-muted)" }}
                className="text-sm sm:text-base leading-relaxed"
              >
                <CmsText
                  slotKey="nitnem.hero.subtitle"
                  label="Nitnem Subtitle"
                  as="span"
                  defaultText="Calm daily Gurbani reading using verified BaniDB texts, Pad Chhed and Larivaar modes, and private Workspace sync."
                  defaultTextPa={t("nitnem.subtitle")}
                />
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCollectionsPanel((v) => !v)}
                aria-expanded={showCollectionsPanel}
                style={{
                  backgroundColor: showCollectionsPanel
                    ? "var(--accent-primary)"
                    : "var(--bg-surface)",
                  color: showCollectionsPanel
                    ? "var(--cta-text)"
                    : "var(--text-primary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold hover:border-[#C59B27]"
              >
                <FolderPlus className="h-4 w-4 shrink-0" />
                <span>{t("nitnem.custom")}</span>
              </button>
            </div>
          </div>

          {syncNotice && (
            <p
              role="status"
              aria-live="polite"
              className="text-xs font-semibold text-emerald-500"
            >
              {syncNotice}
            </p>
          )}

          {/* Resume Previous Reading Banner */}
          {prefs.last_position &&
            (prefs.last_position.bani_id !== selectedBaniId ||
              prefs.last_position.section_index !== safeSectionIdx) && (
              <div
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <span>
                  {t("nitnem.resume_banner")}:{" "}
                  <strong>
                    {prefs.last_position.bani_title} · Section{" "}
                    {prefs.last_position.section_index}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const found =
                      NITNEM_BANIS.find(
                        (b) => b.baniId === prefs.last_position?.bani_id
                      ) || NITNEM_BANIS[0];
                    selectBani(found, prefs.last_position?.section_index || 1);
                  }}
                  style={{
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                  }}
                  className="min-h-[38px] rounded-xl px-3.5 py-1.5 font-bold hover:brightness-105"
                >
                  Resume Reading
                </button>
              </div>
            )}

          {/* Tradition Selector + Optional Quiet Reminder */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="lg:col-span-2 rounded-2xl border p-4 space-y-2.5"
            >
              <label
                htmlFor="nitnem-tradition-select"
                className="text-xs font-bold uppercase tracking-wider text-[#C59B27] block"
              >
                {t("nitnem.tradition_label")}
              </label>
              <div className="flex flex-wrap gap-2">
                {NITNEM_TRADITIONS.map((tr) => {
                  const active = prefs.tradition === tr.id;
                  return (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() =>
                        void persistPrefs({ ...prefs, tradition: tr.id })
                      }
                      aria-pressed={active}
                      style={{
                        backgroundColor: active
                          ? "var(--accent-primary)"
                          : "var(--bg-tertiary)",
                        color: active ? "var(--cta-text)" : "var(--text-primary)",
                        borderColor: active
                          ? "var(--accent-primary)"
                          : "var(--border-subtle)",
                      }}
                      className="min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-semibold hover:border-[#C59B27]"
                    >
                      {locale === "pa" ? tr.labelPa : tr.label}
                    </button>
                  );
                })}
              </div>
              <p
                style={{ color: "var(--theme-text-muted)" }}
                className="text-xs leading-relaxed"
              >
                {activeTraditionMeta.summary} {activeTraditionMeta.scholarlyNote}
              </p>
            </div>

            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-2xl border p-4 space-y-2.5"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-[#C59B27] flex items-center gap-1.5">
                <Bell className="h-3.5 w-3.5" />
                {t("nitnem.reminder_title")}
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  aria-label="Reminder time"
                  value={prefs.reminder_time}
                  onChange={(e) =>
                    void persistPrefs({
                      ...prefs,
                      reminder_time: e.target.value,
                    })
                  }
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="min-h-[40px] rounded-xl border px-2.5 py-1 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => void toggleReminder()}
                  aria-pressed={prefs.reminder_enabled}
                  style={{
                    backgroundColor: prefs.reminder_enabled
                      ? "var(--accent-primary)"
                      : "var(--bg-tertiary)",
                    color: prefs.reminder_enabled
                      ? "var(--cta-text)"
                      : "var(--text-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="min-h-[40px] flex-1 rounded-xl border px-3 py-1.5 text-xs font-bold"
                >
                  {prefs.reminder_enabled ? "Reminder Enabled" : "Enable Reminder"}
                </button>
              </div>
              <p style={{ color: "var(--theme-text-muted)" }} className="text-[11px]">
                {reminderStatus ||
                  "Optional local reminder only requests notification permission if you enable it."}
              </p>
            </div>
          </div>

          {/* Custom Personal Bani Collections Drawer */}
          {showCollectionsPanel && (
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-2xl border p-4 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold">{t("nitnem.custom")}</h2>
                  <p style={{ color: "var(--theme-text-muted)" }} className="text-xs">
                    Assemble personal morning, evening, or contemplation Bani sets saved cleanly across visits.
                  </p>
                </div>
                <form onSubmit={createCollection} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newCollectionName}
                    onChange={(e) => setNewCollectionName(e.target.value)}
                    placeholder="Collection name (e.g. Amritvela Focus)"
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="min-h-[40px] rounded-xl border px-3 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    style={{
                      backgroundColor: "var(--accent-primary)",
                      color: "var(--cta-text)",
                    }}
                    className="min-h-[40px] inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-bold"
                  >
                    <Plus className="h-3.5 w-3.5" /> Create
                  </button>
                </form>
              </div>

              {prefs.custom_collections.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {prefs.custom_collections.map((col) => (
                    <div
                      key={col.id}
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="rounded-xl border p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs">{col.name}</span>
                        <button
                          type="button"
                          onClick={() => deleteCollection(col.id)}
                          aria-label={`Delete collection ${col.name}`}
                          className="text-xs opacity-70 hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {NITNEM_BANIS.map((b) => {
                          const included = col.bani_ids.includes(b.baniId);
                          return (
                            <button
                              key={b.baniId}
                              type="button"
                              onClick={() =>
                                toggleBaniInCollection(col.id, b.baniId)
                              }
                              style={{
                                backgroundColor: included
                                  ? "var(--accent-primary)"
                                  : "var(--bg-surface)",
                                color: included
                                  ? "var(--cta-text)"
                                  : "var(--text-primary)",
                                borderColor: "var(--border-subtle)",
                              }}
                              className="rounded-lg border px-2 py-1 text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              {included && <Check className="h-3 w-3" />}
                              <span>{b.titleEn}</span>
                            </button>
                          );
                        })}
                      </div>
                      {col.bani_ids.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const firstId = col.bani_ids[0];
                            const found =
                              NITNEM_BANIS.find((b) => b.baniId === firstId) ||
                              NITNEM_BANIS[0];
                            selectBani(found, 1);
                          }}
                          className="text-xs font-bold text-[#C59B27] hover:underline"
                        >
                          Open Collection Banis →
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Morning / Evening / Night / Study Time Slots & Bani Selector */}
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {NITNEM_TIME_SLOTS.map((slot) => {
                const active = activeSlot === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => {
                      setActiveSlot(slot.id);
                      const first = NITNEM_BANIS.find((b) => b.slot === slot.id);
                      if (first) selectBani(first, 1);
                    }}
                    aria-pressed={active}
                    style={{
                      backgroundColor: active
                        ? "var(--accent-primary)"
                        : "var(--bg-surface)",
                      color: active ? "var(--cta-text)" : "var(--text-primary)",
                      borderColor: active
                        ? "var(--accent-primary)"
                        : "var(--border-subtle)",
                    }}
                    className="min-h-[44px] rounded-xl border px-4 py-2 text-xs sm:text-sm font-bold hover:border-[#C59B27]"
                  >
                    {locale === "pa" ? slot.labelPa : slot.labelEn}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-2">
              {banisInSlot.map((bani) => {
                const active = selectedBaniId === bani.baniId;
                return (
                  <button
                    key={bani.baniId}
                    type="button"
                    onClick={() => selectBani(bani, 1)}
                    aria-pressed={active}
                    style={{
                      backgroundColor: active
                        ? "var(--bg-tertiary)"
                        : "var(--bg-surface)",
                      borderColor: active
                        ? "var(--accent-primary)"
                        : "var(--border-subtle)",
                    }}
                    className="min-h-[44px] rounded-xl border px-3.5 py-2 text-left text-xs hover:border-[#C59B27] flex items-center gap-2"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-[#C59B27] shrink-0" />
                    <div>
                      <span className="font-bold block">
                        {locale === "pa" ? bani.titlePa : bani.titleEn}
                      </span>
                      <span
                        lang="pa"
                        style={{ color: "var(--theme-text-muted)" }}
                        className="font-gurmukhi text-[11px]"
                      >
                        {locale === "pa" ? bani.titleEn : bani.titlePa}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </CmsSection>

        {readerCard}
      </main>
      <Footer />

      <WordExplorerDrawer
        word={inspectedWord?.word || null}
        contextLine={inspectedWord?.line}
        contextAng={inspectedWord?.ang}
        onClose={() => setInspectedWord(null)}
      />
    </div>
  );
}
