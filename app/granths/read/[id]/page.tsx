"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, BookOpen } from "lucide-react";
import { PremiumBookReader } from "@/components/reader/premium-book-reader";
import {
  DEFAULT_PURATAN_WORKS,
  type PuratanLibraryWorkRecord,
} from "@/lib/puratan-library";
import {
  sanitizeCustomReaderUrl,
  synthesizeWorkEditions,
  type ReaderEngineMode,
} from "@/lib/book-reader";

const VALID_MODES = new Set<ReaderEngineMode>([
  "iiif",
  "pdfjs",
  "openseadragon",
  "embed",
  "ang",
  "chapters",
  "external",
]);

function GranthReaderLoader() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const rawId = decodeURIComponent(String(params?.id || "")).trim();

  const [works, setWorks] = useState<PuratanLibraryWorkRecord[]>(
    DEFAULT_PURATAN_WORKS
  );
  const [loadingRemote, setLoadingRemote] = useState(
    () => rawId !== "custom"
  );

  useEffect(() => {
    let active = true;
    if (rawId === "custom") return;
    setLoadingRemote(true);
    void fetch(`/api/library/${encodeURIComponent(rawId)}`, { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 404) return { notFound: true as const };
        if (!res.ok) return null;
        return (await res.json().catch(() => null)) as { ok?: boolean; work?: PuratanLibraryWorkRecord } | null;
      })
      .then((data) => {
        if (!active || !data) return;
        if ("notFound" in data && data.notFound) {
          setWorks([]);
          return;
        }
        if (!("ok" in data) || !data.ok || data.work?.status !== "approved") {
          setWorks([]);
          return;
        }
        const remote = [data.work as PuratanLibraryWorkRecord];
        const merged = [...DEFAULT_PURATAN_WORKS];
        for (const w of remote) {
          const existingIdx = merged.findIndex((m) => m.id === w.id);
          if (existingIdx >= 0) merged[existingIdx] = w;
          else merged.push(w);
        }
        setWorks(merged);
      })
      .catch(() => {
        // Keep baseline DEFAULT_PURATAN_WORKS if the API is temporarily unreachable.
      })
      .finally(() => {
        if (active) setLoadingRemote(false);
      });
    return () => {
      active = false;
    };
  }, [rawId]);

  const customWork = useMemo<PuratanLibraryWorkRecord | null>(() => {
    if (rawId !== "custom") return null;
    const rawUrl = searchParams.get("url") || "";
    const safeUrl = sanitizeCustomReaderUrl(rawUrl);
    if (!safeUrl) return null;
    const title = (searchParams.get("title") || "").trim().slice(0, 180) || "External Document";
    const author =
      (searchParams.get("author") || "").trim().slice(0, 120) ||
      "External reference";
    const now = new Date().toISOString();
    return {
      id: "custom",
      slug: "custom",
      status: "approved",
      category: "Scriptural Teeka & Manuscript",
      title_english: title,
      title_gurmukhi: "",
      author,
      composition_date: "External Document",
      edition_publication_date: "",
      publisher: "",
      language_script: "Gurmukhi / English",
      manuscript_archive_ref: safeUrl,
      source_url: safeUrl,
      source_kind: "printed_edition",
      licensing_status: "external_reference_only",
      summary: "Opens at the original source.",
      historical_context: "",
      scholarly_notes: "",
      disputed_notes: "",
      editions: [
        {
          id: "custom-primary",
          label: "Primary External Document",
          source_kind: "printed_edition",
          source_url: safeUrl,
          embed_url: null,
          licensing_status: "external_reference_only",
        },
      ],
      chapters: [],
      created_at: now,
      updated_at: now,
    };
  }, [rawId, searchParams]);

  const resolvedWork = useMemo(() => {
    const base =
      rawId === "custom"
        ? customWork
        : works.find((w) => w.id === rawId || w.slug === rawId) || null;
    if (!base) return null;
    const editions = synthesizeWorkEditions(base);
    return editions === base.editions ? base : { ...base, editions };
  }, [rawId, customWork, works]);

  const fromLibrary = searchParams.get("from") === "library";

  const initialEditionId = searchParams.get("edition") || undefined;
  const pageNum = Number(searchParams.get("page"));
  const initialPage =
    Number.isInteger(pageNum) && pageNum > 0 ? pageNum : undefined;
  const angNum = Number(searchParams.get("ang"));
  const initialAng =
    Number.isInteger(angNum) && angNum >= 1 && angNum <= 1430
      ? angNum
      : undefined;
  const modeParam = (searchParams.get("mode") || "").trim() as ReaderEngineMode;
  const initialMode = VALID_MODES.has(modeParam) ? modeParam : undefined;
  const initialCompare = searchParams.get("compare") === "1";

  if (loadingRemote) {
    return (
      <div
        style={{
          backgroundColor: "var(--bg-primary)",
          color: "var(--text-primary)",
        }}
        className="h-[100dvh] w-full flex flex-col items-center justify-center gap-3 p-6 text-center"
      >
        <BookOpen className="w-8 h-8 animate-pulse text-[var(--accent-text)]" />
        <p className="text-sm font-semibold">
          Opening Universal Digital Sikh Library Reader…
        </p>
      </div>
    );
  }

  if (!resolvedWork) {
    return (
      <div
        style={{
          backgroundColor: "var(--bg-primary)",
          color: "var(--text-primary)",
        }}
        className="h-[100dvh] w-full flex items-center justify-center p-6"
      >
        <div
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
          className="max-w-md w-full rounded-2xl border p-6 text-center space-y-4"
        >
          <BookOpen className="w-8 h-8 mx-auto text-[var(--accent-text)]" />
          <h1 className="font-serif text-2xl font-bold">
            Document Not Found
          </h1>
          <p
            style={{ color: "var(--theme-text-muted)" }}
            className="text-xs leading-relaxed"
          >
            {rawId === "custom"
              ? "Provide a valid https:// document URL on a public host to open in the reader."
              : "This Granth or manuscript could not be located in the digital library."}
          </p>
          <Link
            href="/granths?tab=granths"
            style={{
              backgroundColor: "var(--accent-primary)",
              color: "var(--cta-text)",
            }}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Return to Granths Library
          </Link>
        </div>
      </div>
    );
  }

  return (
    <PremiumBookReader
      work={resolvedWork}
      availableWorks={works}
      initialEditionId={initialEditionId}
      initialPage={initialPage}
      initialAng={initialAng}
      initialMode={initialMode}
      initialCompare={initialCompare}
      returnHref={fromLibrary ? "/library" : "/granths?tab=granths"}
      returnLabel={fromLibrary ? "Digital Library" : "Library"}
    />
  );
}

export default function GranthReadPage() {
  return (
    <Suspense
      fallback={
        <div
          style={{
            backgroundColor: "var(--bg-primary)",
            color: "var(--text-primary)",
          }}
          className="h-[100dvh] w-full flex items-center justify-center text-sm font-semibold"
        >
          Initialising Reader…
        </div>
      }
    >
      <GranthReaderLoader />
    </Suspense>
  );
}
