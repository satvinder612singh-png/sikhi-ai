"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";
import { calm, GLIDE } from "@/lib/motion";

const useNow = typeof window === "undefined" ? useEffect : useLayoutEffect, root = () => document.documentElement;
type Spot = { left: number; top: number; width: number; height: number };
const spot = (e: Element): Spot => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; };
const MENUS = '[data-site-part="header"] nav';

/**
 * Movement between pages. A card or an icon someone presses grows into the next page; a plain link lets the page fade over.
 * The header stays where it is, and the mark of the open page slides to its new place in the menu.
 */
export function SiteMotion() {
  const path = usePathname(), was = useRef(path), sheet = useRef<HTMLDivElement | null>(null), marks = useRef(new Map<string, Spot>()), late = useRef(0);

  useEffect(() => {
    const clear = () => { window.clearTimeout(late.current); delete root().dataset.leaving; const s = sheet.current; sheet.current = null; s?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: "ease", fill: "forwards" }).finished.then(() => s.remove(), () => s.remove()); };
    const press = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || calm()) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null; if (!a || a.target === "_blank" || a.hasAttribute("download") || a.closest("[data-still]")) return;
      const to = new URL(a.href, window.location.href); if (to.origin !== window.location.origin || to.pathname === window.location.pathname || /^\/(api|admin|studio)(\/|$)/.test(to.pathname)) return;
      document.querySelectorAll(MENUS).forEach((n, i) => { const on = n.querySelector('[aria-current="page"]'); if (on) marks.current.set(`${i}`, spot(on)); });
      clear(); root().dataset.leaving = ""; late.current = window.setTimeout(clear, 5000);
      // Only something that looks like a card or an icon grows. A word inside a sentence does not.
      const r = spot(a), card = a.closest("main") && r.width >= 44 && r.height >= 44 && r.width * r.height >= 3600 && a.querySelector("svg, img, h2, h3, h4, b"); if (!card) return;
      const top = Math.max(0, document.querySelector('[data-site-part="header"]')?.getBoundingClientRect().bottom ?? 0), w = window.innerWidth, h = window.innerHeight, s = document.createElement("div"), round = parseFloat(getComputedStyle(a).borderTopLeftRadius) || 16;
      const cut = (x: Spot, y: number) => `inset(${Math.max(0, x.top - top)}px ${Math.max(0, w - x.left - x.width)}px ${Math.max(0, h - x.top - x.height)}px ${Math.max(0, x.left)}px round ${y}px)`;
      s.className = "ls-sheet"; s.setAttribute("aria-hidden", "true"); s.style.top = `${top}px`; document.body.append(s); sheet.current = s;
      // The sheet wears the colour behind the icon, and the icon itself travels to the middle.
      const icon = a.querySelector("svg"), clear_ = (c: string) => !c || c === "transparent" || /, 0\)$/.test(c), tile = icon?.parentElement && icon.parentElement !== a && !clear_(getComputedStyle(icon.parentElement).backgroundColor) ? icon.parentElement : null, own = getComputedStyle(a).backgroundColor, tint = tile ? getComputedStyle(tile).backgroundColor : clear_(own) ? "" : own, page = getComputedStyle(s).backgroundColor;
      s.animate([{ clipPath: cut(r, round), opacity: 0, backgroundColor: tint || page }, { opacity: 1, offset: 0.16 }, { clipPath: "inset(0px 0px 0px 0px round 0px)", opacity: 1, backgroundColor: page }], { duration: 520, easing: GLIDE, fill: "forwards" });
      if (icon) {
        const from = tile ?? icon, f = spot(from), c = from.cloneNode(true) as HTMLElement, size = 76, k = size / Math.max(f.width, f.height, 1), look = getComputedStyle(from); c.removeAttribute("id"); c.querySelectorAll("[id]").forEach((x) => x.removeAttribute("id"));
        Object.assign(c.style, { position: "absolute", left: `${f.left}px`, top: `${f.top - top}px`, width: `${f.width}px`, height: `${f.height}px`, margin: "0", display: tile ? "grid" : "block", placeItems: "center", padding: "0", color: look.color, backgroundColor: look.backgroundColor, borderRadius: look.borderRadius, transformOrigin: "0 0" }); s.append(c);
        c.animate([{ transform: "none" }, { transform: `translate(${w / 2 - (f.width * k) / 2 - f.left}px, ${(h - top) * 0.4 - (f.height * k) / 2 - (f.top - top)}px) scale(${k})` }], { duration: 520, easing: GLIDE, fill: "forwards" });
      }
    };
    const back = () => clear();
    document.addEventListener("click", press, true); window.addEventListener("pageshow", back);
    return () => { document.removeEventListener("click", press, true); window.removeEventListener("pageshow", back); };
  }, []);

  useNow(() => {
    if (was.current === path) return; was.current = path; window.clearTimeout(late.current); delete root().dataset.leaving;
    const s = sheet.current; sheet.current = null; if (s) s.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 340, delay: 60, easing: "ease", fill: "forwards" }).finished.then(() => s.remove(), () => s.remove());
    if (calm()) { marks.current.clear(); return; }
    document.querySelectorAll<HTMLElement>(MENUS).forEach((n, i) => {
      const old = marks.current.get(`${i}`), on = n.querySelector<HTMLElement>('[aria-current="page"]'); if (!old || !on) return; const now = spot(on); if (!now.width || Math.abs(now.left - old.left) < 2 || Math.abs(now.top - old.top) > 6) return;
      const c = getComputedStyle(on), g = document.createElement("i"), pill = c.backgroundColor !== "rgba(0, 0, 0, 0)" && c.backgroundColor !== "transparent", box = n.getBoundingClientRect(); g.className = "ls-glide"; g.setAttribute("aria-hidden", "true");
      Object.assign(g.style, pill ? { height: `${now.height}px`, top: `${now.top - box.top + n.scrollTop}px`, borderRadius: c.borderTopLeftRadius, background: c.backgroundColor } : { height: "2px", top: `${now.top + now.height - 2 - box.top}px`, background: c.borderBottomColor });
      n.append(g); n.dataset.gliding = ""; const x = (v: Spot) => ({ transform: `translateX(${v.left - box.left + n.scrollLeft}px)`, width: `${v.width}px` });
      const stop = () => { g.remove(); delete n.dataset.gliding; }; g.animate([x(old), x(now)], { duration: 420, easing: GLIDE, fill: "both" }).finished.then(stop, stop);
    });
    marks.current.clear();
  }, [path]);
  return null;
}
