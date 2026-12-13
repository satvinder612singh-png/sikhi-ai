"use client";

import { getFirebaseAuth } from "@/lib/firebase/client";
import { usePathname } from "next/navigation";
import { routeNeedsKirtanData } from "@/lib/kirtan-routes";
import { useLightSiteTheme } from "@/components/use-light-site-theme";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  Clock,
  Disc3,
  Music2,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import {
  detectRaagFromTrackName,
  adaptPeharThemeForLightSurface,
  getPeharById,
  getPeharForHour,
  getRecommendedTracksForPehar,
  PEHAR_SCHEDULE,
  type PeharDefinition,
  type PeharId,
} from "@/lib/raag-pehar";

export type KirtanRepeatMode = "off" | "all" | "one";
export type KirtanPlaybackRate = 0.75 | 1 | 1.25;

export interface DriveKirtanTrack {
  id: string;
  fileName?: string;
  title: string;
  gurmukhiTitle?: string | null;
  ragi: string;
  streamUrl: string;
  source: "google-drive" | "firebase-storage" | "external-approved";
  size?: number;
  mimeType?: string;
  raagName?: string | null;
  raagGurmukhi?: string | null;
  prescribedRaag?: string | null;
  performedRaag?: string | null;
  ang?: number | null;
  shabadId?: number | null;
  shabadTitle?: string | null;
  writer?: string | null;
  playlist?: string | null;
  isMultiShabad?: boolean;
  matchConfidence?: string | null;
  peharId?: PeharId | null;
  peharLabel?: string | null;
  peharTimeWindow?: string | null;
}

interface KirtanLibraryContextValue {
  tracks: DriveKirtanTrack[];
  loadingTracks: boolean;
  missingConfig: boolean;
  missingVars: string[];
  configured: boolean;
  tracksError: string | null;
  activeTrack: DriveKirtanTrack | null;
  isPlaying: boolean;
  isBuffering: boolean;
  playbackError: string | null;
  volume: number;
  isReadingMode: boolean;
  playbackRate: KirtanPlaybackRate;
  isShuffled: boolean;
  repeatMode: KirtanRepeatMode;
  playTrack: (track: DriveKirtanTrack) => void;
  playQueue: (queueTracks: DriveKirtanTrack[], startIndex?: number) => void;
  togglePlayPause: () => void;
  setVolume: (vol: number) => void;
  setPlaybackRate: (rate: KirtanPlaybackRate) => void;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;
  toggleReadingMode: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  closePlayer: () => void;
  refreshTracks: (force?: boolean) => Promise<void>;
}

interface KirtanProgressContextValue {
  currentTime: number;
  duration: number;
  seekTo: (seconds: number) => void;
}

type KirtanPlayerContextValue = KirtanLibraryContextValue &
  KirtanProgressContextValue;

const KirtanLibraryContext = createContext<KirtanLibraryContextValue | null>(
  null
);
const KirtanProgressContext = createContext<KirtanProgressContextValue | null>(
  null
);

export const AUDIO_FOCUS_EVENT = "learnsikhi-audio-focus";
export const KIRTAN_CATALOG_UPDATED_EVENT = "learnsikhi-kirtan-catalog-updated";

function mapCatalogRecordToTrack(row: Record<string, unknown>): DriveKirtanTrack | null {
  const audioUrl = String(row.audio_url || "").trim();
  if (!audioUrl) return null;
  const sourceKind = String(row.source_kind || "firebase_storage");
  const source: DriveKirtanTrack["source"] =
    sourceKind === "google_drive"
      ? "google-drive"
      : sourceKind === "external_approved"
        ? "external-approved"
        : "firebase-storage";

  const prescribedRaag =
    typeof row.prescribed_raag === "string" && row.prescribed_raag.trim()
      ? row.prescribed_raag.trim()
      : null;
  const performedRaag =
    typeof row.performed_raag === "string" && row.performed_raag.trim()
      ? row.performed_raag.trim()
      : null;

  return {
    id: String(row.id || `cat-${Date.now()}`),
    fileName: typeof row.file_name === "string" ? row.file_name : undefined,
    title: String(row.title || "Sacred Shabad Kirtan"),
    gurmukhiTitle:
      typeof row.gurmukhi_title === "string"
        ? row.gurmukhi_title
        : typeof row.gurmukhi_text === "string"
          ? row.gurmukhi_text
          : null,
    ragi: String(row.artist || "Sangat Raagi"),
    streamUrl: audioUrl,
    source,
    size: typeof row.file_size_bytes === "number" ? row.file_size_bytes : undefined,
    mimeType: typeof row.mime_type === "string" ? row.mime_type : undefined,
    raagName: performedRaag || prescribedRaag || null,
    prescribedRaag,
    performedRaag,
    ang: typeof row.ang === "number" ? row.ang : null,
    shabadId: typeof row.shabad_id === "number" ? row.shabad_id : null,
    shabadTitle:
      typeof row.shabad_title === "string" ? row.shabad_title : null,
    writer: typeof row.writer === "string" ? row.writer : null,
    playlist: typeof row.playlist === "string" ? row.playlist : null,
    isMultiShabad: Boolean(row.is_multi_shabad),
    matchConfidence:
      typeof row.match_confidence === "string" ? row.match_confidence : null,
  };
}

function formatPlayerTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${mins < 10 ? "0" : ""}${mins}:${secs < 10 ? "0" : ""}${secs}`;
  }
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

function cleanDisplayTitle(raw: string): string {
  return raw
    .replace(/\.(mp3|m4a|wav|ogg|flac|aac|webm)$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function formatRaagLabel(raw?: string | null): string {
  const clean = (raw || "").trim();
  if (!clean) return "";
  return /^raag\b/i.test(clean) ? clean : `Raag ${clean}`;
}

function enrichTrackWithRaagPehar(raw: DriveKirtanTrack): DriveKirtanTrack {
  const cleanedTitle = cleanDisplayTitle(raw.title);
  if (raw.raagName && raw.peharId) {
    return { ...raw, title: cleanedTitle };
  }
  const detected = detectRaagFromTrackName(
    [raw.performedRaag, raw.prescribedRaag, raw.raagName, raw.fileName, cleanedTitle]
      .filter(Boolean)
      .join(" "),
    raw.ragi
  );
  if (!detected) {
    return { ...raw, title: cleanedTitle };
  }
  return {
    ...raw,
    title: cleanedTitle,
    raagName: raw.raagName || detected.raagName,
    raagGurmukhi: raw.raagGurmukhi || detected.raagGurmukhi,
    peharId: raw.peharId || detected.peharId,
    peharLabel: raw.peharLabel || detected.peharShortLabel,
    peharTimeWindow: raw.peharTimeWindow || detected.peharTimeWindow,
  };
}

function WaveformBars({
  active,
  accentHex = "#FBBF24",
  secondaryHex = "#FDE68A",
}: {
  active: boolean;
  accentHex?: string;
  secondaryHex?: string;
}) {
  const bars = [
    { delay: "0ms", idleH: "h-1.5", color: accentHex },
    { delay: "140ms", idleH: "h-2.5", color: secondaryHex },
    { delay: "260ms", idleH: "h-3.5", color: accentHex },
    { delay: "110ms", idleH: "h-2", color: secondaryHex },
    { delay: "320ms", idleH: "h-1.5", color: accentHex },
  ];

  return (
    <span
      aria-hidden="true"
      className="inline-flex items-end gap-[2px] h-4 w-5 shrink-0"
    >
      {bars.map((b, i) => (
        <span
          key={i}
          style={{
            backgroundColor: b.color,
            animationDelay: active ? b.delay : undefined,
          }}
          className={`w-[2.5px] rounded-full transition-all ${
            active ? "kirtan-eq-bar h-full" : `${b.idleH} opacity-65`
          }`}
        />
      ))}
    </span>
  );
}

export function KirtanPlayerProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  // Catalogue fetched only once a page that uses Kirtan has been opened (then it stays loaded).
  const [tracksWanted, setTracksWanted] = useState(() => routeNeedsKirtanData(pathname));
  useEffect(() => {
    if (routeNeedsKirtanData(pathname)) setTracksWanted(true);
  }, [pathname]);
  const [tracks, setTracks] = useState<DriveKirtanTrack[]>([]);
  const [loadingTracks, setLoadingTracks] = useState(() => routeNeedsKirtanData(pathname));
  const [missingConfig, setMissingConfig] = useState(false);
  const [missingVars, setMissingVars] = useState<string[]>([]);
  const [tracksError, setTracksError] = useState<string | null>(null);

  const [activeTrack, setActiveTrack] = useState<DriveKirtanTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.85);
  const [isReadingMode, setIsReadingMode] = useState(false);
  const [playbackRate, setPlaybackRateState] = useState<KirtanPlaybackRate>(1);
  const [isShuffled, setIsShuffled] = useState(false);
  const [repeatMode, setRepeatMode] = useState<KirtanRepeatMode>("off");

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const tracksRef = useRef<DriveKirtanTrack[]>([]);
  const refreshControllerRef = useRef<AbortController | null>(null);
  const activeQueueRef = useRef<DriveKirtanTrack[] | null>(null);
  const activeTrackRef = useRef<DriveKirtanTrack | null>(null);
  const volumeRef = useRef(0.85);
  const playbackRateRef = useRef<KirtanPlaybackRate>(1);
  const isShuffledRef = useRef(false);
  const repeatModeRef = useRef<KirtanRepeatMode>("off");
  const isReadingModeRef = useRef(false);
  const preReadingVolumeRef = useRef(1.0);
  const volumeFadeRafRef = useRef<number | null>(null);

  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);

  useEffect(() => {
    playbackRateRef.current = playbackRate;
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    isShuffledRef.current = isShuffled;
  }, [isShuffled]);

  useEffect(() => {
    repeatModeRef.current = repeatMode;
  }, [repeatMode]);

  useEffect(() => {
    isReadingModeRef.current = isReadingMode;
  }, [isReadingMode]);

  useEffect(() => {
    tracksRef.current = tracks;
  }, [tracks]);

  useEffect(() => {
    activeTrackRef.current = activeTrack;
  }, [activeTrack]);

  const refreshTracks = useCallback(async (_force = false) => {
    refreshControllerRef.current?.abort();
    const controller = new AbortController();
    refreshControllerRef.current = controller;
    setLoadingTracks(true);
    setTracksError(null);
    try {
      const [catalogRes, driveRes] = await Promise.allSettled([
        fetch("/api/kirtan-tracks", { cache: "no-store", signal: controller.signal }),
        fetch("/api/kirtan-list", { cache: "no-store", signal: controller.signal }),
      ]);

      const merged: DriveKirtanTrack[] = [];
      const seenUrls = new Set<string>();
      const seenIds = new Set<string>();

      const addUnique = (raw: DriveKirtanTrack) => {
        const keyUrl = raw.streamUrl.trim().toLowerCase();
        if (!keyUrl || seenUrls.has(keyUrl) || seenIds.has(raw.id)) return;
        seenUrls.add(keyUrl);
        seenIds.add(raw.id);
        merged.push(enrichTrackWithRaagPehar(raw));
      };

      let catalogOk = false;
      if (catalogRes.status === "fulfilled" && catalogRes.value.ok) {
        const catData = (await catalogRes.value.json().catch(() => null)) as {
          ok?: boolean;
          tracks?: Record<string, unknown>[];
        } | null;
        if (catData && Array.isArray(catData.tracks)) {
          catalogOk = true;
          for (const row of catData.tracks) {
            const mapped = mapCatalogRecordToTrack(row);
            if (mapped) addUnique(mapped);
          }
        }
      }

      let driveMissing = false;
      let driveOk = false;
      let driveMissingVars: string[] = [];
      let driveError: string | null = null;

      if (driveRes.status === "fulfilled") {
        const data = (await driveRes.value.json().catch(() => null)) as {
          ok?: boolean;
          missingConfig?: boolean;
          missingVars?: string[];
          tracks?: DriveKirtanTrack[];
          files?: DriveKirtanTrack[];
          error?: string;
          message?: string;
        } | null;

        if (!driveRes.value.ok || !data || data.ok === false) {
          driveError =
            data?.error ||
            data?.message ||
            "Could not reach the Kirtan archive right now.";
        } else if (data.missingConfig === true) {
          driveMissing = true;
          driveMissingVars = Array.isArray(data.missingVars)
            ? data.missingVars
            : [];
        } else {
          driveOk = true;
          const rawList = Array.isArray(data.tracks)
            ? data.tracks
            : Array.isArray(data.files)
              ? data.files
              : [];
          for (const item of rawList) {
            addUnique({ ...item, source: item.source || "google-drive" });
          }
        }
      } else {
        driveError = "Network error while syncing Kirtan archive.";
      }

      if (controller.signal.aborted) return;
      setTracks(merged);
      const active = activeTrackRef.current;
      const updated = active && merged.find(track => track.id === active.id);
      const activeCatalogOk = active?.source === "google-drive" ? driveOk : catalogOk;
      if (active && activeCatalogOk && (!updated || updated.streamUrl !== active.streamUrl)) {
        audioRef.current?.pause();
        audioRef.current?.removeAttribute("src");
        audioRef.current?.load();
        activeTrackRef.current = null;
        setActiveTrack(null);
        setIsPlaying(false);
      }
      if (merged.length > 0 || catalogOk) {
        setMissingConfig(false);
        setMissingVars([]);
        setTracksError(null);
      } else if (driveMissing) {
        setMissingConfig(true);
        setMissingVars(driveMissingVars);
        setTracksError(null);
      } else if (driveError) {
        setMissingConfig(false);
        setMissingVars([]);
        setTracksError(driveError);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      const errMsg =
        err instanceof Error
          ? err.message
          : "Network error while syncing Kirtan library.";
      setMissingConfig(false);
      setMissingVars([]);
      setTracksError(errMsg);
    } finally {
      if (refreshControllerRef.current === controller) {
        refreshControllerRef.current = null;
        setLoadingTracks(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!tracksWanted) return;
    void refreshTracks(false);
    let lastRefresh = Date.now();
    const onUpdated = () => {
      lastRefresh = Date.now();
      void refreshTracks(true);
    };
    // Window focus refreshes at most every 10 minutes (it used to refetch on every focus).
    const onFocus = () => {
      if (Date.now() - lastRefresh > 10 * 60_000) onUpdated();
    };
    if (typeof window !== "undefined") {
      window.addEventListener(KIRTAN_CATALOG_UPDATED_EVENT, onUpdated);
      window.addEventListener("focus", onFocus);
    }
    return () => {
      refreshControllerRef.current?.abort();
      if (typeof window !== "undefined") {
        window.removeEventListener(KIRTAN_CATALOG_UPDATED_EVENT, onUpdated);
        window.removeEventListener("focus", onFocus);
      }
    };
  }, [refreshTracks, tracksWanted]);

  const startTrackInternal = useCallback((track: DriveKirtanTrack) => {
    const audio = audioRef.current;
    if (!audio) return;

    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent(AUDIO_FOCUS_EVENT, { detail: { owner: "drive-kirtan" } })
      );
    }

    const isSame = activeTrackRef.current?.id === track.id;
    if (isSame && audio.src) {
      if (audio.paused) {
        setIsBuffering(true);
        setPlaybackError(null);
        void audio
          .play()
          .then(() => {
            setIsPlaying(true);
            setIsBuffering(false);
          })
          .catch((error: unknown) => {
            if (error instanceof DOMException && error.name === "AbortError") return;
            setIsPlaying(false);
            setIsBuffering(false);
            setPlaybackError("Playback was blocked or stream could not start.");
          });
      } else {
        audio.pause();
        setIsPlaying(false);
      }
      return;
    }

    setActiveTrack(track);
    if (typeof window !== "undefined") {
      try {
        const uid = getFirebaseAuth()?.currentUser?.uid || "guest";
        window.localStorage.setItem("learnsikhi_last_kirtan_id_v2_" + uid, track.id);
        window.dispatchEvent(new Event("learnsikhi-last-kirtan-updated"));
      } catch {
        // ignore storage limits
      }
    }
    setCurrentTime(0);
    setDuration(0);
    setPlaybackError(null);
    setIsBuffering(true);

    audio.pause();
    audio.src = track.streamUrl;
    audio.volume = isReadingModeRef.current ? 0.25 : volumeRef.current;
    audio.playbackRate = playbackRateRef.current;
    audio.load();
    void audio
      .play()
      .then(() => {
        setIsPlaying(true);
        setIsBuffering(false);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setIsPlaying(false);
        setIsBuffering(false);
        setPlaybackError("Could not start audio stream.");
      });
  }, []);

  const playTrack = useCallback(
    (track: DriveKirtanTrack) => {
      activeQueueRef.current = null;
      startTrackInternal(enrichTrackWithRaagPehar(track));
    },
    [startTrackInternal]
  );

  const playQueue = useCallback(
    (queueTracks: DriveKirtanTrack[], startIndex = 0) => {
      if (queueTracks.length === 0) return;
      const enriched = queueTracks.map(enrichTrackWithRaagPehar);
      activeQueueRef.current = enriched;
      const target =
        enriched[Math.max(0, Math.min(startIndex, enriched.length - 1))];
      if (target) {
        startTrackInternal(target);
      }
    },
    [startTrackInternal]
  );

  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current;
    const current = activeTrackRef.current;
    if (!audio || !current) return;

    if (!audio.paused) {
      audio.pause();
      setIsPlaying(false);
      return;
    }

    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent(AUDIO_FOCUS_EVENT, { detail: { owner: "drive-kirtan" } })
      );
    }

    if (!audio.src) {
      audio.src = current.streamUrl;
      audio.load();
    }

    setIsBuffering(true);
    setPlaybackError(null);
    void audio
      .play()
      .then(() => {
        setIsPlaying(true);
        setIsBuffering(false);
      })
      .catch(() => {
        setIsPlaying(false);
        setIsBuffering(false);
        setPlaybackError("Unable to resume audio stream.");
      });
  }, []);

  const seekTo = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(seconds)) return;
    const maxVal =
      Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : seconds;
    const clamped = Math.max(0, Math.min(seconds, maxVal));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const animateAudioVolume = useCallback((targetVol: number) => {
    const clamped = Math.max(0, Math.min(1, targetVol));
    if (volumeFadeRafRef.current !== null && typeof window !== "undefined") {
      window.cancelAnimationFrame(volumeFadeRafRef.current);
      volumeFadeRafRef.current = null;
    }
    const audio = audioRef.current;
    setVolumeState(clamped);
    volumeRef.current = clamped;
    if (!audio || typeof window === "undefined") {
      return;
    }
    const startVol = Number.isFinite(audio.volume) ? audio.volume : volumeRef.current;
    if (Math.abs(startVol - clamped) < 0.01) {
      audio.volume = clamped;
      return;
    }
    const startTime = performance.now();
    const durationMs = 240;
    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      audio.volume = Math.max(0, Math.min(1, startVol + (clamped - startVol) * eased));
      if (progress < 1) {
        volumeFadeRafRef.current = window.requestAnimationFrame(step);
      } else {
        audio.volume = clamped;
        volumeFadeRafRef.current = null;
      }
    };
    volumeFadeRafRef.current = window.requestAnimationFrame(step);
  }, []);

  const setVolume = useCallback((vol: number) => {
    if (volumeFadeRafRef.current !== null && typeof window !== "undefined") {
      window.cancelAnimationFrame(volumeFadeRafRef.current);
      volumeFadeRafRef.current = null;
    }
    const clamped = Math.max(0, Math.min(1, vol));
    setVolumeState(clamped);
    volumeRef.current = clamped;
    const readingActive = Math.abs(clamped - 0.25) < 0.02;
    setIsReadingMode(readingActive);
    isReadingModeRef.current = readingActive;
    if (!readingActive && clamped > 0.27) {
      preReadingVolumeRef.current = clamped;
    }
    if (audioRef.current) {
      audioRef.current.volume = clamped;
    }
  }, []);

  const toggleReadingMode = useCallback(() => {
    if (isReadingModeRef.current) {
      setIsReadingMode(false);
      isReadingModeRef.current = false;
      const restoreVol =
        preReadingVolumeRef.current > 0.27 ? preReadingVolumeRef.current : 1.0;
      animateAudioVolume(restoreVol);
    } else {
      if (volumeRef.current > 0.27) {
        preReadingVolumeRef.current = volumeRef.current;
      } else {
        preReadingVolumeRef.current = 1.0;
      }
      setIsReadingMode(true);
      isReadingModeRef.current = true;
      animateAudioVolume(0.25);
    }
  }, [animateAudioVolume]);

  const setPlaybackRate = useCallback((rate: KirtanPlaybackRate) => {
    setPlaybackRateState(rate);
    playbackRateRef.current = rate;
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  }, []);

  const toggleShuffle = useCallback(() => {
    setIsShuffled((prev) => {
      const next = !prev;
      isShuffledRef.current = next;
      return next;
    });
  }, []);

  const cycleRepeatMode = useCallback(() => {
    setRepeatMode((prev) => {
      const next: KirtanRepeatMode =
        prev === "off" ? "all" : prev === "all" ? "one" : "off";
      repeatModeRef.current = next;
      return next;
    });
  }, []);

  const nextTrack = useCallback(() => {
    const list =
      activeQueueRef.current && activeQueueRef.current.length > 0
        ? activeQueueRef.current
        : tracksRef.current;
    const current = activeTrackRef.current;
    if (list.length === 0) return;
    if (isShuffledRef.current && list.length > 1) {
      const candidates = current ? list.filter((t) => t.id !== current.id) : list;
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      if (pick) {
        startTrackInternal(pick);
        return;
      }
    }
    const idx = current ? list.findIndex((t) => t.id === current.id) : -1;
    const next = list[(idx + 1) % list.length];
    if (next) startTrackInternal(next);
  }, [startTrackInternal]);

  const prevTrack = useCallback(() => {
    const list =
      activeQueueRef.current && activeQueueRef.current.length > 0
        ? activeQueueRef.current
        : tracksRef.current;
    const current = activeTrackRef.current;
    if (list.length === 0) return;
    const idx = current ? list.findIndex((t) => t.id === current.id) : 0;
    const prev = list[(idx - 1 + list.length) % list.length];
    if (prev) startTrackInternal(prev);
  }, [startTrackInternal]);

  const closePlayer = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    activeQueueRef.current = null;
    setActiveTrack(null);
    setIsPlaying(false);
    setIsBuffering(false);
    setPlaybackError(null);
    setCurrentTime(0);
    setDuration(0);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const audio = new Audio();
    audio.preload = "none";
    audio.volume = volume;
    audioRef.current = audio;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime || 0);
    const onMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
      setIsBuffering(false);
    };
    const onWaiting = () => setIsBuffering(true);
    const onCanPlay = () => setIsBuffering(false);
    const onPlaying = () => {
      setIsPlaying(true);
      setIsBuffering(false);
      setPlaybackError(null);
    };
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      setIsPlaying(false);
      const cur = activeTrackRef.current;
      if (repeatModeRef.current === "one" && cur) {
        audio.currentTime = 0;
        void audio.play().catch(() => {});
        return;
      }
      const list =
        activeQueueRef.current && activeQueueRef.current.length > 0
          ? activeQueueRef.current
          : tracksRef.current;
      if (list.length === 0 || !cur) return;
      if (isShuffledRef.current && list.length > 1) {
        const candidates = list.filter((t) => t.id !== cur.id);
        const pick = candidates[Math.floor(Math.random() * candidates.length)];
        if (pick) startTrackInternal(pick);
        return;
      }
      const idx = list.findIndex((t) => t.id === cur.id);
      if (idx !== -1 && idx + 1 < list.length) {
        startTrackInternal(list[idx + 1]);
      } else if (repeatModeRef.current === "all" && list.length > 0) {
        startTrackInternal(list[0]);
      }
    };
    const onError = () => {
      setIsPlaying(false);
      setIsBuffering(false);
      setPlaybackError("Stream interrupted. Please try again.");
    };

    const onAudioFocus = (e: Event) => {
      const owner = (e as CustomEvent<{ owner?: string }>).detail?.owner;
      if (owner && owner !== "drive-kirtan") {
        audio.pause();
        setIsPlaying(false);
        setIsBuffering(false);
      }
    };

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("loadedmetadata", onMetadata);
    audio.addEventListener("durationchange", onMetadata);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("canplay", onCanPlay);
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);
    window.addEventListener(AUDIO_FOCUS_EVENT, onAudioFocus);

    return () => {
      audio.pause();
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("loadedmetadata", onMetadata);
      audio.removeEventListener("durationchange", onMetadata);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("canplay", onCanPlay);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
      window.removeEventListener(AUDIO_FOCUS_EVENT, onAudioFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startTrackInternal]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.setAttribute(
      "data-kirtan-player",
      activeTrack ? "open" : "closed"
    );
    return () => {
      document.documentElement.setAttribute("data-kirtan-player", "closed");
    };
  }, [Boolean(activeTrack)]);

  const libraryValue = useMemo<KirtanLibraryContextValue>(
    () => ({
      tracks,
      loadingTracks,
      missingConfig,
      missingVars,
      configured: !missingConfig,
      tracksError,
      activeTrack,
      isPlaying,
      isBuffering,
      playbackError,
      volume,
      isReadingMode,
      playbackRate,
      isShuffled,
      repeatMode,
      playTrack,
      playQueue,
      togglePlayPause,
      setVolume,
      setPlaybackRate,
      toggleShuffle,
      cycleRepeatMode,
      toggleReadingMode,
      nextTrack,
      prevTrack,
      closePlayer,
      refreshTracks,
    }),
    [
      tracks,
      loadingTracks,
      missingConfig,
      missingVars,
      tracksError,
      activeTrack,
      isPlaying,
      isBuffering,
      playbackError,
      volume,
      isReadingMode,
      playbackRate,
      isShuffled,
      repeatMode,
      playTrack,
      playQueue,
      togglePlayPause,
      setVolume,
      setPlaybackRate,
      toggleShuffle,
      cycleRepeatMode,
      toggleReadingMode,
      nextTrack,
      prevTrack,
      closePlayer,
      refreshTracks,
    ]
  );

  const progressValue = useMemo<KirtanProgressContextValue>(
    () => ({
      currentTime,
      duration,
      seekTo,
    }),
    [currentTime, duration, seekTo]
  );

  return (
    <MotionConfig reducedMotion="user">
      <KirtanLibraryContext.Provider value={libraryValue}>
        <KirtanProgressContext.Provider value={progressValue}>
          {children}
          <span className="sr-only" aria-live="polite">
            {activeTrack
              ? `${isPlaying ? "Playing" : "Paused"}: ${activeTrack.title} by ${activeTrack.ragi}`
              : ""}
          </span>
          <AnimatePresence>
            {activeTrack && <StickyDriveMiniPlayer key="drive-mini-player" />}
          </AnimatePresence>
        </KirtanProgressContext.Provider>
      </KirtanLibraryContext.Provider>
    </MotionConfig>
  );
}

function useKirtanLibrary(): KirtanLibraryContextValue {
  const ctx = useContext(KirtanLibraryContext);
  if (!ctx) {
    throw new Error("useKirtanPlayer must be used within a KirtanPlayerProvider");
  }
  return ctx;
}

function useKirtanProgress(): KirtanProgressContextValue {
  const ctx = useContext(KirtanProgressContext);
  if (!ctx) {
    throw new Error("useKirtanPlayer must be used within a KirtanPlayerProvider");
  }
  return ctx;
}

export function useKirtanPlayer(): KirtanPlayerContextValue {
  const lib = useKirtanLibrary();
  const prog = useKirtanProgress();
  return useMemo(() => ({ ...lib, ...prog }), [lib, prog]);
}

export function useKirtanPlayerOptional(): KirtanPlayerContextValue | null {
  const lib = useContext(KirtanLibraryContext);
  const prog = useContext(KirtanProgressContext);
  return useMemo(
    () => (lib && prog ? { ...lib, ...prog } : null),
    [lib, prog]
  );
}

function StickyDriveMiniPlayer() {
  const {
    activeTrack,
    isPlaying,
    isBuffering,
    playbackError,
    currentTime,
    duration,
    volume,
    isReadingMode,
    playbackRate,
    isShuffled,
    repeatMode,
    togglePlayPause,
    seekTo,
    setVolume,
    setPlaybackRate,
    toggleShuffle,
    cycleRepeatMode,
    toggleReadingMode,
    nextTrack,
    prevTrack,
    closePlayer,
  } = useKirtanPlayer();

  const cyclePlaybackRate = () => {
    const next: KirtanPlaybackRate =
      playbackRate === 1 ? 1.25 : playbackRate === 1.25 ? 0.75 : 1;
    setPlaybackRate(next);
  };

  if (!activeTrack) return null;

  const pehar = getPeharById(activeTrack.peharId || "N4");
  const theme = pehar.theme;
  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <motion.aside
      initial={{ y: 84, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 84, opacity: 0 }}
      transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
      style={{
        willChange: "transform, opacity",
        background: theme.miniPlayerGradient,
        borderColor: theme.badgeBorder,
        boxShadow: `0 -12px 36px -8px ${theme.glowRgba}, 0 -1px 0 rgba(255,255,255,0.08)`,
      }}
      aria-label="Kirtan Now Playing Bar"
      onKeyDown={(e) => {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        if (e.code === "Space") {
          e.preventDefault();
          togglePlayPause();
        } else if (e.code === "ArrowRight") {
          e.preventDefault();
          seekTo(currentTime + 10);
        } else if (e.code === "ArrowLeft") {
          e.preventDefault();
          seekTo(Math.max(0, currentTime - 10));
        }
      }}
      className="kirtan-mini-player fixed bottom-0 inset-x-0 z-40 border-t text-[#F5F3EE] backdrop-blur-md pb-[env(safe-area-inset-bottom)] max-w-full overflow-x-clip transition-[right] duration-200"
    >
      {/* Atmospheric Raag-colored top progress filament */}
      <div className="h-[3px] w-full bg-white/10 overflow-hidden">
        <div
          style={{
            transform: `scaleX(${progressPct / 100})`,
            transformOrigin: "left center",
            background: theme.barGradient,
          }}
          className="h-full w-full transition-transform duration-150"
        />
      </div>

      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-3 flex flex-col md:flex-row items-center justify-between gap-3 min-w-0">
        {/* Track Info & Play/Pause */}
        <div className="flex items-center gap-3.5 min-w-0 w-full md:w-auto md:max-w-sm lg:max-w-md">
          <button
            type="button"
            onClick={togglePlayPause}
            aria-pressed={isPlaying}
            aria-label={isPlaying ? "Pause track" : "Play track"}
            style={{
              background: `linear-gradient(135deg, ${theme.secondaryHex}, ${theme.accentHex})`,
              boxShadow: `0 4px 16px -2px ${theme.glowRgba}`,
            }}
            className="sanctuary-interactive h-11 w-11 rounded-full text-[#0F1115] font-extrabold flex items-center justify-center shrink-0 hover:brightness-105"
          >
            {isBuffering ? (
              <span className="text-xs tracking-widest">•••</span>
            ) : isPlaying ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="h-4 w-4 fill-current translate-x-0.5" />
            )}
          </button>

          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center gap-2 min-w-0">
              <WaveformBars
                active={isPlaying && !isBuffering}
                accentHex={theme.accentHex}
                secondaryHex={theme.secondaryHex}
              />
              <p className="text-sm font-serif font-bold text-[#F5F3EE] truncate">
                {cleanDisplayTitle(activeTrack.title)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {playbackError ? (
                <span role="alert" className="text-red-300 font-semibold">
                  {playbackError}
                </span>
              ) : (
                <>
                  <span className="text-[#E6E4DF]/90 truncate max-w-[160px]">
                    {activeTrack.ragi}
                  </span>
                  {activeTrack.raagName && (
                    <span
                      style={{
                        backgroundColor: theme.badgeBg,
                        borderColor: theme.badgeBorder,
                        color: theme.badgeText,
                      }}
                      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold"
                    >
                      {formatRaagLabel(activeTrack.raagName)}
                    </span>
                  )}
                  {typeof activeTrack.ang === "number" && (
                    <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-[#FDE68A]">
                      Ang {activeTrack.ang}
                    </span>
                  )}
                  {activeTrack.peharId && (
                    <span className="rounded-full border border-white/25 bg-black/45 px-2 py-0.5 text-[10px] font-semibold text-[#F5F3EE]">
                      {activeTrack.peharLabel || activeTrack.peharId} ·{" "}
                      {activeTrack.peharTimeWindow}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={closePlayer}
            aria-label="Close Kirtan mini-player"
            className="md:hidden h-11 w-11 rounded-full border border-white/25 text-xs text-zinc-200 hover:text-white flex items-center justify-center shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Transport & Scrubbable Progress Bar */}
        <div className="flex items-center gap-2.5 w-full md:max-w-md lg:max-w-lg min-w-0">
          <button
            type="button"
            onClick={prevTrack}
            aria-label="Previous track"
            style={{ borderColor: theme.badgeBorder, color: theme.badgeText }}
            className="sanctuary-interactive h-11 w-11 md:h-8 md:w-8 rounded-full border bg-white/5 text-xs hover:bg-white/10 flex items-center justify-center shrink-0"
          >
            ⏮
          </button>

          <span className="text-[11px] font-mono tabular-nums text-[#E6E4DF] shrink-0 w-10 text-right">
            {formatPlayerTime(currentTime)}
          </span>

          <div className="relative flex-1 min-w-0 flex items-center">
            <div className="pointer-events-none absolute inset-x-0 h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                style={{
                  transform: `scaleX(${progressPct / 100})`,
                  transformOrigin: "left center",
                  background: theme.barGradient,
                }}
                className="h-full w-full rounded-full"
              />
            </div>
            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 100}
              step={1}
              value={duration > 0 ? Math.min(currentTime, duration) : 0}
              onChange={(e) => seekTo(Number(e.target.value))}
              aria-label="Seek track position"
              aria-valuetext={`${formatPlayerTime(currentTime)} of ${formatPlayerTime(duration)}`}
              style={{ accentColor: theme.accentHex }}
              className="relative z-10 w-full opacity-95 cursor-pointer h-2 bg-transparent"
            />
          </div>

          <span className="text-[11px] font-mono tabular-nums text-[#E6E4DF] shrink-0 w-10">
            {formatPlayerTime(duration)}
          </span>

          <button
            type="button"
            onClick={nextTrack}
            aria-label="Next track"
            style={{ borderColor: theme.badgeBorder, color: theme.badgeText }}
            className="sanctuary-interactive h-11 w-11 md:h-8 md:w-8 rounded-full border bg-white/5 text-xs hover:bg-white/10 flex items-center justify-center shrink-0"
          >
            ⏭
          </button>
        </div>

        {/* Speed, Shuffle, Repeat, Volume, 25% Reading Mode & Dismiss */}
        <div className="hidden md:flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleShuffle}
            aria-pressed={isShuffled}
            aria-label={isShuffled ? "Disable shuffle" : "Enable shuffle"}
            title={isShuffled ? "Shuffle: ON" : "Shuffle: OFF"}
            className={`h-8 w-8 rounded-full border flex items-center justify-center transition ${
              isShuffled
                ? "bg-amber-400 text-[#14120F] border-amber-300"
                : "border-white/20 bg-white/5 text-[#E6E4DF] hover:border-amber-400/60"
            }`}
          >
            <Shuffle className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={cycleRepeatMode}
            aria-label={`Repeat mode: ${repeatMode}`}
            title={`Repeat: ${repeatMode === "off" ? "Off" : repeatMode === "all" ? "Queue" : "Current Shabad"}`}
            className={`h-8 w-8 rounded-full border flex items-center justify-center transition ${
              repeatMode !== "off"
                ? "bg-amber-400 text-[#14120F] border-amber-300"
                : "border-white/20 bg-white/5 text-[#E6E4DF] hover:border-amber-400/60"
            }`}
          >
            {repeatMode === "one" ? (
              <Repeat1 className="h-3.5 w-3.5" />
            ) : (
              <Repeat className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={cyclePlaybackRate}
            aria-label={`Playback speed ${playbackRate}x`}
            title="Cycle playback speed (0.75x, 1x, 1.25x)"
            className={`rounded-full px-2 py-1 text-[10px] font-extrabold border transition tabular-nums ${
              playbackRate !== 1
                ? "bg-amber-400 text-[#14120F] border-amber-300"
                : "border-white/20 bg-white/5 text-[#E6E4DF] hover:border-amber-400/60"
            }`}
          >
            {playbackRate}x
          </button>
          <button
            type="button"
            onClick={toggleReadingMode}
            aria-pressed={isReadingMode}
            title="Background reading volume: 25%"
            className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold border transition ${
              isReadingMode
                ? "bg-amber-400 text-[#14120F] border-amber-300 shadow-sm"
                : "border-white/25 bg-white/5 text-[#E6E4DF] hover:border-amber-400/60"
            }`}
          >
            🎻 25%
          </button>
          <Volume2
            aria-hidden="true"
            style={{ color: theme.secondaryHex }}
            className="h-4 w-4"
          />
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Playback volume"
            aria-valuetext={`${Math.round(volume * 100)} percent`}
            style={{ accentColor: theme.accentHex }}
            className="w-20 cursor-pointer h-1.5"
          />
          <button
            type="button"
            onClick={closePlayer}
            aria-label="Close Kirtan mini-player"
            className="sanctuary-interactive h-8 w-8 rounded-full border border-white/25 bg-white/5 text-[#E6E4DF] hover:text-white hover:border-white/50 flex items-center justify-center"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </motion.aside>
  );
}

interface KirtanTrackRowProps {
  track: DriveKirtanTrack;
  index: number;
  isCurrent: boolean;
  isActivePlaying: boolean;
  isBuffering: boolean;
  fallbackTheme: PeharDefinition["theme"];
  onPlay: (track: DriveKirtanTrack) => void;
}

const KirtanTrackRow = React.memo(function KirtanTrackRow({
  track,
  index,
  isCurrent,
  isActivePlaying,
  isBuffering,
  fallbackTheme,
  onPlay,
}: KirtanTrackRowProps) {
  const displayTitle = cleanDisplayTitle(track.title);
  const trackPehar = track.peharId ? getPeharById(track.peharId) : null;
  const lightSite = useLightSiteTheme();
  const baseRowTheme = trackPehar?.theme || fallbackTheme;
  const rowTheme = lightSite ? adaptPeharThemeForLightSurface(baseRowTheme) : baseRowTheme;

  return (
    <div
      style={
        isCurrent
          ? {
              background: `linear-gradient(90deg, ${rowTheme.badgeBg}, rgba(0,0,0,0.22) 70%, transparent)`,
              borderLeft: `4px solid ${rowTheme.accentHex}`,
            }
          : undefined
      }
      className={`tracklist-row group px-3 sm:px-5 py-3 flex items-center justify-between gap-2.5 sm:gap-4 min-w-0 max-w-full transition-colors duration-150 ${
        isCurrent ? "" : "hover:bg-white/[0.06]"
      }`}
    >
      <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onPlay(track)}
          aria-pressed={isActivePlaying}
          aria-label={
            isActivePlaying
              ? `Pause ${displayTitle} by ${track.ragi}`
              : `Play ${displayTitle} by ${track.ragi}`
          }
          style={
            isActivePlaying
              ? {
                  background: `linear-gradient(135deg, ${rowTheme.secondaryHex}, ${rowTheme.accentHex})`,
                  borderColor: rowTheme.secondaryHex,
                  color: "#0F1115",
                  boxShadow: `0 4px 14px -2px ${rowTheme.glowRgba}`,
                }
              : {
                  backgroundColor: "rgba(0, 0, 0, 0.45)",
                  borderColor: rowTheme.badgeBorder,
                  color: rowTheme.badgeText,
                }
          }
          className="sanctuary-interactive h-10 w-10 rounded-full border flex items-center justify-center shrink-0 text-xs font-extrabold transition"
        >
          {isCurrent && isBuffering ? (
            "•••"
          ) : isActivePlaying ? (
            <Pause className="h-3.5 w-3.5 fill-current" />
          ) : (
            <Play className="h-3.5 w-3.5 fill-current translate-x-0.5" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            {isCurrent ? (
              <WaveformBars
                active={isActivePlaying && !isBuffering}
                accentHex={rowTheme.accentHex}
                secondaryHex={rowTheme.secondaryHex}
              />
            ) : (
              <span className="hidden sm:inline-block text-[11px] font-mono tabular-nums text-[#AEABA3] shrink-0 w-5">
                {String(index + 1).padStart(2, "0")}
              </span>
            )}
            <button
              type="button"
              onClick={() => onPlay(track)}
              style={isCurrent ? { color: rowTheme.badgeText } : undefined}
              className={`text-left font-serif text-sm sm:text-base font-bold truncate min-w-0 flex-1 hover:underline ${
                isCurrent ? "" : "text-[#F5F3EE]"
              }`}
            >
              {displayTitle}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mt-1 sm:pl-7 min-w-0">
            <span className="text-xs text-[#E6E4DF]/85 truncate max-w-full">
              {track.ragi}
            </span>
            {track.gurmukhiTitle && (
              <span
                lang="pa"
                className="font-gurmukhi text-xs text-[#FDE68A]/90 truncate max-w-[220px]"
              >
                {track.gurmukhiTitle}
              </span>
            )}
            {track.prescribedRaag &&
            track.performedRaag &&
            track.prescribedRaag.toLowerCase() !==
              track.performedRaag.toLowerCase() ? (
              <>
                <span
                  style={{
                    backgroundColor: rowTheme.badgeBg,
                    borderColor: rowTheme.badgeBorder,
                    color: rowTheme.badgeText,
                  }}
                  title="Performed Raag in this recording"
                  className="rounded-full border px-2 py-0.5 text-[10px] font-bold max-w-full truncate"
                >
                  Performed: {formatRaagLabel(track.performedRaag)}
                </span>
                <span
                  title="Canonical prescribed Raag in Sri Guru Granth Sahib Ji (BaniDB)"
                  className="rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-[#E6E4DF] max-w-full truncate"
                >
                  Prescribed: {track.prescribedRaag}
                </span>
              </>
            ) : (
              track.raagName && (
                <span
                  style={{
                    backgroundColor: rowTheme.badgeBg,
                    borderColor: rowTheme.badgeBorder,
                    color: rowTheme.badgeText,
                  }}
                  className="rounded-full border px-2 py-0.5 text-[10px] font-bold max-w-full truncate"
                >
                  {formatRaagLabel(track.raagName)}
                  {track.raagGurmukhi ? ` · ${track.raagGurmukhi}` : ""}
                </span>
              )
            )}
            {typeof track.ang === "number" && (
              <span className="rounded-full border border-amber-300/30 bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                Ang {track.ang}
              </span>
            )}
            {track.playlist && (
              <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-[#E6E4DF] max-w-full truncate">
                {track.playlist}
              </span>
            )}
            {trackPehar && (
              <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-[#AEABA3] max-w-full truncate">
                {trackPehar.shortLabel} · {trackPehar.timeWindow}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => onPlay(track)}
          style={
            isActivePlaying
              ? {
                  background: `linear-gradient(90deg, ${rowTheme.secondaryHex}, ${rowTheme.accentHex})`,
                  color: "#0F1115",
                }
              : {
                  backgroundColor: "rgba(0,0,0,0.38)",
                  borderColor: rowTheme.badgeBorder,
                  color: rowTheme.badgeText,
                }
          }
          className={`sanctuary-interactive min-h-[40px] sm:min-h-0 rounded-full px-3 sm:px-3.5 py-1.5 text-xs font-extrabold transition shrink-0 ${
            isActivePlaying ? "" : "border hover:bg-white/10"
          }`}
        >
          {isActivePlaying
            ? "Playing"
            : isCurrent
              ? "Resume"
              : "Play"}
        </button>
      </div>
    </div>
  );
});

export function GoogleDriveKirtanTracklist() {
  const {
    tracks,
    loadingTracks,
    missingConfig,
    tracksError,
    activeTrack,
    isPlaying,
    isBuffering,
    playTrack,
    playQueue,
    refreshTracks,
  } = useKirtanLibrary();

  const [query, setQuery] = useState("");
  const [selectedRagi, setSelectedRagi] = useState<string>("All");
  const [selectedPlaylist, setSelectedPlaylist] = useState<string>("All");
  const [selectedPehar, setSelectedPehar] = useState<PeharId | "All">("All");
  const [selectedRaagFilter, setSelectedRaagFilter] = useState<string>("All");

  // Hydration-safe live local clock Pehar (SSR renders neutral deterministic N4, then syncs on mount)
  const [liveClock, setLiveClock] = useState<{
    hour: number;
    timeStr: string;
  } | null>(null);

  useEffect(() => {
    const syncNow = () => {
      const now = new Date();
      setLiveClock({
        hour: now.getHours(),
        timeStr: now.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      });
    };
    syncNow();
    const timer = window.setInterval(syncNow, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const livePehar: PeharDefinition = useMemo(() => {
    return liveClock ? getPeharForHour(liveClock.hour) : PEHAR_SCHEDULE[0];
  }, [liveClock]);

  // Active atmospheric palette adapts to: selected Pehar -> playing track's Pehar -> live local Pehar
  const atmospherePehar: PeharDefinition = useMemo(() => {
    if (selectedPehar !== "All") return getPeharById(selectedPehar);
    if (activeTrack?.peharId) return getPeharById(activeTrack.peharId);
    return livePehar;
  }, [selectedPehar, activeTrack?.peharId, livePehar]);

  const lightSite = useLightSiteTheme();
  const theme = lightSite ? adaptPeharThemeForLightSurface(atmospherePehar.theme) : atmospherePehar.theme;
  const liveTheme = lightSite ? adaptPeharThemeForLightSurface(livePehar.theme) : livePehar.theme;

  // Live "Recommended For This Pehar" matching
  const recommendation = useMemo(
    () =>
      getRecommendedTracksForPehar(
        tracks,
        livePehar.id,
        (t) => t.peharId ?? null
      ),
    [tracks, livePehar.id]
  );

  const recommendedQueue =
    recommendation.exactMatches.length > 0
      ? recommendation.exactMatches
      : recommendation.nearestMatches;

  // Per-Pehar track counts for the interactive 8-Pehar timeline strip
  const countsByPehar = useMemo(() => {
    const map: Record<PeharId, number> = {
      N4: 0,
      D1: 0,
      D2: 0,
      D3: 0,
      D4: 0,
      N1: 0,
      N2: 0,
      N3: 0,
    };
    for (const t of tracks) {
      if (t.peharId && t.peharId in map) {
        map[t.peharId] += 1;
      }
    }
    return map;
  }, [tracks]);

  const ragiOptions = useMemo(() => {
    const unique = Array.from(new Set(tracks.map((t) => t.ragi))).filter(
      Boolean
    );
    return ["All", ...unique];
  }, [tracks]);

  const playlistOptions = useMemo(() => {
    const unique = Array.from(
      new Set(tracks.map((t) => t.playlist).filter((p): p is string => Boolean(p)))
    );
    return ["All", ...unique];
  }, [tracks]);

  const selectedPeharDef = useMemo(
    () => (selectedPehar === "All" ? null : getPeharById(selectedPehar)),
    [selectedPehar]
  );

  const filteredTracks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tracks.filter((track) => {
      if (selectedPehar !== "All" && track.peharId !== selectedPehar) {
        return false;
      }
      if (
        selectedRaagFilter !== "All" &&
        track.raagName !== selectedRaagFilter
      ) {
        return false;
      }
      if (selectedPlaylist !== "All" && track.playlist !== selectedPlaylist) {
        return false;
      }
      const matchesRagi =
        selectedRagi === "All" || track.ragi === selectedRagi;
      if (!matchesRagi) return false;
      if (!q) return true;
      return (
        track.title.toLowerCase().includes(q) ||
        (track.gurmukhiTitle || "").toLowerCase().includes(q) ||
        track.ragi.toLowerCase().includes(q) ||
        (track.raagName || "").toLowerCase().includes(q) ||
        (track.prescribedRaag || "").toLowerCase().includes(q) ||
        (track.performedRaag || "").toLowerCase().includes(q) ||
        (track.shabadTitle || "").toLowerCase().includes(q) ||
        (track.playlist || "").toLowerCase().includes(q) ||
        (typeof track.ang === "number" && `ang ${track.ang}`.includes(q)) ||
        (track.peharLabel || "").toLowerCase().includes(q)
      );
    });
  }, [
    tracks,
    query,
    selectedRagi,
    selectedPlaylist,
    selectedPehar,
    selectedRaagFilter,
  ]);

  const handleSelectPehar = (id: PeharId | "All") => {
    setSelectedPehar((prev) => (prev === id ? "All" : id));
    setSelectedRaagFilter("All");
  };

  return (
    <section
      aria-label="Gurbani Kirtan 8-Pehar Atmospheric Player"
      style={{
        background: theme.surfaceGradient,
        borderColor: theme.badgeBorder,
        boxShadow: `0 22px 50px -18px ${theme.glowRgba}, inset 0 1px 0 rgba(255, 255, 255, 0.08)`,
      }}
      className="kirtan-sanctuary w-full min-w-0 max-w-full rounded-3xl border text-[#F5F3EE] overflow-hidden transition-colors duration-200"
    >
      {/* Top Pehar Gradient Header & Live Suggestion Banner */}
      <div
        style={{ borderColor: "rgba(255, 255, 255, 0.1)" }}
        className="p-4 sm:p-6 border-b space-y-4 sm:space-y-5 min-w-0"
      >
        {/* Top Row: Radio Title + Live Clock + Sync Button */}
        <div className="flex flex-wrap items-start justify-between gap-3 min-w-0">
          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                style={{
                  backgroundColor: theme.badgeBg,
                  borderColor: theme.badgeBorder,
                  color: theme.badgeText,
                }}
                className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em]"
              >
                <WaveformBars
                  active={isPlaying}
                  accentHex={theme.accentHex}
                  secondaryHex={theme.secondaryHex}
                />
                <span>Kirtan for this time of day</span>
              </span>
              {liveClock && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/35 px-2.5 py-1 text-[11px] font-semibold text-[#E6E4DF]">
                  <Clock
                    style={{ color: theme.accentHex }}
                    className="h-3 w-3"
                  />
                  <span>
                    Local {liveClock.timeStr} · {livePehar.shortLabel}
                  </span>
                </span>
              )}
            </div>

            <h2 className="text-xl sm:text-2xl font-serif font-bold text-[#F5F3EE]">
              Kirtan · {livePehar.shortLabel}
            </h2>
            <p className="text-xs sm:text-sm text-[#AEABA3]">
              {loadingTracks && tracks.length === 0
                ? "Syncing Shabads from the Learn Sikhi Kirtan Sanctuary…"
                : tracksError
                  ? "Unable to sync Kirtan stream right now"
                  : missingConfig && tracks.length === 0
                    ? "Sanctuary Kirtan archive is ready for curated recordings."
                    : `${tracks.length} Shabad${tracks.length === 1 ? "" : "s"} curated across the 31 Raags & 8 Pehars`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void refreshTracks(true)}
            disabled={loadingTracks}
            aria-label={loadingTracks ? "Syncing…: refreshing Kirtan library" : "Sync Library: refresh Kirtan library"}
            style={{
              borderColor: theme.badgeBorder,
              color: theme.badgeText,
            }}
            className="sanctuary-interactive inline-flex items-center gap-1.5 rounded-full border bg-black/45 px-3.5 py-1.5 text-xs font-bold hover:bg-black/65 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loadingTracks ? "animate-spin" : ""}`}
            />
            {loadingTracks ? "Syncing…" : "Sync Library"}
          </button>
        </div>

        {/* Live "Recommended For This Pehar" Banner */}
        <div
          style={{
            backgroundColor: "rgba(0, 0, 0, 0.34)",
            borderColor: liveTheme.badgeBorder,
            boxShadow: `inset 0 1px 0 rgba(255,255,255,0.07), 0 8px 24px -12px ${liveTheme.glowRgba}`,
          }}
          className="rounded-2xl border p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0 max-w-full"
        >
          <div className="space-y-2 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                style={{
                  backgroundColor: liveTheme.badgeBg,
                  borderColor: liveTheme.badgeBorder,
                  color: liveTheme.badgeText,
                }}
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider"
              >
                <Sparkles className="h-3 w-3" />
                Recommended For This Pehar
              </span>
              <span className="text-xs font-bold text-[#F5F3EE]">
                {livePehar.code} ({livePehar.timeWindow})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[#AEABA3] mr-1">
                Active Raags:
              </span>
              {livePehar.raags.map((raag) => (
                <span
                  key={raag}
                  style={{
                    borderColor: liveTheme.badgeBorder,
                    color: liveTheme.badgeText,
                  }}
                  className="rounded-md border bg-white/5 px-2 py-0.5 text-[11px] font-bold"
                >
                  {raag}
                </span>
              ))}
            </div>

            <p className="text-xs text-[#E6E4DF]/85">
              {recommendation.exactMatches.length > 0
                ? `${recommendation.exactMatches.length} synced track${
                    recommendation.exactMatches.length === 1 ? "" : "s"
                  } in your Drive match ${livePehar.shortLabel} (${livePehar.timeWindow}).`
                : tracks.length > 0 && recommendation.nearestPehar
                  ? `No exact ${livePehar.shortLabel} MP3 uploaded yet — nearest available Raags synced from ${recommendation.nearestPehar.shortLabel} (${recommendation.nearestPehar.timeWindow}).`
                  : tracks.length > 0
                    ? "Showing top available Kirtan recordings from your Drive library."
                    : "Upload MP3s named with their Raag (e.g., Raag Asa, Raag Kalyan) to auto-slot them here."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {recommendedQueue.length > 0 && (
              <button
                type="button"
                onClick={() => playQueue(recommendedQueue, 0)}
                style={{
                  background: `linear-gradient(135deg, ${liveTheme.secondaryHex}, ${liveTheme.accentHex})`,
                  boxShadow: `0 8px 22px -6px ${liveTheme.glowRgba}`,
                }}
                className="sanctuary-interactive inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-extrabold text-[#0F1115] hover:brightness-105"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                {recommendation.exactMatches.length > 0
                  ? `Play Recommended for ${livePehar.shortLabel}`
                  : recommendation.nearestPehar
                    ? `Play Nearest (${recommendation.nearestPehar.shortLabel})`
                    : "Play Available Kirtan"}
              </button>
            )}
          </div>
        </div>

        {/* Interactive 24-Hour 8-Pehar Timeline Strip */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#E6E4DF]">
              <Disc3
                style={{ color: theme.accentHex }}
                className="h-3.5 w-3.5"
              />
              24-Hour 8-Pehar Timeline
            </span>
            {selectedPehar !== "All" && (
              <button
                type="button"
                onClick={() => handleSelectPehar("All")}
                style={{
                  borderColor: theme.badgeBorder,
                  color: theme.badgeText,
                }}
                className="rounded-full border bg-black/40 px-2.5 py-0.5 text-[11px] font-bold hover:bg-black/65"
              >
                Show All 8 Pehars
              </button>
            )}
          </div>

          <div
            role="tablist"
            aria-label="Browse Kirtan by 8 Pehars"
            className="flex flex-nowrap overflow-x-auto no-scrollbar snap-x snap-mandatory gap-2 pb-1 md:grid md:grid-cols-4 2xl:grid-cols-8 md:overflow-visible md:pb-0 min-w-0 max-w-full"
          >
            {PEHAR_SCHEDULE.map((pehar) => {
              const isSelected = selectedPehar === pehar.id;
              const isNow = livePehar.id === pehar.id;
              const count = countsByPehar[pehar.id] || 0;

              return (
                <button
                  key={pehar.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectPehar(pehar.id)}
                  style={
                    isSelected
                      ? {
                          backgroundColor: pehar.theme.badgeBg,
                          borderColor: pehar.theme.accentHex,
                          boxShadow: `0 6px 18px -6px ${pehar.theme.glowRgba}`,
                        }
                      : isNow
                        ? {
                            backgroundColor: "rgba(255,255,255,0.06)",
                            borderColor: pehar.theme.badgeBorder,
                          }
                        : {
                            backgroundColor: lightSite ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.32)",
                            borderColor: lightSite ? "rgba(0,0,0,0.14)" : "rgba(255,255,255,0.12)",
                          }
                  }
                  className="group shrink-0 w-[144px] sm:w-[156px] md:w-auto snap-start min-w-0 rounded-xl border p-2.5 text-left transition-colors hover:border-white/40 flex flex-col justify-between gap-1.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      style={{
                        color:
                          isSelected || isNow
                            ? pehar.theme.badgeText
                            : lightSite ? "#2a2723" : "#E6E4DF",
                      }}
                      className="text-[11px] font-extrabold truncate"
                    >
                      {pehar.shortLabel}
                    </span>
                    {isNow ? (
                      <span
                        title="Current live Pehar"
                        style={{ backgroundColor: pehar.theme.accentHex }}
                        className="h-2 w-2 rounded-full shrink-0 animate-pulse"
                      />
                    ) : (
                      <span className="text-[10px] font-mono text-[#AEABA3]">
                        {pehar.id}
                      </span>
                    )}
                  </div>

                  <p className="text-[10px] font-mono text-[#AEABA3] truncate">
                    {pehar.timeWindow}
                  </p>

                  <div className="flex items-center justify-between gap-1 pt-0.5">
                    <span className="text-[10px] text-[#E6E4DF]/75 truncate">
                      {pehar.raags.slice(0, 2).join(", ")}
                    </span>
                    <span
                      style={
                        count > 0
                          ? {
                              backgroundColor: pehar.theme.badgeBg,
                              color: pehar.theme.badgeText,
                            }
                          : undefined
                      }
                      className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold tabular-nums shrink-0 ${
                        count > 0 ? "" : "bg-white/5 text-[#AEABA3]"
                      }`}
                    >
                      {count}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Raag Chips for Selected Pehar */}
          {selectedPeharDef && (
            <div className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-1.5 pt-1 min-w-0 max-w-full">
              <span className="shrink-0 whitespace-nowrap text-[11px] font-semibold text-[#AEABA3] mr-1">
                {selectedPeharDef.shortLabel} Raags:
              </span>
              <button
                type="button"
                onClick={() => setSelectedRaagFilter("All")}
                style={
                  selectedRaagFilter === "All"
                    ? {
                        backgroundColor: selectedPeharDef.theme.accentHex,
                        color: "#0F1115",
                        borderColor: "transparent",
                      }
                    : {
                        backgroundColor: lightSite ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.35)",
                        borderColor: lightSite ? "rgba(0,0,0,0.14)" : "rgba(255,255,255,0.16)",
                        color: lightSite ? "#2a2723" : "#E6E4DF",
                      }
                }
                className="shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold"
              >
                All ({filteredTracks.length})
              </button>
              {selectedPeharDef.raags.map((r) => {
                const active = selectedRaagFilter === r;
                const rCount = tracks.filter(
                  (t) => t.peharId === selectedPeharDef.id && t.raagName === r
                ).length;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() =>
                      setSelectedRaagFilter((prev) => (prev === r ? "All" : r))
                    }
                    style={
                      active
                        ? {
                            backgroundColor: selectedPeharDef.theme.accentHex,
                            color: "#0F1115",
                            borderColor: "transparent",
                          }
                        : {
                            backgroundColor: "rgba(0,0,0,0.35)",
                            borderColor: selectedPeharDef.theme.badgeBorder,
                            color: selectedPeharDef.theme.badgeText,
                          }
                    }
                    className="shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors"
                  >
                    {formatRaagLabel(r)} {rCount > 0 ? `(${rCount})` : ""}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Search Input + Ragi Filter */}
        <div className="flex flex-col sm:flex-row gap-2.5 min-w-0">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#AEABA3]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Shabad title, Ragi, Raag (e.g. Asa, Bilawal), or Pehar…"
              aria-label="Search Kirtan tracks by Ragi, Raag, or Shabad title"
              style={{ borderColor: "rgba(255,255,255,0.18)" }}
              className="w-full min-w-0 rounded-2xl border bg-black/45 pl-10 pr-4 py-2.5 text-xs sm:text-sm text-[#F5F3EE] placeholder:text-[#AEABA3] focus:border-white/50 focus:outline-none"
            />
          </div>
          {playlistOptions.length > 1 && (
            <select
              value={selectedPlaylist}
              onChange={(e) => setSelectedPlaylist(e.target.value)}
              aria-label="Filter by Playlist"
              style={{ borderColor: "rgba(255,255,255,0.18)" }}
              className="w-full sm:w-auto min-w-0 rounded-2xl border bg-black/45 px-3.5 py-2.5 text-xs font-semibold text-[#F5F3EE] focus:border-white/50 focus:outline-none"
            >
              {playlistOptions.map((p) => (
                <option key={p} value={p}>
                  {p === "All" ? "All Playlists" : p}
                </option>
              ))}
            </select>
          )}
          {ragiOptions.length > 6 && (
            <select
              value={selectedRagi}
              onChange={(e) => setSelectedRagi(e.target.value)}
              aria-label="Filter by Ragi"
              style={{ borderColor: "rgba(255,255,255,0.18)" }}
              className="w-full sm:w-auto min-w-0 rounded-2xl border bg-black/45 px-3.5 py-2.5 text-xs font-semibold text-[#F5F3EE] focus:border-white/50 focus:outline-none"
            >
              {ragiOptions.map((r) => (
                <option key={r} value={r}>
                  {r === "All" ? "All Ragis" : r}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Shared-element sliding Ragi filter pills (when 2–6 Ragis) */}
        {ragiOptions.length > 2 && ragiOptions.length <= 6 && (
          <div
            className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-1.5 min-w-0 max-w-full"
            role="tablist"
            aria-label="Filter Kirtan by Ragi"
          >
            {ragiOptions.map((ragi) => {
              const active = selectedRagi === ragi;
              return (
                <button
                  key={ragi}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedRagi(ragi)}
                  className={`relative shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "text-[#0F1115]"
                      : "text-[#E6E4DF] hover:text-white"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="kirtan-ragi-active-pill"
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 32,
                      }}
                      style={{
                        background: `linear-gradient(90deg, ${theme.secondaryHex}, ${theme.accentHex})`,
                      }}
                      className="absolute inset-0 rounded-full"
                    />
                  )}
                  <span className="relative z-10">
                    {ragi === "All" ? "All Ragis" : ragi}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Streaming Tracklist Body */}
      <div className="divide-y divide-white/[0.08] min-h-[14rem] max-h-[34rem] overflow-y-auto">
        {loadingTracks && tracks.length === 0 ? (
          <div className="p-5 space-y-3" aria-busy="true">
            {[1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="flex items-center justify-between gap-3 animate-pulse py-1.5"
              >
                <div className="flex items-center gap-3.5 flex-1">
                  <span className="h-10 w-10 rounded-full bg-white/10 shrink-0" />
                  <div className="space-y-1.5 flex-1">
                    <div className="h-3.5 w-2/3 rounded bg-white/15" />
                    <div className="h-2.5 w-1/3 rounded bg-white/10" />
                  </div>
                </div>
                <span className="h-8 w-16 rounded-full bg-white/15" />
              </div>
            ))}
          </div>
        ) : tracksError ? (
          <div
            role="alert"
            className="p-6 text-center space-y-3 text-xs text-amber-200"
          >
            <p className="font-serif text-sm font-bold text-amber-100">
              Could not load Kirtan stream
            </p>
            <p className="max-w-md mx-auto leading-relaxed text-[#E6E4DF]">
              {tracksError}
            </p>
            <button
              type="button"
              onClick={() => void refreshTracks(true)}
              disabled={loadingTracks}
              style={{
                background: `linear-gradient(90deg, ${theme.secondaryHex}, ${theme.accentHex})`,
              }}
              className="sanctuary-interactive inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold text-[#0F1115] hover:brightness-105 disabled:opacity-50"
            >
              {loadingTracks ? "Retrying…" : "↻ Retry Sync"}
            </button>
          </div>
        ) : missingConfig && tracks.length === 0 ? (
          <div className="p-6 text-center space-y-3 text-xs text-[#E6E4DF]">
            <Music2
              style={{ color: theme.accentHex }}
              className="h-5 w-5 mx-auto opacity-85"
            />
            <p className="font-serif text-sm font-bold text-amber-200">
              Kirtan Library Is Being Prepared
            </p>
            <p className="max-w-md mx-auto leading-relaxed text-[#AEABA3]">
              No Kirtan tracks are published in the Sanctuary archive yet.
              Sevadars and Founders can add curated recordings from the Admin
              Kirtan Manager, or members can suggest a Shabad below.
            </p>
            <button
              type="button"
              onClick={() => void refreshTracks(true)}
              disabled={loadingTracks}
              style={{
                borderColor: theme.badgeBorder,
                color: theme.badgeText,
              }}
              className="sanctuary-interactive inline-flex items-center gap-1.5 rounded-full border bg-black/40 px-4 py-1.5 text-xs font-bold disabled:opacity-50"
            >
              {loadingTracks ? "Checking…" : "↻ Check Again"}
            </button>
          </div>
        ) : filteredTracks.length === 0 ? (
          <div className="p-8 text-center space-y-2.5 text-xs text-[#E6E4DF]">
            <Music2
              style={{ color: theme.accentHex }}
              className="h-5 w-5 mx-auto opacity-80"
            />
            <p className="font-semibold">
              {tracks.length === 0
                ? "No Shabads are synced in this library yet. Click Sync Library after adding tracks."
                : selectedPeharDef
                  ? `No uploaded MP3s detected for ${selectedPeharDef.shortLabel} (${selectedPeharDef.raags.join(", ")}) yet.`
                  : "No Shabads match your search filter."}
            </p>
            {selectedPehar !== "All" && (
              <button
                type="button"
                onClick={() => handleSelectPehar("All")}
                style={{
                  borderColor: theme.badgeBorder,
                  color: theme.badgeText,
                }}
                className="rounded-full border bg-black/40 px-3.5 py-1.5 text-xs font-bold"
              >
                Browse All Uploaded Kirtan
              </button>
            )}
          </div>
        ) : (
          filteredTracks.map((track, idx) => {
            const isCurrent = activeTrack?.id === track.id;
            const isActivePlaying = isCurrent && isPlaying;
            return (
              <KirtanTrackRow
                key={track.id}
                track={track}
                index={idx}
                isCurrent={isCurrent}
                isActivePlaying={isActivePlaying}
                isBuffering={isCurrent && isBuffering}
                fallbackTheme={theme}
                onPlay={playTrack}
              />
            );
          })
        )}
      </div>
    </section>
  );
}
