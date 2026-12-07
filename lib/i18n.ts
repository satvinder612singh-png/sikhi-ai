import { EN_DICTIONARY, type TranslationKey } from "./i18n/en";
import { PA_DICTIONARY, PA_STRINGS_REQUIRING_HUMAN_REVIEW } from "./i18n/pa";

export type LocaleCode = "en" | "pa";

/**
 * Architecture contract prepared for future Shahmukhi (`pa-Arab`, RTL) phase
 * without enabling incomplete RTL UI chrome yet.
 */
export type FutureLocaleCode = LocaleCode | "pa-Arab";

export interface LocaleDescriptor {
  code: FutureLocaleCode;
  htmlLang: string;
  script: "Latn" | "Guru" | "Arab";
  dir: "ltr" | "rtl";
  label: string;
  nativeLabel: string;
  enabled: boolean;
}

export const SUPPORTED_LOCALES: Record<FutureLocaleCode, LocaleDescriptor> = {
  en: {
    code: "en",
    htmlLang: "en",
    script: "Latn",
    dir: "ltr",
    label: "English",
    nativeLabel: "English",
    enabled: true,
  },
  pa: {
    code: "pa",
    htmlLang: "pa",
    script: "Guru",
    dir: "ltr",
    label: "Punjabi (Gurmukhi)",
    nativeLabel: "ਪੰਜਾਬੀ",
    enabled: true,
  },
  "pa-Arab": {
    code: "pa-Arab",
    htmlLang: "pa-Arab",
    script: "Arab",
    dir: "rtl",
    label: "Punjabi (Shahmukhi - Planned)",
    nativeLabel: "پنجابی",
    enabled: false,
  },
};

export const LOCALE_STORAGE_KEY = "learn_sikhi_locale_v1";

export function isValidLocaleCode(val: unknown): val is LocaleCode {
  return val === "en" || val === "pa";
}

/**
 * Translates an interface key using the active locale with automatic safe
 * fallback to English whenever a translation key is unavailable.
 */
export function translateUi(locale: LocaleCode, key: TranslationKey): string {
  if (locale === "pa") {
    const localized = PA_DICTIONARY[key];
    if (localized && localized.trim().length > 0) {
      return localized;
    }
  }
  return EN_DICTIONARY[key];
}

export function needsLinguisticReview(
  locale: LocaleCode,
  key: TranslationKey
): boolean {
  return locale === "pa" && PA_STRINGS_REQUIRING_HUMAN_REVIEW.has(key);
}

export type { TranslationKey };
