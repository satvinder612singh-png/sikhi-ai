/**
 * Library records, edited directly by the Founder. Every change keeps the details it replaced, so it can be undone.
 * A record that someone else reviewed loses that label when its details change: the review was of the earlier details.
 */
import crypto from "node:crypto";
import { Timestamp, type DocumentReference, type Firestore } from "firebase-admin/firestore";
import { sanitizeSafeExternalUrl } from "@/lib/citations";
import { writeServerModerationLog } from "@/lib/firebase/admin";
import { invalidatePublicContentCache } from "@/lib/public-content-cache";
import { DEFAULT_PURATAN_WORKS, type PuratanLibraryWorkRecord } from "@/lib/puratan-library";
import { docToLibraryWork } from "@/lib/puratan-library-server";
import { Refused, type Founder } from "./access";
import { LIBRARY_FIELDS, type LibraryDetails, type LibraryListItem, type OpenLibraryRecord } from "./library-fields";

const LIBRARY = "puratan_library", KEPT = 30;
const detailsOf = (w: PuratanLibraryWorkRecord): LibraryDetails => Object.fromEntries(LIBRARY_FIELDS.map((f) => [f.key, String((w as unknown as Record<string, unknown>)[f.key] ?? "")]));
const isReviewed = (w: PuratanLibraryWorkRecord) => w.review_kind === "independent_scholarly_review";
/** Changes with every write, so a form opened on an older state cannot overwrite a newer one. */
const stampOf = (w: PuratanLibraryWorkRecord) => crypto.createHash("sha256").update(JSON.stringify([detailsOf(w), w.status, w.review_kind ?? null])).digest("hex").slice(0, 16);

export async function listLibrary(db: Firestore): Promise<LibraryListItem[]> {
  const works = new Map(DEFAULT_PURATAN_WORKS.map((w) => [w.id, w]));
  for (const d of (await db.collection(LIBRARY).get()).docs) { const w = docToLibraryWork(d.id, d.data()); works.set(w.id, w); }
  return [...works.values()].map((w) => ({ id: w.id, title: w.title_english, author: w.author, category: w.category, status: w.status, reviewed: isReviewed(w), waiting: Boolean(w.pending_revision), updated_at: w.updated_at ?? "" })).sort((a, b) => a.title.localeCompare(b.title));
}

async function find(db: Firestore, id: string): Promise<{ ref: DocumentReference; seed: PuratanLibraryWorkRecord | undefined }> {
  if (!id || id.length > 160 || id.includes("/")) throw new Refused("That library record was not found.", 404);
  const records = db.collection(LIBRARY), own = await records.doc(id).get();
  if (own.exists) return { ref: own.ref, seed: undefined };
  const bySlug = (await records.where("slug", "==", id).limit(1).get()).docs[0];
  if (bySlug) return { ref: bySlug.ref, seed: undefined };
  const seed = DEFAULT_PURATAN_WORKS.find((w) => w.id === id || w.slug === id);
  if (!seed) throw new Refused("That library record was not found.", 404);
  return { ref: records.doc(seed.id), seed };
}

export async function openLibraryRecord(db: Firestore, id: string): Promise<OpenLibraryRecord> {
  const { ref, seed } = await find(db, id), snap = await ref.get(), work = snap.exists ? docToLibraryWork(snap.id, snap.data()!) : seed!;
  const versions = await ref.collection("versions").orderBy("at", "desc").limit(KEPT).get();
  return { id: work.id, slug: work.slug, status: work.status, reviewed: isReviewed(work), stamp: stampOf(work), details: detailsOf(work), versions: versions.docs.map((d) => ({ id: d.id, at: String(d.get("at")), note: String(d.get("note") ?? "") })) };
}

function clean(raw: unknown): Partial<LibraryDetails> {
  const given = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}, out: Partial<LibraryDetails> = {};
  for (const f of LIBRARY_FIELDS) {
    if (typeof given[f.key] !== "string") continue;
    const value = (given[f.key] as string).replace(/\r\n?/g, "\n").trim();
    if (f.required && !value) throw new Refused(`“${f.label}” is needed.`);
    if (value.length > f.max) throw new Refused(`“${f.label}” is longer than ${f.max} characters.`);
    if (f.kind === "choice" && !f.options!.some(([v]) => v === value)) throw new Refused(`Choose one of the options for “${f.label}”.`);
    if (f.kind === "link" && value && !sanitizeSafeExternalUrl(value)) throw new Refused("The address must be a full web address that starts with https://.");
    out[f.key] = value;
  }
  return out;
}

type Change = { patch: Record<string, unknown>; note: string; log: string };
async function write(db: Firestore, founder: Founder, id: string, stamp: string | null, change: (work: PuratanLibraryWorkRecord, stored: Record<string, unknown> | undefined) => Change | null): Promise<void> {
  const { ref, seed } = await find(db, id);
  const done = await db.runTransaction(async (t) => {
    const snap = await t.get(ref), stored = snap.exists ? snap.data()! : undefined, work = stored ? docToLibraryWork(snap.id, stored) : seed!;
    if (stamp !== null && stamp !== stampOf(work)) throw new Refused("This record was changed somewhere else since you opened it. Open it again to see the latest details.", 409, { conflict: true });
    const next = change(work, stored);
    if (!next) return null;
    const at = Timestamp.now();
    t.create(ref.collection("versions").doc(crypto.randomUUID()), { at: at.toDate().toISOString(), by: founder.uid, note: next.note, details: detailsOf(work), status: work.status, reviewed: isReviewed(work) });
    if (stored) t.update(ref, { ...next.patch, updated_at: at }); else t.create(ref, { ...work, ...next.patch, updated_at: at });
    return { log: next.log, id: work.id };
  });
  if (!done) return;
  await invalidatePublicContentCache("library", "universal_search");
  await writeServerModerationLog({ action: "founder_edit_library", targetType: "puratan_library", targetId: done.id, reason: done.log, moderatorUid: founder.uid, moderatorName: founder.name, moderatorRole: "founder", reversible: true });
}
function changed(work: PuratanLibraryWorkRecord, details: Partial<LibraryDetails>, founder: Founder): { keys: string[]; patch: Record<string, unknown> } {
  const before = detailsOf(work), keys = Object.keys(details).filter((k) => details[k] !== before[k]);
  const patch: Record<string, unknown> = Object.fromEntries(keys.map((k) => [k, k === "source_url" ? details[k] || null : details[k]]));
  if (keys.includes("source_url")) patch.pdf_embed_url = null;
  if (keys.length && isReviewed(work)) Object.assign(patch, { review_kind: "administrative_publication", independently_reviewed: false, reviewed_by_uid: founder.uid, reviewed_by_name: founder.name, reviewed_at: Timestamp.now() });
  return { keys, patch };
}
const named = (keys: string[]) => LIBRARY_FIELDS.filter((f) => keys.includes(f.key)).map((f) => f.label.toLowerCase()).join(", ");

export async function saveLibraryRecord(db: Firestore, founder: Founder, id: string, raw: unknown, stamp: string): Promise<void> {
  const details = clean(raw);
  await write(db, founder, id, stamp, (work) => { const { keys, patch } = changed(work, details, founder); return keys.length ? { patch, note: `Before changing: ${named(keys)}`, log: `Changed ${named(keys)} of “${work.title_english}”` } : null; });
}
export async function restoreLibraryRecord(db: Firestore, founder: Founder, id: string, versionId: string): Promise<void> {
  const { ref } = await find(db, id), version = /^[\w-]{1,64}$/.test(versionId) ? (await ref.collection("versions").doc(versionId).get()).data() : undefined;
  if (!version) throw new Refused("That version was not found.", 404);
  await write(db, founder, id, null, (work) => { const { keys, patch } = changed(work, version.details as LibraryDetails, founder); return keys.length ? { patch, note: "Before going back to earlier details", log: `Put earlier details back for “${work.title_english}”` } : null; });
}
/** Hides a record from the public library, or shows it again. A record that was never approved goes back to waiting for review. */
export async function showLibraryRecord(db: Firestore, founder: Founder, id: string, shown: boolean): Promise<void> {
  const builtIn = DEFAULT_PURATAN_WORKS.some((w) => w.id === id || w.slug === id);
  await write(db, founder, id, null, (work, stored) => {
    if (shown === (work.status !== "hidden")) return null;
    const back = stored?.hidden_from === "pending_review" || !(stored?.hidden_from === "approved" || work.reviewed_by_uid || builtIn) ? "pending_review" : "approved";
    return { patch: shown ? { status: back, hidden_from: null } : { status: "hidden", hidden_from: work.status }, note: shown ? "Before showing it again" : "Before hiding it", log: `${shown ? "Showed" : "Hid"} “${work.title_english}”` };
  });
}
