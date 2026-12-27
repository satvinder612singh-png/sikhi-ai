"use client";

import { SectionNavigation } from "@/components/discover/section-navigation";
import { SectionBar } from "@/components/layout/section-bar";
import { BrandLogo } from "@/components/brand-logo";
import "./discover/secondary-pages.css";
import { CmsEditPill } from "@/components/cms/edit-pill";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
} from "framer-motion";
import {
  LogOut,
  Mail,
  RotateCcw,
  Rows3,
  Search,
  Shield,
  Sparkles,
  Users,
} from "lucide-react";
import {
  ADD_ROW_EVENT,
  applyRestoreAllHiddenCards,
  applyRestoreHiddenCard,
  normalizePageSlug,
  usePageLayout,
} from "@/lib/page-layout-store";
import { AdaptiveBrandPill } from "@/components/adaptive-brand-pill";
import { discoveryHref } from "@/lib/discovery-links";
import { useHiddenPages } from "@/components/cms/hidden-pages";
import { isClosedHref } from "@/lib/page-visibility";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { useLocale } from "@/components/locale-provider";
import { useAuth } from "@/components/auth-provider";
import { isCmsEditSessionActive } from "@/lib/cms-edit-session";
import { useCurrentUserRole } from "@/lib/admin-command";
import { useVerifiedServerRole } from "@/lib/verified-role-client";
import { DEFAULT_CMS_NAVIGATION } from "@/lib/visual-cms";
import { useVisualCms } from "@/components/cms/visual-cms-provider";
import { SANGAT_CHAT_ENABLED } from "@/lib/public-feature-gates";
import { useSangatSocial } from "@/components/social/sangat-social-provider";
import { SikhHeritageAvatar } from "@/components/sangat/sikh-heritage-avatar";
import {
  useCmsSiteState,
  useAdminEditMode,
  pushAdminCmsPatch,
  checkVerifiedAdminStatus,
  clearAdminAuthTokens,
  getVerifiedAdminToken,
  type CmsFontFamily,
  type CmsFontScale,
  type CmsPageTransition,
  type CmsLayoutConfig,
} from "@/components/editable-heritage-image";
import {
  toggleCmsArchiveItem,
  permanentlyDeleteCmsItem,
  clampFloatingWidgetPos,
  getRegisteredCanvasNodesSnapshot,
} from "@/lib/inline-cms-helpers";

const VISITOR_THEME_KEY = "learn_sikhi_theme_v2";

function resolveDefaultThemeId(raw?: string, pageBg?: string): string | null {
  const val = (raw || "").trim().toLowerCase();
  if (val === "ivory" || val === "sunlit ivory" || val === "light") return "ivory";
  if (val === "marble" || val === "harmandir marble") return "marble";
  if (val === "indigo" || val === "midnight darbar" || val === "dark") return "indigo";
  if (val === "terracotta") return "terracotta";
  if (val === "parchment" || val === "puratan parchment") return "parchment";
  if (val === "obsidian" || val === "royal maroon") return "obsidian";

  if (pageBg && /^#[0-9a-f]{6}$/i.test(pageBg)) {
    const r = parseInt(pageBg.slice(1, 3), 16);
    const g = parseInt(pageBg.slice(3, 5), 16);
    const b = parseInt(pageBg.slice(5, 7), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance < 0.45 ? "indigo" : "ivory";
  }
  return null;
}

const focusRing =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-gold";

export function Header({ solid = false }: { solid?: boolean }) {
  const { user, signOut } = useAuth();
  const serverRole = useVerifiedServerRole(user?.id ?? null);
  const {
    isAdmin: isRoleAdmin,
    isPageEditor,
    canLiveEdit,
  } = useCurrentUserRole();
  const {
    myProfile,
    openInbox,
    totalBadgeCount,
    incomingRequests,
    memberRailOpen,
    toggleMemberRail,
    openCommandPalette,
  } = useSangatSocial();
  const { locale, setLocale, t } = useLocale();
  const translatedNavTitle = (href: string, fallback: string) => {
    if (href === "/" && fallback === "Home") return locale === "pa" ? "ਖੋਜੋ" : "Discover";
    if (href === "/publications" && fallback === "Publications") return locale === "pa" ? "ਲੇਖ ਤੇ ਕਥਾਵਾਂ" : "SikhStacks";
    if (locale !== "pa") return fallback;
    // Never override a label the Founder has renamed.
    const original = DEFAULT_CMS_NAVIGATION.find((n) => n.href === href)?.label;
    if (original !== undefined && original !== fallback) return fallback;
    switch (href) {
      case "/":
        return t("nav.home");
      case "/qna":
        return t("nav.qna");
      case "/learn":
      case "/foundations":
        return t("nav.learn");
      case "/granths":
        return t("nav.granths");
      case "/nitnem":
        return t("nav.nitnem");
      case "/dictionary":
        return t("nav.dictionary");
      case "/matriarchs":
        return t("nav.matriarchs");
      case "/games":
        return t("nav.games");
      case "/news":
        return t("nav.news");
      default:
        return fallback;
    }
  };
  const cms = useCmsSiteState();
  const [liveEditMode, setLiveEditMode] = useAdminEditMode();
  const {
    navigation: cmsNavigation,
    editMode: visualCmsEditMode,
    setEditMode: setVisualCmsEditMode,
    canEdit: canUseVisualCms,
  } = useVisualCms();
  const closed = useHiddenPages(), pathname = usePathname();
  const discoverShell =
    !/^\/(admin|granths\/read)(\/|$)/.test(pathname);
  const headerLinks = (() => {
    const mapped = cmsNavigation
      .filter(
        (item) =>
          item.visible &&
          (item.location === "header" || item.location === "both") &&
          !isClosedHref(item.href, closed)
      )
      .sort((a, b) => a.order - b.order)
      .map((item) => ({ href: item.href, title: item.label, sub: item.sub }));
    if (discoverShell && mapped[0]?.href === "/" && !mapped.some(item => item.href.includes("sikhinterest"))) {
      mapped.splice(1, 0, { href: "/sikhinterest", title: locale === "pa" ? "ਸਿੱਖ ਇੰਟਰਸਟ" : "SikhInterest", sub: undefined });
    }
    // The CMS list is the single source of truth. There is deliberately no
    // hardcoded fallback here, so removed menu items cannot come back.
    return mapped;
  })();
  const activePageSlug = normalizePageSlug(pathname);
  // Signing in returns to the page you were on (never loops back to the sign-in page itself).
  const loginHref = pathname && pathname !== "/" && !pathname.startsWith("/login") && !pathname.startsWith("/auth") ? `/login?next=${encodeURIComponent(pathname)}` : "/login";
  const {
    layout: pageLayout,
    hasDraft: hasLayoutDraft,
    publishState: layoutPublishState,
    saving: layoutSaving,
    mutateLayout,
    publishDraft: publishLayoutDraft,
    discardDraft: discardLayoutDraft,
    canUndo,
    canRedo,
    undoLayout,
    redoLayout,
    restoreLayoutVersion,
    saveError: layoutSaveError,
  } = usePageLayout(activePageSlug);
  const [studioTab, setStudioTab] = useState<"layout" | "style" | "ai">("layout");
  const [isHistoryDrawerOpen, setIsHistoryDrawerOpen] = useState(false);
  const [confirmRestoreIdx, setConfirmRestoreIdx] = useState<number | null>(null);
  const [pendingStyleDraft, setPendingStyleDraft] = useState<{
    patch: Partial<CmsLayoutConfig>;
    label: string;
  } | null>(null);
  const [pendingAiDraft, setPendingAiDraft] = useState<{
    summary: string;
    patch: Partial<typeof cms>;
    engine: string;
  } | null>(null);
  const colorDebounceRef = useRef<number | null>(null);
  const hiddenLayoutCards = Object.entries(pageLayout.cardOverrides || {})
    .filter(([, ov]) => ov?.hidden === true)
    .map(([id, ov]) => ({
      id,
      title: ov?.title || cms.topicEdits?.[id]?.title || id,
    }));
  const prefersReducedMotion = useReducedMotion();
  const { scrollY, scrollYProgress } = useScroll();
  const [isScrolled, setIsScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useMotionValueEvent(scrollY, "change", (latest) => {
    const next = latest > 40;
    setIsScrolled((prev) => (prev === next ? prev : next));
  });
  const [isVerifiedAdmin, setIsVerifiedAdmin] = useState(false);
  const [isAdminBarOpen, setIsAdminBarOpen] = useState(false);
  const [isHiddenDrawerOpen, setIsHiddenDrawerOpen] = useState(false);
  const [confirmDrawerDeleteId, setConfirmDrawerDeleteId] = useState<string | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);

  // Dynamically broadcast the actual sticky header height (collapsed OR full expanded Admin Studio toolbar)
  // so sticky sidebars (e.g. /admin) always sit cleanly below it with zero overlap.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const el = headerRef.current;
    if (!el) return;
    const syncHeight = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      document.documentElement.style.setProperty("--site-header-height", `${h}px`);
    };
    syncHeight();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(syncHeight);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", syncHeight);
    return () => window.removeEventListener("resize", syncHeight);
  }, [isAdminBarOpen, isHiddenDrawerOpen, open]);
  const [adminSaving, setAdminSaving] = useState<string | null>(null);
  const [aiCommand, setAiCommand] = useState("");
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [aiOutput, setAiOutput] = useState<{
    summary: string;
    prompt: string;
    engine: string;
    wroteTaskFile: boolean;
  } | null>(null);
  const menuId = useId();

  const layoutCfg: CmsLayoutConfig = cms.layoutConfig || {};
  const deletedSet = new Set(Array.isArray(cms.deletedIds) ? cms.deletedIds : []);
  const archivedIds = (Array.isArray(cms.archivedIds) ? cms.archivedIds : []).filter(
    (id) => !deletedSet.has(id)
  );

  const resolveHiddenItemLabel = (id: string): string => {
    const editedTitle = cms.topicEdits?.[id]?.title;
    if (editedTitle) return editedTitle;
    for (const list of Object.values(cms.customTopics || {})) {
      const found = Array.isArray(list) ? list.find((t) => t.id === id) : undefined;
      if (found?.title) return found.title;
    }
    return id;
  };

  useEffect(() => {
    if (canUseVisualCms && !visualCmsEditMode && liveEditMode && !isCmsEditSessionActive()) setLiveEditMode(false);
  }, [canUseVisualCms, visualCmsEditMode, liveEditMode, setLiveEditMode]);

  const hasFullAdminAccess = Boolean(user && (isVerifiedAdmin || isRoleAdmin));
  const hasPageEditorAccess = Boolean(
    user && !hasFullAdminAccess && isPageEditor
  );
  const hasAdminAccess = hasFullAdminAccess;
  const canShowEditStrip = hasFullAdminAccess || hasPageEditorAccess;

  useEffect(() => {
    if (!hasAdminAccess || typeof window === "undefined") return;
    const rawPos = (
      cms.sectionLayoutMap as
        | { supportWidgetPos?: { right?: unknown; bottom?: unknown } }
        | undefined
    )?.supportWidgetPos;
    if (!rawPos) return;
    const check = clampFloatingWidgetPos(rawPos.right, rawPos.bottom);
    if (check.needsHeal) {
      void pushAdminCmsPatch({
        sectionLayoutMap: {
          ...(cms.sectionLayoutMap || {}),
          supportWidgetPos: { right: 24, bottom: 24 },
        },
      });
    }
  }, [hasAdminAccess, cms.sectionLayoutMap]);

  const applyAdminLayoutPatch = async (
    patch: Partial<CmsLayoutConfig>,
    label: string
  ) => {
    setAdminSaving("Saving to Firebase...");
    const ok = await pushAdminCmsPatch({
      layoutConfig: { ...layoutCfg, ...patch },
    });

    // Also mirror theme/transition/font/color controls into authoritative `site_settings/appearance`
    // for verified Founders so changes persist across refreshes & independent sessions.
    let appearanceOk = true;
    const appearancePayload: Record<string, unknown> = {};
    if (patch.defaultSiteTheme) {
      const validThemes = new Set([
        "ivory",
        "parchment",
        "indigo",
        "emerald",
        "sapphire",
        "obsidian",
      ]);
      appearancePayload.default_theme = validThemes.has(patch.defaultSiteTheme)
        ? patch.defaultSiteTheme
        : "ivory";
      // Clear legacy color overrides when switching named theme presets
      if (patch.pageBgColor === undefined) appearancePayload.custom_bg_color = null;
      if (patch.cardBgColor === undefined) appearancePayload.custom_card_color = null;
      if (patch.bodyTextColor === undefined) appearancePayload.custom_text_color = null;
    }
    if (patch.pageTransition) {
      appearancePayload.page_transition =
        patch.pageTransition === "fade"
          ? "fade"
          : patch.pageTransition === "none"
            ? "none"
            : "slide";
    }
    if (patch.bodyScale) {
      appearancePayload.font_scale =
        patch.bodyScale === "sm"
          ? "compact"
          : patch.bodyScale === "lg" || patch.bodyScale === "xl"
            ? "comfortable"
            : "standard";
    }
    if (typeof patch.pageBgColor === "string") {
      appearancePayload.custom_bg_color = patch.pageBgColor;
    }
    if (typeof patch.cardBgColor === "string") {
      appearancePayload.custom_card_color = patch.cardBgColor;
    }
    if (typeof patch.bodyTextColor === "string") {
      appearancePayload.custom_text_color = patch.bodyTextColor;
    }

    if (
      hasFullAdminAccess &&
      Object.keys(appearancePayload).length > 0
    ) {
      try {
        const token = await getVerifiedAdminToken();
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch("/api/admin/appearance", {
          method: "POST",
          credentials: "include",
          headers,
          body: JSON.stringify(appearancePayload),
        });
        const data = await res.json().catch(() => null);
        appearanceOk = Boolean(res.ok && data?.ok);
        if (appearanceOk && data?.settings && typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("learnsikhi-appearance-updated", {
              detail: data.settings,
            })
          );
        }
      } catch {
        appearanceOk = false;
      }
    }

    const fullySaved = ok && appearanceOk;
    setAdminSaving(
      fullySaved
        ? `✓ Published live: ${label}`
        : `✗ Save failed — ${label} was NOT saved`
    );
    window.setTimeout(() => {
      setAdminSaving((curr) =>
        curr === `✓ Published live: ${label}` ? null : curr
      );
    }, 3000);
  };

  const stageStyleDraft = (patch: Partial<CmsLayoutConfig>, label: string) => {
    setPendingStyleDraft((prev) => ({
      patch: { ...(prev?.patch || {}), ...patch },
      label,
    }));
    // Preview theme/color locally in this editor's browser WITHOUT modifying published settings
    if (typeof document !== "undefined") {
      if (patch.defaultSiteTheme) {
        document.documentElement.setAttribute("data-theme", patch.defaultSiteTheme);
      }
      if (typeof patch.accentColor === "string") {
        document.documentElement.style.setProperty("--accent-primary", patch.accentColor);
      }
    }
    setAdminSaving(`Draft staged: ${label} (not published yet)`);
  };

  const discardStyleDraft = () => {
    setPendingStyleDraft(null);
    if (typeof document !== "undefined") {
      const siteDef =
        document.documentElement.getAttribute("data-site-default-theme") || "ivory";
      const userTheme = window.localStorage.getItem("learn_sikhi_theme_v2");
      document.documentElement.setAttribute("data-theme", userTheme || siteDef);
      document.documentElement.style.removeProperty("--accent-primary");
    }
    setAdminSaving("Draft discarded — restored published theme");
    window.setTimeout(() => setAdminSaving(null), 2200);
  };

  const publishAllStudioDrafts = async () => {
    setAdminSaving("Saving & publishing drafts…");
    let allOk = true;
    if (hasLayoutDraft) {
      const ok = await publishLayoutDraft();
      if (!ok) allOk = false;
    }
    if (pendingStyleDraft) {
      await applyAdminLayoutPatch(pendingStyleDraft.patch, pendingStyleDraft.label);
      setPendingStyleDraft(null);
    }
    if (pendingAiDraft) {
      const ok = await pushAdminCmsPatch(pendingAiDraft.patch);
      if (!ok) allOk = false;
      else setPendingAiDraft(null);
    }
    if (!pendingStyleDraft) {
      setAdminSaving(
        allOk ? "✓ Published live" : "✗ Publish failed — check error banner"
      );
      window.setTimeout(() => setAdminSaving(null), 2800);
    }
  };

  const discardAllStudioDrafts = () => {
    if (hasLayoutDraft) discardLayoutDraft();
    if (pendingStyleDraft) discardStyleDraft();
    if (pendingAiDraft) setPendingAiDraft(null);
    setAdminSaving("All drafts discarded");
    window.setTimeout(() => setAdminSaving(null), 2200);
  };

  const applyDebouncedColorPatch = (
    patch: Partial<CmsLayoutConfig>,
    label: string
  ) => {
    if (typeof window === "undefined") return;
    if (colorDebounceRef.current !== null) {
      window.clearTimeout(colorDebounceRef.current);
    }
    colorDebounceRef.current = window.setTimeout(() => {
      colorDebounceRef.current = null;
      stageStyleDraft(patch, label);
    }, 180);
  };

  const publishPendingAiDraft = async () => {
    if (!pendingAiDraft) return;
    setAdminSaving("Publishing draft live…");
    const applied = await pushAdminCmsPatch(pendingAiDraft.patch);
    setAdminSaving(
      applied
        ? `✓ Published draft: ${pendingAiDraft.summary}`
        : `✗ Could not publish draft — changes were NOT saved`
    );
    if (applied) {
      setPendingAiDraft(null);
    }
    window.setTimeout(() => setAdminSaving(null), 3200);
  };

  const runAiArchitect = async (
    mode: "live-layout" | "antigravity-bridge",
    overrideCommand?: string
  ) => {
    const commandText = (overrideCommand ?? aiCommand).trim() || "shuffle layout";
    setAiBusy(mode);
    setAdminSaving("⚡ AI Architect thinking...");
    try {
      const token = await getVerifiedAdminToken();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch("/api/ai-architect", {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({
          command: commandText,
          currentPath: pathname || "/",
          currentSiteState: cms,
          registeredNodes: getRegisteredCanvasNodesSnapshot(),
          mode,
          email: user?.email,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        summary?: string;
        updatedStatePatch?: Partial<typeof cms>;
        antigravityPrompt?: string;
        engine?: string;
        wroteTaskFile?: boolean;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        setAdminSaving(
          `✗ ${data?.error || `AI Architect request failed (HTTP ${res.status})`}`
        );
        setAiBusy(null);
        return;
      }

      if (mode === "live-layout" && data.updatedStatePatch) {
        // Stage AI Architect / Layout Shuffle as an explicit Draft Preview instead of blind publishing
        setPendingAiDraft({
          summary: data.summary || "Proposed layout update",
          patch: data.updatedStatePatch,
          engine: data.engine || "local",
        });
        setAdminSaving("Draft ready — review and click Publish Draft to apply live");
      } else if (mode === "antigravity-bridge") {
        const copyText = data.wroteTaskFile
          ? "Execute antigravity-task.md"
          : data.antigravityPrompt || "Execute antigravity-task.md";
        if (typeof navigator !== "undefined" && navigator.clipboard) {
          try {
            await navigator.clipboard.writeText(copyText);
          } catch {
            // clipboard blocked
          }
        }
        setAdminSaving(
          data.wroteTaskFile
            ? "🚀 Wrote antigravity-task.md & copied: Execute antigravity-task.md"
            : "🚀 Prompt copied to clipboard"
        );
      }

      setAiOutput({
        summary: data.summary || "Completed",
        prompt: data.antigravityPrompt || "",
        engine: data.engine || "local",
        wroteTaskFile: Boolean(data.wroteTaskFile),
      });
      window.setTimeout(() => setAdminSaving(null), 3200);
    } catch {
      setAdminSaving("AI Architect error");
    } finally {
      setAiBusy(null);
    }
  };

  useEffect(() => {
    let active = true;
    const syncAdminState = async () => {
      if (!user) {
        if (active) {
          setIsVerifiedAdmin(false);
          setIsAdminBarOpen(false);
          setIsHiddenDrawerOpen(false);
          setLiveEditMode(false);
        }
        return;
      }
      // Admin Studio controls follow the verified server role only (see /api/auth/role).
      const ok = await checkVerifiedAdminStatus();
      if (active) {
        setIsVerifiedAdmin(ok);
        if (!ok) {
          setIsAdminBarOpen(false);
          setIsHiddenDrawerOpen(false);
          setLiveEditMode(false);
        }
      }
    };

    void syncAdminState();
    const onSync = () => {
      void syncAdminState();
    };
    window.addEventListener("storage", onSync);
    window.addEventListener("focus", onSync);
    window.addEventListener("learnsikhi-admin-change", onSync);
    return () => {
      active = false;
      window.removeEventListener("storage", onSync);
      window.removeEventListener("focus", onSync);
      window.removeEventListener("learnsikhi-admin-change", onSync);
    };
  }, [user, setLiveEditMode]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    if ((hasFullAdminAccess || canLiveEdit) && liveEditMode) {
      document.body.classList.add("god-mode-active");
    } else {
      document.body.classList.remove("god-mode-active");
    }
    return () => {
      document.body.classList.remove("god-mode-active");
    };
  }, [hasFullAdminAccess, canLiveEdit, liveEditMode]);

  // Theme is governed by SiteAppearanceProvider (site default) and ThemeSwitcher (user preference).
  // Removed duplicate competing cms.layoutConfig.defaultSiteTheme DOM mutation here to eliminate
  // race conditions and light/dark flashes.

  const handleSignOut = async () => {
    clearAdminAuthTokens();
    setIsVerifiedAdmin(false);
    setIsAdminBarOpen(false);
    setIsHiddenDrawerOpen(false);
    setLiveEditMode(false);
    await signOut();
  };

  // Learn covers both the learning hub and the Sikhi Foundations study pages.
  const isActive = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname?.startsWith(href) || (href === "/learn" && pathname?.startsWith("/foundations"));

  const isFloatingGlass = isScrolled && !isAdminBarOpen && !solid;

  return (
    <header
      ref={headerRef}
      data-site-part="header"
      data-discover-shell={discoverShell ? "" : undefined}
      style={{
        color: "var(--text-primary)",
      }}
      className={
        isAdminBarOpen
          ? "sticky top-0 z-[50]"
          : "sticky top-0 z-[35]"
      }
    >
      {user && serverRole.founderNeedsEmailVerification && !canShowEditStrip && (
        <div className="border-b border-amber-400/40 bg-[#090D16] text-amber-200 px-3 sm:px-6 py-1.5 text-[11px]">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">
              Signed in as {user.email} — verify your email address in Firebase Auth to unlock Founder Admin &amp; Studio controls.
            </span>
            <Link
              href="/admin"
              className="rounded-full border border-amber-400/50 bg-amber-400/15 px-2.5 py-0.5 font-extrabold text-amber-200 hover:bg-amber-400/25"
            >
              Verify Email in /admin →
            </Link>
          </div>
        </div>
      )}
      {/* The older layout tools. They show only after being switched on in Admin, or for accounts that have nothing else. */}
      {canShowEditStrip && (liveEditMode || isAdminBarOpen || !canUseVisualCms) && (
        <div className="border-b border-amber-400/35 bg-[#090D16] text-[#F8FAFC] px-3 sm:px-6 py-1 text-[11px]">
          <div className="mx-auto flex max-w-7xl min-w-0 flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-extrabold uppercase tracking-wider ${
                  hasFullAdminAccess
                    ? "bg-amber-400/15 border-amber-400/40 text-amber-300"
                    : "bg-cyan-500/15 border-cyan-400/40 text-cyan-300"
                }`}
              >
                <Shield className="h-3 w-3" />
                {hasFullAdminAccess ? "Admin" : "Page Editor"}
              </span>
              {canUseVisualCms && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !visualCmsEditMode;
                    setVisualCmsEditMode(next);
                    // One switch: leaving the editor also leaves the older layout tools.
                    if (!next && liveEditMode) setLiveEditMode(false);
                  }}
                  title="Open Universal Visual CMS (Inline Text, Nav, Design Tokens & Revisions)"
                  className={`whitespace-nowrap rounded-full px-2.5 py-0.5 font-extrabold border transition ${
                    visualCmsEditMode
                      ? "bg-amber-400 text-[#14120F] border-amber-300 shadow-sm"
                      : "border-cyan-400/50 bg-cyan-500/15 text-cyan-200 hover:border-cyan-300"
                  } ${focusRing}`}
                >
                  <Sparkles className="inline w-3 h-3 mr-1" />
                  Visual CMS: {visualCmsEditMode ? "ON" : "OFF"}
                </button>
              )}
              {!canUseVisualCms && (
                // Only for accounts without Visual CMS access: the older tools are then their one editing switch.
                <button
                  type="button"
                  onClick={() => setLiveEditMode(!liveEditMode)}
                  className={`whitespace-nowrap rounded-full px-2.5 py-0.5 font-extrabold border transition ${
                    liveEditMode ? "bg-emerald-600 text-white border-emerald-400 shadow-sm" : "border-cyan-400/50 bg-cyan-500/15 text-cyan-200"
                  } ${focusRing}`}
                >
                  Edit layout: {liveEditMode ? "ON" : "OFF"}
                </button>
              )}
              {liveEditMode && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== "undefined") {
                        window.dispatchEvent(
                          new CustomEvent(ADD_ROW_EVENT, {
                            detail: { pageSlug: activePageSlug },
                          })
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-400/45 bg-emerald-500/20 px-2.5 py-0.5 font-bold text-emerald-200 hover:bg-emerald-500/35"
                  >
                    <Rows3 className="h-3 w-3" />
                    <span>+ Add Row</span>
                  </button>
                </>
              )}
              {adminSaving && (
                <span className="text-[10px] font-bold text-emerald-300">
                  {adminSaving}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {hasFullAdminAccess ? (
                <>
                  {hiddenLayoutCards.length + archivedIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsAdminBarOpen(true);
                        setIsHiddenDrawerOpen(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/15 px-2.5 py-0.5 font-bold text-amber-200 hover:bg-amber-500/25"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>
                        Hidden ({hiddenLayoutCards.length + archivedIds.length})
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    aria-expanded={isAdminBarOpen}
                    onClick={() => setIsAdminBarOpen((v) => !v)}
                    style={isAdminBarOpen ? { color: "#090D16" } : { color: "#F8FAFC" }}
                    className={`whitespace-nowrap rounded-full px-2.5 py-0.5 font-bold uppercase tracking-wider border transition ${
                      isAdminBarOpen
                        ? "border-amber-400 bg-amber-400"
                        : "border-white/25 bg-white/10 hover:border-amber-400/60"
                    } ${focusRing}`}
                  >
                    Admin Studio {isAdminBarOpen ? "▲" : "▼"}
                  </button>
                  <Link
                    href="/admin"
                    title="Open Security & Moderation Vault (/admin)"
                    className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/5 px-2.5 py-0.5 font-bold text-amber-200 hover:border-amber-400"
                  >
                    Vault
                  </Link>
                </>
              ) : (
                <>
                  {hiddenLayoutCards.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        void mutateLayout((curr) =>
                          applyRestoreAllHiddenCards(curr)
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/15 px-2.5 py-0.5 font-bold text-amber-200 hover:bg-amber-500/25"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Restore Hidden ({hiddenLayoutCards.length})</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {discoverShell && !liveEditMode ? (
        <SectionNavigation links={headerLinks} />
      ) : (<>
      <motion.div
        data-scrolled={isFloatingGlass ? "true" : "false"}
        animate={
          prefersReducedMotion
            ? undefined
            : {
                y: isFloatingGlass ? 6 : 0,
              }
        }
        transition={{ type: "spring", stiffness: 360, damping: 34, mass: 0.8 }}
        style={{
          ...(prefersReducedMotion ? {} : { willChange: "transform" }),
          ...(solid
            ? { background: "var(--bg-primary)", backgroundColor: "var(--bg-primary)" }
            : {}),
        }}
        className={`header-glass-shell relative ${
          solid ? "" : "backdrop-blur-sm"
        } transition-colors duration-200 ${
          isFloatingGlass
            ? "mx-auto max-w-[82rem] rounded-2xl border shadow-lg sm:mx-4 xl:mx-auto"
            : "w-full border-b"
        } ${solid ? "shadow-sm" : ""}`}
      >
        <nav
          aria-label="Primary"
          className="mx-auto flex w-full max-w-[1440px] min-w-0 items-center justify-between gap-2 px-2.5 py-2 sm:px-4 lg:px-5"
        >
          <div className="shrink-0">
            {discoverShell ? (
              <Link id="learnsikhi-header-brand-pill" href="/" aria-label="LearnSikhi Discover"
                className="inline-flex items-center gap-2 font-serif text-xl font-bold tracking-tight sm:text-2xl">
                <BrandLogo size="sm" adaptiveBackdrop={false} />LearnSikhi
              </Link>
            ) : <AdaptiveBrandPill
              compact={isScrolled}
              scrollProgress={scrollYProgress}
            />}
          </div>

        <ul className="hidden xl:flex items-center gap-0.5 2xl:gap-1 shrink-0">
          {headerLinks.map((l) => {
            const active = isActive(l.href);
            return (
              <li key={l.href} className="shrink-0">
                <Link
                  href={discoveryHref(l.href)}
                  title={l.sub}
                  aria-current={active ? "page" : undefined}
                  className={`relative block whitespace-nowrap rounded-lg px-1.5 2xl:px-2 py-1.5 text-[11.5px] 2xl:text-[13px] transition hover:bg-black/5 dark:hover:bg-white/5 ${
                    active ? "font-bold" : "font-medium opacity-85 hover:opacity-100"
                  } ${focusRing}`}
                  style={active ? { color: "var(--accent-text, var(--accent-primary))" } : undefined}
                >
                  {active && (
                    <span
                      style={{ backgroundColor: "var(--accent-primary)" }}
                      className="pointer-events-none absolute inset-x-1.5 2xl:inset-x-2 -bottom-0.5 h-[2.5px] rounded-full transition-opacity duration-150"
                    />
                  )}
                  <span className="relative z-10">
                    {translatedNavTitle(l.href, l.title)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="hidden xl:flex items-center gap-1.5 2xl:gap-2 shrink-0">
          <button
            type="button"
            onClick={openCommandPalette}
            aria-label={`${t("nav.search")} ⌘K: open universal search (Ctrl+K)`}
            title="Search LearnSikhi (Ctrl+K)"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--card-border)",
              color: "var(--theme-text-primary)",
            }}
            className={`shrink-0 inline-flex h-8 w-8 justify-center 2xl:h-auto 2xl:w-auto 2xl:px-2.5 2xl:py-1.5 items-center gap-1.5 whitespace-nowrap rounded-lg border text-xs font-semibold hover:border-[var(--accent-primary)] transition-colors ${focusRing}`}
          >
            <Search className="h-3.5 w-3.5 text-gold shrink-0" />
            <span className="hidden 2xl:inline">{t("nav.search")}</span>
            <kbd
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--card-border)",
                color: "var(--theme-text-muted)",
              }}
              className="hidden 2xl:inline-block rounded border px-1 py-0.5 text-[10px] font-mono leading-none"
            >
              ⌘K
            </kbd>
          </button>

          <Link
            href="/ask"
            title="Ask Khoj AI a question"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--card-border)",
              color: "var(--theme-text-primary)",
            }}
            className={`shrink-0 inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-semibold hover:border-[var(--accent-primary)] transition-colors ${focusRing}`}
          >
            <Sparkles className="h-3.5 w-3.5 text-gold shrink-0" />
            <span>Khoj AI</span>
          </Link>

          <button
            type="button"
            onClick={toggleMemberRail}
            aria-pressed={memberRailOpen}
            aria-label={
              memberRailOpen
                ? "Hide Sangat Member Rail"
                : "Show Sangat Member Rail"
            }
            title={
              memberRailOpen
                ? "Hide Sangat Member Rail"
                : "Show Sangat Member Rail"
            }
            style={{
              backgroundColor: memberRailOpen
                ? "color-mix(in srgb, var(--accent-primary) 16%, var(--bg-tertiary))"
                : "var(--bg-tertiary)",
              borderColor: memberRailOpen
                ? "var(--accent-primary)"
                : "var(--card-border)",
              color: "var(--theme-text-primary)",
            }}
            className={`shrink-0 inline-flex h-8 w-8 justify-center 2xl:h-auto 2xl:w-auto 2xl:px-2.5 2xl:py-1.5 items-center gap-1.5 whitespace-nowrap rounded-lg border text-xs font-semibold hover:border-[var(--accent-primary)] transition-colors ${focusRing}`}
          >
            <Users className="h-3.5 w-3.5 text-gold shrink-0" />
            <span className="hidden 2xl:inline">Sangat</span>
          </button>

          <ThemeSwitcher compactBelow2xl />
          <button
            type="button"
            onClick={() => setLocale(locale === "en" ? "pa" : "en")}
            aria-label={
              locale === "en"
                ? "ਪੰਜਾਬੀ: switch interface to Punjabi (Gurmukhi)"
                : "EN: switch interface to English"
            }
            aria-pressed={locale === "pa"}
            style={{
              backgroundColor:
                locale === "pa" ? "var(--accent-primary)" : "var(--bg-surface)",
              color: locale === "pa" ? "var(--cta-text)" : "var(--text-primary)",
              borderColor:
                locale === "pa"
                  ? "var(--accent-primary)"
                  : "var(--border-subtle)",
            }}
            className={`whitespace-nowrap shrink-0 inline-flex h-8 2xl:h-auto items-center rounded-lg border px-2 py-1.5 text-xs font-bold transition-colors hover:border-[var(--accent-primary)] ${
              locale === "pa" ? "font-gurmukhi" : ""
            } ${focusRing}`}
          >
            {locale === "en" ? "ਪੰਜਾਬੀ" : "EN"}
          </button>

          {user ? (
            <div className="shrink-0 flex items-center gap-1.5 2xl:gap-2">
              {SANGAT_CHAT_ENABLED && (
              <button
                type="button"
                onClick={() =>
                  openInbox(incomingRequests.length > 0 ? "requests" : "messages")
                }
                aria-label="Open Sangat Inbox & Messages"
                title="Sangat Inbox & Direct Messages"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor:
                    totalBadgeCount > 0
                      ? "var(--accent-primary)"
                      : "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                className={`relative shrink-0 inline-flex h-8 w-8 justify-center 2xl:h-auto 2xl:w-auto 2xl:px-2.5 2xl:py-1.5 items-center gap-1.5 whitespace-nowrap rounded-lg border text-xs font-semibold hover:border-[var(--accent-primary)] transition-colors ${focusRing}`}
              >
                <Mail className="h-3.5 w-3.5 text-gold shrink-0" />
                <span className="hidden 2xl:inline">Inbox</span>
                {totalBadgeCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 2xl:static inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-gold px-1 text-[10px] font-extrabold text-on-gold">
                    {totalBadgeCount > 99 ? "99+" : totalBadgeCount}
                  </span>
                )}
              </button>
              )}
              <Link
                href="/profile"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                className={`shrink-0 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border py-1 pl-1 pr-2.5 text-xs font-semibold hover:border-[var(--accent-primary)] transition-colors ${focusRing}`}
              >
                <SikhHeritageAvatar
                  preset={myProfile?.avatar_preset || "khanda-crest"}
                  customDataUrl={myProfile?.custom_avatar_data_url || null}
                  size="sm"
                  className="!h-6 !w-6 !rounded-full !border"
                />
                <span>Profile</span>
              </Link>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                aria-label="Sign out"
                title={user.email ? `Sign out (${user.email})` : "Sign out"}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--card-border)",
                  color: "var(--theme-text-primary)",
                }}
                className={`shrink-0 inline-flex h-8 w-8 justify-center 2xl:h-auto 2xl:w-auto 2xl:border-transparent 2xl:bg-transparent 2xl:px-2 2xl:py-1.5 items-center gap-1 whitespace-nowrap rounded-lg border text-xs font-medium opacity-80 hover:opacity-100 hover:border-[var(--accent-primary)] transition-colors ${focusRing}`}
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden 2xl:inline">Sign out</span>
              </button>
            </div>
          ) : (
            <Link
              href={loginHref}
              style={{
                backgroundColor: "var(--accent-primary)",
                color: "var(--cta-text)",
              }}
              className={`shrink-0 whitespace-nowrap rounded-full px-3.5 2xl:px-4 py-1.5 text-xs font-bold shadow-sm transition hover:brightness-105 ${focusRing}`}
            >
              Sign in
            </Link>
          )}
        </div>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0 xl:hidden">
          {SANGAT_CHAT_ENABLED && user && (
            <button
              type="button"
              onClick={() =>
                openInbox(incomingRequests.length > 0 ? "requests" : "messages")
              }
              aria-label="Open Sangat Inbox"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor:
                  totalBadgeCount > 0
                    ? "var(--accent-primary)"
                    : "var(--border-subtle)",
              }}
              className={`relative hidden sm:inline-flex h-11 w-11 items-center justify-center rounded-lg border ${focusRing}`}
            >
              <Mail className="h-4 w-4 text-gold" />
              {totalBadgeCount > 0 && (
                <span className="absolute -top-1 -right-1 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-gold px-1 text-[9px] font-extrabold text-on-gold">
                  {totalBadgeCount > 9 ? "9+" : totalBadgeCount}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={openCommandPalette}
            aria-label="Open universal search (Ctrl+K)"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--card-border)",
            }}
            className={`inline-flex h-11 w-11 items-center justify-center rounded-lg border ${focusRing}`}
          >
            <Search className="h-4 w-4 text-gold" />
          </button>
          <button
            type="button"
            onClick={toggleMemberRail}
            aria-pressed={memberRailOpen}
            aria-label={memberRailOpen ? "Hide Sangat Rail" : "Show Sangat Rail"}
            style={{
              backgroundColor: memberRailOpen
                ? "color-mix(in srgb, var(--accent-primary) 16%, var(--bg-tertiary))"
                : "var(--bg-tertiary)",
              borderColor: memberRailOpen
                ? "var(--accent-primary)"
                : "var(--card-border)",
            }}
            className={`inline-flex h-11 w-11 items-center justify-center rounded-lg border ${focusRing}`}
          >
            <Users className="h-4 w-4 text-gold" />
          </button>
          <button
            type="button"
            style={{ borderColor: "var(--border-subtle)" }}
            className={`relative inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-md border px-2.5 sm:px-3 py-2 text-[11px] sm:text-xs uppercase tracking-[0.08em] sm:tracking-[0.16em] font-semibold ${focusRing}`}
            aria-expanded={open}
            aria-controls={menuId}
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? t("nav.close") : t("nav.menu")}
            {user && totalBadgeCount > 0 && !open && (
              <span
                aria-hidden="true"
                className="sm:hidden absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-gold"
              />
            )}
          </button>
        </div>
      </nav>
        <div className="pointer-events-none absolute right-3 top-full z-[60] flex -translate-y-1/2 gap-1.5 [&>*]:pointer-events-auto">
          {!pathname?.startsWith("/admin") && <><CmsEditPill label="Edit menu" target={{ mode: "management", tab: "navigation" }} />
          <CmsEditPill label="Banner" target={{ mode: "management", tab: "navigation" }} /></>}
        </div>

        {/* Subtle GPU-composited reading progress filament along bottom rim */}
        <motion.div
          aria-hidden="true"
          style={{
            scaleX: scrollYProgress,
            transformOrigin: "left center",
            background:
              "linear-gradient(90deg, var(--accent-primary), var(--theme-accent-bright), var(--accent-primary))",
          }}
          animate={{ opacity: isScrolled ? 0.72 : 0 }}
          transition={{ duration: 0.24 }}
          className={`pointer-events-none absolute bottom-0 h-[1.5px] ${
            isFloatingGlass ? "inset-x-4 rounded-full" : "inset-x-0"
          }`}
        />
      </motion.div>

      <div
        id={menuId}
        hidden={!open}
        style={{
          backgroundColor: "var(--header-glass-bg-scrolled, var(--bg-surface))",
          borderColor: "var(--brand-pill-border, var(--border-subtle))",
          color: "var(--text-primary)",
        }}
        className="mx-3 sm:mx-4 mt-2 mb-3 max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain rounded-2xl border p-2.5 shadow-xl backdrop-blur-sm xl:hidden"
      >
        <ul className="flex flex-col gap-0.5">
          {headerLinks.map((l) => (
            <li key={l.href}>
              <Link
                  href={discoveryHref(l.href)}
                onClick={() => setOpen(false)}
                className="flex min-h-[44px] items-center justify-between gap-3 rounded-lg px-3 py-2.5 hover:bg-black/5"
              >
                <span className={`text-sm ${isActive(l.href) ? "font-bold" : "font-medium"}`}>
                  {translatedNavTitle(l.href, l.title)}
                </span>
                {l.sub && (
                  <span className="text-xs text-right" style={{ color: "var(--theme-text-muted)" }}>
                    {l.sub}
                  </span>
                )}
              </Link>
            </li>
          ))}

          {/* Khoj AI & Theme Switcher */}
          <li
            className="mt-1.5 border-t pt-2 px-2 flex flex-wrap items-center justify-between gap-2"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <Link
              href="/ask"
              onClick={() => setOpen(false)}
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--card-border)",
              }}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${focusRing}`}
            >
              <Sparkles className="h-4 w-4 text-gold shrink-0" />
              <span>Khoj AI</span>
            </Link>
            <ThemeSwitcher />
            <button
              type="button"
              onClick={() => setLocale(locale === "en" ? "pa" : "en")}
              aria-label={`${locale === "en" ? "ਪੰਜਾਬੀ" : "English (EN)"}: ${t("a11y.language_label")}`}
              aria-pressed={locale === "pa"}
              style={{
                backgroundColor:
                  locale === "pa" ? "var(--accent-primary)" : "var(--bg-tertiary)",
                color: locale === "pa" ? "var(--cta-text)" : "var(--text-primary)",
                borderColor: "var(--card-border)",
              }}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border px-3.5 py-2 text-xs font-bold font-gurmukhi"
            >
              {locale === "en" ? "ਪੰਜਾਬੀ" : "English (EN)"}
            </button>
          </li>

          <li className="mt-1.5 border-t pt-1.5" style={{ borderColor: "var(--border-subtle)" }}>
            {user ? (
              <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1">
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href="/profile"
                    onClick={() => setOpen(false)}
                    className="inline-flex min-h-[44px] items-center gap-2 px-1 text-sm font-medium"
                  >
                    <SikhHeritageAvatar
                      preset={myProfile?.avatar_preset || "khanda-crest"}
                      customDataUrl={myProfile?.custom_avatar_data_url || null}
                      size="sm"
                      className="!h-6 !w-6 !rounded-full !border"
                    />
                    <span>Profile</span>
                  </Link>
                  {SANGAT_CHAT_ENABLED && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      openInbox(incomingRequests.length > 0 ? "requests" : "messages");
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 px-1 text-sm font-semibold text-gold"
                  >
                    <Mail className="h-4 w-4" />
                    <span>Inbox</span>
                    {totalBadgeCount > 0 && (
                      <span className="rounded-full bg-gold px-1.5 py-0.5 text-[10px] font-extrabold text-on-gold">
                        {totalBadgeCount}
                      </span>
                    )}
                  </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    void handleSignOut();
                  }}
                  className="inline-flex min-h-[44px] items-center px-2 text-sm font-medium opacity-75"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <Link
                href={loginHref}
                onClick={() => setOpen(false)}
                style={{ color: "var(--accent-primary)" }}
                className="flex min-h-[44px] items-center px-3 py-2 text-sm font-bold"
              >
                Sign in
              </Link>
            )}
          </li>
          {canShowEditStrip && (
            <li className="space-y-1">
              {hasFullAdminAccess && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setIsAdminBarOpen((v) => !v);
                  }}
                  className="w-full text-left flex min-h-[44px] items-center px-3 py-2 text-xs uppercase tracking-wider font-bold text-gold"
                >
                  Admin Studio Bar {isAdminBarOpen ? "▲" : "▼"}
                </button>
              )}
            </li>
          )}
        </ul>
      </div>

      </>)}
      {/* Collapsible Tabbed Admin Studio Inspector */}
      {hasAdminAccess && isAdminBarOpen && (
        <div
          className="admin-studio-ui admin-studio-bar-top border-t border-b border-amber-400/50 bg-[#090d16] text-[#f8fafc] shadow-2xl px-4 sm:px-6 lg:px-8 py-3.5"
        >
          <div className="mx-auto max-w-7xl space-y-3">
            {/* Top Action Row: Edit Toggle, Undo/Redo, History, Tabs, Dashboard Link */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-admin-active={liveEditMode ? "true" : undefined}
                  disabled={canUseVisualCms && !visualCmsEditMode && !liveEditMode}
                  aria-describedby={canUseVisualCms && !visualCmsEditMode && !liveEditMode ? `${menuId}-older-tools-why` : undefined}
                  onClick={() => setLiveEditMode(!liveEditMode)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition disabled:cursor-not-allowed disabled:opacity-50 ${
                    liveEditMode
                      ? "admin-pill-active shadow-sm"
                      : "border-amber-400/50 bg-slate-900 text-amber-300 hover:border-amber-400"
                  }`}
                >
                  Older layout tools: {liveEditMode ? "ON" : "OFF"}
                </button>
                {canUseVisualCms && !visualCmsEditMode && !liveEditMode && (
                  <span id={`${menuId}-older-tools-why`} className="text-[11px] text-slate-400">
                    Turn on Visual CMS first; the older layout tools work inside it.
                  </span>
                )}

                <div className="inline-flex items-center rounded-xl border border-white/15 bg-slate-900 p-0.5 text-[11px] font-bold">
                  {(
                    [
                      { id: "layout", label: "Layout" },
                      { id: "style", label: "Style & Theme" },
                      { id: "ai", label: "AI Drafts" },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setStudioTab(t.id)}
                      className={`rounded-lg px-2.5 py-1 transition ${
                        studioTab === t.id
                          ? "bg-amber-400 text-[#090d16] font-extrabold"
                          : "text-slate-300 hover:text-white"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    disabled={!canUndo}
                    onClick={() => void undoLayout()}
                    title="Undo last page layout change"
                    className="px-2 py-1.5 rounded-lg border border-white/20 bg-slate-900 text-[11px] font-bold text-slate-200 hover:border-amber-400/60 disabled:opacity-35"
                  >
                    ↶ Undo
                  </button>
                  <button
                    type="button"
                    disabled={!canRedo}
                    onClick={() => void redoLayout()}
                    title="Redo page layout change"
                    className="px-2 py-1.5 rounded-lg border border-white/20 bg-slate-900 text-[11px] font-bold text-slate-200 hover:border-amber-400/60 disabled:opacity-35"
                  >
                    ↷ Redo
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsHistoryDrawerOpen((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition ${
                      isHistoryDrawerOpen
                        ? "admin-pill-active"
                        : "border-white/20 bg-slate-900 text-slate-200 hover:border-amber-400/60"
                    }`}
                  >
                    🕒 History ({pageLayout.versionHistory?.length || 0})
                  </button>
                </div>

                {(() => {
                  const hasAnyDraft =
                    hasLayoutDraft ||
                    Boolean(pendingStyleDraft) ||
                    Boolean(pendingAiDraft);
                  const statePill = layoutSaving
                    ? { text: "Saving…", cls: "bg-amber-500/20 border-amber-400/50 text-amber-200" }
                    : layoutPublishState === "failed" || layoutSaveError
                      ? { text: "Save Failed", cls: "bg-red-500/20 border-red-400/60 text-red-200" }
                      : hasAnyDraft
                        ? { text: "Draft (Unsaved)", cls: "bg-amber-400/25 border-amber-400 text-amber-200" }
                        : { text: `Published (v${pageLayout.version ?? 0})`, cls: "bg-emerald-500/20 border-emerald-400/50 text-emerald-200" };
                  return (
                    <div className="inline-flex flex-wrap items-center gap-1.5">
                      <span className={`px-2.5 py-1 rounded-full border text-[11px] font-bold ${statePill.cls}`}>
                        {statePill.text}
                      </span>
                      {hasAnyDraft && (
                        <>
                          <button
                            type="button"
                            disabled={layoutSaving}
                            onClick={() => discardAllStudioDrafts()}
                            className="px-2.5 py-1 rounded-lg border border-white/25 bg-slate-900 text-[11px] font-bold hover:border-amber-400/60 disabled:opacity-40"
                          >
                            Discard Draft
                          </button>
                          <button
                            type="button"
                            disabled={layoutSaving}
                            onClick={() => void publishAllStudioDrafts()}
                            className="px-3 py-1 rounded-lg bg-emerald-400 text-[#090d16] text-[11px] font-extrabold hover:brightness-105 disabled:opacity-40"
                          >
                            Publish Draft
                          </button>
                        </>
                      )}
                      {adminSaving && (
                        <span className="px-2.5 py-1 rounded-full bg-white/10 border border-white/20 text-[11px] font-semibold text-slate-200">
                          {adminSaving}
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsHiddenDrawerOpen((v) => !v)}
                  data-admin-active={isHiddenDrawerOpen ? "true" : undefined}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                    isHiddenDrawerOpen
                      ? "admin-pill-active"
                      : archivedIds.length > 0
                        ? "border-amber-400/70 bg-amber-500/15 text-amber-200"
                        : "border-white/25 bg-slate-900 text-slate-200 hover:border-amber-400/60"
                  }`}
                >
                  👁️ Hidden ({hiddenLayoutCards.length + archivedIds.length})
                </button>
                <Link
                  href="/admin"
                  onClick={() => setIsAdminBarOpen(false)}
                  className="px-3 py-1.5 rounded-xl bg-amber-400 text-[#090d16] text-xs font-extrabold shadow-sm hover:brightness-105 transition"
                >
                  Admin Console
                </Link>
                <button
                  type="button"
                  onClick={() => setIsAdminBarOpen(false)}
                  className="px-2.5 py-1.5 rounded-xl border border-white/25 bg-slate-900 text-xs font-bold text-slate-200 hover:text-white"
                >
                  ✕
                </button>
              </div>
            </div>

            {layoutSaveError && (
              <div
                role="alert"
                className="rounded-xl border border-red-400/50 bg-red-500/15 px-3 py-2 text-xs text-red-200 font-semibold"
              >
                {layoutSaveError}
              </div>
            )}

            {/* Bounded Layout Version History Drawer (Last 10 Revisions) */}
            {isHistoryDrawerOpen && (
              <div className="rounded-xl border border-amber-400/35 bg-slate-900/95 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-amber-300">
                    Layout Revision History for /{activePageSlug} (v{pageLayout.version ?? 0})
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsHistoryDrawerOpen(false)}
                    className="text-[11px] text-slate-300 hover:text-white"
                  >
                    Close ✕
                  </button>
                </div>
                {!pageLayout.versionHistory || pageLayout.versionHistory.length === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    No previous layout revisions recorded for this page yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-44 overflow-y-auto">
                    {pageLayout.versionHistory.map((rev, idx) => (
                      <div
                        key={`${rev.version}-${rev.savedAt}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/15 bg-[#090d16] px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-white truncate">
                            Rev v{rev.version} {rev.label ? `· ${rev.label}` : ""}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">
                            {new Date(rev.savedAt).toLocaleString()}
                          </p>
                        </div>
                        {confirmRestoreIdx === idx ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmRestoreIdx(null);
                                void restoreLayoutVersion(idx);
                              }}
                              className="rounded-lg bg-emerald-400 px-2 py-1 text-[10px] font-extrabold text-[#090d16] hover:brightness-110"
                            >
                              Confirm?
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRestoreIdx(null)}
                              className="rounded-lg border border-white/25 px-1.5 py-1 text-[10px] font-bold"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRestoreIdx(idx)}
                            className="shrink-0 rounded-lg bg-emerald-500 px-2 py-1 text-[10px] font-extrabold text-[#090d16] hover:brightness-110"
                          >
                            Restore
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB: AI DRAFT STUDIO (Preview Drafts before Publishing) */}
            {studioTab === "ai" && (
            <div className="rounded-2xl border border-amber-400/45 bg-slate-900/95 p-3 space-y-2.5 shadow-lg">
              <div className="flex flex-col lg:flex-row lg:items-center gap-2">
                <div className="flex-1 flex items-center gap-2 rounded-xl border border-amber-400/40 bg-[#090d16] px-3 py-2">
                  <span className="text-amber-400 text-sm shrink-0">✨</span>
                  <input
                    type="text"
                    value={aiCommand}
                    onChange={(e) => setAiCommand(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void runAiArchitect("live-layout");
                      }
                    }}
                    placeholder="Describe a layout draft to preview (e.g., 2-column reading grid, calm editorial layout)…"
                    className="w-full bg-transparent text-xs text-white placeholder:text-slate-400 focus:outline-none border-0 p-0"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs shrink-0">
                  <button
                    type="button"
                    disabled={aiBusy !== null}
                    onClick={() => void runAiArchitect("live-layout")}
                    className="px-3 py-2 rounded-xl bg-amber-400 text-[#090d16] font-extrabold hover:bg-amber-300 transition disabled:opacity-50"
                  >
                    {aiBusy === "live-layout" ? "Drafting…" : "✨ Generate Draft Preview"}
                  </button>
                  <button
                    type="button"
                    disabled={aiBusy !== null}
                    onClick={() => void runAiArchitect("live-layout", "shuffle layout")}
                    className="px-3 py-2 rounded-xl border border-amber-400/50 bg-[#090d16] text-amber-300 font-extrabold hover:bg-amber-500/20 transition disabled:opacity-50"
                  >
                    🎲 Draft Layout Shuffle
                  </button>
                </div>
              </div>

              {pendingAiDraft && (
                <div className="rounded-xl border border-emerald-400/50 bg-emerald-950/40 px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <p className="font-extrabold text-emerald-300">
                      Draft Ready for Review — Not Published Yet
                    </p>
                    <p className="text-[11px] text-slate-200 truncate">
                      {pendingAiDraft.summary}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPendingAiDraft(null)}
                      className="px-3 py-1.5 rounded-lg border border-white/25 text-slate-200 text-[11px] font-bold hover:text-white"
                    >
                      Discard Draft
                    </button>
                    <button
                      type="button"
                      onClick={() => void publishPendingAiDraft()}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-400 text-[#090d16] text-[11px] font-extrabold hover:brightness-105"
                    >
                      Publish Draft Live
                    </button>
                  </div>
                </div>
              )}

              {aiOutput && !pendingAiDraft && (
                <div className="rounded-xl border border-amber-400/30 bg-[#090d16]/90 px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-amber-300 truncate flex-1">
                    ✓ {aiOutput.summary}
                  </p>
                  <button
                    type="button"
                    onClick={() => setAiOutput(null)}
                    className="px-2 py-1 rounded-lg border border-white/20 text-slate-300 text-[10px] hover:text-white"
                  >
                    ✕
                  </button>
                </div>
              )}
            </div>
            )}

            {isHiddenDrawerOpen && (
              <div
                className="rounded-xl border border-amber-400/35 bg-slate-900/95 p-3 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-amber-300">
                    👁️‍🗨️ Hidden Items ({hiddenLayoutCards.length + archivedIds.length}) — Hidden from regular visitors
                  </span>
                  <div className="flex items-center gap-2">
                    {hiddenLayoutCards.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          void mutateLayout((curr) =>
                            applyRestoreAllHiddenCards(curr)
                          )
                        }
                        className="rounded bg-emerald-500 px-2.5 py-0.5 text-[10px] font-extrabold text-[#090d16] hover:brightness-110"
                      >
                        Restore All on /{activePageSlug}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsHiddenDrawerOpen(false)}
                      className="admin-label-muted text-[11px] hover:text-white"
                    >
                      Hide Drawer ✕
                    </button>
                  </div>
                </div>
                {hiddenLayoutCards.length > 0 && (
                  <div className="space-y-1.5 border-b border-white/10 pb-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                      Hidden Layout Cards on /{activePageSlug}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {hiddenLayoutCards.map((hc) => (
                        <div
                          key={hc.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-amber-400/30 px-2.5 py-1.5 bg-[#090d16]"
                        >
                          <span className="font-bold truncate text-white">{hc.title}</span>
                          <button
                            type="button"
                            onClick={() =>
                              void mutateLayout((curr) =>
                                applyRestoreHiddenCard(curr, hc.id)
                              )
                            }
                            className="shrink-0 rounded bg-emerald-500 px-2 py-0.5 text-[10px] font-extrabold text-[#090d16] hover:brightness-110"
                          >
                            Restore
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {archivedIds.length === 0 && hiddenLayoutCards.length === 0 ? (
                  <p className="admin-label-muted text-[11px]">
                    No hidden cards or articles right now.
                  </p>
                ) : archivedIds.length === 0 ? null : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-52 overflow-y-auto">
                    {archivedIds.map((hid) => (
                      <div
                        key={hid}
                        className="flex items-center justify-between gap-2 rounded-lg border border-amber-400/30 px-2.5 py-1.5 bg-[#090d16]"
                      >
                        <div className="min-w-0">
                          <p className="font-bold truncate text-white">{resolveHiddenItemLabel(hid)}</p>
                          <p className="admin-label-muted text-[10px] font-mono truncate">{hid}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              setAdminSaving("Unhiding...");
                              await toggleCmsArchiveItem(cms, hid);
                              setAdminSaving("✓ Restored");
                              window.setTimeout(() => setAdminSaving(null), 1800);
                            }}
                            className="px-2 py-1 rounded bg-emerald-500 text-[#090d16] text-[10px] font-extrabold hover:brightness-110"
                          >
                            Unhide
                          </button>
                          {confirmDrawerDeleteId === hid ? (
                            <button
                              type="button"
                              onClick={async () => {
                                setAdminSaving("Deleting...");
                                await permanentlyDeleteCmsItem(cms, hid);
                                setConfirmDrawerDeleteId(null);
                                setAdminSaving("✓ Deleted Forever");
                                window.setTimeout(() => setAdminSaving(null), 1800);
                              }}
                              className="px-2 py-1 rounded bg-red-600 text-white text-[10px] font-extrabold"
                            >
                              Confirm?
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDrawerDeleteId(hid)}
                              className="px-2 py-1 rounded border border-red-400/50 text-red-300 text-[10px] font-bold hover:bg-red-500/20"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB: LAYOUT & STYLE CONTROLS */}
            {(studioTab === "layout" || studioTab === "style") && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
              <div className="space-y-1.5">
                <span className="admin-label-muted block text-[11px] font-bold uppercase tracking-wider">
                  Page Transition
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "fade", label: "Smooth Fade" },
                      { id: "slide-up", label: "Slide Up" },
                      { id: "scale-zoom", label: "Cinematic Zoom" },
                      { id: "blur-reveal", label: "Blur Reveal" },
                    ] as { id: CmsPageTransition; label: string }[]
                  ).map((tr) => (
                    <button
                      key={tr.id}
                      type="button"
                      data-admin-active={(layoutCfg.pageTransition || "fade") === tr.id ? "true" : undefined}
                      onClick={() =>
                        stageStyleDraft(
                          { pageTransition: tr.id },
                          `Transition: ${tr.label}`
                        )
                      }
                      className={`px-2.5 py-1.5 rounded-lg border font-semibold transition ${
                        (layoutCfg.pageTransition || "fade") === tr.id
                          ? "admin-pill-active"
                          : "border-white/20 bg-slate-900 text-slate-200 hover:border-amber-400/60"
                      }`}
                    >
                      {tr.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="admin-label-muted block text-[11px] font-bold uppercase tracking-wider">
                  Quick Theme Switches
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "indigo", label: "Midnight Heritage" },
                      { id: "ivory", label: "Ivory Editorial" },
                      { id: "obsidian", label: "Titanium OLED" },
                      { id: "emerald", label: "Emerald Sanctuary" },
                      { id: "sapphire", label: "Royal Sapphire" },
                      { id: "parchment", label: "Puratan Parchment" },
                    ] as const
                  ).map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() =>
                        stageStyleDraft(
                          {
                            defaultSiteTheme: th.id,
                            pageBgColor: undefined,
                            cardBgColor: undefined,
                            headingTextColor: undefined,
                            bodyTextColor: undefined,
                          },
                          `${th.label} Theme`
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-amber-400/40 bg-slate-900 text-slate-100 font-semibold hover:border-amber-400"
                    >
                      {th.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="admin-label-muted block text-[11px] font-bold uppercase tracking-wider">
                  Font, Size &amp; Grid
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <select
                    aria-label="Global font family"
                    value={layoutCfg.fontFamily || "serif-heritage"}
                    onChange={(e) =>
                      stageStyleDraft(
                        { fontFamily: e.target.value as CmsFontFamily },
                        "Font updated"
                      )
                    }
                    className="rounded-lg border border-amber-400/40 bg-slate-900 text-white px-2 py-1 text-xs font-semibold"
                  >
                    <option value="serif-heritage">Serif</option>
                    <option value="sans-modern">Sans</option>
                    <option value="manuscript">Manuscript</option>
                    <option value="mono-clean">Mono</option>
                  </select>

                  {(["sm", "md", "lg", "xl"] as CmsFontScale[]).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      data-admin-active={(layoutCfg.bodyScale || "md") === sz ? "true" : undefined}
                      onClick={() =>
                        stageStyleDraft(
                          { headingScale: sz, bodyScale: sz },
                          `Size: ${sz.toUpperCase()}`
                        )
                      }
                      className={`px-2 py-1 rounded-lg border uppercase font-bold ${
                        (layoutCfg.bodyScale || "md") === sz
                          ? "admin-pill-active"
                          : "border-white/20 bg-slate-900 text-slate-200 hover:border-amber-400/60"
                      }`}
                    >
                      {sz}
                    </button>
                  ))}

                  {(
                    [
                      { id: "editorial", label: "1-Col" },
                      { id: "grid-2", label: "2-Col" },
                      { id: "grid-3", label: "3-Col" },
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      data-admin-active={(layoutCfg.feedLayout || "grid-3") === g.id ? "true" : undefined}
                      onClick={() =>
                        stageStyleDraft(
                          { feedLayout: g.id },
                          `Grid: ${g.label}`
                        )
                      }
                      className={`px-2 py-1 rounded-lg border font-semibold ${
                        (layoutCfg.feedLayout || "grid-3") === g.id
                          ? "admin-pill-active"
                          : "border-white/20 bg-slate-900 text-slate-200 hover:border-amber-400/60"
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            )}

            {/* TAB: STYLE COLOR PICKERS (Debounced 260ms so dragging never spams API) */}
            {studioTab === "style" && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
              {(
                [
                  { key: "pageBgColor", label: "Page BG", def: "#0B101B" },
                  { key: "cardBgColor", label: "Card BG", def: "#141B2D" },
                  { key: "headingTextColor", label: "Heading", def: "#FAF7F0" },
                  { key: "bodyTextColor", label: "Body", def: "#D6D3CD" },
                  { key: "accentColor", label: "Accent", def: "#C59B27" },
                ] as const
              ).map((c) => {
                const cur = layoutCfg[c.key] || "";
                return (
                  <label
                    key={c.key}
                    className="flex items-center justify-between gap-2 rounded-lg border border-amber-400/35 bg-slate-900 px-2.5 py-1.5 text-slate-100"
                  >
                    <span className="font-bold truncate">{c.label}</span>
                    <input
                      type="color"
                      value={/^#[0-9a-f]{6}$/i.test(cur) ? cur : c.def}
                      onChange={(e) =>
                        applyDebouncedColorPatch(
                          { [c.key]: e.target.value },
                          `${c.label} color updated`
                        )
                      }
                      className="w-6 h-6 rounded border-0 bg-transparent p-0 cursor-pointer"
                    />
                  </label>
                );
              })}
            </div>
            )}
          </div>
        </div>
      )}
      <SectionBar />
    </header>
  );
}

export const Navbar = Header;
export default Header;
