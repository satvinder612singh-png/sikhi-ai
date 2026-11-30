"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";

let activeScrollLockCount = 0;
let savedBodyOverflow: string | null = null;

/**
 * SSR-safe portal that renders modal / sheet overlays directly into `document.body`,
 * escaping parent transforms (`PageTransitionShell`), and coordinates background scroll locking.
 */
export function ModalPortal({
  children,
  lockScroll = true,
}: {
  children: React.ReactNode;
  lockScroll?: boolean;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || !lockScroll || typeof document === "undefined") return;
    if (activeScrollLockCount === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    activeScrollLockCount += 1;

    return () => {
      activeScrollLockCount = Math.max(0, activeScrollLockCount - 1);
      if (activeScrollLockCount === 0) {
        document.body.style.overflow = savedBodyOverflow || "";
        savedBodyOverflow = null;
      }
    };
  }, [mounted, lockScroll]);

  if (!mounted || typeof document === "undefined") {
    return null;
  }

  return createPortal(children, document.body);
}
