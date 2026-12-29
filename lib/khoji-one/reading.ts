import type { Edge, Node } from "./types";

/** Where someone stopped in a chapter. It is kept on their own device and is never sent anywhere. */
export type Stop = { p: number; /** The first words there, so that the place is found again when the text has changed. */ t: string; pct: number; at: number; done?: true };
export type Stops = Record<string, Stop>;
const KEY = "khoji-reading", SAID = "khoji-reading-changed";
export function readStops(): Stops { try { const x = JSON.parse(localStorage.getItem(KEY) ?? "{}") as unknown; return x && typeof x === "object" && !Array.isArray(x) ? (x as Stops) : {}; } catch { return {}; } }
export function keepStop(id: string, s: Omit<Stop, "at" | "done">): void {
  try { const all = readStops(), done = s.pct >= 97 || all[id]?.done; all[id] = { ...s, at: Date.now(), ...(done ? { done: true as const } : {}) }; const kept = Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, 300); localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(kept))); window.dispatchEvent(new Event(SAID)); } catch { /* private window */ }
}
export function onStops(f: () => void): () => void { window.addEventListener(SAID, f); window.addEventListener("storage", f); return () => { window.removeEventListener(SAID, f); window.removeEventListener("storage", f); }; }
/** The paragraph to go back to: the same number when its words still match, or else the paragraph that has those words now. */
export function findStop(s: Stop | undefined, texts: string[]): number { if (!s || s.p < 2 || s.pct >= 97) return -1; const is = (i: number) => texts[i]?.trim().slice(0, 40) === s.t; if (is(s.p)) return s.p; const i = texts.findIndex((_, n) => is(n)); return i > 1 ? i : Math.min(s.p, texts.length - 1); }

/** A passage that someone wants to go on reading from. The chapter opens there once. */
let wanted: { id: string; words: string } | null = null;
const plain = (s: string) => s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/^\s*(?:[-*+]|\d+\.)\s+/, "").replace(/[*_`#>\\]/g, "").replace(/\s+/g, " ").trim();
export function askPlace(id: string, passage: string): void { wanted = { id, words: plain(passage).slice(0, 40) }; }
export function takePlace(id: string, texts: string[]): number { const w = wanted; if (!w || w.id !== id) return -1; wanted = null; return w.words.length < 12 ? -1 : texts.findIndex((t) => t.replace(/\s+/g, " ").trim().startsWith(w.words)); }

const PA = /[\u0A00-\u0A7F]/;
/** The names by which a record may appear in a text: also a place without “Sahib” and a person without “Ji”. Gurmukhi is left out, so nothing is ever marked inside Gurbani. */
export function namesOf(n: Node): string[] { const own = [n.label, ...(n.alt ?? [])].map((s) => s.replace(/\s*[([].*$/, "").trim()), more = n.kind === "place" ? own.map((s) => s.replace(/ Sahib$/, "")) : n.kind === "person" ? own.map((s) => s.replace(/ Ji$/, "")).filter((s) => s.includes(" ")) : []; return [...new Set([...own, ...more].map((s) => s.replace(/\s*[([].*$/, "").trim()).filter((s) => s.length >= 4 && !PA.test(s) && /^[A-ZĀ-Ž‘'"]/.test(s)))]; }
/** Finds whole names only, the longest first, so that “Dera Baba Nanak” is not read as a person. */
export function nameFinder(list: Node[]): ((text: string) => { at: number; len: number; id: string }[]) {
  const by = new Map<string, string>(); for (const n of list) for (const s of namesOf(n)) if (!by.has(s)) by.set(s, n.id); if (!by.size) return () => [];
  const any = new RegExp(`(?<![\\p{L}\\p{N}])(?:${[...by.keys()].sort((a, b) => b.length - a.length).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![\\p{L}\\p{N}])`, "gu");
  return (text) => (PA.test(text) ? [] : [...text.matchAll(any)].map((m) => ({ at: m.index!, len: m[0].length, id: by.get(m[0])! })));
}

export type Near = { n: Node; score: number; /** What the two chapters share, the rarest first. */ why: Node[] };
type Ties = Map<string, { e: Edge; to: Node }[]>;
const WORTH: Partial<Record<Node["kind"], number>> = { event: 3, sakhi: 3, debate: 3, person: 2.4, journey: 2.4, place: 2, teaching: 2, community: 2, gurbani: 2, power: 1.2, work: 0.7 };
/** Chapters that share the same people, places, events and books. What few chapters share counts for more than what all of them share. */
export function relatedChapters(ties: Ties, id: string, open: (n: Node) => boolean, skip: string[] = [], most = 3): Near[] {
  const m = new Map<string, { n: Node; score: number; why: Map<string, { n: Node; w: number }> }>(), no = new Set([id, ...skip]);
  const add = (c: Node, w: number, x?: Node) => { if (no.has(c.id) || !open(c)) return; const o = m.get(c.id) ?? { n: c, score: 0, why: new Map() }; m.set(c.id, o); if (x) { if ((o.why.get(x.id)?.w ?? 0) >= w) return; o.score += w - (o.why.get(x.id)?.w ?? 0); o.why.set(x.id, { n: x, w }); } else o.score += w; };
  for (const t of ties.get(id) ?? []) {
    if (t.to.kind === "chapter") { add(t.to, 2.5); continue; } const worth = WORTH[t.to.kind]; if (!worth || t.to.priv || t.to.hid) continue;
    const all = (ties.get(t.to.id) ?? []).filter((u) => u.to.kind === "chapter"), many = new Set(all.map((u) => u.to.id)).size; if (many < 2 || many > 30) continue;
    for (const u of all) add(u.to, (worth * (t.e.auto ? 0.5 : 1) * (u.e.auto ? 0.5 : 1)) / Math.log2(1 + many), t.to);
  }
  const list = [...m.values()].map((o) => ({ n: o.n, score: o.score, why: [...o.why.values()].sort((a, b) => b.w - a.w).map((x) => x.n) })).filter((o) => o.why.length).sort((a, b) => b.score - a.score || a.n.label.localeCompare(b.n.label)), out = list.slice(0, most), g = ties.get(id) && out[0]?.n.g?.[0];
  // When every suggestion is from one life, the last one leads into another.
  const other = g && out.length === most && out.every((o) => o.n.g?.[0] === g) ? list.slice(most).find((o) => o.n.g?.[0] !== g) : undefined; if (other) out[most - 1] = other;
  return out;
}
const join = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l.at(-1)}` : l[0]), short = (n: Node) => n.label.replace(/\s*[([].*$/, "").replace(/^(.{44}).+$/, "$1…");
/** Says in words why two chapters stand beside each other. Books are something they use, not something they speak of. */
export function sayShared(why: Node[]): string { const told = why.filter((n) => n.kind !== "work").slice(0, 3).map(short), books = why.filter((n) => n.kind === "work").slice(0, 2).map(short); return [told.length ? `Both speak of ${join(told)}.` : "", books.length && told.length < 2 ? `Both use ${join(books)}.` : ""].filter(Boolean).join(" "); }
