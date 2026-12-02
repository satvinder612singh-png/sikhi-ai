"use client";

import React, { useState } from "react";
import { BookOpen, Loader2, Plus, Search } from "lucide-react";
import type { StructuredCitation } from "@/lib/citations";
import {
  SOURCE_KIND_LABELS,
  type PuratanEditionRecord,
  type PuratanLibraryWorkRecord,
} from "@/lib/puratan-library";

interface Props {
  onSelectCitation: (citation: StructuredCitation, markdownSnippet: string) => void;
}

/**
 * Reusable Puratan Library Citation Picker powered directly by `/api/library`
 * (zero AI calls — captures an immutable bibliographic snapshot including the
 * exact edition and page/folio/manuscript locator so later library updates
 * never alter an author's citation).
 */
export function LibraryCitationPicker({ onSelectCitation }: Props) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [works, setWorks] = useState<PuratanLibraryWorkRecord[]>([]);
  const [searched, setSearched] = useState(false);
  const [selectedEditionByWork, setSelectedEditionByWork] = useState<
    Record<string, string>
  >({});
  const [locatorByWork, setLocatorByWork] = useState<Record<string, string>>({});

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
    const chosenEditionId = selectedEditionByWork[w.id] || w.editions[0]?.id || "";
    const chosenEdition: PuratanEditionRecord | undefined = w.editions.find(
      (ed) => ed.id === chosenEditionId
    );
    const locator = (locatorByWork[w.id] || "").trim().slice(0, 120);

    const effectiveKind = chosenEdition?.source_kind || w.source_kind;
    const mappedType =
      effectiveKind === "original_manuscript"
        ? "manuscript"
        : effectiveKind === "modern_scholarship"
          ? "academic_book"
          : "puratan_granth";

    const editionSnapshot = chosenEdition
      ? [
          chosenEdition.label,
          chosenEdition.edition_date,
          chosenEdition.publisher,
        ]
          .filter(Boolean)
          .join(", ")
      : [w.edition_publication_date, w.publisher].filter(Boolean).join(", ") ||
        null;

    const archiveRef =
      chosenEdition?.archive_reference || w.manuscript_archive_ref || "";
    const effectiveUrl = chosenEdition?.source_url || w.source_url || null;

    const noteParts = [
      SOURCE_KIND_LABELS[effectiveKind],
      archiveRef ? `Ref: ${archiveRef}` : null,
      locator ? `Locator: ${locator}` : null,
    ].filter(Boolean);

    const citation: StructuredCitation = {
      id: `libcit_${w.id}_${chosenEdition?.id || "base"}_${Date.now().toString(36)}`,
      type: mappedType,
      verification_source: "user_submitted",
      title: w.title_english,
      author: chosenEdition?.translator_or_editor
        ? `${w.author} (ed./tr. ${chosenEdition.translator_or_editor})`
        : w.author,
      edition: editionSnapshot,
      year: chosenEdition?.edition_date || w.composition_date || null,
      page: locator || null,
      url: effectiveUrl,
      notes: noteParts.join(" · "),
    };

    const labelParts = [
      w.title_english,
      chosenEdition?.label ? `(${chosenEdition.label})` : null,
      locator ? `[${locator}]` : null,
      `— ${w.author}`,
    ].filter(Boolean);

    const snippet = effectiveUrl
      ? `[${labelParts.join(" ")}](${effectiveUrl})`
      : `*${w.title_english}*${chosenEdition?.label ? ` (${chosenEdition.label})` : ""}${locator ? `, ${locator}` : ""} — ${w.author}`;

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
        <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
          {works.map((w) => (
            <div
              key={w.id}
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-lg border p-2.5 space-y-2 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {w.editions.length > 0 && (
                  <select
                    value={selectedEditionByWork[w.id] || w.editions[0].id}
                    onChange={(e) =>
                      setSelectedEditionByWork((prev) => ({
                        ...prev,
                        [w.id]: e.target.value,
                      }))
                    }
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                    className="rounded-md border px-2 py-1 text-[11px]"
                    aria-label="Select historical edition"
                  >
                    {w.editions.map((ed) => (
                      <option key={ed.id} value={ed.id}>
                        {ed.label} ({SOURCE_KIND_LABELS[ed.source_kind]})
                      </option>
                    ))}
                  </select>
                )}
                <input
                  type="text"
                  value={locatorByWork[w.id] || ""}
                  onChange={(e) =>
                    setLocatorByWork((prev) => ({
                      ...prev,
                      [w.id]: e.target.value,
                    }))
                  }
                  placeholder="Page, Folio, Ang, or MS ref (optional)"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                  className="rounded-md border px-2 py-1 text-[11px]"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
