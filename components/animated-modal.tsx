"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Ref-counted body scroll lock: overlapping/nested modals never capture each
// other's "hidden" value, and the original overflow is always restored once
// the last lock is released (close, Escape, navigation or unmount).
let scrollLockCount = 0;
let originalBodyOverflow: string | null = null;

export function acquireBodyScrollLock() {
  if (typeof document === "undefined") return;
  if (scrollLockCount === 0) {
    originalBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  scrollLockCount += 1;
}

export function releaseBodyScrollLock() {
  if (typeof document === "undefined" || scrollLockCount === 0) return;
  scrollLockCount -= 1;
  if (scrollLockCount === 0) {
    if (originalBodyOverflow) {
      document.body.style.overflow = originalBodyOverflow;
    } else {
      document.body.style.removeProperty("overflow");
    }
    originalBodyOverflow = null;
  }
}

/**
 * Symmetric enter + exit animation wrapper for any existing modal/drawer.
 *
 *   <AnimatedModal open={!!active}>
 *     {active && <div role="dialog" ...><div className="panel">…</div></div>}
 *   </AnimatedModal>
 *
 * The last open children are kept mounted while the exit transition runs, and
 * state flips happen inside requestAnimationFrame so the browser promotes the
 * layers to the GPU and the motion runs at the display's native refresh rate.
 * Styling lives in globals.css (.modal-anim-root, cubic-bezier(0.22, 1, 0.36, 1)).
 */
export function AnimatedModal({
  open,
  children,
  exitMs = 280,
  onClose,
}: {
  open: boolean;
  children: React.ReactNode;
  exitMs?: number;
  onClose?: () => void;
}) {
  const [mounted, setMounted] = useState(open);
  const [isClient, setIsClient] = useState(false);
  useEffect(() => setIsClient(true), []);

  useEffect(() => {
    if (!open || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);
  const [state, setState] = useState<"open" | "closed">(open ? "open" : "closed");
  const snapshot = useRef<React.ReactNode>(children);
  if (open) snapshot.current = children;

  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let timer: number | undefined;

    if (open) {
      setMounted(true);
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setState("open"));
      });
    } else if (mounted) {
      raf1 = requestAnimationFrame(() => setState("closed"));
      timer = window.setTimeout(() => setMounted(false), exitMs);
    }

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      if (timer) window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, exitMs]);

  // Lock background scroll only while visible (shared ref-counted lock)
  useEffect(() => {
    if (!mounted) return;
    acquireBodyScrollLock();
    return () => releaseBodyScrollLock();
  }, [mounted]);

  if (!mounted || !isClient) return null;

  // Portal to <body> so ancestor transforms (hover lifts, animations) can never
  // re-anchor position:fixed overlays.
  return createPortal(
    <div className="modal-anim-root" data-state={state}>
      {snapshot.current}
    </div>,
    document.body
  );
}

export default AnimatedModal;
