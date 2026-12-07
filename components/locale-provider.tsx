"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  LOCALE_STORAGE_KEY,
  SUPPORTED_LOCALES,
  isValidLocaleCode,
  needsLinguisticReview,
  translateUi,
  type LocaleCode,
  type LocaleDescriptor,
  type TranslationKey,
} from "@/lib/i18n";

interface LocaleContextValue {
  locale: LocaleCode;
  dir: "ltr" | "rtl";
  descriptor: LocaleDescriptor;
  setLocale: (next: LocaleCode) => void;
  t: (key: TranslationKey) => string;
  needsReview: (key: TranslationKey) => boolean;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: "en",
  dir: "ltr",
  descriptor: SUPPORTED_LOCALES.en,
  setLocale: () => {},
  t: (key) => translateUi("en", key),
  needsReview: () => false,
});

function applyLocaleToDocument(next: LocaleCode) {
  if (typeof document === "undefined") return;
  const meta = SUPPORTED_LOCALES[next];
  const root = document.documentElement;
  root.setAttribute("lang", meta.htmlLang);
  root.setAttribute("dir", meta.dir);
  root.setAttribute("data-locale", next);
}

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<LocaleCode>("en");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      if (isValidLocaleCode(saved)) {
        setLocaleState(saved);
        applyLocaleToDocument(saved);
      } else {
        const attr = document.documentElement.getAttribute("data-locale");
        if (isValidLocaleCode(attr)) {
          setLocaleState(attr);
          applyLocaleToDocument(attr);
        }
      }
    } catch {
      // ignore storage unavailability
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === LOCALE_STORAGE_KEY && isValidLocaleCode(e.newValue)) {
        setLocaleState(e.newValue);
        applyLocaleToDocument(e.newValue);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const setLocale = useCallback((next: LocaleCode) => {
    if (!isValidLocaleCode(next)) return;
    setLocaleState(next);
    applyLocaleToDocument(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
      window.dispatchEvent(
        new CustomEvent("learnsikhi-locale-changed", { detail: { locale: next } })
      );
    } catch {
      // ignore
    }
  }, []);

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      dir: SUPPORTED_LOCALES[locale].dir,
      descriptor: SUPPORTED_LOCALES[locale],
      setLocale,
      t: (key: TranslationKey) => translateUi(locale, key),
      needsReview: (key: TranslationKey) => needsLinguisticReview(locale, key),
    }),
    [locale, setLocale]
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}
