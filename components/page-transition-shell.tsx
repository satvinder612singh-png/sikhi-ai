"use client";

import "@/app/learnsikhi-motion.css";
import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { MotionConfig } from "framer-motion";

/** The new page rises into place under the header. The header itself does not move, so the site feels like one piece. The first page someone opens does not do this. */
function PageTransitionInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname(), first = useRef(pathname), [moved, setMoved] = useState(false);
  useEffect(() => { if (pathname !== first.current) setMoved(true); }, [pathname]);
  return <div key={pathname} data-page={moved || pathname !== first.current ? "enter" : "first"}>{children}</div>;
}

/**
 * Global MotionConfig (`reducedMotion="user"`) + the way a new page comes in (app/motion.css),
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

  // Someone who asked this device for less movement gets it everywhere, also in the parts that look for this mark.
  useEffect(() => { document.documentElement.toggleAttribute("data-ls-still", forceReducedMotion); }, [forceReducedMotion]);

  return (
    <MotionConfig reducedMotion={forceReducedMotion ? "always" : "user"}>
      <PageTransitionInner>{children}</PageTransitionInner>
    </MotionConfig>
  );
}
