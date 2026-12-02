"use client";

import React, { useState } from "react";
import { BookOpen, Plus, Trash2 } from "lucide-react";
import { BaniDbCitationPicker } from "@/components/articles/banidb-citation-picker";
import { LibraryCitationPicker } from "@/components/library/library-citation-picker";
import {
  CITATION_TYPE_LABELS,
  type CitationSourceType,
  type StructuredCitation,
} from "@/lib/citations";

interface Props {
  citations: StructuredCitation[];
  onChange: (next: StructuredCitation[]) => void;
  onInsertMarkdown?: (snippet: string) => void;
}

export function CitationsEditor({
  citations,
  onChange,
  onInsertMarkdown,
}: Props) {
  const [showBaniPicker, setShowBaniPicker] = useState(false);
  const [showLibPicker, setShowLibPicker] = useState(false);
  const [showManualForm, setShowManualForm] = useState(false);

  const [type, setType] = useState<CitationSourceType>("puratan_granth");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [edition, setEdition] = useState("");
  const [year, setYear] = useState("");
  const [page, setPage] = useState("");
  const [ang, setAng] = useState("");
  const [shabadId, setShabadId] = useState("");
  const [url, setUrl] = useState("");

  const addManualCitation = () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    const angNum = Number(ang.trim());
    const shabadNum = Number(shabadId.trim());

    const nextCit: StructuredCitation = {
      id: `cit_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      type,
      verification_source: "user_submitted",
      title: cleanTitle,
      author: author.trim() || null,
      edition: edition.trim() || null,
      year: year.trim() || null,
      page: page.trim() || null,
      ang:
        Number.isInteger(angNum) && angNum >= 1 && angNum <= 1430
          ? angNum
          : null,
      shabad_id:
        Number.isInteger(shabadNum) && shabadNum >= 1 ? shabadNum : null,
      url: url.trim() || null,
    };

    onChange([...citations, nextCit]);
    setTitle("");
    setAuthor("");
    setEdition("");
    setYear("");
    setPage("");
    setAng("");
    setShabadId("");
    setUrl("");
    setShowManualForm(false);
  };

  const removeCitation = (id: string) => {
    onChange(citations.filter((c) => c.id !== id));
  };

  return (
    <div
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
      className="sanctuary-glass rounded-[var(--radius-card)] border p-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-serif text-lg font-bold flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#C59B27]" />
          Citations &amp; Sources ({citations.length})
        </h3>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              setShowBaniPicker((v) => !v);
              setShowLibPicker(false);
              setShowManualForm(false);
            }}
            className="rounded-lg border border-amber-400/50 bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-[#C59B27] hover:bg-amber-400/25"
          >
            + Gurbani (BaniDB)
          </button>
          <button
            type="button"
            onClick={() => {
              setShowLibPicker((v) => !v);
              setShowBaniPicker(false);
              setShowManualForm(false);
            }}
            className="rounded-lg border border-purple-400/50 bg-purple-500/15 px-2.5 py-1 text-[11px] font-bold text-purple-300 hover:bg-purple-500/25"
          >
            + Puratan Library
          </button>
          <button
            type="button"
            onClick={() => {
              setShowManualForm((v) => !v);
              setShowBaniPicker(false);
              setShowLibPicker(false);
            }}
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-lg border px-2.5 py-1 text-[11px] font-bold hover:border-[var(--accent-primary)]"
          >
            + Add Source
          </button>
        </div>
      </div>

      {showBaniPicker && (
        <BaniDbCitationPicker
          onSelectCitation={(cit, snippet) => {
            onChange([...citations, cit]);
            if (onInsertMarkdown) {
              onInsertMarkdown(`\n\n${snippet}\n\n`);
            }
            setShowBaniPicker(false);
          }}
        />
      )}

      {showLibPicker && (
        <LibraryCitationPicker
          onSelectCitation={(cit, snippet) => {
            onChange([...citations, cit]);
            if (onInsertMarkdown) {
              onInsertMarkdown(` ${snippet} `);
            }
            setShowLibPicker(false);
          }}
        />
      )}

      {showManualForm && (
        <div
          style={{
            backgroundColor: "var(--bg-tertiary)",
            borderColor: "var(--border-subtle)",
          }}
          className="rounded-xl border p-3.5 space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={type}
              onChange={(e) => setType(e.target.value as CitationSourceType)}
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold"
            >
              {(
                Object.entries(CITATION_TYPE_LABELS) as [
                  CitationSourceType,
                  string,
                ][]
              ).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title (e.g., Sri Gur Panth Prakash) *"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Author / Granthi (optional)"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={edition}
              onChange={(e) => setEdition(e.target.value)}
              placeholder="Edition / Publisher (optional)"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              placeholder="Publication Year (optional)"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={page}
              onChange={(e) => setPage(e.target.value)}
              placeholder="Page / Folio (optional)"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              min={1}
              max={1430}
              value={ang}
              onChange={(e) => setAng(e.target.value)}
              placeholder="Ang (1–1430, optional)"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              min={1}
              value={shabadId}
              onChange={(e) => setShabadId(e.target.value)}
              placeholder="Shabad ID (optional)"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-2.5 py-1.5 text-xs"
            />
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Source URL (https://..., optional)"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="sm:col-span-2 rounded-lg border px-2.5 py-1.5 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={addManualCitation}
            style={{
              backgroundColor: "var(--accent-primary)",
              color: "var(--cta-text)",
            }}
            className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Citation
          </button>
        </div>
      )}

      {citations.length > 0 && (
        <ul className="space-y-2">
          {citations.map((cit) => (
            <li
              key={cit.id}
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-xl border p-2.5 text-xs flex items-start justify-between gap-2"
            >
              <div className="min-w-0 space-y-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#C59B27]">
                  {CITATION_TYPE_LABELS[cit.type]}
                </span>
                <p className="font-semibold">{cit.title}</p>
                <p style={{ color: "var(--theme-text-muted)" }} className="text-[11px]">
                  {[
                    cit.author,
                    cit.edition,
                    cit.year,
                    cit.page ? `p. ${cit.page}` : null,
                    cit.ang ? `Ang ${cit.ang}` : null,
                    cit.shabad_id ? `Shabad #${cit.shabad_id}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => removeCitation(cit.id)}
                aria-label="Remove citation"
                className="shrink-0 p-1 text-red-400 hover:bg-red-500/10 rounded"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
