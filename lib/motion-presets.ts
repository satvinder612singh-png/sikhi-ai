import type { Transition, Variants } from "framer-motion";

export const FUTURISTIC_EASE: readonly [number, number, number, number] = [
  0.22, 1, 0.36, 1,
];

export const FUTURISTIC_SPRING: Transition = {
  type: "spring",
  stiffness: 340,
  damping: 32,
  mass: 0.82,
};

export const MAGNETIC_SPRING = {
  stiffness: 320,
  damping: 24,
  mass: 0.45,
};

/**
 * Hardware-accelerated directional slide + subtle blur-fade + spring glide.
 * Automatically degrades to a crisp, zero-displacement opacity fade when
 * `prefers-reduced-motion` is enabled.
 */
export function createSlideVariants(reducedMotion: boolean): Variants {
  if (reducedMotion) {
    return {
      enter: { opacity: 0 },
      center: {
        opacity: 1,
        transition: { duration: 0.14, ease: "easeOut" },
      },
      exit: {
        opacity: 0,
        transition: { duration: 0.1, ease: "easeOut" },
      },
    };
  }

  return {
    enter: (direction: number = 1) => ({
      opacity: 0,
      x: direction >= 0 ? 44 : -44,
      scale: 0.986,
      filter: "blur(6px)",
    }),
    center: {
      opacity: 1,
      x: 0,
      scale: 1,
      filter: "blur(0px)",
      transition: {
        x: { type: "spring", stiffness: 330, damping: 32, mass: 0.85 },
        scale: { duration: 0.32, ease: FUTURISTIC_EASE },
        opacity: { duration: 0.24, ease: FUTURISTIC_EASE },
        filter: { duration: 0.28, ease: FUTURISTIC_EASE },
      },
      transitionEnd: {
        filter: "none",
      },
    },
    exit: (direction: number = 1) => ({
      opacity: 0,
      x: direction >= 0 ? -36 : 36,
      scale: 0.988,
      filter: "blur(5px)",
      transition: {
        duration: 0.2,
        ease: FUTURISTIC_EASE,
      },
    }),
  };
}

/**
 * Hardware-accelerated section/tab switch transition (subtle glide + blur-fade + spring).
 */
export function createSectionGlideVariants(
  reducedMotion: boolean,
  axis: "x" | "y" = "y",
  distance = 16
): Variants {
  if (reducedMotion) {
    return {
      enter: { opacity: 0 },
      center: {
        opacity: 1,
        transition: { duration: 0.14, ease: "easeOut" },
      },
      exit: {
        opacity: 0,
        transition: { duration: 0.1, ease: "easeOut" },
      },
    };
  }

  return {
    enter: (direction: number = 1) => ({
      opacity: 0,
      ...(axis === "x"
        ? { x: direction >= 0 ? distance : -distance }
        : { y: distance }),
      scale: 0.992,
      filter: "blur(5px)",
    }),
    center: {
      opacity: 1,
      x: 0,
      y: 0,
      scale: 1,
      filter: "blur(0px)",
      transition: {
        x: FUTURISTIC_SPRING,
        y: FUTURISTIC_SPRING,
        scale: { duration: 0.3, ease: FUTURISTIC_EASE },
        opacity: { duration: 0.22, ease: FUTURISTIC_EASE },
        filter: { duration: 0.26, ease: FUTURISTIC_EASE },
      },
      transitionEnd: {
        filter: "none",
      },
    },
    exit: (direction: number = 1) => ({
      opacity: 0,
      ...(axis === "x"
        ? { x: direction >= 0 ? -Math.round(distance * 0.8) : Math.round(distance * 0.8) }
        : { y: -Math.round(distance * 0.65) }),
      scale: 0.994,
      filter: "blur(4px)",
      transition: {
        duration: 0.18,
        ease: FUTURISTIC_EASE,
      },
    }),
  };
}
