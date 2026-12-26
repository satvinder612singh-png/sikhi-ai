import "server-only";

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type {
  CorrectionDecision,
  CorrectionHistoryEntry,
  EditorialCorrection,
  HistoricalClaim,
  ResearchDocumentRecord,
  SourceVerificationItem,
} from "@/lib/knowledge/schema";

/**
 * The founder's own decisions, kept in `editorial-state.json` in the private research folder.
 * Imports never write this file, and nothing here is sent to the public site.
 */
export interface EditorialState {
  version: 1;
  claims: Record<string, HistoricalClaim>;
  documents: Record<string, Partial<ResearchDocumentRecord>>;
  verification: Record<string, SourceVerificationItem>;
  corrections: Record<string, { decision: CorrectionDecision; replacement: string | null; placeInText: boolean; note: string | null; proposalHash: string; history: CorrectionHistoryEntry[] }>;
  /** The founder’s own changes to chapters, kept apart from the text they change. */
  edits?: Record<string, EditorialCorrection>;
}

const EMPTY = (): EditorialState => ({ version: 1, claims: {}, documents: {}, verification: {}, corrections: {} });

export const privateCorpusDir = () => process.env.KHOJI_PRIVATE_CORPUS_DIR?.trim() || path.join(process.cwd(), "data/private/khoji-research");
const stateFile = () => path.join(privateCorpusDir(), "editorial-state.json");

let cached: { file: string; stamp: number; state: EditorialState } | null = null;

export function readEditorialState(): EditorialState {
  const file = stateFile();
  const stamp = fs.existsSync(file) ? fs.statSync(file).mtimeMs : 0;
  if (cached && cached.file === file && cached.stamp === stamp) return cached.state;
  // A damaged file must stop the reader, not look like “no decisions”: a later save would then erase them all.
  const state = stamp ? { ...EMPTY(), ...(JSON.parse(fs.readFileSync(file, "utf8")) as EditorialState) } : EMPTY();
  cached = { file, stamp, state };
  return state;
}

export function updateEditorialState(change: (state: EditorialState) => void): void {
  const file = stateFile();
  if (!fs.existsSync(path.dirname(file))) throw new Error("The private research folder was not found, so nothing can be saved.");
  const state = structuredClone(readEditorialState());
  change(state);
  if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.previous`);
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(state, null, 1), "utf8");
  fs.renameSync(`${file}.tmp`, file);
  cached = null;
}

const proposalHash = (c: EditorialCorrection) =>
  crypto.createHash("sha256").update(JSON.stringify([c.originalPassage, c.problem, c.proposedReplacement])).digest("hex").slice(0, 16);

/** Adds each saved decision to its correction. A proposal that changed after the decision is marked, not decided again. */
export function decorateCorrections(corrections: EditorialCorrection[]): EditorialCorrection[] {
  const saved = readEditorialState().corrections;
  return corrections.map((c) => {
    const s = saved[c.id];
    return s
      ? { ...c, decision: s.decision, replacement: s.replacement, placeInText: s.placeInText, decisionNote: s.note, history: s.history, proposalChanged: s.proposalHash !== proposalHash(c) }
      : { ...c, decision: "proposed", replacement: c.proposedReplacement, placeInText: c.replacementIsText, decisionNote: null, history: [], proposalChanged: false };
  });
}

export const CORRECTION_ACTIONS = ["accept", "reject", "edit", "investigate", "await", "restore", "reopen"] as const;
export type CorrectionAction = (typeof CORRECTION_ACTIONS)[number];

const NEXT: Record<Exclude<CorrectionAction, "edit" | "restore">, CorrectionDecision> = {
  accept: "accepted", reject: "rejected", investigate: "needs_investigation", await: "awaiting_verification", reopen: "proposed",
};

export interface CorrectionRequest {
  action: CorrectionAction;
  replacement?: string | null;
  note?: string | null;
  /** The person's own statement that they checked the words against Sri Guru Granth Sahib Ji or the Vaaran. */
  gurbaniChecked?: boolean;
  /** True when the replacement is the exact new wording, so a reviewed copy may use it in place of the passage. */
  placeInText?: boolean;
  /** For “restore”: which entry of the history to go back to. */
  version?: number;
}

/** Records one decision. Every earlier state stays in the history, so any of them can be brought back. */
export function decideCorrection(correction: EditorialCorrection, request: CorrectionRequest, actor: string): EditorialCorrection {
  const history = correction.history ?? [];
  let decision = correction.decision ?? "proposed", replacement = correction.replacement ?? correction.proposedReplacement, note = request.note?.trim() || null;
  const placeInText = request.placeInText ?? correction.placeInText ?? correction.replacementIsText;

  if (request.action === "restore") {
    const target = history[request.version ?? -1];
    if (!target) throw new Error("That earlier version was not found.");
    decision = target.decision; replacement = target.replacement; note = note ?? target.note;
  } else if (request.action === "edit") {
    if (!request.replacement?.trim()) throw new Error("Write the replacement text first.");
    // Changed words need a new decision, so an accepted correction goes back to “proposed”.
    replacement = request.replacement.trim(); decision = "proposed";
  } else {
    decision = NEXT[request.action];
    if (request.action === "accept" && !replacement?.trim()) throw new Error("There is no replacement text to accept. Edit the replacement first.");
  }
  // Edited words can bring Gurmukhi into a correction that had none, so the words themselves are looked at too.
  if (decision === "accepted" && (correction.touchesGurbani || /[\u0A00-\u0A7F]/.test(replacement ?? "")) && request.gurbaniChecked !== true) {
    throw new Error("This correction touches Gurbani or its reference. Confirm that you checked it against the source yourself.");
  }
  if ((request.action === "reject" || request.action === "investigate") && !note) throw new Error("Add a short note so the reason is kept.");

  const first: CorrectionHistoryEntry[] = history.length ? history : [{ at: new Date().toISOString(), actor: "import", action: "proposed by the audit", decision: "proposed", replacement: correction.proposedReplacement, note: null }];
  const next: CorrectionHistoryEntry[] = [...first, { at: new Date().toISOString(), actor, action: request.action, decision, replacement, note }];
  updateEditorialState((s) => { s.corrections[correction.id] = { decision, replacement, placeInText, note, proposalHash: proposalHash(correction), history: next }; });
  return { ...correction, decision, replacement, placeInText, decisionNote: note, history: next, proposalChanged: false };
}

/**
 * A reviewed copy: the original with accepted replacements put in place. The original text is never changed.
 * A replacement is placed only when its passage stands in the chapter exactly once and the words are a plain swap;
 * the rest are listed so an editor can place them by hand.
 */
export function reviewedCopy(markdown: string, corrections: EditorialCorrection[]): { markdown: string; placed: string[]; byHand: string[] } {
  const accepted = corrections.filter((c) => c.decision === "accepted" && c.replacement);
  const swaps: { start: number; end: number; text: string; id: string }[] = [], byHand: string[] = [];
  for (const c of accepted) {
    const only = c.placeInText && c.passages.length === 1 && c.passages[0].count === 1 ? c.passages[0] : null;
    if (only && !swaps.some((s) => only.start < s.end && only.end > s.start)) swaps.push({ start: only.start, end: only.end, text: c.replacement!, id: c.id });
    else byHand.push(c.id);
  }
  let out = markdown;
  for (const s of swaps.sort((a, b) => b.start - a.start)) out = out.slice(0, s.start) + s.text + out.slice(s.end);
  return { markdown: out, placed: swaps.map((s) => s.id).sort(), byHand };
}
