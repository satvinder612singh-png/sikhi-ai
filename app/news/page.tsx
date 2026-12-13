"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { MotionConfig, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Compass,
  Globe2,
  Newspaper,
  Sparkles,
} from "lucide-react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { CURATED_SIKHI_NEWS_ITEMS } from "@/lib/samagam-flyers";
import { getNanakshahiDate } from "@/lib/sikhi-foundations-data";
import { FUTURISTIC_EASE } from "@/lib/motion-presets";
import type { SikhiNewsItem } from "@/app/api/sikhi-news/route";
import { CmsSection, CmsText } from "@/components/cms/editable-text";

const SikhNewsBriefingDeck = dynamic(
  () =>
    import("@/components/news/sikh-news-briefing-deck").then(
      (m) => m.SikhNewsBriefingDeck
    ),
  {
    ssr: false,
    loading: () => (
      <div
        style={{
          backgroundColor: "var(--card-bg)",
          borderColor: "var(--card-border)",
        }}
        className="h-80 rounded-3xl border animate-pulse"
      />
    ),
  }
);

// The flyer board is large (gallery, editor, uploads), so it loads after the
// rest of the page instead of delaying the first view.
const SamagamFlyerBoard = dynamic(
  () => import("@/components/news/samagam-flyer-board").then((m) => m.SamagamFlyerBoard),
  {
    loading: () => (
      <p className="py-10 text-center text-sm" style={{ color: "var(--theme-text-muted)" }}>
        Loading events…
      </p>
    ),
  }
);

const ExploreActivitiesStrip = dynamic(
  () =>
    import("@/components/news/explore-activities-strip").then(
      (m) => m.ExploreActivitiesStrip
    ),
  {
    ssr: false,
    loading: () => (
      <div
        style={{
          backgroundColor: "var(--card-bg)",
          borderColor: "var(--card-border)",
        }}
        className="h-64 rounded-3xl border animate-pulse"
      />
    ),
  }
);

export default function ExploreNewsPage() {
  const prefersReducedMotion = useReducedMotion();
  const [liveNews, setLiveNews] = useState<SikhiNewsItem[]>([]);
  const [newsUpdatedAt, setNewsUpdatedAt] = useState<string | null>(null);
  const [newsLoading, setNewsLoading] = useState(true);

  const [nsToday, setNsToday] = useState<ReturnType<typeof getNanakshahiDate> | null>(null);

  useEffect(() => {
    setNsToday(getNanakshahiDate(new Date()));
  }, []);

  const loadNews = useCallback(async () => {
    setNewsLoading(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    try {
      const res = await fetch("/api/sikhi-news", {
        cache: "no-store",
        signal: controller.signal,
      });
      const json = await res.json().catch(() => null);
      if (json?.ok && Array.isArray(json.items)) {
        setLiveNews(json.items as SikhiNewsItem[]);
      }
      if (typeof json?.updatedAt === "string") {
        setNewsUpdatedAt(json.updatedAt);
      }
    } catch {
      // Fallback curated news items remain seamlessly populated
    } finally {
      window.clearTimeout(timer);
      setNewsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNews();
  }, [loadNews]);

  const combinedNews = useMemo(() => {
    if (liveNews.length === 0) return CURATED_SIKHI_NEWS_ITEMS;
    const seen = new Set(liveNews.map((n) => n.id));
    return [
      ...liveNews,
      ...CURATED_SIKHI_NEWS_ITEMS.filter((c) => !seen.has(c.id)),
    ];
  }, [liveNews]);

  return (
    <MotionConfig reducedMotion="user">
      <div
        style={{
          backgroundColor: "transparent",
          color: "var(--text-primary)",
        }}
        className="min-h-screen flex flex-col relative overflow-x-clip"
      >
        <Header solid />

        <main className="relative z-10 flex-1 flex flex-col w-full min-w-0 max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-14 pb-28 space-y-10 sm:space-y-12">
          {/* ================================================================
              1. GLOBAL SIKH HUB HERO
          ================================================================ */}
          <CmsSection sectionKey="news.hero" label="News & Samagams Hero" defaultOrder={0}>
          <motion.section
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 10, scale: 0.994 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.24, ease: FUTURISTIC_EASE }}
            style={{
              backgroundColor: "var(--card-bg)",
              borderColor: "var(--card-border)",
            }}
            className="relative overflow-hidden rounded-3xl border p-5 sm:p-10 shadow-sm space-y-6 min-w-0 max-w-full"
          >
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 min-w-0">
              <div className="space-y-3 max-w-3xl min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    style={{ color: "var(--accent-text, var(--accent-primary))" }}
                    className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.2em]"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <CmsText
                      slotKey="news.hero.eyebrow"
                      label="Explore & News Eyebrow"
                      as="span"
                      defaultText="Explore & Global Sikh Hub"
                    />
                  </span>
                  {nsToday && (
                    <span
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--card-border)",
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold"
                    >
                      <CalendarDays className="h-3 w-3 text-gold" />
                      <span lang="pa" className="font-gurmukhi text-gold">
                        {nsToday.month.gurmukhi}
                      </span>
                      <span>
                        {nsToday.day}, NS {nsToday.nsYear}
                      </span>
                    </span>
                  )}
                </div>

                <CmsText
                  slotKey="news.hero.title"
                  label="Explore & News Hero Title"
                  as="h1"
                  defaultText="Global Samagams, Panthic News & Interactive Learning"
                  className="font-serif text-3xl sm:text-5xl font-bold tracking-tight"
                />
                <CmsText
                  slotKey="news.hero.subtitle"
                  label="Explore & News Hero Subtitle"
                  as="p"
                  defaultText="Discover Kirtan Samagams, Youth Camps, Rainsabais, and Nagar Kirtans across every continent, browse curated Sikhi dispatches, and track upcoming Gurpurab dates & historical milestones."
                  style={{ color: "var(--theme-text-muted)" }}
                  className="text-sm sm:text-base leading-relaxed"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <a
                  href="#samagam-board"
                  style={{
                    background:
                      "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                    color: "var(--cta-text)",
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold shadow-sm hover:brightness-105 transition"
                >
                  <Globe2 className="h-4 w-4" />
                  <CmsText
                    slotKey="news.cta.samagams"
                    label="News Samagams CTA"
                    as="span"
                    defaultText="Samagam Flyers"
                  />
                </a>
                <a
                  href="#global-news"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--card-border)",
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-semibold hover:border-gold transition"
                >
                  <Newspaper className="h-4 w-4 text-gold" />
                  <CmsText
                    slotKey="news.cta.global"
                    label="News Global CTA"
                    as="span"
                    defaultText="Global News"
                  />
                </a>
                <Link
                  href="/foundations"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--card-border)",
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-semibold hover:border-gold transition"
                >
                  <BookOpen className="h-4 w-4 text-gold" />
                  <CmsText
                    slotKey="news.cta.foundations"
                    label="News Foundations CTA"
                    as="span"
                    defaultText="Foundations"
                  />
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </motion.section>
          </CmsSection>

          <CmsSection sectionKey="news.content" label="Samagams, News & Timeline" defaultOrder={1} className="space-y-10 sm:space-y-12">
          {/* ================================================================
              2. GLOBAL SAMAGAM & PROGRAMS FLYER BOARD
          ================================================================ */}
          <div id="samagam-board" className="scroll-mt-24">
            <Suspense
              fallback={
                <div
                  style={{
                    backgroundColor: "var(--card-bg)",
                    borderColor: "var(--card-border)",
                  }}
                  className="h-96 rounded-3xl border animate-pulse"
                />
              }
            >
              <SamagamFlyerBoard />
            </Suspense>
          </div>

          {/* ================================================================
              3. LIVE & CURATED GLOBAL SIKHI NEWS DECK
          ================================================================ */}
          <section id="global-news" className="scroll-mt-24 space-y-5">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-gold">
                <Sparkles className="h-3.5 w-3.5" />
                Curated Panthic Briefing
              </span>
              <h2 className="font-serif text-2xl sm:text-4xl font-bold tracking-tight">
                Global Sikhi News &amp; Community Dispatches
              </h2>
            </div>

            <SikhNewsBriefingDeck
              items={combinedNews}
              loading={newsLoading && combinedNews.length === 0}
              updatedAt={newsUpdatedAt}
              surface="theme"
              onRefresh={() => void loadNews()}
            />
          </section>

          {/* ================================================================
              4. INTERACTIVE GURPURAB COUNTDOWNS & TIMELINE HIGHLIGHTS
          ================================================================ */}
          <div id="sikhi-activities" className="scroll-mt-24">
            <ExploreActivitiesStrip />
          </div>
          </CmsSection>
        </main>

        <Footer />
      </div>
    </MotionConfig>
  );
}
