import "server-only";

import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { getSafeAdminDb, getVerifiedUserWithRole } from "@/lib/firebase/admin";
import { bare, compareWords, isGurmukhi, LETTERS, plainRoman, roughSound, soundKey } from "./gurmukhi";
import type { Entry, Hit, HomeData, Pack, Sense, Settings, StudyCard, Who, WordCard, WordChange, WordEdit, WordView } from "./types";

/**
 * Everything is in collections that browsers cannot read (the database rules close every collection they do not name).
 * The uploaded file is never changed. Corrections are kept beside it and can be undone, so a later file adds to them.
 */
const PRIVATE = "dictionary_private", EDITS = "dictionary_edits", AUDIO = "dictionary_audio", PART = 650_000;
const NONE: Settings = { live: false, scholars: false, file: null, parts: 0, words: 0, meanings: 0, uploadedAt: null };
const FRESH = 15_000;
type Item = { e: Entry; sounds: string[]; bare: string; at: number };
type Loaded = { file: string; items: Map<string, Item>; ordered: Item[] };
type Recording = { by: string };
let settingsCache: { at: number; value: Settings } | null = null, packCache: Loaded | null = null, loading: { file: string; job: Promise<Loaded> } | null = null, editCache: { at: number; edits: Map<string, WordEdit>; audio: Map<string, Recording> } | null = null;
export function forgetDictionary() { settingsCache = packCache = loading = editCache = null; }
const db = () => { const { db: d, error } = getSafeAdminDb(); if (!d) throw new Error(error ?? "The database is not available."); return d; };
export const wordKey = (word: string) => Buffer.from(word.normalize("NFC")).toString("hex");
/** Kept as text, which every copy of the database handles in the same way. */
const bytes = (v: unknown) => Buffer.from(String(v ?? ""), "base64");

export async function whoAsks(req?: Request): Promise<Who> {
  try {
    const a = await getVerifiedUserWithRole(req), ok = Boolean(a.user) && !a.isRestricted;
    return { founder: ok && a.isAdmin, editor: ok && (a.isAdmin || a.isPageEditor), id: a.user?.id ?? null, name: a.isAdmin ? "Founder" : "Page editor" };
  } catch { return { founder: false, editor: false, id: null, name: "" }; }
}
/** If the settings cannot be read, the dictionary stays hidden. */
export async function readSettings(): Promise<Settings> {
  if (settingsCache && Date.now() - settingsCache.at < FRESH) return settingsCache.value;
  try {
    const snap = await db().collection(PRIVATE).doc("settings").get(), d = (snap.exists ? snap.data() : {}) as Partial<Settings>;
    const value: Settings = { live: d.live === true, scholars: d.scholars === true, file: typeof d.file === "string" ? d.file : null, parts: Number(d.parts) || 0, words: Number(d.words) || 0, meanings: Number(d.meanings) || 0, uploadedAt: typeof d.uploadedAt === "string" ? d.uploadedAt : null };
    settingsCache = { at: Date.now(), value };
    return value;
  } catch { return NONE; }
}
export const isLive = async () => { const s = await readSettings(); return s.live && Boolean(s.file); };
/** Null means: show nothing, not even that there is something here. */
export async function mayOpen(req?: Request): Promise<Who | null> {
  const s = await readSettings(), who = await whoAsks(req);
  return s.file && (s.live || who.editor) ? who : null;
}

export function readPack(file: Buffer): Pack {
  let pack: Pack;
  try { pack = JSON.parse(gunzipSync(file, { maxOutputLength: 60_000_000 }).toString("utf8")) as Pack; } catch { throw new Error("This is not a dictionary file. Choose the file named LearnSikhi-dictionary-words."); }
  if (pack?.format !== "learnsikhi-dictionary-research" || pack.version !== 1 || !Array.isArray(pack.words) || !pack.words.length) throw new Error("This is not a dictionary file. Choose the file named LearnSikhi-dictionary-words.");
  const seen = new Set<string>();
  for (const e of pack.words) {
    if (!e || typeof e.w !== "string" || !isGurmukhi(e.w) || !Array.isArray(e.en) || !Array.isArray(e.m) || !e.m.length) throw new Error(`One record is not complete: ${String(e?.w ?? "no word")}.`);
    if (seen.has(e.w)) throw new Error(`${e.w} is in the file twice.`);
    seen.add(e.w);
    for (const m of e.m) for (const v of m.v) if (!v.t.split(/\s+/).includes(e.w)) throw new Error(`A line given for ${e.w} does not have the word in it.`);
  }
  return pack;
}
async function load(): Promise<Loaded | null> {
  const s = await readSettings();
  if (!s.file) return null;
  if (packCache?.file === s.file) return packCache;
  const file = s.file;
  if (loading?.file !== file) loading = { file, job: (async () => {
    const parts = await Promise.all(Array.from({ length: s.parts }, (_, i) => db().collection(PRIVATE).doc(`${file}_${i}`).get()));
    const whole = Buffer.concat(parts.map((p) => bytes(p.data()?.data)));
    if (createHash("sha256").update(whole).digest("hex").slice(0, 24) !== file) throw new Error("The stored dictionary is not complete. Upload the file again.");
    const ordered = readPack(whole).words.map((e): Item => ({ e, bare: bare(e.w), at: 0, sounds: [...new Set([soundKey(plainRoman(e.r)), soundKey(roughSound(e.w))].filter(Boolean))] })).sort((a, b) => compareWords(a.e.w, b.e.w));
    ordered.forEach((x, i) => { x.at = i; });
    return (packCache = { file, ordered, items: new Map(ordered.map((x) => [x.e.w, x])) });
  })() };
  try { return await loading.job; } catch (e) { loading = null; throw e; }
}
async function people() {
  if (editCache && Date.now() - editCache.at < FRESH) return editCache;
  const d = db(), [edits, audio] = await Promise.all([d.collection(EDITS).get(), d.collection(AUDIO).select("word", "by").get()]);
  return (editCache = { at: Date.now(), edits: new Map(edits.docs.map((x) => { const e = x.data() as WordEdit; return [e.word, { ...e, history: e.history ?? [] }]; })), audio: new Map(audio.docs.map((x) => { const a = x.data() as { word: string; by: string }; return [a.word, { by: a.by }]; })) });
}
const rows = (s: string | undefined) => s?.split("\n").map((x) => x.trim()).filter(Boolean);
const sensesOf = (e: Entry, x?: WordEdit) => e.m.map((m): Sense => { const o = x?.senses?.[m.id]; return o ? { ...m, ...(o.t ? { t: o.t } : {}), ...(o.x ? { x: o.x } : {}), ...(o.p ? { p: o.p } : {}) } : m; });
const shown = (e: Entry, x?: WordEdit) => sensesOf(e, x).filter((m) => !x?.senses?.[m.id]?.hide);
const english = (e: Entry, x?: WordEdit) => rows(x?.en) ?? (e.m.length > 1 ? shown(e, x).map((m) => m.t ?? "").filter(Boolean) : e.en);
const card = (e: Entry, x?: WordEdit): WordCard => ({ w: e.w, r: x?.r ?? plainRoman(e.r), en: english(e, x).join(" · "), n: e.n, senses: shown(e, x).length, ...(x?.hide ? { hidden: true } : {}) });
async function open(who: Who) {
  const [p, h] = await Promise.all([load(), people()]);
  if (!p) throw new Error("The dictionary has not been uploaded yet.");
  return { ...p, ...h, seen: (e: Entry) => who.editor || !h.edits.get(e.w)?.hide };
}

export const PAGE = 60;
const STUDY = /^(Noun|Verb|Adjective|Compound noun|Sacred)/i;
const londonDay = () => Math.floor(Date.parse(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date())}T00:00:00Z`) / 86_400_000);
export async function home(who: Who): Promise<HomeData> {
  const o = await open(who), list = o.ordered.map((x) => x.e).filter(o.seen), top = [...list].sort((a, b) => b.n - a.n), count = new Map<string, number>();
  for (const e of list) count.set(e.l, (count.get(e.l) ?? 0) + 1);
  const study = top.filter((e) => STUDY.test(e.g?.kind ?? "") && e.m.every((m) => m.s === "computer" || m.s === "part") && !o.edits.get(e.w)?.hide).slice(0, 365), day = study.length ? study[(londonDay() * 149) % study.length] : null, c = (e: Entry) => card(e, o.edits.get(e.w));
  return { count: list.length, letters: LETTERS.map(([id, letter, name]) => ({ id, letter, name, count: count.get(id) ?? 0 })), often: top.filter((e) => STUDY.test(e.g?.kind ?? "")).slice(0, 18).map(c), several: top.filter((e) => shown(e, o.edits.get(e.w)).length > 1).slice(0, 12).map(c), day: day && c(day) };
}
export async function letterWords(who: Who, letter: string, page: number) {
  const o = await open(who), list = o.ordered.map((x) => x.e).filter((e) => e.l === letter && o.seen(e));
  return { total: list.length, page, pages: Math.max(1, Math.ceil(list.length / PAGE)), words: list.slice(page * PAGE, (page + 1) * PAGE).map((e) => card(e, o.edits.get(e.w))) };
}

/** Finds a word by its spelling, its sound or its meaning. */
export async function search(who: Who, query: string, limit = 12): Promise<Hit[]> {
  const q = query.normalize("NFC").trim().toLowerCase().slice(0, 80);
  if (!q) return [];
  const o = await open(who), hits: { x: Item; rank: number; by: Hit["by"] }[] = [], list = o.ordered.filter((x) => o.seen(x.e));
  if (isGurmukhi(q)) {
    const b = bare(q);
    for (const x of list) {
      const w = x.e.w, rank = w === q ? -9 : w.startsWith(q) ? 1 : b && x.bare === b ? 2 : b.length > 1 && x.bare.startsWith(b) ? 3 : w.includes(q) ? 4 : -1;
      if (rank !== -1) hits.push({ x, rank, by: "spelling" });
      else if (q.length > 2 && (o.edits.get(w)?.pa ?? x.e.pa?.join(" ") ?? "").includes(q)) hits.push({ x, rank: 5, by: "meaning" });
    }
  } else {
    const k = soundKey(q), bones = (s: string) => s.replace(/[aeiou]/g, ""), shape = bones(k), safe = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), word = new RegExp(`(^|[^a-z])${safe}([^a-z]|$)`), begin = new RegExp(`(^|[^a-z])${safe}`);
    for (const x of list) {
      const m = english(x.e, o.edits.get(x.e.w)).join(" · ").toLowerCase(), at = m.search(word), rank = k && x.sounds.includes(k) ? 0 : at >= 0 && at < 40 ? 1 : k.length > 1 && x.sounds.some((s) => s.startsWith(k)) ? 2 : at >= 0 ? 3 : q.length > 2 && begin.test(m) ? 4 : shape.length > 2 && x.sounds.some((s) => bones(s) === shape && s[0] === k[0]) ? 5 : -1;
      if (rank >= 0) hits.push({ x, rank, by: [0, 2, 5].includes(rank) ? "sound" : "meaning" });
    }
  }
  return hits.sort((a, b) => a.rank - b.rank || b.x.e.n - a.x.e.n).slice(0, limit).map((h) => ({ ...card(h.x.e, o.edits.get(h.x.e.w)), by: h.by }));
}

export async function wordView(who: Who, word: string): Promise<WordView | null> {
  const o = await open(who), x = o.items.get(word.normalize("NFC")) ?? o.items.get(word);
  if (!x || !o.seen(x.e)) return null;
  const { e } = x, edit = o.edits.get(e.w), { sch, forms, like, ...rest } = e, senses = shown(e, edit), all = sensesOf(e, edit), beside = (d: 1 | -1) => { for (let i = x.at + d; i >= 0 && i < o.ordered.length; i += d) if (o.seen(o.ordered[i].e)) return o.ordered[i].e.w; return null; };
  const known = (w: string) => { const i = o.items.get(w); return i && o.seen(i.e) ? i.e.n : 0; }, related = [...(forms ?? []), ...(like ?? []).map((w) => ({ w, how: undefined }))].map((f) => ({ ...f, n: known(f.w) }));
  const changed = (["en", "pa", "r", "read", "now"] as const).some((f) => edit?.[f] !== undefined) || Object.values(edit?.senses ?? {}).some((s) => s.t || s.x || s.p), pa = rows(edit?.pa) ?? (e.m.length > 1 ? senses.map((m) => m.p ?? "").filter(Boolean) : e.pa);
  return {
    ...rest, r: edit?.r ?? plainRoman(e.r), en: english(e, edit), pa, read: edit?.read ?? e.read, now: edit?.now ?? e.now, m: senses, related, before: beside(-1), after: beside(1),
    ...(sch && (who.editor || (await readSettings()).scholars) ? { sch } : {}), ...(edit?.checked ? { checked: edit.checked } : {}), ...(changed ? { edited: true } : {}), ...(edit?.hide ? { hidden: true } : {}), ...(o.audio.has(e.w) ? { audio: o.audio.get(e.w) } : {}),
    ...(who.editor ? { edit: edit ?? { word: e.w, history: [] }, hiddenSenses: all.filter((m) => edit?.senses?.[m.id]?.hide), original: { en: e.en.join("\n"), pa: (e.pa ?? []).join("\n"), r: plainRoman(e.r), read: e.read ?? "", now: e.now ?? "", senses: Object.fromEntries(e.m.map((m) => [m.id, { t: m.t ?? "", x: m.x ?? "", p: m.p ?? "" }])) } } : {}),
  };
}
export async function cards(who: Who, words: string[]) { const o = await open(who); return words.map((w) => o.items.get(w)?.e).filter((e): e is Entry => Boolean(e && o.seen(e))).map((e) => card(e, o.edits.get(e.w))); }
/** One card for each meaning, with a line that uses the word in that meaning. */
export async function study(who: Who, words: string[] | null, limit = 60): Promise<StudyCard[]> {
  const o = await open(who), from = words ? words.map((w) => o.items.get(w)?.e).filter((e): e is Entry => Boolean(e)) : [...o.ordered].map((x) => x.e).filter((e) => STUDY.test(e.g?.kind ?? "")).sort((a, b) => b.n - a.n).slice(0, limit);
  return from.filter((e) => !o.edits.get(e.w)?.hide).flatMap((e) => {
    const x = o.edits.get(e.w), senses = shown(e, x), one = senses.length === 1, line = (m: Sense) => [...m.v].sort((a, b) => a.t.length - b.t.length)[0] ?? null;
    return senses.map((m): StudyCard => ({ key: one ? e.w : `${e.w} ${m.id}`, w: e.w, r: x?.r ?? plainRoman(e.r), meaning: (one ? english(e, x)[0] : m.t) ?? "", pa: (one ? (rows(x?.pa) ?? e.pa)?.[0] : m.p) ?? "", line: line(m), sure: m.s === "computer" || m.s === "part", audio: o.audio.has(e.w) }));
  }).filter((c) => c.meaning).slice(0, 200);
}

/* Changes. Only page editors and the Founder reach these, and only the Founder reaches the switches and the file. */
export async function saveSettings(who: Who, change: { live?: unknown; scholars?: unknown }): Promise<Settings> {
  if (!who.founder) throw new Error("Only the Founder can do this.");
  const next: Record<string, unknown> = {}; for (const k of ["live", "scholars"] as const) if (typeof change[k] === "boolean") next[k] = change[k];
  if (!Object.keys(next).length) throw new Error("Nothing was chosen.");
  settingsCache = null; const now = await readSettings();
  if (next.live && !now.file) throw new Error("Upload the dictionary file first.");
  await db().collection(PRIVATE).doc("settings").set({ ...next, changedAt: new Date().toISOString() }, { merge: true });
  settingsCache = null; return readSettings();
}
export async function uploadPack(who: Who, file: Buffer) {
  if (!who.founder) throw new Error("Only the Founder can do this.");
  const pack = readPack(file), old = await load().catch(() => null), have = new Set(pack.words.map((e) => e.w)), lost = old ? old.ordered.filter((x) => !have.has(x.e.w)).map((x) => x.e.w) : [];
  if (lost.length) throw new Error(`This file would lose ${lost.length} words that are here now, such as ${lost.slice(0, 3).join(", ")}. Nothing was changed.`);
  const id = createHash("sha256").update(file).digest("hex").slice(0, 24), parts = Math.ceil(file.length / PART), box = db().collection(PRIVATE);
  for (let i = 0; i < parts; i += 1) await box.doc(`${id}_${i}`).set({ data: file.subarray(i * PART, (i + 1) * PART).toString("base64") });
  await box.doc("settings").set({ file: id, parts, words: pack.words.length, meanings: pack.words.reduce((n, e) => n + e.m.length, 0), uploadedAt: new Date().toISOString() }, { merge: true });
  const before = old?.ordered.length ?? 0; settingsCache = packCache = loading = null;
  await load();
  return { settings: await readSettings(), added: pack.words.length - before };
}
const FIELDS = ["en", "pa", "r", "read", "now", "hide", "checked"], SENSE = ["t", "x", "p", "hide"];
export async function saveEdit(who: Who, word: string, set: Record<string, unknown>): Promise<WordView | null> {
  if (!who.editor) throw new Error("Only page editors can do this.");
  const p = await load(), e = p?.items.get(word)?.e;
  if (!e) throw new Error("That word is not in the dictionary.");
  const changes = Object.entries(set).slice(0, 40).map(([field, raw]) => {
    const [a, id, sub] = field.split("."), ok = FIELDS.includes(field) || (a === "senses" && SENSE.includes(sub) && e.m.some((m) => m.id === id) && field.split(".").length === 3);
    if (!ok) throw new Error("That cannot be changed here.");
    return { field, id, sub, value: typeof raw === "string" ? raw.normalize("NFC").replace(/\r/g, "").trim().slice(0, 3000) || null : null };
  });
  const d = db(), ref = d.collection(EDITS).doc(wordKey(word));
  await d.runTransaction(async (tx) => {
    const snap = await tx.get(ref), now = structuredClone((snap.exists ? snap.data() : { word, history: [] }) as WordEdit), log: WordChange[] = [];
    for (const c of changes) {
      const box = (c.sub ? ((now.senses ??= {})[c.id] ??= {}) : now) as Record<string, string | undefined>, key = c.sub ?? c.field, before = box[key] ?? null;
      if (before === c.value) continue;
      if (c.value === null) delete box[key]; else box[key] = c.value;
      log.push({ at: new Date().toISOString(), by: who.name, field: c.field, before, after: c.value });
      // New wording has not been checked by the person who checked the old wording.
      if (now.checked && !["checked", "hide"].includes(key) && !changes.some((x) => x.field === "checked")) { log.push({ at: new Date().toISOString(), by: who.name, field: "checked", before: now.checked, after: null }); delete now.checked; }
    }
    if (log.length) tx.set(ref, { ...now, word, history: [...(now.history ?? []), ...log].slice(-80) });
  });
  editCache = null; return wordView(who, word);
}

const SOUNDS = ["audio/webm", "audio/mpeg", "audio/mp4", "audio/ogg", "audio/wav", "audio/x-wav", "audio/x-m4a", "audio/aac"];
export async function saveAudio(who: Who, word: string, type: string, by: string, data: Buffer) {
  if (!who.editor) throw new Error("Only page editors can do this.");
  if (!(await load())?.items.has(word)) throw new Error("That word is not in the dictionary.");
  const kind = type.split(";")[0].trim().toLowerCase(), name = by.trim().slice(0, 80);
  if (!name) throw new Error("Write the name of the person who checked this recording.");
  if (!SOUNDS.includes(kind)) throw new Error("Use an MP3, M4A, WAV, OGG or WebM sound.");
  if (data.length < 200 || data.length > 700_000) throw new Error("Use a short recording, under 700 KB.");
  await db().collection(AUDIO).doc(wordKey(word)).set({ word, by: name, type: kind, data: data.toString("base64"), at: new Date().toISOString(), addedBy: who.id });
  editCache = null; return wordView(who, word);
}
export async function removeAudio(who: Who, word: string) { if (!who.editor) throw new Error("Only page editors can do this."); await db().collection(AUDIO).doc(wordKey(word)).delete(); editCache = null; return wordView(who, word); }
export async function readAudio(who: Who, word: string) {
  const o = await open(who), e = o.items.get(word)?.e;
  if (!e || !o.seen(e) || !o.audio.has(word)) return null;
  const snap = await db().collection(AUDIO).doc(wordKey(word)).get(), d = snap.data() as { type: string; data: unknown } | undefined;
  return d ? { type: d.type, data: bytes(d.data) } : null;
}
