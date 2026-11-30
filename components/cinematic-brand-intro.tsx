"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BrandLogo } from "@/components/brand-logo";
import { FUTURISTIC_EASE } from "@/lib/motion-presets";

const INTRO_SESSION_KEY = "learnsikhi_intro_seen";

type IntroPhase = "idle" | "hold" | "glide" | "done";

/**
 * Cinematic session-once brand splash:
 * - Never renders on SSR / initial hydration (`phase` starts `"idle"`).
 * - Checks `prefers-reduced-motion` and `sessionStorage.getItem("learnsikhi_intro_seen")`.
 * - Displays centered glassmorphic LearnSikhi lockup (~0.7s), then smoothly glides
 *   & scales via GPU transform into `#learnsikhi-header-brand-pill` (~0.7s).
 */
export function CinematicBrandIntro() {
  const [phase, setPhase] = useState<IntroPhase>("idle");
  const [glideTarget, setGlideTarget] = useState<{
    x: number;
    y: number;
    scale: number;
  }>({ x: -320, y: -320, scale: 0.42 });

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

    setPhase("hold");

    const glideTimer = window.setTimeout(() => {
      const anchor = document.getElementById("learnsikhi-header-brand-pill");
      if (anchor) {
        const rect = anchor.getBoundingClientRect();
        const targetCenterX = rect.left + rect.width / 2;
        const targetCenterY = rect.top + rect.height / 2;
        const dx = targetCenterX - window.innerWidth / 2;
        const dy = targetCenterY - window.innerHeight / 2;
        setGlideTarget({ x: dx, y: dy, scale: 0.42 });
      } else {
        setGlideTarget({
          x: Math.round(-window.innerWidth * 0.32),
          y: Math.round(-window.innerHeight * 0.42),
          scale: 0.42,
        });
      }
      setPhase("glide");
    }, 720);

    const doneTimer = window.setTimeout(() => {
      setPhase("done");
    }, 1420);

    return () => {
      window.clearTimeout(glideTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  const isVisible = phase === "hold" || phase === "glide";

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          key="learnsikhi-cinematic-intro"
          aria-hidden="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: phase === "glide" ? 0 : 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: phase === "glide" ? 0.55 : 0.28, ease: FUTURISTIC_EASE }}
          style={{ willChange: "opacity" }}
          className={`fixed inset-0 z-[120] flex items-center justify-center overflow-hidden ${
            phase === "glide" ? "pointer-events-none" : "pointer-events-auto"
          }`}
        >
          {/* High-contrast frosted backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: phase === "glide" ? 0 : 1 }}
            transition={{ duration: 0.45, ease: FUTURISTIC_EASE }}
            style={{
              background:
                "radial-gradient(circle at 50% 44%, color-mix(in srgb, var(--accent-primary) 18%, var(--bg-primary)) 0%, color-mix(in srgb, var(--bg-primary) 94%, black) 78%)",
            }}
            className="absolute inset-0 backdrop-blur-2xl"
          />

          {/* Centered brand card -> glides smoothly to header pill */}
          <motion.div
            initial={{ opacity: 0, scale: 0.88, y: 12 }}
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
              duration: phase === "glide" ? 0.65 : 0.42,
              ease: FUTURISTIC_EASE,
            }}
            style={{
              background: "var(--brand-pill-bg-scrolled, var(--bg-surface))",
              borderColor: "var(--brand-pill-border-hover, var(--accent-primary))",
              boxShadow:
                "0 28px 70px -18px rgba(0, 0, 0, 0.55), 0 0 42px -10px color-mix(in srgb, var(--accent-primary) 42%, transparent)",
              willChange: "transform, opacity",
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
