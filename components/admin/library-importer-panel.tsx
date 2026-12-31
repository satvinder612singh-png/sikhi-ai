"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  EyeOff,
  FileUp,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { LibraryEditionRightsReview } from "@/components/admin/library-edition-rights-review";
import { BookOcrPublisher } from "@/components/admin/book-ocr-publisher";
import { PrivateOcrReviewPanel } from "@/components/admin/private-ocr-review-panel";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import {
  EXTERNAL_HOST_LABELS,
  LIBRARY_CATEGORIES,
  LICENSING_LABELS,
  SOURCE_KIND_LABELS,
  detectExternalHostType,
  type LicensingStatus,
  type LibraryCategory,
  type LibrarySourceKind,
  type PuratanLibraryWorkRecord,
} from "@/lib/puratan-library";

interface DryRunAssessment {
  index: number;
  title_english: string;
  author: string;
  source_url: string | null;
  external_host_type: string;
  duplicate: boolean;
  duplicate_reason?: string;
  copyright_reviewed: boolean;
  valid: boolean;
  validation_error?: string;
  planned_status?: string;
}

function parseBulkInput(rawText: string): Record<string, unknown>[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) {
    const parsed = JSON.parse(trimmed) as unknown;
    return Array.isArray(parsed)
      ? (parsed.filter((x) => x && typeof x === "object") as Record<
          string,
          unknown
        >[])
      : [];
  }
  if (trimmed.startsWith("{")) {
    return [JSON.parse(trimmed) as Record<string, unknown>];
  }

  // Lightweight CSV parser (header row required)
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const splitCsvLine = (line: string) => {
    const cells: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === "," && !inQuotes) {
        cells.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  };
  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  return lines.slice(1).map((line) => {
    const vals = splitCsvLine(line);
    const obj: Record<string, unknown> = {};
    headers.forEach((h, i) => {
      const v = vals[i] ?? "";
      if (h === "copyright_reviewed" || h === "transcription_permitted") {
        obj[h] = v.toLowerCase() === "true" || v === "1" || v.toLowerCase() === "yes";
      } else if (h === "knowledge_node_ids") {
        obj[h] = v
          .split(/[;|]+/)
          .map((s) => s.trim())
          .filter(Boolean);
      } else {
        obj[h] = v;
      }
    });
    return obj;
  });
}

export function LibraryImporterPanel({ canApprove, isFounder = false, actorUid }: { canApprove: boolean; isFounder?: boolean; actorUid?: string }) {
  const [titleEn, setTitleEn] = useState("");
  const [titlePa, setTitlePa] = useState("");
  const [author, setAuthor] = useState("");
  const [category, setCategory] = useState<LibraryCategory>(LIBRARY_CATEGORIES[0]);
  const [sourceKind, setSourceKind] = useState<LibrarySourceKind>("printed_edition");
  const [licensingStatus, setLicensingStatus] =
    useState<LicensingStatus>("public_domain");
  const [sourceUrl, setSourceUrl] = useState("");
  const [archiveRef, setArchiveRef] = useState("");
  const [knowledgeNodesText, setKnowledgeNodesText] = useState("");
  const [summary, setSummary] = useState("");

  const [bulkText, setBulkText] = useState("");
  const [driveFolder, setDriveFolder] = useState("");

  /** Read-only: lists PDFs in a Drive folder into the bulk box. Nothing in Drive is changed. */
  const scanDriveFolder = async () => {
    setBusy(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const headers = await getFreshAuthHeaders();
      const qs = driveFolder.trim() ? `?folder=${encodeURIComponent(driveFolder.trim())}` : "";
      const res = await fetch(`/api/library/drive-scan${qs}`, { headers, cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setErrorMsg(data?.error || "Could not scan that Drive folder.");
        return;
      }
      const rows = (data.rows as Record<string, unknown>[]).slice(0, 50);
      setBulkText(JSON.stringify(rows, null, 2));
      setNotice(
        `Found ${data.count} PDF(s)${data.count > 50 ? " (showing the first 50)" : ""}. Add the author and a short summary to each, then run a dry run. Nothing in Drive was changed.`
      );
    } catch {
      setErrorMsg("Network error scanning Drive.");
    } finally {
      setBusy(false);
    }
  };
  const [dryRunResults, setDryRunResults] = useState<DryRunAssessment[] | null>(null);
  const [pendingWorks, setPendingWorks] = useState<PuratanLibraryWorkRecord[]>([]);
  const [loadingPending, setLoadingPending] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const detectedHost = detectExternalHostType(sourceUrl);

  const loadPendingWorks = useCallback(async () => {
    setLoadingPending(true);
    try {
      const headers = await getFreshAuthHeaders();
      const res = await fetch("/api/library?status=pending_review&limit=30", {
        headers,
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.works)) {
        setPendingWorks(data.works as PuratanLibraryWorkRecord[]);
      }
    } catch {
      // non-fatal
    } finally {
      setLoadingPending(false);
    }
  }, []);

  useEffect(() => {
    void loadPendingWorks();
  }, [loadPendingWorks]);

  const handleSingleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const headers = await getFreshAuthHeaders();
      const item = {
        title_english: titleEn,
        title_gurmukhi: titlePa,
        author,
        category,
        source_kind: sourceKind,
        licensing_status: licensingStatus,
        source_url: sourceUrl,
        manuscript_archive_ref: archiveRef,
        knowledge_node_ids: knowledgeNodesText
          .split(/[,\s]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        summary,
      };
      const res = await fetch("/api/library/import", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          items: [item],
          dry_run: false,

        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(
          data?.assessments?.[0]?.validation_error ||
            data?.error ||
            "Metadata import failed."
        );
        return;
      }
      setNotice(
        `Imported "${titleEn}" (${data.approved_count ? "published" : "queued for review"}). Zero binaries downloaded.`
      );
      setTitleEn("");
      setTitlePa("");
      setAuthor("");
      setSourceUrl("");
      setArchiveRef("");
      setKnowledgeNodesText("");
      setSummary("");
      void loadPendingWorks();
    } catch {
      setErrorMsg("Network error importing metadata.");
    } finally {
      setBusy(false);
    }
  };

  const runBulkImport = async (dryRun: boolean) => {
    setBusy(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const items = parseBulkInput(bulkText);
      if (items.length === 0) {
        setErrorMsg(
          "Provide valid JSON array or CSV metadata (with title_english, author, summary columns)."
        );
        setBusy(false);
        return;
      }
      const headers = await getFreshAuthHeaders();
      const res = await fetch("/api/library/import", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          items,
          dry_run: dryRun,

        }),
      });
      const data = await res.json();
      if (Array.isArray(data.assessments)) {
        setDryRunResults(data.assessments as DryRunAssessment[]);
      }
      if (!res.ok) {
        setErrorMsg(data.error || "Bulk import check failed.");
        return;
      }
      if (dryRun) {
        setNotice(
          `Dry run complete: ${data.valid_count} valid, ${data.duplicate_count} duplicate(s), ${data.invalid_count} invalid.`
        );
      } else {
        setNotice(
          `Committed ${data.imported_count} metadata item(s): ${data.approved_count} approved, ${data.pending_count} pending review, ${data.duplicate_count} duplicate(s) skipped.`
        );
        setBulkText("");
        void loadPendingWorks();
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not parse bulk JSON/CSV input."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleModerateWork = async (
    workId: string,
    action: "approve" | "hide" | "publish_own_catalogue_entry"
  ) => {
    const administrativePublication = action === "publish_own_catalogue_entry";
    if (administrativePublication && !window.confirm("Have you checked the metadata and external source? Publish the reference only, without independent review or scan permissions?")) return;
    setBusy(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const headers = await getFreshAuthHeaders();
      const res = await fetch(`/api/library/${encodeURIComponent(workId)}`, {
        method: "PATCH",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...(administrativePublication ? { confirm_external_reference_only: true } : {}) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to update library work.");
        return;
      }
      setNotice(administrativePublication ? "Reference published administratively; scan rights still require independent review." : `Library record updated (${action}).`);
      void loadPendingWorks();
    } catch {
      setErrorMsg("Failed updating library approval queue.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="theme-card rounded-3xl border p-5 sm:p-7 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-bold flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-gold" />
            Universal Digital Sikh Library — Metadata Importer &amp; Review
          </h2>
          <p
            style={{ color: "var(--theme-text-muted)" }}
            className="text-xs mt-1 max-w-3xl"
          >
            Import individual or bulk bibliographic metadata referencing external PDFs (Google Drive, Internet Archive, Sikh literature archives). Binaries are never automatically downloaded or mirrored into Firebase Storage; duplicate detection and copyright review are enforced server-side.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadPendingWorks()}
          style={{ borderColor: "var(--border-subtle)" }}
          className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold hover:border-gold"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh Queue
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-500"
        >
          {notice}
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-500"
        >
          {errorMsg}
        </div>
      )}

      {/* Individual Metadata Import Form */}
      <form
        onSubmit={handleSingleImport}
        style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
        className="rounded-2xl border p-4 space-y-3"
      >
        <h3 className="text-sm font-bold flex items-center gap-1.5">
          <Plus className="h-4 w-4 text-gold" />
          Individual Catalogue Record Import
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <input
            type="text"
            required
            value={titleEn}
            onChange={(e) => setTitleEn(e.target.value)}
            placeholder="English Title *"
            className="min-h-[38px] rounded-xl border px-3 bg-transparent"
            style={{ borderColor: "var(--border-subtle)" }}
          />
          <input
            type="text"
            lang="pa"
            value={titlePa}
            onChange={(e) => setTitlePa(e.target.value)}
            placeholder="Gurmukhi Title (optional)"
            className="min-h-[38px] rounded-xl border px-3 font-gurmukhi bg-transparent"
            style={{ borderColor: "var(--border-subtle)" }}
          />
          <input
            type="text"
            required
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Author / Compiler *"
            className="min-h-[38px] rounded-xl border px-3 bg-transparent"
            style={{ borderColor: "var(--border-subtle)" }}
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as LibraryCategory)}
            className="min-h-[38px] rounded-xl border px-3 bg-transparent"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {LIBRARY_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={sourceKind}
            onChange={(e) => setSourceKind(e.target.value as LibrarySourceKind)}
            className="min-h-[38px] rounded-xl border px-3 bg-transparent"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {(Object.keys(SOURCE_KIND_LABELS) as LibrarySourceKind[]).map((k) => (
              <option key={k} value={k}>
                {SOURCE_KIND_LABELS[k]}
              </option>
            ))}
          </select>
          <select
            value={licensingStatus}
            onChange={(e) => setLicensingStatus(e.target.value as LicensingStatus)}
            className="min-h-[38px] rounded-xl border px-3 bg-transparent"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {(Object.keys(LICENSING_LABELS) as LicensingStatus[]).map((k) => (
              <option key={k} value={k}>
                {LICENSING_LABELS[k]}
              </option>
            ))}
          </select>
          <div className="md:col-span-2 space-y-1">
            <input
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="External Archive / PDF URL (https://drive.google.com/file/d/... or https://archive.org/details/...)"
              className="w-full min-h-[38px] rounded-xl border px-3 bg-transparent"
              style={{ borderColor: "var(--border-subtle)" }}
            />
            {sourceUrl && (
              <p className="text-[11px] opacity-80">
                Detected External Host: <strong>{EXTERNAL_HOST_LABELS[detectedHost]}</strong>
              </p>
            )}
          </div>
          <input
            type="text"
            value={archiveRef}
            onChange={(e) => setArchiveRef(e.target.value)}
            placeholder="Archival Call Number / Repository Ref"
            className="min-h-[38px] rounded-xl border px-3 bg-transparent"
            style={{ borderColor: "var(--border-subtle)" }}
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <input
            type="text"
            value={knowledgeNodesText}
            onChange={(e) => setKnowledgeNodesText(e.target.value)}
            placeholder="Linked Knowledge Graph node IDs (e.g. guru-nanak, ms-kartarpur-bir)"
            className="min-h-[38px] rounded-xl border px-3 bg-transparent"
            style={{ borderColor: "var(--border-subtle)" }}
          />
          <input
            type="text"
            required
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Academic Summary (min 10 chars) *"
            className="min-h-[38px] rounded-xl border px-3 bg-transparent"
            style={{ borderColor: "var(--border-subtle)" }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-1">
          <p>Imported metadata enters editorial review. Edition permissions are reviewed separately.</p>
          <button
            type="submit"
            disabled={busy}
            style={{ backgroundColor: "var(--accent-primary)", color: "var(--cta-text)" }}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 font-bold disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Import Record
          </button>
        </div>
      </form>

      {/* Bulk JSON / CSV Importer */}
      <div
        style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
        className="rounded-2xl border p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <FileUp className="h-4 w-4 text-gold" />
            Bulk Metadata Import (JSON Array or CSV · Up to 50 Items)
          </h3>
          <span className="text-[11px] opacity-75">
            Includes duplicate detection &amp; copyright verification gate
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="drive-folder-input">Google Drive folder link</label>
          <input
            id="drive-folder-input"
            value={driveFolder}
            onChange={(e) => setDriveFolder(e.target.value)}
            placeholder="Google Drive folder link (leave blank to use the configured folder)"
            style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)" }}
            className="min-w-0 flex-1 rounded-xl border px-3 py-2 text-xs"
          />
          <button
            type="button"
            onClick={() => void scanDriveFolder()}
            disabled={busy}
            style={{ borderColor: "var(--border-subtle)" }}
            className="rounded-xl border px-3 py-2 text-xs font-bold disabled:opacity-50"
          >
            Scan Drive folder (read-only)
          </button>
        </div>
        <textarea
          rows={5}
          value={bulkText}
          onChange={(e) => setBulkText(e.target.value)}
          placeholder='[{"title_english":"Mahan Kosh","author":"Bhai Kahn Singh Nabha","source_url":"https://archive.org/details/MahanKosh","licensing_status":"public_domain","copyright_reviewed":true,"transcription_permitted":true,"summary":"Four-volume Gurshabad Ratnakar encyclopaedia (1930)."}]'
          style={{ borderColor: "var(--border-subtle)" }}
          className="w-full rounded-xl border p-3 font-mono text-xs bg-transparent"
        />
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            disabled={busy || !bulkText.trim()}
            onClick={() => void runBulkImport(true)}
            style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)" }}
            className="min-h-[38px] rounded-xl border px-3.5 font-bold hover:border-gold disabled:opacity-45"
          >
            Dry-Run Duplicate &amp; Copyright Check
          </button>
          <button
            type="button"
            disabled={busy || !bulkText.trim()}
            onClick={() => void runBulkImport(false)}
            style={{ backgroundColor: "var(--accent-primary)", color: "var(--cta-text)" }}
            className="min-h-[38px] rounded-xl px-4 font-bold disabled:opacity-45"
          >
            Commit Non-Duplicate Batch
          </button>
        </div>

        {dryRunResults && dryRunResults.length > 0 && (
          <ul className="space-y-1.5 max-h-56 overflow-y-auto pt-2 text-xs">
            {dryRunResults.map((row) => (
              <li
                key={row.index}
                style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
                className="rounded-xl border p-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <span className="font-bold">#{row.index + 1} {row.title_english}</span>{" "}
                  <span className="opacity-75">by {row.author || "—"}</span>
                  {row.validation_error && (
                    <p className="text-[11px] text-amber-500 mt-0.5">{row.validation_error}</p>
                  )}
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    row.duplicate
                      ? "bg-amber-500/15 text-amber-500"
                      : row.valid
                        ? "bg-emerald-500/15 text-emerald-500"
                        : "bg-rose-500/15 text-rose-500"
                  }`}
                >
                  {row.duplicate
                    ? "Duplicate"
                    : row.valid
                      ? row.copyright_reviewed
                        ? `Valid (${row.planned_status})`
                        : "Pending Copyright Review"
                      : "Invalid"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Pending Publication Approval Queue */}
      <div className="space-y-2.5">
        <h3 className="text-sm font-bold flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-gold" />
          Pending Publication Approval Queue ({pendingWorks.length})
        </h3>
        {errorMsg && <p role="alert" className="text-xs font-semibold text-rose-500">{errorMsg}</p>}
        {isFounder && <p className="text-xs opacity-80">These are records of books, not articles. You can add your own links to books without a second reviewer; they are not marked as independently reviewed. Scan permissions remain separate.</p>}
        {loadingPending ? (
          <p className="text-xs opacity-75">Loading pending library submissions…</p>
        ) : pendingWorks.length === 0 ? (
          <p className="text-xs opacity-75">No pending library imports awaiting review.</p>
        ) : (
          <div className="space-y-2">
            {pendingWorks.map((w) => (
              <div
                key={w.id}
                style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                className="rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm">{w.title_english}</span>
                    <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[10px] font-bold text-gold">
                      {LICENSING_LABELS[w.licensing_status]}
                    </span>
                    {!w.copyright_reviewed && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-500">
                        <AlertTriangle className="h-3 w-3" /> Unreviewed Rights
                      </span>
                    )}
                  </div>
                  <p className="opacity-80">
                    {w.author} · Submitted by {w.submitted_by_name || "Scholar"} ·{" "}
                    {w.source_url || "Metadata only"}
                  </p>
                </div>
                {canApprove && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busy || (Boolean(actorUid) && w.submitted_by_uid === actorUid && (!isFounder || w.status !== "pending_review" || w.licensing_status !== "external_reference_only" || !w.source_url || w.editions.some(edition => edition.licensing_status !== "external_reference_only")))}
                      onClick={() => void handleModerateWork(w.id, isFounder && w.submitted_by_uid === actorUid ? "publish_own_catalogue_entry" : "approve")}
                      className="min-h-[34px] inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-3 font-bold disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> {isFounder && w.submitted_by_uid === actorUid ? "Add to the catalogue (link only)" : "Approve & Publish"}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleModerateWork(w.id, "hide")}
                      style={{ borderColor: "var(--border-subtle)" }}
                      className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border px-3 font-semibold"
                    >
                      <EyeOff className="h-3.5 w-3.5" /> Hide
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      {isFounder && <BookOcrPublisher />}
      {isFounder && <details className="rounded-xl border p-3"><summary className="cursor-pointer text-sm">Legacy OCR pilot — optional local line review</summary><PrivateOcrReviewPanel /></details>}
      {canApprove && <LibraryEditionRightsReview />}
    </section>
  );
}
