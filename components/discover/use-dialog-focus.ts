"use client";

import React, { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { ModalPortal } from "@/components/ui/modal-portal";

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(",");

let docScrollLockCount = 0;
let savedHtmlOverflow: string | null = null;
let savedHtmlOverflowPriority = "";

function DialogFocusMount({
  panelRef,
  initialFocusRef,
  onClose,
}: {
  panelRef: RefObject<HTMLElement | null>;
  initialFocusRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
}) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (typeof document === "undefined") return;

    const opener =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    if (docScrollLockCount === 0) {
      savedHtmlOverflow = document.documentElement.style.getPropertyValue("overflow");
      savedHtmlOverflowPriority =
        document.documentElement.style.getPropertyPriority("overflow");
      document.documentElement.style.setProperty("overflow", "hidden", "important");
    }
    docScrollLockCount += 1;

    // Defer focus restoration slightly only if unmount triggers synchronously during navigation;
    // initial focus moves immediately now that the portal children are mounted.
    const target = initialFocusRef?.current ?? panelRef.current;
    if (target) {
      target.focus({ preventScroll: true });
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab") return;

      const panel = panelRef.current;
      if (!panel) return;
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);

      if (focusables.length === 0) {
        e.preventDefault();
        panel.focus({ preventScroll: true });
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (e.shiftKey) {
        if (!active || active === first || !panel.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !panel.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };

    const onWheel = (e: WheelEvent) => {
      const panel = panelRef.current;
      if (!panel || !panel.contains(e.target as Node)) {
        e.preventDefault();
        return;
      }
      // Also prevent wheel-chaining outside a scrollable panel when at bounds or non-scrollable
      const canScrollY = panel.scrollHeight > panel.clientHeight;
      if (!canScrollY) {
        e.preventDefault();
        return;
      }
      if (e.deltaY < 0 && panel.scrollTop <= 0) {
        e.preventDefault();
      } else if (
        e.deltaY > 0 &&
        panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 1
      ) {
        e.preventDefault();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("wheel", onWheel);
      docScrollLockCount = Math.max(0, docScrollLockCount - 1);
      if (docScrollLockCount === 0) {
        if (savedHtmlOverflow) {
          document.documentElement.style.setProperty(
            "overflow",
            savedHtmlOverflow,
            savedHtmlOverflowPriority
          );
        } else {
          document.documentElement.style.removeProperty("overflow");
        }
        savedHtmlOverflow = null;
        savedHtmlOverflowPriority = "";
      }
      if (opener && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [panelRef, initialFocusRef]);

  return null;
}

/**
 * Portal wrapper for Discover & SikhInterest dialogs/drawers.
 * Because `ModalPortal` mounts into `document.body` only after client hydration,
 * rendering `DialogFocusMount` inside `ModalPortal` ensures `panelRef` and
 * `initialFocusRef` exist on mount so focus moves into the dialog immediately.
 */
export function DiscoveryDialogPortal({
  open,
  panelRef,
  initialFocusRef,
  onClose,
  ariaLabelledBy,
  backdropClassName,
  children,
}: {
  open: boolean;
  panelRef: RefObject<HTMLElement | null>;
  initialFocusRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
  ariaLabelledBy: string;
  backdropClassName: string;
  children: ReactNode;
}) {
  if (!open) return null;

  return React.createElement(ModalPortal, {
    lockScroll: true,
    children: React.createElement(
      "div",
      {
        role: "dialog",
        "aria-modal": "true",
        "aria-labelledby": ariaLabelledBy,
        className: backdropClassName,
        onClick: onClose,
      },
      React.createElement(DialogFocusMount, {
        panelRef,
        initialFocusRef,
        onClose,
      }),
      children
    ),
  });
}
