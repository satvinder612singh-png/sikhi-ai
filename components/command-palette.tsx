"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Hash,
  Loader2,
  Music2,
  Search,
  Users,
  X,
} from "lucide-react";
import { collection, getDocs, limit, orderBy, query } from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase/client";
import { ModalPortal } from "@/components/ui/modal-portal";
import { useSangatSocial } from "@/components/social/sangat-social-provider";
import { SGGS_31_RAAGS } from "@/lib/raags-data";
import { VICHAAR_CHANNELS } from "@/lib/sangat-lounge";
import {
  STARTER_SAMAGAM_FLYERS,
  formatEventDateLabel,
  type SamagamFlyerRecord,
} from "@/lib/samagam-flyers";
import { STARTER_SIKHSTACKS_ARTICLES } from "@/lib/starter-community-content";
import type { ArticleRecord } from "@/lib/articles-store";
import type { PublicSangatMember } from "@/app/api/profiles/route";

type SearchFilterTab =
  | "all"
  | "articles"
  | "kirtan"
  | "samagams"
  | "sangat"
  | "lounge";

interface SearchResultItem {
  id: string;
  kind: Exclude<SearchFilterTab, "all">;
  title: string;
  subtitle: string;
  searchHaystack: string;
  href?: string;
  member?: PublicSangatMember;
}

interface CachedPaletteData {
  articles: ArticleRecord[];
  kirtanTracks: { id: string; title: string; ragi: string }[];
  flyers: SamagamFlyerRecord[];
  members: PublicSangatMember[];
  fetchedAt: number;
}

let cachedPaletteStore: CachedPaletteData | null = null;

export function CommandPalette({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const { openProfileCard } = useSangatSocial();

  const [queryText, setQueryText] = useState("");
  const [activeTab, setActiveTab] = useState<SearchFilterTab>("all");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<CachedPaletteData>(() => ({
    articles: cachedPaletteStore?.articles || STARTER_SIKHSTACKS_ARTICLES,
    kirtanTracks: cachedPaletteStore?.kirtanTracks || [],
    flyers: cachedPaletteStore?.flyers || STARTER_SAMAGAM_FLYERS,
    members: cachedPaletteStore?.members || [],
    fetchedAt: cachedPaletteStore?.fetchedAt || 0,
  }));

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQueryText("");
    setSelectedIndex(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 30);

    const stale = !cachedPaletteStore || Date.now() - cachedPaletteStore.fetchedAt > 60_000;
    if (!stale) {
      setData(cachedPaletteStore!);
      return () => window.clearTimeout(t);
    }

    const controller = new AbortController();
    const abortTimeout = window.setTimeout(() => controller.abort(), 5000);
    let active = true;
    setLoading(true);

    const fetchFlyers = async (): Promise<SamagamFlyerRecord[]> => {
      const db = getFirebaseDb();
      if (!db) return STARTER_SAMAGAM_FLYERS;
      try {
        const snap = await getDocs(
          query(
            collection(db, "samagam_flyers"),
            orderBy("created_at", "desc"),
            limit(30)
          )
        );
        const live: SamagamFlyerRecord[] = snap.docs.map((d) => {
          const x = d.data() as Record<string, unknown>;
          return {
            id: String(x.id || d.id),
            title: String(x.title || "Samagam Program"),
            venue: String(x.venue || ""),
            event_date: String(x.event_date || ""),
            event_time: String(x.event_time || ""),
            country: String(x.country || ""),
            city: String(x.city || ""),
            category: String(x.category || "Kirtan Samagam"),
            organizer_name: String(x.organizer_name || ""),
            tags: Array.isArray(x.tags) ? x.tags.map(String) : [],
            image_url: String(x.image_url || "/images/puratan-darbar.jpg"),
            storage_path: null,
            created_by_uid: String(x.created_by_uid || ""),
            created_by_name: String(x.created_by_name || ""),
            is_verified_organizer: Boolean(x.is_verified_organizer),
            notes: String(x.notes || ""),
            created_at: new Date().toISOString(),
            isCuratedSample: false,
          };
        });
        const seen = new Set(live.map((f) => f.id));
        return [
          ...live,
          ...STARTER_SAMAGAM_FLYERS.filter((s) => !seen.has(s.id)),
        ];
      } catch {
        return STARTER_SAMAGAM_FLYERS;
      }
    };

    void Promise.all([
      fetch("/api/articles", { signal: controller.signal, cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/kirtan-list", { signal: controller.signal, cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/profiles?directory=true", {
        signal: controller.signal,
        cache: "no-store",
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetchFlyers(),
    ])
      .then(([articlesRes, kirtanRes, membersRes, flyersList]) => {
        if (!active) return;
        const dbArticles =
          articlesRes?.ok && Array.isArray(articlesRes.articles)
            ? (articlesRes.articles as ArticleRecord[])
            : [];
        const seenArt = new Set(dbArticles.map((a) => a.id));
        const mergedArticles = [
          ...dbArticles,
          ...STARTER_SIKHSTACKS_ARTICLES.filter((s) => !seenArt.has(s.id)),
        ];

        const tracks =
          kirtanRes?.ok && Array.isArray(kirtanRes.tracks)
            ? (kirtanRes.tracks as { id: string; title: string; ragi: string }[])
            : [];

        const membersList =
          membersRes?.ok && Array.isArray(membersRes.members)
            ? (membersRes.members as PublicSangatMember[])
            : [];

        const nextData: CachedPaletteData = {
          articles: mergedArticles,
          kirtanTracks: tracks,
          flyers: flyersList,
          members: membersList,
          fetchedAt: Date.now(),
        };
        cachedPaletteStore = nextData;
        setData(nextData);
      })
      .finally(() => {
        window.clearTimeout(abortTimeout);
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(t);
    };
  }, [isOpen]);

  const allItems = useMemo<SearchResultItem[]>(() => {
    const items: SearchResultItem[] = [];

    for (const art of data.articles) {
      const href = art.id.startsWith("starter-")
        ? "/"
        : `/articles/${encodeURIComponent(art.slug || art.id)}`;
      items.push({
        id: `art-${art.id}`,
        kind: "articles",
        title: art.title,
        subtitle: `${art.category} · ${art.author_name}`,
        searchHaystack: `${art.title} ${art.summary_short} ${art.author_name} ${art.category} ${(art.tags || []).join(" ")}`.toLowerCase(),
        href,
      });
    }

    for (const track of data.kirtanTracks) {
      items.push({
        id: `track-${track.id}`,
        kind: "kirtan",
        title: track.title,
        subtitle: `Kirtan Recording · ${track.ragi}`,
        searchHaystack: `${track.title} ${track.ragi} kirtan recording`.toLowerCase(),
        href: "/granths",
      });
    }

    for (const raag of SGGS_31_RAAGS) {
      items.push({
        id: `raag-${raag.order}`,
        kind: "kirtan",
        title: `Raag ${raag.name} (${raag.gurmukhi})`,
        subtitle: `Ang ${raag.angRange} · ${raag.pehar} (${raag.timeWindow}) · ${raag.ras}`,
        searchHaystack: `raag ${raag.name} ${raag.gurmukhi} ${raag.pehar} ${raag.ras} ${raag.gurus}`.toLowerCase(),
        href: "/granths",
      });
    }

    for (const flyer of data.flyers) {
      items.push({
        id: `flyer-${flyer.id}`,
        kind: "samagams",
        title: flyer.title,
        subtitle: `${formatEventDateLabel(flyer.event_date)} · ${flyer.venue}, ${flyer.city}, ${flyer.country}`,
        searchHaystack: `${flyer.title} ${flyer.venue} ${flyer.city} ${flyer.country} ${flyer.category} ${flyer.organizer_name} ${(flyer.tags || []).join(" ")}`.toLowerCase(),
        href: `/news?flyer=${encodeURIComponent(flyer.id)}`,
      });
    }

    for (const member of data.members) {
      items.push({
        id: `member-${member.uid}`,
        kind: "sangat",
        title: member.display_name,
        subtitle: `@${member.username} · ${member.role_badge}`,
        searchHaystack: `${member.display_name} ${member.username} ${member.role_badge} ${member.bio} ${member.interests.join(" ")}`.toLowerCase(),
        member,
      });
    }

    for (const ch of VICHAAR_CHANNELS) {
      items.push({
        id: `lounge-${ch.id}`,
        kind: "lounge",
        title: `#${ch.label}`,
        subtitle: `${ch.title} — ${ch.description}`,
        searchHaystack: `#${ch.label} ${ch.title} ${ch.description} lounge vichaar`.toLowerCase(),
        href: `/?tab=lounge&channel=${encodeURIComponent(ch.id)}`,
      });
    }

    return items;
  }, [data]);

  const results = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const byTab =
      activeTab === "all"
        ? allItems
        : allItems.filter((item) => item.kind === activeTab);

    if (!q) {
      // Curated balanced mix on empty search
      if (activeTab === "all") {
        const picks: SearchResultItem[] = [];
        for (const kind of [
          "articles",
          "lounge",
          "samagams",
          "sangat",
          "kirtan",
        ] as const) {
          picks.push(...byTab.filter((i) => i.kind === kind).slice(0, 3));
        }
        return picks;
      }
      return byTab.slice(0, 14);
    }

    const terms = q.split(/\s+/).filter(Boolean);
    return byTab
      .filter((item) => terms.every((t) => item.searchHaystack.includes(t)))
      .slice(0, 24);
  }, [allItems, activeTab, queryText]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [queryText, activeTab]);

  const activateItem = (item: SearchResultItem) => {
    onClose();
    if (item.member) {
      const m = item.member;
      openProfileCard({
        uid: m.uid,
        displayName: m.display_name,
        handle: m.username,
        bio: m.bio,
        roleBadge: m.role_badge,
        avatarPreset: m.avatar_preset,
        customAvatarUrl: m.avatar_url,
        accentColor: m.accent_color,
        interests: m.interests,
      });
      return;
    }
    if (item.href) {
      router.push(item.href);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          results.length === 0 ? 0 : (prev + 1) % results.length
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          results.length === 0
            ? 0
            : (prev - 1 + results.length) % results.length
        );
      } else if (e.key === "Enter" && results[selectedIndex]) {
        e.preventDefault();
        activateItem(results[selectedIndex]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const renderIcon = (kind: SearchResultItem["kind"]) => {
    if (kind === "articles") return <BookOpen className="h-4 w-4 text-[#C59B27]" />;
    if (kind === "kirtan") return <Music2 className="h-4 w-4 text-emerald-400" />;
    if (kind === "samagams") return <Calendar className="h-4 w-4 text-sky-400" />;
    if (kind === "sangat") return <Users className="h-4 w-4 text-purple-400" />;
    return <Hash className="h-4 w-4 text-amber-400" />;
  };

  return (
    <ModalPortal lockScroll={isOpen}>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="command-palette-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Universal LearnSikhi Search"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.08 : 0.16 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) onClose();
            }}
            className="fixed inset-0 z-[110] h-[100dvh] w-full flex items-stretch md:items-start justify-center bg-black/75 p-0 md:p-4 md:pt-[10vh] backdrop-blur-md"
          >
            <motion.div
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: -12, scale: 0.98 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: -8, scale: 0.98 }
              }
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              style={{
                backgroundColor: "var(--card-bg)",
                borderColor: "var(--brand-pill-border, var(--card-border))",
                color: "var(--theme-text-primary)",
              }}
              className="w-full h-[100dvh] md:h-auto md:max-h-[80vh] md:max-w-2xl overflow-hidden rounded-none md:rounded-2xl border-0 md:border shadow-2xl flex flex-col pb-[env(safe-area-inset-bottom)]"
            >
              {/* Search Bar */}
              <div
                style={{ borderColor: "var(--card-border)" }}
                className="flex items-center gap-3 border-b px-4 py-3 shrink-0"
              >
                <Search className="h-4 w-4 text-[#C59B27] shrink-0" />
                <input
                  ref={inputRef}
                  type="text"
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  placeholder="Search articles, Raags & Kirtan, Samagams, or Sangat…"
                  style={{ color: "var(--theme-text-primary)" }}
                  className="w-full min-w-0 bg-transparent text-sm sm:text-base focus:outline-none border-0"
                />
                {loading && (
                  <Loader2 className="h-4 w-4 animate-spin text-[#C59B27] shrink-0" />
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close search"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--card-border)",
                  }}
                  className="inline-flex h-11 w-11 md:h-8 md:w-8 shrink-0 items-center justify-center rounded-lg border hover:border-[#C59B27]"
                >
                  <X className="h-4 w-4 md:h-3.5 md:w-3.5" />
                </button>
              </div>

              {/* Category Filter Pills (horizontal scroll on mobile) */}
              <div
                style={{
                  borderColor: "var(--card-border)",
                  backgroundColor: "var(--bg-tertiary)",
                }}
                className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-1.5 border-b px-4 py-2 shrink-0"
              >
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "articles", label: "Articles" },
                    { id: "kirtan", label: "Kirtan & Raags" },
                    { id: "samagams", label: "Samagams" },
                    { id: "sangat", label: "Sangat" },
                    { id: "lounge", label: "Lounge" },
                  ] as { id: SearchFilterTab; label: string }[]
                ).map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      style={
                        active
                          ? {
                              backgroundColor: "var(--accent-primary)",
                              color: "var(--cta-text)",
                              borderColor: "transparent",
                            }
                          : {
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--card-border)",
                              color: "var(--theme-text-muted)",
                            }
                      }
                      className="shrink-0 min-h-[38px] sm:min-h-0 rounded-full border px-3 py-1 text-[11px] font-bold transition-colors hover:text-[var(--theme-text-primary)]"
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Results */}
              <div className="flex-1 md:max-h-[55vh] overflow-y-auto overscroll-contain p-2.5 sm:p-2 space-y-1">
              {results.length === 0 ? (
                <div className="py-10 text-center space-y-1.5">
                  <p className="text-sm font-semibold">No matching results</p>
                  <p
                    style={{ color: "var(--theme-text-muted)" }}
                    className="text-xs"
                  >
                    Try searching for Japji Sahib, Asa, Southall, or a Sangat member name.
                  </p>
                </div>
              ) : (
                results.map((item, idx) => {
                  const selected = idx === selectedIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => activateItem(item)}
                      style={
                        selected
                          ? {
                              backgroundColor: "var(--card-hover)",
                              borderColor: "var(--accent-primary)",
                            }
                          : {
                              backgroundColor: "transparent",
                              borderColor: "transparent",
                            }
                      }
                      className="w-full flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          style={{
                            backgroundColor: "var(--bg-tertiary)",
                            borderColor: "var(--card-border)",
                          }}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
                        >
                          {renderIcon(item.kind)}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">
                            {item.title}
                          </p>
                          <p
                            style={{ color: "var(--theme-text-muted)" }}
                            className="text-xs truncate"
                          >
                            {item.subtitle}
                          </p>
                        </div>
                      </div>
                      <ArrowRight
                        style={{ color: "var(--theme-text-muted)" }}
                        className="h-3.5 w-3.5 shrink-0"
                      />
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer Shortcuts */}
            <div
              style={{
                borderColor: "var(--card-border)",
                backgroundColor: "var(--bg-tertiary)",
                color: "var(--theme-text-muted)",
              }}
              className="flex items-center justify-between border-t px-4 py-2 text-[11px]"
            >
              <span>↑↓ navigate · ↵ open · Esc close</span>
              <span className="font-semibold text-[#C59B27]">Ctrl + K</span>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}
