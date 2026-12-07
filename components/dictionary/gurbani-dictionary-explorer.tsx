"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Search,
  Trash2,
} from "lucide-react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { CmsMagneticCard, CmsSection, CmsText } from "@/components/cms/editable-text";
import { useAuth } from "@/components/auth-provider";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import { useLocale } from "@/components/locale-provider";
import {
  GURBANI_DICTIONARY_ENTRIES,
  normalizeGurmukhiLookupToken,
  type GurbaniDictionaryEntry,
} from "@/lib/gurbani-dictionary";
import type { SavedVocabularyItem } from "@/lib/user-workspace";
import {
  SAVED_VOCAB_STORAGE_KEY,
  WordExplorerDrawer,
  readLocalSavedVocab,
} from "@/components/dictionary/word-explorer-drawer";

export function GurbaniDictionaryExplorer() {
  const { user, authReady } = useAuth();
  const { t } = useLocale();

  const [query, setQuery] = useState("");
  const [selectedWord, setSelectedWord] = useState<{
    word: string;
    line?: string;
    ang?: number;
  } | null>(null);
  const [savedVocab, setSavedVocab] = useState<SavedVocabularyItem[]>([]);

  useEffect(() => {
    setSavedVocab(readLocalSavedVocab());
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const qWord = sp.get("word");
      if (qWord) {
        setQuery(qWord);
        setSelectedWord({ word: qWord });
      }
    }
  }, []);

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
          window.localStorage.setItem(
            SAVED_VOCAB_STORAGE_KEY,
            JSON.stringify(remote)
          );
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

  const filteredEntries: GurbaniDictionaryEntry[] = useMemo(() => {
    const clean = normalizeGurmukhiLookupToken(query).toLowerCase();
    if (!clean) return GURBANI_DICTIONARY_ENTRIES;
    return GURBANI_DICTIONARY_ENTRIES.filter((e) => {
      const hay = `${e.gurmukhi} ${e.transliteration} ${e.englishShort} ${e.punjabiShort} ${e.grammaticalForm} ${e.historicalLexicalMeaning} ${e.contextualGurbaniMeaning}`.toLowerCase();
      return hay.includes(clean);
    });
  }, [query]);

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 mx-auto w-full max-w-[1440px] px-3 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
        <CmsSection
          sectionKey="dictionary.hero"
          label="Gurbani Dictionary Header"
          defaultOrder={0}
          className="space-y-4"
        >
          <div className="space-y-2 max-w-3xl">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#C59B27]">
              Mahan Kosh · Prof. Sahib Singh Viyakaran &amp; Darpan · Zero Fabrication
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight">
              <CmsText
                slotKey="dictionary.hero.title"
                label="Dictionary Title"
                as="span"
                defaultText="Referenced Gurbani Dictionary & Vocabulary"
                defaultTextPa={t("dictionary.title")}
              />
            </h1>
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-sm sm:text-base leading-relaxed"
            >
              <CmsText
                slotKey="dictionary.hero.subtitle"
                label="Dictionary Subtitle"
                as="span"
                defaultText="Explore human-reviewed Gurbani terms distinguishing historical lexical meanings, grammatical forms, contextual usage, and verified scripture occurrences."
                defaultTextPa={t("dictionary.subtitle")}
              />
            </p>
          </div>

          {/* Search Bar */}
          <div
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-2xl border p-3.5 flex flex-wrap items-center gap-3"
          >
            <Search className="h-4 w-4 text-[#C59B27] shrink-0" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("dictionary.search_placeholder")}
              className="flex-1 min-w-[200px] bg-transparent text-sm focus:outline-none"
            />
            {query.trim().length > 0 && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="text-xs font-semibold text-[#C59B27] hover:underline"
              >
                Reset
              </button>
            )}
          </div>
        </CmsSection>

        {/* Saved Vocabulary Strip */}
        {savedVocab.length > 0 && (
          <section
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-2xl border p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#C59B27] flex items-center gap-1.5">
                <Bookmark className="h-3.5 w-3.5" />
                Saved Personal Vocabulary ({savedVocab.length})
              </h2>
              {user && (
                <Link
                  href="/workspace"
                  className="text-xs font-semibold text-[#C59B27] hover:underline"
                >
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
                    onClick={() =>
                      setSelectedWord({ word: item.gurmukhi, ang: item.ang })
                    }
                    className="font-bold hover:text-[#C59B27] inline-flex items-center gap-1.5"
                  >
                    <span lang="pa" className="font-gurmukhi text-sm">
                      {item.gurmukhi}
                    </span>
                    <span style={{ color: "var(--theme-text-muted)" }}>
                      — {item.meaning}
                    </span>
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

        {/* Lexicon Cards */}
        {filteredEntries.length === 0 ? (
          <div
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-2xl border p-6 space-y-3 text-sm"
          >
            <p className="font-bold">
              No curated glossary entry matched &ldquo;{query}&rdquo;.
            </p>
            <p style={{ color: "var(--theme-text-muted)" }} className="text-xs">
              We never fabricate automated dictionary definitions. You can inspect live BaniDB occurrences for &ldquo;{query}&rdquo; directly inside the Word Explorer:
            </p>
            <button
              type="button"
              onClick={() => setSelectedWord({ word: query })}
              style={{
                backgroundColor: "var(--accent-primary)",
                color: "var(--cta-text)",
              }}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold"
            >
              <BookOpen className="h-4 w-4" />
              Search &ldquo;{query}&rdquo; in BaniDB Occurrences
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredEntries.map((entry) => (
              <CmsMagneticCard
                key={entry.id}
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-2xl border p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2
                        lang="pa"
                        className="font-gurmukhi text-2xl font-bold leading-snug"
                      >
                        {entry.gurmukhi}
                      </h2>
                      <p className="text-xs font-semibold">
                        {entry.transliteration}{" "}
                        <span
                          style={{ color: "var(--theme-text-muted)" }}
                          className="font-normal"
                        >
                          /{entry.ipaPronunciation}/
                        </span>
                      </p>
                    </div>
                    <span
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="rounded-full border px-2.5 py-0.5 text-[10px] font-bold shrink-0"
                    >
                      {entry.partOfSpeech}
                    </span>
                  </div>

                  <p className="text-sm font-semibold">{entry.englishShort}</p>
                  <p
                    lang="pa"
                    className="font-gurmukhi text-xs font-medium text-[#C59B27]"
                  >
                    {entry.punjabiShort}
                  </p>

                  <p
                    style={{ color: "var(--theme-text-muted)" }}
                    className="text-xs leading-relaxed line-clamp-3"
                  >
                    {entry.contextualGurbaniMeaning}
                  </p>
                </div>

                <div
                  style={{ borderColor: "var(--border-subtle)" }}
                  className="border-t pt-3 flex items-center justify-between gap-2 text-xs"
                >
                  <span style={{ color: "var(--theme-text-muted)" }} className="truncate">
                    {entry.scholarlyNotes[0]?.author}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedWord({
                        word: entry.gurmukhi,
                        ang: entry.occurrences[0]?.ang,
                      })
                    }
                    className="font-bold text-[#C59B27] hover:underline inline-flex items-center gap-1 shrink-0"
                  >
                    Inspect Entry <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </CmsMagneticCard>
            ))}
          </div>
        )}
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
