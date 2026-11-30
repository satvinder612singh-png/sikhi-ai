"use client";

import React, { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Pause, Play, Square, Volume2 } from "lucide-react";

const SPEED_OPTIONS = [0.85, 1, 1.25] as const;
type SpeechSpeed = (typeof SPEED_OPTIONS)[number];

export interface VoiceReaderBarProps {
  title: string;
  text: string;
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
    .replace(/[-•|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Built-in Voice Helper powered by `window.speechSynthesis`.
 * - Play / Pause, Stop, and Speed selector (0.85x, 1x, 1.25x).
 * - Automatically cancels speech when `sourceKey` changes, route changes, or unmounts.
 */
export function VoiceReaderBar({
  title,
  text,
  sourceKey,
  label = "Voice Helper",
  className = "",
}: VoiceReaderBarProps) {
  const pathname = usePathname();
  const [supported, setSupported] = useState(false);
  const [status, setStatus] = useState<"idle" | "speaking" | "paused">("idle");
  const [speed, setSpeed] = useState<SpeechSpeed>(1);

  useEffect(() => {
    setSupported(
      typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        typeof window.SpeechSynthesisUtterance !== "undefined"
    );
  }, []);

  const stopSpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser speech cleanup error
      }
    }
    setStatus("idle");
  }, []);

  // Cancel whenever content source changes, route changes, or component unmounts
  useEffect(() => {
    stopSpeech();
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
      }
    };
  }, [sourceKey, pathname, stopSpeech]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.addEventListener("beforeunload", stopSpeech);
    return () => window.removeEventListener("beforeunload", stopSpeech);
  }, [stopSpeech]);

  const startSpeaking = useCallback(
    (rateOverride?: SpeechSpeed) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        return;
      }
      const synth = window.speechSynthesis;
      synth.cancel();

      const cleaned = stripMarkdownForSpeech(text);
      if (!cleaned) return;

      const utterance = new window.SpeechSynthesisUtterance(cleaned);
      utterance.rate = rateOverride ?? speed;
      utterance.lang = "en-US";
      utterance.onstart = () => setStatus("speaking");
      utterance.onend = () => setStatus("idle");
      utterance.onerror = () => setStatus("idle");

      setStatus("speaking");
      synth.speak(utterance);
    },
    [speed, text]
  );

  const handlePlayPause = () => {
    if (!supported) return;
    const synth = window.speechSynthesis;

    if (status === "idle") {
      startSpeaking();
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
      if (typeof synth.resume === "function") {
        synth.resume();
        setStatus("speaking");
      } else {
        startSpeaking();
      }
    }
  };

  const handleSpeedChange = (nextSpeed: SpeechSpeed) => {
    setSpeed(nextSpeed);
    if (status === "speaking" || status === "paused") {
      startSpeaking(nextSpeed);
    }
  };

  if (!supported) return null;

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
      }}
      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 backdrop-blur-md transition-colors ${className}`}
    >
      {/* Left: Play/Pause + Live Equalizer Indicator */}
      <div className="flex items-center gap-2.5 min-w-0">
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
          className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold shadow-sm hover:border-[#C59B27] transition"
        >
          {status === "speaking" ? (
            <>
              <Pause className="h-3.5 w-3.5" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 text-[#C59B27]" />
              <span>{status === "paused" ? "Resume" : "Listen"}</span>
            </>
          )}
        </button>

        {status !== "idle" && (
          <button
            type="button"
            onClick={stopSpeech}
            aria-label="Stop reading aloud"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border text-xs hover:border-red-500/50 hover:text-red-400 transition"
          >
            <Square className="h-3 w-3 fill-current" />
          </button>
        )}

        <div className="flex items-center gap-2 min-w-0">
          {status === "speaking" ? (
            <span
              aria-hidden="true"
              className="inline-flex items-end gap-0.5 h-3.5"
            >
              <span className="w-0.5 h-2 rounded-full bg-[#C59B27] animate-pulse motion-reduce:animate-none" />
              <span className="w-0.5 h-3.5 rounded-full bg-[#C59B27] animate-pulse motion-reduce:animate-none" />
              <span className="w-0.5 h-2.5 rounded-full bg-[#C59B27] animate-pulse motion-reduce:animate-none" />
            </span>
          ) : (
            <Volume2 className="h-3.5 w-3.5 text-[#C59B27] shrink-0" />
          )}
          <span className="text-xs font-semibold truncate">
            {status === "speaking"
              ? "Reading aloud…"
              : status === "paused"
                ? "Paused"
                : label}
          </span>
        </div>
      </div>

      {/* Right: Speed Selector */}
      <div className="flex items-center gap-1 shrink-0">
        <span
          style={{ color: "var(--theme-text-muted)" }}
          className="text-[10px] font-bold uppercase tracking-wider mr-1"
        >
          Speed
        </span>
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
              className="rounded-lg border px-2 py-1 text-[11px] font-bold transition"
            >
              {opt}x
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default VoiceReaderBar;
