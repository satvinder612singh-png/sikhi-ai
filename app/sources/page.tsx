"use client";

import React, { useState } from "react";
import Link from "next/link";
import Header from "@/components/header";
import { Footer } from "@/components/footer";
import { SIKHI_SOURCES } from "@/lib/deepseek";
import { CmsMagneticCard, CmsSection, CmsText } from "@/components/cms/editable-text";

const GURMUKHI_NUMERALS = ["੧", "੨", "੩", "੪", "੫", "੬", "੭", "੮"];

const INDEPENDENT_ARCHIVES = [
  {
    numeral: "੧",
    tag: "CLASSICAL GRANTHS & EXEGESIS",
    name: "Manglacharan",
    description:
      "Translations and scholarly commentary on classical Braj and Gurmukhi Sikh texts (such as Suraj Prakash, Panth Prakash, and Sarbloh Granth).",
    links: [
      { label: "Manglacharan.com ↗", url: "https://manglacharan.com" },
    ],
  },
  {
    numeral: "੨",
    tag: "SOVEREIGNTY & PHILOSOPHY",
    name: "Bunga Azadi",
    description:
      "Deep-dive discussions on Sikh sovereignty, philosophy, colonial history, and Panthic literature.",
    links: [
      {
        label: "Bunga Azadi YouTube ↗",
        url: "https://www.youtube.com/@BungaAzadi",
      },
      {
        label: "Bunga Azadi Instagram ↗",
        url: "https://www.instagram.com/bungaazadi/",
      },
    ],
  },
  {
    numeral: "੩",
    tag: "VERIFIED HISTORICAL ARCHIVES",
    name: "Never Forget 1984",
    description:
      "Verified historical archives documenting the June 1984 assault on Sri Harmandir Sahib, November 1984 pogroms, and Shaheed biographies.",
    links: [
      {
        label: "NeverForget84 (Wayback Archive) ↗",
        url: "https://web.archive.org/web/20160618115353/http://www.neverforget84.com/",
      },
      { label: "1984 Tribute ↗", url: "https://1984tribute.com/" },
      { label: "Ensaaf Documentation ↗", url: "https://ensaaf.org/" },
    ],
  },
  {
    numeral: "੪",
    tag: "KIRTAN, KATHA & POTHIS",
    name: "Gurmat Veechar",
    description:
      "Archive of Puratan Kirtan, classical Katha recordings, and downloadable Granth PDFs.",
    links: [
      {
        label: "GurmatVeechar.com ↗",
        url: "https://www.gurmatveechar.com",
      },
    ],
  },
];

export default function SourcesPage() {
  const [filter, setFilter] = useState("All");
  const categories = [
    "All",
    "Primary Scripture",
    "Canonical Exegesis",
    "Independent Scholarship",
    "Historical Text",
  ];

  const filtered =
    filter === "All"
      ? SIKHI_SOURCES
      : SIKHI_SOURCES.filter((s) => s.category === filter);

  return (
    <div
      style={{ backgroundColor: "transparent", color: "var(--text-primary)" }}
      className="min-h-screen flex flex-col"
    >
      <Header solid />

      <main className="flex-1 flex flex-col max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-16">
        <CmsSection sectionKey="sources.hero" label="Scriptural Sources Concordance" defaultOrder={0}>
        <section>
          <div className="flex items-center gap-3">
            <CmsText
              slotKey="sources.hero.eyebrow"
              label="Sources Hero Eyebrow"
              as="span"
              defaultText="Archival Concordance • Primary Works"
              className="text-xs font-semibold uppercase tracking-[0.25em] text-[#D97706]"
            />
            <span className="h-[1px] w-16 bg-[#C59B27]/50" />
          </div>
          <CmsText
            slotKey="sources.hero.title"
            label="Sources Hero Title"
            as="h1"
            defaultText="Scriptural & Historical Sources"
            className="text-4xl font-serif font-bold text-[#171917] mt-1"
          />
          <CmsText
            slotKey="sources.hero.description"
            label="Sources Hero Description"
            as="p"
            defaultText="Explore the primary Sikh scriptures, canonical Vaaran, and historical documents referenced across Learn Sikhi."
            className="text-[#4A554E] mt-2 max-w-2xl"
          />

          <div className="flex flex-wrap gap-2 mt-6 mb-8">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setFilter(cat)}
                style={filter === cat ? { color: "#14120F" } : undefined}
                className={`px-4 py-2 rounded-full text-xs transition ${
                  filter === cat
                    ? "bg-gradient-to-r from-[#C59B27] to-[#D97706] text-[#14120F] font-semibold"
                    : "bg-[var(--card-bg)] text-[var(--theme-text-primary)] border border-[var(--card-border)] font-semibold hover:border-[var(--accent-primary)]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filtered.map((src, idx) => (
              <div
                key={src.id}
                className="theme-card theme-card-hover border rounded-2xl p-6 transition duration-300 flex flex-col justify-between"
              >
                <div>
                  <div className="flex justify-between items-center text-xs text-[var(--accent-text)] mb-3">
                    <div className="flex items-center gap-2">
                      <span
                        lang="pa"
                        className="font-gurmukhi text-sm font-bold px-2.5 py-0.5 rounded bg-[var(--bg-tertiary)] text-[var(--accent-text)] border border-[var(--card-border)]"
                      >
                        {GURMUKHI_NUMERALS[idx] || "੧"}
                      </span>
                      <span className="px-2.5 py-0.5 rounded bg-[var(--bg-tertiary)] border border-[var(--card-border)] uppercase tracking-wider text-[11px] font-semibold">
                        {src.category}
                      </span>
                    </div>
                    <span className="text-[var(--theme-text-muted)] font-medium">{src.reference}</span>
                  </div>
                  <h2 className="text-xl font-serif font-bold text-[var(--theme-text-primary)]">
                    {src.title}
                  </h2>
                  {src.gurmukhi && (
                    <p lang="pa" className="font-gurmukhi text-[var(--accent-text)] text-base mt-2">
                      {src.gurmukhi}
                    </p>
                  )}
                  <p className="text-[var(--theme-text-muted)] text-sm mt-3 leading-relaxed">
                    {src.excerpt}
                  </p>
                </div>
                <div className="mt-5 pt-3 border-t border-[var(--card-border)] flex justify-between items-center text-xs text-[var(--theme-text-muted)]">
                  <span>{src.period}</span>
                  <Link
                    href={`/ask?q=${encodeURIComponent(
                      `Explore the teachings and historical context of ${src.title}`
                    )}`}
                    className="text-[var(--accent-text)] hover:underline font-semibold"
                  >
                    Ask Khoj AI about this source →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
        </CmsSection>

        {/* Want to Learn More? Explore Independent Sikhi Archives & Research */}
        <CmsSection sectionKey="sources.archives" label="Independent Archives & Research" defaultOrder={1}>
        <section className="pt-8 border-t border-[#C59B27]/30 space-y-8">
          <div className="max-w-3xl">
            <CmsText
              slotKey="sources.archives.eyebrow"
              label="Independent Archives Eyebrow"
              as="span"
              defaultText="Deep-Dive Resources • Independent Scholarship"
              className="text-xs font-bold uppercase tracking-[0.25em] text-[#C59B27]"
            />
            <CmsText
              slotKey="sources.archives.heading"
              label="Independent Archives Heading"
              as="h2"
              defaultText="Want to Learn More? Explore Independent Sikhi Archives & Research"
              className="text-3xl sm:text-4xl font-serif font-bold mt-1"
            />
            <CmsText
              slotKey="sources.archives.description"
              label="Independent Archives Description"
              as="p"
              defaultText="If you want to dive deeper into classical Sikh manuscripts, philosophy, and historical documentation, explore these respected resources:"
              className="text-sm sm:text-base text-[#4A554E] mt-2 leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {INDEPENDENT_ARCHIVES.map((item) => (
              <CmsMagneticCard
                as="article"
                key={item.name}
                className="theme-card theme-card-hover rounded-2xl border p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span
                      lang="pa"
                      className="h-8 w-8 rounded-lg bg-[var(--bg-tertiary)] border border-[var(--card-border)] font-gurmukhi text-sm font-bold text-[var(--accent-text)] flex items-center justify-center"
                    >
                      {item.numeral}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--accent-text)]">
                      {item.tag}
                    </span>
                  </div>
                  <h3 className="text-xl font-serif font-bold text-[var(--theme-text-primary)]">{item.name}</h3>
                  <p className="text-sm text-[var(--theme-text-muted)] leading-relaxed">
                    {item.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-[var(--card-border)] flex flex-wrap gap-2">
                  {item.links.map((lnk) => (
                    <a
                      key={lnk.url}
                      href={lnk.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-xl bg-[var(--bg-tertiary)] border border-[var(--card-border)] text-xs font-bold text-[var(--accent-text)] hover:border-[var(--accent-primary)] transition"
                    >
                      {lnk.label}
                    </a>
                  ))}
                </div>
              </CmsMagneticCard>
            ))}
          </div>
        </section>
        </CmsSection>
      </main>

      <Footer />
    </div>
  );
}
