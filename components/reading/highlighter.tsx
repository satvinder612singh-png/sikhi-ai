"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Highlighter as Pen, Trash2, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { bare, cleanList, findQuote, HL_COLOURS, HL_EVENT, HL_GO, HL_KEY, HL_LONG, type Highlight, type HlColour } from "@/lib/highlights";

/* One list for the whole page. A visitor’s marks stay on their device; a member’s are kept on the server and never on the device. */
let list: Highlight[] = [], whose: string | null | undefined, loading: Promise<void> | null = null;
const tell = () => window.dispatchEvent(new Event(HL_EVENT));
const here = (): Highlight[] => { try { return cleanList(JSON.parse(localStorage.getItem(HL_KEY) ?? "[]")); } catch { return []; } };
const keepHere = (l: Highlight[]) => { try { if (l.length) localStorage.setItem(HL_KEY, JSON.stringify(l.slice(-300))); else localStorage.removeItem(HL_KEY); } catch { /* a private window keeps them for this page only */ } };
async function ask(body?: object): Promise<{ list?: unknown }> { const r = await fetch("/api/highlights", body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" }), d = (await r.json().catch(() => ({}))) as { error?: string; list?: unknown }; if (!r.ok) throw new Error(d.error ?? "This could not be saved just now."); return d; }
/** Reads the list of this person. What they marked before signing in comes with them. */
async function load(uid: string | null): Promise<void> {
  if (whose === uid) return loading ?? undefined; whose = uid; list = uid ? [] : here();
  loading = (async () => { if (uid) { const mine = here(); if (mine.length) { await ask({ do: "merge", items: mine }); keepHere([]); } const d = await ask(); if (whose === uid) list = cleanList(d.list); } })().catch(() => { whose = undefined; }).finally(() => { loading = null; tell(); });
  return loading;
}
async function change(uid: string | null, next: Highlight[], body: object): Promise<void> { const was = list; list = next; tell(); if (!uid) { keepHere(next); return; } try { await ask(body); } catch (e) { list = was; tell(); throw e; } }
export function useHighlights(): { list: Highlight[]; ready: boolean; uid: string | null; remove: (id: string) => Promise<void>; recolour: (id: string, c: HlColour) => Promise<void> } {
  const { user, authReady } = useAuth(), uid = user?.id ?? null, wait = !authReady, [, again] = useState(0), [ready, set] = useState(false);
  useEffect(() => { if (wait) return; const f = () => again((n) => n + 1); const go = () => void load(uid).then(() => set(true)); window.addEventListener(HL_EVENT, f); window.addEventListener("learnsikhi-session-synced", go); go(); return () => { window.removeEventListener(HL_EVENT, f); window.removeEventListener("learnsikhi-session-synced", go); }; }, [uid, wait]);
  return { list, ready, uid, remove: (id) => change(uid, list.filter((h) => h.id !== id), { do: "remove", id }), recolour: (id, colour) => change(uid, list.map((h) => (h.id === id ? { ...h, colour } : h)), { do: "colour", id, colour }) };
}

type Mapped = { text: string; nodes: Text[]; /** For each letter: which text node, and where in it. */ at: Uint32Array; off: Uint32Array };
/** The letters of a page without spaces, each with its place, so that marks need no change to the page itself. */
function mapText(box: Element): Mapped {
  const nodes: Text[] = [], at: number[] = [], off: number[] = []; let text = "";
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest(".ck, [data-hl-skip], nav, script, style, [role=status]") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) { const k = nodes.push(n) - 1; for (let i = 0; i < n.data.length; i += 1) if (!/\s/.test(n.data[i])) { text += n.data[i]; at.push(k); off.push(i); } }
  return { text, nodes, at: Uint32Array.from(at), off: Uint32Array.from(off) };
}
const rangeOf = (m: Mapped, a: number, z: number) => { const r = document.createRange(); r.setStart(m.nodes[m.at[a]], m.off[a]); r.setEnd(m.nodes[m.at[z - 1]], m.off[z - 1] + 1); return r; };
/** The letters inside a selection. */
function lettersIn(m: Mapped, r: Range): [number, number] | null {
  const side = (i: number) => r.comparePoint(m.nodes[m.at[i]], m.off[i]); let lo = 0, hi = m.text.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (side(mid) < 0) lo = mid + 1; else hi = mid; } const a = lo; hi = m.text.length;
  while (lo < hi) { const mid = (lo + hi) >> 1, n = m.nodes[m.at[mid]]; if (r.comparePoint(n, m.off[mid] + 1) <= 0) lo = mid + 1; else hi = mid; } return lo > a ? [a, lo] : null;
}
/** The words as people read them, with a space where a line or a paragraph ends. */
function wordsOf(m: Mapped, a: number, z: number): string { let out = ""; for (let i = a; i < z; i += 1) { const n = m.nodes[m.at[i]]; if (i > a) { const p = m.nodes[m.at[i - 1]]; if (p === n ? m.off[i] !== m.off[i - 1] + 1 : /\s$/.test(p.data) || /^\s/.test(n.data) || p.parentElement?.closest("p,li,h1,h2,h3,h4,h5,td,blockquote") !== n.parentElement?.closest("p,li,h1,h2,h3,h4,h5,td,blockquote")) out += " "; } out += n.data[m.off[i]]; } return out; }

const BOXES = "[data-hl-page]", calm = () => document.documentElement.getAttribute("data-reduced-motion") === "true" || matchMedia("(prefers-reduced-motion: reduce)").matches;
type Bar = { x: number; y: number; box: HTMLElement; /** Letters to mark, or a mark that was pressed. */ span?: [number, number]; map?: Mapped; id?: string };
let pen = false; const PEN = "learnsikhi-pen";
/** Turns the pen on: every selection is marked at once, until it is turned off. */
export function HighlightButton() {
  const [on, set] = useState(false); useEffect(() => { const f = () => set(pen); f(); window.addEventListener(PEN, f); return () => window.removeEventListener(PEN, f); }, []);
  return <button type="button" className="hl-pen" aria-pressed={on} aria-label="Highlighter" title="Highlighter" onClick={() => { pen = !pen; window.dispatchEvent(new Event(PEN)); }}><Pen size={19} aria-hidden /><span>Highlight</span></button>;
}

/** Stands once on every page. It paints the marks of this person and shows the colours beside a selection. */
export function Highlighter() {
  const { list: all, ready, uid } = useHighlights(), [bar, setBar] = useState<Bar | null>(null), [on, setOn] = useState(false), [colour, setColour] = useState<HlColour>("y"), [say, setSay] = useState<{ t: string; undo?: string } | null>(null), [root, setRoot] = useState<HTMLElement | null>(null), ranges = useRef(new Map<string, Range>()), barRef = useRef<HTMLDivElement>(null), timer = useRef(0);
  useEffect(() => { const f = () => { setOn(pen); setBar(null); }; window.addEventListener(PEN, f); return () => window.removeEventListener(PEN, f); }, []);
  const paint = useCallback(() => {
    const boxes = [...document.querySelectorAll<HTMLElement>(BOXES)], css = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights, H = (window as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight; ranges.current.clear();
    const by: Record<string, Range[]> = { y: [], g: [], b: [], p: [] }; for (const box of boxes) { const mine = list.filter((h) => h.page === box.dataset.hlPage); if (!mine.length) continue; const m = mapText(box); for (const h of mine) { const s = findQuote(m.text, h); if (s) { const r = rangeOf(m, s[0], s[1]); by[h.colour].push(r); ranges.current.set(h.id, r); } } }
    if (css && H) for (const c of HL_COLOURS) { if (by[c.id].length) css.set(`hl-${c.id}`, new H(...by[c.id])); else css.delete(`hl-${c.id}`); }
    setRoot(boxes.at(-1)?.closest("dialog") ?? (boxes.length ? document.body : null)); if (!boxes.length && pen) { pen = false; window.dispatchEvent(new Event(PEN)); }
    let go = ""; try { go = sessionStorage.getItem(HL_GO) ?? ""; } catch { /* no memory in this window */ } const to = go && ranges.current.get(go); if (to) { try { sessionStorage.removeItem(HL_GO); } catch { /* as above */ } setTimeout(() => { to.startContainer.parentElement?.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" }); }, 350); }
  }, []);
  // The page is painted again when its text arrives or changes. Nothing is written into the page, so this cannot run in a circle.
  useEffect(() => { let t = 0; const soon = () => { window.clearTimeout(t); t = window.setTimeout(paint, 160); }; soon(); const o = new MutationObserver((l) => { if (l.some((x) => !(x.target as Element).closest?.(".hl-bar, .hl-on"))) soon(); }); o.observe(document.body, { childList: true, subtree: true }); window.addEventListener(HL_EVENT, soon); return () => { o.disconnect(); window.clearTimeout(t); window.removeEventListener(HL_EVENT, soon); }; }, [paint, all]);

  const mark = useCallback(async (b: Bar, c: HlColour) => {
    if (!b.span || !b.map) return; let [a, z] = b.span; const m = b.map, had = list; if (wordsOf(m, a, z).length > HL_LONG) { while (wordsOf(m, a, z).length > HL_LONG) z -= 50; }
    const h: Highlight = { id: crypto.randomUUID?.() ?? `h-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, page: b.box.dataset.hlPage!, title: b.box.dataset.hlTitle ?? document.title, quote: wordsOf(m, a, z), before: m.text.slice(Math.max(0, a - 24), a), after: m.text.slice(z, z + 24), colour: c, at: new Date().toISOString() };
    // The same words marked again only change their colour.
    const same = had.find((x) => x.page === h.page && bare(x.quote) === bare(h.quote) && x.before === h.before); getSelection()?.removeAllRanges(); setBar(null);
    try { if (same) await change(uid, had.map((x) => (x.id === same.id ? { ...x, colour: c } : x)), { do: "colour", id: same.id, colour: c }); else await change(uid, [...had, h], { do: "add", item: h }); setSay({ t: uid ? "Saved to your highlights." : "Kept on this device.", undo: same ? undefined : h.id }); } catch (e) { setSay({ t: (e as Error).message }); }
  }, [uid]);
  const look = useCallback((): Bar | null => {
    const s = getSelection(); if (!s || s.isCollapsed || !s.rangeCount) return null; const r = s.getRangeAt(0), of = (n: Node) => (n instanceof Element ? n : n.parentElement)?.closest<HTMLElement>(BOXES), box = of(r.startContainer) ?? of(r.endContainer); if (!box || (of(r.startContainer) && of(r.endContainer) && of(r.startContainer) !== of(r.endContainer))) return null;
    const at = (r.commonAncestorContainer instanceof Element ? r.commonAncestorContainer : r.commonAncestorContainer.parentElement); if (at?.closest("input, textarea, [contenteditable=true]")) return null;
    const map = mapText(box), span = lettersIn(map, r); if (!span) return null; const q = r.getClientRects(), last = q[q.length - 1] ?? r.getBoundingClientRect(); return { x: last.right, y: last.bottom, box, span, map };
  }, []);
  useEffect(() => {
    const inBar = (e: Event) => Boolean((e.target as Element | null)?.closest?.(".hl-bar, .hl-on"));
    const up = (e: Event) => { if (inBar(e)) return; window.clearTimeout(timer.current); timer.current = window.setTimeout(() => { const b = look(); if (b) { if (pen) void mark(b, colour); else setBar(b); } }, 30); };
    // On a phone the handles of a selection can still be moved after the finger is lifted.
    const moved = () => { if (!matchMedia("(pointer: coarse)").matches || pen) return; window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setBar(look()), 350); };
    const press = (e: PointerEvent) => { if (!inBar(e)) setBar(null); };
    const click = (e: MouseEvent) => {
      if (inBar(e) || !ranges.current.size || !getSelection()?.isCollapsed || (e.target as Element).closest?.("a, button, summary")) return;
      for (const [id, r] of ranges.current) if ([...r.getClientRects()].some((q) => e.clientX >= q.left - 1 && e.clientX <= q.right + 1 && e.clientY >= q.top - 1 && e.clientY <= q.bottom + 1)) { const box = r.startContainer.parentElement?.closest<HTMLElement>(BOXES); if (box) setBar({ x: e.clientX, y: e.clientY + 8, box, id }); return; }
    };
    const key = (e: KeyboardEvent) => { if (e.shiftKey && e.key.startsWith("Arrow")) up(e); if (e.key === "Escape") setBar((b) => { if (b) { e.preventDefault(); e.stopPropagation(); } return null; }); }, away = () => setBar((b) => (b && !matchMedia("(pointer: coarse)").matches ? null : b));
    document.addEventListener("pointerup", up); document.addEventListener("selectionchange", moved); document.addEventListener("pointerdown", press); document.addEventListener("click", click); document.addEventListener("keyup", key); document.addEventListener("scroll", away, true);
    return () => { document.removeEventListener("pointerup", up); document.removeEventListener("selectionchange", moved); document.removeEventListener("pointerdown", press); document.removeEventListener("click", click); document.removeEventListener("keyup", key); document.removeEventListener("scroll", away, true); window.clearTimeout(timer.current); };
  }, [look, mark, colour]);
  useEffect(() => { if (!say) return; const t = setTimeout(() => setSay(null), 5000); return () => clearTimeout(t); }, [say]);
  // Inside a window that moves or is scaled, “fixed” is measured from that window. The difference is taken out here.
  useEffect(() => { const el = barRef.current; if (!el || !bar || matchMedia("(max-width: 700px)").matches) return; el.style.left = "0px"; el.style.top = "0px"; const o = el.getBoundingClientRect(), x = Math.max(8, Math.min(innerWidth - o.width - 8, bar.x - o.width / 2)), y = bar.y + 10 + o.height > innerHeight - 8 ? bar.y - o.height - 34 : bar.y + 10; el.style.left = `${x - o.left}px`; el.style.top = `${y - o.top}px`; }, [bar]);
  if (!root || !ready) return null;
  const chosen = bar?.id ? all.find((h) => h.id === bar.id) : undefined, dots = (pick: (c: HlColour) => void, now?: HlColour) => HL_COLOURS.map((c) => <button key={c.id} type="button" className="hl-dot" data-c={c.id} aria-label={c.name} aria-pressed={now ? now === c.id : undefined} title={c.name} onPointerDown={(e) => e.preventDefault()} onClick={() => pick(c.id)} />);
  return createPortal(<>
    {bar && (!bar.id || chosen) && <div ref={barRef} className="hl-bar" role="toolbar" aria-label="Highlight">{chosen ? <>{dots((c) => { setBar(null); void change(uid, list.map((h) => (h.id === chosen.id ? { ...h, colour: c } : h)), { do: "colour", id: chosen.id, colour: c }).catch((e: Error) => setSay({ t: e.message })); }, chosen.colour)}<button type="button" className="hl-word" onClick={() => { setBar(null); void change(uid, list.filter((h) => h.id !== chosen.id), { do: "remove", id: chosen.id }).then(() => setSay({ t: "Highlight taken away." }), (e: Error) => setSay({ t: e.message })); }}><Trash2 size={16} aria-hidden />Take away</button></> : <><span className="hl-say">Highlight</span>{dots((c) => { setColour(c); void mark(bar, c); })}</>}</div>}
    {on ? <div className="hl-on" role="region" aria-label="Highlighter"><p role="status">{say?.t ?? "The highlighter is on. Select some words and they stay marked."}</p>{dots(setColour, colour)}<Link className="hl-word" href="/profile/highlights">My highlights</Link><button type="button" className="hl-word" onClick={() => { pen = false; window.dispatchEvent(new Event(PEN)); }}><X size={16} aria-hidden />Turn off</button></div>
      : say && <div className="hl-on" role="status"><p>{say.t}{!uid && say.undo && <> <Link href="/login?next=%2Fprofile%2Fhighlights">Sign in</Link> to keep them on your profile.</>}</p>{say.undo && <button type="button" className="hl-word" onClick={() => { const id = say.undo!; setSay(null); void change(uid, list.filter((h) => h.id !== id), { do: "remove", id }).catch((e: Error) => setSay({ t: e.message })); }}>Undo</button>}<Link className="hl-word" href="/profile/highlights">My highlights</Link></div>}
  </>, root);
}
