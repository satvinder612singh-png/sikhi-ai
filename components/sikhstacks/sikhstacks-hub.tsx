"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowBigUp,
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Code2,
  Eye,
  ImagePlus,
  Languages,
  Link2,
  Loader2,
  LogIn,
  MessageSquare,
  Pencil,
  PenLine,
  Repeat2,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { ModalPortal } from "@/components/ui/modal-portal";
import { useAuth } from "@/components/auth-provider";
import { useLanguage } from "@/components/language-provider";
import { translateCategory } from "@/lib/i18n/punjabi";
import { useSangatSocial } from "@/components/social/sangat-social-provider";
import { SikhHeritageAvatar } from "@/components/sangat/profile-studio-modal";
import {
  resolveUserAvatarMap,
  type ResolvedAvatarInfo,
} from "@/lib/sangat-social";
import {
  STARTER_SIKHSTACKS_ARTICLES,
  STARTER_UPVOTE_COUNTS,
} from "@/lib/starter-community-content";
import {
  compressSikhStacksCover,
  uploadSikhStacksCoverImage,
} from "@/lib/sikhstacks-media";
import { VoiceReaderBar } from "@/components/interactive/voice-reader-bar";
import { isStealthAdminEmail } from "@/components/editable-heritage-image";
import { ArticleMarkdownRenderer } from "@/components/articles/markdown-renderer";
import { ReportContentButton } from "@/components/social/report-content-button";
import { checkContentWithAiModeration } from "@/lib/admin-command";
import type { ReshareTarget } from "@/components/social/reshare-modal";
import type { ArticleRecord } from "@/lib/articles-store";

const ThreadedComments = dynamic(
  () =>
    import("@/components/sikhstacks/threaded-comments").then(
      (m) => m.ThreadedComments
    ),
  { ssr: false }
);

const ReshareModal = dynamic(
  () =>
    import("@/components/social/reshare-modal").then((m) => m.ReshareModal),
  { ssr: false }
);

export const SIKHSTACKS_POST_TYPES = [
  "Research & Essay",
  "Philosophy & Vichaar",
  "Book Showcase",
  "Sikh Business / Community",
] as const;

export type SikhStacksPostType = (typeof SIKHSTACKS_POST_TYPES)[number];

function estimateReadMinutes(markdown: string): number {
  const words = markdown.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 220));
}

function extractQuickTakeaways(post: ArticleRecord): string[] {
  const lines = (post.content_markdown || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const takeaways: string[] = [];
  if (post.summary_short) {
    takeaways.push(post.summary_short);
  }

  for (const line of lines) {
    if (takeaways.length >= 4) break;
    if (/^[-*•]\s+/.test(line) || /^\d+\.\s+/.test(line) || /^>\s+/.test(line)) {
      const cleaned = line
        .replace(/^[-*•>\d.]+\s*/, "")
        .replace(/[*_`~]/g, "")
        .trim();
      if (cleaned.length > 16 && !takeaways.includes(cleaned)) {
        takeaways.push(cleaned);
      }
    }
  }

  if (takeaways.length < 2) {
    const bodyText = (post.content_markdown || "")
      .replace(/^#{1,6}\s+.*$/gm, "")
      .replace(/[*_`~>#]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const sentences = bodyText
      .split(/(?<=[.!?।॥])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 24);
    for (const s of sentences) {
      if (takeaways.length >= 3) break;
      if (!takeaways.includes(s)) takeaways.push(s);
    }
  }

  return takeaways.slice(0, 4);
}

function formatShortDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  return new Date(ts).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const UPVOTES_STORAGE_KEY = "learnsikhi_sikhstacks_upvotes_v1";
const BOOKMARKS_STORAGE_KEY = "learnsikhi_sikhstacks_bookmarks_v1";
const ARTICLE_PA_CACHE_KEY = "learnsikhi_article_pa_cache_v1";

type TranslatedArticlePayload = {
  title: string;
  summary: string;
  takeaways: string[];
  contentMarkdown: string;
  cachedAt: number;
};

function readPaTranslationCache(): Record<string, TranslatedArticlePayload> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(ARTICLE_PA_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, TranslatedArticlePayload>)
      : {};
  } catch {
    return {};
  }
}

function writePaTranslationCache(
  next: Record<string, TranslatedArticlePayload>
) {
  if (typeof window === "undefined") return;
  try {
    const entries = Object.entries(next)
      .sort((a, b) => (b[1]?.cachedAt || 0) - (a[1]?.cachedAt || 0))
      .slice(0, 40);
    window.localStorage.setItem(
      ARTICLE_PA_CACHE_KEY,
      JSON.stringify(Object.fromEntries(entries))
    );
  } catch {
    // ignore storage quota errors
  }
}

export function SikhStacksHub() {
  const { user } = useAuth();
  const { lang, dict } = useLanguage();
  const { openProfileCard } = useSangatSocial();
  const [dbPosts, setDbPosts] = useState<ArticleRecord[]>([]);
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [avatarMap, setAvatarMap] = useState<Record<string, ResolvedAvatarInfo>>({});
  const [upvotedIds, setUpvotedIds] = useState<Record<string, boolean>>({});
  const [bookmarkedIds, setBookmarkedIds] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [activeType, setActiveType] = useState<string>("All");
  const [selectedPost, setSelectedPost] = useState<ArticleRecord | null>(null);
  const [reshareTarget, setReshareTarget] = useState<ReshareTarget | null>(null);
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [showSignInPrompt, setShowSignInPrompt] = useState(false);
  const [readMode, setReadMode] = useState<"full" | "summary">("full");
  const [expandedCardSummaries, setExpandedCardSummaries] = useState<
    Record<string, boolean>
  >({});
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const readerSheetRef = useRef<HTMLDivElement | null>(null);
  const composerSheetRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncViewport = () => setIsMobileViewport(window.innerWidth < 768);
    syncViewport();
    window.addEventListener("resize", syncViewport);
    return () => window.removeEventListener("resize", syncViewport);
  }, []);

  useEffect(() => {
    if (!selectedPost || typeof window === "undefined") return;
    if (isMobileViewport) {
      if (readerSheetRef.current) {
        readerSheetRef.current.scrollTop = 0;
      }
    } else {
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }
  }, [selectedPost?.id, isMobileViewport]);

  // On-demand Punjabi article translation state (cached in localStorage by article ID)
  const [paCache, setPaCache] = useState<Record<string, TranslatedArticlePayload>>({});
  const [articleViewLang, setArticleViewLang] = useState<"en" | "pa">("en");
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [translationError, setTranslationError] = useState<string | null>(null);

  useEffect(() => {
    setPaCache(readPaTranslationCache());
  }, []);

  const requestArticleTranslation = useCallback(
    async (post: ArticleRecord) => {
      const existing = readPaTranslationCache()[post.id];
      if (existing) {
        setPaCache((prev) => ({ ...prev, [post.id]: existing }));
        setTranslationError(null);
        return;
      }

      setTranslatingId(post.id);
      setTranslationError(null);
      try {
        const res = await fetch("/api/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            articleId: post.id,
            title: post.title,
            summary: post.summary_short || "",
            takeaways: extractQuickTakeaways(post),
            contentMarkdown: post.content_markdown || "",
            targetLang: "pa",
          }),
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          title?: string;
          summary?: string;
          takeaways?: string[];
          contentMarkdown?: string;
          error?: string;
        } | null;

        if (!res.ok || !data?.ok) {
          setTranslationError(data?.error || dict.sikhstacks.translationError);
          return;
        }

        const payload: TranslatedArticlePayload = {
          title: data.title || post.title,
          summary: data.summary || post.summary_short || "",
          takeaways:
            Array.isArray(data.takeaways) && data.takeaways.length > 0
              ? data.takeaways
              : extractQuickTakeaways(post),
          contentMarkdown: data.contentMarkdown || post.content_markdown,
          cachedAt: Date.now(),
        };

        setPaCache((prev) => {
          const next = { ...prev, [post.id]: payload };
          writePaTranslationCache(next);
          return next;
        });
      } catch {
        setTranslationError(dict.sikhstacks.translationError);
      } finally {
        setTranslatingId((curr) => (curr === post.id ? null : curr));
      }
    },
    [dict.sikhstacks.translationError]
  );

  // Sync article reader language with global switcher and trigger cached/on-demand translation
  useEffect(() => {
    setArticleViewLang(lang);
    setTranslationError(null);
  }, [lang, selectedPost?.id]);

  useEffect(() => {
    if (!selectedPost || articleViewLang !== "pa") return;
    if (paCache[selectedPost.id]) return;
    if (translatingId === selectedPost.id) return;
    void requestArticleTranslation(selectedPost);
  }, [selectedPost, articleViewLang, paCache, translatingId, requestArticleTranslation]);

  useEffect(() => {
    setReadMode("full");
  }, [selectedPost?.id]);

  const toggleCardSummary = useCallback(
    (postId: string, e: React.MouseEvent) => {
      e.stopPropagation();
      setExpandedCardSummaries((prev) => ({
        ...prev,
        [postId]: !prev[postId],
      }));
    },
    []
  );

  // Hydrate persisted upvotes & bookmarks
  useEffect(() => {
    try {
      const upRaw = window.localStorage.getItem(UPVOTES_STORAGE_KEY);
      if (upRaw) setUpvotedIds(JSON.parse(upRaw) as Record<string, boolean>);
      const bmRaw = window.localStorage.getItem(BOOKMARKS_STORAGE_KEY);
      if (bmRaw) setBookmarkedIds(JSON.parse(bmRaw) as Record<string, boolean>);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleUpvote = useCallback((postId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setUpvotedIds((prev) => {
      const next = { ...prev, [postId]: !prev[postId] };
      try {
        window.localStorage.setItem(UPVOTES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const toggleBookmark = useCallback((postId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setBookmarkedIds((prev) => {
      const next = { ...prev, [postId]: !prev[postId] };
      try {
        window.localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const getUpvoteCount = useCallback(
    (postId: string) =>
      (STARTER_UPVOTE_COUNTS[postId] || 1) + (upvotedIds[postId] ? 1 : 0),
    [upvotedIds]
  );

  // Auto-open composer when returning from sign-in with ?compose=1
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("compose") === "1" && user) {
      setIsComposerOpen(true);
      setShowSignInPrompt(false);
    }
  }, [user]);

  // Composer state
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [postType, setPostType] = useState<SikhStacksPostType>("Research & Essay");
  const [sourceName, setSourceName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [contentMarkdown, setContentMarkdown] = useState("");
  const [previewMode, setPreviewMode] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const resetComposerFields = useCallback(() => {
    setEditingArticleId(null);
    setTitle("");
    setSummary("");
    setPostType("Research & Essay");
    setSourceName("");
    setSourceUrl("");
    setCoverImageUrl("");
    setContentMarkdown("");
    setPreviewMode(false);
    setStatusMessage(null);
  }, []);

  const handleOpenComposer = () => {
    if (isComposerOpen) {
      setIsComposerOpen(false);
      resetComposerFields();
      return;
    }
    if (!user) {
      setShowSignInPrompt((prev) => !prev);
      return;
    }
    setShowSignInPrompt(false);
    resetComposerFields();
    setIsComposerOpen(true);
  };

  useEffect(() => {
    if (isComposerOpen && isMobileViewport && composerSheetRef.current) {
      composerSheetRef.current.scrollTop = 0;
    }
  }, [isComposerOpen, isMobileViewport]);

  const loadPostsAndCounts = useCallback(async () => {
    setLoading(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 6000);
    try {
      const [articlesRes, countsRes] = await Promise.all([
        fetch("/api/articles", { cache: "no-store", signal: controller.signal }),
        fetch("/api/post-comments?counts=true", {
          cache: "no-store",
          signal: controller.signal,
        }),
      ]);
      const articlesData = await articlesRes.json().catch(() => null);
      const countsData = await countsRes.json().catch(() => null);

      if (articlesData?.ok && Array.isArray(articlesData.articles)) {
        setDbPosts(
          (articlesData.articles as ArticleRecord[]).filter((p) =>
            Boolean(p?.id)
          )
        );
      }
      if (countsData?.ok && countsData.counts && typeof countsData.counts === "object") {
        setCommentCounts(countsData.counts as Record<string, number>);
      }
    } catch {
      // ignore transient or aborted error — curated starters remain displayed
    } finally {
      window.clearTimeout(timeoutId);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPostsAndCounts();
  }, [loadPostsAndCounts]);

  const handleCommentCountChange = useCallback((postId: string, count: number) => {
    setCommentCounts((prev) =>
      prev[postId] === count ? prev : { ...prev, [postId]: count }
    );
  }, []);

  const showingStarters = dbPosts.length === 0;
  const allPosts = useMemo(
    () => (dbPosts.length > 0 ? dbPosts : STARTER_SIKHSTACKS_ARTICLES),
    [dbPosts]
  );

  // Resolve real Firebase Storage author avatars for published posts
  useEffect(() => {
    const uids = allPosts.map((p) => p.author_id).filter(Boolean);
    if (uids.length === 0) return;
    let active = true;
    void resolveUserAvatarMap(uids, Boolean(user?.id)).then((map) => {
      if (active && Object.keys(map).length > 0) {
        setAvatarMap((prev) => ({ ...prev, ...map }));
      }
    });
    return () => {
      active = false;
    };
  }, [allPosts, user?.id]);

  const [deletingId, setDeletingId] = useState<string | null>(null);

  const canEditPost = useCallback(
    (post: ArticleRecord) => {
      if (post.id.startsWith("starter-")) return false;
      return Boolean(user?.id && post.author_id && user.id === post.author_id);
    },
    [user?.id]
  );

  const handleStartEditPost = useCallback(
    (post: ArticleRecord, e?: React.MouseEvent) => {
      e?.stopPropagation();
      if (!canEditPost(post)) return;
      setEditingArticleId(post.id);
      setTitle(post.title || "");
      setSummary(post.summary_short || "");
      const validType = SIKHSTACKS_POST_TYPES.includes(
        post.category as SikhStacksPostType
      )
        ? (post.category as SikhStacksPostType)
        : "Research & Essay";
      setPostType(validType);
      setSourceName(
        post.source_name === "SikhStacks Original" ? "" : post.source_name || ""
      );
      setSourceUrl(post.source_url || "");
      setCoverImageUrl(post.cover_image_url || "");
      setContentMarkdown(post.content_markdown || "");
      setPreviewMode(false);
      setStatusMessage(null);
      setSelectedPost(null);
      setIsComposerOpen(true);
      if (typeof window !== "undefined") {
        document
          .getElementById("sikhstacks-hub")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [canEditPost]
  );

  const canDeletePost = useCallback(
    (post: ArticleRecord) => {
      if (post.id.startsWith("starter-")) return false;
      if (isStealthAdminEmail(user?.email)) return true;
      if (typeof window !== "undefined") {
        const hasAdminToken = Boolean(
          window.localStorage.getItem("learnsikhi_admin_token_v1") ||
            window.localStorage.getItem("learnsikhi_founder_admin_v1") === "true"
        );
        if (hasAdminToken) return true;
      }
      return Boolean(user?.id && post.author_id && user.id === post.author_id);
    },
    [user]
  );

  const handleDeletePost = async (post: ArticleRecord, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!window.confirm(`Permanently delete "${post.title}" for all visitors?`)) {
      return;
    }
    setDeletingId(post.id);
    try {
      const headers: Record<string, string> = {};
      if (typeof window !== "undefined") {
        const token =
          window.localStorage.getItem("learnsikhi_admin_token_v1") ||
          (window.localStorage.getItem("learnsikhi_founder_admin_v1") === "true"
            ? "verified_founder_1313"
            : "");
        if (token) headers["x-admin-token"] = token;
      }
      const res = await fetch(
        `/api/articles/${encodeURIComponent(post.id)}`,
        {
          method: "DELETE",
          headers,
          cache: "no-store",
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not delete post.");
      }
      setDbPosts((prev) => prev.filter((p) => p.id !== post.id));
      if (selectedPost?.id === post.id) {
        setSelectedPost(null);
      }
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : "Could not delete post."
      );
    } finally {
      setDeletingId(null);
    }
  };

  const bookmarkedCount = useMemo(
    () => allPosts.filter((p) => Boolean(p?.id && bookmarkedIds[p.id])).length,
    [allPosts, bookmarkedIds]
  );

  const filteredPosts = useMemo(() => {
    const valid = allPosts.filter((p) => Boolean(p?.id));
    if (activeType === "All") return valid;
    if (activeType === "Saved") {
      return valid.filter((p) => Boolean(bookmarkedIds[p.id]));
    }
    return valid.filter(
      (p) =>
        p?.category === activeType ||
        (Array.isArray(p?.tags) && p.tags.includes(activeType))
    );
  }, [allPosts, activeType, bookmarkedIds]);

  const insertFormatting = (before: string, after = "") => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = contentMarkdown.slice(start, end) || "text";
    const next =
      contentMarkdown.slice(0, start) +
      before +
      selected +
      after +
      contentMarkdown.slice(end);
    setContentMarkdown(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(
        start + before.length,
        start + before.length + selected.length
      );
    });
  };

  const handleUploadCover = async (file: File) => {
    setUploadingCover(true);
    setStatusMessage(null);
    let tempPreview: string | null = null;
    try {
      const compressed = await compressSikhStacksCover(file);
      tempPreview = compressed.previewUrl;
      setCoverImageUrl(compressed.previewUrl);

      if (user?.id) {
        const { url } = await uploadSikhStacksCoverImage(user.id, file);
        setCoverImageUrl(url);
      } else {
        const formData = new FormData();
        formData.append("file", compressed.blob, compressed.safeName);
        const res = await fetch("/api/upload-image", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        if (!res.ok || !data?.url) {
          throw new Error(data?.error || "Cover upload failed.");
        }
        setCoverImageUrl(data.url);
      }
    } catch (err) {
      setCoverImageUrl("");
      setStatusMessage(
        err instanceof Error ? err.message : "Could not upload cover image."
      );
    } finally {
      if (tempPreview) URL.revokeObjectURL(tempPreview);
      setUploadingCover(false);
    }
  };

  const handlePublish = async () => {
    if (!title.trim() || !contentMarkdown.trim()) {
      setStatusMessage("Please add a title and essay body before publishing.");
      return;
    }

    setPublishing(true);
    setStatusMessage(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      try {
        const idToken = await getFirebaseAuth()?.currentUser?.getIdToken();
        if (idToken) headers.Authorization = `Bearer ${idToken}`;
      } catch {
        // Fallback to HTTP-only session cookie
      }

      if (editingArticleId) {
        const res = await fetch("/api/articles", {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            id: editingArticleId,
            title: title.trim(),
            summary_short:
              summary.trim() ||
              contentMarkdown.replace(/[#>*_`[\]()]/g, "").trim().slice(0, 200),
            content_markdown: contentMarkdown.trim(),
            cover_image_url: coverImageUrl.trim() || null,
            source_name: sourceName.trim() || "SikhStacks Original",
            source_url: sourceUrl.trim() || null,
            category: postType,
            tags: [postType],
          }),
        });

        const data = await res.json();
        if (!res.ok || !data?.ok || !data.article) {
          throw new Error(data?.error || "Could not update article.");
        }

        const updated = data.article as ArticleRecord;
        setDbPosts((prev) =>
          prev.map((p) => (p.id === updated.id ? updated : p))
        );
        resetComposerFields();
        setIsComposerOpen(false);
        setSelectedPost(updated);
        return;
      }

      const authorName =
        user?.email?.split("@")[0] || "Sangat Contributor";

      const res = await fetch("/api/articles", {
        method: "POST",
        headers,
        body: JSON.stringify({
          title: title.trim(),
          summary_short:
            summary.trim() ||
            contentMarkdown.replace(/[#>*_`[\]()]/g, "").trim().slice(0, 200),
          content_markdown: contentMarkdown.trim(),
          cover_image_url: coverImageUrl.trim() || null,
          author_id: user?.id || null,
          author_name: authorName,
          source_name: sourceName.trim() || "SikhStacks Original",
          source_url: sourceUrl.trim() || null,
          category: postType,
          tags: [postType],
          status: "published",
        }),
      });

      const data = await res.json();
      if (!res.ok || !data?.ok || !data.article) {
        throw new Error(data?.error || "Could not publish post.");
      }

      const created = data.article as ArticleRecord;
      setDbPosts((prev) => [created, ...prev]);

      // Non-blocking debate-friendly AI moderation check (auto-queues only genuine abuse/spam)
      void checkContentWithAiModeration({
        title: created.title,
        text: `${created.summary_short}\n\n${created.content_markdown}`,
        targetType: "sikhstacks",
        targetId: created.id,
        authorUid: user?.id || null,
        authorName,
        autoQueue: true,
      });

      resetComposerFields();
      setIsComposerOpen(false);
      setSelectedPost(created);
    } catch (err) {
      setStatusMessage(
        err instanceof Error
          ? err.message
          : editingArticleId
            ? "Could not update article."
            : "Could not publish post."
      );
    } finally {
      setPublishing(false);
    }
  };

  // Build reader view when a post is selected (desktop renders inline scrolled to top;
  // mobile < md renders as a portaled full-height 100dvh sheet so page transforms never clip it)
  let readerNode: React.ReactNode = null;
  if (selectedPost) {
    const cachedTranslation = paCache[selectedPost.id];
    const showingPunjabi = articleViewLang === "pa" && Boolean(cachedTranslation);
    const isTranslating = translatingId === selectedPost.id;
    const displayTitle = showingPunjabi
      ? cachedTranslation!.title
      : selectedPost.title;
    const displaySummary = showingPunjabi
      ? cachedTranslation!.summary
      : selectedPost.summary_short;
    const displayTakeaways = showingPunjabi
      ? cachedTranslation!.takeaways
      : extractQuickTakeaways(selectedPost);
    const displayMarkdown = showingPunjabi
      ? cachedTranslation!.contentMarkdown
      : selectedPost.content_markdown;

    readerNode = (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        className="w-full max-w-3xl mx-auto space-y-6 md:space-y-8 min-w-0"
      >
        <div
          style={{
            backgroundColor: isMobileViewport ? "var(--bg-primary)" : undefined,
            borderColor: "var(--border-subtle)",
          }}
          className="sticky top-0 z-20 -mx-3.5 px-3.5 py-2.5 backdrop-blur-xl border-b md:static md:mx-0 md:px-0 md:py-0 md:border-b-0 md:backdrop-blur-none flex flex-wrap items-center justify-between gap-2.5"
        >
          <button
            type="button"
            onClick={() => setSelectedPost(null)}
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 sm:py-1.5 text-xs sm:text-sm font-medium hover:border-[var(--accent-primary)] transition-colors duration-150"
          >
            <ArrowLeft className="w-4 h-4" />
            {dict.sikhstacks.backToList}
          </button>

          <div className="flex items-center gap-2">
            <span
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--accent-text)",
              }}
              className="hidden sm:inline-block rounded-md border px-2.5 py-1 text-xs font-semibold"
            >
              {translateCategory(lang, selectedPost.category)}
            </span>
            {canEditPost(selectedPost) && (
              <button
                type="button"
                onClick={(e) => handleStartEditPost(selectedPost, e)}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--brand-pill-border, var(--border-subtle))",
                  color: "var(--accent-text, var(--accent-primary))",
                }}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 sm:py-1 text-xs font-semibold hover:border-[var(--accent-primary)] transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit
              </button>
            )}
            {canDeletePost(selectedPost) && (
              <button
                type="button"
                disabled={deletingId === selectedPost.id}
                onClick={(e) => void handleDeletePost(selectedPost, e)}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 px-3 py-1.5 sm:py-1 text-xs font-semibold text-red-500 hover:bg-red-500/10 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deletingId === selectedPost.id ? "Deleting…" : dict.sikhstacks.delete}
              </button>
            )}
          </div>
        </div>

        <article
          lang={showingPunjabi ? "pa" : undefined}
          style={{
            backgroundColor: "var(--card-bg)",
            borderColor: "var(--card-border)",
          }}
          className="rounded-2xl border overflow-hidden min-w-0 max-w-full"
        >
          {selectedPost.cover_image_url && (
            <div
              className="relative w-full aspect-[16/9] sm:aspect-[21/9] max-h-80 overflow-hidden border-b"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--card-border)",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={selectedPost.cover_image_url}
                alt={displayTitle}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/25" />
              <div className="absolute bottom-4 left-6 right-6 flex flex-wrap items-center justify-between gap-2 text-xs text-white">
                <span className="rounded-full border border-amber-300/45 bg-black/55 px-3 py-1 font-bold uppercase tracking-wider text-amber-200 backdrop-blur-md">
                  {translateCategory(lang, selectedPost.category)}
                </span>
                <span className="rounded-full border border-white/25 bg-black/55 px-3 py-1 font-semibold backdrop-blur-md">
                  {estimateReadMinutes(selectedPost.content_markdown)} {dict.sikhstacks.minRead}
                </span>
              </div>
            </div>
          )}

          <div className="p-4 sm:p-10 md:p-12 space-y-6 sm:space-y-8 min-w-0">
            <header
              style={{ borderColor: "var(--border-subtle)" }}
              className="space-y-4 border-b pb-6 min-w-0"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--accent-text)",
                  }}
                  className="rounded-md border px-2.5 py-0.5 font-semibold"
                >
                  {translateCategory(lang, selectedPost.category)}
                </span>
                {selectedPost.source_name && (
                  <span
                    style={{
                      color: "var(--theme-text-muted)",
                    }}
                    className="font-medium break-words"
                  >
                    · {selectedPost.source_name}
                  </span>
                )}
              </div>

              <h2 className="font-serif text-2xl sm:text-4xl font-bold leading-tight tracking-tight break-words [overflow-wrap:anywhere]">
                {displayTitle}
              </h2>

              {displaySummary && (
                <p
                  style={{ color: "var(--theme-text-muted)" }}
                  className="text-base sm:text-lg leading-relaxed break-words [overflow-wrap:anywhere]"
                >
                  {displaySummary}
                </p>
              )}

              <div
                style={{ color: "var(--theme-text-muted)" }}
                className="flex flex-wrap items-center justify-between gap-2.5 text-xs font-medium pt-1"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const av = selectedPost.author_id
                        ? avatarMap[selectedPost.author_id]
                        : undefined;
                      openProfileCard({
                        uid: selectedPost.author_id || null,
                        displayName: selectedPost.author_name,
                        avatarPreset: av?.avatarPreset || "khanda-crest",
                        customAvatarUrl: av?.avatarUrl || null,
                      });
                    }}
                    style={{ color: "var(--text-primary)" }}
                    className="inline-flex items-center gap-2 font-semibold hover:underline hover:text-[#C59B27] transition-colors"
                  >
                    <SikhHeritageAvatar
                      preset={
                        (selectedPost.author_id &&
                          avatarMap[selectedPost.author_id]?.avatarPreset) ||
                        "khanda-crest"
                      }
                      customDataUrl={
                        (selectedPost.author_id &&
                          avatarMap[selectedPost.author_id]?.avatarUrl) ||
                        null
                      }
                      size="sm"
                      className="!h-6 !w-6 !rounded-full !border"
                    />
                    <span>{selectedPost.author_name}</span>
                  </button>
                  <span>·</span>
                  <span>{formatShortDate(selectedPost.created_at)}</span>
                  {selectedPost.edited_at && (
                    <>
                      <span>·</span>
                      <span
                        title={new Date(selectedPost.edited_at).toLocaleString()}
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--theme-text-muted)",
                        }}
                        className="rounded-md border px-2 py-0.5 text-[10px] font-semibold"
                      >
                        Edited {formatShortDate(selectedPost.edited_at)}
                      </span>
                    </>
                  )}
                  <span>·</span>
                  <span>
                    {estimateReadMinutes(selectedPost.content_markdown)} min read
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleUpvote(selectedPost.id)}
                    aria-pressed={Boolean(upvotedIds[selectedPost.id])}
                    style={{
                      backgroundColor: upvotedIds[selectedPost.id]
                        ? "rgba(197, 155, 39, 0.16)"
                        : "var(--bg-tertiary)",
                      borderColor: upvotedIds[selectedPost.id]
                        ? "var(--accent-primary)"
                        : "var(--border-subtle)",
                      color: upvotedIds[selectedPost.id]
                        ? "var(--accent-text, var(--accent-primary))"
                        : "var(--text-primary)",
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors"
                  >
                    <ArrowBigUp
                      className={`w-3.5 h-3.5 ${
                        upvotedIds[selectedPost.id] ? "fill-current" : ""
                      }`}
                    />
                    <span>{getUpvoteCount(selectedPost.id)}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleBookmark(selectedPost.id)}
                    aria-pressed={Boolean(bookmarkedIds[selectedPost.id])}
                    style={{
                      backgroundColor: bookmarkedIds[selectedPost.id]
                        ? "rgba(197, 155, 39, 0.16)"
                        : "var(--bg-tertiary)",
                      borderColor: bookmarkedIds[selectedPost.id]
                        ? "var(--accent-primary)"
                        : "var(--border-subtle)",
                      color: bookmarkedIds[selectedPost.id]
                        ? "var(--accent-text, var(--accent-primary))"
                        : "var(--text-primary)",
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors"
                  >
                    <Bookmark
                      className={`w-3.5 h-3.5 ${
                        bookmarkedIds[selectedPost.id] ? "fill-current" : ""
                      }`}
                    />
                    <span>
                      {bookmarkedIds[selectedPost.id]
                        ? dict.sikhstacks.saved
                        : dict.sikhstacks.save}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setReshareTarget({
                        target_type: "sikhstacks",
                        target_id: selectedPost.id,
                        target_title: selectedPost.title,
                        target_summary: selectedPost.summary_short,
                        target_image_url: selectedPost.cover_image_url,
                        target_author_name: selectedPost.author_name,
                        target_author_id: selectedPost.author_id,
                        target_category: selectedPost.category,
                      })
                    }
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold hover:border-[var(--accent-primary)] transition-colors duration-150"
                  >
                    <Repeat2 className="w-3.5 h-3.5" />
                    {dict.sikhstacks.reshare}
                  </button>

                  <ReportContentButton
                    targetType="sikhstacks"
                    targetId={selectedPost.id}
                    targetTitle={selectedPost.title}
                    contentExcerpt={selectedPost.summary_short || selectedPost.content_markdown.slice(0, 300)}
                    targetAuthorUid={selectedPost.author_id}
                    targetAuthorName={selectedPost.author_name}
                  />
                </div>
              </div>

              {selectedPost.source_url && (
                <div className="pt-2">
                  <a
                    href={selectedPost.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--accent-text)",
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150 hover:border-[var(--accent-primary)]"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>
                      {selectedPost.source_name &&
                      selectedPost.source_name !== "SikhStacks Original"
                        ? selectedPost.source_name
                        : "Visit External Link"}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </header>

            {/* Interactive Controls: Voice Helper + Quick Summary / Full Read + On-Demand ਪੰਜਾਬੀ Translation */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  role="tablist"
                  aria-label="Reading view mode"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="inline-flex rounded-full border p-1 self-start"
                >
                  {(
                    [
                      { id: "summary", label: `${dict.sikhstacks.quickSummary} (~30s)` },
                      {
                        id: "full",
                        label: `${dict.sikhstacks.fullRead} (${estimateReadMinutes(
                          selectedPost.content_markdown
                        )} min)`,
                      },
                    ] as const
                  ).map((m) => {
                    const active = readMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setReadMode(m.id)}
                        className={`relative rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                          active ? "text-[#18181B]" : "opacity-80 hover:opacity-100"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="sikhstacks-read-mode-pill"
                            transition={{
                              type: "spring",
                              stiffness: 380,
                              damping: 32,
                            }}
                            className="absolute inset-0 rounded-full bg-gradient-to-r from-[#C59B27] to-[#D97706] shadow-sm"
                          />
                        )}
                        <span className="relative z-10">{m.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* On-Demand ਪੰਜਾਬੀ Translation & Original English Toggle */}
                <div className="flex flex-wrap items-center gap-2">
                  {isTranslating ? (
                    <span
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--accent-primary)",
                        color: "var(--accent-text, var(--accent-primary))",
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold animate-pulse"
                    >
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {dict.sikhstacks.translatingToPunjabi}
                    </span>
                  ) : showingPunjabi ? (
                    <>
                      <span
                        style={{
                          backgroundColor: "rgba(197, 155, 39, 0.14)",
                          borderColor: "rgba(197, 155, 39, 0.4)",
                          color: "var(--accent-text, var(--accent-primary))",
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold font-gurmukhi"
                      >
                        <Languages className="h-3.5 w-3.5" />
                        {dict.sikhstacks.translatedBadge}
                      </span>
                      <button
                        type="button"
                        onClick={() => setArticleViewLang("en")}
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold hover:border-[var(--accent-primary)] transition-colors"
                      >
                        {dict.sikhstacks.viewOriginalEnglish}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setArticleViewLang("pa");
                        if (!cachedTranslation) {
                          void requestArticleTranslation(selectedPost);
                        }
                      }}
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--brand-pill-border, var(--border-subtle))",
                        color: "var(--accent-text, var(--accent-primary))",
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold hover:border-[var(--accent-primary)] transition-colors"
                    >
                      <Languages className="h-3.5 w-3.5" />
                      {cachedTranslation
                        ? dict.sikhstacks.viewPunjabiTranslation
                        : dict.sikhstacks.translateToPunjabi}
                    </button>
                  )}
                </div>
              </div>

              {translationError && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs">
                  <span style={{ color: "var(--text-primary)" }}>
                    {translationError}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setArticleViewLang("pa");
                      void requestArticleTranslation(selectedPost);
                    }}
                    className="font-bold text-[#C59B27] hover:underline"
                  >
                    {dict.sikhstacks.retryTranslation}
                  </button>
                </div>
              )}

              <VoiceReaderBar
                title={displayTitle}
                text={`${displayTitle}. ${displaySummary || ""}. ${
                  readMode === "summary"
                    ? displayTakeaways.join(". ")
                    : displayMarkdown
                }`}
                sourceKey={`${selectedPost.id}-${readMode}-${showingPunjabi ? "pa" : "en"}`}
                label={dict.sikhstacks.listenToArticle}
              />
            </div>

            {isTranslating ? (
              <div
                aria-live="polite"
                aria-busy="true"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--brand-pill-border, var(--border-subtle))",
                }}
                className="rounded-2xl border p-6 sm:p-8 space-y-4 overflow-hidden relative"
              >
                <div className="flex items-center gap-2 text-xs font-bold text-[#C59B27]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span lang="pa" className="font-gurmukhi">
                    {dict.sikhstacks.translatingToPunjabi}
                  </span>
                </div>
                <div className="space-y-3 animate-pulse">
                  <div className="h-5 w-3/4 rounded-lg bg-[#C59B27]/15" />
                  <div className="h-4 w-full rounded-lg bg-black/10 dark:bg-white/10" />
                  <div className="h-4 w-11/12 rounded-lg bg-black/10 dark:bg-white/10" />
                  <div className="h-4 w-5/6 rounded-lg bg-black/10 dark:bg-white/10" />
                  <div className="h-4 w-full rounded-lg bg-black/10 dark:bg-white/10" />
                  <div className="h-4 w-2/3 rounded-lg bg-black/10 dark:bg-white/10" />
                </div>
              </div>
            ) : readMode === "summary" ? (
              <div
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--brand-pill-border, var(--border-subtle))",
                }}
                className="rounded-2xl border p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#C59B27]">
                    <Sparkles className="h-3.5 w-3.5" />
                    {dict.sikhstacks.keyTakeaways}
                  </span>
                  <button
                    type="button"
                    onClick={() => setReadMode("full")}
                    className="text-xs font-bold text-[#C59B27] hover:underline"
                  >
                    {dict.sikhstacks.switchToFullRead}
                  </button>
                </div>
                <ul className="space-y-2.5 text-sm sm:text-base leading-relaxed">
                  {displayTakeaways.map((point, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-2 w-2 rounded-full bg-[#C59B27] shrink-0" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="max-w-none">
                <ArticleMarkdownRenderer content={displayMarkdown} />
              </div>
            )}

            <footer
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-xl border p-4 sm:p-5 space-y-1 text-xs sm:text-sm"
            >
              <p
                style={{ color: "var(--theme-text-muted)" }}
                className="text-[11px] font-semibold uppercase tracking-[0.16em]"
              >
                {dict.sikhstacks.sourceAttribution}
              </p>
              <p>
                <strong>{dict.sikhstacks.citedReference}</strong>{" "}
                {selectedPost.source_name || "SikhStacks Original"}
              </p>
              {selectedPost.source_url && (
                <div className="pt-2">
                  <a
                    href={selectedPost.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--accent-text)",
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150 hover:border-[var(--accent-primary)]"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>
                      {selectedPost.source_name &&
                      selectedPost.source_name !== "SikhStacks Original"
                        ? selectedPost.source_name
                        : "Open External Link"}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </footer>
          </div>
        </article>

        {/* Threaded Reddit-Style Discussion beneath every SikhStacks post */}
        <ThreadedComments
          postId={selectedPost.id}
          onCountChange={(count) =>
            handleCommentCountChange(selectedPost.id, count)
          }
        />

        {reshareTarget && (
          <ReshareModal
            target={reshareTarget}
            onClose={() => setReshareTarget(null)}
          />
        )}
      </motion.div>
    );
  }

  if (selectedPost && !isMobileViewport && readerNode) {
    return readerNode;
  }

  const composerBody = (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      style={{
        backgroundColor: "var(--card-bg)",
        borderColor: "var(--card-border)",
      }}
      className="w-full max-w-3xl mx-auto rounded-2xl border p-4 sm:p-10 space-y-6 min-w-0"
    >
            <div
              className="flex flex-wrap items-center justify-between gap-3 border-b pb-4"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="space-y-0.5">
                <p
                  style={{ color: "var(--theme-text-muted)" }}
                  className="text-[11px] font-semibold uppercase tracking-[0.16em]"
                >
                  SikhStacks Writer Studio
                </p>
                <h3 className="font-serif text-xl font-bold">
                  {editingArticleId
                    ? "Edit Your SikhStacks Essay"
                    : "Publish an Essay, Book Note, or Showcase"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewMode((p) => !p)}
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-tertiary)",
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium hover:border-[var(--accent-primary)]"
              >
                <Eye className="w-3.5 h-3.5" />
                {previewMode ? "Edit Markdown" : "Preview"}
              </button>
            </div>

            {/* Post Category Selector */}
            <div className="space-y-2">
              <label
                style={{ color: "var(--theme-text-muted)" }}
                className="text-xs font-medium"
              >
                Category
              </label>
              <div className="flex flex-wrap gap-1.5">
                {SIKHSTACKS_POST_TYPES.map((type) => {
                  const active = postType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setPostType(type)}
                      style={
                        active
                          ? {
                              backgroundColor: "var(--text-primary)",
                              color: "var(--bg-primary)",
                              borderColor: "var(--text-primary)",
                            }
                          : {
                              backgroundColor: "var(--bg-tertiary)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--theme-text-muted)",
                            }
                      }
                      className="px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors duration-150"
                    >
                      {type}
                    </button>
                  );
                })}
              </div>
            </div>

            {previewMode ? (
              <div
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-xl border p-6 sm:p-8 space-y-5"
              >
                <h2 className="font-serif text-3xl font-bold">
                  {title || "Untitled Essay"}
                </h2>
                {summary && (
                  <p
                    style={{ color: "var(--theme-text-muted)" }}
                    className="text-base"
                  >
                    {summary}
                  </p>
                )}
                <ArticleMarkdownRenderer
                  content={
                    contentMarkdown ||
                    "_Start writing to preview your formatted essay._"
                  }
                />
              </div>
            ) : (
              <div className="space-y-4">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Title…"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                  className="w-full rounded-xl border px-4 py-3 font-serif text-xl sm:text-2xl font-bold focus:outline-none"
                />

                <input
                  type="text"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Short subtitle or 2-line preview…"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                  className="w-full rounded-xl border px-4 py-2.5 text-sm focus:outline-none"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      style={{ color: "var(--theme-text-muted)" }}
                      className="block text-[11px] font-medium"
                    >
                      External Link (Website, Book, Substack, or Repo) — optional
                    </label>
                    <input
                      type="url"
                      value={sourceUrl}
                      onChange={(e) => setSourceUrl(e.target.value)}
                      placeholder="https://…"
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                      className="w-full rounded-lg border px-3.5 py-2 text-sm focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      style={{ color: "var(--theme-text-muted)" }}
                      className="block text-[11px] font-medium"
                    >
                      Link Label / Source Name — optional
                    </label>
                    <input
                      type="text"
                      value={sourceName}
                      onChange={(e) => setSourceName(e.target.value)}
                      placeholder="e.g., My Substack, GitHub Repo, Book Title"
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                      className="w-full rounded-lg border px-3.5 py-2 text-sm focus:outline-none"
                    />
                  </div>
                </div>

                {/* Minimal Formatting Bar */}
                <div
                  className="flex flex-wrap items-center justify-between gap-2 border-y py-2"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="flex flex-wrap items-center gap-1">
                    {[
                      { label: "Heading", before: "## ", after: "" },
                      { label: "Bold", before: "**", after: "**" },
                      { label: "Italic", before: "_", after: "_" },
                      { label: "Quote", before: "> ", after: "" },
                      { label: "Gurmukhi", before: "> **", after: "**" },
                    ].map((tool) => (
                      <button
                        key={tool.label}
                        type="button"
                        onClick={() => insertFormatting(tool.before, tool.after)}
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-tertiary)",
                        }}
                        className="rounded-md border px-2.5 py-1 text-xs font-medium hover:border-[var(--accent-primary)]"
                      >
                        {tool.label}
                      </button>
                    ))}
                  </div>

                  <div>
                    <input
                      ref={coverInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (file) void handleUploadCover(file);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => coverInputRef.current?.click()}
                      disabled={uploadingCover}
                      title="JPG, PNG, or WebP (max 3MB)"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-tertiary)",
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium hover:border-[var(--accent-primary)]"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      {uploadingCover
                        ? "Uploading…"
                        : coverImageUrl
                        ? "Change Cover (max 3MB)"
                        : "Upload Cover Image (JPG/PNG/WebP · max 3MB)"}
                    </button>
                  </div>
                </div>

                {coverImageUrl && (
                  <div
                    className="relative rounded-xl overflow-hidden max-h-52 border"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={coverImageUrl}
                      alt="Cover preview"
                      loading="lazy"
                      decoding="async"
                      className="w-full h-52 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setCoverImageUrl("")}
                      className="absolute top-2 right-2 rounded-md bg-black/75 text-white px-2.5 py-1 text-xs font-medium"
                    >
                      Remove
                    </button>
                  </div>
                )}

                <textarea
                  ref={textareaRef}
                  rows={12}
                  value={contentMarkdown}
                  onChange={(e) => setContentMarkdown(e.target.value)}
                  placeholder="Write in clean Markdown or Gurmukhi…"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                  className="w-full rounded-xl border px-4 py-3.5 text-base leading-relaxed focus:outline-none"
                />
              </div>
            )}

            {statusMessage && (
              <p
                style={{ color: "var(--accent-text)" }}
                className="text-xs font-medium"
              >
                {statusMessage}
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setIsComposerOpen(false);
                  resetComposerFields();
                }}
                style={{ borderColor: "var(--border-subtle)" }}
                className="rounded-lg border px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={publishing}
                onClick={() => void handlePublish()}
                style={{
                  backgroundColor: "var(--accent-primary)",
                  color: "var(--cta-text)",
                }}
                className="inline-flex items-center gap-2 rounded-lg px-5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {publishing
                  ? editingArticleId
                    ? "Saving…"
                    : "Publishing…"
                  : editingArticleId
                    ? "Save Changes"
                    : "Publish Post"}
              </button>
            </div>
          </motion.div>
  );

  return (
    <section id="sikhstacks-hub" className="space-y-6 min-w-0 max-w-full">
      {/* Editorial Section Header + Open Community "+ Contribute / Write on SikhStacks" CTA */}
      <div
        className="flex flex-col gap-4 border-b pb-4 min-w-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
          <div className="space-y-0.5 min-w-0">
            <h2 className="font-serif text-xl sm:text-2xl font-bold tracking-tight break-words [overflow-wrap:anywhere]">
              {dict.sikhstacks.heading}
            </h2>
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-xs sm:text-sm break-words"
            >
              {dict.sikhstacks.subheading}
            </p>
          </div>

          <button
            type="button"
            onClick={handleOpenComposer}
            style={
              isComposerOpen
                ? {
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }
                : {
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                  }
            }
            className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs sm:text-sm font-semibold border border-transparent transition-opacity duration-150 hover:opacity-95 shrink-0"
          >
            {isComposerOpen ? (
              <>
                <X className="w-4 h-4" />
                {dict.sikhstacks.closeStudio}
              </>
            ) : (
              <>
                <PenLine className="w-4 h-4" />
                {dict.sikhstacks.contributeCta}
              </>
            )}
          </button>
        </div>

        {/* Smooth Sign-In Prompt for Signed-Out Visitors */}
        <AnimatePresence>
          {showSignInPrompt && !user && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-0.5 min-w-0">
                <p className="text-sm font-semibold">
                  {dict.sikhstacks.signInToPublishTitle}
                </p>
                <p
                  style={{ color: "var(--theme-text-muted)" }}
                  className="text-xs"
                >
                  {dict.sikhstacks.signInToPublishDesc}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Link
                  href="/login?next=%2F%3Fcompose%3D1"
                  style={{
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                  }}
                  className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold hover:opacity-95"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  {dict.sikhstacks.signInToWrite}
                </Link>
                <button
                  type="button"
                  onClick={() => setShowSignInPrompt(false)}
                  style={{ borderColor: "var(--border-subtle)" }}
                  className="min-h-[44px] sm:min-h-0 rounded-lg border px-3 py-2 text-xs font-medium"
                >
                  {dict.sikhstacks.dismiss}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Horizontal single-row swipeable category pills on mobile */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0">
          <div className="flex flex-nowrap overflow-x-auto no-scrollbar -mx-3.5 px-3.5 sm:mx-0 sm:px-0 sm:flex-wrap items-center gap-1.5">
            {["All", ...SIKHSTACKS_POST_TYPES, "Saved"].map((type) => {
              const active = activeType === type;
              const label =
                type === "Saved"
                  ? `${dict.sikhstacks.filterSaved} (${bookmarkedCount})`
                  : translateCategory(lang, type);
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => setActiveType(type)}
                  style={
                    active
                      ? {
                          backgroundColor: "var(--text-primary)",
                          color: "var(--bg-primary)",
                          borderColor: "var(--text-primary)",
                        }
                      : {
                          backgroundColor: "transparent",
                          borderColor: "var(--border-subtle)",
                          color: "var(--theme-text-muted)",
                        }
                  }
                  className="shrink-0 min-h-[44px] sm:min-h-0 px-3.5 py-2 sm:px-3 sm:py-1.5 rounded-lg text-xs font-medium border transition-colors duration-150 hover:text-[var(--text-primary)]"
                >
                  {label}
                </button>
              );
            })}
          </div>

          {showingStarters && !loading && (
            <span
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--brand-pill-border, var(--border-subtle))",
                color: "var(--accent-text, var(--accent-primary))",
              }}
              className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold shrink-0"
            >
              <Sparkles className="h-3 w-3" />
              {dict.sikhstacks.curatedStarterBadge}
            </span>
          )}
        </div>
      </div>

      {/* Distraction-Free SikhStacks Writer Studio (Inline on Desktop, Full-Height Portal Sheet on Mobile) */}
      {isComposerOpen && isMobileViewport ? (
        <ModalPortal lockScroll>
          <div
            ref={composerSheetRef}
            role="dialog"
            aria-modal="true"
            aria-label="SikhStacks Writer Studio"
            style={{
              backgroundColor: "var(--bg-primary)",
              color: "var(--text-primary)",
            }}
            className="fixed inset-0 z-[100] h-[100dvh] w-full overflow-y-auto overscroll-contain p-3.5 pb-[calc(env(safe-area-inset-bottom)+2rem)]"
          >
            {composerBody}
          </div>
        </ModalPortal>
      ) : (
        <AnimatePresence>{isComposerOpen && composerBody}</AnimatePresence>
      )}

      {/* Full-Height Mobile Reader Sheet Portal */}
      {selectedPost && isMobileViewport && readerNode && (
        <ModalPortal lockScroll>
          <div
            ref={readerSheetRef}
            role="dialog"
            aria-modal="true"
            aria-label={selectedPost.title}
            style={{
              backgroundColor: "var(--bg-primary)",
              color: "var(--text-primary)",
            }}
            className="fixed inset-0 z-[100] h-[100dvh] w-full overflow-y-auto overscroll-contain px-3.5 pb-[calc(env(safe-area-inset-bottom)+5rem)]"
          >
            {readerNode}
          </div>
        </ModalPortal>
      )}

      {/* Substack-Style Editorial Feed */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-xl border p-6 space-y-3 animate-pulse"
            >
              <div className="h-3.5 w-28 rounded bg-current opacity-10" />
              <div className="h-6 w-3/4 rounded bg-current opacity-10" />
              <div className="h-4 w-full rounded bg-current opacity-10" />
            </div>
          ))}
        </div>
      ) : filteredPosts.length === 0 ? (
        <div
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
          className="rounded-2xl border p-8 sm:p-10 text-center space-y-3"
        >
          <p className="font-serif text-xl font-bold">
            No posts yet — click Start Writing to create the first one
          </p>
          <p
            style={{ color: "var(--theme-text-muted)" }}
            className="text-sm max-w-md mx-auto"
          >
            Share an essay, Gurmat vichaar, book showcase, or Sikh community
            initiative directly with the Sangat.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={handleOpenComposer}
              style={{
                backgroundColor: "var(--accent-primary)",
                color: "var(--cta-text)",
              }}
              className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold"
            >
              <PenLine className="w-4 h-4" />
              + Contribute / Write on SikhStacks
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0 max-w-full">
          {filteredPosts.map((post) => {
            if (!post?.id) return null;
            const count = commentCounts[post.id] || 0;
            const readMins = estimateReadMinutes(post.content_markdown || "");
            return (
              <div
                key={post.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedPost(post)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedPost(post);
                  }
                }}
                style={{
                  backgroundColor: "var(--card-bg)",
                  borderColor: "var(--card-border)",
                }}
                className="theme-card theme-card-hover min-w-0 max-w-full group cursor-pointer text-left rounded-xl border overflow-hidden transition-colors duration-150 flex flex-col justify-between"
              >
                {post.cover_image_url && (
                  <div
                    className="w-full aspect-[16/9] overflow-hidden border-b"
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--card-border)",
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={post.cover_image_url}
                      alt={post.title}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.01]"
                    />
                  </div>
                )}

                <div className="p-4 sm:p-6 flex-1 min-w-0 flex flex-col justify-between gap-4 sm:gap-5">
                  <div className="space-y-2.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--accent-text)",
                        }}
                        className="rounded-md border px-2 py-0.5 font-medium"
                      >
                        {translateCategory(lang, post.category)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const av = post.author_id
                            ? avatarMap[post.author_id]
                            : undefined;
                          openProfileCard({
                            uid: post.author_id || null,
                            displayName: post.author_name,
                            avatarPreset: av?.avatarPreset || "khanda-crest",
                            customAvatarUrl: av?.avatarUrl || null,
                          });
                        }}
                        style={{ color: "var(--theme-text-muted)" }}
                        className="inline-flex items-center gap-1.5 truncate hover:underline hover:text-[var(--text-primary)]"
                      >
                        <SikhHeritageAvatar
                          preset={
                            (post.author_id &&
                              avatarMap[post.author_id]?.avatarPreset) ||
                            "khanda-crest"
                          }
                          customDataUrl={
                            (post.author_id &&
                              avatarMap[post.author_id]?.avatarUrl) ||
                            null
                          }
                          size="sm"
                          className="!h-5 !w-5 !rounded-full !border shrink-0"
                        />
                        <span className="truncate">{post.author_name}</span>
                      </button>
                      <span style={{ color: "var(--theme-text-muted)" }}>·</span>
                      <span style={{ color: "var(--theme-text-muted)" }}>
                        {formatShortDate(post.created_at)}
                      </span>
                      {post.edited_at && (
                        <span
                          title={new Date(post.edited_at).toLocaleString()}
                          style={{
                            backgroundColor: "var(--bg-tertiary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--theme-text-muted)",
                          }}
                          className="rounded border px-1.5 py-0.5 text-[10px] font-medium"
                        >
                          Edited
                        </span>
                      )}
                    </div>

                    <h3 className="font-serif text-lg sm:text-2xl font-bold leading-snug group-hover:text-[var(--accent-text)] transition-colors duration-150 break-words [overflow-wrap:anywhere]">
                      {post.title}
                    </h3>

                    {expandedCardSummaries[post.id] ? (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-xl border p-3 space-y-1.5 text-xs min-w-0"
                      >
                        <p className="font-bold uppercase tracking-wider text-[10px] text-[#C59B27]">
                          Quick Summary • {readMins} min full read
                        </p>
                        <ul className="space-y-1 leading-relaxed">
                          {extractQuickTakeaways(post)
                            .slice(0, 3)
                            .map((pt, i) => (
                              <li key={i} className="flex items-start gap-1.5 min-w-0">
                                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#C59B27] shrink-0" />
                                <span className="break-words [overflow-wrap:anywhere]">{pt}</span>
                              </li>
                            ))}
                        </ul>
                      </div>
                    ) : (
                      <p
                        style={{ color: "var(--theme-text-muted)" }}
                        className="text-sm leading-relaxed line-clamp-3 break-words [overflow-wrap:anywhere]"
                      >
                        {post.summary_short}
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={(e) => toggleCardSummary(post.id, e)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C59B27] hover:underline"
                    >
                      <Sparkles className="h-3 w-3" />
                      {expandedCardSummaries[post.id]
                        ? dict.sikhstacks.showPreview
                        : `${dict.sikhstacks.quickSummary} (${readMins}m)`}
                    </button>
                  </div>

                  <div
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--theme-text-muted)",
                    }}
                    className="flex items-center justify-between text-xs pt-3 border-t"
                  >
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={(e) => toggleUpvote(post.id, e)}
                        aria-pressed={Boolean(upvotedIds[post.id])}
                        title="Upvote article"
                        style={
                          upvotedIds[post.id]
                            ? { color: "var(--accent-text, var(--accent-primary))" }
                            : undefined
                        }
                        className="inline-flex items-center gap-1 font-semibold hover:text-[var(--accent-text)] transition-colors"
                      >
                        <ArrowBigUp
                          className={`w-4 h-4 ${
                            upvotedIds[post.id] ? "fill-current" : ""
                          }`}
                        />
                        <span>{getUpvoteCount(post.id)}</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => toggleBookmark(post.id, e)}
                        aria-pressed={Boolean(bookmarkedIds[post.id])}
                        title={
                          bookmarkedIds[post.id]
                            ? "Remove bookmark"
                            : "Save for later"
                        }
                        style={
                          bookmarkedIds[post.id]
                            ? { color: "var(--accent-text, var(--accent-primary))" }
                            : undefined
                        }
                        className="inline-flex items-center gap-1 hover:text-[var(--accent-text)] transition-colors"
                      >
                        <Bookmark
                          className={`w-3.5 h-3.5 ${
                            bookmarkedIds[post.id] ? "fill-current" : ""
                          }`}
                        />
                      </button>
                      <span className="inline-flex items-center gap-1">
                        <BookOpen className="w-3.5 h-3.5" />
                        {readMins}m
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="w-3.5 h-3.5" />
                        {count}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setReshareTarget({
                            target_type: "sikhstacks",
                            target_id: post.id,
                            target_title: post.title,
                            target_summary: post.summary_short,
                            target_image_url: post.cover_image_url,
                            target_author_name: post.author_name,
                            target_author_id: post.author_id,
                            target_category: post.category,
                          });
                        }}
                        className="inline-flex items-center gap-1 hover:text-[var(--accent-text)] font-medium transition-colors"
                      >
                        <Repeat2 className="w-3.5 h-3.5" />
                        {dict.sikhstacks.reshare}
                      </button>
                      {canEditPost(post) && (
                        <button
                          type="button"
                          onClick={(e) => handleStartEditPost(post, e)}
                          style={{ color: "var(--accent-text, var(--accent-primary))" }}
                          className="inline-flex items-center gap-1 hover:underline font-medium"
                        >
                          <Pencil className="w-3 h-3" />
                          Edit
                        </button>
                      )}
                      {canDeletePost(post) && (
                        <button
                          type="button"
                          disabled={deletingId === post.id}
                          onClick={(e) => void handleDeletePost(post, e)}
                          className="inline-flex items-center gap-1 text-red-500 hover:underline font-medium disabled:opacity-50"
                        >
                          <Trash2 className="w-3 h-3" />
                          {dict.sikhstacks.delete}
                        </button>
                      )}
                      <span
                        style={{ color: "var(--text-primary)" }}
                        className="font-semibold group-hover:underline"
                      >
                        {dict.sikhstacks.readMore}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Minimalistic Open-Source Community Platform Note */}
      <div
        style={{
          borderColor: "var(--border-subtle)",
          color: "var(--theme-text-muted)",
        }}
        className="flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-xs"
      >
        <span className="inline-flex items-center gap-1.5">
          <Code2 className="w-3.5 h-3.5" style={{ color: "var(--accent-text)" }} />
          <span>
            <strong style={{ color: "var(--text-primary)" }} className="font-semibold">
              {dict.sikhstacks.openSourceTitle}
            </strong>{" "}
            {dict.sikhstacks.openSourceDesc}
          </span>
        </span>
        <a
          href="https://github.com/satvinder612singh-png/sikhi-ai"
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: "var(--accent-text)" }}
          className="inline-flex items-center gap-1 font-medium hover:underline shrink-0"
        >
          {dict.sikhstacks.contributeGithub}
          <ArrowUpRight className="w-3.5 h-3.5" />
        </a>
      </div>
      {reshareTarget && (
        <ReshareModal
          target={reshareTarget}
          onClose={() => setReshareTarget(null)}
        />
      )}
    </section>
  );
}
