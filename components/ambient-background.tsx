"use client";

import React, { useEffect, useState } from "react";
import { BrandLogo } from "@/components/brand-logo";
import type {
  BackgroundEffectId,
  EffectIntensityId,
  WatermarkPositionId,
} from "@/lib/admin-command";

export const BG_EFFECT_STORAGE_KEY = "learn_sikhi_bg_effect_v1";
export const BG_EFFECT_CHANGED_EVENT = "learnsikhi-bg-effect-changed";

function readEffectiveBackground(): {
  effect: BackgroundEffectId;
  position: WatermarkPositionId;
  intensity: EffectIntensityId;
} {
  if (typeof document === "undefined") {
    return { effect: "watermark", position: "bottom_right", intensity: "subtle" };
  }
  const root = document.documentElement;
  let userBg: string | null = null;
  try {
    userBg = window.localStorage.getItem(BG_EFFECT_STORAGE_KEY);
  } catch {
    userBg = null;
  }
  const attrBg = root.getAttribute("data-bg-effect");
  const raw = userBg || attrBg || "watermark";
  const validEffects: BackgroundEffectId[] = [
    "minimal",
    "aurora",
    "watermark",
    "ambient_glow",
    "pure_oled",
    "off",
  ];
  const effect: BackgroundEffectId = validEffects.includes(
    raw as BackgroundEffectId
  )
    ? (raw as BackgroundEffectId)
    : "watermark";

  const posRaw = root.getAttribute("data-watermark-pos");
  const position: WatermarkPositionId =
    posRaw === "top_right" || posRaw === "center" ? posRaw : "bottom_right";

  const intRaw = root.getAttribute("data-bg-intensity");
  const intensity: EffectIntensityId =
    intRaw === "balanced" || intRaw === "rich" ? intRaw : "subtle";

  return { effect, position, intensity };
}

/**
 * Independent, lightweight CSS/SVG background effect layer.
 * Supports: minimal, aurora, watermark, ambient_glow, pure_oled, and off.
 * Zero WebGL, zero video, zero continuous animation repaints, reduced-motion safe.
 */
export function AmbientBackground() {
  const [cfg, setCfg] = useState<{
    effect: BackgroundEffectId;
    position: WatermarkPositionId;
    intensity: EffectIntensityId;
  }>({ effect: "watermark", position: "bottom_right", intensity: "subtle" });

  useEffect(() => {
    const sync = () => setCfg(readEffectiveBackground());
    sync();
    window.addEventListener(BG_EFFECT_CHANGED_EVENT, sync);
    window.addEventListener("learnsikhi-appearance-updated", sync);
    const onStorage = (e: StorageEvent) => {
      if (e.key === BG_EFFECT_STORAGE_KEY) sync();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(BG_EFFECT_CHANGED_EVENT, sync);
      window.removeEventListener("learnsikhi-appearance-updated", sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  if (cfg.effect === "off" || cfg.effect === "minimal") {
    return null;
  }

  if (cfg.effect === "pure_oled") {
    return (
      <div
        aria-hidden="true"
        style={{ backgroundColor: "#000000" }}
        className="pointer-events-none fixed inset-0 z-0 select-none"
      />
    );
  }

  const intensityMultiplier =
    cfg.intensity === "rich" ? 1.35 : cfg.intensity === "balanced" ? 1.1 : 0.85;

  if (cfg.effect === "aurora") {
    return (
      <div
        aria-hidden="true"
        style={{
          contain: "strict",
          opacity: Math.min(1, 0.72 * intensityMultiplier),
          background:
            "radial-gradient(ellipse 65% 48% at 18% 15%, var(--watermark-gold-glow), transparent 70%), radial-gradient(ellipse 58% 45% at 84% 28%, var(--watermark-glow), transparent 68%), radial-gradient(ellipse 60% 45% at 50% 92%, var(--watermark-gold-glow), transparent 72%)",
        }}
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      />
    );
  }

  if (cfg.effect === "ambient_glow") {
    return (
      <div
        aria-hidden="true"
        style={{
          contain: "strict",
          opacity: Math.min(1, 0.8 * intensityMultiplier),
          background:
            "radial-gradient(circle at 50% 24%, var(--watermark-gold-glow) 0%, var(--watermark-glow) 34%, transparent 72%)",
        }}
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      />
    );
  }

  // Default: Heritage emblem watermark (subdued, decorative, never obscures text)
  const posClasses =
    cfg.position === "top_right"
      ? "items-end justify-start pt-28 pr-10"
      : cfg.position === "bottom_right"
        ? "items-end justify-end pb-16 pr-10"
        : "items-center justify-center";

  return (
    <div
      aria-hidden="true"
      style={{
        contain: "strict",
        transform: "translate3d(0, 0, 0)",
      }}
      className={`pointer-events-none fixed inset-0 z-0 flex flex-col overflow-hidden select-none ${posClasses}`}
    >
      {/* On phones the emblem is smaller and has no wordmark, so it never sits over the text. */}
      <div className="relative flex items-center justify-center max-sm:origin-bottom-right max-sm:scale-[0.55]">
        <div
          style={{
            background:
              "radial-gradient(circle at 50% 48%, var(--watermark-gold-glow) 0%, var(--watermark-glow) 42%, transparent 74%)",
            opacity: intensityMultiplier,
          }}
          className="pointer-events-none hidden sm:block absolute -inset-36 sm:-inset-48 rounded-full"
        />

        <div
          style={{
            opacity: "var(--watermark-opacity, 0.12)",
            transform: "scale(var(--watermark-scale, 1))",
          }}
          className="relative flex flex-col items-center justify-center gap-3.5"
        >
          <BrandLogo size="xl" adaptiveBackdrop={false} />
          <span
            style={{
              color: "var(--watermark-text, var(--text-primary))",
            }}
            className="hidden sm:inline font-serif text-xl sm:text-2xl font-bold tracking-[0.16em] uppercase"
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
