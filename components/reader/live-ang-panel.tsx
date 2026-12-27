"use client";

import {
  DEFAULT_GURBANI_READING_PREFS,
  GURMUKHI_SIZE_CLASS,
  READING_SURFACES,
  effectiveLayers,
  loadReadingPrefs,
  saveReadingPrefs,
  type GurbaniReadingPrefs,
} from "@/lib/reader-prefs";
import React, { useCallback, useEffect, useState } from "react";
import { Bookmark, ChevronLeft, ChevronRight, Quote } from "lucide-react";
import { VoiceReaderBar } from "@/components/interactive/voice-reader-bar";
import type { PuratanChapterSample } from "@/lib/puratan-library";
import { useDictionaryAccess } from "@/components/words/client";
import dynamic from "next/dynamic";

const WordPanel = dynamic(() => import("@/components/words/panel").then((m) => m.WordPanel), { ssr: false });
const LineWords = dynamic(() => import("@/components/words/parts").then((m) => m.LineWords), { ssr: false });

export interface LiveAngVerse {
  verseId: number;
  pageNo: number;
  writer: string;
  raag: string;
  gurmukhiUnicode: string;
  larivaarUnicode: string;
  transliteration: string;
  punjabiViakhia: string;
  punjabiViakhiaSource?: string;
  englishTranslation: string;
  englishTranslationSource?: string;
}

interface LiveAngPanelProps {
  workId: string;
  supportsLiveAng: boolean;
  initialAng?: number;
  initialLarivaar?: boolean;
  chapters: PuratanChapterSample[];
  mode: "ang" | "chapters";
  onAngChange?: (ang: number) => void;
  onBookmarkAng?: (ang: number, sampleLine: string) => void;
  onCiteAng?: (ang: number, sampleLine: string, translation?: string) => void;
  /** Checking a reference: no read-aloud. */
  reference?: boolean;
}

export function LiveAngPanel({
  workId,
  supportsLiveAng,
  initialAng = 1,
  initialLarivaar = false,
  chapters,
  mode,
  onAngChange,
  onBookmarkAng,
  onCiteAng,
  reference = false,
}: LiveAngPanelProps) {
  const [activeAng, setActiveAng] = useState(
    Math.max(1, Math.min(1430, initialAng || 1))
  );
  const [angInput, setAngInput] = useState(String(activeAng));
  const [verses, setVerses] = useState<LiveAngVerse[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [larivaar, setLarivaar] = useState(initialLarivaar);
  const [selectedChapterIdx, setSelectedChapterIdx] = useState(0);
  const [prefs, setPrefs] = useState<GurbaniReadingPrefs>(DEFAULT_GURBANI_READING_PREFS);
  const [prefsOpen, setPrefsOpen] = useState(false);
  useEffect(() => {
    setPrefs(loadReadingPrefs());
  }, []);
  const updatePrefs = useCallback((patch: Partial<GurbaniReadingPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveReadingPrefs(next);
      return next;
    });
  }, []);
  const { open: dictionary } = useDictionaryAccess(), [lookedUp, setLookedUp] = useState<string | null>(null), closeWord = useCallback(() => setLookedUp(null), []);
  const layers = effectiveLayers(prefs);
  const surface = prefs.surface === "theme" ? null : READING_SURFACES[prefs.surface];
  // Escape leaves distraction-free mode.
  useEffect(() => {
    if (!prefs.focus) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") updatePrefs({ focus: false });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prefs.focus, updatePrefs]);

  const angRequestRef = React.useRef<AbortController | null>(null);

  const loadAng = useCallback(
    async (angNum: number) => {
      const clamped = Math.max(1, Math.min(1430, Math.trunc(angNum)));
      angRequestRef.current?.abort();
      const request = new AbortController();
      angRequestRef.current = request;

      setActiveAng(clamped);
      setAngInput(String(clamped));
      onAngChange?.(clamped);
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch(`/api/banidb?ang=${clamped}`, {
          signal: request.signal,
        });
        const data = await res.json().catch(() => null);
        if (request.signal.aborted) return;
        if (
          !res.ok ||
          !data?.ok ||
          data.ang !== clamped ||
          !Array.isArray(data.verses) ||
          data.verses.length === 0 ||
          data.verses.some((verse: LiveAngVerse) => verse.pageNo !== clamped)
        ) {
          throw new Error("Could not verify Gurbani verses for this Ang.");
        }
        setVerses(data.verses as LiveAngVerse[]);
      } catch (err) {
        if (!request.signal.aborted) {
          setErrorMsg(
            err instanceof Error ? err.message : "Unable to load Ang right now."
          );
        }
      } finally {
        if (!request.signal.aborted) setLoading(false);
      }
    },
    [onAngChange]
  );

  useEffect(() => () => angRequestRef.current?.abort(), []);

  useEffect(() => {
    if (supportsLiveAng && mode === "ang") {
      void loadAng(initialAng || 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supportsLiveAng, mode]);

  const firstVerse = verses[0];

  return (
    <div className="h-full w-full overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-3xl mx-auto space-y-6">
        {supportsLiveAng && mode === "ang" && (
          <section
            aria-label={`Ang ${activeAng} reading view`}
            data-reading-surface={prefs.surface}
            data-reading-focus={prefs.focus ? "on" : "off"}
            style={
              (surface
                ? {
                    backgroundColor: surface.bg,
                    borderColor: surface.border,
                    color: surface.text,
                    "--bg-surface": surface.bg,
                    "--bg-tertiary": "transparent",
                    "--border-subtle": surface.border,
                    "--accent-text": surface.accent,
                    "--accent-primary": surface.accent,
                    "--theme-text-muted": surface.muted,
                    "--text-primary": surface.text,
                  }
                : {
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }) as React.CSSProperties
            }
            className="rounded-2xl border p-4 sm:p-6 space-y-4 shadow-sm transition-colors duration-300 motion-reduce:transition-none"
          >
            <div
              style={{ borderColor: "var(--border-subtle)" }}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4"
            >
              <div>
                <p
                  style={{ color: "var(--accent-text)" }}
                  className="text-[11px] font-bold uppercase tracking-[0.18em]"
                >
                  Canonical Sri Guru Granth Sahib Ji · Ang {activeAng} of 1430
                </p>
                <h2 className="font-serif text-xl font-bold mt-0.5">
                  Ang {activeAng} · Gurmukhi, Darpan Teeka &amp; Translation
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={activeAng <= 1 || loading}
                  onClick={() => void loadAng(activeAng - 1)}
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void loadAng(Number(angInput) || 1);
                  }}
                  className="flex items-center gap-1"
                >
                  <input
                    type="number"
                    min={1}
                    max={1430}
                    aria-label="Jump to Gurbani Ang"
                    value={angInput}
                    onChange={(e) => setAngInput(e.target.value)}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                    className="w-16 rounded-lg border px-2 py-1.5 text-xs font-bold text-center"
                  />
                  <button
                    type="submit"
                    style={{
                      backgroundColor: "var(--accent-primary)",
                      color: "var(--cta-text)",
                    }}
                    className="rounded-lg px-2.5 py-1.5 text-xs font-bold"
                  >
                    Go
                  </button>
                </form>
                <button
                  type="button"
                  disabled={activeAng >= 1430 || loading}
                  onClick={() => void loadAng(activeAng + 1)}
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setLarivaar((v) => !v)}
                  style={
                    larivaar
                      ? {
                          backgroundColor: "var(--accent-primary)",
                          color: "var(--cta-text)",
                          borderColor: "var(--accent-primary)",
                        }
                      : {
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                        }
                  }
                  className="rounded-lg border px-2.5 py-1.5 text-xs font-bold"
                >
                  {larivaar ? "Larivaar" : "Padchhed"}
                </button>
                <button
                  type="button"
                  aria-expanded={prefsOpen}
                  aria-controls="reading-comfort-panel"
                  onClick={() => setPrefsOpen((v) => !v)}
                  style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                  className="rounded-lg border px-2.5 py-1.5 text-xs font-bold"
                >
                  Reading comfort
                </button>
              </div>
            </div>

            {!reference && !loading && verses.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <VoiceReaderBar
                  title={`Ang ${activeAng}`}
                  text={verses
                    .map((v) => v.englishTranslation)
                    .filter(Boolean)
                    .join(" ")}
                  punjabiText={verses
                    .map((v) => v.punjabiViakhia || v.gurmukhiUnicode)
                    .filter(Boolean)
                    .join(" ")}
                  sourceKey={`reader-ang-${activeAng}`}
                  label={`Listen to Ang ${activeAng}`}
                />
                <div className="flex items-center gap-1.5">
                  {onBookmarkAng && (
                    <button
                      type="button"
                      onClick={() =>
                        onBookmarkAng(activeAng, firstVerse?.gurmukhiUnicode || "")
                      }
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold hover:border-[var(--accent-primary)]"
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      Bookmark Ang {activeAng}
                    </button>
                  )}
                  {onCiteAng && (
                    <button
                      type="button"
                      onClick={() =>
                        onCiteAng(
                          activeAng,
                          firstVerse?.gurmukhiUnicode || "",
                          firstVerse?.englishTranslation || ""
                        )
                      }
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold hover:border-[var(--accent-primary)]"
                    >
                      <Quote className="w-3.5 h-3.5" />
                      Cite Ang
                    </button>
                  )}
                </div>
              </div>
            )}

            {prefsOpen && (
              <div
                id="reading-comfort-panel"
                role="group"
                aria-label="Reading comfort"
                style={{ borderColor: "var(--border-subtle)" }}
                className="grid gap-3 rounded-xl border p-3 text-xs sm:grid-cols-2"
              >
                <label className="flex items-center justify-between gap-2">
                  <span className="font-semibold">Text size</span>
                  <select
                    value={prefs.textSize}
                    onChange={(e) => updatePrefs({ textSize: e.target.value as GurbaniReadingPrefs["textSize"] })}
                    style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)", color: "inherit" }}
                    className="rounded-lg border px-2 py-1"
                  >
                    <option value="md">Medium</option>
                    <option value="lg">Large</option>
                    <option value="xl">Extra large</option>
                    <option value="2xl">Largest</option>
                  </select>
                </label>
                <label className="flex items-center justify-between gap-2">
                  <span className="font-semibold">Reading surface</span>
                  <select
                    value={prefs.surface}
                    onChange={(e) => updatePrefs({ surface: e.target.value as GurbaniReadingPrefs["surface"] })}
                    style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)", color: "inherit" }}
                    className="rounded-lg border px-2 py-1"
                  >
                    <option value="theme">Match site theme</option>
                    <option value="light">Light</option>
                    <option value="sepia">Sepia</option>
                    <option value="dark">Dark</option>
                  </select>
                </label>
                <label className="flex items-center justify-between gap-2">
                  <span className="font-semibold">Line spacing</span>
                  <select
                    value={prefs.lineSpacing}
                    onChange={(e) => updatePrefs({ lineSpacing: e.target.value as GurbaniReadingPrefs["lineSpacing"] })}
                    style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)", color: "inherit" }}
                    className="rounded-lg border px-2 py-1"
                  >
                    <option value="standard">Standard</option>
                    <option value="relaxed">Relaxed</option>
                  </select>
                </label>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <label className="inline-flex items-center gap-1.5">
                    <input type="checkbox" checked={prefs.showTransliteration} onChange={(e) => updatePrefs({ showTransliteration: e.target.checked })} />
                    Transliteration
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input type="checkbox" checked={prefs.showTeeka} onChange={(e) => updatePrefs({ showTeeka: e.target.checked })} />
                    Punjabi Teeka
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input type="checkbox" checked={prefs.showEnglish} onChange={(e) => updatePrefs({ showEnglish: e.target.checked })} />
                    English
                  </label>
                </div>
                <label className="inline-flex items-center gap-1.5 sm:col-span-2">
                  <input type="checkbox" checked={prefs.focus} onChange={(e) => updatePrefs({ focus: e.target.checked })} />
                  <span>
                    <span className="font-semibold">Distraction-free</span> — Gurmukhi with one translation only (press Esc to leave)
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => updatePrefs({ ...DEFAULT_GURBANI_READING_PREFS })}
                  className="justify-self-start text-xs font-semibold underline sm:col-span-2"
                >
                  Reset reading settings
                </button>
              </div>
            )}

            {loading ? (
              <div
                style={{ color: "var(--theme-text-muted)" }}
                className="py-12 text-center text-sm"
              >
                Loading Ang {activeAng} from BaniDB…
              </div>
            ) : errorMsg ? (
              <div className="py-8 text-center space-y-2 text-xs">
                <p className="font-semibold">{errorMsg}</p>
                <button
                  type="button"
                  onClick={() => void loadAng(activeAng)}
                  style={{
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                  }}
                  className="rounded-lg px-3.5 py-1.5 font-bold"
                >
                  Retry Ang {activeAng}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {verses.map((v) => (
                  <article
                    key={v.verseId}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="rounded-xl border p-4 space-y-2"
                  >
                    <p
                      lang="pa"
                      style={{ color: "var(--text-primary)" }}
                      className={`font-gurmukhi ${GURMUKHI_SIZE_CLASS[prefs.textSize]} ${prefs.lineSpacing === "relaxed" ? "leading-[1.9]" : "leading-snug"}`}
                    >
                      {larivaar ? v.larivaarUnicode : dictionary ? <LineWords text={v.gurmukhiUnicode} onWord={setLookedUp} plain /> : v.gurmukhiUnicode}
                    </p>
                    {layers.transliteration && v.transliteration && (
                      <p
                        style={{ color: "var(--theme-text-muted)" }}
                        className="text-xs italic"
                      >
                        {v.transliteration}
                      </p>
                    )}
                    {layers.teeka && v.punjabiViakhia && (
                      <p
                        lang="pa"
                        style={{ borderColor: "var(--border-subtle)" }}
                        className="font-gurmukhi text-sm sm:text-base leading-relaxed pt-2 border-t"
                      >
                        <strong style={{ color: "var(--accent-text)" }}>
                          {v.punjabiViakhiaSource || "ਟੀਕਾ"}:
                        </strong>{" "}
                        {v.punjabiViakhia}
                      </p>
                    )}
                    {layers.english && v.englishTranslation && (
                      <p className="text-sm sm:text-base leading-relaxed">
                        {v.englishTranslation}
                        {v.englishTranslationSource && (
                          <span className="ml-2 text-xs" style={{ color: "var(--theme-text-muted)" }}>
                            Translation: {v.englishTranslationSource}
                          </span>
                        )}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {chapters.length > 0 && (mode === "chapters" || !supportsLiveAng) && (
          <section className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {chapters.map((ch, idx) => {
                const active = selectedChapterIdx === idx;
                return (
                  <button
                    key={ch.title}
                    type="button"
                    onClick={() => setSelectedChapterIdx(idx)}
                    style={
                      active
                        ? {
                            backgroundColor: "var(--accent-primary)",
                            color: "var(--cta-text)",
                            borderColor: "var(--accent-primary)",
                          }
                        : {
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }
                    }
                    className="rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors"
                  >
                    {ch.title}
                  </button>
                );
              })}
            </div>

            {chapters[selectedChapterIdx] && (
              <article
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                className="rounded-2xl border p-5 sm:p-7 space-y-4 shadow-sm"
              >
                <VoiceReaderBar
                  title={chapters[selectedChapterIdx].title}
                  text={[chapters[selectedChapterIdx].title, chapters[selectedChapterIdx].englishTranslation, chapters[selectedChapterIdx].scholarlyNote].filter(Boolean).join(". ")}
                  punjabiText={chapters[selectedChapterIdx].punjabiTeeka}
                  sourceKey={`reader-ch-${workId}-${selectedChapterIdx}`}
                  label="Listen to Exegesis"
                />
                <span
                  style={{ color: "var(--accent-text)" }}
                  className="block text-xs font-bold uppercase tracking-[0.18em]"
                >
                  {chapters[selectedChapterIdx].reference}
                </span>
                {chapters[selectedChapterIdx].gurmukhi ? (
                  <>
                    <p
                      lang="pa"
                      style={{ color: "var(--accent-text)" }}
                      className="font-gurmukhi text-2xl sm:text-3xl leading-relaxed"
                    >
                      {chapters[selectedChapterIdx].gurmukhi}
                    </p>
                    {chapters[selectedChapterIdx].transliteration && (
                      <p style={{ color: "var(--theme-text-muted)" }} className="text-sm italic">
                        {chapters[selectedChapterIdx].transliteration}
                      </p>
                    )}
                  </>
                ) : (
                  // Excerpts are shown only once their wording has been checked against a printed edition.
                  <p className="text-sm" style={{ color: "var(--theme-text-muted)" }}>
                    The quoted passage is not shown yet: its wording is still being checked against a printed edition.
                  </p>
                )}
                {chapters[selectedChapterIdx].punjabiTeeka && (
                  <p
                    lang="pa"
                    style={{ borderColor: "var(--border-subtle)" }}
                    className="font-gurmukhi text-base leading-relaxed pt-3 border-t"
                  >
                    {chapters[selectedChapterIdx].punjabiTeeka}
                  </p>
                )}
                {chapters[selectedChapterIdx].englishTranslation && (
                  <p className="text-base leading-relaxed font-medium">
                    {chapters[selectedChapterIdx].englishTranslation}
                  </p>
                )}
                <div
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--theme-text-muted)",
                  }}
                  className="rounded-xl border p-4 text-xs sm:text-sm leading-relaxed"
                >
                  <strong
                    style={{ color: "var(--accent-text)" }}
                    className="block mb-1"
                  >
                    Scholarly &amp; Historical Commentary
                  </strong>
                  {chapters[selectedChapterIdx].scholarlyNote}
                </div>
              </article>
            )}
          </section>
        )}
      </div>
      {dictionary && <WordPanel word={lookedUp} onClose={closeWord} onWord={setLookedUp} />}
    </div>
  );
}
