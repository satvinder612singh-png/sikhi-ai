import "server-only";

import { createHash } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import type { DocumentReference, Firestore, Transaction } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { Refused } from "@/lib/founder/access";
import { getFirebaseAdminApp } from "@/lib/firebase/admin";
import { everyRecord } from "@/lib/gurus/store";
import { keepsGurmukhi } from "@/lib/khoji-one/ease";
import { contentSha, countWords, ID, KINDS, safeState, sameWords, STATES, type Content, type Desk, type Fact, type Fate, type FileInfo, type Item, type Line, type Report, type State, type Told, type Version } from "./types";

/**
 * How the desk is kept:
 *  - words are kept under their own checksum (`research_bytes`), so the same words are only ever stored once and never overwritten;
 *  - `research_items/{id}` is the history of one record. Nothing is taken out of it;
 *  - one list says which version of every record counts now. `research_desk/live` points to that list, so an upload appears all at once or not at all;
 *  - original files are in private file storage, under `research-private/`.
 * The database and storage rules close every one of these places to browsers. Only these functions, behind the Founder check, can read them.
 */
const DESK = "research_desk", BYTES = "research_bytes", ITEMS = "research_items", DRAFTS = "research_drafts", UPLOADS = "research_imports", ANSWERS = "research_answers";
export const FILES = "research-private/files/", SAFE = "research-private/backup/";
const PART = 650_000, PAST = 30, MOST_TEXT = 12_000_000;
export const SHARDS = 64;
export const MOST_FILE = 25 * 1024 * 1024;
type Live = { v: number; sum: string; parts: number; at: string; past: { sum: string; parts: number }[]; dirty: number[]; shards: Record<string, string>; backup?: string; plans?: Record<string, number> };
type Past = { id: string; versions: (Version & { job?: string })[]; /** Texts from uploads that the Founder did not want. */ no?: string[] };
const NONE: Live = { v: 0, sum: "", parts: 0, at: "", past: [], dirty: [], shards: {} };

export const pack = (s: string) => gzipSync(Buffer.from(s, "utf8"), { level: 9 });
const open = (b: Buffer) => gunzipSync(b, { maxOutputLength: 120_000_000 }).toString("utf8");
const cut = (b: Buffer) => Array.from({ length: Math.max(1, Math.ceil(b.length / PART)) }, (_, i) => b.subarray(i * PART, (i + 1) * PART).toString("base64"));
const liveRef = (db: Firestore) => db.collection(DESK).doc("live"), bytes = (db: Firestore, name: string, i = 0) => db.collection(BYTES).doc(i ? `${name}_${i}` : name);
export const shardOf = (id: string) => parseInt(createHash("sha256").update(id).digest("hex").slice(0, 6), 16) % SHARDS;
export const bucket = () => { const set = (process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "").trim(), s = getStorage(getFirebaseAdminApp()); return set && !set.startsWith("REPLACE_WITH_") ? s.bucket(set) : s.bucket(); };

/** Writes something under a name that says what is in it. The first part is written last, so a half-written text is never taken for a whole one. */
export async function putBytes(db: Firestore, name: string, data: Buffer): Promise<void> {
  const parts = cut(data); for (let i = parts.length - 1; i >= 0; i -= 1) await bytes(db, name, i).set(i ? { d: parts[i] } : { d: parts[i], parts: parts.length, size: data.length });
}
export async function getBytes(db: Firestore, name: string): Promise<Buffer | null> {
  const first = await bytes(db, name).get(); if (!first.exists) return null; const d = first.data() as { d: string; parts: number };
  const rest = await Promise.all(Array.from({ length: d.parts - 1 }, (_, i) => bytes(db, name, i + 1).get())); if (rest.some((r) => !r.exists)) return null;
  return Buffer.concat([d.d, ...rest.map((r) => (r.data() as { d: string }).d)].map((x) => Buffer.from(x, "base64")));
}
async function dropBytes(db: Firestore, name: string) { const s = await bytes(db, name).get(); if (!s.exists) return; const n = (s.data() as { parts: number }).parts; for (let i = 0; i < n; i += 1) await bytes(db, name, i).delete(); }
/** Which of these texts are here already. Only the small part of each is asked for. */
async function present(db: Firestore, shas: string[]): Promise<Set<string>> {
  const out = new Set<string>(); for (let i = 0; i < shas.length; i += 300) { const l = shas.slice(i, i + 300); if (l.length) for (const s of await db.getAll(...l.map((x) => bytes(db, x)), { fieldMask: ["size"] })) if (s.exists) out.add(s.id); } return out;
}
export async function readContent(db: Firestore, sha: string): Promise<Content> { const b = await getBytes(db, sha); if (!b) throw new Refused("These words are not here. Bring the upload in again.", 404); return JSON.parse(open(b)) as Content; }
const keepContent = async (db: Firestore, sha: string, c: Content) => putBytes(db, sha, pack(JSON.stringify(c)));

type Get = { get: (r: DocumentReference) => Promise<FirebaseFirestore.DocumentSnapshot> };
const plainGet: Get = { get: (r) => r.get() };
async function readLive(db: Firestore, by: Get = plainGet): Promise<Live> { const s = await by.get(liveRef(db)); return s.exists ? { ...NONE, ...(s.data() as Partial<Live>) } : { ...NONE }; }
async function readList(db: Firestore, live: Live, by: Get = plainGet): Promise<Item[]> {
  if (!live.parts) return []; const l = await Promise.all(Array.from({ length: live.parts }, (_, i) => by.get(bytes(db, `list-${live.sum}`, i)))); if (l.some((s) => !s.exists)) throw new Error("The list of research is not complete.");
  return JSON.parse(open(Buffer.concat(l.map((s) => Buffer.from((s.data() as { d: string }).d, "base64"))))) as Item[];
}
/** Changes the list in one step. Two changes at the same moment are done one after the other, never one over the other. */
async function change<T>(db: Firestore, act: (items: Map<string, Item>, tx: Transaction, live: Live) => Promise<{ out: T; ids: string[]; write?: (tx: Transaction) => void }>): Promise<T> {
  let old: { sum: string; parts: number }[] = [];
  const out = await db.runTransaction(async (tx) => {
    const by = { get: (r: DocumentReference) => tx.get(r) }, live = await readLive(db, by), items = new Map((await readList(db, live, by)).map((i) => [i.id, i])), { out: o, ids, write } = await act(items, tx, live); old = [];
    if (ids.length) {
      const data = pack(JSON.stringify([...items.values()])), sum = createHash("sha256").update(data).digest("hex").slice(0, 24), parts = cut(data), past = [{ sum: live.sum, parts: live.parts }, ...live.past].filter((p) => p.sum && p.sum !== sum);
      parts.forEach((d, i) => tx.set(bytes(db, `list-${sum}`, i), i ? { d } : { d, parts: parts.length, size: data.length })); old = past.slice(PAST);
      tx.set(liveRef(db), { v: live.v + 1, sum, parts: parts.length, at: new Date().toISOString(), past: past.slice(0, PAST), dirty: [...new Set([...live.dirty, ...ids.map(shardOf)])] }, { merge: true });
    }
    write?.(tx); return o;
  });
  // Only old lists go. The words and the history of every record stay.
  for (const p of old) await dropBytes(db, `list-${p.sum}`).catch(() => {});
  return out;
}

export async function readDesk(db: Firestore): Promise<Desk> {
  const live = await readLive(db), [items, up] = await Promise.all([readList(db, live), db.collection(UPLOADS).select("id", "name", "at", "by", "state", "counts", "files").get()]);
  return { items, v: live.v, uploads: up.docs.map((d) => d.data() as Report).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40), backup: live.backup ?? null, plans: live.plans ?? {}, tidy: !live.dirty.length };
}
export async function listItems(db: Firestore): Promise<{ live: Live; items: Item[] }> { const live = await readLive(db); return { live, items: await readList(db, live) }; }
const itemOf = (m: Map<string, Item>, id: unknown) => { const i = m.get(String(id)); if (!i) throw new Refused("That record is not on your desk.", 404); return i; };
const pastOf = async (db: Firestore, id: string, by: Get = plainGet): Promise<Past> => { const s = await by.get(db.collection(ITEMS).doc(id)); return s.exists ? (s.data() as Past) : { id, versions: [] }; };
/** Versions of an upload that never finished do not count. */
const real = (p: Past, i: Item) => p.versions.filter((v) => v.n <= i.n);
const draftText = (s: FirebaseFirestore.DocumentSnapshot) => { if (!s.exists) return null; const d = s.data() as { d: string; t: string; base: number; at: string }; return { ...(JSON.parse(open(Buffer.from(d.d, "base64"))) as { text: string; facts?: Fact[] }), t: d.t, base: d.base, at: d.at }; };

export async function readItem(db: Firestore, id: string) {
  const { items } = await listItems(db);
  const /* A second number of the same text still leads to it. */ item = itemOf(new Map(items.flatMap((i): [string, Item][] => (i.id === id || i.also?.includes(id) ? [[id, i]] : []))), id), [content, past, draft] = await Promise.all([readContent(db, item.sha), pastOf(db, item.id), db.collection(DRAFTS).doc(item.id).get()]);
  return { item, content, versions: real(past, item).map(({ job: _j, ...v }) => v).reverse(), draft: draftText(draft) };
}

const clip = (s: unknown, n: number) => (typeof s === "string" ? s.replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, n) : "");
export function yearsOf(y: unknown): [number, number] | undefined { if (!Array.isArray(y) || !y.length) return undefined; const [a, b] = [Number(y[0]), Number(y[1] ?? y[0])]; return Number.isInteger(a) && Number.isInteger(b) && a > -4000 && b < 2101 && a <= b ? [a, b] : undefined; }
const factsOf = (x: unknown): Fact[] | undefined => { if (!Array.isArray(x)) return undefined; const l = x.filter((f): f is Fact => Array.isArray(f) && f.length === 2 && f.every((s) => typeof s === "string")).slice(0, 200); return l.length ? l : undefined; };
export function contentOf(x: unknown): Content { const c = (x ?? {}) as Partial<Content>; if (typeof c.text !== "string") throw new Refused("Write some words first."); if (c.text.length > MOST_TEXT) throw new Refused("This text is too long. Bring it in as a file.", 413); const facts = factsOf(c.facts); return { text: c.text, ...(facts ? { facts } : {}), ...(c.data !== undefined && c.data !== null ? { data: c.data } : {}) }; }
const FIELDS = [["t", 300], ["b", 40], ["sub", 160], ["src", 400], ["by", 120], ["dir", 120]] as const;
/** What the Founder may write about a record. The number and the kind of protection stay. */
function details(i: Item, set: Record<string, unknown>): Item {
  const n: Item = { ...i }; for (const [k, m] of FIELDS) if (k in set) { const v = clip(set[k], m); if (v) n[k] = v; else if (k === "t") throw new Refused("It needs a title."); else delete n[k]; }
  if ("g" in set) n.g = /^[a-z-]{3,40}$/.test(String(set.g)) ? String(set.g) : "general"; if (typeof set.kind === "string" && set.kind in KINDS && i.kind !== "gurbani" && i.kind !== "file") n.kind = set.kind as Item["kind"];
  if ("y" in set) { const y = yearsOf(set.y); if (y) n.y = y; else delete n.y; } return n;
}
/** New words were not approved by anybody yet, even when the old ones were. */
const after = (s: State): State => (s === "approved" || s === "review" ? "verify" : s);

export async function createItem(db: Firestore, body: Record<string, unknown>): Promise<{ id: string }> {
  const c = contentOf({ text: body.text ?? "", facts: body.facts }), sha = await contentSha(c), at = new Date().toISOString(), id = `LS-DESK-${at.slice(0, 10).replace(/-/g, "")}-${createHash("sha256").update(at + Math.random()).digest("hex").slice(0, 8)}`; await keepContent(db, sha, c);
  await change(db, async (items) => { const i = details({ id, kind: "document", t: "Untitled", g: "general", s: "draft", sha, n: 1, w: countWords(c.text), at, me: true }, { t: "Untitled", ...body }); items.set(id, i); return { out: null, ids: [id], write: (tx) => tx.set(db.collection(ITEMS).doc(id), { id, versions: [{ n: 1, sha, at, by: "you", say: "Started", t: i.t }] }) }; });
  return { id };
}
/** Saves a new version. The old one stays, word for word. */
export async function saveItem(db: Firestore, id: string, base: number, body: Record<string, unknown>, say = "Changed by you"): Promise<Item> {
  const c = contentOf(body), at = new Date().toISOString(), before = (await readItem(db, id)), next: Content = { ...c, ...(before.content.data !== undefined ? { data: before.content.data } : {}) }, sha = await contentSha(next);
  if (before.item.kind === "gurbani" && next.text !== before.content.text) throw new Refused("Gurbani and its reference stay as they are. You can write a note about it in another document.");
  if (body.punjabi !== true && !keepsGurmukhi(before.content.text, next.text)) throw new Refused("Some Punjabi words that were in this text are changed or gone.", 409, { punjabi: true });
  await keepContent(db, sha, next);
  return change(db, async (items, tx) => {
    const now = itemOf(items, id); if (now.n !== base) throw new Refused("This text was changed in another window. Copy your words, then open it again.", 409, { stale: true });
    const past = await pastOf(db, id, { get: (r) => tx.get(r) }), i: Item = { ...details(now, body), me: true }; if (sha === now.sha && JSON.stringify(i) === JSON.stringify({ ...now, me: true })) return { out: now, ids: [], write: (t) => t.delete(db.collection(DRAFTS).doc(id)) };
    if (sha !== now.sha) Object.assign(i, { sha, n: now.n + 1, w: countWords(next.text), s: after(now.s) }); i.at = at; items.set(id, i);
    return { out: i, ids: [id], write: (t) => { if (sha !== now.sha) t.set(db.collection(ITEMS).doc(id), { ...past, versions: [...real(past, now), { n: i.n, sha, at, by: "you", say: clip(say, 200), t: i.t }] }); t.delete(db.collection(DRAFTS).doc(id)); } };
  });
}
export async function saveDraft(db: Firestore, id: string, body: Record<string, unknown>) {
  const c = contentOf(body), d = pack(JSON.stringify({ text: c.text, ...(c.facts ? { facts: c.facts } : {}) })).toString("base64"), at = new Date().toISOString(); if (d.length > 900_000) throw new Refused("This text is too long to keep as you write. Press Save.", 413);
  if (!(await listItems(db)).items.some((i) => i.id === id)) throw new Refused("That record is not on your desk.", 404); await db.collection(DRAFTS).doc(id).set({ id, d, t: clip(body.t, 300), base: Number(body.base) || 0, at }); return { at };
}
export const forgetDraft = (db: Firestore, id: string) => db.collection(DRAFTS).doc(id).delete();
export async function restore(db: Firestore, id: string, n: number): Promise<Item> { const { item, versions } = await readItem(db, id), v = versions.find((x) => x.n === n); if (!v) throw new Refused("That version is not here.", 404); const c = await readContent(db, v.sha); return saveItem(db, id, item.n, { ...c, punjabi: true }, `Went back to version ${n}`); }
/** Only details and standing. The words stay. */
export async function setItems(db: Firestore, ids: string[], set: Record<string, unknown>): Promise<number> {
  const to = set.s as State | "back" | undefined; if (to !== undefined && to !== "back" && !(to in STATES)) throw new Refused("That is not a step."); if (!ids.length || ids.length > 3000) throw new Refused("Choose something first.");
  if (to === "approved" && set.sure !== true) throw new Refused("Say that you have read it before you approve it.");
  return change(db, async (items) => { const at = new Date().toISOString(), done: string[] = []; for (const id of new Set(ids)) {
    const was = itemOf(items, id), i = details(was, set); if (to === "archived") { if (was.s !== "archived") { i.was = was.s; i.s = "archived"; } } else if (to === "back") { if (was.s === "archived") { i.s = was.was ?? "draft"; delete i.was; } } else if (to) { i.s = to; delete i.was; }
    if (typeof set.kh === "string" && ID.test(set.kh)) i.kh = set.kh; if (JSON.stringify(i) !== JSON.stringify(was)) { items.set(id, { ...i, at }); done.push(id); } } return { out: done.length, ids: done }; });
}
/** Answers an upload that brought other words for something the Founder had changed. */
export async function answer(db: Firestore, id: string, use: "mine" | "new"): Promise<Item> {
  const { item } = await readItem(db, id); if (!item.ask) throw new Refused("There is nothing to decide here."); const ask = item.ask, c = await readContent(db, ask.sha);
  return change(db, async (items, tx) => { const now = itemOf(items, id), past = await pastOf(db, id, { get: (r) => tx.get(r) }), at = new Date().toISOString(), i: Item = { ...now, at }; if (now.ask?.sha !== ask.sha) throw new Refused("This was answered already.", 409); delete i.ask;
    if (use === "new") { Object.assign(i, { sha: ask.sha, n: now.n + 1, w: countWords(c.text), s: after(now.s), ...(ask.t ? { t: ask.t } : {}) }); delete i.me; } items.set(id, i);
    return { out: i, ids: [id], write: (t) => t.set(db.collection(ITEMS).doc(id), use === "new" ? { ...past, versions: [...real(past, now), { n: i.n, sha: ask.sha, at, by: "upload", say: `From ${ask.from}`, t: i.t }] } : { ...past, versions: real(past, now), no: [...new Set([...(past.no ?? []), ask.sha])] }) }; });
}

/* Bringing research in. Everything arrives private. A record that is left out of an upload is never touched. */
type Plan = { name: string; by: string; recs: Told[]; fates: Judged[]; files: string[] };
type Judged = { fate: Fate; with?: string; /** How many older versions come with it that are not here yet. */ add?: number };
const olderOf = (r: Told, seen: Set<string>) => [...new Map((r.old ?? []).filter((o) => o.sha !== r.sha && !seen.has(o.sha)).map((o) => [o.sha, o])).values()];
export function toldOf(x: unknown): Told {
  const r = (x ?? {}) as Partial<Told>, id = String(r.id ?? ""), hexed = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{64}$/.test(s);
  if (!ID.test(id) || id.includes("..")) throw new Refused(`One record has no proper number: “${id.slice(0, 60)}”.`); if (!hexed(r.sha)) throw new Refused(`${id}: its checksum is missing.`);
  const y = yearsOf(r.y), f = r.file as Partial<FileInfo> | undefined, file = f && hexed(f.sha) && fileType(String(f.name)) ? { sha: f.sha, name: safeName(String(f.name)), type: fileType(String(f.name))!, size: Math.max(0, Number(f.size) || 0) } : undefined; if (f && !file) throw new Refused(`${id}: this kind of file cannot be kept here.`);
  const also = Array.isArray(r.also) ? [...new Set(r.also.map(String))].filter((x) => ID.test(x) && x !== id).slice(0, 40) : undefined;
  const base = details({ id, kind: r.kind && r.kind in KINDS ? r.kind : "document", t: id, g: "general", s: safeState(r.s), sha: r.sha, n: 1, w: Math.max(0, Math.round(Number(r.w) || 0)), at: "" }, Object.fromEntries(["t", "g", "b", "sub", "src", "by", "dir"].flatMap((k) => (r[k as keyof Told] ? [[k, r[k as keyof Told]]] : [])))), { n: _n, at: _a, ...rest } = base;
  return { ...rest, ...(y ? { y } : {}), ...(file ? { file } : {}), ...(also?.length ? { also } : {}), tn: String(r.tn ?? "").slice(0, 24), ...(Array.isArray(r.old) ? { old: r.old.filter((o) => hexed(o?.sha)).slice(0, 60).map((o) => ({ sha: o.sha, ...(clip(o.at, 40) ? { at: clip(o.at, 40) } : {}), ...(clip(o.say, 200) ? { say: clip(o.say, 200) } : {}) })) } : {}) };
}
async function siteWords(): Promise<Map<string, string>> { const out = new Map<string, string>(); for (const x of (await everyRecord()).list) if (!x.priv && !x.hid) out.set(x.e.id, await sameWords(x.e.text || x.e.f.map((f) => f.join(" ")).join(" "))); return out; }
function judge(r: Told, items: Map<string, Item>, bySha: Map<string, string>, past: Map<string, Past>, site: Map<string, string>): Judged {
  const cur = items.get(r.id), key = r.file?.sha ?? (r.w >= 40 ? r.sha : ""), h = past.get(r.id), seen = new Set((h?.versions ?? []).filter((v) => cur && v.n <= cur.n).map((v) => v.sha));
  if (!cur) { if (r.tn && site.get(r.id) === r.tn && r.w > 0) return { fate: "web" }; const twin = bySha.get(`id ${r.id}`) ?? (key ? bySha.get(key) : undefined); return twin && twin !== r.id ? { fate: "twice", with: twin } : { fate: "new", add: olderOf(r, seen).length }; }
  const add = olderOf(r, seen).length; if (cur.sha === r.sha) return add ? { fate: "history", add } : { fate: "same" };
  if (seen.has(r.sha)) return { fate: "older" }; if (h?.no?.includes(r.sha)) return { fate: "answered" };
  return cur.me ? { fate: cur.ask?.sha === r.sha ? "same" : "ask" } : { fate: "changed", add };
}
const twins = (items: Iterable<Item>) => { const m = new Map<string, string>(); for (const i of items) { for (const a of i.also ?? []) m.set(`id ${a}`, i.id); if (i.file) m.set(i.file.sha, i.id); else if (i.w >= 40) m.set(i.sha, i.id); } return m; };
const ACT: Fate[] = ["new", "changed", "ask", "history"];
async function pasts(db: Firestore, ids: string[]): Promise<Map<string, Past>> { const out = new Map<string, Past>(); for (let i = 0; i < ids.length; i += 300) for (const s of await db.getAll(...ids.slice(i, i + 300).map((x) => db.collection(ITEMS).doc(x)))) if (s.exists) out.set(s.id, s.data() as Past); return out; }
async function plan(db: Firestore, recs: Told[], items: Map<string, Item>): Promise<Plan["fates"]> {
  const near = recs.filter((r) => items.has(r.id)), past = await pasts(db, near.filter((r) => items.get(r.id)!.sha !== r.sha || r.old?.length).map((r) => r.id)), site = await siteWords().catch(() => new Map<string, string>()), sums = twins(items.values());
  return recs.map((r) => { const f = judge(r, items, sums, past, site); if (f.fate === "new") { const key = r.file?.sha ?? (r.w >= 40 ? r.sha : ""); if (key && !sums.has(key)) sums.set(key, r.id); } return f; });
}
const countsOf = (f: Plan["fates"]) => { const c: Report["counts"] = {}; for (const x of f) c[x.fate] = (c[x.fate] ?? 0) + 1; return c; };
const linesOf = (p: Plan): Line[] => p.recs.map((r, i) => ({ id: r.id, t: r.t, g: r.g, ...(r.b ? { b: r.b } : {}), fate: p.fates[i].fate, ...(p.fates[i].with ? { with: p.fates[i].with } : {}) }));
const savePlan = (db: Firestore, id: string, p: Plan) => putBytes(db, `plan-${id}`, pack(JSON.stringify(p)));
const readPlan = async (db: Firestore, id: string): Promise<Plan> => { const b = /^[0-9a-f]{20}$/.test(id) ? await getBytes(db, `plan-${id}`) : null; if (!b) throw new Refused("This upload is not here. Choose the file again.", 404); return JSON.parse(open(b)) as Plan; };

/** Looks at an upload without changing any research. It says what would happen, and which words still have to be sent. */
export async function checkUpload(db: Firestore, body: Record<string, unknown>): Promise<{ report: Report; need: string[]; needFiles: string[] }> {
  if (!Array.isArray(body.recs) || !body.recs.length) throw new Refused("There is no research in this file."); if (body.recs.length > 12_000) throw new Refused("Please bring in at most 12,000 records at a time.");
  const recs = body.recs.map(toldOf), ids = new Set<string>(); for (const r of recs) { if (ids.has(r.id)) throw new Refused(`${r.id} is in the file twice.`); ids.add(r.id); }
  const id = createHash("sha256").update(JSON.stringify(recs)).digest("hex").slice(0, 20), items = new Map((await listItems(db)).items.map((i) => [i.id, i])), fates = await plan(db, recs, items), at = new Date().toISOString(), p: Plan = { name: clip(body.name, 160) || "Upload", by: clip(body.by, 120), recs, fates, files: [] };
  const todo = recs.filter((_, i) => ACT.includes(fates[i].fate)), shas = [...new Set(todo.flatMap((r) => [r.sha, ...(r.old ?? []).map((o) => o.sha)]))], have = await present(db, shas), files = new Map(todo.flatMap((r) => (r.file ? [[r.file.sha, r.file] as const] : [])));
  const needFiles: string[] = []; for (const f of files.values()) if (!(await bucket().file(FILES + f.sha).exists())[0]) needFiles.push(f.sha); p.files = [...files.keys()];
  const counts = countsOf(fates), report: Report = { id, name: p.name, at, ...(p.by ? { by: p.by } : {}), state: todo.length ? "open" : "done", counts, files: files.size };
  // The same file a second time changes nothing, not even the report of the first time.
  if (todo.length) { await savePlan(db, id, p); await db.collection(UPLOADS).doc(id).set(report); }
  return { report: { ...report, lines: linesOf(p) }, need: shas.filter((s) => !have.has(s)), needFiles };
}
/** Takes words that belong to an upload. Words that do not match their checksum are refused. */
export async function takeTexts(db: Firestore, job: string, list: unknown): Promise<number> {
  const p = await readPlan(db, job), ok = new Set(p.recs.flatMap((r) => [r.sha, ...(r.old ?? []).map((o) => o.sha)])); if (!Array.isArray(list) || list.length > 400) throw new Refused("This could not be read.");
  const todo = await Promise.all(list.map(async (x) => { const c = contentOf(x), sha = await contentSha(c); if (!ok.has(sha)) throw new Refused("Some words changed on the way. Nothing was lost; press “Bring it in” again."); return { sha, c }; }));
  for (let i = 0; i < todo.length; i += 20) await Promise.all(todo.slice(i, i + 20).map((x) => keepContent(db, x.sha, x.c))); return todo.length;
}
/** Finishes an upload a part at a time. Until the very last step nobody sees any of it, and it can always be started again. */
export async function finishUpload(db: Firestore, job: string, from: number): Promise<{ next: number | null; total: number; report?: Report }> {
  const p = await readPlan(db, job), act = p.recs.flatMap((r, i) => (ACT.includes(p.fates[i].fate) ? [{ r, fate: p.fates[i].fate }] : [])), part = act.slice(from, from + 200), at = new Date().toISOString();
  if (part.length) {
    const { items } = await listItems(db), cur = new Map(items.map((i) => [i.id, i])), want = [...new Set(part.flatMap(({ r }) => [r.sha, ...(r.old ?? []).map((o) => o.sha)]))], have = await present(db, want); if (want.some((s) => !have.has(s))) throw new Refused("Some of the words did not arrive yet. Press “Bring it in” again.", 409, { again: true });
    for (const { r } of part) if (r.file && !(await bucket().file(FILES + r.file.sha).exists())[0]) throw new Refused(`The file ${r.file.name} did not arrive yet. Press “Bring it in” again.`, 409, { again: true });
    const past = await pasts(db, part.map(({ r }) => r.id)), batch = db.batch();
    for (const { r, fate } of part) { if (fate === "ask") continue; const i = cur.get(r.id), h: Past = past.get(r.id) ?? { id: r.id, versions: [] }, keep = i ? real(h, i) : [], seen = new Set(keep.map((v) => v.sha));
      // Numbers that are in use never change. What is added gets the next numbers, so an upload that stops half-way leaves nothing behind that counts.
      const more = [...olderOf(r, seen).map((o) => ({ sha: o.sha, at: o.at ?? "", by: "upload" as const, say: o.say || "An older version", t: r.t, job })), ...(fate === "history" ? [] : [{ sha: r.sha, at, by: "upload" as const, say: `From ${p.name}`, t: r.t, job }])];
      batch.set(db.collection(ITEMS).doc(r.id), { ...h, versions: [...keep, ...more.map((v, k) => ({ ...v, n: (i?.n ?? 0) + 1 + k }))] }); }
    await batch.commit(); return { next: from + part.length, total: act.length };
  }
  const report = await change(db, async (items) => {
    const fresh = await plan(db, p.recs, items).catch(() => null), done: string[] = []; if (!fresh || fresh.some((f, i) => f.fate !== p.fates[i].fate)) throw new Refused("Your desk changed while this was coming in. Press “Bring it in” again.", 409, { again: true });
    p.recs.forEach((r, i) => { const { fate, with: twin, add = 0 } = p.fates[i], cur = items.get(r.id), { tn: _t, old: _o, ...rec } = r;
      if (fate === "new") items.set(r.id, { ...rec, n: 1 + add, at }); else if (fate === "changed" && cur) items.set(r.id, { ...cur, ...rec, ...(cur.also || rec.also ? { also: [...new Set([...(cur.also ?? []), ...(rec.also ?? [])])] } : {}), s: cur.s === "archived" ? "archived" : after(cur.s), n: cur.n + 1 + add, at });
      else if (fate === "history" && cur) items.set(r.id, { ...cur, n: cur.n + add }); else if (fate === "ask" && cur) items.set(r.id, { ...cur, ask: { sha: r.sha, at, from: p.name, ...(r.t !== cur.t ? { t: r.t } : {}) } });
      else if (fate === "twice" && twin && items.has(twin)) { const t = items.get(twin)!; items.set(twin, { ...t, also: [...new Set([...(t.also ?? []), r.id])] }); } else return; done.push(r.id); });
    const rep: Report = { id: job, name: p.name, at, ...(p.by ? { by: p.by } : {}), state: "done", counts: countsOf(p.fates), files: p.files.length }; return { out: rep, ids: done, write: (tx) => tx.set(db.collection(UPLOADS).doc(job), rep) };
  });
  return { next: null, total: act.length, report: { ...report, lines: linesOf(p) } };
}
export async function reportOf(db: Firestore, job: string): Promise<Report> { const s = await db.collection(UPLOADS).doc(/^[0-9a-f]{20}$/.test(job) ? job : "none").get(); if (!s.exists) throw new Refused("That upload is not here.", 404); return { ...(s.data() as Report), lines: linesOf(await readPlan(db, job)) }; }

/* Files */
const TYPES: Record<string, string> = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", md: "text/markdown", txt: "text/plain", csv: "text/csv", json: "application/json", yaml: "text/yaml", yml: "text/yaml", geojson: "application/json", zip: "application/zip", gz: "application/gzip" };
export const fileType = (name: string): string | null => TYPES[/\.([a-z0-9]{1,8})$/i.exec(name)?.[1].toLowerCase() ?? ""] ?? null;
export const safeName = (s: string) => (s.normalize("NFC").split(/[\\/]/).pop() ?? "").replace(/[\u0000-\u001f<>:"|?*]+/g, " ").trim().slice(-180) || "file";
/** The first bytes have to fit the name, so a program cannot come in under another name. */
export function looksRight(name: string, b: Buffer): boolean {
  const t = fileType(name), s = b.subarray(0, 8).toString("latin1"); if (!t) return false; if (t === "application/pdf") return b.subarray(0, 1024).includes("%PDF-"); if (t.includes("openxml") || t === "application/zip") return s.startsWith("PK\u0003\u0004") || s.startsWith("PK\u0005\u0006");
  if (t === "application/gzip") return b[0] === 0x1f && b[1] === 0x8b; if (t === "image/png") return s.startsWith("\u0089PNG"); if (t === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8; if (t === "image/gif") return s.startsWith("GIF8"); if (t === "image/webp") return s.startsWith("RIFF") && b.subarray(8, 12).toString("latin1") === "WEBP";
  return !b.subarray(0, 4000).includes(0) && !s.startsWith("MZ");
}
export async function takeFile(name: string, sha: string, data: Buffer): Promise<FileInfo> {
  if (!data.length) throw new Refused(`${safeName(name)} is empty.`); if (data.length > MOST_FILE) throw new Refused("Files can be up to 25 MB.", 413); if (!looksRight(name, data)) throw new Refused(`${safeName(name)} is not a kind of file that can be kept here.`); if (createHash("sha256").update(data).digest("hex") !== sha) throw new Refused("The file changed on the way. Send it again.");
  const f = bucket().file(FILES + sha), info: FileInfo = { sha, name: safeName(name), type: fileType(name)!, size: data.length }; if (!(await f.exists())[0]) await f.save(data, { resumable: false, contentType: "application/octet-stream", metadata: { cacheControl: "private, no-store", metadata: { name: encodeURIComponent(info.name) } } }); return info;
}
export async function readFile(sha: string): Promise<Buffer> { if (!/^[0-9a-f]{64}$/.test(sha)) throw new Refused("That file is not here.", 404); const f = bucket().file(FILES + sha); if (!(await f.exists())[0]) throw new Refused("That file is not here.", 404); return (await f.download())[0]; }

export async function setPlan(db: Firestore, g: string, n: number) { if (!/^[a-z-]{3,40}$/.test(g) || !Number.isInteger(n) || n < 0 || n > 500) throw new Refused("Write a number."); const live = await readLive(db); await liveRef(db).set({ plans: { ...(live.plans ?? {}), [g]: n } }, { merge: true }); }

/* Lists that a person has to check, such as proposed corrections. An answer is only written down here. It never changes Gurbani, the dictionary or a published page. */
export type Answer = { a: "yes" | "no" | "later"; note?: string; at: string };
export async function answersOf(db: Firestore, id: string): Promise<Record<string, Answer>> { const s = await db.collection(ANSWERS).doc(id).get(); return s.exists ? ((s.data() as { rows?: Record<string, Answer> }).rows ?? {}) : {}; }
export async function answerRow(db: Firestore, id: string, row: string, a: unknown, note: unknown): Promise<Answer | null> {
  if (!ID.test(id) || !/^[\w.:-]{1,120}$/.test(row) || !["yes", "no", "later", "none"].includes(String(a))) throw new Refused("Choose an answer."); const x: Answer | null = a === "none" ? null : { a: a as Answer["a"], ...(clip(note, 1000) ? { note: clip(note, 1000) } : {}), at: new Date().toISOString() };
  await db.runTransaction(async (tx) => { const ref = db.collection(ANSWERS).doc(id), s = await tx.get(ref), rows = { ...(s.exists ? (s.data() as { rows?: Record<string, Answer> }).rows : {}) }; if (x) rows[row] = x; else delete rows[row]; tx.set(ref, { id, rows }); }); return x;
}
export const everyDraft = async (db: Firestore) => (await db.collection(DRAFTS).get()).docs.map((d) => ({ id: d.id, ...draftText(d)! }));
export const everyAnswer = async (db: Firestore) => Object.fromEntries((await db.collection(ANSWERS).get()).docs.map((d) => [d.id, (d.data() as { rows: Record<string, Answer> }).rows]));
export async function history(db: Firestore, ids: string[]): Promise<Record<string, Version[]>> { const { items } = await listItems(db), cur = new Map(items.map((i) => [i.id, i])), p = await pasts(db, ids.filter((i) => cur.has(i))); return Object.fromEntries([...p].map(([id, h]) => [id, real(h, cur.get(id)!).map(({ job: _j, ...v }) => v)])); }
export { readLive, liveRef, dropBytes, type Live };
