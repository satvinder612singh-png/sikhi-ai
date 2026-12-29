"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { findStop, keepStop, readStops } from "@/lib/khoji-one/reading";
import { calm } from "@/lib/motion";

/** On a chapter’s own page: remembers the paragraph, and offers to go back to it. In Khoji the reader does this by itself. */
export function KeepPlace({ id }: { id: string }) {
  const [stop, setStop] = useState(-1), blocks = () => [...document.querySelectorAll<HTMLElement>(".gr-text, .ks-article")].flatMap((t) => [...t.querySelectorAll<HTMLElement>("p, li, tr, h2, h3, h4, h5, blockquote")]).filter((b) => !b.parentElement?.closest("li, blockquote, details") && b.textContent?.trim());
  useEffect(() => {
    const l = blocks(); setStop(window.location.hash ? -1 : findStop(readStops()[id], l.map((b) => b.textContent ?? ""))); let ask = 0, late = 0;
    const read = () => { ask = 0; if (window.scrollY < 200 || !l.length) return; const y = window.innerHeight * 0.3; let at = 0; l.forEach((b, i) => { if (b.getBoundingClientRect().top <= y) at = i; }); const a = l[0].getBoundingClientRect().top, z = l.at(-1)!.getBoundingClientRect().bottom, pct = Math.round(Math.min(100, Math.max(0, z <= window.innerHeight ? 100 : ((window.innerHeight - a) / (z - a)) * 100))); window.clearTimeout(late); late = window.setTimeout(() => keepStop(id, { p: at, t: l[at]?.textContent?.trim().slice(0, 40) ?? "", pct }), 400); };
    const go = () => { if (!ask) ask = requestAnimationFrame(read); }; window.addEventListener("scroll", go, { passive: true }); return () => { cancelAnimationFrame(ask); window.clearTimeout(late); window.removeEventListener("scroll", go); };
  }, [id]);
  return <p className="ls-keep">{stop > 0 && <button type="button" onClick={() => { blocks()[stop]?.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" }); setStop(-1); }}>Continue where you stopped</button>}<Link href={`/khoji?read=${encodeURIComponent(id)}`} prefetch={false}>Read it beside its map and references</Link></p>;
}
