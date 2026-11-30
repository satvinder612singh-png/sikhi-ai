"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Compass,
  Globe2,
  MapPin,
  Newspaper,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { collection, getDocs, limit, orderBy, query } from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase/client";
import {
  useCmsSiteState,
  useAdminEditMode,
} from "@/components/editable-heritage-image";
import { useVerifiedLiveEdit } from "@/components/inline-cms-editor";
import { useKirtanAudio } from "@/components/kirtan-audio-context";
import {
  FIVE_KS,
  GURUS,
  PANJ_PYARE,
  SAHIBZAADE,
  SHAHEEDS,
} from "@/lib/sikhi-foundations-data";
import {
  CURATED_SIKHI_NEWS_ITEMS,
  formatEventDateLabel,
  normalizeFlyerTimestamp,
  STARTER_SAMAGAM_FLYERS,
  type SamagamFlyerRecord,
} from "@/lib/samagam-flyers";
import { DAILY_GURBANI_WORDS } from "@/lib/starter-community-content";
import type { SikhiNewsItem } from "@/app/api/sikhi-news/route";

export const OPEN_EXPLORER_EVENT = "learnsikhi-open-explorer";
const PENDING_ANCHOR_KEY = "learnsikhi_pending_explorer_anchor_v1";
const LIVE_FETCH_TIMEOUT_MS = 4000;

interface DirectoryTopicItem {
  id: string;
  anchorId: string;
  title: string;
  subtitle?: string;
}

interface DirectoryPageGroup {
  key: string;
  label: string;
  href: string;
  matchPaths: string[];
  badge: string;
  topics: DirectoryTopicItem[];
}

const QUICK_NAV_LINKS: { href: string; label: string; badge: string }[] = [
  { href: "/", label: "SikhStacks & Hub", badge: "Home" },
  { href: "/foundations", label: "Foundations of Sikhi", badge: "101" },
  { href: "/granths", label: "Granths & Kirtan", badge: "Bani" },
  { href: "/matriarchs", label: "Sikh Women", badge: "Itihaas" },
  { href: "/games", label: "Sikhi Games", badge: "Play" },
  { href: "/news", label: "Explore & Samagams", badge: "Global" },
  { href: "/profile", label: "My Profile & Inbox", badge: "Sangat" },
];

const STATIC_SANGAT_TOPICS: DirectoryTopicItem[] = [];

const STATIC_GRANTH_TOPICS: DirectoryTopicItem[] = [
  {
    id: "sggs-darpan",
    anchorId: "topic-sggs-darpan",
    title: "Sri Guru Granth Sahib Ji Darpan (Prof. Sahib Singh)",
    subtitle: "Viakhia & Grammar",
  },
  {
    id: "panth-prakash",
    anchorId: "topic-panth-prakash",
    title: "Sri Gur Panth Prakash (Rattan Singh Bhangu)",
    subtitle: "Khalsa History (1841)",
  },
  {
    id: "suraj-prakash",
    anchorId: "topic-suraj-prakash",
    title: "Sri Gur Pratap Suraj Granth (Kavi Santokh Singh)",
    subtitle: "Classical Itihaas",
  },
  {
    id: "puratan-sggs-manuscript",
    anchorId: "topic-puratan-sggs-manuscript",
    title: "Puratan Sri Guru Granth Sahib Ji Manuscript (Larivaar)",
    subtitle: "Scribal Heritage",
  },
  {
    id: "pracheen-reet-ratnavli",
    anchorId: "topic-pracheen-reet-ratnavli",
    title: "Gurbani Sangeet Pracheen Reet Ratnavli",
    subtitle: "Puratan Raag Notation",
  },
  {
    id: "khalsa-dharam-shastar",
    anchorId: "topic-khalsa-dharam-shastar",
    title: "Khalsa Dharam Shastar (Puratan Sanskars)",
    subtitle: "Rehit & Sanskar",
  },
];

const STATIC_MATRIARCH_TOPICS: DirectoryTopicItem[] = [
  { id: "bebe-nanaki", anchorId: "topic-bebe-nanaki", title: "Bebe Nanaki Ji", subtitle: "First Disciple" },
  { id: "mata-khivi", anchorId: "topic-mata-khivi", title: "Mata Khivi Ji", subtitle: "Architect of Langar" },
  { id: "mata-gujri", anchorId: "topic-mata-gujri", title: "Mata Gujri Ji", subtitle: "Martyr of Thanda Burj" },
  { id: "mai-bhago", anchorId: "topic-mai-bhago", title: "Mai Bhago Ji (Mata Bhag Kaur)", subtitle: "Commander at Muktsar" },
  { id: "bibi-sharan-kaur", anchorId: "topic-bibi-sharan-kaur", title: "Bibi Sharan Kaur Pabla", subtitle: "Martyr of Chamkaur" },
  { id: "bibi-harsharan-rup-amro", anchorId: "topic-bibi-harsharan-rup-amro", title: "Bibi Amro Ji, Bibi Rup Kaur & Bibi Harsharan Kaur", subtitle: "Preservers of Bani" },
  { id: "mata-sahib-kaur", anchorId: "topic-mata-sahib-kaur", title: "Mata Sahib Kaur Ji & Mata Sundari Ji", subtitle: "Mothers of the Khalsa" },
  { id: "bibi-dalair-kaur", anchorId: "topic-bibi-dalair-kaur", title: "Bibi Dalair Kaur Ji", subtitle: "Sikh Garrison Commander" },
  { id: "rani-sada-kaur", anchorId: "topic-rani-sada-kaur", title: "Sardarni Sada Kaur", subtitle: "Kanhaiya Misl Chief" },
  { id: "bibi-rajinder-kaur", anchorId: "topic-bibi-rajinder-kaur", title: "Bibi Rajinder Kaur of Patiala", subtitle: "Stateswoman & Defender" },
  { id: "maharani-jind-kaur", anchorId: "topic-maharani-jind-kaur", title: "Maharani Jind Kaur (Mai Jindan)", subtitle: "Sovereign Regent" },
  { id: "bibi-gulab-kaur", anchorId: "topic-bibi-gulab-kaur", title: "Bibi Gulab Kaur", subtitle: "Ghadar Revolutionary" },
  { id: "bibi-upkar-kaur-1984", anchorId: "topic-bibi-upkar-kaur-1984", title: "Bibi Upkar Kaur & Mothers of 1978–1984", subtitle: "Witness & Steadfastness" },
];

const STATIC_FOUNDATIONS_TOPICS: DirectoryTopicItem[] = [
  ...FIVE_KS.map((k) => ({
    id: k.art.artKey,
    anchorId: "foundations-deck",
    title: `${k.name} — ${k.meaning}`,
    subtitle: "The 5 Ks (Panj Kakaar)",
  })),
  ...GURUS.slice(0, 3).map((g) => ({
    id: g.art.artKey,
    anchorId: "foundations-deck",
    title: `${g.name} (${g.life})`,
    subtitle: "10 Guru Sahibs",
  })),
  ...PANJ_PYARE.map((p) => ({
    id: p.art.artKey,
    anchorId: "foundations-deck",
    title: p.name,
    subtitle: `Panj Pyare • ${p.from}`,
  })),
  ...SAHIBZAADE.map((s) => ({
    id: s.art.artKey,
    anchorId: "foundations-deck",
    title: s.name,
    subtitle: `Chaar Sahibzaade • ${s.place}`,
  })),
  ...SHAHEEDS.map((sh) => ({
    id: sh.art.artKey,
    anchorId: "foundations-deck",
    title: sh.name,
    subtitle: `Shaheed • ${sh.year}`,
  })),
];

function pulseHighlightAnchor(anchorId: string) {
  if (typeof document === "undefined") return false;
  const el =
    document.getElementById(anchorId) ||
    document.getElementById(anchorId.replace(/^topic-/, ""));
  if (!el) return false;

  el.scrollIntoView({ behavior: "smooth", block: "center" });
  const prevBoxShadow = el.style.boxShadow;
  const prevOutline = el.style.outline;
  const prevOutlineOffset = el.style.outlineOffset;
  el.style.outline = "3px solid #d4af37";
  el.style.outlineOffset = "4px";
  el.style.boxShadow = "0 0 36px rgba(212, 175, 55, 0.72)";
  window.setTimeout(() => {
    el.style.outline = prevOutline;
    el.style.outlineOffset = prevOutlineOffset;
    el.style.boxShadow = prevBoxShadow;
  }, 2200);
  return true;
}

function docToFlyerStub(
  id: string,
  data: Record<string, unknown>
): SamagamFlyerRecord {
  return {
    id: String(data.id || id),
    title: String(data.title || "Sangat Program"),
    venue: String(data.venue || "Gurdwara Sahib"),
    event_date: String(data.event_date || ""),
    event_time: String(data.event_time || ""),
    country: String(data.country || "Global"),
    city: String(data.city || ""),
    category: String(data.category || "Kirtan Samagam"),
    organizer_name: String(data.organizer_name || "Sangat Organizer"),
    tags: Array.isArray(data.tags)
      ? data.tags.map((t) => String(t || "").trim()).filter(Boolean)
      : [],
    image_url: String(data.image_url || "/images/puratan-darbar.jpg"),
    storage_path:
      typeof data.storage_path === "string" ? data.storage_path : null,
    created_by_uid: String(data.created_by_uid || ""),
    created_by_name: String(data.created_by_name || "Sangat Member"),
    is_verified_organizer: Boolean(data.is_verified_organizer),
    notes: String(data.notes || ""),
    created_at: normalizeFlyerTimestamp(data.created_at),
    isCuratedSample: false,
  };
}

export function GlobalExplorerSidebar({
  isAdmin = false,
}: {
  isAdmin?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const cms = useCmsSiteState();
  const [liveEditMode] = useAdminEditMode();
  const isVerifiedLiveEdit = useVerifiedLiveEdit();
  const { tracks, liveStreams } = useKirtanAudio();

  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"news" | "map">("news");
  const touchStartXRef = useRef<number | null>(null);
  const hasLoadedLiveRef = useRef(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [expandedPages, setExpandedPages] = useState<Record<string, boolean>>({
    sangat: true,
    foundations: true,
    granths: true,
    matriarchs: true,
    games: true,
  });

  // Seed immediately with curated news + starter Samagams so drawer is never blank or stuck
  const [newsItems, setNewsItems] = useState<SikhiNewsItem[]>(
    CURATED_SIKHI_NEWS_ITEMS
  );
  const [upcomingSamagams, setUpcomingSamagams] = useState<SamagamFlyerRecord[]>(
    () => STARTER_SAMAGAM_FLYERS.slice(0, 3)
  );
  const [refreshing, setRefreshing] = useState(false);

  const dailyWord = useMemo(() => {
    const now = new Date();
    const idx =
      (now.getDate() + now.getMonth() * 3) % DAILY_GURBANI_WORDS.length;
    return DAILY_GURBANI_WORDS[idx] || DAILY_GURBANI_WORDS[0];
  }, []);

  const showArchivedForAdmin = isAdmin && liveEditMode;

  useEffect(() => {
    setMounted(true);
    const onOpenEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ tab?: "map" | "news" }>).detail;
      setActiveTab(detail?.tab === "map" ? "map" : "news");
      setIsOpen(true);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener(OPEN_EXPLORER_EVENT, onOpenEvent);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener(OPEN_EXPLORER_EVENT, onOpenEvent);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let pending = window.sessionStorage.getItem(PENDING_ANCHOR_KEY) || "";
    const hash = window.location.hash.replace(/^#/, "");
    if (!pending && hash.startsWith("topic-")) {
      pending = hash;
    }
    if (!pending) return;

    let attempts = 0;
    const timer = window.setInterval(() => {
      attempts += 1;
      if (pulseHighlightAnchor(pending) || attempts >= 15) {
        window.clearInterval(timer);
        window.sessionStorage.removeItem(PENDING_ANCHOR_KEY);
      }
    }, 150);

    return () => window.clearInterval(timer);
  }, [pathname]);

  const refreshLiveSidebarData = useCallback(async (forceRefresh = false) => {
    setRefreshing(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(
      () => controller.abort(),
      LIVE_FETCH_TIMEOUT_MS
    );

    try {
      const newsPromise = fetch(
        forceRefresh ? "/api/sikhi-news?refresh=true" : "/api/sikhi-news",
        { cache: "no-store", signal: controller.signal }
      )
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null);

      const flyersPromise = (async () => {
        const db = getFirebaseDb();
        if (!db) return [] as SamagamFlyerRecord[];
        const q = query(
          collection(db, "samagam_flyers"),
          orderBy("created_at", "desc"),
          limit(3)
        );
        const snap = await Promise.race([
          getDocs(q),
          new Promise<never>((_, reject) =>
            window.setTimeout(
              () => reject(new Error("Flyer fetch timeout")),
              LIVE_FETCH_TIMEOUT_MS
            )
          ),
        ]);
        const liveList: SamagamFlyerRecord[] = [];
        snap.forEach((docSnap) => {
          liveList.push(
            docToFlyerStub(docSnap.id, docSnap.data() as Record<string, unknown>)
          );
        });
        return liveList;
      })().catch(() => [] as SamagamFlyerRecord[]);

      const [newsData, liveFlyers] = await Promise.all([
        newsPromise,
        flyersPromise,
      ]);

      if (newsData?.ok && Array.isArray(newsData.items) && newsData.items.length > 0) {
        const liveNews = newsData.items as SikhiNewsItem[];
        const seen = new Set(liveNews.map((n) => n.id));
        setNewsItems([
          ...liveNews,
          ...CURATED_SIKHI_NEWS_ITEMS.filter((c) => !seen.has(c.id)),
        ]);
      }

      if (liveFlyers.length > 0) {
        const seenFlyers = new Set(liveFlyers.map((f) => f.id));
        setUpcomingSamagams(
          [
            ...liveFlyers,
            ...STARTER_SAMAGAM_FLYERS.filter((s) => !seenFlyers.has(s.id)),
          ].slice(0, 3)
        );
      }
    } finally {
      window.clearTimeout(timeoutId);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen || hasLoadedLiveRef.current) return;
    hasLoadedLiveRef.current = true;
    void refreshLiveSidebarData(false);
  }, [isOpen, refreshLiveSidebarData]);

  const deletedSet = useMemo(
    () => new Set(cms.deletedIds || []),
    [cms.deletedIds]
  );
  const archivedSet = useMemo(
    () => new Set(cms.archivedIds || []),
    [cms.archivedIds]
  );
  const pinnedSet = useMemo(
    () => new Set(cms.pinnedIds || []),
    [cms.pinnedIds]
  );

  const visibleNewsItems = useMemo(() => {
    return [...newsItems]
      .filter((story) => {
        const key = `news:${story.id}`;
        if (!isAdmin && archivedSet.has(key)) return false;
        return true;
      })
      .sort((a, b) => {
        const aPinned = Boolean(a.isCustom || pinnedSet.has(`news:${a.id}`));
        const bPinned = Boolean(b.isCustom || pinnedSet.has(`news:${b.id}`));
        if (aPinned && !bPinned) return -1;
        if (!aPinned && bPinned) return 1;
        return 0;
      })
      .slice(0, 5);
  }, [newsItems, isAdmin, archivedSet, pinnedSet]);

  const directoryGroups: DirectoryPageGroup[] = useMemo(() => {
    const filterAndDecorate = (
      items: DirectoryTopicItem[]
    ): DirectoryTopicItem[] =>
      items
        .filter((item) => {
          if (deletedSet.has(item.id)) return false;
          if (!showArchivedForAdmin && archivedSet.has(item.id)) return false;
          return true;
        })
        .map((item) => {
          const editedTitle = cms.topicEdits?.[item.id]?.title;
          return {
            ...item,
            title: editedTitle || item.title,
          };
        });

    const customByPage = (pageKey: string): DirectoryTopicItem[] =>
      (cms.customTopics?.[pageKey] || []).map((ct) => ({
        id: ct.id,
        anchorId: `topic-${ct.id}`,
        title: ct.title,
        subtitle: ct.badge || ct.subtitle || "Admin Added Topic",
      }));

    const kirtanTopics: DirectoryTopicItem[] = [...liveStreams, ...tracks].map(
      (t) => ({
        id: t.id,
        anchorId: `topic-${t.id}`,
        title: t.title,
        subtitle: `${t.ragi} • ${t.raag}`,
      })
    );

    const groups: DirectoryPageGroup[] = [
      {
        key: "sangat",
        label: "Home & Sangat Hub",
        href: "/sangat",
        matchPaths: ["/", "/sangat"],
        badge: "Essays & Resources",
        topics: filterAndDecorate([
          ...customByPage("sangat"),
          ...STATIC_SANGAT_TOPICS,
        ]),
      },
      {
        key: "foundations",
        label: "Foundations of Sikhi",
        href: "/foundations",
        matchPaths: ["/foundations"],
        badge: "Sikhi 101",
        topics: filterAndDecorate([
          ...customByPage("foundations"),
          ...STATIC_FOUNDATIONS_TOPICS,
        ]),
      },
      {
        key: "granths",
        label: "Granths & Puratan Kirtan",
        href: "/granths",
        matchPaths: ["/granths"],
        badge: "Text & Raag",
        topics: filterAndDecorate([
          ...customByPage("granths"),
          ...STATIC_GRANTH_TOPICS,
          ...kirtanTopics,
        ]),
      },
      {
        key: "matriarchs",
        label: "Unsung Sikh Women",
        href: "/matriarchs",
        matchPaths: ["/matriarchs"],
        badge: "13 Profiles",
        topics: filterAndDecorate([
          ...customByPage("matriarchs"),
          ...STATIC_MATRIARCH_TOPICS,
        ]),
      },
      {
        key: "games",
        label: "Adaptive Sikhi Learning Games",
        href: "/games",
        matchPaths: ["/games"],
        badge: "AI-Adaptive",
        topics: [
          {
            id: "games-hero",
            anchorId: "topic-games-hero",
            title: "Gurmukhi Letter Match, Sikh History Quiz & Concepts Match",
            subtitle: "Self-Paced Learning",
          },
        ],
      },
    ];

    const q = searchQuery.trim().toLowerCase();
    if (!q) return groups;

    return groups
      .map((g) => {
        const groupMatch = g.label.toLowerCase().includes(q);
        const matchingTopics = groupMatch
          ? g.topics
          : g.topics.filter(
              (t) =>
                t.title.toLowerCase().includes(q) ||
                (t.subtitle || "").toLowerCase().includes(q)
            );
        return { ...g, topics: matchingTopics };
      })
      .filter((g) => g.topics.length > 0 || g.label.toLowerCase().includes(q));
  }, [
    deletedSet,
    archivedSet,
    showArchivedForAdmin,
    cms.topicEdits,
    cms.customTopics,
    liveStreams,
    tracks,
    searchQuery,
  ]);

  const handleJumpToTopic = (
    group: DirectoryPageGroup,
    topic: DirectoryTopicItem
  ) => {
    const isSamePage = group.matchPaths.includes(pathname || "");
    setIsOpen(false);
    if (isSamePage && pulseHighlightAnchor(topic.anchorId)) {
      return;
    }
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(PENDING_ANCHOR_KEY, topic.anchorId);
    }
    router.push(`${group.href}#${topic.anchorId}`);
  };

  if (!mounted || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <MotionConfig reducedMotion="user">
      {/* Theme-aware Pinned Left-Edge Viewport Trigger Tab */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => {
            setActiveTab("news");
            setIsOpen(true);
          }}
          aria-label="Open Explore & Sikh News Drawer"
          style={{
            backgroundColor: "var(--brand-pill-bg, var(--card-bg))",
            borderColor: "var(--brand-pill-border, var(--card-border))",
            color: "var(--text-primary)",
            boxShadow: "var(--brand-pill-glow)",
          }}
          className="fixed left-0 top-1/3 -translate-y-1/2 z-[80] hidden md:flex items-center gap-1.5 rounded-r-2xl border border-l-0 px-3 py-2.5 text-[11px] font-extrabold backdrop-blur-md hover:pl-4 hover:border-[var(--accent-primary)] transition-all"
        >
          <Compass className="h-3.5 w-3.5 text-[var(--accent-primary)] shrink-0" />
          <span className="hidden sm:inline tracking-wide">
            Explore &amp; News
          </span>
        </button>
      )}

      {/* Sleek Theme-Aware Left Slide-Out Drawer */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="explorer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[96] flex items-stretch justify-start bg-black/60 backdrop-blur-sm"
            onClick={() => setIsOpen(false)}
          >
            <motion.aside
              key="explorer-drawer-shell"
              initial={{ opacity: 0, x: -36 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -28 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              aria-label="Explore & Sikh News Drawer"
              onClick={(e) => e.stopPropagation()}
              onTouchStart={(e) => {
                touchStartXRef.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                const startX = touchStartXRef.current;
                touchStartXRef.current = null;
                const endX = e.changedTouches[0]?.clientX ?? null;
                if (startX !== null && endX !== null && startX - endX > 60) {
                  setIsOpen(false);
                }
              }}
              style={{
                backgroundColor: "var(--card-bg)",
                borderColor: "var(--card-border)",
                color: "var(--text-primary)",
              }}
              className="h-[100dvh] w-[94vw] max-w-md border-r shadow-2xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] overscroll-contain"
            >
              {/* Drawer Header */}
              <div
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--card-border)",
                }}
                className="shrink-0 px-4 sm:px-5 py-4 border-b space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p
                      style={{ color: "var(--accent-text, var(--accent-primary))" }}
                      className="text-[10px] font-extrabold uppercase tracking-[0.2em]"
                    >
                      LearnSikhi Sanctuary
                    </p>
                    <h2 className="font-serif text-xl font-bold truncate">
                      Explore &amp; News
                    </h2>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void refreshLiveSidebarData(true)}
                      disabled={refreshing}
                      aria-label="Refresh live headlines and Samagams"
                      title="Refresh live updates"
                      style={{
                        backgroundColor: "var(--card-bg)",
                        borderColor: "var(--card-border)",
                        color: "var(--text-primary)",
                      }}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl border hover:border-[var(--accent-primary)] transition disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsOpen(false)}
                      aria-label="Close Explore and News"
                      style={{
                        backgroundColor: "var(--card-bg)",
                        borderColor: "var(--card-border)",
                        color: "var(--text-primary)",
                      }}
                      className="inline-flex h-11 w-11 md:h-8 md:w-8 items-center justify-center rounded-xl border hover:border-[var(--accent-primary)] transition"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Mode Tabs */}
                <div
                  role="tablist"
                  aria-label="Explorer sections"
                  style={{
                    backgroundColor: "var(--card-bg)",
                    borderColor: "var(--card-border)",
                  }}
                  className="grid grid-cols-2 gap-1 rounded-xl border p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "news"}
                    onClick={() => setActiveTab("news")}
                    className={`relative rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                      activeTab === "news"
                        ? "text-[#18181B]"
                        : "opacity-80 hover:opacity-100"
                    }`}
                  >
                    {activeTab === "news" && (
                      <motion.span
                        layoutId="explorer-mode-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#C59B27] to-[#D97706] shadow-sm"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      <Newspaper className="h-3.5 w-3.5" />
                      Explore &amp; News
                    </span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "map"}
                    onClick={() => setActiveTab("map")}
                    className={`relative rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                      activeTab === "map"
                        ? "text-[#18181B]"
                        : "opacity-80 hover:opacity-100"
                    }`}
                  >
                    {activeTab === "map" && (
                      <motion.span
                        layoutId="explorer-mode-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#C59B27] to-[#D97706] shadow-sm"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      <Compass className="h-3.5 w-3.5" />
                      Topic Map
                    </span>
                  </button>
                </div>
              </div>

              {/* Tab 1: Instant Explore & News Feed */}
              {activeTab === "news" && (
                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-6">
                  {/* 1. Quick Navigation */}
                  <section className="space-y-2.5">
                    <h3
                      style={{ color: "var(--accent-text, var(--accent-primary))" }}
                      className="text-[11px] font-extrabold uppercase tracking-[0.18em]"
                    >
                      Quick Navigation
                    </h3>
                    <div className="grid grid-cols-2 gap-2">
                      {QUICK_NAV_LINKS.map((item) => {
                        const isCurr =
                          item.href === "/"
                            ? pathname === "/"
                            : pathname?.startsWith(item.href);
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setIsOpen(false)}
                            style={
                              isCurr
                                ? {
                                    backgroundColor: "var(--card-hover)",
                                    borderColor: "var(--accent-primary)",
                                  }
                                : undefined
                            }
                            className="theme-card theme-card-hover rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs font-semibold"
                          >
                            <span className="truncate">{item.label}</span>
                            <span
                              style={{ color: "var(--accent-text, var(--accent-primary))" }}
                              className="text-[10px] font-bold shrink-0"
                            >
                              {item.badge}
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </section>

                  {/* 2. Daily Gurbani Word Preview */}
                  <section className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3
                        style={{ color: "var(--accent-text, var(--accent-primary))" }}
                        className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.18em]"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Daily Gurbani Word
                      </h3>
                      <Link
                        href="/foundations"
                        onClick={() => setIsOpen(false)}
                        style={{ color: "var(--accent-text, var(--accent-primary))" }}
                        className="text-[11px] font-bold hover:underline inline-flex items-center gap-1"
                      >
                        Foundations <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                    <div className="theme-card rounded-2xl border p-4 space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <p
                          lang="pa"
                          className="font-gurmukhi text-xl font-bold text-[var(--accent-primary)]"
                        >
                          {dailyWord.gurmukhi}
                        </p>
                        <span
                          style={{ color: "var(--theme-text-muted)" }}
                          className="text-[10px] font-semibold"
                        >
                          {dailyWord.angRef}
                        </span>
                      </div>
                      <p className="text-xs font-bold">
                        {dailyWord.transliteration}
                      </p>
                      <p
                        style={{ color: "var(--theme-text-muted)" }}
                        className="text-xs leading-relaxed"
                      >
                        {dailyWord.meaning}
                      </p>
                    </div>
                  </section>

                  {/* 3. Upcoming Global Samagams (Top 3) */}
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3
                        style={{ color: "var(--accent-text, var(--accent-primary))" }}
                        className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.18em]"
                      >
                        <Globe2 className="h-3.5 w-3.5" />
                        Upcoming Global Samagams
                      </h3>
                      <Link
                        href="/news#samagam-board"
                        onClick={() => setIsOpen(false)}
                        style={{ color: "var(--accent-text, var(--accent-primary))" }}
                        className="text-[11px] font-bold hover:underline inline-flex items-center gap-1"
                      >
                        View All Flyers <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                    <div className="space-y-2">
                      {upcomingSamagams.map((flyer) => (
                        <Link
                          key={flyer.id}
                          href={`/news?flyer=${encodeURIComponent(flyer.id)}`}
                          onClick={() => setIsOpen(false)}
                          className="theme-card theme-card-hover block rounded-2xl border p-3.5 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              style={{
                                backgroundColor: "var(--bg-tertiary)",
                                borderColor: "var(--card-border)",
                                color: "var(--accent-text, var(--accent-primary))",
                              }}
                              className="rounded-full border px-2 py-0.5 text-[10px] font-bold"
                            >
                              {flyer.country} • {flyer.category}
                            </span>
                            <span
                              style={{ color: "var(--theme-text-muted)" }}
                              className="inline-flex items-center gap-1 text-[10px] font-medium shrink-0"
                            >
                              <CalendarDays className="h-3 w-3" />
                              {formatEventDateLabel(flyer.event_date)}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm font-bold leading-snug line-clamp-1">
                            {flyer.title}
                          </p>
                          <p
                            style={{ color: "var(--theme-text-muted)" }}
                            className="inline-flex items-center gap-1 text-[11px] truncate max-w-full"
                          >
                            <MapPin className="h-3 w-3 shrink-0 text-[var(--accent-primary)]" />
                            <span className="truncate">
                              {flyer.venue}
                              {flyer.city ? `, ${flyer.city}` : ""}
                            </span>
                          </p>
                        </Link>
                      ))}
                    </div>
                  </section>

                  {/* 4. Live + Curated Sikhi Headlines */}
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3
                        style={{ color: "var(--accent-text, var(--accent-primary))" }}
                        className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.18em]"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        Live &amp; Curated Headlines
                      </h3>
                      <Link
                        href="/news#global-news"
                        onClick={() => setIsOpen(false)}
                        style={{ color: "var(--accent-text, var(--accent-primary))" }}
                        className="text-[11px] font-bold hover:underline inline-flex items-center gap-1"
                      >
                        Open Briefing <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                    <div className="space-y-2.5">
                      {visibleNewsItems.map((story) => {
                        const isInternal =
                          Boolean(story.internalSlug) ||
                          (story.sourceUrl || "").startsWith("/articles/");
                        const targetHref = story.internalSlug
                          ? `/articles/${encodeURIComponent(story.internalSlug)}`
                          : story.sourceUrl || story.url || "/news";

                        const cardContent = (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[10px]">
                              <span
                                style={{
                                  color: "var(--accent-text, var(--accent-primary))",
                                }}
                                className="font-extrabold uppercase tracking-wider"
                              >
                                {story.category}
                              </span>
                              <span style={{ color: "var(--theme-text-muted)" }}>
                                {story.sourceName}
                              </span>
                            </div>
                            <p className="text-xs sm:text-sm font-bold leading-snug line-clamp-2">
                              {story.title}
                            </p>
                            <p
                              style={{ color: "var(--theme-text-muted)" }}
                              className="text-[11px] leading-relaxed line-clamp-2"
                            >
                              {story.summary}
                            </p>
                            <span
                              style={{ color: "var(--accent-text, var(--accent-primary))" }}
                              className="inline-flex items-center gap-1 pt-0.5 text-[11px] font-bold"
                            >
                              {isInternal ? "Read Article" : "Visit Source"}
                              <ArrowUpRight className="h-3 w-3" />
                            </span>
                          </div>
                        );

                        return isInternal ? (
                          <Link
                            key={story.id}
                            href={targetHref}
                            onClick={() => setIsOpen(false)}
                            className="theme-card theme-card-hover block rounded-2xl border p-3.5"
                          >
                            {cardContent}
                          </Link>
                        ) : (
                          <a
                            key={story.id}
                            href={targetHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="theme-card theme-card-hover block rounded-2xl border p-3.5"
                          >
                            {cardContent}
                          </a>
                        );
                      })}
                    </div>
                  </section>
                </div>
              )}

              {/* Tab 2: Site & Topic Map */}
              {activeTab === "map" && (
                <div className="flex-1 flex flex-col min-h-0">
                  <div
                    style={{ borderColor: "var(--card-border)" }}
                    className="p-3 border-b"
                  >
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Jump to any Bani, Granth, Matriarch, or essay…"
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--card-border)",
                        color: "var(--text-primary)",
                      }}
                      className="w-full rounded-xl border px-3.5 py-2 text-xs focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>

                  <div className="flex-1 overflow-y-auto p-3 space-y-3">
                    {directoryGroups.map((group) => {
                      const expanded =
                        searchQuery.trim() !== "" ||
                        expandedPages[group.key] !== false;
                      return (
                        <div
                          key={group.key}
                          className="theme-card rounded-xl border overflow-hidden"
                        >
                          <div
                            style={{
                              backgroundColor: "var(--bg-tertiary)",
                              borderColor: "var(--card-border)",
                            }}
                            className="flex items-center justify-between gap-2 px-3 py-2.5 border-b"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setIsOpen(false);
                                router.push(group.href);
                              }}
                              className="text-left min-w-0 flex-1 hover:text-[var(--accent-primary)] transition"
                            >
                              <span className="block font-bold text-xs truncate">
                                {group.label}
                              </span>
                              <span
                                style={{ color: "var(--theme-text-muted)" }}
                                className="block text-[11px]"
                              >
                                {group.badge} • {group.topics.length} items
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedPages((prev) => ({
                                  ...prev,
                                  [group.key]: !expanded,
                                }))
                              }
                              aria-label={`Toggle ${group.label}`}
                              style={{
                                backgroundColor: "var(--card-bg)",
                                borderColor: "var(--card-border)",
                                color: "var(--accent-text, var(--accent-primary))",
                              }}
                              className="px-2 py-1 rounded border text-[10px] font-bold hover:border-[var(--accent-primary)]"
                            >
                              {expanded ? "▲" : "▼"}
                            </button>
                          </div>

                          {expanded && (
                            <ul
                              className="divide-y"
                              style={{ borderColor: "var(--card-border)" }}
                            >
                              {group.topics.map((topic) => {
                                const isHidden = archivedSet.has(topic.id);
                                return (
                                  <li
                                    key={`${group.key}-${topic.id}`}
                                    style={{ borderColor: "var(--card-border)" }}
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleJumpToTopic(group, topic)
                                      }
                                      className="theme-card-hover w-full text-left px-3 py-2.5 transition flex items-center justify-between gap-2 group"
                                    >
                                      <div className="min-w-0">
                                        <p className="text-xs font-semibold group-hover:text-[var(--accent-primary)] truncate">
                                          {topic.title}
                                        </p>
                                        {topic.subtitle && (
                                          <p
                                            style={{
                                              color: "var(--theme-text-muted)",
                                            }}
                                            className="text-[11px] truncate"
                                          >
                                            {topic.subtitle}
                                          </p>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-1 shrink-0">
                                        {isHidden && isVerifiedLiveEdit && (
                                          <span className="px-1.5 py-0.5 rounded bg-amber-400/20 text-[var(--accent-text)] text-[9px] font-bold">
                                            Hidden
                                          </span>
                                        )}
                                        <span
                                          style={{
                                            color:
                                              "var(--accent-text, var(--accent-primary))",
                                          }}
                                          className="text-xs"
                                        >
                                          →
                                        </span>
                                      </div>
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>,
    document.body
  );
}
