"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { MotionConfig, motion, useReducedMotion } from "framer-motion";
import { FUTURISTIC_EASE, FUTURISTIC_SPRING } from "@/lib/motion-presets";

function PageTransitionInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();

  // Keep initial SSR & hydration completely static (initial={false}) so there
  // is zero flash, zero hydration mismatch, and zero unnecessary remount.
  const [hasHydrated, setHasHydrated] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);

  useEffect(() => {
    setHasHydrated(true);
  }, []);

  const enterInitial = !hasHydrated
    ? false
    : prefersReducedMotion
      ? { opacity: 0.01 }
      : { opacity: 0, y: 14, scale: 0.994, filter: "blur(6px)" };

  return (
    <motion.div
      key={pathname}
      initial={enterInitial}
      animate={
        !hasHydrated
          ? { opacity: 1 }
          : prefersReducedMotion
            ? { opacity: 1 }
            : {
                opacity: 1,
                y: 0,
                scale: 1,
                filter: "blur(0px)",
                transitionEnd: {
                  filter: "none",
                  transform: "none",
                },
              }
      }
      transition={
        prefersReducedMotion
          ? { duration: 0.14, ease: "easeOut" }
          : {
              y: FUTURISTIC_SPRING,
              opacity: { duration: 0.28, ease: FUTURISTIC_EASE },
              scale: { duration: 0.34, ease: FUTURISTIC_EASE },
              filter: { duration: 0.3, ease: FUTURISTIC_EASE },
            }
      }
      onAnimationStart={() => {
        if (hasHydrated && !prefersReducedMotion) {
          setIsTransitioning(true);
        }
      }}
      onAnimationComplete={() => setIsTransitioning(false)}
      style={
        isTransitioning && !prefersReducedMotion
          ? { willChange: "transform, opacity, filter" }
          : undefined
      }
    >
      {children}
    </motion.div>
  );
}

/**
 * Global MotionConfig (`reducedMotion="user"`) + hardware-accelerated route transitions.
 * Preserves `position: sticky` headers and `position: fixed` modals by clearing
 * `filter`, `transform`, and `will-change` as soon as the transition settles.
 */
export function PageTransitionShell({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <MotionConfig reducedMotion="user">
      <PageTransitionInner>{children}</PageTransitionInner>
    </MotionConfig>
  );
}

export default PageTransitionShell;
