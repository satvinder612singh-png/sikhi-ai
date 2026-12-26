import "server-only";

import { fetchBaniDbJson, normalizeBaniDbVerse } from "@/lib/banidb";
import { changedStretch, lettersOf, quotedGurmukhi } from "@/lib/knowledge/chapter-blocks";
import { decideCorrection, readEditorialState, updateEditorialState } from "@/lib/knowledge/editorial-state";
import type { EditorialCorrection, ResearchDocumentRecord } from "@/lib/knowledge/schema";

/**
 * The founder's own changes to a chapter. Each is kept as a correction beside the original, never inside it, so it can
 * be compared, undone or set aside like any other. Gurbani is only taken from BaniDB: typed Gurbani is refused.
 */
export interface EditRequest {
  slug: string; start: number; end: number; original: string; text: string; reason?: string | null;
  /** Shabads the new lines were picked from. The server reads them again and compares. */
  shabads?: number[];
  accept?: boolean; gurbaniChecked?: boolean;
}
export type ReadShabad = (id: number) => Promise<string[] | null>;

/** A reference to scripture. A changed number counts too, so the words just before it are read with it. */
const REFERENCE = /\b(Angs?|SGGS|Pannaa?|Pauri|Vaar|Shabad|Mahalla)\b|ਅੰਗ/i;
const near = (t: string, from: number, to: number) => t.slice(Math.max(0, from - 28), to + 6);

const fromBaniDb: ReadShabad = async (id) => {
  const data = await fetchBaniDbJson(`https://api.banidb.com/v2/shabads/${id}`);
  return Array.isArray(data?.verses) && data.verses.length ? data.verses.map((v: unknown) => normalizeBaniDbVerse(v, data.shabadInfo).gurmukhiUnicode) : null;
};

/** Every quotation in the new text must already stand in the old text or be word for word in a picked shabad. */
export async function checkGurbani(before: string, after: string, shabads: number[], read: ReadShabad = fromBaniDb): Promise<void> {
  const old = lettersOf(before), fresh = quotedGurmukhi(after).filter((q) => !old.includes(lettersOf(q.text)));
  if (!fresh.length) return;
  if (!shabads.length) throw new Error("Gurbani can't be typed here. Use “Find the right shabad” and pick the lines, so every letter comes from the source.");
  const texts: string[] = [];
  for (const id of [...new Set(shabads)].slice(0, 6)) { const lines = await read(id); if (!lines) throw new Error("The shabad could not be checked against BaniDB just now. Nothing was saved. Try again when you are online."); texts.push(lettersOf(lines.join(" "))); }
  const wrong = fresh.find((q) => !texts.some((t) => t.includes(lettersOf(q.text))));
  if (wrong) throw new Error("One Gurbani line does not match the shabad you picked. Pick the lines again instead of changing them by hand.");
}

/** Edits as corrections. If a newer import moved the passage, it is found again; if it is gone, it is left for the founder to place. */
export function founderEdits(documents: ResearchDocumentRecord[]): EditorialCorrection[] {
  const docs = new Map(documents.map((d) => [d.slug, d.fullMarkdown]));
  return Object.values(readEditorialState().edits ?? {}).map((e) => {
    const md = e.documentSlug ? docs.get(e.documentSlug) : undefined, p = e.passages[0];
    if (md === undefined || !p || md.slice(p.start, p.end) === p.text) return e;
    const first = md.indexOf(p.text), again = first < 0 ? -1 : md.indexOf(p.text, first + 1);
    return { ...e, passages: first < 0 ? [{ ...p, count: 0, start: -1, end: -1 }] : [{ ...p, count: again < 0 ? 1 : 2, start: first, end: first + p.text.length }] };
  });
}

export async function saveFounderEdit(doc: ResearchDocumentRecord, all: EditorialCorrection[], r: EditRequest, actor: string, read?: ReadShabad): Promise<EditorialCorrection> {
  if (typeof r.text !== "string" || typeof r.original !== "string" || r.text.length > 20000) throw new Error("Write the new text first.");
  if (doc.fullMarkdown.slice(r.start, r.end) !== r.original) throw new Error("This chapter changed since you opened it. Reload the page and make the edit again.");
  const part = changedStretch(r.original, r.text);
  if (!part) throw new Error("Nothing was changed.");
  if (!part.text.trim()) throw new Error("To take words out, leave at least one word beside them in place.");
  await checkGurbani(r.original, r.text, (r.shabads ?? []).filter((n) => Number.isInteger(n) && n > 0), read);
  const start = r.start + part.from, end = r.start + part.to, was = doc.fullMarkdown.slice(start, end);
  const clash = all.find((c) => c.documentSlug === doc.slug && c.decision === "accepted" && c.placeInText && c.passages.some((p) => p.count === 1 && p.start < end && p.end > start));
  if (clash) throw new Error(`An accepted correction (${clash.id}) already changes these words. Edit that one, or reopen it first.`);
  const touches = quotedGurmukhi(was).length > 0 || quotedGurmukhi(part.text).length > 0 || REFERENCE.test(`${was}\n${part.text}`) || REFERENCE.test(near(r.original, part.from, part.to)) || REFERENCE.test(near(r.text, part.from, part.from + part.text.length));
  if (r.accept && touches && r.gurbaniChecked !== true) throw new Error("This touches Gurbani or its reference. Confirm that you checked it yourself, or save it for later.");
  const numbers = Object.keys(readEditorialState().edits ?? {}).map((k) => Number(k.slice(2))), id = `F-${String(Math.max(0, ...numbers) + 1).padStart(3, "0")}`;
  const edit: EditorialCorrection = {
    id, kind: "error", auditIds: [], registerSlug: "founder", auditSlug: null, documentSlug: doc.slug, section: null, originalPassage: was, passages: [{ text: was, count: 1, start, end }],
    problem: r.reason?.trim() || "Changed by you", proposedReplacement: part.text, replacementIsText: true, evidence: null, evidenceUrls: [...new Set(part.text.match(/https?:\/\/[^\s)|<>\]]+/g) ?? [])], evidenceAvailability: "none-given",
    evidenceBarrier: null, closureAction: null, outstandingId: null, priority: "P2", registerStatus: null, claimIds: [], claimRefs: [], touchesGurbani: touches,
  };
  updateEditorialState((s) => { s.edits = { ...(s.edits ?? {}), [id]: edit }; });
  return r.accept ? decideCorrection(edit, { action: "accept", note: r.reason, gurbaniChecked: r.gurbaniChecked, placeInText: true }, actor) : { ...edit, decision: "proposed", replacement: part.text, placeInText: true, history: [] };
}
