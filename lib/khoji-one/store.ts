import "server-only";

import { createHash } from "node:crypto";
import { getSafeAdminDb } from "@/lib/firebase/admin";
import { edition } from "@/lib/gurus/edition";
import { everyRecord, isFounder, move, Refused } from "@/lib/gurus/store";
import { readPublicKhoji } from "@/lib/knowledge/public-khoji";
import { buildNetwork, detailOf, type Changes, type Input, type Patch } from "./build";
import { APART, guruBySlug } from "./curated";
import { fold, mainWords } from "./text";
import { split } from "./levels";
import { type Advice, CON_NAME, type Con, type Detail, type Edge, EVIDENCE, type Ev, KINDS, linkKey, LINKS, type LinkType, type Network, type Node, type OpenQuestion, type Pack, type PlaceAdvice, TRACKS } from "./types";

/**
 * Khoji reads one set of records: the public research files in the code, and what the Founder has added, changed or hidden.
 * The Founder’s part lives in collections that browsers cannot read. Who may see what is decided here, for every request.
 */
export const TEXTS = "khoji_one_texts";
const BOX = "khoji_one", ADDED = "khoji_one_added", LOG = "khoji_one_log";
const db = () => { const { db: d, error } = getSafeAdminDb(); if (!d) throw new Error(error ?? "The database is not available."); return d; };
export { isFounder, Refused };
type Settings = { open: boolean; rev: number };
export async function readOne(): Promise<Settings> { try { const s = await db().collection(BOX).doc("settings").get(), d = (s.exists ? s.data() : {}) as Partial<Settings>; return { open: d.open === true, rev: Number(d.rev) || 0 }; } catch { return { open: false, rev: 0 }; } }
/** Is the new Khoji there for this person? Until the Founder opens it, only the Founder. */
export async function mayOpen(founder: boolean): Promise<boolean> { return founder || (await readOne()).open; }

type Added = { node: Node; text?: string; source?: string; facts?: [string, string][]; open?: boolean };
let kept: { rev: number; changes: Changes; own: Map<string, string> } | null = null;
async function readChanges(): Promise<{ rev: number; changes: Changes; own: Map<string, string> }> {
  // Read here without the fallback of readOne: if the settings cannot be read, nothing is shown, so a hidden record can never come back by mistake.
  const now = await db().collection(BOX).doc("settings").get(), rev = Number((now.exists ? (now.data() as Partial<Settings>) : {}).rev) || 0; if (kept?.rev === rev) return kept;
  const [c, a] = await Promise.all([db().collection(BOX).doc("changes").get(), rev ? db().collection(ADDED).get() : null]), d = (c.exists ? c.data() : {}) as { json?: string };
  const base = d.json ? (JSON.parse(d.json) as Changes) : {};
  const own = new Map((await Promise.all(Object.entries(base.texts ?? {}).map(async ([id, v]) => { const t = await db().collection(TEXTS).doc(v).get(); return [id, t.exists ? String((t.data() as { text: string }).text) : ""] as const; }))).filter(([, t]) => t));
  return (kept = { rev, own, changes: { ...base, added: a?.docs.map((x) => JSON.parse(String((x.data() as { json: string }).json)) as Added) ?? [] } });
}
export type Built = { key: string; input: Input; net: ReturnType<typeof buildNetwork> };
const cache = new Map<boolean, Built>();
export function forgetOne() { cache.clear(); kept = null; }
export async function built(founder: boolean): Promise<Built> {
  const [{ rev, changes, own }, { key, list }] = await Promise.all([readChanges(), everyRecord()]), id = `${rev}-${key}`, old = cache.get(founder); if (old?.key === id) return old;
  const input: Input = { data: readPublicKhoji().data, entries: list, debates: edition()?.debates, changes, founder, own }, net = buildNetwork(input); net.rev = createHash("sha256").update(id).digest("hex").slice(0, 10);
  const next = { key: id, input, net }; cache.set(founder, next); return next;
}
export async function network(founder: boolean): Promise<Network> { const { origin: _o, ...net } = (await built(founder)).net; return net; }
export async function detail(founder: boolean, id: string): Promise<Detail | null> { const b = await built(founder), d = detailOf(b.input, b.net, id), own = d && b.input.own?.get(d.node.id); return own ? { ...d, text: own, told: true } : d; }
type Parts = [id: string, parts: [text: string, folded: string][]][];
const read = new WeakMap<Built, Parts>();
/** The paragraphs of every chapter this person may read, made ready for searching once. */
function paragraphs(b: Built): Parts {
  let r = read.get(b); if (r) return r; const there = new Set(b.net.nodes.map((n) => n.id));
  const texts: [string, string][] = [...b.input.data.documents.map((d): [string, string] => [`doc-${d.slug}`, b.input.own?.get(`doc-${d.slug}`) ?? d.fullMarkdown]), ...b.input.entries.filter((s) => s.e.kind === "chapter").map((s): [string, string] => [s.e.id, s.e.text ?? ""])];
  r = texts.filter(([id]) => there.has(id)).map(([id, text]) => [id, text.split(/\n+/).filter((p) => p.length >= 40 && !/^\s*(#|\||>|- .*https?:)/.test(p)).map((p): [string, string] => [p, ` ${fold(p)} `])]);
  read.set(b, r); return r;
}
/** Words inside the chapters. Only a short piece around the words is given back. */
export async function inChapters(founder: boolean, q: string): Promise<{ id: string; say: string }[]> {
  const b = await built(founder), want = mainWords(q).slice(0, 6); if (!want.length || want.join("").length < 3) return [];
  const out: { id: string; say: string; n: number }[] = [];
  for (const [id, parts] of paragraphs(b)) {
    let best = "", n = 0; for (const [p, f] of parts) if (want.every((w) => f.includes(` ${w}`))) { n += 1; if (!best) best = p; }
    if (n) { const clean = best.replace(/[*_`#>]/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").trim(), first = clean.toLowerCase().search(new RegExp(q.trim().split(/\s+/)[0].replace(/[^\p{L}\p{N}]/gu, "").toLowerCase() || "$^", "u")), from = Math.max(0, first - 60); out.push({ id, n, say: `${from ? "…" : ""}${clean.slice(from, from + 170).trim()}${clean.length > from + 170 ? "…" : ""}` }); }
  }
  return out.sort((a, c) => c.n - a.n).slice(0, 12).map(({ id, say }) => ({ id, say }));
}

/** What the chapters themselves say about one event, word for word. Only chapters that the research ties to it are read. */
export async function tells(founder: boolean, id0: string): Promise<{ id: string; text: string; /** From the plain telling at the start of a chapter. */ story?: true }[] | null> {
  const b = await built(founder), id = b.net.was[id0] ?? id0, n = b.net.nodes.find((x) => x.id === id); if (!n || ["guru", "topic", "chapter", "work", "gurbani"].includes(n.kind)) return null;
  const tied = new Map<string, boolean>(); for (const e of b.net.edges) { const o = e.a === id ? e.b : e.b === id ? e.a : null; if (o && ["discusses", "mentions", "related"].includes(e.t)) tied.set(o, Boolean(e.auto) && (tied.get(o) ?? true)); }
  const all = paragraphs(b), size = all.reduce((k, [, l]) => k + l.length, 0), has = (w: string) => all.reduce((k, [, l]) => k + l.filter(([, f]) => f.includes(` ${w}`)).length, 0);
  // A word counts for more the fewer paragraphs have it, so “Timur” decides and “Punjab” hardly does.
  const own = new Set(mainWords(n.label)), want = [...new Set([...own, ...mainWords(`${(n.alt ?? []).filter((x) => x.length > 24).join(" ")} ${n.sum ?? ""}`)])].filter((w) => w.length > 3 && !/^\d+$/.test(w)).slice(0, 24).map((w) => { const k = has(w); return { w, v: k ? Math.log(size / k) * (own.has(w) ? 1 : 0.45) : 0, own: own.has(w) }; }).filter((x) => x.v > 1.2), years = n.y0 === undefined ? [] : [String(n.y0), ...(n.y1 !== undefined && n.y1 !== n.y0 ? [String(n.y1)] : [])];
  // The plain telling of a chapter is kept apart: it opens the page, and the research stands under it.
  const plainly = new Map(b.input.entries.filter((s) => s.e.kind === "chapter" && tied.has(s.e.id)).map((s) => [s.e.id, new Set((split(s.e.text ?? "").levels[1] ?? "").split(/\n+/).map((x) => x.trim()))]));
  // A telling that begins with this event, or that stands in the event’s own chapter, comes before one that only passes it.
  const opens = (c: string, p: string, f: string) => { const first = p.slice(0, 160), at = Math.min(...want.filter((x) => x.own).map((x) => { const i = f.indexOf(` ${x.w}`); return i < 0 ? 999 : i; })); return (years.some((y) => first.includes(y)) ? 5 : 0) + (at < 90 ? 4 : 0) + ((b.net.origin.get(id) ?? [id]).some((i) => i.startsWith(`${c}-`)) ? 3 : 0); };
  const best = (c: string, parts: [string, string][], story: boolean) => { let words = "", top = 0; for (const [p, f] of parts) { if (Boolean(plainly.get(c)?.has(p.trim())) !== story) continue; if (/[\u0A00-\u0A7F]/.test(p) || p.length < 90 || p.length > 2600) continue; const hit = want.filter((x) => f.includes(` ${x.w}`)); if (!hit.some((x) => x.own)) continue; const year = years.some((y) => p.includes(y)), v = hit.reduce((k, x) => k + (story && !x.own ? x.v / 4 : x.v), 0) + (year ? 4 : 0) + Math.min(1.5, p.length / 500) + (story ? opens(c, p, f) : 0); if (hit.length < 2 && !year) continue; if (v > top) { top = v; words = p; } } return { words: words.trim(), top }; };
  type Out = { id: string; text: string; v: number }; const out: Out[] = [], told: Out[] = []; for (const [c, parts] of all) { if (!tied.has(c)) continue; for (const story of [false, true]) { const { words, top } = best(c, parts, story); if (words && top > 7) (story ? told : out).push({ id: c, text: words, v: top - (tied.get(c) ? 2 : 0) }); } }
  const kept: typeof out = []; for (const o of out.sort((x, y) => y.v - x.v)) if (kept.length < 3 && o.v > out[0].v * 0.5 && !kept.some((k) => k.text === o.text)) kept.push(o);
  const first = told.sort((x, y) => y.v - x.v)[0]; return [...(first ? [{ id: first.id, text: first.text, story: true as const }] : []), ...kept.map(({ id: c, text }) => ({ id: c, text }))];
}

/* The Founder’s desk. Every step checks again who is asking, writes down what was there before, and can be undone. */
const only = (founder: boolean) => { if (!founder) throw new Refused("Only the Founder can do this."); };
export type Step =
  | { do: "open"; to: boolean } | { do: "edit"; id: string; set: Patch } | { do: "hide"; id: string; to: boolean } | { do: "publish"; id: string; to: boolean }
  | { do: "add"; node: Partial<Node>; text?: string; source?: string } | { do: "link"; a: string; b: string; t: LinkType; say?: string; ev?: Ev[]; src?: string } | { do: "unlink"; key: string } | { do: "relink"; key: string }
  | { do: "merge"; keep: string; gone: string } | { do: "apart"; a: string; b: string } | { do: "import"; records: unknown } | { do: "undo"; log: string }
  | { do: "place"; id: string; use: boolean } | { do: "release"; ids: string[]; to: boolean };
export type Kept = Changes & { apart?: [string, string][]; /** Suggested positions the Founder has answered. */ placed?: Record<string, "yes" | "no"> };
const clip = (s: unknown, n: number) => (typeof s === "string" ? s.replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, n) : "");
const evOf = (x: unknown): Ev[] | undefined => { const l = Array.isArray(x) ? x.filter((e): e is Ev => typeof e === "string" && e in EVIDENCE) : []; return l.length ? [...new Set(l)] : undefined; };
const num = (x: unknown, lo: number, hi: number): number | undefined => { const n = typeof x === "string" && x.trim() ? Number(x) : x; if (n === undefined || n === null || n === "") return undefined; if (typeof n !== "number" || !Number.isFinite(n) || n < lo || n > hi) throw new Refused(`${String(x)} is not possible here.`); return n; };
function cleanPatch(set: Patch): Patch {
  const out: Patch = {}; for (const [k, n] of [["label", 200], ["pa", 200], ["sum", 1200], ["date", 120], ["prec", 60], ["text", 60_000], ["source", 600], ["about", 900]] as const) if (typeof set[k] === "string") out[k] = clip(set[k], n);
  if (out.label === "") throw new Refused("A record needs a name."); for (const [k, lo, hi] of [["y0", -3000, 2100], ["y1", -3000, 2100], ["lat", -90, 90], ["lon", -180, 180]] as const) if (k in set) out[k] = set[k] === null ? null : num(set[k], lo, hi) ?? null;
  if (out.y0 != null && out.y1 != null && out.y1 < out.y0) throw new Refused("The second year is before the first."); if ((out.lat == null) !== (out.lon == null) && ("lat" in set || "lon" in set)) throw new Refused("A position needs both numbers."); if (set.ev) out.ev = evOf(set.ev); return out;
}
function cleanNode(n: Partial<Node>, id: string): Node {
  const label = clip(n.label, 200); if (!label) throw new Refused("A record needs a name."); if (!n.kind || !KINDS.includes(n.kind) || n.kind === "topic") throw new Refused(`${label}: choose what kind of record it is.`);
  const p = cleanPatch({ label, ...(n.sum ? { sum: n.sum } : {}), ...(n.date ? { date: n.date } : {}), ...(n.pa ? { pa: n.pa } : {}), ...(n.prec ? { prec: n.prec } : {}), ...(n.y0 !== undefined ? { y0: n.y0 } : {}), ...(n.y1 !== undefined ? { y1: n.y1 } : {}), ...(n.lat !== undefined || n.lon !== undefined ? { lat: n.lat, lon: n.lon } : {}) });
  const node = Object.fromEntries(Object.entries({ id, kind: n.kind, ...p }).filter(([, v]) => v !== null && v !== undefined && v !== "")) as unknown as Node, ev = evOf(n.ev), g = (Array.isArray(n.g) ? n.g : []).map((x) => guruBySlug(String(x))?.id).filter((x): x is string => Boolean(x)), alt = (Array.isArray(n.alt) ? n.alt : []).map((x) => clip(x, 120)).filter(Boolean).slice(0, 20);
  const tr = (Array.isArray(n.tr) ? n.tr : []).filter((t) => TRACKS.some((x) => x.id === t)); if (tr.length) node.tr = [...new Set(tr)]; if (n.con && n.con in CON_NAME) node.con = n.con as Con; if (n.ms === true && n.kind === "work") node.ms = true;
  if (ev) node.ev = ev; if (g.length) node.g = g; if (alt.length) node.alt = alt; return node;
}
const MAX = 900_000;
export async function write(say: string, change: (k: Kept) => void | Promise<void>, extra?: { add?: Added[]; before?: { id: string; json: string | null }[] }): Promise<void> {
  const box = db().collection(BOX), at = new Date().toISOString(), log = db().collection(LOG).doc(`${at.replace(/[^0-9]/g, "")}-${createHash("sha256").update(say + at).digest("hex").slice(0, 6)}`);
  await db().runTransaction(async (tx) => {
    const [s, c] = [await tx.get(box.doc("settings")), await tx.get(box.doc("changes"))], before = String((c.data() as { json?: string } | undefined)?.json ?? "{}"), next = JSON.parse(before) as Kept; await change(next);
    const json = JSON.stringify(next); if (json.length > MAX) throw new Refused("The desk is full. Ask for the changes to be moved into the research file.");
    tx.set(log, { at, say, before, added: (extra?.before ?? []).map((b) => ({ id: b.id, json: b.json })) }); tx.set(box.doc("changes"), { json, changedAt: at }); for (const a of extra?.add ?? []) tx.set(db().collection(ADDED).doc(a.node.id), { json: JSON.stringify(a), changedAt: at });
    tx.set(box.doc("settings"), { rev: (Number((s.data() as Settings | undefined)?.rev) || 0) + 1 }, { merge: true });
  }); forgetOne();
}
const addedOf = async (id: string) => { const s = await db().collection(ADDED).doc(id).get(); return s.exists ? String((s.data() as { json: string }).json) : null; };

export async function step(founder: boolean, s: Step): Promise<{ say: string; id?: string }> {
  only(founder); const { net } = await built(true), here = (i: string) => { const n = net.nodes.find((x) => x.id === (net.was[i] ?? i)); if (!n) throw new Refused("That record is not here."); return n; };
  switch (s.do) {
    case "open": { if (typeof s.to !== "boolean") throw new Refused("Nothing was chosen."); await write(s.to ? "Opened the new Khoji to everyone" : "Made the new Khoji private again", () => {}); await db().collection(BOX).doc("settings").set({ open: s.to }, { merge: true }); return { say: s.to ? "The new Khoji is open to everyone." : "Only you can see the new Khoji now." }; }
    case "edit": { const n = here(s.id), set = cleanPatch(s.set ?? {}); if (n.kind === "gurbani" && (set.text !== undefined || set.label !== undefined || set.pa !== undefined)) throw new Refused("Gurbani cannot be changed here."); if (!Object.keys(set).length) throw new Refused("Nothing was changed."); await write(`Changed ${n.label}`, (k) => { (k.patch ??= {})[n.id] = { ...k.patch[n.id], ...set }; }); return { say: "Saved.", id: n.id }; }
    case "hide": { const n = here(s.id); if (n.kind === "topic") throw new Refused("A topic follows its records. Hide the records instead."); const all = net.origin.get(n.id) ?? [n.id]; const inGurus = (await everyRecord()).list.filter((x) => all.includes(x.e.id));
      // The Guru pages follow the same choice, so a hidden record is hidden everywhere.
      for (const g of new Set(inGurus.map((x) => x.e.guru))) await move(true, { guru: g, ids: inGurus.filter((x) => x.e.guru === g).map((x) => x.e.id), hide: s.to });
      await write(`${s.to ? "Hid" : "Showed"} ${n.label}`, (k) => { const h = new Set(k.hidden ?? []); for (const i of all) if (s.to) h.add(i); else h.delete(i); k.hidden = [...h]; }); return { say: s.to ? "Visitors cannot see it now." : "Visitors can see it again." }; }
    case "publish": { const n = here(s.id), mine = (await everyRecord()).list.filter((x) => (net.origin.get(n.id) ?? []).includes(x.e.id)); if (mine.length) { let done = 0; for (const x of mine) done += (await move(true, { guru: x.e.guru, ...(x.e.kind === "chapter" ? { chapter: x.e.id } : { ids: [x.e.id] }), to: s.to ? "published" : "review", ...(s.to ? { override: true } : {}) })).done; forgetOne(); return { say: s.to ? `Public now, marked as a draft (${done} records).` : `Private again (${done} records).` }; }
      const json = await addedOf(n.id); if (!json) throw new Refused("This record is part of the published research. You can hide it instead."); const a = JSON.parse(json) as Added; await write(`${s.to ? "Published" : "Took back"} ${a.node.label}`, () => {}, { add: [{ ...a, open: s.to }], before: [{ id: n.id, json }] }); return { say: s.to ? "It is public now, marked as a draft." : "It is private again." }; }
    case "add": { const id = `own-${createHash("sha256").update(JSON.stringify(s.node) + Date.now()).digest("hex").slice(0, 10)}`, node = cleanNode(s.node, id), text = clip(s.text, 200_000), source = clip(s.source, 600); await write(`Added ${node.label}`, () => {}, { add: [{ node, ...(text ? { text } : {}), ...(source ? { source } : {}) }], before: [{ id, json: null }] }); return { say: "Added. Only you can see it until you publish it.", id }; }
    case "link": { const a = here(s.a), b = here(s.b); if (a.id === b.id) throw new Refused("A record cannot be linked with itself."); if (!(s.t in LINKS) || ["part", "in"].includes(s.t)) throw new Refused("Choose how they are linked."); const src = clip(s.src, 400); if (!src) throw new Refused("Write the source of this link first."); const ev = evOf(s.ev), say = clip(s.say, 80), e: Edge & { id: string } = { id: `link-${Date.now().toString(36)}`, a: a.id, b: b.id, t: s.t, src, ...(say ? { say } : {}), ...(ev ? { ev } : {}), ...(ev?.includes("E7") ? { dis: true as const } : {}) }; await write(`Linked ${a.label} and ${b.label}`, (k) => { k.links = [...(k.links ?? []).filter((l) => linkKey(l) !== linkKey(e)), e]; k.cut = (k.cut ?? []).filter((c) => c !== linkKey(e)); }); return { say: "Linked." }; }
    case "unlink": case "relink": { const key = clip(s.key, 300), on = s.do === "relink"; if (!on && !net.edges.some((e) => linkKey(e) === key)) throw new Refused("That link is not here."); await write(on ? "Put a link back" : "Took a link away", (k) => { const c = new Set(k.cut ?? []); if (on) c.delete(key); else c.add(key); k.cut = [...c]; }); return { say: on ? "The link is back." : "The link is off. You can undo this." }; }
    case "merge": { const a = here(s.keep), b = here(s.gone); if (a.id === b.id) throw new Refused("They are already one record."); if (a.kind !== b.kind) throw new Refused("They are different kinds of record."); await write(`Joined ${b.label} with ${a.label}`, (k) => { k.merges = [...(k.merges ?? []), [a.id, b.id]]; }); return { say: "They are one record now. Both keep their own words and numbers." }; }
    case "apart": { const a = here(s.a), b = here(s.b); await write(`Kept ${a.label} and ${b.label} apart`, (k) => { k.apart = [...(k.apart ?? []), [a.id, b.id]]; }); return { say: "They stay apart." }; }
    case "place": { const n = here(s.id), p = (await readPack()).places.find((x) => (net.was[x.id] ?? x.id) === n.id); if (!p) throw new Refused("There is no suggestion for this place."); if (s.use && (p.what !== "point" || p.lat === undefined || p.lon === undefined)) throw new Refused("This place has no single position.");
      const set = s.use ? cleanPatch({ lat: p.lat, lon: p.lon, prec: "approximate", about: [p.today && `Today: ${p.today}`, p.then && `In the years of the research: ${p.then}`, "The marker shows the place, not proof of a visit."].filter(Boolean).join(" "), ...(p.source ? { source: p.source } : {}) }) : {};
      await write(`${s.use ? "Used" : "Set aside"} the suggested position of ${n.label}`, (k) => { k.placed = { ...k.placed, [n.id]: s.use ? "yes" : "no" }; if (s.use) (k.patch ??= {})[n.id] = { ...k.patch[n.id], ...set }; }); return { say: s.use ? "The place is on the map now." : "It stays off the map.", id: n.id }; }
    case "release": { const ids = Array.isArray(s.ids) ? [...new Set(s.ids.map((i) => clip(i, 80)))].slice(0, 200) : [], got = (await Promise.all(ids.map(async (id) => ({ id, json: await addedOf(id) })))).filter((x): x is { id: string; json: string } => Boolean(x.json)); if (!got.length) throw new Refused("Choose the records first.");
      await write(`${s.to ? "Published" : "Took back"} ${got.length} records`, () => {}, { add: got.map((x) => ({ ...(JSON.parse(x.json) as Added), open: s.to === true })), before: got }); return { say: s.to ? `${got.length} records are public now, marked as drafts.` : `${got.length} records are private again.` }; }
    case "import": return bring(s.records);
    case "undo": { const ref = await db().collection(LOG).doc(clip(s.log, 80)).get(); if (!ref.exists) throw new Refused("That step is not in the history."); const l = ref.data() as { say: string; before: string; added: { id: string; json: string | null }[] }, now = await Promise.all(l.added.map(async (a) => ({ id: a.id, json: await addedOf(a.id) })));
      await write(`Went back to before: ${l.say}`, (k) => { for (const x of Object.keys(k)) delete (k as Record<string, unknown>)[x]; Object.assign(k, JSON.parse(l.before)); }, { before: now, add: l.added.filter((a) => a.json).map((a) => JSON.parse(a.json!) as Added) });
      // A record that did not exist then becomes private and hidden. It is never deleted.
      const born = l.added.filter((a) => !a.json).map((a) => a.id); if (born.length) await write("Set aside a record that was added later", (k) => { k.hidden = [...new Set([...(k.hidden ?? []), ...born])]; }); return { say: "Done. Everything on the desk is as it was before that step." }; }
    default: throw new Refused("That is not a step.");
  }
}
const PACK = "suggestions";
/** Recommendations wait here. They are never part of what visitors are sent. */
async function readPack(): Promise<Pack> { const d = await db().collection(BOX).doc(PACK).get(), p = (d.exists ? JSON.parse(String((d.data() as { json: string }).json)) : {}) as Partial<Pack>; return { advice: p.advice ?? [], places: p.places ?? [], open: p.open ?? [] }; }
const SURE = ["high", "medium", "low"] as const, sureOf = (x: unknown) => SURE.find((s) => s === x) ?? "low";
function cleanPack(x: unknown): Pack {
  const p = (x ?? {}) as Record<string, unknown>, rows = (k: string) => (Array.isArray(p[k]) ? (p[k] as Record<string, unknown>[]) : []).slice(0, 400);
  return {
    advice: rows("advice").map((r): Advice => ({ a: clip(r.a, 120), b: clip(r.b, 120), say: r.say === "same" ? "same" : "different", sure: sureOf(r.sure), why: clip(r.why, 1500) })).filter((r) => r.a && r.b && r.why),
    places: rows("places").map((r): PlaceAdvice => { const lat = num(r.lat, -90, 90), lon = num(r.lon, -180, 180), point = r.what === "point" && lat !== undefined && lon !== undefined; return { id: clip(r.id, 120), what: point ? "point" : r.what === "region" ? "region" : "open", ...(point ? { lat, lon } : {}), ...(clip(r.today, 400) ? { today: clip(r.today, 400) } : {}), ...(clip(r.then, 400) ? { then: clip(r.then, 400) } : {}), sure: sureOf(r.sure), why: clip(r.why, 1500), ...(clip(r.source, 600) ? { source: clip(r.source, 600) } : {}) }; }).filter((r) => r.id && r.why),
    open: rows("open").map((r): OpenQuestion => ({ what: clip(r.what, 300), why: clip(r.why, 1200), ...(clip(r.next, 600) ? { next: clip(r.next, 600) } : {}), ...(clip(r.part, 80) ? { part: clip(r.part, 80) } : {}) })).filter((r) => r.what),
  };
}
/** Research from any assistant comes in as private records. Nothing is published, joined or believed by itself. */
async function bring(x: unknown): Promise<{ say: string }> {
  const list = Array.isArray(x) ? x : Array.isArray((x as { records?: unknown[] })?.records) ? (x as { records: unknown[] }).records : [], pack = Array.isArray(x) ? cleanPack(null) : cleanPack(x), tips = pack.advice.length + pack.places.length + pack.open.length;
  if (tips) { const had = await readPack(), pair = (r: Advice) => [r.a, r.b].sort().join("|"), join = <T,>(old: T[], now: T[], key: (t: T) => string) => { const m = new Map(old.map((o) => [key(o), o])); for (const t of now) m.set(key(t), t); return [...m.values()]; }; const json = JSON.stringify({ advice: join(had.advice, pack.advice, pair), places: join(had.places, pack.places, (r) => r.id), open: join(had.open, pack.open, (r) => r.what) }); if (json.length > MAX) throw new Refused("There are too many suggestions for one desk."); await db().collection(BOX).doc(PACK).set({ json, changedAt: new Date().toISOString() }); if (!list.length) return { say: `${tips} suggestions came in. Only you can see them.` }; }
  if (!list.length) throw new Refused("There are no records in this file. It should be a list, and each record needs a “label” and a “kind”."); if (list.length > 400) throw new Refused("Please bring in at most 400 records at a time.");
  const { net } = await built(true), taken = new Set([...net.nodes.map((n) => n.id), ...Object.keys(net.was)]), add: Added[] = [], links: (Edge & { id: string })[] = [], names = new Map<string, string>(); let twice = 0;
  for (const r0 of list) {
    const r = r0 as Partial<Node> & { text?: string; source?: string; facts?: unknown; links?: { to?: string; type?: string; source?: string; say?: string }[] }, label = clip(r?.label, 200), id = `in-${createHash("sha256").update(JSON.stringify([r?.kind, label, r?.date ?? "", clip(r?.text, 4000)])).digest("hex").slice(0, 12)}`; if (taken.has(id)) { twice += 1; continue; } taken.add(id);
    const node = cleanNode({ ...r, label }, id); if (node.kind === "gurbani") throw new Refused(`${label}: Gurbani cannot be brought in this way. It has to be checked against the text first.`); if (node.kind === "guru") throw new Refused(`${label}: a Guru is added by hand.`);
    add.push({ node, ...(clip(r.text, 200_000) ? { text: clip(r.text, 200_000) } : {}), ...(clip(r.source, 600) ? { source: clip(r.source, 600) } : {}), ...(Array.isArray(r.facts) ? { facts: (r.facts as unknown[]).filter((f): f is [string, string] => Array.isArray(f) && f.length === 2).slice(0, 12).map(([a, v]): [string, string] => [clip(a, 60), clip(v, 900)]).filter(([a, v]) => a && v) } : {}) }); names.set(fold(label), id);
  }
  list.forEach((r0) => { const r = r0 as { label?: string; links?: { to?: string; type?: string; source?: string; say?: string }[] }, a = names.get(fold(r.label ?? "")); if (!a) return; for (const l of Array.isArray(r.links) ? r.links.slice(0, 40) : []) { const to = clip(l?.to, 200), b = names.get(fold(to)) ?? net.was[to] ?? net.nodes.find((n) => n.id === to || fold(n.label) === fold(to))?.id, t = (l.type && l.type in LINKS && !["part", "in"].includes(l.type) ? l.type : "related") as LinkType; if (b && a !== b) links.push({ id: `link-${a}-${links.length}`, a, b, t, src: clip(l.source, 400) || "Brought in without a source", ...(clip(l.say, 80) ? { say: clip(l.say, 80) } : {}), auto: true }); } });
  for (let i = 0; i < add.length; i += 200) { const part = add.slice(i, i + 200); await write(`Brought in ${part.length} records`, (k) => { if (!i) k.links = [...(k.links ?? []), ...links]; }, { add: part, before: part.map((a) => ({ id: a.node.id, json: null })) }); }
  return { say: `${add.length} new records came in as private drafts${tips ? `, with ${tips} suggestions` : ""}${twice ? `; ${twice} were already here` : ""}. They are under “Waiting for you”.` };
}

/** What waits for the Founder’s answer. */
export async function waiting(founder: boolean): Promise<{ places: (PlaceAdvice & { label: string; done?: "yes" | "no" })[]; open: OpenQuestion[] }> { only(founder); const [{ net }, { changes }, p] = await Promise.all([built(true), readChanges(), readPack()]), done = (changes as Kept).placed ?? {}; return { open: p.open, places: p.places.flatMap((x) => { const id = net.was[x.id] ?? x.id, n = net.nodes.find((m) => m.id === id); return n ? [{ ...x, id, label: n.label, ...(done[id] ? { done: done[id] } : {}) }] : []; }) }; }
export type Pair = { a: Node; b: Node; why: string; tip?: Pick<Advice, "say" | "sure" | "why"> };
/** Records that may be the same, or may belong together. These are questions for the Founder, never decisions. */
export async function proposals(founder: boolean): Promise<Pair[]> {
  only(founder); const { net } = await built(true), { changes } = await readChanges(), no = new Set([...APART, ...((changes as Kept).apart ?? [])].map(([a, b]) => [net.was[a] ?? a, net.was[b] ?? b].sort().join("|"))), out: (Pair & { n: number })[] = [], list = net.nodes.filter((n) => ["person", "place", "event", "sakhi", "work", "teaching", "community", "power"].includes(n.kind)), bare = (s: string) => mainWords(s.replace(/\([^)]*\)/g, ""));
  const /* A new record that already says how it belongs to another one is no question. */ tied = new Set((changes.links ?? []).map((l) => [net.was[l.a] ?? l.a, net.was[l.b] ?? l.b].sort().join("|"))), keys = list.map((n) => [n.label, ...(n.alt ?? [])].map(bare).filter((k) => k.length));
  for (let i = 0; i < list.length; i += 1) for (let j = i + 1; j < list.length; j += 1) {
    const a = list[i], b = list[j]; if (a.kind !== b.kind || no.has([a.id, b.id].sort().join("|")) || tied.has([a.id, b.id].sort().join("|"))) continue;
    if (a.kind === "event" && (a.y0 === undefined || b.y0 === undefined || Math.abs(a.y0 - b.y0) > 1)) continue;
    let n = 0; for (const x of keys[i]) for (const y of keys[j]) { const both = x.filter((w) => y.includes(w)).length; if (both === x.length && both === y.length) n = Math.max(n, 3); else if ((both === x.length || both === y.length) && both > 0 && !(both === 1 && Math.max(x.length, y.length) > 3 && a.kind !== "person")) n = Math.max(n, both >= 2 ? 2 : 1); }
    const close = a.lat !== undefined && b.lat !== undefined ? Math.hypot((a.lat - b.lat) * 111, (a.lon! - b.lon!) * 95) : null; if (!n || (close !== null && close > 25)) continue; if (a.kind === "event" && n < 2) continue;
    out.push({ a, b, n: n + (close !== null && close < 1 ? 1 : 0), why: n === 3 ? "One of their names is the same." : close !== null && close < 3 ? "Their names are alike and they are in the same spot." : "Their names are alike." });
  }
  const tips = new Map((await readPack()).advice.map((t) => [[net.was[t.a] ?? t.a, net.was[t.b] ?? t.b].sort().join("|"), t]));
  return out.sort((x, y) => y.n - x.n).slice(0, 80).map(({ n: _n, ...p }) => { const t = tips.get([p.a.id, p.b.id].sort().join("|")); return t ? { ...p, tip: { say: t.say, sure: t.sure, why: t.why } } : p; });
}
export async function history(founder: boolean): Promise<{ id: string; at: string; say: string }[]> { only(founder); const s = await db().collection(LOG).orderBy("at", "desc").limit(60).get(); return s.docs.map((d) => { const x = d.data() as { at: string; say: string }; return { id: d.id, at: x.at, say: x.say }; }); }
