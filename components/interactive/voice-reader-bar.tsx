"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  Square,
  Volume2,
} from "lucide-react";
import { AUDIO_FOCUS_EVENT } from "@/components/kirtan-player";

let activeSpeechReader: symbol | null = null;

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5] as const;
type SpeechSpeed = (typeof SPEED_OPTIONS)[number];

const VOICE_PREF_KEY = "learnsikhi_voice_reader_pref_v2";
const POSITION_PREFIX = "learnsikhi_voice_pos_v2_";
const GURMUKHI_RE = /[\u0A00-\u0A7F]/;

export interface VoiceReaderBarProps {
  title: string;
  text: string;
  punjabiText?: string;
  sourceKey: string;
  label?: string;
  className?: string;
}

/**
 * Strips Markdown formatting into natural spoken prose for `window.speechSynthesis`.
 */
export function stripMarkdownForSpeech(raw: string): string {
  return (raw || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/[*_`~]/g, "")
    .replace(/[|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Strips Gurmukhi script segments when speaking in an English voice so sacred
 * Gurbani text is never distorted or mispronounced by English speech engines.
 */
function stripGurmukhiForEnglishVoice(raw: string): string {
  return raw
    .replace(/[\u0A00-\u0A7F\u0964\u0965]+/g, " ")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Splits prose into bounded sentences (~180-220 chars max) to avoid Chromium's
 * ~15-second long-utterance cutoff and enable live sentence highlighting.
 */
function splitIntoSentences(cleaned: string): string[] {
  if (!cleaned) return [];
  const rawParts = cleaned
    .split(/(?<=[.!?।॥])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const part of rawParts) {
    if (part.length <= 220) {
      chunks.push(part);
      continue;
    }
    const subParts = part.split(/(?<=[,;:])\s+/);
    let buf = "";
    for (const sub of subParts) {
      if ((buf + " " + sub).trim().length <= 220) {
        buf = (buf + " " + sub).trim();
      } else {
        if (buf) chunks.push(buf);
        if (sub.length <= 220) {
          buf = sub;
        } else {
          const words = sub.split(/\s+/);
          let wbuf = "";
          for (const w of words) {
            if ((wbuf + " " + w).trim().length > 200 && wbuf) {
              chunks.push(wbuf);
              wbuf = w;
            } else {
              wbuf = (wbuf + " " + w).trim();
            }
          }
          buf = wbuf;
        }
      }
    }
    if (buf) chunks.push(buf);
  }
  return chunks;
}

function rankEnglishVoice(v: SpeechSynthesisVoice): number {
  const n = v.name.toLowerCase();
  let score = 0;
  if (n.includes("natural") || n.includes("neural") || n.includes("enhanced") || n.includes("premium")) {
    score += 40;
  }
  if (n.includes("google") || n.includes("aria") || n.includes("sonia") || n.includes("samantha") || n.includes("daniel")) {
    score += 25;
  }
  if (v.lang.toLowerCase().startsWith("en-gb") || v.lang.toLowerCase().startsWith("en-us")) {
    score += 15;
  }
  if (v.localService) score += 5;
  return score;
}

/**
 * Upgraded Device-Native Voice Reader (Zero Paid TTS):
 * - Loads device voices via `getVoices()` + `voiceschanged`
 * - Curated English voice selector with Voice Preview
 * - Honest Punjabi (`pa-IN`/`pa-Guru-IN`) voice detection — never reads Gurmukhi
 *   through an English voice
 * - Sentence chunking (eliminates Chrome 15s cutoff) + live sentence display
 * - Speed selector (0.75x, 1x, 1.25x, 1.5x) without restarting from beginning
 * - Reading position memory (`localStorage`)
 * - Coordinated with Kirtan via `AUDIO_FOCUS_EVENT`
 * - Cancels cleanly on unmount, route change, `pagehide`, and `beforeunload`
 */
export function VoiceReaderBar({
  title,
  text,
  punjabiText,
  sourceKey,
  label = "Voice Reader",
  className = "",
}: VoiceReaderBarProps) {
  const pathname = usePathname();
  const [supported, setSupported] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedEnVoiceUri, setSelectedEnVoiceUri] = useState<string>("");
  const [selectedPaVoiceUri, setSelectedPaVoiceUri] = useState<string>("");
  const [languageMode, setLanguageMode] = useState<"en" | "pa">("en");
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const [status, setStatus] = useState<"idle" | "speaking" | "paused">("idle");
  const [speed, setSpeed] = useState<SpeechSpeed>(1);
  const [sentenceIndex, setSentenceIndex] = useState(0);

  const runTokenRef = useRef(0);
  const readerId = useRef(Symbol("voice-reader"));
  const speedRef = useRef<SpeechSpeed>(1);
  const indexRef = useRef(0);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    indexRef.current = sentenceIndex;
  }, [sentenceIndex]);

  const englishVoices = useMemo(
    () =>
      voices
        .filter((v) => v.lang.toLowerCase().startsWith("en"))
        .sort((a, b) => rankEnglishVoice(b) - rankEnglishVoice(a)),
    [voices]
  );

  const punjabiVoices = useMemo(
    () =>
      voices.filter((v) => {
        const l = v.lang.toLowerCase();
        const n = v.name.toLowerCase();
        return l.startsWith("pa") || n.includes("punjabi") || n.includes("gurmukhi");
      }),
    [voices]
  );

  const hasPunjabiContent = useMemo(
    () => Boolean((punjabiText && punjabiText.trim()) || GURMUKHI_RE.test(text || "")),
    [punjabiText, text]
  );

  const sentences = useMemo(() => {
    if (languageMode === "pa" && punjabiVoices.length > 0) {
      const paSource = punjabiText?.trim() || text;
      return splitIntoSentences(stripMarkdownForSpeech(paSource));
    }
    const enCleaned = stripGurmukhiForEnglishVoice(stripMarkdownForSpeech(text));
    return splitIntoSentences(enCleaned);
  }, [languageMode, punjabiVoices.length, punjabiText, text]);

  // Detect Web Speech API & populate voices via voiceschanged
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("speechSynthesis" in window) ||
      typeof window.SpeechSynthesisUtterance === "undefined"
    ) {
      return;
    }
    setSupported(true);

    try {
      const savedPref = window.localStorage.getItem(VOICE_PREF_KEY);
      if (savedPref) {
        const parsed = JSON.parse(savedPref) as {
          enUri?: string;
          paUri?: string;
          speed?: SpeechSpeed;
        };
        if (parsed.enUri) setSelectedEnVoiceUri(parsed.enUri);
        if (parsed.paUri) setSelectedPaVoiceUri(parsed.paUri);
        if (
          parsed.speed &&
          (SPEED_OPTIONS as readonly number[]).includes(parsed.speed)
        ) {
          setSpeed(parsed.speed);
        }
      }
    } catch {
      // ignore storage errors
    }

    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices() || [];
      if (list.length > 0) {
        setVoices(list);
      }
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", loadVoices);
    };
  }, []);

  // Auto-select top natural English & Punjabi voice once voices arrive
  useEffect(() => {
    if (englishVoices.length > 0 && !selectedEnVoiceUri) {
      setSelectedEnVoiceUri(englishVoices[0].voiceURI);
    }
    if (punjabiVoices.length > 0 && !selectedPaVoiceUri) {
      setSelectedPaVoiceUri(punjabiVoices[0].voiceURI);
    }
  }, [englishVoices, punjabiVoices, selectedEnVoiceUri, selectedPaVoiceUri]);

  // Persist voice & speed preferences
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        VOICE_PREF_KEY,
        JSON.stringify({
          enUri: selectedEnVoiceUri,
          paUri: selectedPaVoiceUri,
          speed,
        })
      );
    } catch {
      // ignore
    }
  }, [selectedEnVoiceUri, selectedPaVoiceUri, speed]);

  // Restore saved reading position for this sourceKey
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const savedIdx = Number(
        window.localStorage.getItem(`${POSITION_PREFIX}${sourceKey}`) || "0"
      );
      if (Number.isInteger(savedIdx) && savedIdx >= 0 && savedIdx < sentences.length) {
        setSentenceIndex(savedIdx);
      } else {
        setSentenceIndex(0);
      }
    } catch {
      setSentenceIndex(0);
    }
  }, [sourceKey, sentences.length]);

  const persistPosition = useCallback(
    (idx: number) => {
      if (typeof window === "undefined") return;
      try {
        window.localStorage.setItem(`${POSITION_PREFIX}${sourceKey}`, String(idx));
      } catch {
        // ignore
      }
    },
    [sourceKey]
  );

  const releaseSpeech = useCallback(() => {
    runTokenRef.current += 1;
    if (activeSpeechReader !== readerId.current) return;
    activeSpeechReader = null;
    window.speechSynthesis.cancel();
  }, []);

  const stopSpeech = useCallback(() => {
    releaseSpeech();
    setStatus("idle");
  }, [releaseSpeech]);

  const claimSpeech = useCallback(() => {
    window.dispatchEvent(new CustomEvent(AUDIO_FOCUS_EVENT, {
      detail: { owner: "voice-reader", readerId: readerId.current },
    }));
    activeSpeechReader = readerId.current;
  }, []);

  useEffect(() => {
    stopSpeech();
    return releaseSpeech;
  }, [sourceKey, pathname, stopSpeech, releaseSpeech]);

  useEffect(() => {
    const onAudioFocus = (event: Event) => {
      const focus = (event as CustomEvent<{ owner?: string; readerId?: symbol }>).detail;
      if (focus?.owner && focus.readerId !== readerId.current && activeSpeechReader === readerId.current) {
        stopSpeech();
      }
    };
    window.addEventListener("beforeunload", stopSpeech);
    window.addEventListener("pagehide", stopSpeech);
    window.addEventListener(AUDIO_FOCUS_EVENT, onAudioFocus);
    return () => {
      window.removeEventListener("beforeunload", stopSpeech);
      window.removeEventListener("pagehide", stopSpeech);
      window.removeEventListener(AUDIO_FOCUS_EVENT, onAudioFocus);
    };
  }, [stopSpeech]);

  const activeVoice = useMemo(() => {
    if (languageMode === "pa" && punjabiVoices.length > 0) {
      return (
        punjabiVoices.find((v) => v.voiceURI === selectedPaVoiceUri) ||
        punjabiVoices[0]
      );
    }
    return (
      englishVoices.find((v) => v.voiceURI === selectedEnVoiceUri) ||
      englishVoices[0] ||
      null
    );
  }, [
    languageMode,
    punjabiVoices,
    selectedPaVoiceUri,
    englishVoices,
    selectedEnVoiceUri,
  ]);

  const speakFromIndex = useCallback(
    (startIdx: number, rateOverride?: SpeechSpeed) => {
      if (
        typeof window === "undefined" ||
        !("speechSynthesis" in window) ||
        sentences.length === 0
      ) {
        return;
      }

      const clampedIdx = Math.max(0, Math.min(startIdx, sentences.length - 1));
      const token = ++runTokenRef.current;
      const synth = window.speechSynthesis;
      claimSpeech();
      synth.cancel();
      if (synth.paused) synth.resume();

      const speakNext = (idx: number) => {
        if (runTokenRef.current !== token) return;
        if (idx >= sentences.length) {
          activeSpeechReader = null;
          setStatus("idle");
          setSentenceIndex(0);
          persistPosition(0);
          return;
        }

        setSentenceIndex(idx);
        persistPosition(idx);

        const utt = new window.SpeechSynthesisUtterance(sentences[idx]);
        utt.rate = rateOverride ?? speedRef.current;
        if (activeVoice) {
          utt.voice = activeVoice;
          utt.lang = activeVoice.lang;
        } else {
          utt.lang = languageMode === "pa" ? "pa-IN" : "en-US";
        }

        utt.onstart = () => {
          if (runTokenRef.current === token) setStatus("speaking");
        };
        utt.onend = () => {
          if (runTokenRef.current === token) {
            speakNext(idx + 1);
          }
        };
        utt.onerror = () => {
          if (runTokenRef.current === token) {
            activeSpeechReader = null;
            setStatus("idle");
          }
        };

        setStatus("speaking");
        synth.speak(utt);
      };

      speakNext(clampedIdx);
    },
    [sentences, activeVoice, languageMode, persistPosition, claimSpeech]
  );

  const handlePlayPause = () => {
    if (!supported || sentences.length === 0) return;
    const synth = window.speechSynthesis;

    if (status === "idle" || activeSpeechReader !== readerId.current) {
      speakFromIndex(indexRef.current);
      return;
    }

    if (status === "speaking") {
      if (typeof synth.pause === "function") {
        synth.pause();
        setStatus("paused");
      } else {
        stopSpeech();
      }
      return;
    }

    if (status === "paused") {
      claimSpeech();
      if (typeof synth.resume === "function") {
        synth.resume();
        setStatus("speaking");
      } else {
        speakFromIndex(indexRef.current);
      }
    }
  };

  const handleSpeedChange = (nextSpeed: SpeechSpeed) => {
    setSpeed(nextSpeed);
    speedRef.current = nextSpeed;
    if (status === "speaking" || status === "paused") {
      speakFromIndex(indexRef.current, nextSpeed);
    }
  };

  const handlePreviewVoice = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    const token = ++runTokenRef.current;
    claimSpeech();
    synth.cancel();
    if (synth.paused) synth.resume();
    setStatus("idle");
    const sample =
      languageMode === "pa" && punjabiVoices.length > 0
        ? "ਵਾਹਿਗੁਰੂ ਜੀ ਕਾ ਖਾਲਸਾ, ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਿਹ।"
        : "Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh. This is your Learn Sikhi reading voice.";
    const utt = new window.SpeechSynthesisUtterance(sample);
    utt.rate = speedRef.current;
    if (activeVoice) {
      utt.voice = activeVoice;
      utt.lang = activeVoice.lang;
    }
    const finish = () => {
      if (runTokenRef.current === token) activeSpeechReader = null;
    };
    utt.onend = finish;
    utt.onerror = finish;
    synth.speak(utt);
  };

  const stepSentence = (delta: number) => {
    const nextIdx = Math.max(
      0,
      Math.min(sentences.length - 1, sentenceIndex + delta)
    );
    setSentenceIndex(nextIdx);
    persistPosition(nextIdx);
    if (status === "speaking" || status === "paused") {
      speakFromIndex(nextIdx);
    }
  };

  const resetPosition = () => {
    stopSpeech();
    setSentenceIndex(0);
    persistPosition(0);
  };

  if (!supported || sentences.length === 0) return null;

  const activeSentenceText = sentences[sentenceIndex] || "";

  return (
    <div
      role="region"
      aria-label={`Read aloud: ${title}`}
      style={{
        backgroundColor: "var(--bg-tertiary)",
        borderColor:
          status === "speaking"
            ? "var(--accent-primary)"
            : "var(--border-subtle)",
        color: "var(--text-primary)",
      }}
      className={`rounded-2xl border px-3.5 py-2.5 space-y-2 backdrop-blur-md transition-colors ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Left: Play/Pause, Step, Stop, Status */}
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handlePlayPause}
            style={{
              background:
                status === "speaking"
                  ? "linear-gradient(135deg, var(--cta-from), var(--cta-to))"
                  : "var(--bg-surface)",
              borderColor:
                status === "speaking"
                  ? "transparent"
                  : "var(--brand-pill-border, var(--border-subtle))",
              color:
                status === "speaking"
                  ? "var(--cta-text)"
                  : "var(--text-primary)",
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold shadow-sm hover:border-[var(--accent-primary)] transition"
          >
            {status === "speaking" ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span>
                  {status === "paused"
                    ? "Resume"
                    : sentenceIndex > 0
                      ? `Resume (${sentenceIndex + 1}/${sentences.length})`
                      : "Listen"}
                </span>
              </>
            )}
          </button>

          {sentences.length > 1 && (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => stepSentence(-1)}
                disabled={sentenceIndex === 0}
                aria-label="Previous sentence"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => stepSentence(1)}
                disabled={sentenceIndex >= sentences.length - 1}
                aria-label="Next sentence"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border disabled:opacity-40"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {(status !== "idle" || sentenceIndex > 0) && (
            <button
              type="button"
              onClick={status !== "idle" ? stopSpeech : resetPosition}
              aria-label={status !== "idle" ? "Stop reading aloud" : "Restart from beginning"}
              title={status !== "idle" ? "Stop reading" : "Restart from sentence 1"}
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border text-xs hover:border-red-500/50 transition"
            >
              {status !== "idle" ? (
                <Square className="h-3 w-3 fill-current" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          <div className="flex items-center gap-1.5 min-w-0">
            <Volume2 className="h-3.5 w-3.5 text-[var(--accent-primary)] shrink-0" />
            <span className="text-xs font-semibold truncate">
              {status === "speaking"
                ? `Reading ${sentenceIndex + 1} / ${sentences.length}`
                : status === "paused"
                  ? `Paused (${sentenceIndex + 1} / ${sentences.length})`
                  : label}
            </span>
          </div>
        </div>

        {/* Right: Speed Selector + Voice Settings Toggle */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {SPEED_OPTIONS.map((opt) => {
            const active = speed === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => handleSpeedChange(opt)}
                aria-pressed={active}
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
                className="rounded-lg border px-2 py-1 text-[11px] font-bold transition tabular-nums"
              >
                {opt}x
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setShowVoiceSettings((v) => !v)}
            aria-expanded={showVoiceSettings}
            aria-label="Voice and language settings"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: showVoiceSettings
                ? "var(--accent-primary)"
                : "var(--border-subtle)",
            }}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold"
          >
            <Settings2 className="h-3 w-3" />
            <span className="hidden sm:inline">Voice</span>
          </button>
        </div>
      </div>

      {/* Highlighted active sentence strip while speaking or paused */}
      {status !== "idle" && activeSentenceText && (
        <div
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--accent-primary)",
          }}
          className="rounded-xl border-l-4 px-3 py-2 text-xs leading-relaxed"
        >
          <span className="font-medium">{activeSentenceText}</span>
        </div>
      )}

      {/* Voice & Language Settings Drawer */}
      {showVoiceSettings && (
        <div
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
          className="rounded-xl border p-3 space-y-2.5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  stopSpeech();
                  setLanguageMode("en");
                }}
                style={
                  languageMode === "en"
                    ? {
                        backgroundColor: "var(--accent-primary)",
                        color: "var(--cta-text)",
                      }
                    : {
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }
                }
                className="rounded-lg border border-transparent px-2.5 py-1 text-[11px] font-bold"
              >
                English ({englishVoices.length} voices)
              </button>
              {hasPunjabiContent && (
                <button
                  type="button"
                  disabled={punjabiVoices.length === 0}
                  onClick={() => {
                    stopSpeech();
                    setLanguageMode("pa");
                  }}
                  style={
                    languageMode === "pa" && punjabiVoices.length > 0
                      ? {
                          backgroundColor: "var(--accent-primary)",
                          color: "var(--cta-text)",
                        }
                      : {
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                        }
                  }
                  className="rounded-lg border border-transparent px-2.5 py-1 text-[11px] font-bold disabled:opacity-50"
                >
                  Punjabi ({punjabiVoices.length})
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handlePreviewVoice}
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-lg border px-2.5 py-1 text-[11px] font-bold hover:border-[var(--accent-primary)]"
            >
              Preview Voice
            </button>
          </div>

          {languageMode === "en" && englishVoices.length > 0 && (
            <select
              value={selectedEnVoiceUri}
              onChange={(e) => setSelectedEnVoiceUri(e.target.value)}
              aria-label="Select English reading voice"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="w-full rounded-lg border px-2.5 py-1.5 text-xs"
            >
              {englishVoices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          )}

          {languageMode === "pa" && punjabiVoices.length > 0 && (
            <select
              value={selectedPaVoiceUri}
              onChange={(e) => setSelectedPaVoiceUri(e.target.value)}
              aria-label="Select Punjabi reading voice"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="w-full rounded-lg border px-2.5 py-1.5 text-xs"
            >
              {punjabiVoices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          )}

          {hasPunjabiContent && punjabiVoices.length === 0 && (
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-[11px] leading-relaxed"
            >
              No Punjabi voice is installed on this browser/device. Reading
              English text only so sacred Gurmukhi script is never mispronounced.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default VoiceReaderBar;
