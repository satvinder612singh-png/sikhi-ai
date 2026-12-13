/**
 * BaniDB access shared by the Gurbani reader API and Khoj AI. Gurbani shown on
 * the site comes from here at request time, with its translator credited.
 */
export interface NormalizedVerse {
  verseId: number;
  shabadId: number;
  pageNo: number;
  writer: string;
  raag: string;
  gurmukhiUnicode: string;
  larivaarUnicode: string;
  transliteration: string;
  punjabiViakhia: string;
  /** Whose Punjabi commentary this is ("" when none). */
  punjabiViakhiaSource: string;
  englishTranslation: string;
  /** Who made the English translation, as BaniDB reports it ("" when none). */
  englishTranslationSource: string;
  headerRank?: number;
  existsMedium?: boolean;
  existsTaksal?: boolean;
  existsBuddhaDal?: boolean;
}

export interface NormalizedShabad {
  shabadId: number;
  pageNo: number;
  writer: string;
  raag: string;
  verses: NormalizedVerse[];
}

export interface NormalizedHukamnama {
  gregorianDate: string;
  nanakshahiDate: string;
  ang: number;
  raag: string;
  writer: string;
  titleGurmukhi: string;
  verses: NormalizedVerse[];
}

export interface BaniSectionPage {
  sectionIndex: number;
  title: string;
  gurmukhiTitle: string;
  verses: NormalizedVerse[];
}

function toLarivaar(gurmukhi: string): string {
  // Keep danda delimiters (॥) attached cleanly while removing spaces between words
  return gurmukhi.replace(/\s+/g, "");
}

function editionFlag(value: unknown): boolean | undefined {
  if (value === 1 || value === true) return true;
  if (value === 0 || value === false) return false;
}

export function normalizeBaniDbVerse(raw: any, fallbackShabadInfo?: any): NormalizedVerse {
  const verseObj = raw?.verse || raw || {};
  const shabadId = Number(
    verseObj?.shabadId ?? raw?.shabadId ?? fallbackShabadInfo?.shabadId ?? verseObj?.verseId ?? 1
  );
  const pageNo = Number(
    verseObj?.pageNo ?? raw?.pageNo ?? fallbackShabadInfo?.pageNo ?? verseObj?.ang ?? 1
  );
  const writer =
    verseObj?.writer?.english ||
    raw?.writer?.english ||
    fallbackShabadInfo?.writer?.english ||
    "Sri Guru Granth Sahib Ji";
  const raag =
    verseObj?.raag?.english ||
    raw?.raag?.english ||
    fallbackShabadInfo?.raag?.english ||
    "Gurbani";
  const gurmukhiUnicode =
    verseObj?.verse?.unicode ||
    verseObj?.gurmukhi?.unicode ||
    raw?.verse?.unicode ||
    raw?.gurmukhi?.unicode ||
    verseObj?.verse?.gurmukhi ||
    "";
  const larivaarUnicode =
    verseObj?.larivaar?.unicode ||
    raw?.larivaar?.unicode ||
    toLarivaar(gurmukhiUnicode);
  const transliteration =
    verseObj?.transliteration?.english ||
    verseObj?.transliteration?.en ||
    raw?.transliteration?.english ||
    raw?.transliteration?.en ||
    "";
  const pu = verseObj?.translation?.pu || raw?.translation?.pu || {};
  const [punjabiViakhia, punjabiViakhiaSource] = pu.ss?.unicode
    ? [String(pu.ss.unicode), "ਪ੍ਰੋ. ਸਾਹਿਬ ਸਿੰਘ (ਦਰਪਣ)"]
    : pu.bdb?.unicode
      ? [String(pu.bdb.unicode), "BaniDB"]
      : pu.ft?.unicode
        ? [String(pu.ft.unicode), "ਫ਼ਰੀਦਕੋਟ ਟੀਕਾ"]
        : ["", ""];
  // Keep the translator's name with the translation so it can always be credited.
  const en = verseObj?.translation?.en || raw?.translation?.en || {};
  const [englishTranslation, englishTranslationSource] = en.bdb
    ? [String(en.bdb), "BaniDB"]
    : en.ms
      ? [String(en.ms), "Bhai Manmohan Singh"]
      : en.ssk
        ? [String(en.ssk), "Dr Sant Singh Khalsa"]
        : ["", ""];

  return {
    verseId: Number(verseObj?.verseId ?? raw?.verseId ?? Math.random() * 100000),
    shabadId,
    pageNo,
    writer,
    raag,
    gurmukhiUnicode,
    larivaarUnicode,
    transliteration,
    punjabiViakhia,
    punjabiViakhiaSource,
    englishTranslation,
    englishTranslationSource,
    headerRank: Number(raw?.header ?? verseObj?.header ?? 0),
    existsMedium: editionFlag(raw?.existsMedium),
    existsTaksal: editionFlag(raw?.existsTaksal),
    existsBuddhaDal: editionFlag(raw?.existsBuddhaDal),
  };
}

export async function fetchBaniDbJson(url: string, timeoutMs = 6500): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
