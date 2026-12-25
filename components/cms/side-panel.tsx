"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "@/components/founder/founder.css";
import "./edit.css";

/** A form beside the page. Drawn at the end of the page, so no header or menu can cover it. */
export function SidePanel({ title, label = title, onClose, children }: { title: string; label?: string; onClose: () => void; children: React.ReactNode }) {
  const [ready, setReady] = useState(false), box = useRef<HTMLElement>(null);
  useEffect(() => setReady(true), []);
  // The keyboard moves into the form when it opens, and back to where it was afterwards.
  useEffect(() => { if (!ready) return; const from = document.activeElement as HTMLElement | null; box.current?.focus({ preventScroll: true }); return () => from?.focus?.({ preventScroll: true }); }, [ready]);
  if (!ready) return null;
  return createPortal(
    <aside ref={box} tabIndex={-1} data-cms-ui className="fa ce-side" aria-label={label} onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <header><h2>{title}</h2><button type="button" onClick={onClose} aria-label="Close"><X size={18} aria-hidden /></button></header>
      {children}
    </aside>, document.body);
}
