"use client";

import { useSyncExternalStore } from "react";
import { cleanHidden, DEFAULT_HIDDEN_PAGES } from "@/lib/page-visibility";

// The list arrives with the site settings. The last one seen is kept for this visit, so a hidden link does not flash up.
const KEY = "learnsikhi:hidden-pages", listeners = new Set<() => void>();
let hidden: string[] | null = null;
const read = () => { if (!hidden) { hidden = DEFAULT_HIDDEN_PAGES; try { const kept = sessionStorage.getItem(KEY); if (kept) hidden = cleanHidden(JSON.parse(kept)); } catch { /* the default stays */ } } return hidden; };
export function setHiddenPages(raw: unknown) {
  if (!Array.isArray(raw)) return;
  const next = cleanHidden(raw);
  if (JSON.stringify(next) === JSON.stringify(read())) return;
  hidden = next;
  try { sessionStorage.setItem(KEY, JSON.stringify(next)); } catch { /* not remembered */ }
  listeners.forEach((f) => f());
}
/** The pages visitors cannot open now. */
export const useHiddenPages = (): string[] => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, read, () => DEFAULT_HIDDEN_PAGES);
