import "server-only";

import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import type { Firestore } from "firebase-admin/firestore";
import { Refused } from "@/lib/founder/access";
import { bucket, everyAnswer, everyDraft, getBytes, history, listItems, liveRef, pack, SAFE } from "./store";

/** The Founder's research and writing in other parts of the website. Member accounts, messages and anything personal are not in this list. */
export const PLACES = ["guru_research", "guru_research_edits", "khoji_items", "khoji_texts", "khoji_log", "khoji_one", "khoji_one_added", "khoji_one_log", "khoji_one_texts", "khoji_one_drafts", "dictionary_private", "dictionary_edits", "founder_articles"] as const;
const clean = (x: unknown): unknown => (x === null || typeof x !== "object" ? x : Buffer.isBuffer(x) || x instanceof Uint8Array ? { base64: Buffer.from(x).toString("base64") } : typeof (x as { toDate?: unknown }).toDate === "function" ? (x as { toDate: () => Date }).toDate().toISOString() : Array.isArray(x) ? x.map(clean) : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, clean(v)])));
/** One place of the database, a few records at a time. */
export async function readPlace(db: Firestore, place: string, from: number): Promise<{ rows: { id: string; data: unknown }[]; next: number | null }> {
  if (!(PLACES as readonly string[]).includes(place)) throw new Refused("That place is not part of the research."); const refs = (await db.collection(place).select().get()).docs.map((d) => d.id).sort(), rows: { id: string; data: unknown }[] = []; let size = 0, i = from;
  while (i < refs.length && size < 5_000_000 && rows.length < 300) { const l = refs.slice(i, i + 20), got = await Promise.all(l.map((id) => db.collection(place).doc(id).get())); for (const d of got) if (d.exists) { const data = clean(d.data()); size += JSON.stringify(data).length; rows.push({ id: d.id, data }); } i += l.length; }
  return { rows, next: i < refs.length ? i : null };
}

type Known = { shas: string[]; days: string[] };
const KNOWN = `${SAFE}known.gz`, KEEP = 8;
/**
 * A copy of the desk in file storage, apart from the database. Words that were copied once are not copied again, so it stays small.
 * It is done a part at a time while the desk is open. No paid service runs for it.
 */
export async function copyDesk(db: Firestore): Promise<{ left: number; at?: string }> {
  const b = bucket(), save = (name: string, data: Buffer) => b.file(name).save(data, { resumable: false, contentType: "application/octet-stream", metadata: { cacheControl: "private, no-store" } }), has = (await b.file(KNOWN).exists())[0], known: Known = has ? (JSON.parse(gunzipSync((await b.file(KNOWN).download())[0]).toString("utf8")) as Known) : { shas: [], days: [] };
  const { items } = await listItems(db), past = await history(db, items.map((i) => i.id)), done = new Set(known.shas), all = [...new Set([...items.flatMap((i) => [i.sha, ...(i.ask ? [i.ask.sha] : [])]), ...Object.values(past).flatMap((v) => v.map((x) => x.sha))])].filter((s) => !done.has(s)), part = all.slice(0, 120);
  for (let i = 0; i < part.length; i += 10) await Promise.all(part.slice(i, i + 10).map(async (sha) => { const data = await getBytes(db, sha); if (!data) throw new Error(`Words are missing: ${sha}`); await save(`${SAFE}words/${sha}.gz`, data); done.add(sha); }));
  if (part.length) { known.shas = [...done]; await save(KNOWN, pack(JSON.stringify(known))); } if (all.length > part.length) return { left: all.length - part.length };
  const at = new Date().toISOString(), day = `${SAFE}desk-${at.slice(0, 19).replace(/[-:T]/g, "")}.gz`, data = pack(JSON.stringify({ at, items, versions: past, drafts: await everyDraft(db), answers: await everyAnswer(db) })); await save(day, data);
  // It is read back and compared before it counts as a backup.
  const again = (await b.file(day).download())[0], sum = (x: Buffer) => createHash("sha256").update(x).digest("hex"); if (sum(again) !== sum(data)) throw new Error("The backup could not be read back.");
  known.days.push(day); for (const old of known.days.splice(0, Math.max(0, known.days.length - KEEP))) await b.file(old).delete().catch(() => {}); await save(KNOWN, pack(JSON.stringify(known))); await liveRef(db).set({ backup: at }, { merge: true }); return { left: 0, at };
}
