"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  RotateCw,
  Shuffle,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  DAILY_GURBANI_WORDS,
  QUICK_SIKHI_TRIVIA,
} from "@/lib/starter-community-content";
import { FUTURISTIC_EASE, FUTURISTIC_SPRING } from "@/lib/motion-presets";

type WidgetMode = "word" | "trivia";

/**
 * Interactive Daily Gurbani Word & Quick Sikhi Trivia Flip-Card Widget.
 * - Mode 1: 3D Flip-Card exploring a Gurbani concept (Gurmukhi front ↔ meaning & reflection back).
 * - Mode 2: Interactive Quick Sikhi Trivia with instant answer explanation & score streak.
 * - Respects `prefers-reduced-motion` (clean opacity cross-fade instead of 3D flip).
 */
export function DailySikhiFlipCard() {
  const prefersReducedMotion = useReducedMotion();
  const [mode, setMode] = useState<WidgetMode>("word");

  // Seed initial word by day of month so every day highlights a fresh Gurmat term
  const daySeed = useMemo(() => {
    const now = new Date();
    return (now.getDate() + now.getMonth() * 3) % DAILY_GURBANI_WORDS.length;
  }, []);

  const [wordIdx, setWordIdx] = useState<number>(daySeed);
  const [flipped, setFlipped] = useState(false);

  const [triviaIdx, setTriviaIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);

  const word = DAILY_GURBANI_WORDS[wordIdx] || DAILY_GURBANI_WORDS[0];
  const trivia = QUICK_SIKHI_TRIVIA[triviaIdx] || QUICK_SIKHI_TRIVIA[0];

  const cycleWord = (delta: number) => {
    setFlipped(false);
    setWordIdx(
      (prev) =>
        (prev + delta + DAILY_GURBANI_WORDS.length) % DAILY_GURBANI_WORDS.length
    );
  };

  const shuffleWord = () => {
    setFlipped(false);
    setWordIdx((prev) => (prev + 3) % DAILY_GURBANI_WORDS.length);
  };

  const handleSelectTriviaOption = (idx: number) => {
    if (selectedOption !== null) return;
    setSelectedOption(idx);
    if (idx === trivia.correctIndex) {
      setStreak((s) => s + 1);
    } else {
      setStreak(0);
    }
  };

  const nextTrivia = () => {
    setSelectedOption(null);
    setTriviaIdx((prev) => (prev + 1) % QUICK_SIKHI_TRIVIA.length);
  };

  return (
    <section
      aria-label="Daily Gurbani Word and Quick Sikhi Trivia"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--brand-pill-border, var(--border-subtle))",
      }}
      className="relative overflow-hidden rounded-2xl border p-4 sm:p-5 shadow-sm"
    >
      {/* Top Mode Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
        <div className="flex items-center gap-2">
          <span
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border text-[#C59B27]"
          >
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#C59B27]">
              Interactive Practice
            </p>
            <h2 className="font-serif text-base sm:text-lg font-bold leading-tight">
              {mode === "word"
                ? "Daily Gurbani Word Flip-Card"
                : "Quick Sikhi Trivia"}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
            }}
            role="tablist"
            aria-label="Practice widget mode"
            className="inline-flex rounded-full border p-0.5"
          >
            {(
              [
                {
                  id: "word",
                  label: "Word Card",
                  icon: <BookOpen className="h-3.5 w-3.5" />,
                },
                {
                  id: "trivia",
                  label: "Quick Trivia",
                  icon: <HelpCircle className="h-3.5 w-3.5" />,
                },
              ] as const
            ).map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMode(tab.id)}
                  className={`relative inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                    active ? "text-[#18181B]" : "opacity-80 hover:opacity-100"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="interactive-widget-mode-pill"
                      transition={FUTURISTIC_SPRING}
                      className="absolute inset-0 rounded-full bg-gradient-to-r from-[#C59B27] to-[#D97706] shadow-sm"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    {tab.icon}
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Mode Content */}
      <AnimatePresence mode="wait" initial={false}>
        {mode === "word" ? (
          <motion.div
            key="mode-word"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: FUTURISTIC_EASE }}
            className="space-y-3"
          >
            {/* Interactive 3D Flip Card */}
            <div style={{ perspective: 1200 }}>
              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                aria-pressed={flipped}
                aria-label={
                  flipped
                    ? `${word.transliteration}: ${word.meaning}. Click to flip back.`
                    : `${word.transliteration} (${word.gurmukhi}). Click to reveal Gurmat meaning.`
                }
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: flipped
                    ? "var(--accent-primary)"
                    : "var(--border-subtle)",
                }}
                className="group relative w-full min-h-[168px] rounded-2xl border p-5 sm:p-6 text-left transition-colors hover:border-[#C59B27] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27]"
              >
                <AnimatePresence mode="wait" initial={false}>
                  {!flipped ? (
                    <motion.div
                      key={`front-${word.id}`}
                      initial={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, rotateX: -75 }
                      }
                      animate={{ opacity: 1, rotateX: 0 }}
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, rotateX: 75 }
                      }
                      transition={{ duration: 0.24, ease: FUTURISTIC_EASE }}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C59B27]/35 bg-[#C59B27]/12 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#C59B27]">
                          {word.angRef}
                        </span>
                        <p
                          lang="pa"
                          className="font-gurmukhi text-3xl sm:text-4xl font-bold text-[#C59B27] pt-1"
                        >
                          {word.gurmukhi}
                        </p>
                        <p className="font-serif text-xl sm:text-2xl font-bold">
                          {word.transliteration}
                        </p>
                      </div>

                      <div className="inline-flex items-center gap-2 self-start sm:self-center rounded-full border border-[#C59B27]/40 bg-[#C59B27]/10 px-3.5 py-2 text-xs font-bold text-[#C59B27] group-hover:bg-[#C59B27]/20 transition-colors">
                        <RotateCw className="h-3.5 w-3.5 transition-transform duration-300 group-hover:rotate-90" />
                        <span>Tap to reveal meaning</span>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key={`back-${word.id}`}
                      initial={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, rotateX: 75 }
                      }
                      animate={{ opacity: 1, rotateX: 0 }}
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, rotateX: -75 }
                      }
                      transition={{ duration: 0.24, ease: FUTURISTIC_EASE }}
                      className="space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#C59B27]">
                          {word.transliteration} •{" "}
                          <span lang="pa" className="font-gurmukhi">
                            {word.gurmukhi}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold opacity-75">
                          <RotateCw className="h-3 w-3" />
                          Tap to flip back
                        </span>
                      </div>
                      <h3 className="font-serif text-lg sm:text-xl font-bold">
                        {word.meaning}
                      </h3>
                      <p
                        style={{ color: "var(--theme-text-muted)" }}
                        className="text-xs sm:text-sm leading-relaxed"
                      >
                        {word.reflection}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </button>
            </div>

            {/* Word Navigation Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => cycleWord(-1)}
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  aria-label="Previous Gurbani word"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border hover:border-[#C59B27]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span
                  style={{ color: "var(--theme-text-muted)" }}
                  className="px-2 font-mono text-[11px]"
                >
                  {wordIdx + 1} / {DAILY_GURBANI_WORDS.length}
                </span>
                <button
                  type="button"
                  onClick={() => cycleWord(1)}
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  aria-label="Next Gurbani word"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border hover:border-[#C59B27]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={shuffleWord}
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="ml-1 inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold hover:border-[#C59B27]"
                >
                  <Shuffle className="h-3.5 w-3.5 text-[#C59B27]" />
                  <span>Shuffle</span>
                </button>
              </div>

              <Link
                href="/games"
                style={{ color: "var(--accent-text, var(--accent-primary))" }}
                className="font-semibold hover:underline"
              >
                Play Full Gurmat Games →
              </Link>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="mode-trivia"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: FUTURISTIC_EASE }}
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-2xl border p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="rounded-full border border-[#C59B27]/40 bg-[#C59B27]/12 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#C59B27]">
                {trivia.topic}
              </span>
              <span className="font-semibold text-[#C59B27]">
                Streak: {streak} 🔥
              </span>
            </div>

            <p className="font-serif text-base sm:text-lg font-bold leading-snug">
              {trivia.question}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {trivia.options.map((opt, idx) => {
                const answered = selectedOption !== null;
                const isSelected = selectedOption === idx;
                const isCorrect = idx === trivia.correctIndex;

                let stateClasses =
                  "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#C59B27]";
                if (answered && isCorrect) {
                  stateClasses =
                    "border-emerald-500 bg-emerald-500/15 text-emerald-400";
                } else if (answered && isSelected && !isCorrect) {
                  stateClasses = "border-red-500 bg-red-500/15 text-red-400";
                }

                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={answered}
                    onClick={() => handleSelectTriviaOption(idx)}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs sm:text-sm font-semibold transition-colors ${stateClasses}`}
                  >
                    <span>{opt}</span>
                    {answered && isCorrect && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                    )}
                    {answered && isSelected && !isCorrect && (
                      <XCircle className="h-4 w-4 shrink-0 text-red-500" />
                    )}
                  </button>
                );
              })}
            </div>

            {selectedOption !== null && (
              <div
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3.5 text-xs"
              >
                <p
                  style={{ color: "var(--theme-text-muted)" }}
                  className="leading-relaxed"
                >
                  {trivia.explanation}
                </p>
                <button
                  type="button"
                  onClick={nextTrivia}
                  style={{
                    background:
                      "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                    color: "var(--cta-text)",
                  }}
                  className="shrink-0 rounded-lg px-3.5 py-2 font-bold shadow-sm hover:brightness-105"
                >
                  Next Question →
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

export default DailySikhiFlipCard;
