"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BookMarked,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderPlus,
  Globe,
  LayoutDashboard,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Scale,
  ScrollText,
  Search,
  SlidersHorizontal,
  Trash2,
  XCircle,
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
import { useAuth } from "@/components/auth-provider";
import { getFreshAuthHeaders, useCurrentUserRole } from "@/lib/admin-command";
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
import {
  RESEARCH_ITEM_KIND_LABELS,
  type CorrectionTargetType,
  type ResearchCollection,
  type ResearchCollectionItem,
  type ResearchCorrectionRecord,
  type ResearchItemKind,
  type ResearchReferenceRecord,
} from "@/lib/research-studio";
import type { ArticleRecord } from "@/lib/articles-store";
import type { UserProfileRecord } from "@/app/api/profiles/route";

type StudioView =
  | "dashboard"
  | "collections"
  | "references"
  | "manuscripts"
  | "verification";

type DashboardWidgetKey =
  | "stats"
  | "articles"
  | "collections"
  | "references"
  | "corrections";

const WIDGET_LABELS: Record<DashboardWidgetKey, string> = {
  stats: "Overview Stats",
  articles: "Articles & Drafts",
  collections: "Collections",
  references: "Saved References",
  corrections: "Peer Review & Corrections",
};

const SAMPLE_FOLIO: ResearchCollectionItem = {
  id: "sample_folio_kartarpur",
  kind: "manuscript",
  title: "Puratan Janamsakhi / Mul Mantar Folio Reference Workspace",
  folder: "General",
  summary:
    "Reference workspace for testing browser-native manuscript zoom, pan, comparison, coordinate pins, and Gurmukhi transcription provenance notes.",
  gurmukhi_text: "ੴ ਸਤਿ ਨਾਮੁ ਕਰਤਾ ਪੁਰਖੁ ਨਿਰਭਉ ਨਿਰਵੈਰੁ ਅਕਾਲ ਮੂਰਤਿ ਅਜੂਨੀ ਸੈਭੰ ਗੁਰ ਪ੍ਰਸਾਦਿ ॥",
  translation:
    "One Universal Creator Being, Truth is the Name, Creative Being, Without Fear, Without Enmity, Timeless Form, Unborn, Self-Existent, Realized by Guru's Grace.",
  transcription_note:
    "Canonical Sri Guru Granth Sahib Ji, Ang 1 (shown verbatim for orthographic reference).",
  image_url: "/images/harmandir-hero.jpg",
  source_url: "https://www.srigranth.org/",
  source_attribution: "Learn Sikhi Sample Manuscript Workspace",
  source_classification: "primary",
  claim_status: "verified_fact",
  copyright_status: "Canonical Scripture / Public Heritage Sample",
  ocr_status: "human_verified",
  tags: ["manuscript", "sample"],
  citations: [],
  annotations: [],
  added_at: "",
};

export function ResearchStudioWorkspace() {
  const { user } = useAuth();
  const { role, isAdmin, isScholar } = useCurrentUserRole();
  const canReviewCorrections = isAdmin || isScholar;

  const [activeView, setActiveView] = useState<StudioView>("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [readingScale, setReadingScale] = useState<"normal" | "large">("normal");
  const [globalQuery, setGlobalQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<ResearchItemKind | "">("");
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [visibleWidgets, setVisibleWidgets] = useState<
    Record<DashboardWidgetKey, boolean>
  >({
    stats: true,
    articles: true,
    collections: true,
    references: true,
    corrections: true,
  });
  const [showWidgetConfig, setShowWidgetConfig] = useState(false);

  // Remote studio state
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [myCollections, setMyCollections] = useState<ResearchCollection[]>([]);
  const [publicCollections, setPublicCollections] = useState<ResearchCollection[]>([]);
  const [references, setReferences] = useState<ResearchReferenceRecord[]>([]);
  const [corrections, setCorrections] = useState<ResearchCorrectionRecord[]>([]);
  const [myArticles, setMyArticles] = useState<ArticleRecord[]>([]);
  const [myProfile, setMyProfile] = useState<UserProfileRecord | null>(null);

  // Selected collection & item UI
  const [collectionScope, setCollectionScope] = useState<"mine" | "public">("mine");
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [folderFilter, setFolderFilter] = useState("All");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Create collection form
  const [showNewColForm, setShowNewColForm] = useState(false);
  const [newColTitle, setNewColTitle] = useState("");
  const [newColDesc, setNewColDesc] = useState("");
  const [newColVis, setNewColVis] = useState<"private" | "public">("private");
  const [newColTags, setNewColTags] = useState("");
  const [newColFolders, setNewColFolders] = useState("General, Manuscripts, Primary Sources");

  // Add item form
  const [showAddItemForm, setShowAddItemForm] = useState(false);
  const [itemKind, setItemKind] = useState<ResearchItemKind>("manuscript");
  const [itemTitle, setItemTitle] = useState("");
  const [itemFolder, setItemFolder] = useState("General");
  const [itemSummary, setItemSummary] = useState("");
  const [itemAttribution, setItemAttribution] = useState("");
  const [itemCopyright, setItemCopyright] = useState("Public Domain / Educational Use");
  const [itemSourceUrl, setItemSourceUrl] = useState("");
  const [itemImageUrl, setItemImageUrl] = useState("");
  const [itemGurmukhi, setItemGurmukhi] = useState("");
  const [itemTranslation, setItemTranslation] = useState("");
  const [itemTags, setItemTags] = useState("");
  const [itemClassification, setItemClassification] =
    useState<CitationSourceClassification>("primary");

  // Reference form
  const [citStyle, setCitStyle] = useState<"harvard" | "chicago" | "mla">("harvard");
  const [showNewRefForm, setShowNewRefForm] = useState(false);
  const [refType, setRefType] = useState<CitationSourceType>("academic_book");
  const [refTitle, setRefTitle] = useState("");
  const [refAuthor, setRefAuthor] = useState("");
  const [refPublisher, setRefPublisher] = useState("");
  const [refEdition, setRefEdition] = useState("");
  const [refYear, setRefYear] = useState("");
  const [refPage, setRefPage] = useState("");
  const [refChapter, setRefChapter] = useState("");
  const [refChhand, setRefChhand] = useState("");
  const [refDoi, setRefDoi] = useState("");
  const [refIsbn, setRefIsbn] = useState("");
  const [refAng, setRefAng] = useState("");
  const [refUrl, setRefUrl] = useState("");
  const [refClass, setRefClass] = useState<CitationSourceClassification>("primary");
  const [refRights, setRefRights] = useState("");
  const [refTags, setRefTags] = useState("");

  // Manuscript selector
  const [selectedManuscriptPair, setSelectedManuscriptPair] = useState<{
    collectionId: string;
    itemId: string;
  } | null>(null);

  // Peer Review & Correction form
  const [corTargetType, setCorTargetType] =
    useState<CorrectionTargetType>("historical_claim");
  const [corTargetTitle, setCorTargetTitle] = useState("");
  const [corClaimExcerpt, setCorClaimExcerpt] = useState("");
  const [corProposed, setCorProposed] = useState("");
  const [corInterpType, setCorInterpType] =
    useState<CitationClaimStatus>("scholarly_interpretation");
  const [corSourceTitle, setCorSourceTitle] = useState("");
  const [corSourceUrl, setCorSourceUrl] = useState("");
  const [reviewNoteMap, setReviewNoteMap] = useState<Record<string, string>>({});

  // Collapse sidebar on small viewports initially
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  }, []);

  // Load saved dashboard preferences
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.localStorage.getItem("learnsikhi_research_widgets_v1");
      if (saved) {
        setVisibleWidgets((prev) => ({ ...prev, ...JSON.parse(saved) }));
      }
    } catch {
      // ignore
    }
  }, []);

  const toggleWidget = (key: DashboardWidgetKey) => {
    setVisibleWidgets((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        window.localStorage.setItem(
          "learnsikhi_research_widgets_v1",
          JSON.stringify(next)
        );
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Global keyboard shortcut `/` focuses search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const loadStudioData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const headers = user ? await getFreshAuthHeaders().catch(() => ({})) : {};
      const requests: Promise<Response>[] = [
        fetch("/api/research/collections?scope=public&limit=24", { cache: "no-store" }),
        fetch("/api/research/corrections", { headers, cache: "no-store" }),
      ];
      if (user) {
        requests.push(
          fetch("/api/research/collections?scope=mine&limit=50", { headers, cache: "no-store" }),
          fetch("/api/research/references", { headers, cache: "no-store" }),
          fetch(`/api/articles?status=all&authorId=${encodeURIComponent(user.id)}&limit=30`, {
            headers,
            cache: "no-store",
          }),
          fetch(`/api/profiles?id=${encodeURIComponent(user.id)}`, { cache: "no-store" })
        );
      }

      const [pubColRes, corRes, myColRes, refRes, artRes, profRes] = await Promise.all(requests);

      const pubColJson = await pubColRes.json().catch(() => null);
      if (pubColJson?.ok && Array.isArray(pubColJson.collections)) {
        setPublicCollections(pubColJson.collections);
      }

      const corJson = await corRes.json().catch(() => null);
      if (corJson?.ok && Array.isArray(corJson.corrections)) {
        setCorrections(corJson.corrections);
      }

      if (myColRes) {
        const myColJson = await myColRes.json().catch(() => null);
        if (myColJson?.ok && Array.isArray(myColJson.collections)) {
          setMyCollections(myColJson.collections);
          setSelectedCollectionId((curr) =>
            curr || myColJson.collections[0]?.id || null
          );
        }
      } else {
        setMyCollections([]);
        setCollectionScope("public");
      }

      if (refRes) {
        const refJson = await refRes.json().catch(() => null);
        if (refJson?.ok && Array.isArray(refJson.references)) {
          setReferences(refJson.references);
        }
      }

      if (artRes) {
        const artJson = await artRes.json().catch(() => null);
        if (artJson?.ok && Array.isArray(artJson.articles)) {
          setMyArticles(artJson.articles);
        }
      }

      if (profRes) {
        const profJson = await profRes.json().catch(() => null);
        if (profJson?.ok && profJson.profile) {
          setMyProfile(profJson.profile);
        }
      }
    } catch {
      setErrorMsg("Could not load all Research Studio resources.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadStudioData();
  }, [loadStudioData]);

  const displayedCollections = useMemo(() => {
    const src = collectionScope === "mine" ? myCollections : publicCollections;
    const q = globalQuery.trim().toLowerCase();
    return src.filter((c) => {
      if (kindFilter && !c.items.some((i) => i.kind === kindFilter)) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.tags.some((t) => t.includes(q)) ||
        c.items.some(
          (i) =>
            i.title.toLowerCase().includes(q) ||
            i.summary.toLowerCase().includes(q)
        )
      );
    });
  }, [collectionScope, myCollections, publicCollections, globalQuery, kindFilter]);

  const activeCollection = useMemo(() => {
    return (
      displayedCollections.find((c) => c.id === selectedCollectionId) ||
      displayedCollections[0] ||
      null
    );
  }, [displayedCollections, selectedCollectionId]);

  const activeCollectionItems = useMemo(() => {
    if (!activeCollection) return [];
    const q = globalQuery.trim().toLowerCase();
    return activeCollection.items.filter((it) => {
      if (folderFilter !== "All" && it.folder !== folderFilter) return false;
      if (kindFilter && it.kind !== kindFilter) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        it.summary.toLowerCase().includes(q) ||
        (it.gurmukhi_text || "").includes(q)
      );
    });
  }, [activeCollection, folderFilter, kindFilter, globalQuery]);

  const allManuscriptItems = useMemo(() => {
    const out: { col: ResearchCollection; item: ResearchCollectionItem }[] = [];
    for (const col of myCollections) {
      for (const item of col.items) {
        if (item.kind === "manuscript" || item.kind === "photograph" || item.kind === "granth" || item.image_url || item.gurmukhi_text) {
          out.push({ col, item });
        }
      }
    }
    return out;
  }, [myCollections]);

  const currentManuscriptEntry = useMemo(() => {
    if (selectedManuscriptPair) {
      const found = allManuscriptItems.find(
        (m) =>
          m.col.id === selectedManuscriptPair.collectionId &&
          m.item.id === selectedManuscriptPair.itemId
      );
      if (found) return found;
    }
    return allManuscriptItems[0] || null;
  }, [allManuscriptItems, selectedManuscriptPair]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((curr) => (curr === msg ? null : curr)), 3200);
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
    } catch {
      // ignore
    }
  };

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newColTitle.trim()) return;
    setErrorMsg(null);
    const headers = await getFreshAuthHeaders();
    const res = await fetch("/api/research/collections", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newColTitle.trim(),
        description: newColDesc.trim(),
        visibility: newColVis,
        tags: newColTags.split(",").map((s) => s.trim()).filter(Boolean),
        folders: newColFolders.split(",").map((s) => s.trim()).filter(Boolean),
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      setErrorMsg(data?.error || "Could not create collection.");
      return;
    }
    setNewColTitle("");
    setNewColDesc("");
    setNewColTags("");
    setShowNewColForm(false);
    setCollectionScope("mine");
    setSelectedCollectionId(data.collection.id);
    showNotice(`Created ${newColVis} collection "${data.collection.title}".`);
    await loadStudioData();
  };

  const handleToggleCollectionVisibility = async (col: ResearchCollection) => {
    const nextVis = col.visibility === "public" ? "private" : "public";
    const headers = await getFreshAuthHeaders();
    const res = await fetch("/api/research/collections", {
      method: "PATCH",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ id: col.id, visibility: nextVis }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      setErrorMsg(data?.error || "Could not update collection visibility.");
      return;
    }
    showNotice(`Collection "${col.title}" is now ${nextVis}.`);
    await loadStudioData();
  };

  const handleDeleteCollection = async (colId: string) => {
    const headers = await getFreshAuthHeaders();
    const res = await fetch(`/api/research/collections?id=${encodeURIComponent(colId)}`, {
      method: "DELETE",
      headers,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      setErrorMsg(data?.error || "Could not delete collection.");
      return;
    }
    if (selectedCollectionId === colId) setSelectedCollectionId(null);
    showNotice("Collection deleted.");
    await loadStudioData();
  };

  const handleAddCollectionItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCollection || !itemTitle.trim()) return;
    const newItem: ResearchCollectionItem = {
      id: `item_${Date.now().toString(36)}`,
      kind: itemKind,
      title: itemTitle.trim(),
      folder: itemFolder.trim() || "General",
      summary: itemSummary.trim(),
      gurmukhi_text: itemGurmukhi.trim() || null,
      translation: itemTranslation.trim() || null,
      image_url: itemImageUrl.trim() || null,
      source_url: itemSourceUrl.trim() || null,
      source_attribution: itemAttribution.trim() || "Scholar Archive Entry",
      source_classification: itemClassification,
      copyright_status: itemCopyright.trim() || "Verify Rights Before Reuse",
      ocr_status: "none",
      tags: itemTags.split(",").map((t) => t.trim()).filter(Boolean),
      citations: [],
      annotations: [],
      added_at: new Date().toISOString(),
    };
    const nextFolders = Array.from(
      new Set([...activeCollection.folders, newItem.folder])
    );
    const headers = await getFreshAuthHeaders();
    const res = await fetch("/api/research/collections", {
      method: "PATCH",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        id: activeCollection.id,
        folders: nextFolders,
        items: [newItem, ...activeCollection.items],
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      setErrorMsg(data?.error || "Could not add item to collection.");
      return;
    }
    setItemTitle("");
    setItemSummary("");
    setItemSourceUrl("");
    setItemImageUrl("");
    setItemGurmukhi("");
    setItemTranslation("");
    setItemTags("");
    setShowAddItemForm(false);
    showNotice(`Added "${newItem.title}" to "${activeCollection.title}".`);
    await loadStudioData();
  };

  const handleRemoveCollectionItem = async (col: ResearchCollection, itemId: string) => {
    const headers = await getFreshAuthHeaders();
    const res = await fetch("/api/research/collections", {
      method: "PATCH",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        id: col.id,
        items: col.items.filter((i) => i.id !== itemId),
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      setErrorMsg(data?.error || "Could not remove item.");
      return;
    }
    showNotice("Item removed from collection.");
    await loadStudioData();
  };

  const handleSaveManuscriptPatch = async (
    col: ResearchCollection,
    itemId: string,
    patch: Partial<ResearchCollectionItem>
  ) => {
    const headers = await getFreshAuthHeaders();
    const nextItems = col.items.map((it) =>
      it.id === itemId ? { ...it, ...patch } : it
    );
    const res = await fetch("/api/research/collections", {
      method: "PATCH",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ id: col.id, items: nextItems }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      setErrorMsg(data?.error || "Could not update manuscript notes.");
      return;
    }
    showNotice("Manuscript annotations & transcription saved.");
    await loadStudioData();
  };

  const handleSaveReference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !refTitle.trim()) return;
    setErrorMsg(null);
    const angNum = Number(refAng.trim());
    const headers = await getFreshAuthHeaders();
    const res = await fetch("/api/research/references", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        citation: {
          id: `ref_${Date.now().toString(36)}`,
          type: refType,
          title: refTitle.trim(),
          author: refAuthor.trim() || null,
          publisher: refPublisher.trim() || null,
          edition: refEdition.trim() || null,
          year: refYear.trim() || null,
          page: refPage.trim() || null,
          chapter: refChapter.trim() || null,
          chhand: refChhand.trim() || null,
          doi: refDoi.trim() || null,
          isbn: refIsbn.trim() || null,
          ang:
            Number.isInteger(angNum) && angNum >= 1 && angNum <= 1430
              ? angNum
              : null,
          url: refUrl.trim() || null,
          source_classification: refClass,
          copyright_status: refRights.trim() || null,
        },
        tags: refTags.split(",").map((s) => s.trim()).filter(Boolean),
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      setErrorMsg(data?.error || "Could not save reference.");
      return;
    }
    setRefTitle("");
    setRefAuthor("");
    setRefPublisher("");
    setRefEdition("");
    setRefYear("");
    setRefPage("");
    setRefChapter("");
    setRefChhand("");
    setRefDoi("");
    setRefIsbn("");
    setRefAng("");
    setRefUrl("");
    setRefRights("");
    setRefTags("");
    setShowNewRefForm(false);
    showNotice("Structured reference saved to your library.");
    await loadStudioData();
  };

  const handleDeleteReference = async (refId: string) => {
    const headers = await getFreshAuthHeaders();
    const res = await fetch(
      `/api/research/references?id=${encodeURIComponent(refId)}`,
      { method: "DELETE", headers }
    );
    if (res.ok) {
      showNotice("Reference removed.");
      await loadStudioData();
    }
  };

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !corTargetTitle.trim() || !corProposed.trim()) return;
    setErrorMsg(null);
    const headers = await getFreshAuthHeaders();
    const res = await fetch("/api/research/corrections", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        target_type: corTargetType,
        target_title: corTargetTitle.trim(),
        claim_excerpt: corClaimExcerpt.trim(),
        proposed_correction: corProposed.trim(),
        interpretation_type: corInterpType,
        citations: corSourceTitle.trim()
          ? [
              {
                id: `corcit_${Date.now().toString(36)}`,
                type: "historical_archive",
                title: corSourceTitle.trim(),
                url: corSourceUrl.trim() || null,
                claim_status: corInterpType,
              },
            ]
          : [],
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      setErrorMsg(data?.error || "Could not submit correction.");
      return;
    }
    setCorTargetTitle("");
    setCorClaimExcerpt("");
    setCorProposed("");
    setCorSourceTitle("");
    setCorSourceUrl("");
    showNotice("Historical correction submitted for editorial peer review.");
    await loadStudioData();
  };

  const handleReviewCorrection = async (
    id: string,
    action: "approve" | "reject"
  ) => {
    const headers = await getFreshAuthHeaders();
    const res = await fetch("/api/research/corrections", {
      method: "PATCH",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        action,
        reviewer_note: reviewNoteMap[id] || "",
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      setErrorMsg(data?.error || "Could not review correction.");
      return;
    }
    showNotice(
      action === "approve"
        ? "Correction approved and recorded in public log."
        : "Correction marked rejected."
    );
    await loadStudioData();
  };

  const downloadTextFile = (filename: string, mime: string, content: string) => {
    const blob = new Blob([content], { type: mime });
    const u = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = u;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(u);
  };

  const formatReference = (c: StructuredCitation) =>
    citStyle === "chicago"
      ? formatCitationChicago(c)
      : citStyle === "mla"
        ? formatCitationMla(c)
        : formatCitationHarvard(c);

  const pendingCorrections = corrections.filter((c) => c.status === "pending");
  const approvedCorrections = corrections.filter((c) => c.status === "approved");
  const publishedArticlesCount = myArticles.filter((a) => a.status === "published").length;
  const draftArticlesCount = myArticles.filter((a) => a.status !== "published").length;

  return (
    <div
      style={{ backgroundColor: "transparent", color: "var(--text-primary)" }}
      className={`min-h-screen flex flex-col ${readingScale === "large" ? "text-[17px]" : ""}`}
    >
      <Header solid />

      <main
        id="main-content"
        className="flex-1 flex flex-col w-full max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-10 pb-28 space-y-6"
      >
        <CmsSection
          sectionKey="research.hero"
          label="Research Studio Hero Header"
          defaultOrder={0}
        >
          <header
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-2xl border p-5 sm:p-7 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 max-w-3xl">
                <CmsText
                  slotKey="research.hero.eyebrow"
                  label="Research Studio Eyebrow"
                  as="p"
                  defaultText="LEARN SIKHI ACADEMIC COMMONS • SCHOLARLY WORKSPACE"
                  className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#C59B27]"
                />
                <CmsText
                  slotKey="research.hero.title"
                  label="Research Studio Title"
                  as="h1"
                  defaultText="Sikh Research Studio & Manuscript Commons"
                  className="font-serif text-3xl sm:text-4xl font-bold tracking-tight"
                />
                <CmsText
                  slotKey="research.hero.subtitle"
                  label="Research Studio Subtitle"
                  as="p"
                  defaultText="Organize verified manuscripts and reading lists, format Harvard/Chicago/MLA citations, write long-form research, and track peer-reviewed historical corrections."
                  style={{ color: "var(--theme-text-muted)" }}
                  className="text-sm sm:text-base leading-relaxed"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setSidebarOpen((s) => !s)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3 py-2 font-semibold hover:border-[#C59B27]"
                >
                  {sidebarOpen ? (
                    <PanelLeftClose className="w-4 h-4" />
                  ) : (
                    <PanelLeftOpen className="w-4 h-4" />
                  )}
                  <span>{sidebarOpen ? "Hide Sidebar" : "Show Sidebar"}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setReadingScale((r) => (r === "normal" ? "large" : "normal"))
                  }
                  className="rounded-xl border border-[var(--border-subtle)] px-3 py-2 font-semibold hover:border-[#C59B27]"
                >
                  {readingScale === "normal" ? "Reading: Standard" : "Reading: Large"}
                </button>
                <Link
                  href="/studio"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C59B27] to-[#D97706] px-4 py-2 font-bold text-[#14120F]"
                >
                  <FileText className="w-4 h-4" />
                  Write Publication
                </Link>
              </div>
            </div>

            {/* Global Search & Kind Filter Bar */}
            <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-60" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={globalQuery}
                  onChange={(e) => setGlobalQuery(e.target.value)}
                  placeholder="Search collections, manuscripts, citations, Gurmukhi text (press /)..."
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="w-full rounded-xl border pl-9 pr-3 py-2 text-xs sm:text-sm"
                />
              </div>
              <select
                aria-label="Filter by resource kind"
                value={kindFilter}
                onChange={(e) =>
                  setKindFilter(e.target.value as ResearchItemKind | "")
                }
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-xl border px-3 py-2 text-xs sm:text-sm"
              >
                <option value="">All Resource Kinds</option>
                {(
                  Object.entries(RESEARCH_ITEM_KIND_LABELS) as [
                    ResearchItemKind,
                    string,
                  ][]
                ).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </header>
        </CmsSection>

        {(notice || errorMsg) && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2 ${
              errorMsg
                ? "border-rose-400/50 bg-rose-500/10 text-rose-400"
                : "border-emerald-400/50 bg-emerald-500/10 text-emerald-400"
            }`}
          >
            <span>{errorMsg || notice}</span>
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setNotice(null);
              }}
              className="underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {!user && (
          <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
            <span>
              Viewing public collections &amp; approved historical corrections. Sign in to manage personal collections, citations, drafts, and submit corrections.
            </span>
            <Link
              href="/login?next=/research"
              className="rounded-lg bg-gradient-to-r from-[#C59B27] to-[#D97706] px-3.5 py-1.5 font-bold text-[#14120F]"
            >
              Sign In to Researcher Workspace
            </Link>
          </div>
        )}

        <CmsSection
          sectionKey="research.workspace"
          label="Research Studio Workspace"
          defaultOrder={1}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Collapsible Research Navigation Sidebar */}
            {sidebarOpen && (
              <aside className="lg:col-span-3 space-y-4">
                <nav
                  aria-label="Research Studio Views"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="rounded-2xl border p-3 space-y-1 text-xs sm:text-sm"
                >
                  {(
                    [
                      { id: "dashboard", label: "Researcher Dashboard", icon: LayoutDashboard },
                      { id: "collections", label: "Collections & Reading Lists", icon: FolderPlus },
                      { id: "references", label: "Citation & Reference Manager", icon: BookMarked },
                      { id: "manuscripts", label: "Manuscript Tools", icon: ScrollText },
                      { id: "verification", label: "Verification & Peer Review", icon: Scale },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => {
                    const active = activeView === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setActiveView(id)}
                        className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left font-semibold transition ${
                          active
                            ? "bg-gradient-to-r from-[#C59B27] to-[#D97706] text-[#14120F]"
                            : "hover:bg-black/5 dark:hover:bg-white/5"
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </nav>

                {user && (
                  <div
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="rounded-2xl border p-4 space-y-2 text-xs"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#C59B27]">
                      Researcher Identity · {role}
                    </p>
                    <p className="font-serif text-base font-bold">
                      {myProfile?.display_name || user.email}
                    </p>
                    {myProfile?.orcid_id && (
                      <p className="font-mono text-[11px] opacity-80">
                        ORCID: {myProfile.orcid_id}
                      </p>
                    )}
                    {myProfile?.research_interests && (
                      <p style={{ color: "var(--theme-text-muted)" }} className="line-clamp-3">
                        {myProfile.research_interests}
                      </p>
                    )}
                    <div className="pt-2 flex flex-wrap gap-2">
                      <Link
                        href="/profile"
                        style={{ color: "var(--accent-text)" }}
                        className="font-bold hover:underline"
                      >
                        Public Profile →
                      </Link>
                      <Link
                        href="/studio"
                        style={{ color: "var(--accent-text)" }}
                        className="font-bold hover:underline"
                      >
                        Essay Editor →
                      </Link>
                    </div>
                  </div>
                )}
              </aside>
            )}

            {/* Main Studio Content Area */}
            <div className={`${sidebarOpen ? "lg:col-span-9" : "lg:col-span-12"} space-y-6 min-w-0`}>
              {/* VIEW 1: RESEARCHER DASHBOARD */}
              {activeView === "dashboard" && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-serif text-2xl font-bold">
                      Personal Research Dashboard
                    </h2>
                    <button
                      type="button"
                      onClick={() => setShowWidgetConfig((w) => !w)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold hover:border-[#C59B27]"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Customize Dashboard
                    </button>
                  </div>

                  {showWidgetConfig && (
                    <div
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="rounded-xl border p-3.5 flex flex-wrap gap-4 text-xs"
                    >
                      {(Object.keys(WIDGET_LABELS) as DashboardWidgetKey[]).map((wk) => (
                        <label key={wk} className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                          <input
                            type="checkbox"
                            checked={visibleWidgets[wk]}
                            onChange={() => toggleWidget(wk)}
                          />
                          <span>{WIDGET_LABELS[wk]}</span>
                        </label>
                      ))}
                    </div>
                  )}

                  {visibleWidgets.stats && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                      {[
                        { label: "Published Essays", value: publishedArticlesCount },
                        { label: "Working Drafts", value: draftArticlesCount },
                        { label: "My Collections", value: myCollections.length },
                        { label: "Saved References", value: references.length },
                        {
                          label: canReviewCorrections ? "Pending Reviews" : "Approved Corrections",
                          value: canReviewCorrections
                            ? pendingCorrections.length
                            : approvedCorrections.length,
                        },
                      ].map((stat) => (
                        <CmsMagneticCard
                          key={stat.label}
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                          className="rounded-2xl border p-4 space-y-1"
                        >
                          <p style={{ color: "var(--theme-text-muted)" }} className="text-[11px] font-semibold">
                            {stat.label}
                          </p>
                          <p className="font-serif text-2xl sm:text-3xl font-bold text-[#C59B27]">
                            {stat.value}
                          </p>
                        </CmsMagneticCard>
                      ))}
                    </div>
                  )}

                  {/* Bento Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {visibleWidgets.articles && (
                      <CmsMagneticCard
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-2xl border p-5 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="font-serif text-lg font-bold flex items-center gap-2">
                            <BookOpen className="w-4 h-4 text-[#C59B27]" />
                            Articles &amp; Working Drafts
                          </h3>
                          <Link href="/studio" className="text-xs font-bold text-[#C59B27] hover:underline">
                            + New Draft
                          </Link>
                        </div>
                        {myArticles.length === 0 ? (
                          <p style={{ color: "var(--theme-text-muted)" }} className="text-xs">
                            No saved articles or drafts yet. Open the Academic Publication Editor to begin writing.
                          </p>
                        ) : (
                          <ul className="space-y-2 text-xs">
                            {myArticles.slice(0, 5).map((art) => (
                              <li
                                key={art.id}
                                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-2"
                              >
                                <div className="min-w-0">
                                  <p className="font-semibold truncate">{art.title}</p>
                                  <span className="text-[10px] uppercase opacity-70">
                                    {art.status.replace("_", " ")} · {art.publication_tier || "community"}
                                  </span>
                                </div>
                                <Link
                                  href={`/studio?edit=${encodeURIComponent(art.slug)}`}
                                  className="shrink-0 font-bold text-[#C59B27] hover:underline"
                                >
                                  Edit
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}
                      </CmsMagneticCard>
                    )}

                    {visibleWidgets.collections && (
                      <CmsMagneticCard
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-2xl border p-5 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="font-serif text-lg font-bold flex items-center gap-2">
                            <FolderPlus className="w-4 h-4 text-[#C59B27]" />
                            Research Collections
                          </h3>
                          <button
                            type="button"
                            onClick={() => setActiveView("collections")}
                            className="text-xs font-bold text-[#C59B27] hover:underline"
                          >
                            Manage →
                          </button>
                        </div>
                        {(myCollections.length > 0 ? myCollections : publicCollections).slice(0, 4).map((col) => (
                          <div
                            key={col.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold truncate">{col.title}</p>
                              <span className="text-[10px] opacity-75">
                                {col.visibility} · {col.item_count} items
                              </span>
                            </div>
                            <Link
                              href={`/research/collections/${encodeURIComponent(col.slug)}`}
                              className="shrink-0 text-[#C59B27] font-bold hover:underline"
                            >
                              Open
                            </Link>
                          </div>
                        ))}
                      </CmsMagneticCard>
                    )}

                    {visibleWidgets.references && (
                      <CmsMagneticCard
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-2xl border p-5 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="font-serif text-lg font-bold flex items-center gap-2">
                            <BookMarked className="w-4 h-4 text-[#C59B27]" />
                            Recent Saved References
                          </h3>
                          <button
                            type="button"
                            onClick={() => setActiveView("references")}
                            className="text-xs font-bold text-[#C59B27] hover:underline"
                          >
                            Manage →
                          </button>
                        </div>
                        {references.length === 0 ? (
                          <p style={{ color: "var(--theme-text-muted)" }} className="text-xs">
                            Save books, journal DOIs, Granth chapters, and archival citations in your Reference Manager.
                          </p>
                        ) : (
                          <ul className="space-y-2 text-xs">
                            {references.slice(0, 4).map((r) => (
                              <li
                                key={r.id}
                                className="rounded-lg border border-[var(--border-subtle)] px-3 py-2"
                              >
                                <p className="font-semibold truncate">{r.citation.title}</p>
                                <p className="text-[11px] opacity-75 truncate">
                                  {formatReference(r.citation)}
                                </p>
                              </li>
                            ))}
                          </ul>
                        )}
                      </CmsMagneticCard>
                    )}

                    {visibleWidgets.corrections && (
                      <CmsMagneticCard
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-2xl border p-5 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="font-serif text-lg font-bold flex items-center gap-2">
                            <Scale className="w-4 h-4 text-[#C59B27]" />
                            Peer Review &amp; Corrections
                          </h3>
                          <button
                            type="button"
                            onClick={() => setActiveView("verification")}
                            className="text-xs font-bold text-[#C59B27] hover:underline"
                          >
                            Open Queue →
                          </button>
                        </div>
                        <p style={{ color: "var(--theme-text-muted)" }} className="text-xs leading-relaxed">
                          {approvedCorrections.length} approved historical corrections logged ·{" "}
                          {pendingCorrections.length} pending verification. Primary Gurbani quotations remain protected.
                        </p>
                      </CmsMagneticCard>
                    )}
                  </div>
                </div>
              )}

              {/* VIEW 2: COLLECTIONS & READING LISTS */}
              {activeView === "collections" && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      {user && (
                        <button
                          type="button"
                          onClick={() => setCollectionScope("mine")}
                          className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
                            collectionScope === "mine"
                              ? "bg-[#C59B27] text-[#14120F]"
                              : "border border-[var(--border-subtle)]"
                          }`}
                        >
                          My Collections ({myCollections.length})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setCollectionScope("public")}
                        className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
                          collectionScope === "public"
                            ? "bg-[#C59B27] text-[#14120F]"
                            : "border border-[var(--border-subtle)]"
                        }`}
                      >
                        Public Collections ({publicCollections.length})
                      </button>
                    </div>
                    {user && (
                      <button
                        type="button"
                        onClick={() => setShowNewColForm((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C59B27] to-[#D97706] px-4 py-2 text-xs font-bold text-[#14120F]"
                      >
                        <Plus className="w-4 h-4" /> New Collection
                      </button>
                    )}
                  </div>

                  {showNewColForm && user && (
                    <form
                      onSubmit={(e) => void handleCreateCollection(e)}
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="rounded-2xl border p-5 space-y-3 text-xs"
                    >
                      <h3 className="font-serif text-lg font-bold">
                        Create Research Collection
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          required
                          value={newColTitle}
                          onChange={(e) => setNewColTitle(e.target.value)}
                          placeholder="Collection title (e.g., 18th-Century Janamsakhis)"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-xl border px-3 py-2"
                        />
                        <select
                          value={newColVis}
                          onChange={(e) => setNewColVis(e.target.value as "private" | "public")}
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-xl border px-3 py-2 font-semibold"
                        >
                          <option value="private">Private (Owner Only)</option>
                          <option value="public">Public (Shareable Link)</option>
                        </select>
                        <input
                          type="text"
                          value={newColFolders}
                          onChange={(e) => setNewColFolders(e.target.value)}
                          placeholder="Folders (comma-separated)"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-xl border px-3 py-2"
                        />
                        <input
                          type="text"
                          value={newColTags}
                          onChange={(e) => setNewColTags(e.target.value)}
                          placeholder="Tags (comma-separated: history, gurbani)"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-xl border px-3 py-2"
                        />
                        <textarea
                          rows={2}
                          value={newColDesc}
                          onChange={(e) => setNewColDesc(e.target.value)}
                          placeholder="Scope and archival notes..."
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="sm:col-span-2 rounded-xl border px-3 py-2"
                        />
                      </div>
                      <button
                        type="submit"
                        className="rounded-xl bg-gradient-to-r from-[#C59B27] to-[#D97706] px-4 py-2 font-bold text-[#14120F]"
                      >
                        Create Collection
                      </button>
                    </form>
                  )}

                  {loading ? (
                    <div className="h-40 rounded-2xl border border-[var(--border-subtle)] animate-pulse" />
                  ) : displayedCollections.length === 0 ? (
                    <div
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="rounded-2xl border p-8 text-center text-sm opacity-75"
                    >
                      No collections match the current filter.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                      <div className="md:col-span-4 space-y-2">
                        {displayedCollections.map((col) => {
                          const selected = activeCollection?.id === col.id;
                          return (
                            <button
                              key={col.id}
                              type="button"
                              onClick={() => {
                                setSelectedCollectionId(col.id);
                                setFolderFilter("All");
                              }}
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: selected
                                  ? "#C59B27"
                                  : "var(--border-subtle)",
                              }}
                              className="w-full rounded-xl border p-3.5 text-left space-y-1 transition"
                            >
                              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#C59B27]">
                                <span className="inline-flex items-center gap-1">
                                  {col.visibility === "public" ? (
                                    <Globe className="w-3 h-3" />
                                  ) : (
                                    <Lock className="w-3 h-3" />
                                  )}
                                  {col.visibility}
                                </span>
                                <span>{col.item_count} items</span>
                              </div>
                              <p className="font-serif font-bold truncate">{col.title}</p>
                            </button>
                          );
                        })}
                      </div>

                      {activeCollection && (
                        <div
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                          className="md:col-span-8 rounded-2xl border p-5 space-y-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
                            <div>
                              <h3 className="font-serif text-2xl font-bold">
                                {activeCollection.title}
                              </h3>
                              {activeCollection.description && (
                                <p style={{ color: "var(--theme-text-muted)" }} className="text-xs sm:text-sm mt-1">
                                  {activeCollection.description}
                                </p>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              {activeCollection.visibility === "public" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleCopy(
                                      activeCollection.id,
                                      `${window.location.origin}/research/collections/${encodeURIComponent(activeCollection.slug)}`
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 font-semibold"
                                >
                                  {copiedKey === activeCollection.id ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                  Share Link
                                </button>
                              )}
                              {user && (activeCollection.owner_uid === user.id || isAdmin) && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleToggleCollectionVisibility(activeCollection)
                                    }
                                    className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 font-semibold"
                                  >
                                    Make {activeCollection.visibility === "public" ? "Private" : "Public"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setShowAddItemForm((v) => !v)}
                                    className="rounded-lg bg-[#C59B27] px-2.5 py-1 font-bold text-[#14120F]"
                                  >
                                    + Add Resource
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleDeleteCollection(activeCollection.id)
                                    }
                                    aria-label="Delete collection"
                                    className="rounded-lg border border-rose-400/40 p-1.5 text-rose-400"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>

                          {showAddItemForm && (
                            <form
                              onSubmit={(e) => void handleAddCollectionItem(e)}
                              className="rounded-xl border border-[#C59B27]/40 p-4 space-y-2.5 text-xs"
                            >
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <select
                                  value={itemKind}
                                  onChange={(e) =>
                                    setItemKind(e.target.value as ResearchItemKind)
                                  }
                                  style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                                  className="rounded-lg border px-2.5 py-1.5 font-semibold"
                                >
                                  {(
                                    Object.entries(RESEARCH_ITEM_KIND_LABELS) as [
                                      ResearchItemKind,
                                      string,
                                    ][]
                                  ).map(([k, lbl]) => (
                                    <option key={k} value={k}>
                                      {lbl}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="text"
                                  required
                                  value={itemTitle}
                                  onChange={(e) => setItemTitle(e.target.value)}
                                  placeholder="Resource title *"
                                  style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                                  className="rounded-lg border px-2.5 py-1.5"
                                />
                                <input
                                  type="text"
                                  value={itemFolder}
                                  onChange={(e) => setItemFolder(e.target.value)}
                                  placeholder="Folder (e.g., Manuscripts)"
                                  style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                                  className="rounded-lg border px-2.5 py-1.5"
                                />
                                <input
                                  type="text"
                                  value={itemAttribution}
                                  onChange={(e) => setItemAttribution(e.target.value)}
                                  placeholder="Source / Archive attribution"
                                  style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                                  className="rounded-lg border px-2.5 py-1.5"
                                />
                                <select
                                  value={itemClassification}
                                  onChange={(e) =>
                                    setItemClassification(
                                      e.target.value as CitationSourceClassification
                                    )
                                  }
                                  style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                                  className="rounded-lg border px-2.5 py-1.5"
                                >
                                  {(
                                    Object.entries(SOURCE_CLASSIFICATION_LABELS) as [
                                      CitationSourceClassification,
                                      string,
                                    ][]
                                  ).map(([k, lbl]) => (
                                    <option key={k} value={k}>
                                      {lbl}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="text"
                                  value={itemCopyright}
                                  onChange={(e) => setItemCopyright(e.target.value)}
                                  placeholder="Copyright / Licence status"
                                  style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                                  className="rounded-lg border px-2.5 py-1.5"
                                />
                                <input
                                  type="url"
                                  value={itemSourceUrl}
                                  onChange={(e) => setItemSourceUrl(e.target.value)}
                                  placeholder="Source URL (https://...)"
                                  style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                                  className="rounded-lg border px-2.5 py-1.5"
                                />
                                <input
                                  type="text"
                                  value={itemImageUrl}
                                  onChange={(e) => setItemImageUrl(e.target.value)}
                                  placeholder="Image / Folio URL (https://... or /images/...)"
                                  style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                                  className="rounded-lg border px-2.5 py-1.5"
                                />
                                <input
                                  type="text"
                                  lang="pa"
                                  value={itemGurmukhi}
                                  onChange={(e) => setItemGurmukhi(e.target.value)}
                                  placeholder="Original Gurmukhi quotation (optional)"
                                  style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                                  className="rounded-lg border px-2.5 py-1.5 font-gurmukhi"
                                />
                                <input
                                  type="text"
                                  value={itemTranslation}
                                  onChange={(e) => setItemTranslation(e.target.value)}
                                  placeholder="Translation (optional)"
                                  style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                                  className="rounded-lg border px-2.5 py-1.5"
                                />
                                <input
                                  type="text"
                                  value={itemTags}
                                  onChange={(e) => setItemTags(e.target.value)}
                                  placeholder="Item tags (comma-separated)"
                                  style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                                  className="sm:col-span-2 rounded-lg border px-2.5 py-1.5"
                                />
                                <textarea
                                  rows={2}
                                  value={itemSummary}
                                  onChange={(e) => setItemSummary(e.target.value)}
                                  placeholder="Research notes & historical context..."
                                  style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                                  className="sm:col-span-2 rounded-lg border px-2.5 py-1.5"
                                />
                              </div>
                              <button
                                type="submit"
                                className="rounded-lg bg-gradient-to-r from-[#C59B27] to-[#D97706] px-3.5 py-1.5 font-bold text-[#14120F]"
                              >
                                Save Resource to Collection
                              </button>
                            </form>
                          )}

                          {/* Folder tabs */}
                          <div className="flex flex-wrap gap-1.5 text-xs">
                            {(["All", ...activeCollection.folders] as const).map((f) => (
                              <button
                                key={f}
                                type="button"
                                onClick={() => setFolderFilter(f)}
                                className={`rounded-lg px-2.5 py-1 font-semibold ${
                                  folderFilter === f
                                    ? "bg-amber-400/20 text-[#C59B27] border border-amber-400/40"
                                    : "border border-[var(--border-subtle)] opacity-75"
                                }`}
                              >
                                {f}
                              </button>
                            ))}
                          </div>

                          <div className="space-y-3">
                            {activeCollectionItems.length === 0 ? (
                              <p style={{ color: "var(--theme-text-muted)" }} className="text-xs py-4 text-center">
                                No resources in this folder yet.
                              </p>
                            ) : (
                              activeCollectionItems.map((item) => (
                                <div
                                  key={item.id}
                                  style={{
                                    backgroundColor: "var(--bg-tertiary)",
                                    borderColor: "var(--border-subtle)",
                                  }}
                                  className="rounded-xl border p-3.5 space-y-2 text-xs"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#C59B27]">
                                        {RESEARCH_ITEM_KIND_LABELS[item.kind]} · {item.folder}
                                      </span>
                                      <p className="font-serif text-base font-bold">{item.title}</p>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      {(item.image_url || item.gurmukhi_text) && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setSelectedManuscriptPair({
                                              collectionId: activeCollection.id,
                                              itemId: item.id,
                                            });
                                            setActiveView("manuscripts");
                                          }}
                                          className="font-bold text-[#C59B27] hover:underline"
                                        >
                                          Manuscript View
                                        </button>
                                      )}
                                      {user && (activeCollection.owner_uid === user.id || isAdmin) && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleRemoveCollectionItem(activeCollection, item.id)
                                          }
                                          aria-label="Remove item"
                                          className="text-rose-400 hover:underline"
                                        >
                                          Remove
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  {item.gurmukhi_text && (
                                    <p lang="pa" className="font-gurmukhi text-sm text-[#C59B27]">
                                      {item.gurmukhi_text}
                                    </p>
                                  )}
                                  {item.summary && (
                                    <p className="opacity-85 leading-relaxed">{item.summary}</p>
                                  )}
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-75">
                                    <span>
                                      {item.source_attribution} · {item.copyright_status}
                                    </span>
                                    {item.source_url && (
                                      <a
                                        href={item.source_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 font-semibold hover:underline"
                                      >
                                        Open Source <ExternalLink className="w-3 h-3" />
                                      </a>
                                    )}
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* VIEW 3: CITATION & REFERENCE MANAGER */}
              {activeView === "references" && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 text-xs">
                      {(["harvard", "chicago", "mla"] as const).map((style) => (
                        <button
                          key={style}
                          type="button"
                          onClick={() => setCitStyle(style)}
                          className={`rounded-xl px-3 py-1.5 font-bold uppercase ${
                            citStyle === style
                              ? "bg-[#C59B27] text-[#14120F]"
                              : "border border-[var(--border-subtle)]"
                          }`}
                        >
                          {style}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {references.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              downloadTextFile(
                                "research-library.bib",
                                "application/x-bibtex",
                                exportCitationsBibTeX(references.map((r) => r.citation))
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 font-semibold"
                          >
                            <Download className="w-3.5 h-3.5" /> BibTeX
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadTextFile(
                                "research-library.ris",
                                "application/x-research-info-systems",
                                exportCitationsRIS(references.map((r) => r.citation))
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 font-semibold"
                          >
                            <Download className="w-3.5 h-3.5" /> RIS
                          </button>
                        </>
                      )}
                      {user && (
                        <button
                          type="button"
                          onClick={() => setShowNewRefForm((v) => !v)}
                          className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#C59B27] to-[#D97706] px-4 py-1.5 font-bold text-[#14120F]"
                        >
                          <Plus className="w-4 h-4" /> Add Reference
                        </button>
                      )}
                    </div>
                  </div>

                  {showNewRefForm && user && (
                    <form
                      onSubmit={(e) => void handleSaveReference(e)}
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="rounded-2xl border p-5 space-y-3 text-xs"
                    >
                      <h3 className="font-serif text-lg font-bold">
                        Save Structured Reference (Verified Fields Only)
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <select
                          value={refType}
                          onChange={(e) => setRefType(e.target.value as CitationSourceType)}
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-lg border px-2.5 py-1.5 font-semibold"
                        >
                          {(Object.entries(CITATION_TYPE_LABELS) as [CitationSourceType, string][]).map(
                            ([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            )
                          )}
                        </select>
                        <input
                          type="text"
                          required
                          value={refTitle}
                          onChange={(e) => setRefTitle(e.target.value)}
                          placeholder="Title *"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="sm:col-span-2 rounded-lg border px-2.5 py-1.5"
                        />
                        <input
                          type="text"
                          value={refAuthor}
                          onChange={(e) => setRefAuthor(e.target.value)}
                          placeholder="Author(s)"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-lg border px-2.5 py-1.5"
                        />
                        <input
                          type="text"
                          value={refPublisher}
                          onChange={(e) => setRefPublisher(e.target.value)}
                          placeholder="Publisher"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-lg border px-2.5 py-1.5"
                        />
                        <input
                          type="text"
                          value={refEdition}
                          onChange={(e) => setRefEdition(e.target.value)}
                          placeholder="Edition"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-lg border px-2.5 py-1.5"
                        />
                        <input
                          type="text"
                          value={refYear}
                          onChange={(e) => setRefYear(e.target.value)}
                          placeholder="Year"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-lg border px-2.5 py-1.5"
                        />
                        <input
                          type="text"
                          value={refChapter}
                          onChange={(e) => setRefChapter(e.target.value)}
                          placeholder="Chapter"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-lg border px-2.5 py-1.5"
                        />
                        <input
                          type="text"
                          value={refChhand}
                          onChange={(e) => setRefChhand(e.target.value)}
                          placeholder="Chhand / Pauri"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-lg border px-2.5 py-1.5"
                        />
                        <input
                          type="text"
                          value={refPage}
                          onChange={(e) => setRefPage(e.target.value)}
                          placeholder="Page / Folio"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-lg border px-2.5 py-1.5"
                        />
                        <input
                          type="number"
                          min={1}
                          max={1430}
                          value={refAng}
                          onChange={(e) => setRefAng(e.target.value)}
                          placeholder="Ang (1-1430)"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-lg border px-2.5 py-1.5"
                        />
                        <input
                          type="text"
                          value={refDoi}
                          onChange={(e) => setRefDoi(e.target.value)}
                          placeholder="DOI"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-lg border px-2.5 py-1.5"
                        />
                        <input
                          type="text"
                          value={refIsbn}
                          onChange={(e) => setRefIsbn(e.target.value)}
                          placeholder="ISBN"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-lg border px-2.5 py-1.5"
                        />
                        <select
                          value={refClass}
                          onChange={(e) =>
                            setRefClass(e.target.value as CitationSourceClassification)
                          }
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-lg border px-2.5 py-1.5"
                        >
                          <option value="primary">Primary Source</option>
                          <option value="secondary">Secondary Source</option>
                          <option value="tertiary">Tertiary Source</option>
                        </select>
                        <input
                          type="text"
                          value={refRights}
                          onChange={(e) => setRefRights(e.target.value)}
                          placeholder="Copyright / Reuse note"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-lg border px-2.5 py-1.5"
                        />
                        <input
                          type="url"
                          value={refUrl}
                          onChange={(e) => setRefUrl(e.target.value)}
                          placeholder="URL (https://...)"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="sm:col-span-2 rounded-lg border px-2.5 py-1.5"
                        />
                        <input
                          type="text"
                          value={refTags}
                          onChange={(e) => setRefTags(e.target.value)}
                          placeholder="Tags (comma-separated)"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-lg border px-2.5 py-1.5"
                        />
                      </div>
                      <button
                        type="submit"
                        className="rounded-xl bg-gradient-to-r from-[#C59B27] to-[#D97706] px-4 py-2 font-bold text-[#14120F]"
                      >
                        Save Reference
                      </button>
                    </form>
                  )}

                  {references.length === 0 ? (
                    <div
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="rounded-2xl border p-8 text-center text-sm opacity-75"
                    >
                      {user
                        ? "No saved references yet. Add verified primary or secondary sources above."
                        : "Sign in to manage your personal Harvard/Chicago/MLA reference library."}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {references
                        .filter((r) => {
                          const q = globalQuery.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            r.citation.title.toLowerCase().includes(q) ||
                            (r.citation.author || "").toLowerCase().includes(q) ||
                            (r.citation.publisher || "").toLowerCase().includes(q)
                          );
                        })
                        .map((ref) => {
                          const formatted = formatReference(ref.citation);
                          return (
                            <div
                              key={ref.id}
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                              }}
                              className="rounded-2xl border p-4 space-y-2 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#C59B27]">
                                    {CITATION_TYPE_LABELS[ref.citation.type]}
                                    {ref.citation.source_classification
                                      ? ` · ${ref.citation.source_classification}`
                                      : ""}
                                    {ref.citation.copyright_status
                                      ? ` · ${ref.citation.copyright_status}`
                                      : ""}
                                  </span>
                                  <p className="font-serif text-base font-bold">
                                    {ref.citation.title}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void handleCopy(ref.id, formatted)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 font-semibold"
                                  >
                                    {copiedKey === ref.id ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                    Copy {citStyle.toUpperCase()}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteReference(ref.id)}
                                    aria-label="Delete reference"
                                    className="rounded-lg border border-rose-400/40 p-1.5 text-rose-400"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                              <p className="italic opacity-90">{formatted}</p>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              )}

              {/* VIEW 4: MANUSCRIPT TOOLS */}
              {activeView === "manuscripts" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-serif text-2xl font-bold">
                      Manuscript &amp; Folio Comparison Workspace
                    </h2>
                    {allManuscriptItems.length > 0 && (
                      <select
                        value={
                          currentManuscriptEntry
                            ? `${currentManuscriptEntry.col.id}::${currentManuscriptEntry.item.id}`
                            : ""
                        }
                        onChange={(e) => {
                          const [colId, itemId] = e.target.value.split("::");
                          if (colId && itemId) {
                            setSelectedManuscriptPair({ collectionId: colId, itemId });
                          }
                        }}
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-xl border px-3 py-2 text-xs font-semibold"
                      >
                        {allManuscriptItems.map(({ col, item }) => (
                          <option
                            key={`${col.id}::${item.id}`}
                            value={`${col.id}::${item.id}`}
                          >
                            {col.title} — {item.title}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {currentManuscriptEntry ? (
                    <ManuscriptViewer
                      key={currentManuscriptEntry.item.id}
                      item={currentManuscriptEntry.item}
                      canAnnotate={Boolean(
                        user &&
                          (currentManuscriptEntry.col.owner_uid === user.id || isAdmin)
                      )}
                      onSaveChanges={(patch) =>
                        handleSaveManuscriptPatch(
                          currentManuscriptEntry.col,
                          currentManuscriptEntry.item.id,
                          patch
                        )
                      }
                    />
                  ) : (
                    <ManuscriptViewer item={SAMPLE_FOLIO} canAnnotate={false} />
                  )}
                </div>
              )}

              {/* VIEW 5: HISTORICAL VERIFICATION & PEER REVIEW */}
              {activeView === "verification" && (
                <div className="space-y-5">
                  <div
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="rounded-2xl border p-5 space-y-2 text-xs"
                  >
                    <h2 className="font-serif text-2xl font-bold">
                      Historical Verification &amp; Scholarly Corrections
                    </h2>
                    <p style={{ color: "var(--theme-text-muted)" }} className="leading-relaxed">
                      Learn Sikhi distinguishes verified scriptural/historical facts, scholarly interpretations, multiple disputed accounts, and AI-assisted research notes. Canonical Gurbani texts are preserved untouched.
                    </p>
                  </div>

                  {user && (
                    <form
                      onSubmit={(e) => void handleSubmitCorrection(e)}
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="rounded-2xl border p-5 space-y-3 text-xs"
                    >
                      <h3 className="font-serif text-lg font-bold">
                        Submit Evidence-Backed Correction Request
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <select
                          value={corTargetType}
                          onChange={(e) =>
                            setCorTargetType(e.target.value as CorrectionTargetType)
                          }
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-lg border px-2.5 py-2 font-semibold"
                        >
                          <option value="historical_claim">Historical Claim</option>
                          <option value="article">SikhStacks Article</option>
                          <option value="page">Educational Page</option>
                          <option value="collection_item">Collection Item</option>
                        </select>
                        <select
                          value={corInterpType}
                          onChange={(e) =>
                            setCorInterpType(e.target.value as CitationClaimStatus)
                          }
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-lg border px-2.5 py-2 font-semibold"
                        >
                          {(
                            Object.entries(CLAIM_STATUS_LABELS) as [
                              CitationClaimStatus,
                              string,
                            ][]
                          ).map(([k, lbl]) => (
                            <option key={k} value={k}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          required
                          value={corTargetTitle}
                          onChange={(e) => setCorTargetTitle(e.target.value)}
                          placeholder="Article, page, or historical claim title *"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="sm:col-span-2 rounded-lg border px-3 py-2"
                        />
                        <textarea
                          rows={2}
                          value={corClaimExcerpt}
                          onChange={(e) => setCorClaimExcerpt(e.target.value)}
                          placeholder="Current wording / date / citation excerpt under review..."
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="sm:col-span-2 rounded-lg border px-3 py-2"
                        />
                        <textarea
                          rows={3}
                          required
                          value={corProposed}
                          onChange={(e) => setCorProposed(e.target.value)}
                          placeholder="Proposed correction, alternative interpretation, and primary evidence summary *"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="sm:col-span-2 rounded-lg border px-3 py-2"
                        />
                        <input
                          type="text"
                          value={corSourceTitle}
                          onChange={(e) => setCorSourceTitle(e.target.value)}
                          placeholder="Supporting Primary Source (Title, Edition, Page)"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-lg border px-3 py-2"
                        />
                        <input
                          type="url"
                          value={corSourceUrl}
                          onChange={(e) => setCorSourceUrl(e.target.value)}
                          placeholder="Archive / Reference URL (https://...)"
                          style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                          className="rounded-lg border px-3 py-2"
                        />
                      </div>
                      <button
                        type="submit"
                        className="rounded-xl bg-gradient-to-r from-[#C59B27] to-[#D97706] px-4 py-2 font-bold text-[#14120F]"
                      >
                        Submit for Scholar Review
                      </button>
                    </form>
                  )}

                  {/* Editorial Pending Queue (Verified Scholar / Founder) */}
                  {canReviewCorrections && pendingCorrections.length > 0 && (
                    <div className="space-y-3">
                      <h3 className="font-serif text-xl font-bold text-[#C59B27]">
                        Pending Independent Scholar Review ({pendingCorrections.length})
                      </h3>
                      {pendingCorrections.map((c) => {
                        const isSelfSubmission = Boolean(user && c.submitted_by_uid === user.id);
                        return (
                        <div
                          key={c.id}
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "#C59B27",
                          }}
                          className="rounded-2xl border p-4 space-y-2.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold uppercase tracking-wider text-[10px] text-[#C59B27]">
                              {CLAIM_STATUS_LABELS[c.interpretation_type]}
                            </span>
                            <span className="opacity-70">
                              Submitted by {c.submitted_by_name} ({c.submitted_by_role})
                            </span>
                          </div>
                          <p className="font-serif text-base font-bold">{c.target_title}</p>
                          {c.claim_excerpt && (
                            <p className="italic opacity-75">Excerpt: “{c.claim_excerpt}”</p>
                          )}
                          <p className="leading-relaxed">{c.proposed_correction}</p>
                          <div className="flex flex-wrap items-center gap-2 pt-2">
                            <input
                              type="text"
                              value={reviewNoteMap[c.id] || ""}
                              onChange={(e) =>
                                setReviewNoteMap((m) => ({ ...m, [c.id]: e.target.value }))
                              }
                              placeholder="Reviewer decision note..."
                              style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                              className="flex-1 min-w-[200px] rounded-lg border px-2.5 py-1.5"
                            />
                            {isSelfSubmission ? (
                              <span className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 font-semibold text-amber-400">
                                Awaiting independent peer approval
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleReviewCorrection(c.id, "approve")}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-400/50 px-3 py-1.5 font-bold text-emerald-400"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleReviewCorrection(c.id, "reject")}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 border border-rose-400/40 px-3 py-1.5 font-bold text-rose-400"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Reject
                            </button>
                          </div>
                        </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Public Correction History */}
                  <div className="space-y-3">
                    <h3 className="font-serif text-xl font-bold">
                      Public Correction Log &amp; Own Submissions
                    </h3>
                    {corrections.length === 0 ? (
                      <p style={{ color: "var(--theme-text-muted)" }} className="text-xs">
                        No correction requests recorded yet.
                      </p>
                    ) : (
                      corrections.map((c) => (
                        <div
                          key={c.id}
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                          className="rounded-2xl border p-4 space-y-1.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[10px] uppercase tracking-wider text-[#C59B27]">
                              {c.status} · {CLAIM_STATUS_LABELS[c.interpretation_type]}
                            </span>
                            <span className="opacity-70">{c.submitted_by_name}</span>
                          </div>
                          <p className="font-serif text-base font-bold">{c.target_title}</p>
                          <p className="opacity-90 leading-relaxed">{c.proposed_correction}</p>
                          {c.reviewer_note && (
                            <p style={{ color: "var(--theme-text-muted)" }} className="text-[11px] pt-1 border-t border-[var(--border-subtle)]">
                              Reviewer ({c.reviewer_name}): {c.reviewer_note}
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </CmsSection>
      </main>

      <Footer />
    </div>
  );
}
