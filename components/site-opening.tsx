"use client";

import { useEffect, useRef, useState } from "react";
import { BrandLogo } from "@/components/brand-logo";

const MOVE = "cubic-bezier(0.7, 0, 0.16, 1)", root = () => document.documentElement;
const shown = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].find((e) => e.offsetParent !== null || e.getClientRects().length > 0);

/**
 * The opening: the emblem and the name appear in the middle, then each moves to its own place in the header.
 * The script in the page’s head decides whether it plays (once in a visit, never for people who want less movement),
 * so the page never flashes first. If anything goes wrong it fades away by itself.
 */
export function SiteOpening() {
  const box = useRef<HTMLDivElement>(null), mark = useRef<HTMLSpanElement>(null), word = useRef<HTMLSpanElement>(null), [over, setOver] = useState(false);
  useEffect(() => {
    if (root().dataset.opening !== "play") { setOver(true); return; }
    const from = performance.now(); let done = false, wait = 0;
    const end = () => { if (done) return; done = true; delete root().dataset.opening; setOver(true); };
    const land = () => { root().dataset.opening = "land"; window.setTimeout(end, 950); };
    const fly = () => {
      const b = box.current, m = mark.current, w = word.current, to = shown('[data-brand="mark"]'), name = shown('[data-brand="word"]'); if (!b || !m || !w) return end();
      if (!to || !name || to.getBoundingClientRect().bottom < 0) { b.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: "ease", fill: "forwards" }).finished.then(end, end); return; }
      const go = (el: HTMLElement, target: HTMLElement, delay: number) => { const a = el.getBoundingClientRect(), z = target.getBoundingClientRect(), k = z.height / a.height; return el.animate([{ transform: "none" }, { transform: `translate(${z.left - a.left}px, ${z.top - a.top}px) scale(${k})` }], { duration: 780, delay, easing: MOVE, fill: "both" }); };
      root().dataset.opening = "fly"; b.querySelector(".ls-open-back")?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 560, delay: 260, easing: "ease-in-out", fill: "forwards" });
      go(m, to, 0); go(w, name, 40).finished.then(land, end);
    };
    // Long enough to be seen, and never longer than needed.
    wait = window.setTimeout(fly, Math.max(0, 1050 - Math.min(1050, from)));
    const skip = () => { if (done || root().dataset.opening !== "play") return; window.clearTimeout(wait); fly(); };
    window.addEventListener("pointerdown", skip, { once: true }); window.addEventListener("keydown", skip, { once: true });
    const last = window.setTimeout(end, 4200);
    return () => { window.clearTimeout(wait); window.clearTimeout(last); window.removeEventListener("pointerdown", skip); window.removeEventListener("keydown", skip); };
  }, []);
  if (over) return null;
  return (
    <div ref={box} className="ls-open" aria-hidden="true"><div className="ls-open-back" />
      <div className="ls-open-in"><span ref={mark} className="ls-open-mark"><span><BrandLogo size="xl" adaptiveBackdrop={false} /></span></span><span ref={word} className="ls-open-word"><span>LearnSikhi</span></span></div>
    </div>
  );
}
