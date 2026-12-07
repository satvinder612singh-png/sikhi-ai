"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { CmsMagneticCard } from "@/components/cms/editable-text";
import { ManuscriptViewer } from "@/components/research/manuscript-viewer";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import { exportCitationsBibTeX, exportCitationsRIS } from "@/lib/citations";
import {
  RESEARCH_ITEM_KIND_LABELS,
  type ResearchCollection,
  type ResearchCollectionItem,
} from "@/lib/research-studio";
import { Download, ExternalLink, FolderOpen, Landmark, LayoutGrid } from "lucide-react";

export default function PublicCollectionSharePage() {
  const params = useParams<{ slug: string }>();
  const slug = String(params?.slug || "");
  const [collection, setCollection] = useState<ResearchCollection | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [folderFilter, setFolderFilter] = useState("All");
  const [exhibitionMode, setExhibitionMode] = useState(true);
  const [activeManuscript, setActiveManuscript] =
    useState<ResearchCollectionItem | null>(null);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const headers = await getFreshAuthHeaders().catch(() => ({}));
        const res = await fetch(
          `/api/research/collections?slug=${encodeURIComponent(slug)}`,
          { headers, cache: "no-store" }
        );
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          collection?: ResearchCollection;
          error?: string;
        } | null;
        if (!active) return;
        if (!res.ok || !data?.ok || !data.collection) {
          setError(data?.error || "Research collection could not be loaded.");
        } else {
          setCollection(data.collection);
          setError(null);
        }
      } catch {
        if (active) setError("Network error loading shared collection.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [slug]);

  const filteredItems = useMemo(() => {
    if (!collection) return [];
    if (folderFilter === "All") return collection.items;
    return collection.items.filter((it) => it.folder === folderFilter);
  }, [collection, folderFilter]);

  const allCitations = useMemo(() => {
    if (!collection) return [];
    return collection.items.flatMap((it) => it.citations || []);
  }, [collection]);

  const downloadFile = (name: string, mime: string, body: string) => {
    const blob = new Blob([body], { type: mime });
    const u = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = u;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(u);
  };

  return (
    <div style={{ color: "var(--text-primary)" }} className="min-h-screen flex flex-col">
      <Header solid />
      <main id="main-content" className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6 pb-24">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/research" style={{ color: "var(--accent-text)" }} className="font-bold hover:underline">
              ← Learn Sikhi Research Studio
            </Link>
            <Link href="/exhibitions" style={{ color: "var(--accent-text)" }} className="font-bold hover:underline inline-flex items-center gap-1">
              <Landmark className="w-3.5 h-3.5" /> Digital Exhibitions
            </Link>
          </div>
          {allCitations.length > 0 && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    `${slug}.bib`,
                    "application/x-bibtex",
                    exportCitationsBibTeX(allCitations)
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 font-semibold"
              >
                <Download className="w-3.5 h-3.5" /> Export BibTeX
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    `${slug}.ris`,
                    "application/x-research-info-systems",
                    exportCitationsRIS(allCitations)
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 font-semibold"
              >
                <Download className="w-3.5 h-3.5" /> Export RIS
              </button>
            </div>
          )}
        </div>

        {loading && (
          <div className="h-48 rounded-2xl border border-[var(--border-subtle)] animate-pulse" />
        )}

        {!loading && error && (
          <div className="rounded-2xl border border-amber-400/50 bg-amber-400/10 p-6 text-center space-y-2">
            <h1 className="font-serif text-2xl font-bold">Collection Unavailable</h1>
            <p className="text-sm opacity-80">{error}</p>
          </div>
        )}

        {!loading && collection && (
          <>
            <header
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-2xl border p-6 space-y-2"
            >
              <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-wider font-bold text-[#C59B27]">
                <span>{collection.visibility === "public" ? "Public Research Collection" : "Private Research Collection"}</span>
                <span>·</span>
                <Link
                  href={`/u/${encodeURIComponent(collection.owner_uid)}`}
                  className="hover:underline"
                >
                  Curated by {collection.owner_name}
                </Link>
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl font-bold">
                {collection.title}
              </h1>
              {collection.description && (
                <p style={{ color: "var(--theme-text-muted)" }} className="text-sm sm:text-base leading-relaxed">
                  {collection.description}
                </p>
              )}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {collection.tags.map((t) => (
                  <span
                    key={t}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            </header>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {(["All", ...collection.folders] as const).map((folder) => (
                  <button
                    key={folder}
                    type="button"
                    onClick={() => setFolderFilter(folder)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      folderFilter === folder
                        ? "bg-[#C59B27] text-[#14120F]"
                        : "border border-[var(--border-subtle)] opacity-80 hover:opacity-100"
                    }`}
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    {folder}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setExhibitionMode((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-bold hover:border-[#C59B27]"
              >
                <LayoutGrid className="w-3.5 h-3.5 text-[#C59B27]" />
                {exhibitionMode ? "Exhibition View: ON" : "Catalogue View"}
              </button>
            </div>

            {activeManuscript && (
              <ManuscriptViewer item={activeManuscript} />
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredItems.map((item) => (
                <CmsMagneticCard
                  key={item.id}
                  as="article"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="rounded-2xl border overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    {exhibitionMode && item.image_url && (
                      <div className="w-full h-48 bg-black/25 overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.image_url}
                          alt={item.title}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="p-5 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-[#C59B27]">
                        <span>{RESEARCH_ITEM_KIND_LABELS[item.kind]}</span>
                        <span className="opacity-80">{item.folder}</span>
                      </div>
                      <h2 className="font-serif text-xl font-bold">{item.title}</h2>
                      {item.gurmukhi_text && (
                        <p lang="pa" className="font-gurmukhi text-base text-[#C59B27]">
                          {item.gurmukhi_text}
                        </p>
                      )}
                      {item.summary && (
                        <p style={{ color: "var(--theme-text-muted)" }} className="text-xs sm:text-sm leading-relaxed">
                          {item.summary}
                        </p>
                      )}
                      {item.translation && (
                        <p className="text-xs italic opacity-85">“{item.translation}”</p>
                      )}
                    </div>
                  </div>
                  <div className="px-5 pb-5 pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="opacity-75 truncate">
                      {item.source_attribution} · {item.copyright_status}
                    </span>
                    <div className="flex items-center gap-2">
                      {(item.image_url || item.gurmukhi_text) && (
                        <button
                          type="button"
                          onClick={() => setActiveManuscript(item)}
                          className="font-bold text-[#C59B27] hover:underline"
                        >
                          Inspect Folio
                        </button>
                      )}
                      {item.source_url && (
                        <a
                          href={item.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-bold hover:underline"
                        >
                          Source <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </CmsMagneticCard>
              ))}
            </div>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
