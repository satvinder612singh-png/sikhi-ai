"use client";

import React, { useState } from "react";
import { BookOpen, Loader2, Plus, Search } from "lucide-react";
import type { StructuredCitation } from "@/lib/citations";
import {
  SOURCE_KIND_LABELS,
  type PuratanLibraryWorkRecord,
} from "@/lib/puratan-library";

interface Props {
  onSelectCitation: (citation: StructuredCitation, markdownSnippet: string) => void;
}

/**
 * Reusable Puratan Library Citation Picker powered directly by `/api/library`
 * (zero AI calls — inserts verified bibliographic metadata into SikhStacks & Q&A).
 */
export function LibraryCitationPicker({ onSelectCitation }: Props) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [works, setWorks] = useState<PuratanLibraryWorkRecord[]>([]);
  const [searched, setSearched] = useState(false);

  const handleSearch = async () => {
    setLoading(true);
    setSearched(true);
    try {
      const params = new URLSearchParams();
      params.set("limit", "10");
      if (query.trim()) params.set("q", query.trim());
      const res = await fetch(`/api/library?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok && Array.isArray(data.works)) {
        setWorks(data.works as PuratanLibraryWorkRecord[]);
      }
    } finally {
      setLoading(false);
    }
  };

  const pickWork = (w: PuratanLibraryWorkRecord) => {
    const mappedType =
      w.source_kind === "original_manuscript"
        ? "manuscript"
        : w.source_kind === "modern_scholarship"
          ? "academic_book"
          : "puratan_granth";
    const citation: StructuredCitation = {
      id: `libcit_${w.id}_${Date.now().toString(36)}`,
      type: mappedType,
      verification_source: "user_submitted",
      title: w.title_english,
      author: w.author,
      edition: w.edition_publication_date || w.publisher || null,
      year: w.composition_date || null,
      url: w.source_url,
      notes: `${SOURCE_KIND_LABELS[w.source_kind]}${w.manuscript_archive_ref ? ` · ${w.manuscript_archive_ref}` : ""}`,
    };
    const snippet = w.source_url
      ? `[${w.title_english} — ${w.author}](${w.source_url})`
      : `*${w.title_english}* (${w.author}, ${w.composition_date})`;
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
        <BookOpen className="w-3.5 h-3.5 text-purple-400" />
        <span>Puratan Digital Library Citation Picker</span>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search Granths, Bhangu, Suraj Prakash, Darpan..."
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
          className="flex-1 min-w-[180px] rounded-lg border px-3 py-1.5 text-sm sm:text-xs"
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
          Search Library
        </button>
      </div>

      {searched && works.length === 0 && !loading && (
        <p className="text-xs opacity-70">No matching library works found.</p>
      )}

      {works.length > 0 && (
        <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
          {works.map((w) => (
            <div
              key={w.id}
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-lg border p-2.5 flex items-start justify-between gap-2 text-xs"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="font-bold truncate">{w.title_english}</p>
                <p
                  style={{ color: "var(--theme-text-muted)" }}
                  className="text-[11px]"
                >
                  {w.author} · {SOURCE_KIND_LABELS[w.source_kind]} ·{" "}
                  {w.composition_date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => pickWork(w)}
                className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-purple-400/50 bg-purple-500/15 px-2.5 py-1 text-[11px] font-bold text-purple-300 hover:bg-purple-500/25"
              >
                <Plus className="w-3 h-3" />
                Cite
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
