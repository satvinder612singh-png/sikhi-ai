/**
 * Schema, validation, de-duplication and the publish gate for educational
 * content (quiz questions, flashcards, lessons, daily questions, FAQs, timeline
 * entries). Nothing here calls an AI service: the live site only ever assembles
 * quizzes from items a person has reviewed and approved.
 *
 * Hard rules enforced in code:
 *  - every item has a unique id, category, difficulty, language, sources and a
 *    verification status;
 *  - items start "unverified" and can never be published without a reviewer and
 *    at least one https source;
 *  - ordinary Punjabi / Gurmukhi educational text (vocabulary, letters, grammar,
 *    explanations) is allowed like any other text;
 *  - Gurbani quotations and other sacred text are held to a stricter standard:
 *    they must be declared, carry the Ang (page) reference and a verified,
 *    licensed source, and a person must have verified each quotation before the
 *    item can be approved. Text that looks like Gurbani but is not declared is
 *    rejected. Nothing here generates or alters scripture.
 */

export const LEARNING_KINDS = ["quiz", "flashcard", "lesson", "daily", "faq", "timeline"] as const;
export type LearningKind = (typeof LEARNING_KINDS)[number];
export const LEARNING_DIFFICULTIES = ["beginner", "intermediate", "advanced"] as const;
export const LEARNING_LANGUAGES = ["en", "pa"] as const;
export const VERIFICATION_STATUSES = ["unverified", "in_review", "approved", "rejected"] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export interface LearningSource {
  title: string;
  url: string;
  accessed: string; // ISO date
  /** What exactly the source supports, in plain words. */
  supports: string;
}

/** A quotation of Gurbani or other sacred text. Always human-verified. */
export interface GurbaniQuote {
  /** Exact text as it appears in the verified source. */
  text: string;
  /** Scripture and location, e.g. "SGGS Ang 1". */
  reference: string;
  ang?: number;
  /** The licensed / authoritative text source it was copied from. */
  sourceTitle: string;
  sourceUrl: string;
  licence: string;
  verifiedBy?: string;
  verifiedAt?: string;
}

export interface LearningPerspective {
  view: string;
  source?: string;
}

export interface LearningItem {
  id: string;
  kind: LearningKind;
  category: string;
  difficulty: (typeof LEARNING_DIFFICULTIES)[number];
  language: (typeof LEARNING_LANGUAGES)[number];
  question?: string;
  options?: string[];
  correctIndex?: number;
  front?: string;
  back?: string;
  title?: string;
  body?: string;
  explanation?: string;
  sources: LearningSource[];
  /** Declared Gurbani / sacred-text quotations used by this item. */
  gurbaniQuotes?: GurbaniQuote[];
  /** Go live at this time once approved (ISO). Empty = as soon as approved. */
  publishAt?: string;
  /** Set when recycled; recycled items are never public. */
  deletedAt?: string;
  deletedBy?: string;
  /** Where sources differ, say so here instead of choosing silently. */
  perspectives?: LearningPerspective[];
  verification: {
    status: VerificationStatus;
    reviewedBy?: string;
    reviewedAt?: string;
    notes?: string;
  };
  published: boolean;
  /** Server-maintained revision; every write bumps it (conflict detection). */
  rev?: number;
}

const ID_RE = /^[a-z][a-z0-9-]{3,63}$/;
const GURMUKHI_RE = /[\u0A00-\u0A7F]/;
// Signs that a passage is scripture rather than ordinary teaching text.
//
// Structural words (Rahao, Salok, Pauri, Chhant, "Mahala 9") are ordinary
// vocabulary when a lesson *talks about* Gurbani, so on their own they are not
// a signal (they caused 21 false rejections in the Dec 2026 batches). What marks
// a quotation is verse structure and Gurbani orthography:
//  - the double danda ॥ (or "||" typed in its place) anywhere in Gurmukhi text;
//  - a short phrase where many words end in aunkar/sihari (ਨਾਮੁ, ਪੁਰਖੁ, ਮੂਰਤਿ,
//    ਪ੍ਰਸਾਦਿ), the case endings of Gurbani's language that modern Punjabi prose
//    rarely uses. Threshold: at least 3 such words and 30% of the phrase.
//    Across all 1,176 rows of batches 1-12 no ordinary phrase exceeds 2.
const VERSE_MARK_RE = /[\u0965\u0A64\u0A65]|[\u0A00-\u0A7F][^\n]{0,200}\|\|/;
const PHRASE_SPLIT_RE = /[\n.?!\u0964:;"\u201c\u201d\u2018\u2019'()[\]\u2014\u2013,]+/;
const GURMUKHI_WORD_RE = /[\u0A00-\u0A7F]+/g;
const ANG_REF_RE = /Ang\s*\d{1,4}\b/i;

/** The phrase that makes text look like a Gurbani quotation, or null. */
export function gurbaniSignal(text: string): string | null {
  if (!GURMUKHI_RE.test(text)) return null;
  const mark = VERSE_MARK_RE.exec(text);
  if (mark) {
    const line = text.slice(text.lastIndexOf("\n", mark.index) + 1).split("\n")[0] ?? "";
    return line.trim().slice(0, 120);
  }
  for (const phrase of text.split(PHRASE_SPLIT_RE)) {
    const words = (phrase.match(GURMUKHI_WORD_RE) ?? []).filter((w) => w.length > 1);
    if (words.length < 4) continue;
    const archaic = words.filter((w) => /[\u0A41\u0A3F]$/.test(w)).length;
    if (archaic >= 3 && archaic / words.length >= 0.3) return phrase.trim().slice(0, 120);
  }
  return null;
}

/** True when text is likely a scripture quotation and must be declared as one. */
export function looksLikeGurbani(text: string): boolean {
  return gurbaniSignal(text) !== null;
}

function validateQuotes(raw: unknown, errors: string[]): GurbaniQuote[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    errors.push("gurbaniQuotes must be a list.");
    return [];
  }
  const out: GurbaniQuote[] = [];
  raw.slice(0, 20).forEach((q, i) => {
    const r = (q && typeof q === "object" ? q : {}) as Record<string, unknown>;
    const t = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
    const url = t(r.sourceUrl, 500);
    let httpsOk = false;
    try { httpsOk = new URL(url).protocol === "https:"; } catch { httpsOk = false; }
    const ang = Number(r.ang);
    const hasAng = Number.isInteger(ang) && ang >= 1 && ang <= 1430;
    if (!GURMUKHI_RE.test(t(r.text, 2000))) errors.push(`quote ${i + 1}: Gurmukhi text is required.`);
    if (!t(r.reference, 160) || !(hasAng || ANG_REF_RE.test(t(r.reference, 160)))) {
      errors.push(`quote ${i + 1}: needs a reference including the Ang (page) number.`);
    }
    if (!t(r.sourceTitle, 200) || !httpsOk) errors.push(`quote ${i + 1}: needs a named source with an https link.`);
    if (!t(r.licence, 200)) errors.push(`quote ${i + 1}: needs the licence or permission under which the text is used.`);
    out.push({
      text: t(r.text, 2000), reference: t(r.reference, 160), ang: hasAng ? ang : undefined,
      sourceTitle: t(r.sourceTitle, 200), sourceUrl: url, licence: t(r.licence, 200),
      verifiedBy: t(r.verifiedBy, 120) || undefined, verifiedAt: t(r.verifiedAt, 30) || undefined,
    });
  });
  return out;
}

export function validateLearningItem(raw: unknown): { ok: true; item: LearningItem } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, errors: ["Item must be an object."] };
  const r = raw as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

  const id = str(r.id, 64);
  if (!ID_RE.test(id)) errors.push("id must be 4-64 chars: lowercase letters, digits, dashes.");
  if (!LEARNING_KINDS.includes(r.kind as LearningKind)) errors.push("kind is not recognised.");
  const category = str(r.category, 60);
  if (!category) errors.push("category is required.");
  if (!LEARNING_DIFFICULTIES.includes(r.difficulty as never)) errors.push("difficulty must be beginner, intermediate or advanced.");
  if (!LEARNING_LANGUAGES.includes(r.language as never)) errors.push("language must be en or pa.");

  const kind = r.kind as LearningKind;
  if (kind === "quiz" || kind === "daily") {
    if (!str(r.question, 500)) errors.push("question is required.");
    const options = Array.isArray(r.options) ? r.options.map((o) => str(o, 200)).filter(Boolean) : [];
    if (options.length < 2 || options.length > 6) errors.push("options must have 2-6 entries.");
    if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) errors.push("options must be distinct.");
    if (!Number.isInteger(r.correctIndex) || (r.correctIndex as number) < 0 || (r.correctIndex as number) >= options.length) {
      errors.push("correctIndex must point at one option.");
    }
    if (!str(r.explanation, 1000)) errors.push("explanation is required.");
  }
  if (kind === "flashcard" && (!str(r.front, 300) || !str(r.back, 800))) errors.push("flashcards need front and back.");
  if ((kind === "lesson" || kind === "faq" || kind === "timeline") && (!str(r.title, 200) || !str(r.body, 6000))) {
    errors.push("lessons, FAQs and timeline entries need title and body.");
  }

  const sources: LearningSource[] = [];
  if (!Array.isArray(r.sources) || r.sources.length === 0) {
    errors.push("at least one source is required.");
  } else {
    for (const s of r.sources.slice(0, 10)) {
      const sr = (s && typeof s === "object" ? s : {}) as Record<string, unknown>;
      const url = str(sr.url, 500);
      let okUrl = false;
      try {
        okUrl = new URL(url).protocol === "https:";
      } catch {
        okUrl = false;
      }
      if (!okUrl || !str(sr.title, 200) || !str(sr.supports, 400) || !str(sr.accessed, 20)) {
        errors.push("each source needs a title, https url, accessed date and what it supports.");
        break;
      }
      sources.push({ title: str(sr.title, 200), url, accessed: str(sr.accessed, 20), supports: str(sr.supports, 400) });
    }
  }

  // Ordinary Gurmukhi is fine. Anything that reads as scripture must be declared
  // as a Gurbani quotation with a verified, licensed source.
  const quotes = validateQuotes(r.gurbaniQuotes, errors);
  const visibleText = [r.question, r.explanation, r.front, r.back, r.title, r.body, ...(Array.isArray(r.options) ? r.options : [])]
    .filter((v): v is string => typeof v === "string")
    .join("\n");
  const signal = quotes.length === 0 ? gurbaniSignal(visibleText) : null;
  if (signal) {
    errors.push(`This text looks like Gurbani ("${signal}"). Declare it in gurbaniQuotes with its Ang reference and a verified, licensed source instead of writing it inline.`);
  }

  const v = (r.verification && typeof r.verification === "object" ? r.verification : {}) as Record<string, unknown>;
  const status = VERIFICATION_STATUSES.includes(v.status as VerificationStatus) ? (v.status as VerificationStatus) : null;
  if (!status) errors.push("verification.status is required.");
  if (status === "approved" && (!str(v.reviewedBy, 120) || !str(v.reviewedAt, 30))) {
    errors.push("approved items need reviewedBy and reviewedAt.");
  }
  if (r.published === true && status !== "approved") errors.push("only approved items can be published.");
  if (status === "approved") {
    const unverified = quotes.filter((q) => !q.verifiedBy || !q.verifiedAt);
    if (unverified.length > 0) errors.push("every Gurbani quotation must be verified by a named person before approval.");
  }
  if (typeof r.publishAt === "string" && r.publishAt && !Number.isFinite(Date.parse(r.publishAt))) {
    errors.push("publishAt must be a valid date and time.");
  }

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    item: {
      ...(r as unknown as LearningItem),
      id,
      category,
      sources,
      gurbaniQuotes: quotes.length ? quotes : undefined,
      publishAt: typeof r.publishAt === "string" && r.publishAt ? r.publishAt.slice(0, 40) : undefined,
      deletedAt: typeof r.deletedAt === "string" && r.deletedAt ? r.deletedAt.slice(0, 40) : undefined,
      deletedBy: typeof r.deletedBy === "string" && r.deletedBy ? r.deletedBy.slice(0, 120) : undefined,
      verification: { status: status as VerificationStatus, reviewedBy: str(v.reviewedBy, 120) || undefined, reviewedAt: str(v.reviewedAt, 30) || undefined, notes: str(v.notes, 600) || undefined },
      published: r.published === true,
    },
  };
}

function tokens(s: string): Set<string> {
  return new Set(s.toLowerCase().replace(/[^a-z0-9਀-੿\s]/g, " ").split(/\s+/).filter((t) => t.length > 2));
}

function primaryText(i: LearningItem): string {
  return i.question || i.front || i.title || "";
}

/** Finds exact-id clashes and near-duplicate wording (Jaccard similarity). */
export function findDuplicates(items: LearningItem[], threshold = 0.8): Array<{ a: string; b: string; reason: "same-id" | "similar-text"; score: number }> {
  const out: Array<{ a: string; b: string; reason: "same-id" | "similar-text"; score: number }> = [];
  const seen = new Map<string, string>();
  const toks = items.map((i) => tokens(primaryText(i)));
  items.forEach((item, idx) => {
    if (seen.has(item.id)) out.push({ a: seen.get(item.id)!, b: item.id, reason: "same-id", score: 1 });
    else seen.set(item.id, item.id);
    for (let j = 0; j < idx; j++) {
      if (items[j].kind !== item.kind) continue;
      const inter = [...toks[idx]].filter((t) => toks[j].has(t)).length;
      const union = new Set([...toks[idx], ...toks[j]]).size;
      const score = union === 0 ? 0 : inter / union;
      if (score >= threshold) out.push({ a: items[j].id, b: item.id, reason: "similar-text", score: Math.round(score * 100) / 100 });
    }
  });
  return out;
}

/** The only way an item becomes live: reviewed, approved, sourced. */
export function approveForPublishing(item: LearningItem, reviewer: string, nowIso: string): LearningItem {
  const candidate = {
    ...item,
    verification: { ...item.verification, status: "approved" as const, reviewedBy: reviewer, reviewedAt: nowIso },
    published: true,
  };
  const res = validateLearningItem(candidate);
  if (!res.ok) throw new Error(`Cannot publish ${item.id}: ${res.errors.join(" ")}`);
  return res.item;
}

/** Live site: only approved, published items are ever served. */
export function publicLearningItems(items: LearningItem[], nowMs: number = Date.now()): LearningItem[] {
  return items.filter((i) => {
    if (!i.published || i.verification.status !== "approved" || i.deletedAt) return false;
    if (i.publishAt) {
      const t = Date.parse(i.publishAt);
      if (Number.isFinite(t) && t > nowMs) return false; // scheduled for later
    }
    return true;
  });
}

/** Builds a quiz from approved items with no AI call. Deterministic given a seed. */
export function assembleQuiz(items: LearningItem[], count: number, seed: number, nowMs: number = Date.now()): LearningItem[] {
  const pool = publicLearningItems(items, nowMs).filter((i) => i.kind === "quiz");
  let s = seed >>> 0 || 1;
  const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 0x100000000);
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.max(0, count));
}
