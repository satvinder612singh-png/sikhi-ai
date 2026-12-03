import { getPublicCached, setPublicCached } from "@/lib/public-content-cache";
import { detectRaagFromTrackName } from "@/lib/raag-pehar";

/**
 * Low-cost automatic Kirtan Shabad & Raag identification pipeline:
 *
 * Stage A — Extract & normalise filename / embedded metadata (Ragi, Shabad title,
 *           explicit Ang/Shabad ID hints, multi-Shabad medley detection).
 * Stage B — Query cached BaniDB v2 API to populate authoritative scriptural metadata
 *           (prescribed Raag, Ang, Shabad ID, Gurmukhi line, Writer, Scripture source)
 *           with explicit confidence levels and candidate matches for 1-click admin review.
 * Stage C — Optional audio AI assistance (DISABLED by default via `KIRTAN_AI_CLASSIFIER_ENABLED`).
 *           Never treats AI as a source of Gurbani facts; any AI suggestion must be verified
 *           against BaniDB before acceptance.
 */

export type KirtanMatchConfidence =
  | "confirmed"
  | "high"
  | "medium"
  | "low"
  | "unmatched"
  | "multi_shabad";

export interface BaniDbShabadCandidate {
  shabadId: number;
  title: string;
  gurmukhi: string;
  ang: number | null;
  prescribedRaag: string | null;
  writer: string | null;
  scriptureSource: string;
  matchScore: number;
  evidence: string;
}

export interface KirtanClassificationResult {
  normalizedTitle: string;
  detectedArtist: string | null;
  isMultiShabad: boolean;
  confidence: KirtanMatchConfidence;
  shabadId: number | null;
  shabadTitle: string | null;
  gurmukhiText: string | null;
  ang: number | null;
  /** Prescribed scriptural Raag from BaniDB — distinct from performed musical Raag! */
  prescribedRaag: string | null;
  /** Only populated if explicitly present in filename/metadata or manually confirmed. */
  performedRaagHint: string | null;
  writer: string | null;
  scriptureSource: string | null;
  evidence: string;
  candidates: BaniDbShabadCandidate[];
  aiAssistanceEnabled: boolean;
}

const MULTI_SHABAD_RE =
  /\b(medley|samagam|kirtan\s+darbar|full\s+diwan|asa\s+di\s+vaar\s+complete|non[\s-]?stop|compilation|part\s*\d+\s*&\s*\d+)\b|\s[+&]\s/i;

const ARTIST_PREFIX_RE =
  /^(bhai|ragi|gyani|giani|sant|prof\.?|dr\.?|bibi|ustaad|ustad)\s+[a-z\s.'-]{2,42}?(?:\s+ji)?(?:\s*[-–—|:]\s*)/i;

export function parseKirtanFilenameStageA(
  rawFileName: string,
  explicitTitle?: string | null,
  explicitArtist?: string | null
): {
  normalizedTitle: string;
  detectedArtist: string | null;
  explicitAng: number | null;
  explicitShabadId: number | null;
  performedRaagHint: string | null;
  isMultiShabad: boolean;
} {
  let base = (explicitTitle || rawFileName || "")
    .replace(/\.(mp3|m4a|wav|ogg|aac|flac)$/i, "")
    .replace(/[_]+/g, " ")
    .replace(/\b(128|192|256|320)\s*kbps\b/gi, "")
    .replace(/^\d{1,3}[\s._-]+/, "")
    .replace(/\s+/g, " ")
    .trim();

  let detectedArtist = (explicitArtist || "").trim() || null;

  // Detect "Artist - Shabad Title" or "Shabad Title - Bhai Artist"
  const prefixMatch = base.match(ARTIST_PREFIX_RE);
  if (prefixMatch) {
    if (!detectedArtist) {
      detectedArtist = prefixMatch[0].replace(/[-–—|:]\s*$/, "").trim();
    }
    base = base.slice(prefixMatch[0].length).trim();
  } else if (base.includes(" - ")) {
    const parts = base.split(" - ").map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      const lastLooksArtist =
        /^(bhai|ragi|giani|gyani|sant|prof|bibi|jatha)/i.test(
          parts[parts.length - 1]
        );
      if (lastLooksArtist) {
        if (!detectedArtist) detectedArtist = parts[parts.length - 1];
        base = parts.slice(0, -1).join(" - ");
      }
    }
  }

  const angMatch = base.match(/\bang\s*[:#-]?\s*(\d{1,4})\b/i);
  const explicitAng =
    angMatch && Number(angMatch[1]) >= 1 && Number(angMatch[1]) <= 1430
      ? Number(angMatch[1])
      : null;

  const shabadMatch = base.match(/\bshabad\s*(?:id)?\s*[:#-]?\s*(\d{1,6})\b/i);
  const explicitShabadId = shabadMatch ? Number(shabadMatch[1]) : null;

  const isMultiShabad = MULTI_SHABAD_RE.test(base);

  // Only treat filename Raag mention as a performed/named hint — never invent one
  const raagMatch = detectRaagFromTrackName(rawFileName || base, detectedArtist || "");
  const performedRaagHint =
    raagMatch && raagMatch.raagName && raagMatch.raagName !== "General Kirtan"
      ? raagMatch.raagName
      : null;

  const normalizedTitle = base
    .replace(/\b(ang\s*[:#-]?\s*\d{1,4}|shabad\s*(?:id)?\s*[:#-]?\s*\d{1,6})\b/gi, "")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+/g, " ")
    .trim();

  return {
    normalizedTitle: normalizedTitle || rawFileName.trim() || "Untitled Shabad",
    detectedArtist,
    explicitAng,
    explicitShabadId,
    performedRaagHint,
    isMultiShabad,
  };
}

function buildFirstLetterInitials(text: string): string | null {
  const words = text
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 1 && !["raag", "rag", "shabad", "kirtan", "by", "ji"].includes(w));
  if (words.length < 2) return null;
  return words
    .slice(0, 6)
    .map((w) => w[0])
    .join("");
}

async function fetchBaniDbJson(url: string): Promise<Record<string, unknown> | null> {
  const cacheKey = `kirtan_match:${url}`;
  const cached = getPublicCached<Record<string, unknown>>("banidb", cacheKey);
  if (cached) return cached;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6500);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as Record<string, unknown>;
    setPublicCached("banidb", cacheKey, json, 1000 * 60 * 30);
    return json;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeCandidateFromVerse(
  v: Record<string, unknown>,
  evidence: string,
  score: number
): BaniDbShabadCandidate | null {
  const shabadId = Number(v.shabadId ?? v.shabad_id);
  if (!Number.isFinite(shabadId) || shabadId <= 0) return null;

  const verseObj = (v.verse && typeof v.verse === "object"
    ? (v.verse as Record<string, unknown>)
    : {}) as Record<string, unknown>;
  const translitObj = (v.transliteration && typeof v.transliteration === "object"
    ? (v.transliteration as Record<string, unknown>)
    : {}) as Record<string, unknown>;
  const raagObj = (v.raag && typeof v.raag === "object"
    ? (v.raag as Record<string, unknown>)
    : {}) as Record<string, unknown>;
  const writerObj = (v.writer && typeof v.writer === "object"
    ? (v.writer as Record<string, unknown>)
    : {}) as Record<string, unknown>;
  const sourceObj = (v.source && typeof v.source === "object"
    ? (v.source as Record<string, unknown>)
    : {}) as Record<string, unknown>;

  const gurmukhi = String(verseObj.unicode || verseObj.gurmukhi || "").trim();
  const title =
    String(translitObj.english || translitObj.en || "").trim() || gurmukhi;
  const angRaw = Number(v.pageNo ?? v.page_no);
  const ang = Number.isFinite(angRaw) && angRaw > 0 ? angRaw : null;
  const prescribedRaag =
    typeof raagObj.english === "string" && raagObj.english.trim()
      ? raagObj.english.trim()
      : null;
  const writer =
    typeof writerObj.english === "string" && writerObj.english.trim()
      ? writerObj.english.trim()
      : null;
  const scriptureSource =
    typeof sourceObj.english === "string" && sourceObj.english.trim()
      ? sourceObj.english.trim()
      : "Sri Guru Granth Sahib Ji";

  return {
    shabadId,
    title: title || `Shabad #${shabadId}`,
    gurmukhi,
    ang,
    prescribedRaag,
    writer,
    scriptureSource,
    matchScore: score,
    evidence,
  };
}

/**
 * Runs Stage A + Stage B BaniDB verification to identify Shabad & prescribed Raag.
 * Stage C (optional Gemini audio AI) remains disabled by default unless explicitly
 * configured (`KIRTAN_AI_CLASSIFIER_ENABLED === "true"`).
 */
export async function classifyKirtanTrack(input: {
  fileName: string;
  title?: string | null;
  artist?: string | null;
}): Promise<KirtanClassificationResult> {
  const stageA = parseKirtanFilenameStageA(
    input.fileName,
    input.title,
    input.artist
  );
  const aiAssistanceEnabled = process.env.KIRTAN_AI_CLASSIFIER_ENABLED === "true";

  // Multi-Shabad medleys/compilations must not be assigned a misleading single Shabad
  if (stageA.isMultiShabad) {
    return {
      normalizedTitle: stageA.normalizedTitle,
      detectedArtist: stageA.detectedArtist,
      isMultiShabad: true,
      confidence: "multi_shabad",
      shabadId: null,
      shabadTitle: null,
      gurmukhiText: null,
      ang: stageA.explicitAng,
      prescribedRaag: null,
      performedRaagHint: stageA.performedRaagHint,
      writer: null,
      scriptureSource: null,
      evidence:
        "Filename indicates multiple Shabads or a full Diwan/Samagam recording; skipped single-Shabad assignment.",
      candidates: [],
      aiAssistanceEnabled,
    };
  }

  const candidateMap = new Map<number, BaniDbShabadCandidate>();

  // 1. Direct Shabad ID verification via BaniDB
  if (stageA.explicitShabadId) {
    const shabadJson = await fetchBaniDbJson(
      `https://api.banidb.com/v2/shabads/${stageA.explicitShabadId}`
    );
    const verses = Array.isArray(shabadJson?.verses)
      ? (shabadJson.verses as Record<string, unknown>[])
      : [];
    if (verses.length > 0) {
      const c = normalizeCandidateFromVerse(
        { ...verses[0], shabadId: stageA.explicitShabadId },
        `Verified explicit Shabad ID #${stageA.explicitShabadId} in BaniDB`,
        0.99
      );
      if (c) candidateMap.set(c.shabadId, c);
    }
  }

  // 2. Full-word & transliteration search in BaniDB (searchtype=3)
  const cleanQuery = stageA.normalizedTitle.slice(0, 80);
  if (cleanQuery.length >= 3 && candidateMap.size === 0) {
    const qEnc = encodeURIComponent(cleanQuery);
    const fullWordJson = await fetchBaniDbJson(
      `https://api.banidb.com/v2/search/${qEnc}?searchtype=3&results=5`
    );
    const verses = Array.isArray(fullWordJson?.verses)
      ? (fullWordJson.verses as Record<string, unknown>[])
      : [];
    for (let i = 0; i < Math.min(3, verses.length); i++) {
      const c = normalizeCandidateFromVerse(
        verses[i],
        `BaniDB full-phrase match for "${cleanQuery}"`,
        i === 0 ? 0.88 : 0.72 - i * 0.08
      );
      if (c && !candidateMap.has(c.shabadId)) candidateMap.set(c.shabadId, c);
    }
  }

  // 3. First-letter initials search (searchtype=1) for Romanised Gurbani titles
  if (candidateMap.size < 3) {
    const initials = buildFirstLetterInitials(stageA.normalizedTitle);
    if (initials && initials.length >= 3) {
      const initJson = await fetchBaniDbJson(
        `https://api.banidb.com/v2/search/${encodeURIComponent(initials)}?searchtype=1&results=5`
      );
      const verses = Array.isArray(initJson?.verses)
        ? (initJson.verses as Record<string, unknown>[])
        : [];
      for (let i = 0; i < Math.min(3, verses.length); i++) {
        const c = normalizeCandidateFromVerse(
          verses[i],
          `BaniDB first-letter initials match ("${initials}")`,
          i === 0 ? 0.78 : 0.62 - i * 0.06
        );
        if (c && !candidateMap.has(c.shabadId)) candidateMap.set(c.shabadId, c);
      }
    }
  }

  const candidates = Array.from(candidateMap.values())
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, 3);

  const top = candidates[0] || null;
  if (!top) {
    return {
      normalizedTitle: stageA.normalizedTitle,
      detectedArtist: stageA.detectedArtist,
      isMultiShabad: false,
      confidence: "unmatched",
      shabadId: null,
      shabadTitle: null,
      gurmukhiText: null,
      ang: stageA.explicitAng,
      prescribedRaag: null,
      performedRaagHint: stageA.performedRaagHint,
      writer: null,
      scriptureSource: null,
      evidence:
        "No confident BaniDB match found from filename/metadata. Queued for 1-click admin review.",
      candidates: [],
      aiAssistanceEnabled,
    };
  }

  const confidence: KirtanMatchConfidence =
    top.matchScore >= 0.85
      ? "high"
      : top.matchScore >= 0.7
        ? "medium"
        : "low";

  return {
    normalizedTitle: stageA.normalizedTitle,
    detectedArtist: stageA.detectedArtist,
    isMultiShabad: false,
    confidence,
    shabadId: confidence === "high" || confidence === "medium" ? top.shabadId : null,
    shabadTitle:
      confidence === "high" || confidence === "medium" ? top.title : null,
    gurmukhiText:
      confidence === "high" || confidence === "medium" ? top.gurmukhi : null,
    ang: top.ang ?? stageA.explicitAng,
    prescribedRaag:
      confidence === "high" || confidence === "medium"
        ? top.prescribedRaag
        : null,
    performedRaagHint: stageA.performedRaagHint,
    writer: confidence === "high" || confidence === "medium" ? top.writer : null,
    scriptureSource:
      confidence === "high" || confidence === "medium"
        ? top.scriptureSource
        : null,
    evidence: top.evidence,
    candidates,
    aiAssistanceEnabled,
  };
}
