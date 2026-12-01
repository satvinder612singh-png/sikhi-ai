"use client";

import React, { useEffect, useRef, useState } from "react";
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
  const hasLockRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || !lockScroll || typeof document === "undefined") return;
    if (!hasLockRef.current) {
      if (activeScrollLockCount === 0) {
        const currentOverflow = document.body.style.overflow;
        savedBodyOverflow = currentOverflow === "hidden" ? "" : currentOverflow;
        document.body.style.overflow = "hidden";
      }
      activeScrollLockCount += 1;
      hasLockRef.current = true;
    }

    return () => {
      if (!hasLockRef.current) return;
      hasLockRef.current = false;
      activeScrollLockCount = Math.max(0, activeScrollLockCount - 1);
      if (activeScrollLockCount === 0) {
        document.body.style.overflow = savedBodyOverflow ?? "";
        savedBodyOverflow = null;
      }
    };
  }, [mounted, lockScroll]);

  if (!mounted || typeof document === "undefined") {
    return null;
  }

  return createPortal(children, document.body);
}
