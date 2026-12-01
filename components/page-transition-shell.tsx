"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { MotionConfig, motion, useReducedMotion } from "framer-motion";
import { FUTURISTIC_EASE } from "@/lib/motion-presets";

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
      : { opacity: 0, y: 8, scale: 0.996 };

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
                transitionEnd: {
                  transform: "none",
                },
              }
      }
      transition={
        prefersReducedMotion
          ? { duration: 0.12, ease: "easeOut" }
          : {
              duration: 0.22,
              ease: FUTURISTIC_EASE,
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
          ? { willChange: "transform, opacity" }
          : undefined
      }
    >
      {children}
    </motion.div>
  );
}

/**
 * Global MotionConfig (`reducedMotion="user"`) + GPU-composited route transitions.
 * Preserves `position: sticky` headers and `position: fixed` modals by clearing
 * `transform` and `will-change` as soon as the transition settles.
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
