"use client";

import { useSyncExternalStore } from "react";

const LIGHT_THEMES = new Set(["ivory", "marble", "terracotta", "parchment"]);

function subscribe(onChange: () => void) {
  const obs = new MutationObserver(onChange);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => obs.disconnect();
}

/** True when the active site theme is one of the light themes. Updates live. */
export function useLightSiteTheme(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => LIGHT_THEMES.has(document.documentElement.getAttribute("data-theme") || ""),
    () => false
  );
}
