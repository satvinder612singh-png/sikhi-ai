"use client";

import React from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { BrandLogo } from "@/components/brand-logo";

/**
 * Centered LearnSikhi emblem + wordmark ambient watermark.
 * - Sits cleanly at z-[1] above body background (`--bg-primary`) and below `#main-content` (z-[2]).
 * - Automatically adapts visibility across Ivory (8.5%), Indigo (11.5%), and pure-black OLED (13%)
 *   with luminous gold/indigo radial aura so the Dhaal/Kataar emblem and "LearnSikhi" wordmark
 *   remain tastefully visible without hindering reading contrast.
 * - Includes gentle GPU-composited floating drift + scroll parallax (degrades cleanly on reduced motion).
 */
export function AmbientBackground() {
  const prefersReducedMotion = useReducedMotion();
  const { scrollY } = useScroll();
  const parallaxY = useTransform(scrollY, [0, 2200], [0, -56]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[1] flex flex-col items-center justify-center overflow-hidden select-none"
    >
      <motion.div
        style={
          prefersReducedMotion
            ? undefined
            : { y: parallaxY, willChange: "transform" }
        }
        className="relative flex items-center justify-center"
      >
        {/* Subtle luminous indigo/gold radial aura behind the emblem */}
        <div
          style={{
            background:
              "radial-gradient(circle at 50% 46%, var(--watermark-gold-glow) 0%, var(--watermark-glow) 42%, transparent 74%)",
          }}
          className="pointer-events-none absolute -inset-24 sm:-inset-32 rounded-full blur-2xl"
        />

        {/* Floating emblem + LearnSikhi wordmark lockup */}
        <div
          style={{ opacity: "var(--watermark-opacity, 0.11)" }}
          className="ambient-watermark-float relative flex flex-col items-center justify-center gap-3.5 scale-125 sm:scale-150"
        >
          <BrandLogo size="xl" adaptiveBackdrop={false} />
          <span
            style={{
              color: "var(--watermark-text, var(--text-primary))",
              textShadow:
                "0 0 28px var(--watermark-gold-glow), 0 0 12px var(--watermark-glow)",
            }}
            className="font-serif text-2xl sm:text-3xl font-bold tracking-[0.16em] uppercase"
          >
            Learn
            <span style={{ color: "var(--watermark-accent, var(--accent-primary))" }}>
              Sikhi
            </span>
          </span>
        </div>
      </motion.div>
    </div>
  );
}
