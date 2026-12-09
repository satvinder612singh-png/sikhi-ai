"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  Clock,
  ExternalLink,
  FolderPlus,
  Headphones,
  History,
  Info,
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
import { getFirebaseAuth } from "@/lib/firebase/client";
import {
  NITNEM_BANIS,
  NITNEM_STUDY_MODES,
  NITNEM_TIME_SLOTS,
  type NitnemBaniEntry,
  type NitnemTimeSlot,
} from "@/lib/nitnem-data";
import {
  sanitizeNitnemPrefs,
  type NitnemCustomCollection,
  type NitnemHistoryEntry,
  type NitnemReadingControls,
  type WorkspaceNitnemPrefs,
} from "@/lib/user-workspace";
import type { NitnemScriptureEdition } from "@/lib/nitnem-scripture/types";
import { WordExplorerDrawer } from "@/components/dictionary/word-explorer-drawer";

const NITNEM_STORAGE_KEY = "learnsikhi_nitnem_guest_v3";
const PREVIOUS_GUEST_STORAGE_KEY = "learnsikhi_nitnem_guest_v2";

const DEFAULT_READING_CONTROLS: NitnemReadingControls = {
  script_mode: "pad_chhed",
  font_size: "lg",
  line_spacing: "relaxed",
  reading_width: "comfortable",
  show_transliteration: true,
  show_english: true,
  show_punjabi_viakhia: false,
};

const DEFAULT_PREFS: WorkspaceNitnemPrefs = {
  tradition: "complete",
  custom_collections: [],
  reading_controls: DEFAULT_READING_CONTROLS,
  reading_history: [],
  reminder_enabled: false,
  reminder_time: "05:30",
};

function readLocalNitnemPrefs(): WorkspaceNitnemPrefs {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(NITNEM_STORAGE_KEY) ??
      window.localStorage.getItem(PREVIOUS_GUEST_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    return sanitizeNitnemPrefs(JSON.parse(raw), DEFAULT_PREFS);
  } catch {
    return DEFAULT_PREFS;
  }
}

export function NitnemSanctuary({
  scripture,
}: {
  scripture: readonly NitnemScriptureEdition[];
}) {
  const { user, authReady } = useAuth();
  return (
    <NitnemForAccount
      key={JSON.stringify([authReady, user?.id])}
      scripture={scripture}
    />
  );
}

function NitnemForAccount({
  scripture,
}: {
  scripture: readonly NitnemScriptureEdition[];
}) {
  const { user, authReady } = useAuth();
  const { locale, t } = useLocale();
  const drivePlayer = useKirtanPlayerOptional();

  const [activeSlot, setActiveSlot] = useState<NitnemTimeSlot>("morning");
  const [selectedBaniId, setSelectedBaniId] = useState<number>(2);
  const [sectionIdx, setSectionIdx] = useState<number>(1);
  // Reading comfort controls (initialized deterministically, persisted in prefs)
  const [controls, setControls] = useState<NitnemReadingControls>(
    DEFAULT_READING_CONTROLS
  );
  const [fullscreenMode, setFullscreenMode] = useState<boolean>(false);

  // Personal collections, reading history & reminder state
  const [prefs, setPrefs] = useState<WorkspaceNitnemPrefs>(DEFAULT_PREFS);
  const prefsRef = useRef<WorkspaceNitnemPrefs>(DEFAULT_PREFS);
  prefsRef.current = prefs;

  const [newCollectionName, setNewCollectionName] = useState("");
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
      prefsRef.current = next;
      if (!authReady) return;
      if (!user?.id) {
        try {
          window.localStorage.setItem(NITNEM_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore quota errors
        }
      } else {
        try {
          const account = getFirebaseAuth()?.currentUser;
          if (account?.uid !== user.id) return;
          const token = await account.getIdToken();
          if (!token || getFirebaseAuth()?.currentUser?.uid !== user.id) return;
          const res = await fetch("/api/workspace", {
            method: "PATCH",
            credentials: "omit",
            headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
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
      if (showMessage && !user?.id) {
        setSyncNotice(t("status.saved_guest"));
        window.setTimeout(() => setSyncNotice(null), 2200);
      }
    },
    [authReady, user?.id, t]
  );

  // Hydrate guest / signed-in workspace preferences
  useEffect(() => {
    if (authReady && !user?.id) {
      const local = readLocalNitnemPrefs();
      setPrefs(local);
      if (local.reading_controls) setControls(local.reading_controls);
    }
  }, [authReady, user?.id]);

  useEffect(() => {
    if (!authReady || !user?.id) return;
    const controller = new AbortController();
    let active = true;
    void (async () => {
      try {
        const account = getFirebaseAuth()?.currentUser;
        if (account?.uid !== user.id) return;
        const token = await account.getIdToken();
        if (!active || !token || getFirebaseAuth()?.currentUser?.uid !== user.id) return;
        const res = await fetch("/api/workspace", {
          credentials: "omit",
          headers: { Authorization: "Bearer " + token },
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok || !active) return;
        const data = await res.json();
        const wsPrefs = data?.workspace?.nitnem_prefs;
        if (wsPrefs && active) {
          const sanitized = sanitizeNitnemPrefs(wsPrefs, DEFAULT_PREFS);
          setPrefs(sanitized);
          if (sanitized.reading_controls) setControls(sanitized.reading_controls);
        }
      } catch {
        // non-fatal
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [authReady, user?.id]);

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

  const activeStudyModeMeta =
    NITNEM_STUDY_MODES.find((m) => m.id === prefs.tradition) ||
    NITNEM_STUDY_MODES[0];

  const edition = scripture.find((item) => item.baniId === selectedBaniId);
  const rawSections = edition?.sections ?? [];

  const safeSectionIdx = Math.max(
    1,
    Math.min(sectionIdx, Math.max(1, rawSections.length))
  );
  const currentSection =
    rawSections[safeSectionIdx - 1] || rawSections[0] || null;

  const updateControls = useCallback(
    (patch: Partial<NitnemReadingControls>) => {
      const nextControls: NitnemReadingControls = { ...controls, ...patch };
      setControls(nextControls);
      void persistPrefs(
        {
          ...prefsRef.current,
          reading_controls: nextControls,
        },
        false
      );
    },
    [controls, persistPrefs]
  );

  const recordBaniVisit = useCallback(
    (nextBaniId: number, nextSection: number, nextTitle: string) => {
      const nowIso = new Date().toISOString();
      const prevHist = prefsRef.current.reading_history || [];
      const nextEntry: NitnemHistoryEntry = {
        bani_id: nextBaniId,
        bani_title: nextTitle,
        section_index: nextSection,
        visited_at: nowIso,
      };
      const mergedHist = [
        nextEntry,
        ...prevHist.filter((h) => h.bani_id !== nextBaniId),
      ].slice(0, 12);

      const nextPrefs: WorkspaceNitnemPrefs = {
        ...prefsRef.current,
        last_position: {
          bani_id: nextBaniId,
          section_index: nextSection,
          bani_title: nextTitle,
          updated_at: nowIso,
        },
        reading_history: mergedHist,
      };
      void persistPrefs(nextPrefs, false);
    },
    [persistPrefs]
  );

  const selectBani = (entry: NitnemBaniEntry, targetSection = 1, keepSlot = false) => {
    setSelectedBaniId(entry.baniId);
    setFullscreenMode(false);
    setInspectedWord(null);
    if (!keepSlot) setActiveSlot(entry.slot);
    setSectionIdx(targetSection);
    recordBaniVisit(entry.baniId, targetSection, entry.titleEn);
  };

  const changeSection = (nextIdx: number) => {
    const bounded = Math.max(1, Math.min(rawSections.length, nextIdx));
    setSectionIdx(bounded);
    recordBaniVisit(selectedBaniId, bounded, activeBaniMeta.titleEn);
  };

  // Match authentic Kirtan recordings when available in Kirtan Sanctuary or Google Drive
  const matchingAudioTracks = useMemo(() => {
    const list = drivePlayer?.tracks || [];
    if (list.length === 0) return [];
    const kws = activeBaniMeta.keywords;
    return list
      .filter((tr) => {
        const fields = [tr.title, tr.shabadTitle || "", tr.raagName || ""].map(
          (value) =>
            " " + value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() + " "
        );
        return kws.some((keyword) =>
          fields.some((value) => value.includes(" " + keyword + " "))
        );
      })
      .slice(0, 6);
  }, [drivePlayer?.tracks, activeBaniMeta.keywords]);

  const activeBaniIndex = NITNEM_BANIS.findIndex(
    (b) => b.baniId === activeBaniMeta.baniId
  );
  const prevBaniMeta =
    activeBaniIndex > 0 ? NITNEM_BANIS[activeBaniIndex - 1] : null;
  const nextBaniMeta =
    activeBaniIndex >= 0 && activeBaniIndex < NITNEM_BANIS.length - 1
      ? NITNEM_BANIS[activeBaniIndex + 1]
      : null;

  const primaryAudioTrack = matchingAudioTracks[0] || null;
  const isMatchedTrackPlaying = Boolean(
    primaryAudioTrack &&
      drivePlayer?.activeTrack?.id === primaryAudioTrack.id &&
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
    void persistPrefs({ ...prefs, custom_collections: nextCols });
  };

  // Optional local reminder (explicit opt-in notification permission)
  const toggleReminder = async () => {
    const nextEnable = !prefs.reminder_enabled;
    if (nextEnable && typeof window !== "undefined" && "Notification" in window) {
      if (Notification.permission === "default") {
        try {
          const perm = await Notification.requestPermission();
          setReminderStatus(
            perm === "granted"
              ? `Local reminder active for ${prefs.reminder_time}.`
              : `Saved quietly in-app for ${prefs.reminder_time} (browser alerts declined).`
          );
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
    controls.font_size === "sm"
      ? "text-lg sm:text-xl"
      : controls.font_size === "md"
        ? "text-xl sm:text-2xl"
        : controls.font_size === "lg"
          ? "text-2xl sm:text-3xl"
          : "text-3xl sm:text-4xl";

  const spacingClass =
    controls.line_spacing === "normal"
      ? "leading-[1.75] space-y-3"
      : controls.line_spacing === "relaxed"
        ? "leading-[1.95] space-y-5"
        : "leading-[2.15] space-y-7";

  const widthClass =
    controls.reading_width === "narrow"
      ? "max-w-2xl"
      : controls.reading_width === "comfortable"
        ? "max-w-4xl"
        : "max-w-6xl";

  const banisInSlot =
    activeSlot === "personal"
      ? []
      : NITNEM_BANIS.filter((b) => b.slot === activeSlot);

  const activeSlotMeta =
    NITNEM_TIME_SLOTS.find((s) => s.id === activeSlot) || NITNEM_TIME_SLOTS[0];

  const readerCard = (
    <section
      aria-label={activeBaniMeta.titleEn}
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
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#C59B27]">
              {locale === "pa" ? activeBaniMeta.sourceRefPa : activeBaniMeta.sourceRef}
            </p>
            <h2 className="font-serif text-xl sm:text-2xl font-bold flex flex-wrap items-center gap-2">
              <span lang="pa" className="font-gurmukhi">
                {activeBaniMeta.titlePa}
              </span>
              <span className="opacity-75 text-base sm:text-lg">
                · {activeBaniMeta.titleEn}
              </span>
            </h2>
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-xs"
            >
              {locale === "pa" ? activeBaniMeta.authorPa : activeBaniMeta.authorEn}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {edition && (
              <div
                role="group"
                aria-label="Script format"
                style={{ borderColor: "var(--border-subtle)" }}
                className="inline-flex rounded-xl border p-0.5"
              >
                {(["pad_chhed", "larivaar"] as const).map((mode) => {
                  const active = controls.script_mode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => updateControls({ script_mode: mode })}
                      aria-pressed={active}
                      style={{
                        backgroundColor: active
                          ? "var(--accent-primary)"
                          : "transparent",
                        color: active ? "var(--cta-text)" : "var(--text-primary)",
                      }}
                      className="min-h-[38px] rounded-lg px-3 py-1 text-xs font-bold"
                    >
                      {mode === "pad_chhed"
                        ? t("nitnem.pad_chhed")
                        : t("nitnem.larivaar")}
                    </button>
                  );
                })}
              </div>
            )}

            {primaryAudioTrack && drivePlayer ? (
              <button
                type="button"
                onClick={() =>
                  isMatchedTrackPlaying
                    ? drivePlayer.togglePlayPause()
                    : drivePlayer.playTrack(primaryAudioTrack)
                }
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold hover:border-[#C59B27]"
              >
                {isMatchedTrackPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5 text-[#C59B27]" />
                    <span>Pause Audio</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 text-[#C59B27]" />
                    <span>Play Matching Kirtan</span>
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
                <Headphones className="h-3.5 w-3.5 text-[#C59B27]" /> Audio Sanctuary
              </Link>
            )}

            {edition && (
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
            )}
          </div>
        </div>

        {edition && (
          <div
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-2xl border p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold opacity-75">
                {locale === "pa" ? "ਅੱਖਰ:" : "Size:"}
              </span>
              {(["sm", "md", "lg", "xl"] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => updateControls({ font_size: sz })}
                  aria-pressed={controls.font_size === sz}
                  style={{
                    backgroundColor:
                      controls.font_size === sz
                        ? "var(--accent-primary)"
                        : "var(--bg-surface)",
                    color:
                      controls.font_size === sz
                        ? "var(--cta-text)"
                        : "var(--text-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="min-h-[34px] rounded-lg border px-2.5 py-1 uppercase font-bold"
                >
                  {sz}
                </button>
              ))}

              <span className="font-semibold opacity-75 ml-1">
                {locale === "pa" ? "ਵਿੱਥ:" : "Spacing:"}
              </span>
              {(["normal", "relaxed", "spacious"] as const).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => updateControls({ line_spacing: sp })}
                  aria-pressed={controls.line_spacing === sp}
                  style={{
                    backgroundColor:
                      controls.line_spacing === sp
                        ? "var(--accent-primary)"
                        : "var(--bg-surface)",
                    color:
                      controls.line_spacing === sp
                        ? "var(--cta-text)"
                        : "var(--text-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="min-h-[34px] rounded-lg border px-2.5 py-1 capitalize font-semibold"
                >
                  {sp}
                </button>
              ))}

              <span className="font-semibold opacity-75 ml-1">
                {locale === "pa" ? "ਚੌੜਾਈ:" : "Width:"}
              </span>
              {(["narrow", "comfortable", "wide"] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => updateControls({ reading_width: w })}
                  aria-pressed={controls.reading_width === w}
                  style={{
                    backgroundColor:
                      controls.reading_width === w
                        ? "var(--accent-primary)"
                        : "var(--bg-surface)",
                    color:
                      controls.reading_width === w
                        ? "var(--cta-text)"
                        : "var(--text-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="min-h-[34px] rounded-lg border px-2.5 py-1 capitalize font-semibold"
                >
                  {w}
                </button>
              ))}
            </div>

          </div>
        )}

        {/* Documented Historical Variations & Sources Context */}
        <div
          style={{
            backgroundColor: "var(--bg-tertiary)",
            borderColor: "var(--border-subtle)",
          }}
          className="rounded-2xl border p-4 space-y-2"
        >
          <p className="text-xs font-bold uppercase tracking-wider text-[#C59B27] flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5" />
            {locale === "pa"
              ? "ਸਰੋਤ ਅਤੇ ਇਤਿਹਾਸਕ ਪਾਠ ਭੇਦ (ਸੁਤੰਤਰ ਖੋਜ)"
              : "Sources & Historical Recension Variations"}
          </p>
          <p
            lang={locale === "pa" ? "pa" : "en"}
            className="text-xs sm:text-sm leading-relaxed font-gurmukhi"
          >
            {locale === "pa"
              ? activeBaniMeta.historicalVariationsPa
              : activeBaniMeta.historicalVariationsEn}
          </p>
          {prefs.tradition === "comparative" && (
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-[11px] leading-relaxed"
            >
              {locale === "pa"
                ? "ਤੁਲਨਾਤਮਕ ਨੋਟ: ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ ਦੀ ਮੂਲ ਬਾਣੀ ਗੁਟਕਾ ਪ੍ਰਬੰਧਾਂ ਅਤੇ ਵਿਦਵਾਨਾਂ ਦੀਆਂ ਵਿਆਖਿਆਵਾਂ ਤੋਂ ਵੱਖਰੀ ਹੈ।"
                : "Comparative study reminder: Canonical Gurbani in Sri Guru Granth Sahib Ji is preserved distinctly from historical Gutka compilation orders and scholarly interpretations."}
            </p>
          )}
        </div>

        {/* Verified Permitted Audio Section */}
        {drivePlayer && (
          <div
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-2xl border p-4 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#C59B27] flex items-center gap-1.5">
                <Headphones className="h-3.5 w-3.5" />
                {locale === "pa"
                  ? "ਕੀਰਤਨ ਅਤੇ ਪਾਠ ਆਡੀਓ"
                  : "Sanctuary Kirtan & Paath Audio"}
              </p>
              <Link
                href="/granths?tab=kirtan"
                className="text-xs font-semibold text-[#C59B27] hover:underline"
              >
                {locale === "pa"
                  ? "ਪੂਰੀ ਕੀਰਤਨ ਲਾਇਬ੍ਰੇਰੀ →"
                  : "Open Full Kirtan Library →"}
              </Link>
            </div>

            {matchingAudioTracks.length > 0 ? (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  {matchingAudioTracks.map((track) => {
                    const isThisActive = drivePlayer.activeTrack?.id === track.id;
                    const playingThis = isThisActive && drivePlayer.isPlaying;
                    const bufferingThis = isThisActive && drivePlayer.isBuffering;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() =>
                          playingThis
                            ? drivePlayer.togglePlayPause()
                            : drivePlayer.playTrack(track)
                        }
                        style={{
                          backgroundColor: playingThis
                            ? "var(--accent-primary)"
                            : "var(--bg-surface)",
                          color: playingThis
                            ? "var(--cta-text)"
                            : "var(--text-primary)",
                          borderColor: isThisActive
                            ? "var(--accent-primary)"
                            : "var(--border-subtle)",
                        }}
                        className="min-h-[38px] inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold"
                      >
                        {playingThis ? (
                          <Pause className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <Play className="h-3.5 w-3.5 text-[#C59B27] shrink-0" />
                        )}
                        <span className="truncate max-w-[240px]">
                          {track.title}
                          {track.ragi ? ` · ${track.ragi}` : ""}
                          {bufferingThis ? " (Loading…)" : ""}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {drivePlayer.playbackError &&
                  matchingAudioTracks.some(
                    (t) => t.id === drivePlayer.activeTrack?.id
                  ) && (
                    <p role="alert" className="text-xs text-rose-500">
                      {drivePlayer.playbackError}
                    </p>
                  )}
              </div>
            ) : (
              <p
                style={{ color: "var(--theme-text-muted)" }}
                className="text-xs leading-relaxed"
              >
                {drivePlayer.loadingTracks
                  ? "Loading Sanctuary Kirtan & Google Drive recordings…"
                  : drivePlayer.tracks.length > 0
                    ? "No recording of this composition is listed. Browse the Kirtan Library for other recordings."
                    : drivePlayer.tracksError ||
                      "No Sanctuary Kirtan recordings are loaded in this session yet; visit Audio Sanctuary when live Kirtan tracks are published."}
              </p>
            )}
          </div>
        )}

        {/* Permitted External Reading Alternatives vs Live Inline Reader */}
        {!edition ? (
          <div className="space-y-4">
            <div
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-2xl border p-4 space-y-1.5"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-[#C59B27]">
                {locale === "pa"
                  ? "ਬਾਹਰੀ ਪਾਠ ਪੋਰਟਲ (Learn Sikhi ਤੋਂ ਬਾਹਰ ਖੁੱਲ੍ਹਦੇ ਹਨ)"
                  : "External Reading Portals (Opens Outside Learn Sikhi)"}
              </p>
              <p className="text-sm">
                {locale === "pa"
                  ? "ਇਸ ਬਾਣੀ ਦਾ ਇਨ-ਐਪ ਪਾਠ ਸੰਪਾਦਕੀ ਤਸਦੀਕ ਦੀ ਉਡੀਕ ਵਿੱਚ ਹੈ; ਪੜ੍ਹਨ ਲਈ ਹੇਠਾਂ ਦਿੱਤਾ ਬਾਹਰੀ ਸਰੋਤ ਖੋਲ੍ਹੋ।"
                  : "In-app text for this Baani is awaiting editorial verification; choose an external reading portal below to read on the publisher's site."}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {activeBaniMeta.permittedSources.map((src) => (
                <a
                  key={src.url}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="rounded-2xl border p-4 flex flex-col justify-between gap-2 hover:border-[#C59B27] transition-colors"
                >
                  <div className="space-y-1">
                    <span className="font-bold text-sm flex items-center justify-between gap-2">
                      <span>{src.label}</span>
                      <ExternalLink className="h-3.5 w-3.5 text-[#C59B27] shrink-0" />
                    </span>
                    <p
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-xs leading-relaxed"
                    >
                      {src.note}
                    </p>
                  </div>
                  <span className="text-[11px] font-bold text-[#C59B27]">
                    {locale === "pa" ? "ਸਰੋਤ ਖੋਲ੍ਹੋ →" : "Open reading source →"}
                  </span>
                </a>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-emerald-500">
                {locale === "pa"
                  ? "ਤਸਦੀਕਸ਼ੁਦਾ ਇਨ-ਐਪ ਪਾਠ · "
                  : "Verified In-App Reading · "}
                <a href={edition.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">
                  {edition.sourceLabel}
                </a>
                {controls.script_mode === "larivaar" && (locale === "pa"
                  ? " · ਇਸੇ ਪਾਠ ਨੂੰ ਸ਼ਬਦਾਂ ਵਿਚਕਾਰ ਖਾਲੀ ਥਾਂ ਤੋਂ ਬਿਨਾਂ ਵਿਖਾਇਆ ਗਿਆ ਹੈ।"
                  : " · The same text without spaces between words.")}
              </p>
              {edition.publisher && (
                <p className="text-[11px]" style={{ color: "var(--theme-text-muted)" }}>
                  Attribution: {edition.publisher} · Shared freely for Sangat Paath (Google Drive source PDF)
                </p>
              )}
              {edition.verificationNote && (
                <p className="text-[11px] text-amber-500">
                  {edition.verificationNote}
                </p>
              )}
            </div>

            {rawSections.length > 1 && (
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
                  <ArrowLeft className="h-3.5 w-3.5" /> {locale === "pa" ? "ਪਿਛਲਾ ਭਾਗ" : "Previous section"}
                </button>
                <div className="text-center" aria-live="polite">
                  <span lang="pa" className="font-gurmukhi font-bold text-sm">
                    {currentSection?.gurmukhiTitle}
                  </span>
                  <span
                    style={{ color: "var(--theme-text-muted)" }}
                    className="block text-xs"
                  >
                    {currentSection?.title} ({safeSectionIdx} / {rawSections.length})
                  </span>
                </div>
                <button
                  type="button"
                  disabled={safeSectionIdx >= rawSections.length}
                  onClick={() => changeSection(safeSectionIdx + 1)}
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold disabled:opacity-40 hover:border-[#C59B27]"
                >
                  {locale === "pa" ? "ਅਗਲਾ ਭਾਗ" : "Next section"} <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {currentSection ? (
              <div className={spacingClass}>
                {currentSection.lines.map((line) => (
                  <article
                    key={line.id}
                    style={{ borderColor: "var(--border-subtle)" }}
                    className="rounded-2xl border p-4 sm:p-5 space-y-2"
                  >
                    <p
                      lang="pa"
                      className={`font-gurmukhi font-semibold ${fontSizeClass} leading-[1.95] whitespace-pre-wrap [overflow-wrap:anywhere]`}
                    >
                      {controls.script_mode === "larivaar"
                        ? line.text.replaceAll(" ", "")
                        : line.text.split(/(\s+)/u).map((token, index) =>
                            /[\p{L}]/u.test(token) ? (
                              <button
                                key={index}
                                type="button"
                                onClick={() => setInspectedWord({ word: token, line: line.text, ang: line.ang })}
                                className="inline rounded hover:bg-amber-400/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27]"
                                title="Inspect word meaning"
                              >
                                {token}
                              </button>
                            ) : token
                          )}
                    </p>
                    <p style={{ color: "var(--theme-text-muted)" }} className="text-[11px]">
                      {line.sourcePage ? `Sundar Gutka p. ${line.sourcePage}` : `Ang ${line.ang}`}
                    </p>
                  </article>
                ))}
              </div>
            ) : null}
          </>
        )}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
              <button
                type="button"
                disabled={!prevBaniMeta}
                onClick={() => prevBaniMeta && selectBani(prevBaniMeta, 1)}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold disabled:opacity-40 hover:border-[#C59B27]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>
                  {prevBaniMeta
                    ? locale === "pa"
                      ? prevBaniMeta.titlePa
                      : prevBaniMeta.titleEn
                    : locale === "pa"
                      ? "ਪਹਿਲੀ ਬਾਣੀ"
                      : "First Baani"}
                </span>
              </button>
              <button
                type="button"
                disabled={!nextBaniMeta}
                onClick={() => nextBaniMeta && selectBani(nextBaniMeta, 1)}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold disabled:opacity-40 hover:border-[#C59B27]"
              >
                <span>
                  {nextBaniMeta
                    ? locale === "pa"
                      ? nextBaniMeta.titlePa
                      : nextBaniMeta.titleEn
                    : locale === "pa"
                      ? "ਅੰਤਿਮ ਬਾਣੀ"
                      : "End of List"}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
      </div>
    </section>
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
                {locale === "pa"
                  ? "ਸੁਤੰਤਰ ਰੋਜ਼ਾਨਾ ਗੁਰਬਾਣੀ ਅਸਥਾਨ · ਕੋਈ ਦਬਾਅ ਜਾਂ ਮੁਕਾਬਲਾ ਨਹੀਂ"
                  : "Independent Daily Sanctuary · Non-Coercive & Source-Documented"}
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
                  defaultText={t("nitnem.subtitle")}
                  defaultTextPa={t("nitnem.subtitle")}
                />
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveSlot("personal")}
                aria-pressed={activeSlot === "personal"}
                style={{
                  backgroundColor:
                    activeSlot === "personal"
                      ? "var(--accent-primary)"
                      : "var(--bg-surface)",
                  color:
                    activeSlot === "personal"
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
              (edition && prefs.last_position.section_index !== safeSectionIdx)) && (
              <div
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <span className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#C59B27] shrink-0" />
                  <span>
                    {t("nitnem.resume_banner")}:{" "}
                    <strong>
                      {prefs.last_position.bani_title} · Section{" "}
                      {prefs.last_position.section_index}
                    </strong>
                  </span>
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
                  {locale === "pa" ? "ਪਾਠ ਜਾਰੀ ਰੱਖੋ" : "Resume Reading"}
                </button>
              </div>
            )}

          {/* Study Context Selector + Optional Quiet Reminder */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="lg:col-span-2 rounded-2xl border p-4 space-y-2.5"
            >
              <span className="text-xs font-bold uppercase tracking-wider text-[#C59B27] block">
                {t("nitnem.tradition_label")}
              </span>
              <div className="flex flex-wrap gap-2">
                {NITNEM_STUDY_MODES.map((mode) => {
                  const active = prefs.tradition === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() =>
                        void persistPrefs({ ...prefs, tradition: mode.id })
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
                      {locale === "pa" ? mode.labelPa : mode.label}
                    </button>
                  );
                })}
              </div>
              <p
                style={{ color: "var(--theme-text-muted)" }}
                className="text-xs leading-relaxed"
              >
                {activeStudyModeMeta.summary} {activeStudyModeMeta.scholarlyNote}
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
                  {prefs.reminder_enabled
                    ? locale === "pa"
                      ? "ਯਾਦ-ਦਹਾਨੀ ਚਾਲੂ"
                      : "Reminder Enabled"
                    : locale === "pa"
                      ? "ਯਾਦ-ਦਹਾਨੀ ਲਗਾਓ"
                      : "Enable Reminder"}
                </button>
              </div>
              <p style={{ color: "var(--theme-text-muted)" }} className="text-[11px]">
                {reminderStatus ||
                  "Optional local reminder only requests browser notification permission if you enable it."}
              </p>
            </div>
          </div>

          {/* 5-Tab Independent Nitnem Navigation */}
          <div className="space-y-3">
            <div
              role="tablist"
              aria-label="Independent Nitnem categories"
              className="flex flex-wrap gap-2"
            >
              {NITNEM_TIME_SLOTS.map((slot) => {
                const active = activeSlot === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setActiveSlot(slot.id);
                      if (slot.id !== "personal") {
                        const first = NITNEM_BANIS.find((b) => b.slot === slot.id);
                        if (first) selectBani(first, 1);
                      }
                    }}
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

            <p style={{ color: "var(--theme-text-muted)" }} className="text-xs">
              {locale === "pa" ? activeSlotMeta.subtitlePa : activeSlotMeta.subtitleEn}
            </p>

            {activeSlot === "personal" ? (
              <div
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-2xl border p-4 sm:p-5 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold">{t("nitnem.custom")}</h2>
                    <p
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-xs"
                    >
                      {locale === "pa"
                        ? "ਆਪਣੇ ਅਧਿਐਨ ਲਈ ਨਿੱਜੀ ਬਾਣੀ ਸੰਗ੍ਰਹਿ ਬਣਾਓ।"
                        : "Curate personal morning, evening, or extended contemplation Baani sets persisted across visits."}
                    </p>
                  </div>
                  <form onSubmit={createCollection} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newCollectionName}
                      onChange={(e) => setNewCollectionName(e.target.value)}
                      placeholder="Set name (e.g. Amritvela Focus)"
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

                {prefs.custom_collections.length > 0 ? (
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
                                onClick={() => toggleBaniInCollection(col.id, b.baniId)}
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
                              selectBani(found, 1, true);
                            }}
                            className="text-xs font-bold text-[#C59B27] hover:underline"
                          >
                            Focus First Baani in Set →
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ color: "var(--theme-text-muted)" }} className="text-xs">
                    No personal Baani sets yet. Add one above to customize your daily rhythm.
                  </p>
                )}

                {/* Reading History List */}
                <div
                  style={{ borderColor: "var(--border-subtle)" }}
                  className="border-t pt-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#C59B27] flex items-center gap-1.5">
                      <History className="h-3.5 w-3.5" />
                      {locale === "pa" ? "ਹਾਲੀਆ ਪਾਠ ਇਤਿਹਾਸ" : "Recent Reading History"}
                    </h3>
                    {(prefs.reading_history?.length || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          void persistPrefs({ ...prefs, reading_history: [] }, false)
                        }
                        className="text-[11px] font-semibold opacity-75 hover:opacity-100"
                      >
                        Clear History
                      </button>
                    )}
                  </div>
                  {(prefs.reading_history?.length || 0) > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {(prefs.reading_history || []).map((item) => {
                        const meta = NITNEM_BANIS.find(
                          (b) => b.baniId === item.bani_id
                        );
                        return (
                          <button
                            key={item.bani_id}
                            type="button"
                            onClick={() => {
                              if (meta) selectBani(meta, item.section_index, true);
                            }}
                            style={{
                              backgroundColor: "var(--bg-tertiary)",
                              borderColor: "var(--border-subtle)",
                            }}
                            className="min-h-[36px] rounded-xl border px-3 py-1.5 text-xs font-semibold hover:border-[#C59B27]"
                          >
                            {meta
                              ? locale === "pa"
                                ? meta.titlePa
                                : meta.titleEn
                              : item.bani_title}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p style={{ color: "var(--theme-text-muted)" }} className="text-xs">
                      Baani selections you visit appear here automatically for quick return.
                    </p>
                  )}
                </div>
              </div>
            ) : (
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
            )}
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
