"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Check,
  Loader2,
  ScrollText,
  Volume2,
  X,
} from "lucide-react";
import { ModalPortal } from "@/components/ui/modal-portal";
import { useAuth } from "@/components/auth-provider";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import { useLocale } from "@/components/locale-provider";
import {
  findDictionaryEntryByWord,
  normalizeGurmukhiLookupToken,
  type GurbaniDictionaryEntry,
} from "@/lib/gurbani-dictionary";
import type { SavedVocabularyItem } from "@/lib/user-workspace";

export const SAVED_VOCAB_STORAGE_KEY = "learnsikhi_saved_vocab_v1";

interface LiveOccurrenceVerse {
  verseId: number;
  pageNo: number;
  writer: string;
  raag: string;
  gurmukhiUnicode: string;
  englishTranslation: string;
}

export function readLocalSavedVocab(): SavedVocabularyItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SAVED_VOCAB_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? (parsed as SavedVocabularyItem[]) : [];
  } catch {
    return [];
  }
}

export function WordExplorerDrawer({
  word,
  contextLine,
  contextAng,
  onClose,
  onVocabChange,
}: {
  word: string | null;
  contextLine?: string;
  contextAng?: number;
  onClose: () => void;
  onVocabChange?: (items: SavedVocabularyItem[]) => void;
}) {
  const { user, authReady } = useAuth();
  const { t } = useLocale();

  const cleanWord = word ? normalizeGurmukhiLookupToken(word) : "";
  const entry: GurbaniDictionaryEntry | null = cleanWord
    ? findDictionaryEntryByWord(cleanWord)
    : null;

  const [liveOccurrences, setLiveOccurrences] = useState<LiveOccurrenceVerse[]>([]);
  const [loadingOccurrences, setLoadingOccurrences] = useState(false);
  const [savedVocab, setSavedVocab] = useState<SavedVocabularyItem[]>([]);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  useEffect(() => {
    setSavedVocab(readLocalSavedVocab());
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
          onVocabChange?.(remote);
        }
      } catch {
        // non-fatal
      }
    })();
    return () => {
      active = false;
    };
  }, [authReady, user?.id, onVocabChange]);

  useEffect(() => {
    if (!cleanWord) {
      setLiveOccurrences([]);
      return;
    }
    let active = true;
    setLoadingOccurrences(true);
    void (async () => {
      try {
        const res = await fetch(
          `/api/banidb?q=${encodeURIComponent(cleanWord)}&searchtype=2`,
          { cache: "no-store" }
        );
        if (!res.ok || !active) return;
        const data = await res.json();
        if (active && Array.isArray(data?.verses)) {
          setLiveOccurrences(data.verses.slice(0, 4));
        }
      } catch {
        // ignore network issues cleanly
      } finally {
        if (active) setLoadingOccurrences(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [cleanWord]);

  useEffect(() => {
    if (!cleanWord) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cleanWord, onClose]);

  if (!cleanWord) return null;

  const vocabId = entry ? entry.id : `tok-${cleanWord}`;
  const isSaved = savedVocab.some(
    (v) => v.id === vocabId || v.gurmukhi === (entry?.gurmukhi || cleanWord)
  );

  const toggleSaveWord = async () => {
    const nextItem: SavedVocabularyItem = {
      id: vocabId,
      gurmukhi: entry?.gurmukhi || cleanWord,
      transliteration: entry?.transliteration,
      meaning: entry
        ? `${entry.englishShort} (${entry.punjabiShort})`
        : contextLine
          ? `Encountered in context (Ang ${contextAng || "Bani"})`
          : "Saved from Nitnem / Dictionary reader",
      source_ref: entry
        ? entry.scholarlyNotes[0]?.citation
        : contextAng
          ? `Sri Guru Granth Sahib Ji · Ang ${contextAng}`
          : "BaniDB Word Explorer",
      ang: entry?.occurrences[0]?.ang || contextAng,
      saved_at: new Date().toISOString(),
    };

    const nextList = isSaved
      ? savedVocab.filter(
          (v) => v.id !== vocabId && v.gurmukhi !== nextItem.gurmukhi
        )
      : [nextItem, ...savedVocab].slice(0, 120);

    setSavedVocab(nextList);
    onVocabChange?.(nextList);
    try {
      window.localStorage.setItem(SAVED_VOCAB_STORAGE_KEY, JSON.stringify(nextList));
    } catch {
      // ignore
    }

    if (user?.id) {
      try {
        const headers = await getFreshAuthHeaders();
        const res = await fetch("/api/workspace", {
          method: "PATCH",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ saved_vocabulary: nextList }),
        });
        if (res.ok) {
          setSaveNotice(t("status.saved_workspace"));
          window.setTimeout(() => setSaveNotice(null), 2400);
          return;
        }
      } catch {
        // local save preserved
      }
    }
    setSaveNotice(t("status.saved_guest"));
    window.setTimeout(() => setSaveNotice(null), 2400);
  };

  return (
    <ModalPortal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Word Explorer for ${cleanWord}`}
        className="fixed inset-0 z-[1000] flex items-center justify-end bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      >
        <aside
          onClick={(e) => e.stopPropagation()}
          style={{
            backgroundColor: "var(--modal-bg)",
            borderColor: "var(--modal-border)",
            color: "var(--text-primary)",
          }}
          className="h-full w-full max-w-lg overflow-y-auto border-l p-5 sm:p-6 shadow-2xl space-y-5"
        >
          <div className="flex items-start justify-between gap-3 border-b pb-4" style={{ borderColor: "var(--border-subtle)" }}>
            <div className="space-y-1 min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#C59B27]">
                {t("nav.dictionary")}
              </p>
              <h2 lang="pa" className="font-gurmukhi text-3xl font-bold leading-snug">
                {entry?.gurmukhi || cleanWord}
              </h2>
              {entry && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold">{entry.transliteration}</span>
                  <span style={{ color: "var(--theme-text-muted)" }} className="inline-flex items-center gap-1">
                    <Volume2 className="h-3.5 w-3.5 text-[#C59B27]" /> /{entry.ipaPronunciation}/
                  </span>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("actions.close")}
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border hover:border-[#C59B27]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Save Word Button */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => void toggleSaveWord()}
              aria-pressed={isSaved}
              style={{
                backgroundColor: isSaved
                  ? "var(--bg-tertiary)"
                  : "var(--accent-primary)",
                color: isSaved ? "var(--text-primary)" : "var(--cta-text)",
                borderColor: "var(--accent-primary)",
              }}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold hover:brightness-105 transition"
            >
              {isSaved ? <Check className="h-4 w-4 text-emerald-500" /> : <Bookmark className="h-4 w-4" />}
              <span>{isSaved ? t("dictionary.saved_word") : t("dictionary.save_word")}</span>
            </button>
            <Link
              href={`/dictionary?word=${encodeURIComponent(cleanWord)}`}
              onClick={onClose}
              className="text-xs font-semibold text-[#C59B27] hover:underline inline-flex items-center gap-1"
            >
              Open Full Dictionary <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {saveNotice && (
            <p role="status" aria-live="polite" className="text-xs font-semibold text-emerald-500">
              {saveNotice}
            </p>
          )}

          {entry ? (
            <div className="space-y-4 text-sm">
              <div
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-xl border p-4 space-y-2"
              >
                <p className="font-semibold text-base">{entry.englishShort}</p>
                <p lang="pa" className="font-gurmukhi text-sm leading-relaxed text-[#C59B27]">
                  {entry.punjabiShort}
                </p>
                <div className="pt-1 text-xs" style={{ color: "var(--theme-text-muted)" }}>
                  <strong>{t("dictionary.grammar_note")}:</strong> {entry.partOfSpeech} · {entry.grammaticalForm}
                </div>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#C59B27]">
                  {t("dictionary.historical_meaning")}
                </h3>
                <p style={{ color: "var(--theme-text-muted)" }} className="text-xs leading-relaxed">
                  {entry.historicalLexicalMeaning}
                </p>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#C59B27]">
                  {t("dictionary.contextual_meaning")}
                </h3>
                <p style={{ color: "var(--theme-text-muted)" }} className="text-xs leading-relaxed">
                  {entry.contextualGurbaniMeaning}
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#C59B27]">
                  Referenced Scholarly Interpretations
                </h3>
                {entry.scholarlyNotes.map((s, idx) => (
                  <div
                    key={idx}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="rounded-xl border p-3 text-xs space-y-1"
                  >
                    <div className="font-bold">
                      {s.author} · {s.sourceTitle}
                    </div>
                    <p style={{ color: "var(--theme-text-muted)" }}>{s.note}</p>
                    <p className="text-[11px] opacity-75">Ref: {s.citation}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-xl border p-4 space-y-2 text-xs leading-relaxed"
            >
              <p className="font-bold flex items-center gap-1.5">
                <ScrollText className="h-4 w-4 text-[#C59B27]" />
                Referenced Lexicon Notice
              </p>
              <p style={{ color: "var(--theme-text-muted)" }}>
                &ldquo;<span lang="pa" className="font-gurmukhi font-bold">{cleanWord}</span>&rdquo; is not yet in our human-reviewed lexicon subset. Learn Sikhi never fabricates AI definitions or scrapes copyrighted dictionaries. Live scripture occurrences from BaniDB appear below:
              </p>
              {contextLine && (
                <p lang="pa" className="font-gurmukhi text-sm pt-1 border-t" style={{ borderColor: "var(--border-subtle)" }}>
                  {contextLine} {contextAng ? `(Ang ${contextAng})` : ""}
                </p>
              )}
            </div>
          )}

          {/* Related Gurbani Occurrences */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#C59B27] flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5" />
              {t("dictionary.occurrences")}
            </h3>
            {entry?.occurrences.map((occ, idx) => (
              <Link
                key={`cur-${idx}`}
                href={`/granths?ang=${occ.ang}`}
                onClick={onClose}
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                className="block rounded-xl border p-3 hover:border-[#C59B27] transition space-y-1"
              >
                <p lang="pa" className="font-gurmukhi text-sm font-bold">
                  {occ.gurmukhiLine}
                </p>
                <p style={{ color: "var(--theme-text-muted)" }} className="text-xs">
                  {occ.translation}
                </p>
                <span className="text-[11px] font-semibold text-[#C59B27] inline-flex items-center gap-1">
                  {occ.sourceLabel} <ArrowUpRight className="h-3 w-3" />
                </span>
              </Link>
            ))}

            {loadingOccurrences && (
              <p className="text-xs inline-flex items-center gap-1.5 opacity-75">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking BaniDB scripture index...
              </p>
            )}

            {!loadingOccurrences &&
              liveOccurrences.map((occ) => (
                <Link
                  key={`live-${occ.verseId}`}
                  href={`/granths?ang=${occ.pageNo}`}
                  onClick={onClose}
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="block rounded-xl border p-3 hover:border-[#C59B27] transition space-y-1"
                >
                  <p lang="pa" className="font-gurmukhi text-sm font-bold">
                    {occ.gurmukhiUnicode}
                  </p>
                  {occ.englishTranslation && (
                    <p style={{ color: "var(--theme-text-muted)" }} className="text-xs">
                      {occ.englishTranslation}
                    </p>
                  )}
                  <span className="text-[11px] font-semibold text-[#C59B27]">
                    {occ.writer} · {occ.raag} · Ang {occ.pageNo}
                  </span>
                </Link>
              ))}
          </div>
        </aside>
      </div>
    </ModalPortal>
  );
}
