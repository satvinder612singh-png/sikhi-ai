"use client";

import "@/app/learnsikhi-motion.css";
import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { MotionConfig, motion, useReducedMotion } from "framer-motion";
import { FUTURISTIC_EASE } from "@/lib/motion-presets";
import { SITE_APPEARANCE_UPDATED_EVENT } from "@/components/site-appearance-provider";

type TransitionMode = "fade" | "slide" | "none";

function readTransitionMode(): TransitionMode {
  if (typeof document === "undefined") return "fade";
  const attr = document.documentElement.getAttribute("data-page-transition");
  if (attr === "slide" || attr === "none" || attr === "fade") return attr;
  return "fade";
}

function useBrandEntrance(still: boolean) {
  useEffect(() => {
    const root = document.documentElement;
    root.toggleAttribute("data-ls-still", still);
    const timer = requestAnimationFrame(() => {
      if (still || readTransitionMode() === "none" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const brand = document.getElementById("learnsikhi-header-brand-pill");
      if (!brand?.animate || window.scrollY > 8 || document.hidden) return;
      const box = brand.getBoundingClientRect();
      if (!box.width || !box.height || box.top < 0) return;
      try {
        if (sessionStorage.getItem("ls-brand-entered")) return;
        sessionStorage.setItem("ls-brand-entered", "1");
      } catch { return; }
      const x = innerWidth / 2 - box.left - box.width / 2;
      const y = innerHeight / 2 - box.top - box.height / 2;
      animation = brand.animate([
        { translate: x + "px " + y + "px", scale: "1.12", opacity: .5 },
        { translate: "0px 0px", scale: "1", opacity: 1 },
      ], { duration: 480, easing: "cubic-bezier(.22,.78,.22,1)" });
    });
    let animation: Animation | undefined;
    const stop = () => { cancelAnimationFrame(timer); animation?.cancel(); };
    const events = ["pointerdown", "keydown", "resize", "scroll", "pagehide"];
    events.forEach(name => window.addEventListener(name, stop, { passive: true }));
    return () => {
      stop();
      events.forEach(name => window.removeEventListener(name, stop));
      root.removeAttribute("data-ls-still");
    };
  }, [still]);
}

function PageTransitionInner({ children, manual }: { manual: boolean; children: React.ReactNode }) {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();

  const [hasHydrated, setHasHydrated] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [mode, setMode] = useState<TransitionMode>("fade");

  useEffect(() => {
    setHasHydrated(true);
    setMode(readTransitionMode());
    const onUpdated = () => setMode(readTransitionMode());
    window.addEventListener(SITE_APPEARANCE_UPDATED_EVENT, onUpdated);
    return () => {
      window.removeEventListener(SITE_APPEARANCE_UPDATED_EVENT, onUpdated);
    };
  }, []);

  useBrandEntrance(manual || !hasHydrated || !!prefersReducedMotion || mode === "none");
  const disableMotion = manual || !hasHydrated || prefersReducedMotion || mode === "none";

  const enterInitial = disableMotion
    ? false
    : mode === "slide"
      ? { opacity: 0, y: 12, scale: 0.994 }
      : { opacity: 0 };

  return (
    <motion.div
      key={pathname}
      initial={enterInitial}
      animate={
        disableMotion
          ? { opacity: 1 }
          : {
              opacity: 1,
              y: 0,
              scale: 1,
              transitionEnd: {
                transform: "none",
              },
            }
      }
      transition={
        disableMotion
          ? { duration: 0 }
          : {
              duration: mode === "slide" ? 0.24 : 0.16,
              ease: FUTURISTIC_EASE,
            }
      }
      onAnimationStart={() => {
        if (!disableMotion) setIsTransitioning(true);
      }}
      onAnimationComplete={() => setIsTransitioning(false)}
      style={
        isTransitioning && !disableMotion
          ? { willChange: "transform, opacity" }
          : undefined
      }
    >
      {children}
    </motion.div>
  );
}

/**
 * Global MotionConfig (`reducedMotion="user"`) + GPU-composited route transitions
 * governed by `site_settings/appearance.page_transition` (`fade` | `slide` | `none`).
 */
export function PageTransitionShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const [forceReducedMotion, setForceReducedMotion] = useState(false);

  useEffect(() => {
    const sync = () => {
      try {
        setForceReducedMotion(
          document.documentElement.getAttribute("data-reduced-motion") === "true" ||
            window.localStorage.getItem("learn_sikhi_reduced_motion_v1") === "true"
        );
      } catch {
        setForceReducedMotion(false);
      }
    };
    sync();
    window.addEventListener("learnsikhi-a11y-changed", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("learnsikhi-a11y-changed", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return (
    <MotionConfig reducedMotion={forceReducedMotion ? "always" : "user"}>
      <PageTransitionInner manual={forceReducedMotion}>{children}</PageTransitionInner>
    </MotionConfig>
  );
}
