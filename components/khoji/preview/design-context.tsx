"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { cleanSettings, cssVariables, text, type DesignSettings, type DesignState, type ThemeSide } from "@/lib/khoji-design/settings";

type Design = { settings: DesignSettings; side: ThemeSide; setSide: (side: ThemeSide) => void; state: DesignState; base: string; open: boolean };
const Context = createContext<Design | null>(null);
export const useKhojiDesign = () => {
  const d = useContext(Context);
  if (!d) throw new Error("useKhojiDesign needs KhojiDesignProvider");
  return d;
};
/** Where these pages live: the private preview, or the public Khoji. */
export const useKhojiBase = () => useKhojiDesign().base;
export const DESIGN_MESSAGE = "khoji-design-preview";
const SIDE_KEY = "khoji-preview-side";

/**
 * Gives every preview page the saved design. The Design Studio shows these same pages in frames and sends unsaved
 * settings to them; only a frame on this site, opened by this site, is listened to.
 */
export function KhojiDesignProvider({ state, override, base = "/khoji-preview", follow = false, children }: { state: DesignState; override?: DesignSettings; base?: string; follow?: boolean; children: React.ReactNode }) {
  const [sent, setSent] = useState<{ settings: DesignSettings; side: ThemeSide } | null>(null);
  const [site, setSite] = useState<ThemeSide>("light");
  const [chosen, setChosen] = useState<ThemeSide | null>(null);
  const settings = sent?.settings ?? override ?? state.settings, fixed = text(settings, "theme");
  const side: ThemeSide = sent?.side ?? chosen ?? (fixed === "light" || fixed === "dark" ? fixed : site);

  // On the public site the site’s own light and dark switch decides, so these pages only watch it.
  useEffect(() => { if (!follow) return; const el = document.documentElement, read = () => setSite(el.classList.contains("dark") ? "dark" : "light"); read(); const o = new MutationObserver(read); o.observe(el, { attributes: true, attributeFilter: ["class"] }); return () => o.disconnect(); }, [follow]);
  useEffect(() => {
    if (follow) return;
    setSite(document.documentElement.classList.contains("dark") ? "dark" : "light");
    try { const s = sessionStorage.getItem(SIDE_KEY); if (s === "light" || s === "dark") setChosen(s); } catch { /* private window */ }
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent || window.parent === window || e.data?.type !== DESIGN_MESSAGE) return;
      setSent({ settings: cleanSettings(e.data.settings), side: e.data.side === "dark" ? "dark" : "light" });
    };
    window.addEventListener("message", onMessage);
    if (window.parent !== window) window.parent.postMessage({ type: `${DESIGN_MESSAGE}-ready` }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, [follow]);

  // Badges and other shared styles read the site's own dark class, so it follows the side shown here.
  useEffect(() => {
    if (follow) return;
    const el = document.documentElement, was = el.classList.contains("dark");
    const apply = () => { if (el.classList.contains("dark") !== (side === "dark")) el.classList.toggle("dark", side === "dark"); };
    apply();
    const watch = new MutationObserver(apply);
    watch.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => { watch.disconnect(); el.classList.toggle("dark", was); };
  }, [side, follow]);

  const setSide = useCallback((s: ThemeSide) => { setChosen(s); try { sessionStorage.setItem(SIDE_KEY, s); } catch { /* private window */ } }, []);
  const value = useMemo(() => ({ settings, side, setSide, state, base, open: follow }), [settings, side, setSide, state, base, follow]);
  const flags = { "data-heading": text(settings, "headingStyle"), "data-citation": text(settings, "citationStyle"), "data-layout": text(settings, "readingLayout"), "data-menu": text(settings, "menu") };
  return (
    <Context.Provider value={value}>
      <div className="ks-fonts">
        <div className="discover-preview-root khoji-preview-root ks-root" data-side={side} data-public={follow || undefined} {...flags} style={cssVariables(settings, side) as React.CSSProperties}>
          {children}
        </div>
      </div>
    </Context.Provider>
  );
}
