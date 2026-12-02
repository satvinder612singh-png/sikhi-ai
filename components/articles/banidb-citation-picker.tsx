"use client";

import React, { useState } from "react";
import { BookOpen, Loader2, Plus, Search } from "lucide-react";
import type { StructuredCitation } from "@/lib/citations";

interface BaniDbVerseHit {
  verseId: number;
  shabadId: number;
  pageNo: number;
  writer: string;
  raag: string;
  gurmukhiUnicode: string;
  transliteration?: string;
  englishTranslation?: string;
}

interface Props {
  onSelectCitation: (citation: StructuredCitation, markdownSnippet: string) => void;
}

/**
 * Reusable Gurbani Citation Picker powered directly by `/api/banidb`
 * (zero AI generation — retrieves exact Gurmukhi, Ang, Shabad ID & translation).
 */
export function BaniDbCitationPicker({ onSelectCitation }: Props) {
  const [query, setQuery] = useState("");
  const [angInput, setAngInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verses, setVerses] = useState<BaniDbVerseHit[]>([]);

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanQ = query.trim();
    const angNum = Number(angInput.trim());
    if (!cleanQ && (!Number.isInteger(angNum) || angNum < 1 || angNum > 1430)) {
      setError("Enter Gurmukhi initials / keyword OR an Ang number (1–1430).");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const endpoint =
        Number.isInteger(angNum) && angNum >= 1 && angNum <= 1430
          ? `/api/banidb?ang=${angNum}`
          : `/api/banidb?q=${encodeURIComponent(cleanQ)}`;
      const res = await fetch(endpoint);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not fetch Gurbani from BaniDB.");
      }
      const list: BaniDbVerseHit[] = Array.isArray(data.verses)
        ? data.verses
        : Array.isArray(data.page)
          ? data.page
          : [];
      setVerses(list.slice(0, 12));
      if (list.length === 0) {
        setError("No matching Gurbani lines found. Try another keyword or Ang.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lookup failed.");
    } finally {
      setLoading(false);
    }
  };

  const pickVerse = (v: BaniDbVerseHit) => {
    const shabadUrl = v.shabadId
      ? `https://www.sikhitothemax.org/shabad?id=${v.shabadId}`
      : null;
    const citation: StructuredCitation = {
      id: `gurbani_${v.shabadId || "ang"}_${v.verseId || Date.now()}`,
      type: "gurbani",
      verification_source: "banidb_verified",
      title: `Sri Guru Granth Sahib Ji — Ang ${v.pageNo}${v.raag ? ` (${v.raag})` : ""}`,
      author: v.writer || "Sri Guru Granth Sahib Ji",
      ang: v.pageNo || null,
      shabad_id: v.shabadId || null,
      gurmukhi_quote: v.gurmukhiUnicode,
      url: shabadUrl,
      notes: v.englishTranslation || null,
    };
    const snippet = [
      `> ${v.gurmukhiUnicode}`,
      v.englishTranslation ? `> *${v.englishTranslation}*` : null,
      `> — ${v.writer || "Sri Guru Granth Sahib Ji"}, SGGS Ang ${v.pageNo}${v.shabadId ? ` (Shabad ${v.shabadId})` : ""}`,
    ]
      .filter(Boolean)
      .join("\n");
    onSelectCitation(citation, snippet);
  };

  return (
    <div
      style={{
        backgroundColor: "var(--bg-tertiary)",
        borderColor: "var(--border-subtle)",
      }}
      className="rounded-xl border p-3.5 space-y-3"
    >
      <div className="flex items-center gap-2 text-xs font-bold">
        <BookOpen className="w-3.5 h-3.5 text-[#C59B27]" />
        <span>Gurbani Citation Picker (Direct BaniDB Lookup)</span>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (e.target.value) setAngInput("");
          }}
          placeholder="Search keyword or initials (e.g., hukam, skma)"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
          className="flex-1 min-w-[180px] rounded-lg border px-3 py-1.5 text-xs"
        />
        <input
          type="number"
          min={1}
          max={1430}
          value={angInput}
          onChange={(e) => {
            setAngInput(e.target.value);
            if (e.target.value) setQuery("");
          }}
          placeholder="Or Ang (1–1430)"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
          className="w-32 rounded-lg border px-3 py-1.5 text-xs"
        />
        <button
          type="button"
          disabled={loading}
          onClick={() => void handleSearch()}
          style={{
            backgroundColor: "var(--accent-primary)",
            color: "var(--cta-text)",
          }}
          className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold hover:brightness-105 disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Search className="w-3.5 h-3.5" />
          )}
          Look up
        </button>
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}

      {verses.length > 0 && (
        <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
          {verses.map((v, idx) => (
            <div
              key={`${v.verseId}-${idx}`}
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-lg border p-2.5 flex items-start justify-between gap-2"
            >
              <div className="min-w-0 space-y-0.5">
                <p
                  lang="pa"
                  className="font-gurmukhi text-sm font-bold leading-relaxed"
                >
                  {v.gurmukhiUnicode}
                </p>
                {v.englishTranslation && (
                  <p
                    style={{ color: "var(--theme-text-muted)" }}
                    className="text-[11px] leading-snug"
                  >
                    {v.englishTranslation}
                  </p>
                )}
                <p className="text-[10px] opacity-70">
                  {v.writer || "SGGS"} · Ang {v.pageNo}
                  {v.shabadId ? ` · Shabad #${v.shabadId}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => pickVerse(v)}
                className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-[#C59B27] hover:bg-amber-400/25"
              >
                <Plus className="w-3 h-3" />
                Insert
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
