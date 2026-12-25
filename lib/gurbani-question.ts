/**
 * Finds a specific Gurbani reference in a learner's question (an Ang number or
 * a quoted Gurmukhi line) and fetches those exact lines from BaniDB, so Khoj AI
 * explains the real text instead of recalling it from memory.
 */
import { fetchBaniDbJson, normalizeBaniDbVerse, type NormalizedVerse } from "@/lib/banidb";
import { angHref } from "@/lib/ang-reference";

export type GurbaniRequest = { kind: "ang"; ang: number } | { kind: "passage"; text: string };

export interface GurbaniLine {
  gurmukhi: string;
  transliteration: string;
  translation: string;
  translationSource: string;
  ang: number;
  shabadId: number;
}

export type GurbaniLookup =
  | { found: true; kind: "ang" | "passage"; ang: number; lines: GurbaniLine[]; readerUrl: string }
  | { found: false; kind: "ang" | "passage"; ang?: number; reason: "unavailable" | "not-found" };

const GURMUKHI_DIGITS = "੦੧੨੩੪੫੬੭੮੯";
const toAscii = (s: string) => s.replace(/[੦-੯]/g, (d) => String(GURMUKHI_DIGITS.indexOf(d)));

const ANG_PATTERNS = [
  /\b(?:ang|angg|page|pg\.?)\s*(?:no\.?|number|#)?\s*(\d{1,4})\b/i,
  /\bSGGS\s*(?:ang|page)?\s*(\d{1,4})\b/i,
  /ਅੰਗ\s*(?:ਨੰ\.?\s*)?([0-9੦-੯]{1,4})/,
];

/** Plain Gurmukhi words, without verse marks, numerals or punctuation. */
export function gurmukhiWords(text: string): string[] {
  return (text.match(/[਀-੥ੰ-੿]+/g) ?? []).filter((w) => w.length > 1 || /[ਅ-ਹ]/.test(w));
}

export function parseGurbaniRequest(question: string): GurbaniRequest | null {
  for (const re of ANG_PATTERNS) {
    const m = re.exec(question);
    if (m) {
      const ang = Number(toAscii(m[1]!));
      if (Number.isInteger(ang) && ang >= 1 && ang <= 1430) return { kind: "ang", ang };
    }
  }
  // Three or more Gurmukhi words in a row: treat as a quoted line to look up.
  const runs = question.match(/[਀-੿][਀-੿\s।॥,;.]*/g) ?? [];
  const longest = runs.map(gurmukhiWords).sort((a, b) => b.length - a.length)[0] ?? [];
  if (longest.length >= 3) return { kind: "passage", text: longest.slice(0, 10).join(" ") };
  return null;
}

function toLine(v: NormalizedVerse): GurbaniLine {
  return {
    gurmukhi: v.gurmukhiUnicode,
    transliteration: v.transliteration,
    translation: v.englishTranslation,
    translationSource: v.englishTranslationSource,
    ang: v.pageNo,
    shabadId: v.shabadId,
  };
}

/** Share of the query's words that appear, in order-independent form, in a line. */
function coverage(queryWords: string[], line: string): number {
  const words = new Set(gurmukhiWords(line));
  return queryWords.filter((w) => words.has(w)).length / queryWords.length;
}

export async function lookupGurbani(
  req: GurbaniRequest,
  fetchJson: (url: string, timeoutMs?: number) => Promise<any | null> = fetchBaniDbJson
): Promise<GurbaniLookup> {
  if (req.kind === "ang") {
    const data = await fetchJson(`https://api.banidb.com/v2/angs/${req.ang}`, 6000);
    const raw = Array.isArray(data?.page) ? data.page : Array.isArray(data?.verses) ? data.verses : null;
    if (!raw) return { found: false, kind: "ang", ang: req.ang, reason: "unavailable" };
    const lines = raw
      .map((v: unknown) => normalizeBaniDbVerse(v, { pageNo: req.ang }))
      .filter((v: NormalizedVerse) => v.gurmukhiUnicode && v.pageNo === req.ang)
      .map(toLine);
    if (lines.length === 0) return { found: false, kind: "ang", ang: req.ang, reason: "not-found" };
    return { found: true, kind: "ang", ang: req.ang, lines, readerUrl: angHref(req.ang) };
  }

  const queryWords = gurmukhiWords(req.text);
  let reached = false;
  // Try BaniDB's Gurmukhi word searches; accept only lines that really contain the words asked about.
  for (const searchType of [2, 1, 0]) {
    const data = await fetchJson(
      `https://api.banidb.com/v2/search/${encodeURIComponent(req.text)}?searchtype=${searchType}&results=10`,
      6000
    );
    if (data) reached = true;
    const raw = Array.isArray(data?.verses) ? data.verses : [];
    const best = raw
      .map((v: unknown) => normalizeBaniDbVerse(v))
      .filter((v: NormalizedVerse) => v.gurmukhiUnicode)
      .map((v: NormalizedVerse) => ({ v, score: coverage(queryWords, v.gurmukhiUnicode) }))
      .filter((x: { score: number }) => x.score >= 0.75)
      .sort((a: { score: number }, b: { score: number }) => b.score - a.score)
      .slice(0, 3)
      .map((x: { v: NormalizedVerse }) => toLine(x.v));
    if (best.length > 0) {
      const ang = best[0]!.ang;
      return { found: true, kind: "passage", ang, lines: best, readerUrl: angHref(ang) };
    }
  }
  return { found: false, kind: "passage", reason: reached ? "not-found" : "unavailable" };
}

/**
 * Removes Gurmukhi verse that the AI wrote itself. The verified lines are shown
 * beside the answer, so nothing is lost; English explanation is kept.
 */
export function stripAiGurbani(answer: string, looksLikeGurbani: (t: string) => boolean): string {
  return answer
    .split(/\n\s*\n/)
    .map((para) =>
      para
        .split("\n")
        .map((line) =>
          line.replace(/[਀-੿][਀-੿\s।॥,;.|]*/g, (run) =>
            gurmukhiWords(run).length >= 3 && looksLikeGurbani(run) ? "" : run
          )
        )
        .map((line) => line.replace(/["“”'‘’]\s*["“”'‘’]/g, "").replace(/\(\s*\)/g, "").replace(/\s{2,}/g, " ").trimEnd())
        .filter((line) => /[A-Za-z਀-੿]/.test(line))
        .join("\n")
    )
    .filter((para) => para.trim())
    .join("\n\n");
}
