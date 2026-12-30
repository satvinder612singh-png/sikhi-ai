import "server-only";

import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import type { Firestore } from "firebase-admin/firestore";
import { network } from "@/lib/khoji-one/store";
import { nameFinder } from "@/lib/khoji-one/reading";
import { fold, words, yearsIn } from "@/lib/khoji-one/text";
import type { Network, Node } from "@/lib/khoji-one/types";
import { dropBytes, getBytes, listItems, liveRef, pack, putBytes, readContent, readLive, shardOf } from "./store";
import type { Content, Item, WebPage } from "./types";

/**
 * The words of the whole desk, in 64 small parts. When a record changes only its own part is written again.
 * A search reads the parts one after another, so the server never holds all the research at once.
 */
type Row = [id: string, sha: string, text: string, folded: string];
const nameOf = (n: number, sum: string) => `index-${n}-${sum}`, MOST = 400_000;
const plain = (c: Content) => [c.text, ...(c.facts ?? []).map((f) => f.join(": ")), c.data === undefined ? "" : JSON.stringify(c.data)].join("\n").slice(0, MOST);
const readPart = async (db: Firestore, n: number, sum?: string): Promise<Row[]> => { const b = sum ? await getBytes(db, nameOf(n, sum)) : null; return b ? (JSON.parse(gunzipSync(b).toString("utf8")) as Row[]) : []; };

/** Brings a few parts up to date. Returns how many are left. */
export async function tidy(db: Firestore, most = 6): Promise<number> {
  const { live, items } = await listItems(db), todo = live.dirty.slice(0, most); if (!todo.length) return 0; const done: [number, string, string | undefined][] = [];
  for (const n of todo) {
    const mine = items.filter((i) => shardOf(i.id) === n), old = new Map((await readPart(db, n, live.shards[n])).map((r) => [`${r[0]} ${r[1]}`, r])), rows: Row[] = [];
    for (let k = 0; k < mine.length; k += 8) rows.push(...await Promise.all(mine.slice(k, k + 8).map(async (i): Promise<Row> => { const had = old.get(`${i.id} ${i.sha}`); if (had) return had; const t = plain(await readContent(db, i.sha)); return [i.id, i.sha, t, ` ${fold(t)} `]; })));
    const data = pack(JSON.stringify(rows)), sum = createHash("sha256").update(data).digest("hex").slice(0, 16); await putBytes(db, nameOf(n, sum), data); done.push([n, sum, live.shards[n]]);
  }
  const left = await db.runTransaction(async (tx) => { const now = await readLive(db, { get: (r) => tx.get(r) }); if (now.v !== live.v) return now.dirty.length; const dirty = now.dirty.filter((n) => !todo.includes(n)); tx.set(liveRef(db), { dirty, shards: { ...now.shards, ...Object.fromEntries(done.map(([n, sum]) => [n, sum])) } }, { merge: true }); return dirty.length; });
  for (const [n, sum, was] of done) if (was && was !== sum) await dropBytes(db, nameOf(n, was)).catch(() => {}); return left;
}

export type Hit = { id: string; score: number; say?: string; n?: number };
export type Found = { hits: Hit[]; total: number; also: string[]; site: WebPage[] };
const bare = (s: string) => s.replace(/\s*[([].*$/, "").trim();
const page = (n: Node): WebPage => ({ id: n.id, t: n.label, kind: n.kind, g: n.g ?? (n.kind === "guru" ? [n.id] : []), ...(n.priv || n.hid ? { priv: true as const } : {}) });
/** Everything that Khoji has, in short, for the lists on the desk. */
export async function sitePages(): Promise<WebPage[]> { return (await network(true)).nodes.filter((n) => n.kind !== "topic").map(page); }

/** The words around a match, cut from the text itself: from a real sentence when there is one, and from a title or a table otherwise. */
function around(text: string, want: string[]): string {
  let at = -1, spare = -1, line = 0; for (const l of text.split("\n")) { const prose = l.length > 140 && !/^\s*[#|>*-]/.test(l); if (prose || spare < 0) for (const m of l.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu)) { const f = fold(m[0]); if (f && want.some((w) => f.startsWith(w))) { if (prose) at = line + m.index!; else spare = line + m.index!; break; } } if (at >= 0) break; line += l.length + 1; } if (at < 0) at = Math.max(0, spare);
  const from = Math.max(0, at - 70), s = text.slice(from, from + 230).replace(/\[\^?([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`#>|]+/g, " ").replace(/\s+/g, " ").trim(); return `${from ? "…" : ""}${s}${from + 230 < text.length ? "…" : ""}`;
}
export async function search(db: Firestore, q0: string): Promise<Found> {
  const q = q0.trim().slice(0, 200), exact = /^["“](.+)["”]$/.exec(q)?.[1] ?? null, want = words(exact ?? q); if (!want.length) return { hits: [], total: 0, also: [], site: [] };
  for (let i = 0; i < 8 && (await tidy(db)) > 0; i += 1);
  const { live, items } = await listItems(db), { nodes } = await network(true), key = fold(exact ?? q);
  // A person or place may have several names. When the search is one of them, the others are looked for as well.
  const same = exact ? [] : nodes.filter((n) => n.kind !== "chapter" && n.kind !== "topic" && [n.label, n.pa ?? "", ...(n.alt ?? [])].some((s) => s && fold(bare(s)) === key)).slice(0, 3), also = [...new Set(same.flatMap((n) => [n.label, ...(n.alt ?? [])]).map(bare))].filter((s) => s.length > 3 && s.length < 60 && fold(s) !== key).slice(0, 5);
  const others = also.map((s) => ` ${fold(s)} `).filter((s) => s.trim().length > 3), years = /^\D*\d{4}\D*$/.test(q) || /century/.test(q) ? yearsIn(q) : null, by = new Map(items.map((i) => [i.id, i])), hits = new Map<string, Hit>(), upper = q.toUpperCase();
  const up = (id: string, score: number, say?: string, n?: number) => { const h = hits.get(id); hits.set(id, { id, score: (h?.score ?? 0) + score, ...(say || h?.say ? { say: h?.say ?? say } : {}), ...(n || h?.n ? { n: (h?.n ?? 0) + (n ?? 0) } : {}) }); };
  for (const i of items) {
    if (i.id.toUpperCase() === upper || i.also?.some((a) => a.toUpperCase() === upper)) up(i.id, 1000); else if (upper.length > 3 && /\d/.test(upper) && i.id.toUpperCase().includes(upper)) up(i.id, 300);
    const t = ` ${fold(i.t)} `; if (exact ? t.includes(` ${key}`) : want.every((w) => t.includes(` ${w}`))) up(i.id, 120); const m = ` ${fold([i.src, i.by, i.sub, i.dir].filter(Boolean).join(" "))} `; if (m.length > 3 && want.every((w) => m.includes(` ${w}`))) up(i.id, 40);
    if (years && i.y && i.y[0] <= years[1] && i.y[1] >= years[0] && i.y[1] - i.y[0] <= 60) up(i.id, 15);
  }
  const parts = Object.entries(live.shards); for (let k = 0; k < parts.length; k += 4) for (const rows of await Promise.all(parts.slice(k, k + 4).map(([n, sum]) => readPart(db, Number(n), sum)))) for (const [id, sha, text, f] of rows) {
    if (by.get(id)?.sha !== sha) continue; const n = exact ? f.split(` ${key}`).length - 1 : want.every((w) => f.includes(` ${w}`)) ? Math.min(...want.map((w) => f.split(` ${w}`).length - 1)) : 0, near = !exact && want.length > 1 && f.includes(` ${want.join(" ")}`);
    if (exact && n && /[\u0A00-\u0A7F]/.test(exact) && !text.includes(exact)) continue; if (n) { up(id, 20 + Math.min(40, n * 4) + (near ? 40 : 0), around(text, near || exact ? [want[0]] : want), n); continue; }
    const o = others.filter((s) => f.includes(s)); if (o.length) up(id, 12, around(text, o[0].trim().split(" ")));
  }
  const site = nodes.filter((n) => n.kind !== "topic").map((n) => { const names = [n.label, n.pa ?? "", ...(n.alt ?? [])].filter(Boolean).map((s) => ` ${fold(s)} `), s = n.id.toUpperCase() === upper ? 9 : names.some((x) => x.trim() === key) ? 6 : names.some((x) => want.every((w) => x.includes(` ${w}`))) ? 3 : 0; return { n, s }; }).filter((x) => x.s).sort((a, b) => b.s - a.s).slice(0, 12).map((x) => page(x.n));
  const list = [...hits.values()].sort((a, b) => b.score - a.score || by.get(b.id)!.at.localeCompare(by.get(a.id)!.at)); return { hits: list.slice(0, 200), total: list.length, also, site };
}

export type Named = { id: string; t: string; kind: string; n: number; lat?: number; lon?: number; date?: string };
let finder: { rev: string; net: Network; find: ReturnType<typeof nameFinder> } | null = null;
/** People, places and events of the website that a text names. It only finds names. It does not say that they are connected. */
export async function namesIn(text: string, self: Item): Promise<Named[]> {
  const net = await network(true); if (finder?.net !== net && finder?.rev !== net.rev) finder = { rev: net.rev, net, find: nameFinder(net.nodes.filter((n) => ["guru", "person", "place", "event", "world", "work", "community", "power"].includes(n.kind))) };
  const n = new Map<string, number>(); for (const line of text.slice(0, MOST).split("\n")) for (const h of finder!.find(line)) n.set(h.id, (n.get(h.id) ?? 0) + 1); n.delete(self.id); if (self.kh) n.delete(self.kh);
  const by = new Map(net.nodes.map((x) => [x.id, x])); return [...n].flatMap(([id, k]) => { const x = by.get(id); return x ? [{ id, t: x.label, kind: x.kind, n: k, ...(x.lat !== undefined ? { lat: x.lat, lon: x.lon } : {}), ...(x.date || x.y0 !== undefined ? { date: x.date ?? String(x.y0) } : {}) }] : []; }).sort((a, b) => b.n - a.n).slice(0, 80);
}
