"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  type MotionValue,
} from "framer-motion";
import { BrandLogo } from "@/components/brand-logo";
import { FUTURISTIC_SPRING, MAGNETIC_SPRING } from "@/lib/motion-presets";

export interface AdaptiveBrandPillProps {
  /** Compact floating pill presentation when the page has scrolled */
  compact?: boolean;
  /** Optional scroll progress (0..1) to render a subtle luminous reading filament */
  scrollProgress?: MotionValue<number>;
  className?: string;
}

/**
 * Adaptive Frosted-Glass Brand Lockup for LearnSikhi.
 * - Automatically maintains crisp legibility over Light, Dark, OLED, and rich imagery
 *   via a frosted glass surface (`backdrop-blur-md`), luminous gold hairline border,
 *   and high-contrast wordmark treatment.
 * - Transitions smoothly via GPU-composited `transform` and `opacity` from a prominent
 *   header lockup into a compact, luminous glassmorphic pill on scroll.
 * - Features subtle pointer-tracking magnetic hover & radial specular sheen, cleanly
 *   degrading when `prefers-reduced-motion` is enabled.
 */
export function AdaptiveBrandPill({
  compact = false,
  scrollProgress,
  className = "",
}: AdaptiveBrandPillProps) {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();
  const pillRef = useRef<HTMLDivElement | null>(null);
  const [hovered, setHovered] = useState(false);

  // GPU-composited magnetic offset
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const magX = useSpring(rawX, MAGNETIC_SPRING);
  const magY = useSpring(rawY, MAGNETIC_SPRING);

  // Pointer-local sheen coordinates (percentage)
  const [sheenPos, setSheenPos] = useState({ x: 50, y: 50 });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || e.pointerType === "touch") return;
    const rect = pillRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;

    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;

    // Gentle magnetic pull (±4.5px X, ±2.5px Y)
    rawX.set((relX - 0.5) * 9);
    rawY.set((relY - 0.5) * 5);
    setSheenPos({
      x: Math.round(relX * 100),
      y: Math.round(relY * 100),
    });
  };

  const handlePointerLeave = () => {
    setHovered(false);
    rawX.set(0);
    rawY.set(0);
  };

  const handleBrandClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (pathname === "/" && typeof window !== "undefined" && window.scrollY > 48) {
      e.preventDefault();
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion ? "auto" : "smooth",
      });
    }
  };

  return (
    <motion.div
      ref={pillRef}
      onPointerEnter={() => setHovered(true)}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={
        prefersReducedMotion
          ? undefined
          : {
              x: magX,
              y: magY,
              willChange: "transform",
            }
      }
      animate={
        prefersReducedMotion
          ? undefined
          : {
              scale: compact ? 0.94 : 1,
            }
      }
      transition={FUTURISTIC_SPRING}
      className={`relative shrink-0 origin-left ${className}`}
    >
      <Link
        id="learnsikhi-header-brand-pill"
        href="/"
        onClick={handleBrandClick}
        aria-label={
          compact && pathname === "/"
            ? "LearnSikhi — Back to top"
            : "LearnSikhi — Home"
        }
        data-compact={compact ? "true" : "false"}
        className="brand-glass-pill group relative inline-flex items-center gap-2.5 rounded-full px-2.5 py-1.5 pr-3.5 sm:px-3 sm:py-1.5 sm:pr-4 backdrop-blur-md whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27]"
      >
        {/* Top glass specular hairline */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 top-0 h-px rounded-full opacity-75"
          style={{
            background:
              "linear-gradient(90deg, transparent 0%, var(--brand-pill-specular) 50%, transparent 100%)",
          }}
        />

        {/* Pointer-following subtle luminous sheen (GPU opacity) */}
        {!prefersReducedMotion && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full transition-opacity duration-300"
            style={{
              opacity: hovered ? 1 : 0,
              background: `radial-gradient(120px circle at ${sheenPos.x}% ${sheenPos.y}%, color-mix(in srgb, var(--accent-primary) 22%, transparent), transparent 72%)`,
            }}
          />
        )}

        {/* Adaptive high-contrast emblem */}
        <BrandLogo
          size="sm"
          adaptiveBackdrop={true}
          className="relative z-10"
        />

        {/* High-contrast adaptive brand wordmark */}
        <span className="relative z-10 flex items-center gap-1.5">
          <span
            className="brand-wordmark font-serif text-lg sm:text-[1.35rem] font-bold tracking-[0.02em] leading-none"
            style={{ color: "var(--text-primary)" }}
          >
            Learn
            <span
              className="brand-wordmark-accent"
              style={{ color: "var(--accent-text, var(--accent-primary))" }}
            >
              Sikhi
            </span>
          </span>

          {/* Subtle floating beacon / scroll-top micro-cue when compacted */}
          <motion.span
            aria-hidden="true"
            initial={false}
            animate={{
              opacity: compact ? 0.9 : 0,
              scale: compact ? 1 : 0.6,
            }}
            transition={{ duration: 0.22 }}
            className="hidden sm:inline-flex h-1.5 w-1.5 rounded-full"
            style={{
              backgroundColor: "var(--accent-primary)",
              boxShadow:
                "0 0 8px color-mix(in srgb, var(--accent-primary) 85%, transparent)",
            }}
          />
        </span>

        {/* Ultra-fine GPU scroll-progress filament tucked along the bottom rim when scrolled */}
        {scrollProgress && (
          <motion.span
            aria-hidden="true"
            style={{
              scaleX: scrollProgress,
              transformOrigin: "left center",
              background:
                "linear-gradient(90deg, var(--accent-primary), var(--theme-accent-bright))",
            }}
            animate={{ opacity: compact ? 0.85 : 0 }}
            transition={{ duration: 0.22 }}
            className="pointer-events-none absolute inset-x-4 bottom-0 h-[1.5px] rounded-full"
          />
        )}
      </Link>
    </motion.div>
  );
}

export default AdaptiveBrandPill;
