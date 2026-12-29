"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { fold, hasGurmukhi, mainWords, roman, score, words, yearsIn, type Key } from "@/lib/khoji-one/text";
import { type Detail, type Edge, type GroupId, groupOf, GROUPS, type LayerId, LAYERS, layerOf, type Network, type Node } from "@/lib/khoji-one/types";
import { onStops, readStops, type Stops } from "@/lib/khoji-one/reading";
import { glide } from "@/lib/motion";

export const VIEWS = [{ id: "atlas", label: "Atlas" }, { id: "timeline", label: "Timeline" }, { id: "library", label: "Library" }] as const;
export type ViewId = (typeof VIEWS)[number]["id"] | "search" | "desk";
/** One link as seen from one record: the record at the other end, and which way it reads. */
export type Tie = { e: Edge; to: Node; out: boolean };
export type Net = Network & { founder?: boolean; /** May write on pages. */ writer?: boolean; byId: Map<string, Node>; ties: Map<string, Tie[]>; keys: Map<string, Key>; find: (q: string) => { n: Node; s: number }[] };

export function prepare(raw: Network & { founder?: boolean; writer?: boolean }): Net {
  const byId = new Map(raw.nodes.map((n) => [n.id, n])), ties = new Map<string, Tie[]>(raw.nodes.map((n) => [n.id, []]));
  for (const e of raw.edges) { const a = byId.get(e.a), b = byId.get(e.b); if (!a || !b) continue; ties.get(a.id)!.push({ e, to: b, out: true }); ties.get(b.id)!.push({ e, to: a, out: false }); }
  const keys = new Map<string, Key>(raw.nodes.filter((n) => n.kind !== "topic").map((n) => [n.id, { id: n.id, own: words(n.label), names: [n.label, n.pa ?? "", n.modern ?? "", ...(n.alt ?? [])].filter(Boolean).flatMap((l) => [mainWords(l), words(l)]), more: words(`${n.sum ?? ""} ${n.date ?? ""}`) }]));
  const find = (q: string) => {
    const years = yearsIn(q), rest = q.replace(/\b(before|after|century|to)\b|\d{3,4}|\d{1,2}(th|st)|[-–]/gi, " ").trim(), w = mainWords(hasGurmukhi(rest) ? roman(rest) : rest);
    // A spelling that is one letter off is only tried when nothing has the exact name.
    const look = (loose: boolean) => { const out: { n: Node; s: number }[] = [];
    for (const n of raw.nodes) {
      const k = keys.get(n.id); if (!k) continue; let s = w.length ? score(w, k, loose) : 0;
      if (years) { const a = n.y0, b = n.y1 ?? n.y0; if (a === undefined || b! < years[0] || a > years[1]) continue; if (w.length && !s) continue; s += 40 - Math.min(20, Math.abs(a - years[0])); }
      if (s > 0) out.push({ n, s: s + Math.min(24, Math.log2(1 + ties.get(n.id)!.length) * 4) + (n.kind === "guru" ? 14 : ["place", "person", "teaching"].includes(n.kind) ? 6 : n.kind === "work" ? -8 : 0) });
    }
    return out.sort((a, b) => b.s - a.s || a.n.label.localeCompare(b.n.label)); };
    const sure = look(false); return sure.length || !w.length ? sure : look(true);
  };
  return { ...raw, byId, ties, keys, find };
}
export async function readJson<T>(url: string, init?: RequestInit): Promise<T> { const r = await fetch(url, { cache: "no-store", credentials: "same-origin", ...init }), b = (await r.json().catch(() => ({}))) as T & { error?: string }; if (!r.ok) throw new Error(b.error && b.error !== "Not found" ? b.error : "Khoji could not be read just now. Please try again."); return b; }

export type Look = { read?: string | null; /** The year of the map. */ at?: number | null; view: ViewId; id: string | null; gurus: string[]; from: number | null; to: number | null; off: GroupId[]; layers: LayerId[]; tab: string; q: string };
export const PLAIN: Look = { view: "atlas", id: null, gurus: [], from: null, to: null, off: [], layers: [], tab: "", q: "" };
const yr = (s: string | null) => { const n = Number(s); return s && Number.isInteger(n) && n >= 1000 && n <= 2100 ? n : null; };
/** Everything the reader chose is in the address, so a link brings someone else to the same place. */
export function readLook(p: URLSearchParams, start: Partial<Look> = {}): Look {
  const list = (k: string) => (p.get(k) ?? "").split(",").filter(Boolean), was = p.get("view"), world = was === "world" || p.get("tab") === "world", view = was === "world" ? "atlas" : was;
  // World history had a page of its own. Its old addresses open the same year on the Atlas.
  if (world) { p = new URLSearchParams(p); const a = yr(p.get("from")), b = yr(p.get("to")); if (a !== null && !p.has("at")) p.set("at", String(b === null ? a : Math.round((a + b) / 2))); p.delete("from"); p.delete("to"); if (p.get("tab") === "world") p.set("tab", "map"); }
  return { ...PLAIN, ...start, ...(view && ([...VIEWS.map((v) => v.id), "search", "desk"] as string[]).includes(view) ? { view: view as ViewId } : {}), ...(p.get("read") ? { read: p.get("read")!.slice(0, 160) } : {}), id: p.get("id")?.slice(0, 120) ?? null, ...(p.has("guru") ? { gurus: list("guru") } : {}), at: yr(p.get("at")), from: yr(p.get("from")), to: yr(p.get("to")), off: list("off").filter((x): x is GroupId => GROUPS.some((g) => g.id === x)), layers: list("layer").filter((x): x is LayerId => LAYERS.some((l) => l.id === x)), tab: p.get("tab")?.slice(0, 40) ?? start.tab ?? "", q: p.get("q")?.slice(0, 120) ?? "" };
}
export function writeLook(l: Look, start: Partial<Look> = {}): string {
  const p = new URLSearchParams(); if (l.view !== (start.view ?? PLAIN.view)) p.set("view", l.view); if (l.tab && l.tab !== start.tab) p.set("tab", l.tab); if (l.id) p.set("id", l.id); if (l.read) p.set("read", l.read); if (l.at != null && (l.view === "atlas" || l.tab === "map")) p.set("at", String(l.at)); if (l.gurus.join() !== (start.gurus ?? []).join()) p.set("guru", l.gurus.join(",")); if (l.from !== null) p.set("from", String(l.from)); if (l.to !== null) p.set("to", String(l.to)); if (l.off.length) p.set("off", l.off.join(",")); if (l.layers.length) p.set("layer", l.layers.join(",")); if (l.q) p.set("q", l.q); return p.toString().replace(/%2C/g, ",");
}

export type Khoji = { net: Net; look: Look; /** Changes something and keeps the rest. A new record or view is a step you can go back from. */ set: (next: Partial<Look>, step?: boolean) => void; pick: (id: string | null, view?: ViewId) => void; back: () => void; canBack: boolean; trail: string[]; shows: (n: Node) => boolean; dated: (n: Node) => boolean; base: string; guru: string | null; reload: () => void; asVisitor: boolean; setVisitor: (v: boolean) => void };
const Ctx = createContext<Khoji | null>(null);
export const KhojiProvider = Ctx.Provider;
export const useKhoji = () => { const k = useContext(Ctx); if (!k) throw new Error("Khoji is not here"); return k; };

/** In the years someone looks at. A record without a year stays, unless only dated things make sense there. */
export const inYears = (n: Node, from: number | null, to: number | null) => { if (from === null && to === null) return true; if (n.y0 === undefined) return false; const end = n.y1 ?? n.y0; return end >= (from ?? -9999) && n.y0 <= (to ?? 9999); };
export function useLook(net: Net | null, base: string, start: Partial<Look>, guru: string | null) {
  const first = useMemo(() => start, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [look, setLook] = useState<Look>(() => ({ ...PLAIN, ...first })), [trail, setTrail] = useState<string[]>([]), now = useRef(look), steps = useRef(0), [canBack, setCanBack] = useState(false);
  now.current = look;
  useEffect(() => { const sync = () => { const l = readLook(new URLSearchParams(window.location.search), first); setLook(l); if (l.id) setTrail((t) => (t.at(-1) === l.id ? t : t.includes(l.id!) ? t.slice(0, t.indexOf(l.id!) + 1) : [...t, l.id!].slice(-12))); }; sync(); const back = () => { steps.current = Math.max(0, steps.current - 1); setCanBack(steps.current > 0); sync(); }; window.addEventListener("popstate", back); return () => window.removeEventListener("popstate", back); }, [first]);
  const set = useCallback((next: Partial<Look>, step = false) => {
    const old = now.current, l = { ...old, ...next }; now.current = l; const order = VIEWS.findIndex((v) => v.id === l.view) - VIEWS.findIndex((v) => v.id === old.view); if (step && (l.view !== old.view || l.tab !== old.tab)) glide(l.view === old.view || l.view === "search" || l.view === "desk" ? "fade" : order < 0 ? "prev" : "next", () => setLook(l)); else setLook(l); const s = writeLook(l, first), url = `${window.location.pathname}${s ? `?${s}` : ""}`;
    if (step) { window.history.pushState(null, "", url); steps.current += 1; setCanBack(true); } else window.history.replaceState(null, "", url);
  }, [first]);
  const pick = useCallback((id0: string | null, view?: ViewId) => { const id = id0 && net ? net.was[id0] ?? id0 : id0; if (id && net && !net.byId.has(id)) return;
    const chapter = id && net?.byId.get(id);
    if (!view && chapter && chapter.kind === "chapter" && chapter.href && !chapter.priv && !chapter.hid) {
      set({ read: chapter.id }, true);
      return;
    }
    if (id) setTrail((t) => (t.at(-1) === id ? t : [...t.filter((x) => x !== id), id].slice(-12))); set({ id, ...(view ? { view } : {}) }, id !== now.current.id || Boolean(view && view !== now.current.view)); }, [net, set]);
  const back = useCallback(() => window.history.back(), []);
  const shows = useCallback((n: Node) => {
    const l = now.current; if (l.off.includes(groupOf(n.kind))) return false; const layer = layerOf(n.ev); if (l.layers.length && (!layer || !l.layers.includes(layer)) && !["guru", "topic", "chapter", "work"].includes(n.kind)) return false;
    if (l.gurus.length && n.kind !== "guru") { if (n.g?.length) { if (!n.g.some((g) => l.gurus.includes(g))) return false; } else if (n.y0 !== undefined && !l.gurus.some((g) => { const x = net?.byId.get(g); return x?.y0 !== undefined && n.y0! >= x.y0 && n.y0! <= (x.y1 ?? 2100); })) return false; }
    return true;
  }, [net, look]); // eslint-disable-line react-hooks/exhaustive-deps
  const dated = useCallback((n: Node) => inYears(n, now.current.from, now.current.to), [look]); // eslint-disable-line react-hooks/exhaustive-deps
  return { look, set, pick, back, canBack, trail, shows, dated, base, guru };
}

/** The full record, read only when someone opens it. */
export function useDetail(id: string | null, rev: string, visitor: boolean) {
  const [d, setD] = useState<{ id: string; detail?: Detail; error?: string } | null>(null), kept = useRef(new Map<string, Detail>());
  useEffect(() => { kept.current.clear(); }, [rev, visitor]);
  useEffect(() => {
    if (!id || id.startsWith("topic-")) { setD(null); return; } const old = kept.current.get(id); if (old) { setD({ id, detail: old }); return; }
    let live = true; setD({ id }); readJson<Detail>(`/api/khoji/one?id=${encodeURIComponent(id)}${visitor ? "&as=visitor" : ""}`).then((detail) => { kept.current.set(id, detail); if (live) setD({ id, detail }); }).catch((e: Error) => { if (live) setD({ id, error: e.message }); }); return () => { live = false; };
  }, [id, rev, visitor]);
  return d?.id === id ? d : null;
}
/** The site’s own colours, read again whenever the reader changes between white, dark and blue. */
export type Paint = { bg: string; ink: string; muted: string; line: string; link: string; soft: string; dark: boolean; of: (n: Node) => string };
export function usePaint(box: React.RefObject<HTMLElement | null>): Paint | null {
  const [p, setP] = useState<Paint | null>(null);
  useEffect(() => {
    const read = () => { if (!box.current) return; const s = getComputedStyle(box.current), v = (k: string) => s.getPropertyValue(k).trim(), dark = document.documentElement.classList.contains("dark"), tint = Object.fromEntries(GROUPS.flatMap((g) => g.kinds.map((k) => [k, dark ? g.dark : g.light]))); setP({ bg: v("--kx-stage") || (dark ? "#0b0d12" : "#ffffff"), ink: v("--dp-ink"), muted: v("--dp-ink-muted"), line: v("--dp-border-strong"), link: v("--dp-link"), soft: v("--dp-surface-subtle"), dark, of: (n) => tint[n.kind] }); };
    read(); const o = new MutationObserver(read); o.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme", "style"] }); return () => o.disconnect();
  }, [box]);
  return p;
}
export const useStill = () => {
  const [still, set] = useState(true);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => set(media.matches || document.documentElement.matches('[data-ls-still],[data-reduced-motion="true"],[data-page-transition="none"]'));
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributeFilter: ["data-ls-still", "data-reduced-motion", "data-page-transition"] });
    media.addEventListener("change", sync);
    sync();
    return () => { observer.disconnect(); media.removeEventListener("change", sync); };
  }, []);
  return still;
};
const KEEP = "khoji-one-bookmarks";
const MARKED = "khoji-bookmarks-changed", readMarks = (): string[] => { try { const x = JSON.parse(localStorage.getItem(KEEP) ?? "[]") as unknown; return Array.isArray(x) ? x.filter((i): i is string => typeof i === "string") : []; } catch { return []; } };
/** Bookmarks on this device. Every list and button on the page changes together. */
export function useBookmarks(): [string[], (id: string) => void] {
  const [l, setL] = useState<string[]>([]);
  useEffect(() => { const f = () => setL(readMarks()); f(); window.addEventListener(MARKED, f); window.addEventListener("storage", f); return () => { window.removeEventListener(MARKED, f); window.removeEventListener("storage", f); }; }, []);
  return [l, (id) => { const o = readMarks(), n = o.includes(id) ? o.filter((x) => x !== id) : [id, ...o].slice(0, 200); try { localStorage.setItem(KEEP, JSON.stringify(n)); } catch { /* private window */ } setL(n); window.dispatchEvent(new Event(MARKED)); }];
}
export function useStops(): Stops { const [s, set] = useState<Stops>({}); useEffect(() => { const f = () => set(readStops()); f(); return onStops(f); }, []); return s; }
export { fold };
/** The order in which linked records matter to a reader: what the research states first, what the computer noticed last. */
const WEIGHT: Partial<Record<Edge["t"], number>> = { succeeded: 9, family: 8, served: 8, founded: 8, lived: 7, born: 7, met: 7, took_part: 7, leads: 7, at: 6, visited: 5, stop: 5, by: 4, related: 4, same_time: 2, discusses: 2, cites: 1, mentions: 1, in: 0, part: 0 };
export const weigh = (t: Tie, net: Net) => (WEIGHT[t.e.t] ?? 3) * 10 + (t.e.src ? 6 : 0) + Math.min(8, Math.log2(1 + (net.ties.get(t.to.id)?.length ?? 0))) + (t.to.kind === "guru" ? 8 : 0) - (t.e.auto ? 6 : 0);
/** Each record once, with its strongest link. */
export function neighbours(net: Net, id: string, skip: (t: Tie) => boolean = () => false): Tie[] { const best = new Map<string, Tie>(); for (const t of net.ties.get(id) ?? []) { if (skip(t)) continue; const o = best.get(t.to.id); if (!o || weigh(t, net) > weigh(o, net)) best.set(t.to.id, t); } return [...best.values()].sort((a, b) => weigh(b, net) - weigh(a, net) || a.to.label.localeCompare(b.to.label)); }

/** Small helpers for everything that has a date. */
export { SIKH } from "@/lib/khoji-one/story";
export const dates = (n: Node) => n.date ?? (n.y1 ? `${n.y0}–${n.y1}` : String(n.y0 ?? ""));
export const unsure = (n: Node) => /^(c\.|about|after|before)|\bor\b|alt|variant|uncertain|debated/i.test(n.date ?? "") || Boolean(n.ev?.includes("E7"));
