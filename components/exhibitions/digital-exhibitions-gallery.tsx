"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  Calendar,
  Eye,
  Landmark,
  MapPin,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import dynamic from "next/dynamic";
import { CmsMagneticCard, CmsSection, CmsText } from "@/components/cms/editable-text";

const ManuscriptViewer = dynamic(
  () =>
    import("@/components/research/manuscript-viewer").then(
      (m) => m.ManuscriptViewer
    ),
  { ssr: false }
);
import { ModalPortal } from "@/components/ui/modal-portal";
import {
  HERITAGE_EXHIBITION_ITEMS,
  HERITAGE_EXHIBIT_CATEGORIES,
  type HeritageExhibitCategory,
  type HeritageExhibitRecord,
} from "@/lib/heritage-exhibitions";
import type { ResearchCollection } from "@/lib/research-studio";

function ExhibitImage({ src, alt }: { src?: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div
        style={{ backgroundColor: "var(--bg-tertiary)" }}
        className="w-full h-52 flex flex-col items-center justify-center p-4 text-center"
      >
        <span lang="pa" className="font-gurmukhi text-3xl font-bold text-[#C59B27]">
          ੴ
        </span>
        <span className="text-xs opacity-75 mt-1">{alt}</span>
      </div>
    );
  }
  return (
    <div className="w-full h-52 bg-black/25 overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
      />
    </div>
  );
}

export function DigitalExhibitionsGallery() {
  const [category, setCategory] = useState<HeritageExhibitCategory>("all");
  const [queryText, setQueryText] = useState("");
  const [activeExhibit, setActiveExhibit] = useState<HeritageExhibitRecord | null>(
    null
  );
  const [publicCollections, setPublicCollections] = useState<ResearchCollection[]>([]);

  useEffect(() => {
    let active = true;
    void fetch("/api/research/collections?limit=8", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.collections)) {
          setPublicCollections(data.collections as ResearchCollection[]);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!activeExhibit) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveExhibit(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeExhibit]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return HERITAGE_EXHIBITION_ITEMS.filter((ex) => {
      if (category !== "all" && ex.category !== category) return false;
      if (q) {
        const hay = `${ex.item.title} ${ex.item.summary} ${ex.dateLabel} ${ex.provenancePlace} ${ex.item.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [category, queryText]);

  return (
    <div
      style={{
        backgroundColor: "transparent",
        color: "var(--text-primary)",
      }}
      className="min-h-screen flex flex-col"
    >
      <Header solid />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
        <CmsSection sectionKey="exhibitions.hero" label="Digital Heritage Exhibitions Hero" defaultOrder={0}>
          <div
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-3xl border p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
          >
            <div className="space-y-2 max-w-3xl">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#C59B27]">
                <Landmark className="h-3.5 w-3.5" />
                <CmsText
                  slotKey="exhibitions.hero.eyebrow"
                  label="Exhibitions Eyebrow"
                  as="span"
                  defaultText="Digital Heritage Museum • Open-Access Curated Collections"
                />
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight">
                <CmsText
                  slotKey="exhibitions.hero.title"
                  label="Exhibitions Title"
                  as="span"
                  defaultText="Sikh Digital Heritage Exhibitions"
                />
              </h1>
              <p
                style={{ color: "var(--theme-text-muted)" }}
                className="text-sm sm:text-base leading-relaxed"
              >
                <CmsText
                  slotKey="exhibitions.hero.subtitle"
                  label="Exhibitions Subtitle"
                  as="span"
                  defaultText="Inspect Puratan manuscripts, paintings, historical photography, classical Tanti Saaj instruments, sacred architecture, and literature with verified dates, copyright status, and citations."
                />
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Link
                href="/research"
                style={{
                  backgroundColor: "var(--accent-primary)",
                  color: "var(--cta-text)",
                }}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
              >
                Curate Exhibition Collection <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/history"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold hover:border-[#C59B27]"
              >
                Interactive Timeline
              </Link>
            </div>
          </div>
        </CmsSection>

        {/* Category Filter Pills & Search */}
        <div
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
          className="rounded-2xl border p-4 space-y-3"
        >
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Exhibition categories">
            {HERITAGE_EXHIBIT_CATEGORIES.map((c) => {
              const active = category === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(c.id)}
                  style={
                    active
                      ? {
                          backgroundColor: "var(--accent-primary)",
                          color: "var(--cta-text)",
                          borderColor: "transparent",
                        }
                      : {
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }
                  }
                  className="rounded-xl border px-3.5 py-2 text-xs font-bold transition"
                >
                  {c.label}
                </button>
              );
            })}
          </div>
          <div className="relative max-w-md">
            <Search className="h-3.5 w-3.5 absolute left-3 top-3 opacity-60" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search manuscripts, paintings, instruments, provenance…"
              aria-label="Search heritage exhibits"
              className="w-full rounded-xl border pl-8 pr-3 py-2 text-xs sm:text-sm bg-transparent"
              style={{ borderColor: "var(--border-subtle)" }}
            />
          </div>
        </div>

        {/* Curated Exhibition Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((ex) => (
            <CmsMagneticCard
              key={ex.id}
              className="group rounded-2xl border overflow-hidden flex flex-col justify-between"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div>
                <ExhibitImage src={ex.item.image_url} alt={ex.item.title} />
                <div className="p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                    <span className="rounded-full border border-[#C59B27]/45 bg-[#C59B27]/12 px-2.5 py-0.5 font-extrabold uppercase tracking-wider text-[#C59B27]">
                      {ex.item.folder}
                    </span>
                    <span className="inline-flex items-center gap-1 opacity-75 font-semibold">
                      <Calendar className="h-3 w-3" />
                      {ex.dateLabel}
                    </span>
                  </div>

                  <h2 className="font-serif text-lg font-bold leading-snug">
                    {ex.item.title}
                  </h2>

                  <p
                    style={{ color: "var(--theme-text-muted)" }}
                    className="text-xs leading-relaxed line-clamp-3"
                  >
                    {ex.item.summary}
                  </p>

                  <div className="text-[11px] space-y-1 opacity-85 pt-1">
                    <div className="flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-[#C59B27] shrink-0" />
                      <span className="truncate">{ex.provenancePlace}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <ShieldCheck className="h-3 w-3 text-emerald-500 shrink-0" />
                      <span className="truncate">{ex.item.copyright_status}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div
                style={{ borderColor: "var(--border-subtle)" }}
                className="border-t px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <span className="opacity-70 truncate max-w-[140px]">
                  {ex.item.source_attribution}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Link
                    href={`/digitisation?folio=${ex.id}`}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-semibold hover:border-[#C59B27]"
                  >
                    Transcribe
                  </Link>
                  <button
                    type="button"
                    onClick={() => setActiveExhibit(ex)}
                    style={{
                      backgroundColor: "var(--accent-primary)",
                      color: "var(--cta-text)",
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-bold shrink-0"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Inspect Folio
                  </button>
                </div>
              </div>
            </CmsMagneticCard>
          ))}
        </div>

        {/* Public Research Studio Collections Integrated as Exhibitions */}
        {publicCollections.length > 0 && (
          <section className="space-y-4 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-2xl font-bold flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-[#C59B27]" />
                Public Scholar &amp; Community Exhibitions
              </h2>
              <Link
                href="/research"
                className="text-xs font-bold text-[#C59B27] hover:underline"
              >
                Explore All in Research Studio →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {publicCollections.map((col) => (
                <Link
                  key={col.id}
                  href={`/research/collections/${encodeURIComponent(col.slug)}`}
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="rounded-2xl border p-4 flex flex-col justify-between gap-2 hover:border-[#C59B27] transition"
                >
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#C59B27]">
                      Public Exhibition · {col.item_count} Items
                    </span>
                    <h3 className="font-serif text-base font-bold line-clamp-2">
                      {col.title}
                    </h3>
                    <p
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-xs line-clamp-2"
                    >
                      {col.description || `Curated by ${col.owner_name}`}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#C59B27]">
                    Enter Exhibition <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      <Footer />

      {/* Manuscript Viewer Modal */}
      {activeExhibit && (
        <ModalPortal lockScroll>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activeExhibit.item.title}
            onClick={(e) => {
              if (e.target === e.currentTarget) setActiveExhibit(null);
            }}
            className="fixed inset-0 z-[210] bg-black/80 backdrop-blur-sm overflow-y-auto p-4 sm:p-6 flex items-start justify-center"
          >
            <div
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
              className="w-full max-w-5xl rounded-2xl border p-5 sm:p-6 space-y-4 my-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#C59B27]">
                    {activeExhibit.item.folder} · {activeExhibit.dateLabel}
                  </span>
                  <h2 className="font-serif text-2xl font-bold mt-0.5">
                    {activeExhibit.item.title}
                  </h2>
                  <p className="text-xs opacity-75">
                    {activeExhibit.provenancePlace} • {activeExhibit.item.copyright_status} •{" "}
                    {activeExhibit.item.source_attribution}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveExhibit(null)}
                  aria-label="Close folio viewer"
                  style={{ borderColor: "var(--border-subtle)" }}
                  className="rounded-xl border p-2 hover:border-[#C59B27]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <ManuscriptViewer item={activeExhibit.item} />
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
