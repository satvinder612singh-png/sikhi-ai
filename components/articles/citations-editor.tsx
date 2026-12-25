"use client";

import React, { useState } from "react";
import { BookOpen, Check, Copy, Download, Plus, Trash2 } from "lucide-react";
import { BaniDbCitationPicker } from "@/components/articles/banidb-citation-picker";
import { LibraryCitationPicker } from "@/components/library/library-citation-picker";
import {
  CITATION_TYPE_LABELS,
  CLAIM_STATUS_LABELS,
  SOURCE_CLASSIFICATION_LABELS,
  exportCitationsBibTeX,
  exportCitationsRIS,
  formatCitationChicago,
  formatCitationHarvard,
  formatCitationMla,
  type CitationClaimStatus,
  type CitationSourceClassification,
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
  const [publisher, setPublisher] = useState("");
  const [edition, setEdition] = useState("");
  const [year, setYear] = useState("");
  const [page, setPage] = useState("");
  const [chapter, setChapter] = useState("");
  const [chhand, setChhand] = useState("");
  const [doi, setDoi] = useState("");
  const [isbn, setIsbn] = useState("");
  const [ang, setAng] = useState("");
  const [shabadId, setShabadId] = useState("");
  const [translation, setTranslation] = useState("");
  const [url, setUrl] = useState("");
  const [sourceClass, setSourceClass] = useState<CitationSourceClassification>("primary");
  const [claimStatus, setClaimStatus] = useState<CitationClaimStatus | "">("");
  const [copyrightStatus, setCopyrightStatus] = useState("");
  const [citationStyle, setCitationStyle] = useState<"harvard" | "chicago" | "mla">("harvard");
  const [copiedId, setCopiedId] = useState<string | null>(null);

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
      publisher: publisher.trim() || null,
      edition: edition.trim() || null,
      year: year.trim() || null,
      page: page.trim() || null,
      chapter: chapter.trim() || null,
      chhand: chhand.trim() || null,
      doi: doi.trim() || null,
      isbn: isbn.trim() || null,
      ang:
        Number.isInteger(angNum) && angNum >= 1 && angNum <= 1430
          ? angNum
          : null,
      shabad_id:
        Number.isInteger(shabadNum) && shabadNum >= 1 ? shabadNum : null,
      translation: translation.trim() || null,
      url: url.trim() || null,
      source_classification: sourceClass,
      claim_status: claimStatus || null,
      copyright_status: copyrightStatus.trim() || null,
    };

    onChange([...citations, nextCit]);
    setTitle("");
    setAuthor("");
    setPublisher("");
    setEdition("");
    setYear("");
    setPage("");
    setChapter("");
    setChhand("");
    setDoi("");
    setIsbn("");
    setAng("");
    setShabadId("");
    setTranslation("");
    setUrl("");
    setCopyrightStatus("");
    setShowManualForm(false);
  };

  const formatByStyle = (cit: StructuredCitation) =>
    citationStyle === "chicago"
      ? formatCitationChicago(cit)
      : citationStyle === "mla"
        ? formatCitationMla(cit)
        : formatCitationHarvard(cit);

  const handleCopyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((curr) => (curr === key ? null : curr)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadFile = (filename: string, mime: string, body: string) => {
    const blob = new Blob([body], { type: mime });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(blobUrl);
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
          <BookOpen className="w-4 h-4 text-gold" />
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
            className="rounded-lg border border-amber-400/50 bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-gold hover:bg-amber-400/25"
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
              value={publisher}
              onChange={(e) => setPublisher(e.target.value)}
              placeholder="Publisher (optional)"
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
              placeholder="Edition (optional)"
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
              type="text"
              value={chapter}
              onChange={(e) => setChapter(e.target.value)}
              placeholder="Chapter / Sakhi (optional)"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={chhand}
              onChange={(e) => setChhand(e.target.value)}
              placeholder="Chhand / Pauri (optional)"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={doi}
              onChange={(e) => setDoi(e.target.value)}
              placeholder="DOI (optional)"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={isbn}
              onChange={(e) => setIsbn(e.target.value)}
              placeholder="ISBN (optional)"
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
            <select
              value={sourceClass}
              onChange={(e) => setSourceClass(e.target.value as CitationSourceClassification)}
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-2.5 py-1.5 text-xs"
            >
              {(Object.entries(SOURCE_CLASSIFICATION_LABELS) as [CitationSourceClassification, string][]).map(
                ([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                )
              )}
            </select>
            <select
              value={claimStatus}
              aria-label="How certain the claim is"
              onChange={(e) => setClaimStatus(e.target.value as CitationClaimStatus | "")}
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-lg border px-2.5 py-1.5 text-xs"
            >
              <option value="">Certainty not stated</option>
              {(Object.entries(CLAIM_STATUS_LABELS) as [CitationClaimStatus, string][]).map(
                ([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                )
              )}
            </select>
            <input
              type="text"
              value={copyrightStatus}
              onChange={(e) => setCopyrightStatus(e.target.value)}
              placeholder="Rights / Licence (e.g., Public Domain)"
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
              className="rounded-lg border px-2.5 py-1.5 text-xs"
            />
            <textarea
              rows={2}
              value={translation}
              onChange={(e) => setTranslation(e.target.value)}
              placeholder="Verified translation / quote excerpt (optional)"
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
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1">
              {(["harvard", "chicago", "mla"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setCitationStyle(st)}
                  className={`rounded-md px-2 py-0.5 font-bold uppercase ${
                    citationStyle === st
                      ? "bg-gold text-on-gold"
                      : "border border-[var(--border-subtle)] opacity-75 hover:opacity-100"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  handleDownloadFile(
                    "learnsikhi-citations.bib",
                    "application/x-bibtex",
                    exportCitationsBibTeX(citations)
                  )
                }
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 py-0.5 font-semibold hover:border-gold"
              >
                <Download className="w-3 h-3" />
                BibTeX
              </button>
              <button
                type="button"
                onClick={() =>
                  handleDownloadFile(
                    "learnsikhi-citations.ris",
                    "application/x-research-info-systems",
                    exportCitationsRIS(citations)
                  )
                }
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 py-0.5 font-semibold hover:border-gold"
              >
                <Download className="w-3 h-3" />
                RIS
              </button>
            </div>
          </div>
          <ul className="space-y-2">
            {citations.map((cit) => {
              const formatted = formatByStyle(cit);
              return (
                <li
                  key={cit.id}
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="rounded-xl border p-2.5 text-xs space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-gold">
                        {CITATION_TYPE_LABELS[cit.type]}
                        {cit.source_classification ? ` · ${cit.source_classification}` : ""}
                      </span>
                      <p className="font-semibold">{cit.title}</p>
                      <p style={{ color: "var(--theme-text-muted)" }} className="text-[11px]">
                        {[
                          cit.author,
                          cit.publisher,
                          cit.edition,
                          cit.year,
                          cit.chapter ? `ch. ${cit.chapter}` : null,
                          cit.chhand ? `Chhand ${cit.chhand}` : null,
                          cit.page ? `p. ${cit.page}` : null,
                          cit.ang ? `Ang ${cit.ang}` : null,
                          cit.doi ? `DOI: ${cit.doi}` : null,
                          cit.isbn ? `ISBN: ${cit.isbn}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopyText(cit.id, formatted)}
                        aria-label="Copy formatted citation"
                        title={`Copy ${citationStyle.toUpperCase()} citation`}
                        className="p-1 rounded hover:bg-black/10"
                      >
                        {copiedId === cit.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeCitation(cit.id)}
                        aria-label="Remove citation"
                        className="p-1 text-red-400 hover:bg-red-500/10 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] opacity-80 italic break-words">{formatted}</p>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
