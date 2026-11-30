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
  LANGUAGE_STORAGE_KEY,
  UI_TRANSLATIONS,
  type AppLanguage,
  type UiDictionary,
} from "@/lib/i18n/punjabi";

interface LanguageContextValue {
  lang: AppLanguage;
  isPunjabi: boolean;
  dict: UiDictionary;
  setLang: (next: AppLanguage) => void;
  toggleLang: () => void;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: "en",
  isPunjabi: false,
  dict: UI_TRANSLATIONS.en,
  setLang: () => {},
  toggleLang: () => {},
});

function applyLanguageToDocument(lang: AppLanguage) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.setAttribute("lang", lang);
  root.setAttribute("data-lang", lang);
}

export function LanguageProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  // Always initialize to "en" for SSR/hydration parity; hydrate from localStorage after mount.
  const [lang, setLangState] = useState<AppLanguage>("en");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
      const initial: AppLanguage = saved === "pa" ? "pa" : "en";
      setLangState(initial);
      applyLanguageToDocument(initial);
    } catch {
      applyLanguageToDocument("en");
    }
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== LANGUAGE_STORAGE_KEY) return;
      const next: AppLanguage = e.newValue === "pa" ? "pa" : "en";
      setLangState(next);
      applyLanguageToDocument(next);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const setLang = useCallback((next: AppLanguage) => {
    setLangState(next);
    applyLanguageToDocument(next);
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => {
      const next: AppLanguage = prev === "pa" ? "en" : "pa";
      applyLanguageToDocument(next);
      try {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      isPunjabi: lang === "pa",
      dict: UI_TRANSLATIONS[lang],
      setLang,
      toggleLang,
    }),
    [lang, setLang, toggleLang]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
