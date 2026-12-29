"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check } from "lucide-react";
import { fontFamily, keepLook, type Look, LOOK_EVENT, READ_FONTS, READ_SIZES, readLook } from "@/lib/reading-look";

function useLook(): [Look, (l: Look) => void] {
  const [look, set] = useState<Look>({ font: null, size: "m" });
  useEffect(() => { const now = () => set(readLook()), said = (e: Event) => set((e as CustomEvent<Look>).detail ?? readLook()); now(); window.addEventListener(LOOK_EVENT, said); window.addEventListener("storage", now); return () => { window.removeEventListener(LOOK_EVENT, said); window.removeEventListener("storage", now); }; }, []);
  return [look, keepLook];
}
/** The choices themselves: the size first, then the fonts, each written in its own letters. */
export function LookChoices() {
  const [look, choose] = useLook(), at = READ_SIZES.findIndex((s) => s.id === look.size), name = useId();
  return <div className="aa-in">
    <p className="aa-say" id={`${name}s`}>Text size</p>
    <div className="aa-size" role="group" aria-labelledby={`${name}s`}><button type="button" aria-label="Smaller text" disabled={at <= 0} onClick={() => choose({ ...look, size: READ_SIZES[at - 1].id })}>A</button><output aria-live="polite">{READ_SIZES[at].say}</output><button type="button" aria-label="Larger text" disabled={at >= READ_SIZES.length - 1} onClick={() => choose({ ...look, size: READ_SIZES[at + 1].id })}>A</button></div>
    <p className="aa-say" id={`${name}f`}>Font</p>
    <ul className="aa-fonts" aria-labelledby={`${name}f`}>{READ_FONTS.map((f) => <li key={f.id}><button type="button" aria-pressed={(look.font ?? "literata") === f.id} onClick={() => choose({ ...look, font: f.id })}><span><b style={{ fontFamily: fontFamily(f.id) }}>{f.name}</b><small>{f.say}</small></span><Check size={18} aria-hidden /></button></li>)}</ul>
    {(look.font || look.size !== "m") && <button type="button" className="aa-back" onClick={() => choose({ font: null, size: "m" })}>Go back to the normal look</button>}
  </div>;
}
/** The button that stands on every page where people read. */
export function ReadingLook({ label = "Font" }: { label?: string }) {
  const [open, set] = useState(false), box = useRef<HTMLDivElement>(null), press = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return; const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) set(false); };
    // Escape closes these choices and leaves the window under them open.
    const key = (e: KeyboardEvent) => { if (e.key !== "Escape") return; e.preventDefault(); e.stopPropagation(); set(false); press.current?.focus(); };
    document.addEventListener("pointerdown", out); document.addEventListener("keydown", key, true); return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("keydown", key, true); };
  }, [open]);
  return <div className="aa" ref={box}><button ref={press} type="button" aria-expanded={open} aria-label="Font and text size" title="Font and text size" onClick={() => set(!open)}><b aria-hidden>Aa</b><span>{label}</span></button>{open && <div className="aa-box" role="group" aria-label="Font and text size"><LookChoices /></div>}</div>;
}
