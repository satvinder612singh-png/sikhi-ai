"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BrandLogo } from "@/components/brand-logo";

const INTRO_SESSION_KEY = "learnsikhi_intro_seen";
const SLOW_MO_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

type IntroPhase = "idle" | "emerge" | "glide" | "done";

/**
 * Buttery 3.5-second once-per-session brand intro transition:
 * - Never renders during SSR / initial hydration (`phase` starts `"idle"`).
 * - Skips immediately when `prefers-reduced-motion: reduce` is enabled or `sessionStorage` flag is set.
 * - 0.0s–1.4s (`emerge`): Logo & "LearnSikhi" emerge centered with a luminous gold/indigo aura.
 * - 1.4s–3.5s (`glide`): Slow-motion GPU-composited glide + scale into `#learnsikhi-header-brand-pill`
 *   while the frosted backdrop dissolves seamlessly.
 * - Strictly animates transform & opacity (`will-change` cleared on completion) + Skip button.
 */
export function CinematicBrandIntro() {
  const [phase, setPhase] = useState<IntroPhase>("idle");
  const [willChangeActive, setWillChangeActive] = useState(false);
  const [glideTarget, setGlideTarget] = useState<{
    x: number;
    y: number;
    scale: number;
  }>({ x: -320, y: -320, scale: 0.42 });

  const cardRef = useRef<HTMLDivElement | null>(null);
  const glideTimerRef = useRef<number | null>(null);
  const doneTimerRef = useRef<number | null>(null);

  const handleSkip = useCallback(() => {
    if (glideTimerRef.current !== null) {
      window.clearTimeout(glideTimerRef.current);
      glideTimerRef.current = null;
    }
    if (doneTimerRef.current !== null) {
      window.clearTimeout(doneTimerRef.current);
      doneTimerRef.current = null;
    }
    setWillChangeActive(false);
    setPhase("done");
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const reducedMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    )?.matches;

    try {
      if (reducedMotion || window.sessionStorage.getItem(INTRO_SESSION_KEY) === "1") {
        window.sessionStorage.setItem(INTRO_SESSION_KEY, "1");
        return;
      }
      window.sessionStorage.setItem(INTRO_SESSION_KEY, "1");
    } catch {
      if (reducedMotion) return;
    }

    setWillChangeActive(true);
    setPhase("emerge");

    glideTimerRef.current = window.setTimeout(() => {
      const anchor = document.getElementById("learnsikhi-header-brand-pill");
      const cardRect = cardRef.current?.getBoundingClientRect();

      if (anchor) {
        const rect = anchor.getBoundingClientRect();
        const targetCenterX = rect.left + rect.width / 2;
        const targetCenterY = rect.top + rect.height / 2;
        const originCenterX = cardRect
          ? cardRect.left + cardRect.width / 2
          : window.innerWidth / 2;
        const originCenterY = cardRect
          ? cardRect.top + cardRect.height / 2
          : window.innerHeight / 2;

        const dx = targetCenterX - originCenterX;
        const dy = targetCenterY - originCenterY;

        let computedScale = 0.42;
        if (cardRect && cardRect.width > 0 && rect.width > 0) {
          computedScale = Math.min(0.55, Math.max(0.36, rect.width / cardRect.width));
        }

        setGlideTarget({ x: dx, y: dy, scale: computedScale });
      } else {
        setGlideTarget({
          x: Math.round(-window.innerWidth * 0.32),
          y: Math.round(-window.innerHeight * 0.42),
          scale: 0.42,
        });
      }
      setPhase("glide");
    }, 1400);

    doneTimerRef.current = window.setTimeout(() => {
      setWillChangeActive(false);
      setPhase("done");
    }, 3500);

    return () => {
      if (glideTimerRef.current !== null) {
        window.clearTimeout(glideTimerRef.current);
      }
      if (doneTimerRef.current !== null) {
        window.clearTimeout(doneTimerRef.current);
      }
    };
  }, []);

  const isVisible = phase === "emerge" || phase === "glide";

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          key="learnsikhi-cinematic-intro"
          initial={{ opacity: 0 }}
          animate={{ opacity: phase === "glide" ? 0 : 1 }}
          exit={{ opacity: 0 }}
          transition={{
            duration: phase === "glide" ? 1.85 : 0.7,
            ease: SLOW_MO_EASE,
          }}
          style={{ willChange: willChangeActive ? "opacity" : "auto" }}
          className={`fixed inset-0 z-[120] flex items-center justify-center overflow-hidden ${
            phase === "glide" ? "pointer-events-none" : "pointer-events-auto"
          }`}
        >
          {/* High-contrast frosted backdrop with luminous gold/indigo aura */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: phase === "glide" ? 0 : 1 }}
            transition={{
              duration: phase === "glide" ? 1.85 : 0.7,
              ease: SLOW_MO_EASE,
            }}
            style={{
              background:
                "radial-gradient(circle at 50% 42%, color-mix(in srgb, var(--accent-primary) 22%, transparent) 0%, rgba(99, 102, 241, 0.14) 36%, color-mix(in srgb, var(--bg-primary) 94%, black) 78%)",
              willChange: willChangeActive ? "opacity" : "auto",
            }}
            className="absolute inset-0 backdrop-blur-2xl"
          />

          {/* Subtle corner Skip button */}
          <button
            type="button"
            onClick={handleSkip}
            aria-label="Skip intro"
            style={{
              backgroundColor: "var(--card-bg)",
              borderColor: "var(--card-border)",
              color: "var(--text-primary)",
            }}
            className="pointer-events-auto fixed top-4 right-4 z-[130] rounded-full border px-3.5 py-1.5 text-[11px] font-bold tracking-wider uppercase backdrop-blur-md shadow-sm opacity-80 hover:opacity-100 hover:border-[var(--accent-primary)] transition"
          >
            Skip
          </button>

          {/* Centered brand lockup -> slow-motion GPU glide to header pill */}
          <motion.div
            ref={cardRef}
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.88, y: 18 }}
            animate={
              phase === "glide"
                ? {
                    x: glideTarget.x,
                    y: glideTarget.y,
                    scale: glideTarget.scale,
                    opacity: 0,
                  }
                : {
                    x: 0,
                    y: 0,
                    scale: 1,
                    opacity: 1,
                  }
            }
            transition={{
              duration: phase === "glide" ? 2.05 : 1.15,
              ease: SLOW_MO_EASE,
            }}
            onAnimationComplete={() => {
              if (phase === "glide") {
                setWillChangeActive(false);
              }
            }}
            style={{
              background: "var(--brand-pill-bg-scrolled, var(--card-bg))",
              borderColor: "var(--brand-pill-border-hover, var(--accent-primary))",
              boxShadow:
                "0 28px 72px -18px rgba(0, 0, 0, 0.52), 0 0 48px -8px color-mix(in srgb, var(--accent-primary) 42%, transparent), 0 0 80px -24px rgba(99, 102, 241, 0.28)",
              willChange: willChangeActive ? "transform, opacity" : "auto",
            }}
            className="relative z-10 flex flex-col items-center gap-3.5 rounded-3xl border px-9 py-7 backdrop-blur-xl text-center"
          >
            <BrandLogo size="lg" animated={true} adaptiveBackdrop={true} />
            <div className="space-y-1">
              <p
                style={{ color: "var(--text-primary)" }}
                className="font-serif text-3xl sm:text-4xl font-bold tracking-wide"
              >
                Learn
                <span style={{ color: "var(--accent-primary)" }}>Sikhi</span>
              </p>
              <p
                style={{ color: "var(--accent-text, var(--accent-primary))" }}
                className="text-[11px] font-bold uppercase tracking-[0.22em]"
              >
                ੴ • Knowledge • Scholarship • Community
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default CinematicBrandIntro;
