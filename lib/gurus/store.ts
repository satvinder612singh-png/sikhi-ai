import "server-only";

import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { getSafeAdminDb, getVerifiedUserWithRole } from "@/lib/firebase/admin";
import { edition } from "./edition";
import { KINDS, NOTES, STATUSES, type Change, type Debate, type Edit, type Entry, type EntryView, type Guru, type Kind, type Mark, type Pack, type Progress, type Settings, type Shown, type Status } from "./types";

/**
 * Everything is in collections that browsers cannot read (the database rules close every collection they do not name).
 * Each entry is private until the Founder publishes it, except the public edition, which the Founder can hide here too. Who may see what is decided here, for every request, from the database itself.
 * The uploaded file is never changed. The Founder's wording is kept beside it.
 */
const BOX = "guru_research", EDITS = "guru_research_edits", PART = 650_000;
const NONE: Settings = { file: null, parts: 0, entries: 0, uploadedAt: null };
type Loaded = { file: string; gurus: Guru[]; list: Entry[]; byId: Map<string, Entry> };
let pack: Loaded | null = null, loading: { file: string; job: Promise<Loaded> } | null = null;
export function forgetGurus() { pack = loading = null; }
const db = () => { const { db: d, error } = getSafeAdminDb(); if (!d) throw new Error(error ?? "The database is not available."); return d; };
export class Refused extends Error {}

/** Only the Founder. Page editors and scholars see what visitors see. */
export async function isFounder(req?: Request): Promise<boolean> {
  try { const a = await getVerifiedUserWithRole(req); return Boolean(a.user) && a.isAdmin && !a.isRestricted; } catch { return false; }
}
export async function readSettings(): Promise<Settings> {
  try {
    const snap = await db().collection(BOX).doc("settings").get(), d = (snap.exists ? snap.data() : {}) as Partial<Settings>;
    return { file: typeof d.file === "string" ? d.file : null, parts: Number(d.parts) || 0, entries: Number(d.entries) || 0, uploadedAt: typeof d.uploadedAt === "string" ? d.uploadedAt : null };
  } catch { return NONE; }
}
export function readPack(file: Buffer): Pack {
  const wrong = "This is not a research file. Choose the file named LearnSikhi-guru-research.";
  let p: Pack;
  try { p = JSON.parse(gunzipSync(file, { maxOutputLength: 80_000_000 }).toString("utf8")) as Pack; } catch { throw new Refused(wrong); }
  if (p?.format !== "learnsikhi-guru-research" || p.version !== 1 || !Array.isArray(p.gurus) || !Array.isArray(p.entries) || !p.entries.length) throw new Refused(wrong);
  const slugs = new Set(p.gurus.map((g) => g.slug)), seen = new Set<string>();
  for (const e of p.entries) {
    if (!e || !/^[A-Za-z0-9-]{3,80}$/.test(e.id ?? "") || !slugs.has(e.guru) || !KINDS.includes(e.kind) || typeof e.title !== "string" || !Array.isArray(e.f)) throw new Refused(`One record is not complete: ${String(e?.id ?? "no number")}.`);
    if (seen.has(e.id)) throw new Refused(`${e.id} is in the file twice.`);
    // A file can never publish anything.
    if (e.s && (!STATUSES.includes(e.s) || e.s === "published" || e.s === "approved")) throw new Refused(`${e.id} says it is already approved. Only you can approve a record.`);
    seen.add(e.id);
  }
  return p;
}
const build = (file: string, gurus: Guru[], entries: Entry[]): Loaded => { const list = [...entries].sort((a, b) => a.n - b.n); return { file, gurus: [...gurus].sort((a, b) => a.no - b.no), list, byId: new Map(list.map((e) => [e.id, e])) }; };
async function load(): Promise<Loaded | null> {
  const s = await readSettings(), open = edition();
  if (!s.file) return open ? (pack?.file === "edition" ? pack : (pack = build("edition", open.gurus, open.entries))) : null;
  if (pack?.file === s.file) return pack;
  const file = s.file;
  if (loading?.file !== file) loading = { file, job: (async () => {
    const parts = await Promise.all(Array.from({ length: s.parts }, (_, i) => db().collection(BOX).doc(`${file}_${i}`).get()));
    const whole = Buffer.concat(parts.map((p) => Buffer.from(String((p.data() as { data?: string } | undefined)?.data ?? ""), "base64")));
    if (createHash("sha256").update(whole).digest("hex").slice(0, 24) !== file) throw new Error("The stored research is not complete. Upload the file again.");
    // Where a record is already public, its public words are used, because unverified quotations were taken out of them.
    const p = readPack(whole), live = new Map((open?.entries ?? []).map((e) => [e.id, e])), here = new Set(p.entries.map((e) => e.id));
    return (pack = build(file, p.gurus, [...p.entries.map((e) => (live.has(e.id) ? { ...live.get(e.id)!, ...(e.warn ? { warn: e.warn } : {}) } : e)), ...[...live.values()].filter((e) => !here.has(e.id))]));
  })() };
  try { return await loading.job; } catch (e) { loading = null; throw e; }
}
/** Read fresh every time, so that hiding something works at once on every server. */
async function marksOf(guru: string): Promise<Record<string, Mark>> { const snap = await db().collection(BOX).doc(`marks_${guru}`).get(); return ((snap.data() as { marks?: Record<string, Mark> } | undefined)?.marks) ?? {}; }
const statusOf = (e: Entry, m?: Mark): Status => m?.s ?? e.s ?? "draft";
/** The public edition is always shown as a draft, until the Founder approves a record. */
const isDraft = (e: Entry, m?: Mark) => statusOf(e, m) === "published" && (Boolean(m?.d) || !m?.s);
const isPublic = (e: Entry, m?: Mark) => statusOf(e, m) === "published" && !m?.h;
async function editsOf(ids: string[]): Promise<Map<string, Edit>> {
  const out = new Map<string, Edit>();
  if (ids.length > 40) { const wanted = new Set(ids); for (const d of (await db().collection(EDITS).get()).docs) if (wanted.has(d.id)) out.set(d.id, d.data() as Edit); return out; }
  for (const d of await Promise.all(ids.map((id) => db().collection(EDITS).doc(id).get()))) if (d.exists) out.set(d.id, d.data() as Edit);
  return out;
}
function show(e: Entry, founder: boolean, m?: Mark, x?: Edit, brief = false): Shown {
  const { s: _s, warn, text, ...rest } = e, set = x?.set ?? {}, status = statusOf(e, m);
  return {
    ...rest, title: set.title ?? e.title, f: e.f.map(([a, v], i): [string, string] => [a, set[`f${i}`] ?? v]).filter(([, v]) => v !== ""),
    ...(brief && e.kind === "chapter" ? {} : text !== undefined || set.text ? { text: set.text ?? text } : {}), ...(isDraft(e, m) ? { draft: true as const } : {}),
    ...(founder ? { status, ...(m?.h ? { hidden: true as const } : {}), ...(warn ? { warn } : {}), ...(Object.keys(set).length ? { edited: true as const } : {}) } : {}),
  };
}

export async function listGurus(founder: boolean): Promise<{ guru: Guru; open: number }[]> {
  const p = await load();
  if (!p) return [];
  const all = await Promise.all(p.gurus.map(async (guru) => { const m = await marksOf(guru.slug); return { guru, open: p.list.filter((e) => e.guru === guru.slug && (founder || isPublic(e, m[e.id]))).length }; }));
  // A Guru with nothing published is not mentioned to visitors at all.
  const shown = all.filter((g) => founder || g.open > 0);
  return shown.length ? all.filter((g) => founder || g.open > 0 || g.guru.href) : [];
}
/** Every record with the Founder’s wording and its standing, for Khoji, which shows all the research together. */
export async function everyRecord(): Promise<{ key: string; list: { e: Entry; draft: boolean; priv: boolean; hid: boolean }[] }> {
  const p = await load(); if (!p) return { key: "none", list: [] };
  const [marks, edits] = await Promise.all([Promise.all(p.gurus.map(async (g) => [g.slug, await marksOf(g.slug)] as const)), db().collection(EDITS).get()]), m = new Map(marks), x = new Map(edits.docs.map((d) => [d.id, d.data() as Edit]));
  const list = p.list.map((e) => { const k = m.get(e.guru)?.[e.id], set = x.get(e.id)?.set; return { e: set && Object.keys(set).length ? { ...e, title: set.title ?? e.title, ...(set.text ? { text: set.text } : {}), f: e.f.map(([a, v], i): [string, string] => [a, set[`f${i}`] ?? v]).filter(([, v]) => v !== "") } : e, draft: isDraft(e, k), priv: statusOf(e, k) !== "published", hid: Boolean(k?.h) }; });
  return { key: createHash("sha256").update(JSON.stringify([p.file, marks, [...x].map(([id, v]) => [id, v.set])])).digest("hex").slice(0, 16), list };
}
/** A debate is part of its chapter. When the chapter is hidden, the debate is hidden too. */
const debateOf = (id: string) => edition()?.debates?.find((d) => d.entry === id);
export async function guruPage(founder: boolean, slug: string, kinds: readonly Kind[]): Promise<{ guru: Guru; debates: Debate[]; counts: Partial<Record<Kind, number>>; items: Shown[] } | null> {
  const p = await load(), guru = p?.gurus.find((g) => g.slug === slug);
  if (!p || !guru || guru.href) return null;
  const m = await marksOf(slug), list = p.list.filter((e) => e.guru === slug && (founder || isPublic(e, m[e.id])));
  if (!list.length) return null;
  const counts: Partial<Record<Kind, number>> = {}; for (const e of list) counts[e.kind] = (counts[e.kind] ?? 0) + 1;
  const wanted = list.filter((e) => kinds.includes(e.kind)), x = await editsOf(wanted.map((e) => e.id));
  return { guru, debates: list.flatMap((e) => debateOf(e.id) ?? []), counts, items: wanted.map((e) => show(e, founder, m[e.id], x.get(e.id), true)) };
}
export async function entryPage(founder: boolean, slug: string, id: string): Promise<{ guru: Guru; debate?: Debate; entry: EntryView; near: Shown[]; before: Shown | null; after: Shown | null } | null> {
  const p = await load(), e = p?.byId.get(id), guru = p?.gurus.find((g) => g.slug === slug);
  if (!p || !e || !guru || e.guru !== slug) return null;
  const m = await marksOf(slug), open = (y: Entry) => founder || isPublic(y, m[y.id]);
  if (!open(e)) return null;
  const same = p.list.filter((y) => y.guru === slug && y.kind === e.kind && open(y)), at = same.indexOf(e);
  const beside = p.list.filter((y) => y.guru === slug && y.id !== id && open(y) && (e.kind === "chapter" ? y.batch === e.batch && y.kind !== "chapter" : y.kind === "chapter" && y.batch === e.batch));
  const x = await editsOf([id, ...beside.map((y) => y.id)]), edit = x.get(id), brief = (y?: Entry) => (y ? show(y, founder, m[y.id], x.get(y.id), true) : null);
  return { guru, ...(debateOf(id) ? { debate: debateOf(id) } : {}), entry: { ...show(e, founder, m[id], edit), ...(founder ? { history: edit?.history ?? [], labels: e.f.map(([a]) => a), original: { title: e.title, ...(e.text !== undefined ? { text: e.text } : {}), ...Object.fromEntries(e.f.map(([, v], i) => [`f${i}`, v])) } } : {}) }, near: beside.map((y) => brief(y)!), before: brief(same[at - 1]), after: brief(same[at + 1]) };
}

/* The Founder's own tools. Every one of them checks again who is asking. */
const only = (founder: boolean) => { if (!founder) throw new Refused("Only the Founder can do this."); };
export async function progress(founder: boolean): Promise<Progress[]> {
  only(founder);
  const p = await load();
  if (!p) return [];
  return Promise.all(p.gurus.filter((g) => !g.href).map(async (guru) => {
    const m = await marksOf(guru.slug), list = p.list.filter((e) => e.guru === guru.slug), by = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>;
    for (const e of list) by[statusOf(e, m[e.id])] += 1;
    return {
      guru, total: list.length, by, hidden: list.filter((e) => m[e.id]?.h).length, draftLabel: list.filter((e) => isDraft(e, m[e.id]) && isPublic(e, m[e.id])).length, warnings: list.filter((e) => e.warn).length, questions: list.filter((e) => e.kind === "question").length,
      chapters: list.filter((e) => e.kind === "chapter").map((e, _i, all) => { const with_ = all.find((y) => y.batch === e.batch) === e ? list.filter((y) => y.batch === e.batch && y.kind !== "chapter" && !NOTES.includes(y.kind)) : []; return { id: e.id, batch: e.batch, title: e.title, status: statusOf(e, m[e.id]), hidden: Boolean(m[e.id]?.h), draft: isDraft(e, m[e.id]), ...(e.warn ? { warn: e.warn } : {}), records: with_.length, live: with_.filter((y) => isPublic(y, m[y.id])).length }; }),
    };
  }));
}
export async function records(founder: boolean, slug: string, kind: Kind): Promise<Shown[]> { only(founder); return (await guruPage(true, slug, [kind]))?.items ?? []; }

export async function uploadPack(founder: boolean, file: Buffer): Promise<{ settings: Settings; added: number }> {
  only(founder);
  const next = readPack(file), old = await load().catch(() => null), have = new Set(next.entries.map((e) => e.id)), lost = old ? old.list.filter((e) => !have.has(e.id)) : [];
  if (lost.length) throw new Refused(`This file would lose ${lost.length} records that are here now, such as ${lost.slice(0, 3).map((e) => e.id).join(", ")}. Nothing was changed.`);
  const id = createHash("sha256").update(file).digest("hex").slice(0, 24), parts = Math.ceil(file.length / PART), box = db().collection(BOX);
  for (let i = 0; i < parts; i += 1) await box.doc(`${id}_${i}`).set({ data: file.subarray(i * PART, (i + 1) * PART).toString("base64") });
  // If a published record has new words, it goes back to review. New words are never shown without the Founder.
  if (old) {
    const sum = (e: Entry) => JSON.stringify([e.title, e.text ?? "", e.f]), changed = new Set(next.entries.filter((e) => old.byId.has(e.id) && sum(old.byId.get(e.id)!) !== sum(e)).map((e) => e.id));
    for (const g of old.gurus) await db().runTransaction(async (tx) => { const ref = box.doc(`marks_${g.slug}`), marks = { ...(((await tx.get(ref)).data() as { marks?: Record<string, Mark> } | undefined)?.marks ?? {}) }; let any = false; for (const k of Object.keys(marks)) if (changed.has(k) && ["published", "approved"].includes(marks[k].s ?? "")) { marks[k] = { ...(marks[k].h ? { h: true as const } : {}), s: "review" }; any = true; } if (any) tx.set(ref, { marks, changedAt: new Date().toISOString() }); });
  }
  await box.doc("settings").set({ file: id, parts, entries: next.entries.length, uploadedAt: new Date().toISOString() }, { merge: true });
  const before = old?.list.length ?? 0; forgetGurus(); await load();
  return { settings: await readSettings(), added: next.entries.length - before };
}

export type Step = { guru: string; /** One or more records, one chapter with its records, or everything for this Guru. */ ids?: string[]; chapter?: string; all?: boolean; to?: Status; hide?: boolean; override?: boolean };
/** Moves records along, hides them or shows them. Publishing needs approval first, unless the Founder says otherwise; then visitors see a draft label. */
export async function move(founder: boolean, step: Step): Promise<{ done: number; skipped: number }> {
  only(founder);
  const p = await load(), mine = p?.list.filter((e) => e.guru === step.guru) ?? [], head = step.chapter ? p?.byId.get(step.chapter) : null;
  if (step.to !== undefined && !STATUSES.includes(step.to)) throw new Refused("That is not a step.");
  if (step.to === undefined && typeof step.hide !== "boolean") throw new Refused("Nothing was chosen.");
  // Where a batch has several chapters, its records go with the first one.
  const chapters = mine.filter((e) => e.kind === "chapter" && e.batch === head?.batch);
  const chosen = step.ids ? mine.filter((e) => step.ids!.includes(e.id)) : head && head.guru === step.guru ? [head, ...(chapters[0] === head ? mine.filter((e) => e.batch === head.batch && e.kind !== "chapter" && !NOTES.includes(e.kind)) : [])] : step.all === true ? mine.filter((e) => !NOTES.includes(e.kind)) : [];
  if (!chosen.length) throw new Refused("Nothing was chosen.");
  let done = 0, skipped = 0;
  await db().runTransaction(async (tx) => {
    const ref = db().collection(BOX).doc(`marks_${step.guru}`), log = db().collection(BOX).doc(`log_${step.guru}`), [snap, old] = [await tx.get(ref), await tx.get(log)], marks = { ...((snap.data() as { marks?: Record<string, Mark> } | undefined)?.marks ?? {}) };
    done = skipped = 0;
    for (const e of chosen) {
      const now: Mark = { ...marks[e.id] }, was = statusOf(e, now);
      if (typeof step.hide === "boolean") { if (step.hide) now.h = true; else delete now.h; }
      if (step.to === "published") {
        const ready = was === "approved" && !e.warn;
        if (was === "published") { done += 1; marks[e.id] = now; continue; }
        if (!ready && !step.override) { skipped += 1; continue; }
        now.s = "published"; if (ready) delete now.d; else now.d = true;
      } else if (step.to) { now.s = step.to; delete now.d; }
      marks[e.id] = now; done += 1;
    }
    if (!done) return;
    const entry = { at: new Date().toISOString(), what: step.ids ? step.ids.slice(0, 5).join(", ") : step.chapter ?? "everything", to: step.to ?? null, hide: step.hide ?? null, override: step.override === true, count: done };
    tx.set(ref, { marks, changedAt: entry.at }); tx.set(log, { entries: [...((old.data() as { entries?: object[] } | undefined)?.entries ?? []), entry].slice(-300) });
  });
  if (!done && skipped) throw new Refused(step.ids?.length === 1 ? "This record is not approved yet, or has an open problem. Approve it first, or publish it as a draft." : `None of these ${skipped} records is approved yet. Approve them first, or publish them as drafts.`);
  return { done, skipped };
}
export async function saveEdit(founder: boolean, id: string, set: Record<string, unknown>, /** The words come from the paragraph editor and are kept letter for letter. */ exact = false): Promise<EntryView | null> {
  only(founder);
  const e = (await load())?.byId.get(id);
  if (!e) throw new Refused("That record is not here.");
  const original: Record<string, string> = { title: e.title, text: e.text ?? "", ...Object.fromEntries(e.f.map(([, v], i) => [`f${i}`, v])) };
  const changes = Object.entries(set).slice(0, 30).map(([field, raw]) => {
    if (!Object.hasOwn(original, field)) throw new Refused("That cannot be changed here.");
    if (e.kind === "gurbani" && field !== "f0") throw new Refused("Gurbani and its reference cannot be changed here. Only the plain sense can.");
    if (raw !== null && typeof raw !== "string") throw new Refused("Write some words.");
    const value = raw === null ? null : exact ? raw : raw.normalize("NFC").replace(/\r/g, "").trim();
    if (value !== null && value.length > 300_000) throw new Refused("This is too long to save as one piece.");
    if (field === "title" && value === "") throw new Refused("A record needs a title.");
    return { field, value: value === original[field] ? null : value };
  });
  const ref = db().collection(EDITS).doc(id);
  await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref), now = (snap.exists ? snap.data() : { id, set: {}, history: [] }) as Edit, next = { ...now.set }, log: Change[] = [];
    for (const c of changes) { const before = next[c.field] ?? null; if (before === c.value) continue; if (c.value === null) delete next[c.field]; else next[c.field] = c.value; const cut = (s: string | null) => (s === null ? null : s.slice(0, 4000)); log.push({ at: new Date().toISOString(), field: c.field, before: cut(before), after: cut(c.value) }); }
    if (log.length) tx.set(ref, { id, set: next, history: [...now.history, ...log].slice(-30) });
  });
  return (await entryPage(true, e.guru, id))?.entry ?? null;
}
