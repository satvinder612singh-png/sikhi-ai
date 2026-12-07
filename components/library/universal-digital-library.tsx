"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BookMarked,
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Lock,
  Network,
  NotebookPen,
  Quote,
  ScanText,
  Search,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { CmsMagneticCard, CmsSection, CmsText } from "@/components/cms/editable-text";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { useLocale } from "@/components/locale-provider";
import { ModalPortal } from "@/components/ui/modal-portal";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import {
  exportCitationsBibTeX,
  exportCitationsRIS,
  formatCitationChicago,
  formatCitationHarvard,
  formatCitationMla,
} from "@/lib/citations";
import {
  EXTERNAL_HOST_LABELS,
  LIBRARY_CATEGORIES,
  LICENSING_LABELS,
  SOURCE_KIND_LABELS,
  derivePermittedReaderEmbedUrl,
  detectExternalHostType,
  libraryWorkToStructuredCitation,
  type ExternalHostType,
  type PuratanLibraryWorkRecord,
} from "@/lib/puratan-library";
import {
  KNOWLEDGE_NODES,
  getKnowledgeNodeById,
  type KnowledgeNode,
} from "@/lib/sikh-knowledge-graph";
import type { StudyCircleDirectorySummary } from "@/lib/study-circles";
import type {
  PersonalNoteItem,
  SavedWorkspaceItem,
  UserWorkspaceRecord,
} from "@/lib/user-workspace";

const GUEST_SAVED_KEY = "learnsikhi_library_guest_saved_v1";
const GUEST_NOTES_KEY = "learnsikhi_library_guest_notes_v1";

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function resolveConnectedNodes(work: PuratanLibraryWorkRecord): KnowledgeNode[] {
  const matched = new Map<string, KnowledgeNode>();
  for (const nid of work.knowledge_node_ids || []) {
    const found = getKnowledgeNodeById(nid);
    if (found) matched.set(found.id, found);
  }
  const hay = `${work.title_english} ${work.author} ${work.summary}`.toLowerCase();
  for (const node of KNOWLEDGE_NODES) {
    if (matched.size >= 4) break;
    if (
      hay.includes(node.labelEn.toLowerCase()) ||
      node.tags.some((t) => t.length >= 5 && hay.includes(t.toLowerCase()))
    ) {
      matched.set(node.id, node);
    }
  }
  return Array.from(matched.values()).slice(0, 5);
}

export function UniversalDigitalLibrary() {
  const { user, authReady } = useAuth();
  const { locale } = useLocale();
  const isPunjabi = locale === "pa";

  const [works, setWorks] = useState<PuratanLibraryWorkRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [queryText, setQueryText] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [hostFilter, setHostFilter] = useState<"all" | ExternalHostType>("all");
  const [transcriptionOnly, setTranscriptionOnly] = useState(false);

  // Active modals / drawers
  const [readerWork, setReaderWork] = useState<PuratanLibraryWorkRecord | null>(null);
  const [citationWork, setCitationWork] = useState<PuratanLibraryWorkRecord | null>(null);
  const [notesWork, setNotesWork] = useState<PuratanLibraryWorkRecord | null>(null);
  const [circlePickerWork, setCirclePickerWork] =
    useState<PuratanLibraryWorkRecord | null>(null);

  // Workspace collections & private notes state
  const [workspace, setWorkspace] = useState<UserWorkspaceRecord | null>(null);
  const [guestSavedIds, setGuestSavedIds] = useState<string[]>([]);
  const [guestNotes, setGuestNotes] = useState<Record<string, string>>({});
  const [noteDraft, setNoteDraft] = useState("");
  const [myCircles, setMyCircles] = useState<StudyCircleDirectorySummary[]>([]);
  const [loadingCircles, setLoadingCircles] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const notify = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 3500);
  };

  // Load approved library catalogue
  const loadCatalogue = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: "50" });
      if (categoryFilter !== "all") params.set("category", categoryFilter);
      if (hostFilter !== "all") params.set("hostType", hostFilter);
      if (transcriptionOnly) params.set("transcriptionPermitted", "true");
      if (queryText.trim()) params.set("q", queryText.trim());

      const res = await fetch(`/api/library?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.works)) {
        setWorks(data.works as PuratanLibraryWorkRecord[]);
      }
    } catch {
      notify("Could not refresh Library catalogue.");
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, hostFilter, transcriptionOnly, queryText]);

  useEffect(() => {
    void loadCatalogue();
  }, [loadCatalogue]);

  // Hydrate personal workspace or guest local storage
  useEffect(() => {
    if (!authReady) return;
    if (!user?.id) {
      try {
        const sRaw = window.localStorage.getItem(GUEST_SAVED_KEY);
        const nRaw = window.localStorage.getItem(GUEST_NOTES_KEY);
        if (sRaw) setGuestSavedIds(JSON.parse(sRaw) as string[]);
        if (nRaw) setGuestNotes(JSON.parse(nRaw) as Record<string, string>);
      } catch {
        // ignore
      }
      setWorkspace(null);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const headers = await getFreshAuthHeaders();
        const res = await fetch("/api/workspace", { headers, cache: "no-store" });
        const data = await res.json();
        if (!cancelled && res.ok && data.workspace) {
          setWorkspace(data.workspace as UserWorkspaceRecord);
        }
      } catch {
        // ignore
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user?.id]);

  const savedWorkIds = useMemo(() => {
    if (workspace) {
      return new Set(workspace.saved_items.map((i) => i.id));
    }
    return new Set(guestSavedIds);
  }, [workspace, guestSavedIds]);

  const toggleSaveToCollection = async (work: PuratanLibraryWorkRecord) => {
    const saveId = `lib-${work.id}`;
    const alreadySaved = savedWorkIds.has(saveId) || savedWorkIds.has(work.id);

    if (!user?.id || !workspace) {
      const nextIds = alreadySaved
        ? guestSavedIds.filter((id) => id !== work.id && id !== saveId)
        : [saveId, ...guestSavedIds];
      setGuestSavedIds(nextIds);
      try {
        window.localStorage.setItem(GUEST_SAVED_KEY, JSON.stringify(nextIds));
      } catch {
        // ignore
      }
      notify(
        alreadySaved
          ? `Removed "${work.title_english}" from browser collection.`
          : `Saved "${work.title_english}" to browser collection.`
      );
      return;
    }

    try {
      const nextItems: SavedWorkspaceItem[] = alreadySaved
        ? workspace.saved_items.filter(
            (item) => item.id !== saveId && item.id !== work.id
          )
        : [
            {
              id: saveId,
              kind: "granth",
              title: work.title_english,
              href: work.source_url || `/library`,
              subtitle: `${work.author} · ${LICENSING_LABELS[work.licensing_status]}`,
              folder: "Digital Library",
              tags: ["library", work.category],
              saved_at: new Date().toISOString(),
            },
            ...workspace.saved_items,
          ];
      const headers = await getFreshAuthHeaders();
      const res = await fetch("/api/workspace", {
        method: "PATCH",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ saved_items: nextItems }),
      });
      const data = await res.json();
      if (res.ok && data.workspace) {
        setWorkspace(data.workspace as UserWorkspaceRecord);
        notify(
          alreadySaved
            ? "Removed from your Personal Workspace."
            : "Saved to your Personal Workspace (Digital Library)."
        );
      }
    } catch {
      notify("Could not update Personal Workspace.");
    }
  };

  const openNotesDrawer = (work: PuratanLibraryWorkRecord) => {
    setNotesWork(work);
    const noteId = `note-lib-${work.id}`;
    if (workspace) {
      const existing = workspace.personal_notes.find((n) => n.id === noteId);
      setNoteDraft(existing?.body || "");
    } else {
      setNoteDraft(guestNotes[work.id] || "");
    }
  };

  const handleSavePrivateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notesWork) return;
    const trimmed = noteDraft.trim();

    if (!user?.id || !workspace) {
      const next = { ...guestNotes, [notesWork.id]: trimmed };
      setGuestNotes(next);
      try {
        window.localStorage.setItem(GUEST_NOTES_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      notify("Saved private research note locally on this browser.");
      setNotesWork(null);
      return;
    }

    try {
      const noteId = `note-lib-${notesWork.id}`;
      const filtered = workspace.personal_notes.filter((n) => n.id !== noteId);
      const nextNotes: PersonalNoteItem[] = trimmed
        ? [
            {
              id: noteId,
              title: `Research Note: ${notesWork.title_english}`.slice(0, 120),
              body: trimmed,
              target_href: notesWork.source_url || "/library",
              target_label: notesWork.title_english.slice(0, 80),
              folder: "Library Research",
              tags: ["library", notesWork.category],
              is_private: true,
              updated_at: new Date().toISOString(),
            },
            ...filtered,
          ]
        : filtered;

      const headers = await getFreshAuthHeaders();
      const res = await fetch("/api/workspace", {
        method: "PATCH",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ personal_notes: nextNotes }),
      });
      const data = await res.json();
      if (res.ok && data.workspace) {
        setWorkspace(data.workspace as UserWorkspaceRecord);
        notify("Private research note synced to your Personal Workspace.");
        setNotesWork(null);
      }
    } catch {
      notify("Could not save private note.");
    }
  };

  const openCirclePicker = async (work: PuratanLibraryWorkRecord) => {
    setCirclePickerWork(work);
    if (!user?.id) {
      setMyCircles([]);
      return;
    }
    setLoadingCircles(true);
    try {
      const headers = await getFreshAuthHeaders();
      const res = await fetch("/api/study-circles?mine=true&limit=25", {
        headers,
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.circles)) {
        setMyCircles(data.circles as StudyCircleDirectorySummary[]);
      }
    } catch {
      setMyCircles([]);
    } finally {
      setLoadingCircles(false);
    }
  };

  const handleAddToStudyCircle = async (
    circleId: string,
    work: PuratanLibraryWorkRecord
  ) => {
    try {
      const headers = await getFreshAuthHeaders();
      const harvard = formatCitationHarvard(libraryWorkToStructuredCitation(work));
      const res = await fetch(
        `/api/study-circles/${encodeURIComponent(circleId)}`,
        {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "add_reading_item",
            title: work.title_english,
            citation: harvard,
            href: work.source_url || "/library",
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Could not add to Study Circle reading list.");
        return;
      }
      notify(`Added "${work.title_english}" to Study Circle reading list.`);
      setCirclePickerWork(null);
    } catch {
      notify("Network error adding item to Study Circle.");
    }
  };

  const copyTextWithFeedback = async (id: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      notify(`Copied ${label} to clipboard.`);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      notify(`Unable to copy ${label}.`);
    }
  };

  return (
    <div
      style={{ backgroundColor: "var(--theme-bg)", color: "var(--theme-text)" }}
      className="min-h-screen flex flex-col"
    >
      <Header />
      <main id="main-content" className="flex-1">
        <CmsSection
          sectionKey="universal_library_page"
          label="Universal Digital Sikh Library"
          className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6"
        >
          {/* Header */}
          <header className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C59B27]/40 bg-[#C59B27]/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#C59B27]">
                <BookOpen className="h-3.5 w-3.5" />
                {isPunjabi ? "ਸਰਬ-ਵਿਆਪਕ ਡਿਜੀਟਲ ਸਿੱਖ ਲਾਇਬ੍ਰੇਰੀ" : "Universal Digital Sikh Library"}
              </span>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Link
                  href="/knowledge-graph"
                  style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)" }}
                  className="rounded-xl border px-3 py-1.5 font-semibold hover:border-[#C59B27]"
                >
                  Knowledge Graph
                </Link>
                <Link
                  href="/digitisation"
                  style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)" }}
                  className="rounded-xl border px-3 py-1.5 font-semibold hover:border-[#C59B27]"
                >
                  Digitisation Studio
                </Link>
                <Link
                  href="/circles"
                  style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)" }}
                  className="rounded-xl border px-3 py-1.5 font-semibold hover:border-[#C59B27]"
                >
                  Study Circles
                </Link>
              </div>
            </div>

            <CmsText
              slotKey="universal_library_heading"
              label="Library Heading"
              as="h1"
              defaultText="Universal Digital Sikh Library & Archival Catalogue"
              defaultTextPa="ਸਰਬ-ਵਿਆਪਕ ਡਿਜੀਟਲ ਸਿੱਖ ਲਾਇਬ੍ਰੇਰੀ ਅਤੇ ਖੋਜ ਸੂਚੀ"
              className="font-serif text-2xl sm:text-3xl font-bold tracking-tight"
            />
            <CmsText
              slotKey="universal_library_subtitle"
              label="Library Subtitle"
              as="p"
              defaultText="Search verified metadata across historical manuscripts, Puratan Granths, academic volumes, Google Drive PDFs, and Internet Archive collections. Open permitted readers, save to personal workspace, cite in scholarly articles, connect via the Knowledge Graph, or transcribe permitted folios."
              defaultTextPa="ਇਤਿਹਾਸਕ ਬੀੜਾਂ, ਪੁਰਾਤਨ ਗ੍ਰੰਥਾਂ, ਖੋਜ ਪੁਸਤਕਾਂ ਅਤੇ ਪ੍ਰਮਾਣਿਤ ਬਾਹਰੀ PDF ਸੰਗ੍ਰਹਿਆਂ ਦੀ ਖੋਜ ਕਰੋ, ਨਿੱਜੀ ਨੋਟਸ ਸੰਭਾਲੋ ਅਤੇ ਅਕਾਦਮਿਕ ਹਵਾਲੇ ਡਾਊਨਲੋਡ ਕਰੋ।"
              className="text-sm sm:text-base max-w-4xl opacity-85"
            />
          </header>

          {feedback && (
            <div
              role="status"
              aria-live="polite"
              style={{ backgroundColor: "var(--bg-surface)", borderColor: "#C59B27" }}
              className="rounded-xl border px-4 py-2.5 text-xs font-bold text-[#C59B27]"
            >
              {feedback}
            </div>
          )}

          {/* Filter Bar */}
          <section
            aria-label="Filter library catalogue"
            style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
            className="rounded-2xl border p-4 space-y-3"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
              <div className="md:col-span-5 relative">
                <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-60" />
                <input
                  type="search"
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  placeholder="Search title, Gurmukhi, author, archive reference..."
                  aria-label="Search library books and manuscripts"
                  style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                  className="w-full min-h-[42px] rounded-xl border pl-9 pr-3 text-sm"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  aria-label="Filter by library category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                  className="w-full min-h-[42px] rounded-xl border px-3 text-xs font-semibold"
                >
                  <option value="all">All Categories</option>
                  {LIBRARY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  aria-label="Filter by external host"
                  value={hostFilter}
                  onChange={(e) =>
                    setHostFilter(e.target.value as "all" | ExternalHostType)
                  }
                  style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                  className="w-full min-h-[42px] rounded-xl border px-3 text-xs font-semibold"
                >
                  <option value="all">All Hosts</option>
                  {(Object.keys(EXTERNAL_HOST_LABELS) as ExternalHostType[]).map(
                    (h) => (
                      <option key={h} value={h}>
                        {EXTERNAL_HOST_LABELS[h]}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div className="md:col-span-2 flex items-center">
                <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={transcriptionOnly}
                    onChange={(e) => setTranscriptionOnly(e.target.checked)}
                  />
                  <span>Transcription OK</span>
                </label>
              </div>
            </div>
          </section>

          {/* Catalogue Cards */}
          {loading ? (
            <p className="text-sm opacity-75">Loading Universal Digital Library catalogue…</p>
          ) : works.length === 0 ? (
            <div
              style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
              className="rounded-2xl border p-8 text-center space-y-2"
            >
              <p className="font-bold text-sm">No catalogue items match this filter.</p>
              <button
                type="button"
                onClick={() => {
                  setQueryText("");
                  setCategoryFilter("all");
                  setHostFilter("all");
                  setTranscriptionOnly(false);
                }}
                className="text-xs font-bold text-[#C59B27] hover:underline"
              >
                Reset Library Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {works.map((work) => {
                const hostType =
                  work.external_host_type || detectExternalHostType(work.source_url);
                const readerEmbed = derivePermittedReaderEmbedUrl(
                  work.source_url,
                  work.licensing_status,
                  work.pdf_embed_url || work.editions[0]?.embed_url
                );
                const connectedNodes = resolveConnectedNodes(work);
                const canTranscribe =
                  work.licensing_status !== "external_reference_only" &&
                  (work.transcription_permitted === true ||
                    work.licensing_status === "public_domain") &&
                  (Boolean(work.digitisation_folio_id) ||
                    Boolean(work.preview_image_url));
                const digitisationHref = work.digitisation_folio_id
                  ? `/digitisation?folio=${encodeURIComponent(work.digitisation_folio_id)}`
                  : work.preview_image_url
                    ? `/digitisation?imageUrl=${encodeURIComponent(
                        work.preview_image_url
                      )}&title=${encodeURIComponent(
                        work.title_english
                      )}&source=${encodeURIComponent(
                        work.manuscript_archive_ref || work.author
                      )}&rights=${encodeURIComponent(
                        LICENSING_LABELS[work.licensing_status]
                      )}`
                    : "/digitisation";
                const isSaved =
                  savedWorkIds.has(`lib-${work.id}`) || savedWorkIds.has(work.id);
                const citation = libraryWorkToStructuredCitation(work);
                const harvardLine = formatCitationHarvard(citation);

                return (
                  <CmsMagneticCard
                    key={work.id}
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="rounded-2xl border p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      {/* Badges */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="rounded-full bg-[#C59B27]/15 px-2.5 py-0.5 font-bold text-[#C59B27]">
                          {work.category}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                            className="rounded-full border px-2.5 py-0.5 font-semibold"
                          >
                            {EXTERNAL_HOST_LABELS[hostType]}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-bold text-emerald-500">
                            <ShieldCheck className="h-3 w-3" />
                            {LICENSING_LABELS[work.licensing_status]}
                          </span>
                        </div>
                      </div>

                      <div>
                        <h2 className="font-serif text-lg sm:text-xl font-bold leading-snug">
                          {work.title_english}
                        </h2>
                        {work.title_gurmukhi && (
                          <p lang="pa" className="font-gurmukhi text-sm text-[#C59B27] mt-0.5">
                            {work.title_gurmukhi}
                          </p>
                        )}
                        <p className="text-xs opacity-75 mt-1">
                          {work.author} · {work.composition_date} ·{" "}
                          {SOURCE_KIND_LABELS[work.source_kind]}
                        </p>
                      </div>

                      <p className="text-xs sm:text-sm leading-relaxed opacity-90 line-clamp-3">
                        {work.summary}
                      </p>

                      {/* Action 4: Connected Historical Personalities & Events (Knowledge Graph) */}
                      {connectedNodes.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="text-[11px] font-bold opacity-75 inline-flex items-center gap-1">
                            <Network className="h-3 w-3 text-[#C59B27]" />
                            Connected:
                          </span>
                          {connectedNodes.map((n) => (
                            <Link
                              key={n.id}
                              href="/knowledge-graph"
                              style={{
                                backgroundColor: "var(--bg-tertiary)",
                                borderColor: "var(--border-subtle)",
                              }}
                              className="rounded-lg border px-2 py-0.5 text-[11px] font-semibold hover:border-[#C59B27]"
                            >
                              {n.labelEn}
                            </Link>
                          ))}
                          <Link
                            href="/history"
                            className="text-[11px] font-bold text-[#C59B27] hover:underline ml-1"
                          >
                            Timeline →
                          </Link>
                        </div>
                      )}
                    </div>

                    {/* 8-Action Scholarly & Visitor Toolbar */}
                    <div
                      style={{ borderColor: "var(--border-subtle)" }}
                      className="border-t pt-3 flex flex-wrap gap-2 text-xs"
                    >
                      {/* 1. Open in Permitted Internal or External Reader */}
                      {readerEmbed && (
                        <button
                          type="button"
                          onClick={() => setReaderWork(work)}
                          style={{
                            backgroundColor: "var(--accent-primary)",
                            color: "var(--cta-text)",
                          }}
                          className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg px-3 font-bold hover:brightness-105"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          Open Reader
                        </button>
                      )}
                      {work.source_url && (
                        <a
                          href={work.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            borderColor: "var(--border-subtle)",
                            backgroundColor: "var(--bg-tertiary)",
                          }}
                          className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border px-2.5 font-semibold hover:border-[#C59B27]"
                        >
                          External Archive <ExternalLink className="h-3 w-3" />
                        </a>
                      )}

                      {/* 2. Save to Personal Collection */}
                      <button
                        type="button"
                        onClick={() => void toggleSaveToCollection(work)}
                        aria-pressed={isSaved}
                        style={{
                          borderColor: isSaved ? "#C59B27" : "var(--border-subtle)",
                          backgroundColor: "var(--bg-tertiary)",
                        }}
                        className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border px-2.5 font-semibold hover:border-[#C59B27]"
                      >
                        <BookMarked className="h-3.5 w-3.5 text-[#C59B27]" />
                        {isSaved ? "Saved" : "Save"}
                      </button>

                      {/* 3. Reference in Scholarly Articles */}
                      <Link
                        href={`/studio?ref=${encodeURIComponent(harvardLine)}`}
                        onClick={() =>
                          void copyTextWithFeedback(
                            `ref-${work.id}`,
                            `${harvardLine}`,
                            "article citation"
                          )
                        }
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-tertiary)",
                        }}
                        className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border px-2.5 font-semibold hover:border-[#C59B27]"
                      >
                        <FileText className="h-3.5 w-3.5 text-[#C59B27]" />
                        Cite in Article
                      </Link>

                      {/* 5. Add to Study Circle Reading List */}
                      <button
                        type="button"
                        onClick={() => void openCirclePicker(work)}
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-tertiary)",
                        }}
                        className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border px-2.5 font-semibold hover:border-[#C59B27]"
                      >
                        <Users className="h-3.5 w-3.5 text-[#C59B27]" />
                        Study Circle
                      </button>

                      {/* 6. Open in Digitisation Studio (where permitted) */}
                      {canTranscribe ? (
                        <Link
                          href={digitisationHref}
                          style={{
                            borderColor: "var(--border-subtle)",
                            backgroundColor: "var(--bg-tertiary)",
                          }}
                          className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border px-2.5 font-semibold hover:border-[#C59B27]"
                        >
                          <ScanText className="h-3.5 w-3.5 text-[#C59B27]" />
                          Transcribe
                        </Link>
                      ) : (
                        <span
                          title="Direct transcription disabled unless folio/public-domain permission is confirmed"
                          style={{ borderColor: "var(--border-subtle)" }}
                          className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border px-2.5 opacity-55"
                        >
                          <Lock className="h-3 w-3" />
                          Transcribe Restricted
                        </span>
                      )}

                      {/* 7. Private Research Notes */}
                      <button
                        type="button"
                        onClick={() => openNotesDrawer(work)}
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-tertiary)",
                        }}
                        className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border px-2.5 font-semibold hover:border-[#C59B27]"
                      >
                        <NotebookPen className="h-3.5 w-3.5 text-[#C59B27]" />
                        Private Note
                      </button>

                      {/* 8. Academic Citation Export */}
                      <button
                        type="button"
                        onClick={() => setCitationWork(work)}
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-tertiary)",
                        }}
                        className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border px-2.5 font-semibold hover:border-[#C59B27]"
                      >
                        <Quote className="h-3.5 w-3.5 text-[#C59B27]" />
                        Export Citation
                      </button>
                    </div>
                  </CmsMagneticCard>
                );
              })}
            </div>
          )}
        </CmsSection>
      </main>
      <Footer />

      {/* 1. Permitted Internal Reader Modal */}
      {readerWork && (
        <ModalPortal>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={readerWork.title_english}
            onClick={(e) => {
              if (e.target === e.currentTarget) setReaderWork(null);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 overflow-y-auto"
          >
            <div
              style={{ backgroundColor: "var(--bg-surface)", color: "var(--theme-text)", borderColor: "var(--border-subtle)" }}
              className="w-full max-w-5xl rounded-2xl border p-4 sm:p-5 space-y-3 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-serif text-lg font-bold">
                    {readerWork.title_english}
                  </h2>
                  <p className="text-xs opacity-75">
                    {readerWork.author} · External Metadata Reader (Not mirrored in Firebase)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReaderWork(null)}
                  aria-label="Close reader"
                  className="p-1.5 rounded-lg hover:bg-black/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="w-full h-[65vh] rounded-xl overflow-hidden border" style={{ borderColor: "var(--border-subtle)" }}>
                <iframe
                  src={
                    derivePermittedReaderEmbedUrl(
                      readerWork.source_url,
                      readerWork.licensing_status,
                      readerWork.pdf_embed_url || readerWork.editions[0]?.embed_url
                    ) || ""
                  }
                  title={readerWork.title_english}
                  className="w-full h-full border-0"
                  sandbox="allow-scripts allow-same-origin allow-popups"
                />
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* 2. Academic Citations Export Modal */}
      {citationWork && (
        <ModalPortal>
          {(() => {
            const cit = libraryWorkToStructuredCitation(citationWork);
            const harvard = formatCitationHarvard(cit);
            const chicago = formatCitationChicago(cit);
            const mla = formatCitationMla(cit);
            return (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Export Academic Citations"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setCitationWork(null);
                }}
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 overflow-y-auto"
              >
                <div
                  style={{ backgroundColor: "var(--bg-surface)", color: "var(--theme-text)", borderColor: "var(--border-subtle)" }}
                  className="w-full max-w-2xl rounded-2xl border p-5 space-y-4 shadow-2xl text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-serif text-lg font-bold">
                      Export Academic Citations
                    </h2>
                    <button
                      type="button"
                      onClick={() => setCitationWork(null)}
                      aria-label="Close citations"
                      className="p-1 rounded-lg hover:bg-black/10"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  {[
                    { label: "Harvard", value: harvard, key: "harv" },
                    { label: "Chicago", value: chicago, key: "chic" },
                    { label: "MLA", value: mla, key: "mla" },
                  ].map((fmt) => (
                    <div
                      key={fmt.key}
                      style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                      className="rounded-xl border p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#C59B27]">{fmt.label}</span>
                        <button
                          type="button"
                          onClick={() =>
                            void copyTextWithFeedback(
                              `${fmt.key}-${citationWork.id}`,
                              fmt.value,
                              `${fmt.label} citation`
                            )
                          }
                          className="inline-flex items-center gap-1 font-bold hover:underline"
                        >
                          {copiedId === `${fmt.key}-${citationWork.id}` ? (
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          Copy
                        </button>
                      </div>
                      <p className="leading-relaxed">{fmt.value}</p>
                    </div>
                  ))}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        triggerDownload(
                          `${citationWork.slug}.bib`,
                          exportCitationsBibTeX([cit]),
                          "application/x-bibtex;charset=utf-8"
                        )
                      }
                      style={{ backgroundColor: "var(--accent-primary)", color: "var(--cta-text)" }}
                      className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3.5 font-bold"
                    >
                      <Download className="h-3.5 w-3.5" /> Download BibTeX (.bib)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerDownload(
                          `${citationWork.slug}.ris`,
                          exportCitationsRIS([cit]),
                          "application/x-research-info-systems;charset=utf-8"
                        )
                      }
                      style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-tertiary)" }}
                      className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border px-3.5 font-bold"
                    >
                      <Download className="h-3.5 w-3.5" /> Download RIS (.ris)
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </ModalPortal>
      )}

      {/* 3. Private Research Notes Modal */}
      {notesWork && (
        <ModalPortal>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Private Research Note"
            onClick={(e) => {
              if (e.target === e.currentTarget) setNotesWork(null);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 overflow-y-auto"
          >
            <form
              onSubmit={handleSavePrivateNote}
              style={{ backgroundColor: "var(--bg-surface)", color: "var(--theme-text)", borderColor: "var(--border-subtle)" }}
              className="w-full max-w-lg rounded-2xl border p-5 space-y-3 shadow-2xl text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-serif text-lg font-bold">
                  Private Research Note
                </h2>
                <button
                  type="button"
                  onClick={() => setNotesWork(null)}
                  aria-label="Close note"
                  className="p-1 rounded-lg hover:bg-black/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="opacity-75">
                For <strong>{notesWork.title_english}</strong>. Stored strictly privately in{" "}
                {user?.id ? "your Personal Workspace" : "this browser's localStorage"} — never visible publicly.
              </p>
              <textarea
                rows={5}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Write folio comparisons, page citations, or thesis notes..."
                style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                className="w-full rounded-xl border p-3 text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNotesWork(null)}
                  style={{ borderColor: "var(--border-subtle)" }}
                  className="min-h-[36px] rounded-lg border px-3 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ backgroundColor: "var(--accent-primary)", color: "var(--cta-text)" }}
                  className="min-h-[36px] rounded-lg px-4 font-bold"
                >
                  Save Private Note
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* 4. Add to Study Circle / Sikh Society Reading List Modal */}
      {circlePickerWork && (
        <ModalPortal>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add to Study Circle Reading List"
            onClick={(e) => {
              if (e.target === e.currentTarget) setCirclePickerWork(null);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 overflow-y-auto"
          >
            <div
              style={{ backgroundColor: "var(--bg-surface)", color: "var(--theme-text)", borderColor: "var(--border-subtle)" }}
              className="w-full max-w-md rounded-2xl border p-5 space-y-3 shadow-2xl text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-serif text-lg font-bold">
                  Add to Study Circle Reading List
                </h2>
                <button
                  type="button"
                  onClick={() => setCirclePickerWork(null)}
                  aria-label="Close picker"
                  className="p-1 rounded-lg hover:bg-black/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {!user?.id ? (
                <p className="opacity-85">
                  Please{" "}
                  <Link href="/login" className="font-bold text-[#C59B27] hover:underline">
                    sign in
                  </Link>{" "}
                  to add books to your Study Circle or University Sikh Society reading list.
                </p>
              ) : loadingCircles ? (
                <p className="opacity-75">Loading your Study Circles…</p>
              ) : myCircles.length === 0 ? (
                <p className="opacity-85">
                  You have not joined a Study Circle yet. Browse{" "}
                  <Link href="/circles" className="font-bold text-[#C59B27] hover:underline">
                    Sangat Study Circles
                  </Link>
                  .
                </p>
              ) : (
                <ul className="space-y-2 max-h-60 overflow-y-auto">
                  {myCircles.map((c) => (
                    <li
                      key={c.id}
                      style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                      className="rounded-xl border p-3 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-bold">{c.title}</div>
                        <div className="text-[11px] opacity-75">
                          {c.society_profile?.institution || c.category}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void handleAddToStudyCircle(c.id, circlePickerWork)
                        }
                        style={{ backgroundColor: "var(--accent-primary)", color: "var(--cta-text)" }}
                        className="rounded-lg px-3 py-1.5 font-bold shrink-0"
                      >
                        Add
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}

export default UniversalDigitalLibrary;
