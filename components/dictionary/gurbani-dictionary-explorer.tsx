"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Library, X, Bookmark, BookOpen, Search, Trash2 } from "lucide-react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { CmsSection, CmsText } from "@/components/cms/editable-text";
import { useAuth } from "@/components/auth-provider";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import { useLocale } from "@/components/locale-provider";
import { GURBANI_DICTIONARY_ENTRIES, normalizeGurmukhiLookupToken } from "@/lib/gurbani-dictionary";
import type { SavedVocabularyItem } from "@/lib/user-workspace";
import {
  SAVED_VOCAB_STORAGE_KEY,
  WordExplorerDrawer,
  readLocalSavedVocab,
} from "@/components/dictionary/word-explorer-drawer";

import { angHref } from "@/lib/ang-reference";
import { studyPaths } from "@/lib/dictionary-passages";
import { searchStudyWords } from "@/lib/dictionary-search";
import { useDictionaryAccess } from "@/components/words/client";
import { DictionaryPassages } from "./dictionary-passages";

export function GurbaniDictionaryExplorer() {
  const { user, authReady } = useAuth();
  return <DictionaryForAccount key={authReady ? user?.id || "guest" : "loading"} />;
}

function DictionaryForAccount() {
  const { user, authReady } = useAuth();
  const { locale } = useLocale();
  const t = (en: string, pa: string) => (locale === "pa" ? pa : en);
  const next = useDictionaryAccess();
  const [params, setParams] = useState(() => new URLSearchParams());
  const field = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [selectedWord, setSelectedWord] = useState<{
    word: string;
    line?: string;
    ang?: number;
  } | null>(null);
  const [savedVocab, setSavedVocab] = useState<SavedVocabularyItem[]>([]);

  // Preserve existing reader links, which use a Gurmukhi token instead of an entry slug.
  useEffect(() => {
    const restore = () => {
      const incoming = new URLSearchParams(window.location.search);
      const token = incoming.get("word");
      const legacy =
        token && !GURBANI_DICTIONARY_ENTRIES.some((e) => e.id === "dict-" + token)
          ? normalizeGurmukhiLookupToken(token)
          : "";
      setParams(incoming);
      setQuery(legacy);
      setSelectedWord(legacy ? { word: legacy } : null);
    };
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  const navigate = (next: URLSearchParams, replace = false) => {
    if (next.toString() === params.toString()) return;
    if (replace) window.history.replaceState(null, "", "?" + next);
    else window.history.pushState(null, "", "?" + next);
    setParams(next);
  };

  useEffect(() => {
    if (authReady && !user?.id) setSavedVocab(readLocalSavedVocab());
  }, [authReady, user?.id]);

  useEffect(() => {
    if (!authReady || !user?.id) return;
    let active = true;
    void (async () => {
      try {
        const headers = await getFreshAuthHeaders();
        const res = await fetch("/api/workspace", { headers, cache: "no-store" });
        if (!res.ok || !active) return;
        const data = await res.json();
        const remote = data?.workspace?.saved_vocabulary;
        if (Array.isArray(remote) && active) {
          setSavedVocab(remote);
        }
      } catch {
        // non-fatal
      }
    })();
    return () => {
      active = false;
    };
  }, [authReady, user?.id]);

  const removeSavedWord = async (id: string) => {
    const nextList = savedVocab.filter((v) => v.id !== id);
    setSavedVocab(nextList);
    if (authReady && !user?.id)
      try {
        window.localStorage.setItem(SAVED_VOCAB_STORAGE_KEY, JSON.stringify(nextList));
      } catch {
        // ignore
      }
    if (user?.id) {
      try {
        const headers = await getFreshAuthHeaders();
        await fetch("/api/workspace", {
          method: "PATCH",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ saved_vocabulary: nextList }),
        });
      } catch {
        // non-fatal
      }
    }
  };

  const choice = GURBANI_DICTIONARY_ENTRIES.find(
    (w) => w.id === "dict-" + (params.get("word") || "simran"),
  );
  const exact = studyPaths.find((p) => p.forms.includes(query.trim()));
  const matches = searchStudyWords(exact?.forms[0] ?? query);
  const word = (!query.trim() && choice) || matches[0];
  const study = studyPaths.find((p) => p.id === word?.id);
  const requested = params.get("form") ?? (exact ? query.trim() : null);
  const form = study?.forms.find((f) => f === requested) ?? study?.forms[0];
  const choose = (id: string, spelling?: string) => {
    setQuery("");
    const next = new URLSearchParams({ word: id.replace(/^dict-/, "") });
    if (spelling) next.set("form", spelling);
    navigate(next);
  };
  const search = (value: string) => {
    setQuery(value);
    const typed = studyPaths.find((p) => p.forms.includes(value.trim()));
    const result = searchStudyWords(typed?.forms[0] ?? value)[0];
    if (!value.trim() || !result) return;
    const next = new URLSearchParams({ word: result.id.slice(5) });
    if (typed && typed.forms[0] !== value.trim()) next.set("form", value.trim());
    navigate(next, true);
  };
  const lookup = (value: string) => {
    setQuery(value);
    field.current?.focus({ preventScroll: true });
    field.current?.scrollIntoView({ block: "center" });
  };
  return (
    <div className="min-h-screen flex flex-col">
      <Header solid />
      <main className="dictionary-study flex-1" lang={locale}>
        <div className="word-study" data-cms-locked="gurbani">
          <CmsSection sectionKey="dictionary.hero" label="Gurbani Dictionary Header" defaultOrder={0}>
            <div className="ws-top">
              <h1>
                <CmsText
                  slotKey="dictionary.hero.title"
                  label="Dictionary Title"
                  as="span"
                  defaultText="Sikh Dictionary"
                  defaultTextPa="ਸਿੱਖ ਸ਼ਬਦਕੋਸ਼"
                />
              </h1>
              <label className="ws-search">
                <Search aria-hidden size={21} />
                <input
                  type="search"
                  ref={field}
                  value={query}
                  autoComplete="off"
                  aria-label={t("Search the dictionary", "ਸ਼ਬਦ ਲੱਭੋ")}
                  placeholder={t("Search in Gurmukhi or English", "ਸੇਵਾ, seva ਜਾਂ service")}
                  onChange={(event) => search(event.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    aria-label={t("Clear search", "ਖੋਜ ਮਿਟਾਓ")}
                    onClick={() => lookup("")}
                  >
                    <X size={18} />
                  </button>
                )}
              </label>
            </div>
          </CmsSection>
          {next.open && (
            <p className="ws-private">
              <Link href="/dictionary/words">{t("Open the full dictionary", "ਪੂਰਾ ਸ਼ਬਦਕੋਸ਼ ਖੋਲ੍ਹੋ")}</Link>
            </p>
          )}
          <div role="status" className="sr-only">
            {matches.length} {t("results", "ਨਤੀਜੇ")} {word?.gurmukhi}
          </div>
          {word ? (
            <>
              <div
                className="ws-featured"
                role="group"
                aria-label={t("Words with sources", "ਸਰੋਤਾਂ ਵਾਲੇ ਸ਼ਬਦ")}
              >
                {studyPaths.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    data-color={p.color}
                    aria-pressed={study?.id === p.id}
                    onClick={() => choose(p.id)}
                  >
                    <span lang="pa" className="font-gurmukhi">
                      {p.forms[0]}
                    </span>
                    <span lang="en">{p.name}</span>
                  </button>
                ))}
              </div>
              <article key={word.id} className="ws-spread" data-color={study?.color}>
                <div className="ws-word">
                  <p className="ws-label">
                    <BookOpen size={16} />
                    {t("Study notes · Draft", "ਖਰੜਾ")}
                  </p>
                  <h2 lang="pa" className="font-gurmukhi">
                    {word.gurmukhi}
                  </h2>
                  <div className="ws-roman" lang="en">
                    {word.transliteration}
                  </div>
                  <div className="ws-gloss">
                    <p lang="en">{word.englishShort}</p>
                    <p lang="pa" className="font-gurmukhi">
                      {word.punjabiShort}
                    </p>
                  </div>
                  <button
                    className="ws-explore"
                    type="button"
                    onClick={() =>
                      setSelectedWord({ word: word.gurmukhi, ang: word.occurrences[0]?.ang })
                    }
                  >
                    <Bookmark size={15} aria-hidden />
                    {t("Explore & save", "ਵੇਖੋ ਅਤੇ ਸੰਭਾਲੋ")}
                  </button>
                  {study && (
                    <div className="ws-extra">
                      <details>
                        <summary>{t("In context", "ਪ੍ਰਸੰਗ")}</summary>
                        <p lang="en">{word.contextualGurbaniMeaning}</p>
                      </details>
                      <details>
                        <summary>{t("Grammar", "ਵਿਆਕਰਨ")}</summary>
                        <p lang="en">
                          {word.partOfSpeech} · {word.grammaticalForm}
                        </p>
                      </details>
                      <details>
                        <summary>{t("Further reading", "ਹੋਰ ਪੜ੍ਹੋ")}</summary>
                        {word.scholarlyNotes.map((note) => (
                          <p lang="en" key={note.sourceTitle}>
                            {note.sourceTitle} · {note.author}
                          </p>
                        ))}
                      </details>
                    </div>
                  )}
                </div>
                {study && form ? (
                  <DictionaryPassages
                    key={form}
                    recordId={params.get("ref")}
                    onRecord={(id) => {
                      const next = new URLSearchParams(params);
                      next.set("ref", id);
                      navigate(next, true);
                    }}
                    forms={study.forms}
                    form={form}
                    onForm={(f) => choose(word.id, f)}
                  />
                ) : (
                  <div className="ws-notes">
                    <h3>{t("In context", "ਪ੍ਰਸੰਗ")}</h3>
                    <p lang="en">{word.contextualGurbaniMeaning}</p>
                    {word.occurrences.length > 0 && (
                      <div className="ws-links">
                        {word.occurrences.map(({ ang }) => (
                          <Link key={ang} href={angHref(ang)}>
                            {t("Source Ang", "ਸਰੋਤ ਅੰਗ")} {ang}
                            <ArrowUpRight size={16} />
                          </Link>
                        ))}
                      </div>
                    )}
                    <details>
                      <summary>{t("Grammar", "ਵਿਆਕਰਨ")}</summary>
                      <p lang="en">
                        {word.partOfSpeech} · {word.grammaticalForm}
                      </p>
                    </details>
                    <details>
                      <summary>{t("Further reading", "ਹੋਰ ਪੜ੍ਹੋ")}</summary>
                      <p>
                        {t(
                          "Suggested reading. The study notes above are LearnSikhi drafts.",
                          "ਹੋਰ ਪੜ੍ਹਨ ਲਈ ਸੁਝਾਅ। ਉੱਪਰ ਦਿੱਤੇ ਨੋਟ LearnSikhi ਦੇ ਖਰੜੇ ਹਨ।",
                        )}
                      </p>
                      {word.scholarlyNotes.map((note) => (
                        <p lang="en" key={note.sourceTitle}>
                          {note.sourceTitle} · {note.author}
                        </p>
                      ))}
                    </details>
                  </div>
                )}
              </article>
              <div className="ws-caption">
                <CmsText
                  slotKey="dictionary.hero.subtitle"
                  label="Dictionary Subtitle"
                  as="span"
                  defaultText="Explore study notes, grammar and references. The source checks cover spellings and locations. The explanations are drafts."
                  defaultTextPa="ਸ਼ਬਦਾਂ ਦੇ ਅਰਥ, ਵਿਆਕਰਨ ਅਤੇ ਹਵਾਲੇ ਵੇਖੋ। ਲਿਖਤ ਅਤੇ ਹਵਾਲਿਆਂ ਦਾ ਮਿਲਾਨ ਕੀਤਾ ਗਿਆ ਹੈ। ਵਿਆਖਿਆਵਾਂ ਹਾਲੇ ਖਰੜੇ ਹਨ।"
                />
              </div>
              <div className="ws-bar">
                <h3>
                  <Library size={20} />
                  {query.trim() ? t("Matches", "ਨਤੀਜੇ") : t("Browse words", "ਸ਼ਬਦ ਵੇਖੋ")}{" "}
                  <span>{matches.length}</span>
                </h3>
                {query && <button onClick={() => lookup("")}>{t("All words", "ਸਾਰੇ ਸ਼ਬਦ")}</button>}
              </div>
              <div className="ws-list">
                {matches.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    aria-current={item === word ? "true" : undefined}
                    onClick={() => {
                      choose(item.id);
                      field.current?.scrollIntoView({ block: "center" });
                    }}
                  >
                    <span lang="pa" className="font-gurmukhi">
                      {item.gurmukhi}
                    </span>
                    <span lang="en">{item.transliteration}</span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="ws-empty">
              <h3>{t("No match in this glossary yet", "ਇਸ ਸ਼ਬਦਕੋਸ਼ ਵਿੱਚ ਕੋਈ ਨਤੀਜਾ ਨਹੀਂ ਮਿਲਿਆ")}</h3>
              <button type="button" onClick={() => setSelectedWord({ word: query })}>
                {t("Open Word Explorer", "ਸ਼ਬਦ ਖੋਜ ਖੋਲ੍ਹੋ")}
              </button>
              <button onClick={() => lookup("")}>{t("Browse all words", "ਸਾਰੇ ਸ਼ਬਦ ਵੇਖੋ")}</button>
            </div>
          )}
          {/* Saved Vocabulary Strip */}
          {savedVocab.length > 0 && (
            <section
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="mt-6 rounded-2xl border p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-gold flex items-center gap-1.5">
                  <Bookmark className="h-3.5 w-3.5" />
                  Saved Personal Vocabulary ({savedVocab.length})
                </h2>
                {user && (
                  <Link href="/workspace" className="text-xs font-semibold text-gold hover:underline">
                    View in Personal Workspace →
                  </Link>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {savedVocab.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedWord({ word: item.gurmukhi, ang: item.ang })}
                      className="font-bold hover:text-gold inline-flex items-center gap-1.5"
                    >
                      <span lang="pa" className="font-gurmukhi text-sm">
                        {item.gurmukhi}
                      </span>
                      <span style={{ color: "var(--theme-text-muted)" }}>— {item.meaning}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeSavedWord(item.id)}
                      aria-label={`Remove ${item.gurmukhi} from saved vocabulary`}
                      className="opacity-65 hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>
      <Footer />

      <WordExplorerDrawer
        word={selectedWord?.word || null}
        contextLine={selectedWord?.line}
        contextAng={selectedWord?.ang}
        onClose={() => setSelectedWord(null)}
        onVocabChange={setSavedVocab}
      />
    </div>
  );
}
