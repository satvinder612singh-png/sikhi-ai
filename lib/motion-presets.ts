import type { Transition, Variants } from "framer-motion";

export const FUTURISTIC_EASE: readonly [number, number, number, number] = [
  0.22, 1, 0.36, 1,
];

export const FUTURISTIC_SPRING: Transition = {
  type: "spring",
  stiffness: 380,
  damping: 32,
  mass: 0.78,
};

export const MAGNETIC_SPRING = {
  stiffness: 320,
  damping: 24,
  mass: 0.45,
};

/**
 * Strictly GPU-composited directional slide (translate3d + scale + opacity).
 * Automatically degrades to a crisp, zero-displacement opacity fade when
 * `prefers-reduced-motion` is enabled.
 */
export function createSlideVariants(reducedMotion: boolean): Variants {
  if (reducedMotion) {
    return {
      enter: { opacity: 0 },
      center: {
        opacity: 1,
        transition: { duration: 0.12, ease: "easeOut" },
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
      x: direction >= 0 ? 28 : -28,
      scale: 0.992,
    }),
    center: {
      opacity: 1,
      x: 0,
      scale: 1,
      transition: {
        duration: 0.24,
        ease: FUTURISTIC_EASE,
      },
    },
    exit: (direction: number = 1) => ({
      opacity: 0,
      x: direction >= 0 ? -22 : 22,
      scale: 0.994,
      transition: {
        duration: 0.18,
        ease: FUTURISTIC_EASE,
      },
    }),
  };
}

/**
 * Strictly GPU-composited section/tab switch transition (translate3d + scale + opacity).
 */
export function createSectionGlideVariants(
  reducedMotion: boolean,
  axis: "x" | "y" = "y",
  distance = 14
): Variants {
  if (reducedMotion) {
    return {
      enter: { opacity: 0 },
      center: {
        opacity: 1,
        transition: { duration: 0.12, ease: "easeOut" },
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
      scale: 0.994,
    }),
    center: {
      opacity: 1,
      x: 0,
      y: 0,
      scale: 1,
      transition: {
        duration: 0.24,
        ease: FUTURISTIC_EASE,
      },
    },
    exit: (direction: number = 1) => ({
      opacity: 0,
      ...(axis === "x"
        ? { x: direction >= 0 ? -Math.round(distance * 0.7) : Math.round(distance * 0.7) }
        : { y: -Math.round(distance * 0.6) }),
      transition: {
        duration: 0.18,
        ease: FUTURISTIC_EASE,
      },
    }),
  };
}
