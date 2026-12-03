import { getPublicCached, setPublicCached } from "@/lib/public-content-cache";
import { detectRaagFromTrackName } from "@/lib/raag-pehar";

/**
 * Low-cost automatic Kirtan Shabad & Raag identification pipeline:
 *
 * Stage A — Extract & normalise filename / embedded metadata (Ragi, Shabad title,
 *           Gurmukhi detection, explicit Ang/Shabad ID hints, generic-name guard,
 *           multi-Shabad medley detection).
 * Stage B — Query cached BaniDB v2 API to populate authoritative scriptural metadata
 *           (prescribed Raag, Ang, Shabad ID, Gurmukhi line, Writer, Scripture source)
 *           with explicit ambiguity detection, Ang-hint verification, and top 3
 *           candidates for 1-click admin review. Never invents metadata.
 * Stage C — Optional audio AI assistance (DISABLED by default via `KIRTAN_AI_CLASSIFIER_ENABLED`).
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
  scriptureSource: string | null;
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
  /** Prescribed scriptural Raag from verified BaniDB record — distinct from performed Raag! */
  prescribedRaag: string | null;
  /** Unverified filename hint only — NEVER treated as a confirmed musical classification. */
  performedRaagHint: string | null;
  performedRaagIsUnverifiedHint: boolean;
  writer: string | null;
  scriptureSource: string | null;
  evidence: string;
  candidates: BaniDbShabadCandidate[];
  banidbUnavailable: boolean;
  aiAssistanceEnabled: boolean;
}

const GURMUKHI_RE = /[\u0A00-\u0A7F]/;

const MULTI_SHABAD_RE =
  /\b(medley|samagam|kirtan\s+darbar|full\s+diwan|asa\s+di\s+vaar\s+complete|non[\s-]?stop|compilation|part\s*\d+\s*&\s*\d+|shabads)\b|\s[+&]\s/i;

const GENERIC_FILENAME_RE =
  /^(?:track|audio|recording|kirtan|shabad|file|live|diwan|clip|sample|voice|rec|sound|untitled|new\s*recording|whatsapp\s*audio)[\s_-]*\d*$/i;

const ARTIST_PREFIX_RE =
  /^(bhai|ragi|raagi|gyani|giani|sant|prof\.?|dr\.?|bibi|ustaad|ustad)\s+[a-z\s.'()-]{2,48}?(?:\s+ji)?(?:\s*[-–—|:]\s*)/i;

const RAAG_SUFFIX_STRIP_RE =
  /\b(?:in\s+)?(?:raag|rag|raaga)\s+[a-z\s]{2,28}$/i;

const BANIDB_SOURCE_MAP: Record<string, string> = {
  G: "Sri Guru Granth Sahib Ji",
  D: "Sri Dasam Granth Sahib",
  B: "Bhai Gurdas Ji Vaaran",
  N: "Bhai Nand Lal Ji Bani",
  A: "Amrit Keertan",
  S: "Bhai Gurdas Singh Ji Vaaran",
  R: "Rehatname",
};

/**
 * Common Romanised Punjabi spelling normalizations for matching accuracy
 * (without altering canonical BaniDB data).
 */
function normalizeRomanPunjabi(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\bkhushia+n?\b/g, "khuseeaa")
    .replace(/\bpatshahia+n?\b/g, "paatisaaheeaa")
    .replace(/\bwaheguru\b/g, "vaahiguroo")
    .replace(/\bsatnaam\b/g, "satinaam")
    .replace(/\btu\b/g, "too")
    .replace(/\bmera\b/g, "meraa")
    .replace(/\bpita\b/g, "pitaa")
    .replace(/\bmata\b/g, "maataa")
    .replace(/\bmitar\b/g, "mitr")
    .replace(/\bpyare\b/g, "piaare")
    .replace(/\bpiyare\b/g, "piaare")
    .replace(/\bhaun\b/g, "hau")
    .replace(/\baaye\b/g, "aaee")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenOverlapScore(queryStr: string, candidateStr: string): number {
  const qNorm = normalizeRomanPunjabi(queryStr);
  const cNorm = normalizeRomanPunjabi(candidateStr);
  const qTokens = qNorm.split(/\s+/).filter((t) => t.length >= 2);
  const cTokens = new Set(cNorm.split(/\s+/).filter((t) => t.length >= 2));
  if (qTokens.length === 0 || cTokens.size === 0) return 0;

  let matched = 0;
  for (const qt of qTokens) {
    if (cTokens.has(qt)) {
      matched += 1;
      continue;
    }
    // Soft consonant-skeleton prefix match for alternative transliterations
    const qSkel = qt.replace(/[aeiou]+/g, "");
    if (qSkel.length >= 2) {
      for (const ct of cTokens) {
        const cSkel = ct.replace(/[aeiou]+/g, "");
        if (qSkel === cSkel || (qSkel.length >= 3 && cSkel.startsWith(qSkel))) {
          matched += 0.85;
          break;
        }
      }
    }
  }
  return Math.min(1, matched / qTokens.length);
}

export function parseKirtanFilenameStageA(
  rawFileName: string,
  explicitTitle?: string | null,
  explicitArtist?: string | null
): {
  normalizedTitle: string;
  searchPhrase: string;
  isGurmukhi: boolean;
  isGeneric: boolean;
  detectedArtist: string | null;
  explicitAng: number | null;
  invalidAngMentioned: number | null;
  explicitShabadId: number | null;
  performedRaagHint: string | null;
  isMultiShabad: boolean;
} {
  let base = (explicitTitle || rawFileName || "")
    .replace(/\.(mp3|m4a|wav|ogg|aac|flac|webm)$/i, "")
    .replace(/[_]+/g, " ")
    .replace(/\b(128|192|256|320)\s*kbps\b/gi, "")
    .replace(/^\d{1,3}[\s._-]+/, "")
    .replace(/\s+/g, " ")
    .trim();

  let detectedArtist = (explicitArtist || "").trim() || null;

  const prefixMatch = base.match(ARTIST_PREFIX_RE);
  if (prefixMatch) {
    if (!detectedArtist) {
      detectedArtist = prefixMatch[0].replace(/[-–—|:]\s*$/, "").trim();
    }
    base = base.slice(prefixMatch[0].length).trim();
  } else if (base.includes(" - ")) {
    const parts = base
      .split(" - ")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      const lastLooksArtist =
        /^(bhai|ragi|raagi|giani|gyani|sant|prof|bibi|jatha)/i.test(
          parts[parts.length - 1]
        );
      if (lastLooksArtist) {
        if (!detectedArtist) detectedArtist = parts[parts.length - 1];
        base = parts.slice(0, -1).join(" - ");
      }
    }
  }

  const angMatch = base.match(/\bang\s*[:#-]?\s*(\d{1,5})\b/i);
  const rawAngNum = angMatch ? Number(angMatch[1]) : null;
  const explicitAng =
    rawAngNum !== null && rawAngNum >= 1 && rawAngNum <= 1430
      ? rawAngNum
      : null;
  const invalidAngMentioned =
    rawAngNum !== null && (rawAngNum < 1 || rawAngNum > 1430)
      ? rawAngNum
      : null;

  const shabadMatch = base.match(/\bshabad\s*(?:id)?\s*[:#-]?\s*(\d{1,6})\b/i);
  const explicitShabadId = shabadMatch ? Number(shabadMatch[1]) : null;

  const isMultiShabad = MULTI_SHABAD_RE.test(base);

  // Filename Raag hint is strictly unverified — never presented as a confirmed classification
  const raagMatch = detectRaagFromTrackName(
    rawFileName || base,
    detectedArtist || ""
  );
  const performedRaagHint =
    raagMatch && raagMatch.raagName && raagMatch.raagName !== "General Kirtan"
      ? raagMatch.raagName
      : null;

  const normalizedTitle = base
    .replace(
      /\b(ang\s*[:#-]?\s*\d{1,5}|shabad\s*(?:id)?\s*[:#-]?\s*\d{1,6})\b/gi,
      ""
    )
    .replace(/\(\s*\)/g, "")
    .replace(/\s*[-–—|]\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();

  const searchPhrase = normalizedTitle
    .replace(RAAG_SUFFIX_STRIP_RE, "")
    .replace(/\s*[-–—|]\s*$/, "")
    .trim();

  const isGurmukhi = GURMUKHI_RE.test(searchPhrase);
  const isGeneric =
    !explicitShabadId &&
    (searchPhrase.length < 3 || GENERIC_FILENAME_RE.test(searchPhrase));

  return {
    normalizedTitle: normalizedTitle || rawFileName.trim() || "Untitled Shabad",
    searchPhrase: searchPhrase || normalizedTitle,
    isGurmukhi,
    isGeneric,
    detectedArtist,
    explicitAng,
    invalidAngMentioned,
    explicitShabadId,
    performedRaagHint,
    isMultiShabad,
  };
}

function romanWordToGurbaniAsciiInitial(word: string): string {
  const w = word.toLowerCase();
  if (w.startsWith("kh")) return "K";
  if (w.startsWith("gh")) return "G";
  if (w.startsWith("chh")) return "C";
  if (w.startsWith("ch")) return "c";
  if (w.startsWith("jh")) return "J";
  if (w.startsWith("th")) return "Q";
  if (w.startsWith("dh")) return "D";
  if (w.startsWith("ph")) return "P";
  if (w.startsWith("bh")) return "B";
  if (w.startsWith("sh")) return "s";
  const c = w[0];
  switch (c) {
    case "t":
      return "q";
    case "w":
      return "v";
    case "i":
    case "e":
      return "e";
    case "o":
    case "u":
      return "a";
    case "y":
      return "X";
    default:
      return c;
  }
}

function buildGurbaniAsciiInitialVariants(text: string): string[] {
  const stop = new Set(["raag", "rag", "raaga", "shabad", "kirtan", "by", "ji", "in"]);
  const rawWords = text
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 1 && !stop.has(w));
  if (rawWords.length < 2) return [];

  const variants = new Set<string>();
  // Variant 1: GurbaniLipi ASCII initials (up to 5 words)
  const asciiAll = rawWords.slice(0, 5).map(romanWordToGurbaniAsciiInitial).join("");
  if (asciiAll.length >= 3) variants.add(asciiAll);

  // Variant 2: Compound-word tolerant (e.g., "tu hai" -> "tuhai" in SGGS Padchhed)
  const mergedWords: string[] = [];
  for (let i = 0; i < rawWords.length; i++) {
    if (
      i + 1 < rawWords.length &&
      (rawWords[i + 1] === "hai" || rawWords[i + 1] === "hi")
    ) {
      mergedWords.push(rawWords[i] + rawWords[i + 1]);
      i += 1;
    } else {
      mergedWords.push(rawWords[i]);
    }
  }
  const asciiMerged = mergedWords
    .slice(0, 5)
    .map(romanWordToGurbaniAsciiInitial)
    .join("");
  if (asciiMerged.length >= 3) variants.add(asciiMerged);

  // Variant 3: First 4 words GurbaniLipi ASCII (when title is longer)
  if (rawWords.length >= 4) {
    variants.add(rawWords.slice(0, 4).map(romanWordToGurbaniAsciiInitial).join(""));
  }

  // Variant 4: Direct Latin initials fallback
  const latinAll = rawWords.slice(0, 5).map((w) => w[0]).join("");
  if (latinAll.length >= 3) variants.add(latinAll);

  return Array.from(variants).slice(0, 3);
}

function buildGurmukhiInitials(text: string): string | null {
  const words = text
    .replace(/[^\u0A00-\u0A7F\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 1);
  if (words.length < 2) return null;
  // First base consonant/vowel character of each Gurmukhi word
  return words
    .slice(0, 6)
    .map((w) => w[0])
    .join("");
}

async function fetchBaniDbJson(
  url: string,
  fetchFn: typeof fetch = fetch
): Promise<{ data: Record<string, unknown> | null; networkError: boolean }> {
  const cacheKey = `kirtan_match:${url}`;
  const cached = getPublicCached<Record<string, unknown>>("banidb", cacheKey);
  if (cached) return { data: cached, networkError: false };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6500);
  try {
    const res = await fetchFn(url, {
      signal: ctrl.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) {
      return { data: null, networkError: res.status >= 500 };
    }
    const json = (await res.json()) as Record<string, unknown>;
    setPublicCached("banidb", cacheKey, json, 1000 * 60 * 30);
    return { data: json, networkError: false };
  } catch {
    return { data: null, networkError: true };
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

  const verseObj = (
    v.verse && typeof v.verse === "object" ? v.verse : {}
  ) as Record<string, unknown>;
  const translitObj = (
    v.transliteration && typeof v.transliteration === "object"
      ? v.transliteration
      : {}
  ) as Record<string, unknown>;
  const raagObj = (
    v.raag && typeof v.raag === "object" ? v.raag : {}
  ) as Record<string, unknown>;
  const writerObj = (
    v.writer && typeof v.writer === "object" ? v.writer : {}
  ) as Record<string, unknown>;
  const sourceObj = (
    v.source && typeof v.source === "object" ? v.source : {}
  ) as Record<string, unknown>;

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

  const sourceId =
    typeof sourceObj.sourceId === "string"
      ? sourceObj.sourceId.trim().toUpperCase()
      : "";
  const scriptureSource =
    (typeof sourceObj.english === "string" && sourceObj.english.trim()
      ? sourceObj.english.trim()
      : BANIDB_SOURCE_MAP[sourceId] || null);

  return {
    shabadId,
    title: title || `Shabad #${shabadId}`,
    gurmukhi,
    ang,
    prescribedRaag,
    writer,
    scriptureSource,
    matchScore: Math.round(score * 100) / 100,
    evidence,
  };
}

/**
 * Runs Stage A + Stage B BaniDB verification to identify Shabad & prescribed Raag.
 * Stage C (optional audio AI) remains disabled by default unless explicitly
 * configured (`KIRTAN_AI_CLASSIFIER_ENABLED === "true"`).
 */
export async function classifyKirtanTrack(
  input: {
    fileName: string;
    title?: string | null;
    artist?: string | null;
  },
  options?: { fetchImpl?: typeof fetch; baseUrl?: string }
): Promise<KirtanClassificationResult> {
  const fetchFn = options?.fetchImpl || fetch;
  const apiBase = (options?.baseUrl || "https://api.banidb.com/v2").replace(/\/+$/, "");
  const stageA = parseKirtanFilenameStageA(
    input.fileName,
    input.title,
    input.artist
  );
  const aiAssistanceEnabled = process.env.KIRTAN_AI_CLASSIFIER_ENABLED === "true";

  // 1. Multi-Shabad medleys/compilations must never be forced onto a single Shabad
  if (stageA.isMultiShabad) {
    return {
      normalizedTitle: stageA.normalizedTitle,
      detectedArtist: stageA.detectedArtist,
      isMultiShabad: true,
      confidence: "multi_shabad",
      shabadId: null,
      shabadTitle: null,
      gurmukhiText: null,
      ang: null,
      prescribedRaag: null,
      performedRaagHint: stageA.performedRaagHint,
      performedRaagIsUnverifiedHint: Boolean(stageA.performedRaagHint),
      writer: null,
      scriptureSource: null,
      evidence:
        "Filename indicates multiple compositions or a full Diwan/Samagam recording; skipped single-Shabad assignment.",
      candidates: [],
      banidbUnavailable: false,
      aiAssistanceEnabled,
    };
  }

  // 2. Generic filenames ("track01.mp3", "recording.mp3") must never be guessed
  if (stageA.isGeneric) {
    return {
      normalizedTitle: stageA.normalizedTitle,
      detectedArtist: stageA.detectedArtist,
      isMultiShabad: false,
      confidence: "unmatched",
      shabadId: null,
      shabadTitle: null,
      gurmukhiText: null,
      ang: null,
      prescribedRaag: null,
      performedRaagHint: stageA.performedRaagHint,
      performedRaagIsUnverifiedHint: Boolean(stageA.performedRaagHint),
      writer: null,
      scriptureSource: null,
      evidence:
        "Generic or non-descriptive filename; skipped automated matching to avoid false positives. Queued for 1-click admin review.",
      candidates: [],
      banidbUnavailable: false,
      aiAssistanceEnabled,
    };
  }

  const candidateMap = new Map<number, BaniDbShabadCandidate>();
  let anyNetworkError = false;
  let anySuccessfulBaniDbCall = false;

  // Step B1: Direct Shabad ID lookup
  if (stageA.explicitShabadId) {
    const { data, networkError } = await fetchBaniDbJson(
      `${apiBase}/shabads/${stageA.explicitShabadId}`,
      fetchFn
    );
    if (networkError) anyNetworkError = true;
    if (data) anySuccessfulBaniDbCall = true;
    const verses = Array.isArray(data?.verses)
      ? (data.verses as Record<string, unknown>[])
      : [];
    const shabadInfo = (
      data?.shabadInfo && typeof data.shabadInfo === "object"
        ? data.shabadInfo
        : {}
    ) as Record<string, unknown>;
    if (verses.length > 0) {
      const mergedVerse = {
        ...verses[0],
        shabadId: stageA.explicitShabadId,
        pageNo: verses[0].pageNo ?? shabadInfo.pageNo,
        raag: verses[0].raag ?? shabadInfo.raag,
        writer: verses[0].writer ?? shabadInfo.writer,
        source: verses[0].source ?? shabadInfo.source,
      };
      const c = normalizeCandidateFromVerse(
        mergedVerse,
        `Verified explicit Shabad ID #${stageA.explicitShabadId} in BaniDB`,
        0.99
      );
      if (c) candidateMap.set(c.shabadId, c);
    }
  }

  // Step B2: Gurmukhi Unicode exact-word & initials lookup (searchtype=2 / 0)
  if (stageA.isGurmukhi && candidateMap.size === 0) {
    const qEnc = encodeURIComponent(stageA.searchPhrase.slice(0, 80));
    const { data, networkError } = await fetchBaniDbJson(
      `${apiBase}/search/${qEnc}?searchtype=2&results=6`,
      fetchFn
    );
    if (networkError) anyNetworkError = true;
    if (data) anySuccessfulBaniDbCall = true;
    const verses = Array.isArray(data?.verses)
      ? (data.verses as Record<string, unknown>[])
      : [];
    for (let i = 0; i < Math.min(5, verses.length); i++) {
      const c = normalizeCandidateFromVerse(
        verses[i],
        `BaniDB Gurmukhi phrase match`,
        i === 0 ? 0.92 : 0.8 - i * 0.05
      );
      if (c && !candidateMap.has(c.shabadId)) candidateMap.set(c.shabadId, c);
    }

    if (candidateMap.size < 3) {
      const gInit = buildGurmukhiInitials(stageA.searchPhrase);
      if (gInit && gInit.length >= 2) {
        const resInit = await fetchBaniDbJson(
          `${apiBase}/search/${encodeURIComponent(gInit)}?searchtype=0&results=6`,
          fetchFn
        );
        if (resInit.networkError) anyNetworkError = true;
        if (resInit.data) anySuccessfulBaniDbCall = true;
        const initVerses = Array.isArray(resInit.data?.verses)
          ? (resInit.data.verses as Record<string, unknown>[])
          : [];
        for (let i = 0; i < Math.min(4, initVerses.length); i++) {
          const c = normalizeCandidateFromVerse(
            initVerses[i],
            `BaniDB Gurmukhi initials match ("${gInit}")`,
            0.76 - i * 0.04
          );
          if (c && !candidateMap.has(c.shabadId)) candidateMap.set(c.shabadId, c);
        }
      }
    }
  }

  // Step B3: Romanised full-phrase search (searchtype=3)
  if (!stageA.isGurmukhi && candidateMap.size === 0) {
    const cleanQuery = stageA.searchPhrase.slice(0, 80);
    if (cleanQuery.length >= 3) {
      const qEnc = encodeURIComponent(cleanQuery);
      const { data, networkError } = await fetchBaniDbJson(
        `${apiBase}/search/${qEnc}?searchtype=3&results=6`,
        fetchFn
      );
      if (networkError) anyNetworkError = true;
      if (data) anySuccessfulBaniDbCall = true;
      const verses = Array.isArray(data?.verses)
        ? (data.verses as Record<string, unknown>[])
        : [];
      for (let i = 0; i < Math.min(5, verses.length); i++) {
        const baseCand = normalizeCandidateFromVerse(
          verses[i],
          `BaniDB phrase match for "${cleanQuery}"`,
          0.7
        );
        if (!baseCand || candidateMap.has(baseCand.shabadId)) continue;
        const overlap = tokenOverlapScore(cleanQuery, baseCand.title);
        const computedScore = Math.min(0.95, 0.55 + overlap * 0.38 - i * 0.02);
        candidateMap.set(baseCand.shabadId, {
          ...baseCand,
          matchScore: Math.round(computedScore * 100) / 100,
        });
      }
    }

    // Step B4: GurbaniLipi ASCII & Latin first-letter initials search (searchtype=1)
    if (candidateMap.size < 3) {
      const initialVariants = buildGurbaniAsciiInitialVariants(stageA.searchPhrase);
      for (const initials of initialVariants) {
        if (candidateMap.size >= 5) break;
        const { data, networkError } = await fetchBaniDbJson(
          `${apiBase}/search/${encodeURIComponent(initials)}?searchtype=1&results=8`,
          fetchFn
        );
        if (networkError) anyNetworkError = true;
        if (data) anySuccessfulBaniDbCall = true;
        const verses = Array.isArray(data?.verses)
          ? (data.verses as Record<string, unknown>[])
          : [];
        for (let i = 0; i < Math.min(6, verses.length); i++) {
          const baseCand = normalizeCandidateFromVerse(
            verses[i],
            `BaniDB initials match ("${initials}")`,
            0.65
          );
          if (!baseCand || candidateMap.has(baseCand.shabadId)) continue;
          const overlap = tokenOverlapScore(stageA.searchPhrase, baseCand.title);
          const computedScore = Math.min(0.92, 0.48 + overlap * 0.44 - i * 0.015);
          candidateMap.set(baseCand.shabadId, {
            ...baseCand,
            matchScore: Math.round(computedScore * 100) / 100,
          });
        }
      }
    }
  }

  // Apply explicit Ang hint verification (boost exact match, never fabricate Ang)
  let angMismatchWarning = "";
  const adjustedCandidates = Array.from(candidateMap.values()).map((cand) => {
    if (stageA.explicitAng && cand.ang === stageA.explicitAng) {
      return {
        ...cand,
        matchScore: Math.min(0.99, Math.round((cand.matchScore + 0.1) * 100) / 100),
        evidence: `${cand.evidence} · verified Ang ${cand.ang}`,
      };
    }
    return cand;
  });

  const candidates = adjustedCandidates
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, 3);

  const top = candidates[0] || null;
  const second = candidates[1] || null;

  if (!top) {
    const unavailable = anyNetworkError && !anySuccessfulBaniDbCall;
    return {
      normalizedTitle: stageA.normalizedTitle,
      detectedArtist: stageA.detectedArtist,
      isMultiShabad: false,
      confidence: "unmatched",
      shabadId: null,
      shabadTitle: null,
      gurmukhiText: null,
      // Never copy an unverified or out-of-range filename Ang into canonical `ang`
      ang: null,
      prescribedRaag: null,
      performedRaagHint: stageA.performedRaagHint,
      performedRaagIsUnverifiedHint: Boolean(stageA.performedRaagHint),
      writer: null,
      scriptureSource: null,
      evidence: unavailable
        ? "BaniDB lookup temporarily unavailable (network/timeout); track saved without invented scriptural metadata and queued for review."
        : stageA.invalidAngMentioned
          ? `Filename contained out-of-range Ang ${stageA.invalidAngMentioned} and no BaniDB match was found. Queued for admin review.`
          : "No verified BaniDB match found from filename/metadata. Queued for 1-click admin review.",
      candidates: [],
      banidbUnavailable: unavailable,
      aiAssistanceEnabled,
    };
  }

  // Detect ambiguity (multiple close distinct candidates) OR conflicting explicit Ang hint
  const isAmbiguous =
    Boolean(second) &&
    top.matchScore < 0.96 &&
    top.matchScore - second.matchScore <= 0.06;

  if (stageA.explicitAng && top.ang && top.ang !== stageA.explicitAng) {
    angMismatchWarning = ` Note: filename mentioned Ang ${stageA.explicitAng}, which differs from BaniDB Ang ${top.ang}; requires human confirmation.`;
  } else if (stageA.invalidAngMentioned) {
    angMismatchWarning = ` Note: ignored out-of-range filename Ang ${stageA.invalidAngMentioned}.`;
  }

  let confidence: KirtanMatchConfidence;
  if (isAmbiguous || (stageA.explicitAng && top.ang && top.ang !== stageA.explicitAng)) {
    confidence = "low";
  } else if (top.matchScore >= 0.85) {
    confidence = "high";
  } else if (top.matchScore >= 0.72) {
    confidence = "medium";
  } else {
    confidence = "low";
  }

  const autoPopulate = confidence === "high" || confidence === "medium";
  const finalEvidence = isAmbiguous
    ? `Multiple close BaniDB candidates found (${candidates.length}); human confirmation required before locking scriptural metadata.${angMismatchWarning}`
    : `${top.evidence}${angMismatchWarning}`;

  return {
    normalizedTitle: stageA.normalizedTitle,
    detectedArtist: stageA.detectedArtist,
    isMultiShabad: false,
    confidence,
    shabadId: autoPopulate ? top.shabadId : null,
    shabadTitle: autoPopulate ? top.title : null,
    gurmukhiText: autoPopulate ? top.gurmukhi : null,
    ang: autoPopulate ? top.ang : null,
    prescribedRaag: autoPopulate ? top.prescribedRaag : null,
    performedRaagHint: stageA.performedRaagHint,
    performedRaagIsUnverifiedHint: Boolean(stageA.performedRaagHint),
    writer: autoPopulate ? top.writer : null,
    scriptureSource: autoPopulate ? top.scriptureSource : null,
    evidence: finalEvidence,
    candidates,
    banidbUnavailable: false,
    aiAssistanceEnabled,
  };
}
