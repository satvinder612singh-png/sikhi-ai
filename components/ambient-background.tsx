"use client";

import React from "react";
import { BrandLogo } from "@/components/brand-logo";

/**
 * Centered LearnSikhi emblem + wordmark ambient watermark.
 * - Static GPU-isolated fixed layer (`contain: strict`, `translate3d(0,0,0)`) with zero
 *   scroll listeners, zero blur filters, and zero continuous keyframe repaints so scrolling
 *   stays locked at native 60Hz/120Hz refresh rates.
 * - Automatically adapts visibility across Ivory, Indigo, and OLED themes via CSS tokens.
 */
export function AmbientBackground() {
  return (
    <div
      aria-hidden="true"
      style={{
        contain: "strict",
        transform: "translate3d(0, 0, 0)",
      }}
      className="pointer-events-none fixed inset-0 z-[1] flex flex-col items-center justify-center overflow-hidden select-none"
    >
      <div className="relative flex items-center justify-center">
        {/* Subtle luminous radial aura behind the emblem (pure gradient, no blur filter) */}
        <div
          style={{
            background:
              "radial-gradient(circle at 50% 46%, var(--watermark-gold-glow) 0%, var(--watermark-glow) 40%, transparent 72%)",
          }}
          className="pointer-events-none absolute -inset-28 sm:-inset-36 rounded-full"
        />

        {/* Static centered emblem + LearnSikhi wordmark lockup */}
        <div
          style={{ opacity: "var(--watermark-opacity, 0.11)" }}
          className="relative flex flex-col items-center justify-center gap-3.5 scale-125 sm:scale-150"
        >
          <BrandLogo size="xl" adaptiveBackdrop={false} />
          <span
            style={{
              color: "var(--watermark-text, var(--text-primary))",
              textShadow:
                "0 0 24px var(--watermark-gold-glow), 0 0 10px var(--watermark-glow)",
            }}
            className="font-serif text-2xl sm:text-3xl font-bold tracking-[0.16em] uppercase"
          >
            Learn
            <span style={{ color: "var(--watermark-accent, var(--accent-primary))" }}>
              Sikhi
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
