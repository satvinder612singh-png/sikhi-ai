"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  CheckCircle2,
  EyeOff,
  FileText,
  Flag,
  Globe2,
  LayoutDashboard,
  Loader2,
  Megaphone,
  Music2,
  Palette,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
  Users,
  VolumeX,
  Wrench,
} from "lucide-react";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
  updateDoc,
} from "firebase/firestore";
import Header from "@/components/header";
import Footer from "@/components/footer";
import { useAuth } from "@/components/auth-provider";
import { SikhHeritageAvatar } from "@/components/sangat/sikh-heritage-avatar";
import { useAdminEditMode } from "@/components/editable-heritage-image";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { getFirebaseDb } from "@/lib/firebase/client-db";
import { sendEmailVerification } from "firebase/auth";
import {
  appendModerationLog,
  DEFAULT_SITE_APPEARANCE,
  fetchManagedUsers,
  fetchModerationLogs,
  fetchModerationReports,
  getFreshAuthHeaders,
  isCurrentlyMuted,
  normalizeRole,
  ROLE_META,
  SANGAT_ROLES,
  saveSiteAppearanceSettings,
  updateModerationReportStatus,
  updateUserRoleOrSanction,
  type BackgroundEffectId,
  type CardSurfaceStyle,
  type EffectIntensityId,
  type FeaturedAccentId,
  type FontStyleId,
  type GurmukhiFontId,
  type ManagedUserProfile,
  type ModerationLogRecord,
  type ModerationReportRecord,
  type SangatRole,
  type SiteAppearanceSettings,
  type SiteDefaultThemeId,
  type SiteFontScaleId,
  type SitePageTransitionId,
  type WatermarkPositionId,
} from "@/lib/admin-command";
import { KirtanManagerPanel } from "@/components/admin/kirtan-manager-panel";
import { AutomationCentre } from "@/components/admin/automation-centre";
import { LibraryImporterPanel } from "@/components/admin/library-importer-panel";
import { ScholarlySourcesPanel } from "@/components/admin/scholarly-sources-panel";
import type {
  AdminOverviewStats,
  DashboardStatMetric,
} from "@/app/api/admin/overview/route";
import { getVerifiedServerRole } from "@/lib/verified-role-client";
import {
  deleteSamagamFlyerDoc,
  formatEventDateLabel,
  normalizeFlyerTimestamp,
  toggleFlyerVerifiedDoc,
  type SamagamFlyerRecord,
} from "@/lib/samagam-flyers";
import type { ArticleRecord } from "@/lib/articles-store";
import type { RoleApplicationRecord } from "@/app/api/role-applications/route";
import type { PuratanLibraryWorkRecord } from "@/lib/puratan-library";

type CommandSection =
  | "overview"
  | "kirtan"
  | "library"
  | "automation"
  | "content"
  | "editorial"
  | "moderation"
  | "applications"
  | "users"
  | "appearance"
  | "audit"
  | "diagnostics";

type NavGroupId = "Overview" | "Content" | "Community" | "Governance" | "Design Studio" | "System";

const NAV_ITEMS: {
  id: CommandSection;
  group: NavGroupId;
  label: string;
  description: string;
  icon: React.ReactNode;
  roles: SangatRole[];
}[] = [
  {
    id: "overview",
    group: "Overview",
    label: "Overview",
    description: "Live sanctuary pulse & metrics",
    icon: <LayoutDashboard className="h-4 w-4" />,
    roles: ["founder", "sevadar"],
  },
  {
    id: "kirtan",
    group: "Content",
    label: "Kirtan Library",
    description: "Uploads, playlists & BaniDB matches",
    icon: <Music2 className="h-4 w-4" />,
    roles: ["founder", "sevadar", "page_editor"],
  },
  {
    id: "library",
    group: "Content",
    label: "Library Catalogue",
    description: "Bulk metadata import & rights review",
    icon: <FileText className="h-4 w-4" />,
    roles: ["founder", "sevadar", "scholar"],
  },
  {
    id: "automation",
    group: "Content",
    label: "Automation Centre",
    description: "Review and schedule automated drafts",
    icon: <FileText className="h-4 w-4" />,
    roles: ["founder", "sevadar", "page_editor"],
  },
  {
    id: "content",
    group: "Content",
    label: "Articles & Flyers",
    description: "Feature essays & verify flyers",
    icon: <FileText className="h-4 w-4" />,
    roles: ["founder", "sevadar"],
  },
  {
    id: "users",
    group: "Community",
    label: "Members & Roles",
    description: "Assign roles, mute or ban",
    icon: <Users className="h-4 w-4" />,
    roles: ["founder", "sevadar"],
  },
  {
    id: "applications",
    group: "Community",
    label: "Role Applications",
    description: "Scholar & Sevadar requests",
    icon: <Sparkles className="h-4 w-4" />,
    roles: ["founder"],
  },
  {
    id: "editorial",
    group: "Governance",
    label: "Editorial Review",
    description: "Pending & scholarly reviews",
    icon: <BadgeCheck className="h-4 w-4" />,
    roles: ["founder", "sevadar", "scholar"],
  },
  {
    id: "moderation",
    group: "Governance",
    label: "Moderation Queue",
    description: "Community reports & safety flags",
    icon: <ShieldAlert className="h-4 w-4" />,
    roles: ["founder", "sevadar"],
  },
  {
    id: "audit",
    group: "Governance",
    label: "Audit Trail",
    description: "Append-only moderation history",
    icon: <Shield className="h-4 w-4" />,
    roles: ["founder", "sevadar"],
  },
  {
    id: "appearance",
    group: "Design Studio",
    label: "Themes & Typography",
    description: "Presets, backgrounds & banners",
    icon: <Palette className="h-4 w-4" />,
    roles: ["founder"],
  },
  {
    id: "diagnostics",
    group: "System",
    label: "Advanced Diagnostics",
    description: "Technical status & revision info",
    icon: <Wrench className="h-4 w-4" />,
    roles: ["founder"],
  },
];

const ACCENT_CHOICES: {
  id: FeaturedAccentId;
  label: string;
  swatch: string;
}[] = [
  { id: "gold", label: "Darbar Gold", swatch: "#D4AF37" },
  { id: "indigo", label: "Amrit Indigo", swatch: "#6366F1" },
  { id: "emerald", label: "Seva Emerald", swatch: "#10B981" },
  { id: "saffron", label: "Kesari Saffron", swatch: "#EA580C" },
  { id: "crimson", label: "Khalsa Crimson", swatch: "#E11D48" },
];

const SURFACE_CHOICES: {
  id: CardSurfaceStyle;
  label: string;
  subtitle: string;
}[] = [
  {
    id: "glass",
    label: "Glass",
    subtitle: "Translucent frosted cards with backdrop blur",
  },
  {
    id: "solid",
    label: "Solid",
    subtitle: "Crisp opaque editorial cards with zero blur",
  },
  {
    id: "subtle-border",
    label: "Subtle Border",
    subtitle: "Minimal low-fill cards with luminous hairline rim",
  },
];

export default function AdminCommandCenterPage() {
  const { user, authReady, refreshSession, signOut } = useAuth();
  const [liveEditMode, setLiveEditMode] = useAdminEditMode();
  const [verifyingEmailAction, setVerifyingEmailAction] = useState<string | null>(
    null
  );
  const [verifyFeedback, setVerifyFeedback] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);

  const [section, setSection] = useState<CommandSection>("overview");
  useEffect(() => {
    if (typeof window === "undefined") return;
    const tab = new URLSearchParams(window.location.search).get("tab");
    const allowed: CommandSection[] = [
      "overview",
      "kirtan",
      "automation",
      "content",
      "editorial",
      "moderation",
      "applications",
      "users",
      "appearance",
      "audit",
      "diagnostics",
    ];
    if (tab && (allowed as string[]).includes(tab)) {
      setSection(tab as CommandSection);
    }
  }, []);
  const [accessChecked, setAccessChecked] = useState(false);
  const [hasAdminAccess, setHasAdminAccess] = useState(false);
  const [isFounder, setIsFounder] = useState(false);
  const [canManageKirtan, setCanManageKirtan] = useState(false);
  const [canUseAutomation, setCanUseAutomation] = useState(false);
  const [myRole, setMyRole] = useState<SangatRole>("member");
  const [unverifiedAdminWarning, setUnverifiedAdminWarning] = useState(false);

  useEffect(() => {
    if (section !== "diagnostics" || !isFounder) return;
    let active = true;
    void (async () => {
      try {
        const headers = await getFreshAuthHeaders();
        const res = await fetch("/api/kirtan-tracks?scope=all&limit=1", {
          cache: "no-store",
          credentials: "include",
          headers,
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          storageSummary?: typeof kirtanStorageSummary;
        } | null;
        if (active && res.ok && data?.ok && data.storageSummary) {
          setKirtanStorageSummary(data.storageSummary);
        }
      } catch {
        // non-fatal diagnostics fetch
      }
    })();
    return () => {
      active = false;
    };
  }, [section, isFounder]);

  // Data state
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [overviewStats, setOverviewStats] = useState<AdminOverviewStats | null>(
    null
  );
  const [users, setUsers] = useState<ManagedUserProfile[]>([]);
  const [reports, setReports] = useState<ModerationReportRecord[]>([]);
  const [articles, setArticles] = useState<ArticleRecord[]>([]);
  const [flyers, setFlyers] = useState<SamagamFlyerRecord[]>([]);
  const [libraryWorks, setLibraryWorks] = useState<PuratanLibraryWorkRecord[]>([]);
  const [kirtanStorageSummary, setKirtanStorageSummary] = useState<{
    managedTrackCount: number;
    totalManagedBytes: number;
    publishedCount: number;
    hiddenCount: number;
    pendingOrFailedCount: number;
    externalCount: number;
  } | null>(null);
  const [roleApps, setRoleApps] = useState<RoleApplicationRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<ModerationLogRecord[]>([]);
  const [appearance, setAppearance] = useState<SiteAppearanceSettings>(
    DEFAULT_SITE_APPEARANCE
  );
  const [lastConfirmedAppearance, setLastConfirmedAppearance] =
    useState<SiteAppearanceSettings>(DEFAULT_SITE_APPEARANCE);
  const [appearanceSaveState, setAppearanceSaveState] = useState<
    "idle" | "unsaved" | "saving" | "saved" | "failed"
  >("idle");
  const [appearanceError, setAppearanceError] = useState<string | null>(null);

  // Filters & busy indicators
  const [reportFilter, setReportFilter] = useState<"pending" | "resolved" | "all">("pending");
  const [userSearch, setUserSearch] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [savingAppearance, setSavingAppearance] = useState(false);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const showToast = useCallback((kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3500);
  }, []);

  // Verify whether signed-in user is Founder Admin, Sevadar, Page Editor, or Scholar
  useEffect(() => {
    let active = true;

    if (!authReady) {
      return;
    }

    let verification = 0;
    const verifyAccess = async () => {
      const request = ++verification;
      if (!user) {
        if (active) {
          setHasAdminAccess(false);
          setCanManageKirtan(false);
          setIsFounder(false);
          setMyRole("member");
          setUnverifiedAdminWarning(false);
          setAccessChecked(true);
        }
        return;
      }

      // Founder status comes only from the server; the browser holds no admin email list.
      const roleInfo = await getVerifiedServerRole({ force: true });
      const emailAdmin = roleInfo.isFounder || roleInfo.founderNeedsEmailVerification;
      let verifiedEmailAdmin = roleInfo.isFounder;
      let resolvedRole: SangatRole = verifiedEmailAdmin ? "founder" : "member";
      let managementAllowed = false;
      let automationAllowed = false;
      let serverChecked = false;

      // Check authoritative server role & emailVerified via /api/admin/overview first
      try {
        const authHeaders = await getFreshAuthHeaders();
        const srvRes = await fetch("/api/admin/overview", {
          cache: "no-store",
          credentials: "include",
          headers: authHeaders,
        });
        const srvData = (await srvRes.json().catch(() => null)) as {
          ok?: boolean;
          permissions?: {
            role?: string;
            isFounder?: boolean;
            emailVerified?: boolean;
            canManageKirtan?: boolean;
            canReviewAutomation?: boolean;
          };
        } | null;
        if (srvData?.permissions) {
          serverChecked = true;
          managementAllowed = srvData.permissions.canManageKirtan === true;
          automationAllowed = srvData.permissions.canReviewAutomation === true;
          verifiedEmailAdmin = srvData.permissions.isFounder === true;
          resolvedRole = "member";
          if (srvData.permissions.isFounder) {
            verifiedEmailAdmin = true;
            resolvedRole = "founder";
          } else if (srvData.permissions.role) {
            const r = normalizeRole(srvData.permissions.role);
            if (r !== "member" && r !== "founder") resolvedRole = r;
          }
        }
      } catch {
        // Fallback to client Firestore role read below
      }

      if (!serverChecked && !verifiedEmailAdmin && resolvedRole === "member") {
        try {
          const db = getFirebaseDb();
          if (db && user.id) {
            const snap = await getDoc(doc(db, "profiles", user.id));
            if (snap.exists()) {
              const r = normalizeRole(
                (snap.data() as Record<string, unknown>).role
              );
              // Never elevate to Founder based solely on a client-editable profile or unverified email
              if (r !== "member" && r !== "founder" && r !== "page_editor") resolvedRole = r;
            }
          }
        } catch {
          // Non-fatal
        }
      }

      if (active && request === verification) {
        setCanManageKirtan(managementAllowed);
        setCanUseAutomation(automationAllowed);
        setUnverifiedAdminWarning(emailAdmin && !verifiedEmailAdmin);
        const founderFlag = verifiedEmailAdmin;
        setMyRole(resolvedRole);
        setIsFounder(founderFlag);
        setHasAdminAccess(
          founderFlag ||
            resolvedRole === "sevadar" ||
            resolvedRole === "scholar" ||
            (resolvedRole === "page_editor" && managementAllowed)
        );
        const allowed = NAV_ITEMS.filter((item) =>
          item.roles.includes(founderFlag ? "founder" : resolvedRole) &&
          (item.id !== "kirtan" || managementAllowed) &&
          (item.id !== "automation" || automationAllowed)
        );
        setSection((current) => allowed.some((item) => item.id === current)
          ? current
          : allowed[0]?.id || "overview");

        setAccessChecked(true);
      }
    };

    void verifyAccess();
    const db = user ? getFirebaseDb() : null;
    const unsubscribe = db && user
      ? onSnapshot(doc(db, "profiles", user.id), () => void verifyAccess(), () => {})
      : undefined;
    const recheck = () => void verifyAccess();
    window.addEventListener("focus", recheck);
    return () => {
      active = false;
      unsubscribe?.();
      window.removeEventListener("focus", recheck);
    };
  }, [user, authReady]);

  // Fetch all Command Center collections (fixed stale closure + Bearer auth headers)
  const refreshAllData = useCallback(async () => {
    setLoadingData(true);
    setDataError(null);
    try {
      const db = getFirebaseDb();
      const authHeaders = await getFreshAuthHeaders();
      const isModRole = isFounder || myRole === "sevadar";
      const errors: string[] = [];

      const [
        overviewRes,
        usersList,
        reportsList,
        articlesRes,
        flyersSnap,
        appearanceRes,
        appsRes,
        logsList,
        libRes,
      ] = await Promise.all([
        fetch("/api/admin/overview?fresh=1", {
          cache: "no-store",
          credentials: "include",
          headers: authHeaders,
        })
          .then((r) => r.json().catch(() => null))
          .catch(() => null),
        isModRole
          ? fetchManagedUsers().catch((e) => {
              errors.push(`Members list: ${e instanceof Error ? e.message : "denied"}`);
              return [] as ManagedUserProfile[];
            })
          : Promise.resolve([] as ManagedUserProfile[]),
        isModRole
          ? fetchModerationReports().catch((e) => {
              errors.push(`Reports: ${e instanceof Error ? e.message : "denied"}`);
              return [] as ModerationReportRecord[];
            })
          : Promise.resolve([] as ModerationReportRecord[]),
        fetch("/api/articles?status=all", {
          cache: "no-store",
          credentials: "include",
          headers: authHeaders,
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        isModRole && db
          ? getDocs(
              query(
                collection(db, "samagam_flyers"),
                orderBy("created_at", "desc"),
                limit(80)
              )
            ).catch(() => null)
          : Promise.resolve(null),
        isFounder
          ? fetch("/api/admin/appearance?fresh=1", {
              cache: "no-store",
              credentials: "include",
              headers: authHeaders,
            })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null)
          : Promise.resolve(null),
        isFounder
          ? fetch("/api/role-applications?scope=all", {
              cache: "no-store",
              credentials: "include",
              headers: authHeaders,
            })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null)
          : Promise.resolve(null),
        isModRole
          ? fetchModerationLogs(80).catch(() => [] as ModerationLogRecord[])
          : Promise.resolve([] as ModerationLogRecord[]),
        fetch("/api/library?status=all&limit=50", {
          cache: "no-store",
          credentials: "include",
          headers: authHeaders,
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);

      if (overviewRes?.ok && overviewRes.stats) {
        setOverviewStats(overviewRes.stats as AdminOverviewStats);
      } else if (overviewRes?.error) {
        errors.push(`Overview stats: ${overviewRes.error}`);
      }

      setUsers(usersList);
      setReports(reportsList);
      setAuditLogs(logsList);
      if (appsRes?.ok && Array.isArray(appsRes.applications)) {
        setRoleApps(appsRes.applications as RoleApplicationRecord[]);
      }
      if (libRes?.ok && Array.isArray(libRes.works)) {
        setLibraryWorks(libRes.works as PuratanLibraryWorkRecord[]);
      }

      if (articlesRes?.ok && Array.isArray(articlesRes.articles)) {
        setArticles(articlesRes.articles as ArticleRecord[]);
      }

      if (flyersSnap) {
        const list: SamagamFlyerRecord[] = [];
        flyersSnap.forEach((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          list.push({
            id: String(d.id || docSnap.id),
            title: String(d.title || "Sangat Program"),
            venue: String(d.venue || "Gurdwara Sahib"),
            event_date: String(d.event_date || ""),
            event_time: String(d.event_time || ""),
            country: String(d.country || "Global"),
            city: String(d.city || ""),
            category: String(d.category || "Kirtan Samagam"),
            organizer_name: String(d.organizer_name || "Sangat Organizer"),
            tags: Array.isArray(d.tags)
              ? d.tags.map((t) => String(t || "").trim()).filter(Boolean)
              : [],
            image_url: String(d.image_url || "/images/puratan-darbar.jpg"),
            storage_path:
              typeof d.storage_path === "string" ? d.storage_path : null,
            created_by_uid: String(d.created_by_uid || ""),
            created_by_name: String(d.created_by_name || "Sangat Member"),
            is_verified_organizer: Boolean(d.is_verified_organizer),
            notes: String(d.notes || ""),
            created_at: normalizeFlyerTimestamp(d.created_at),
            isCuratedSample: false,
          });
        });
        setFlyers(list);
      }

      if (appearanceRes?.ok && appearanceRes.settings) {
        const loaded = appearanceRes.settings as SiteAppearanceSettings;
        setAppearance(loaded);
        setLastConfirmedAppearance(loaded);
        setAppearanceSaveState("idle");
        setAppearanceError(null);
      }

      if (errors.length > 0) {
        setDataError(errors.join(" · "));
      }
    } finally {
      setLoadingData(false);
    }
  }, [isFounder, myRole]);

  useEffect(() => {
    if (hasAdminAccess) {
      void refreshAllData();
    }
  }, [hasAdminAccess, refreshAllData]);

  useEffect(() => {
    if (!hasAdminAccess) return;
    const onSessionSynced = () => void refreshAllData();
    window.addEventListener("learnsikhi-session-synced", onSessionSynced);
    return () => {
      window.removeEventListener("learnsikhi-session-synced", onSessionSynced);
    };
  }, [hasAdminAccess, refreshAllData]);

  // Derived metrics & filtered lists
  const pendingReportsCount = useMemo(
    () => reports.filter((r) => r.status === "pending").length,
    [reports]
  );

  const filteredReports = useMemo(() => {
    if (reportFilter === "pending") {
      return reports.filter((r) => r.status === "pending");
    }
    if (reportFilter === "resolved") {
      return reports.filter((r) => r.status !== "pending");
    }
    return reports;
  }, [reports, reportFilter]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.display_name.toLowerCase().includes(q) ||
        u.handle.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  // Moderation Actions
  const handleReportAction = async (
    report: ModerationReportRecord,
    action: "approve" | "hide" | "warn" | "mute24h" | "mute7d"
  ) => {
    setBusyKey(`rep-${report.id}`);
    const actor = user?.email || "Admin";
    try {
      if (action === "approve") {
        await updateModerationReportStatus(
          report.id,
          "approved",
          actor,
          "Approved as respectful discussion"
        );
        if (user?.id) {
          await appendModerationLog({
            action: "dismiss_report",
            target_type: report.target_type,
            target_id: report.target_id,
            reason: "Approved as respectful discussion",
            moderator_uid: user.id,
            moderator_name: actor,
            moderator_role: myRole,
            reversible: true,
          });
        }
        setReports((prev) =>
          prev.map((r) => (r.id === report.id ? { ...r, status: "approved" } : r))
        );
        showToast("ok", "Report dismissed — content approved.");
      } else if (action === "hide") {
        if (report.target_type === "sikhstacks" && report.target_id) {
          const hideRes = await fetch(
            `/api/articles/${encodeURIComponent(report.target_id)}`,
            {
              method: "PATCH",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                status: "hidden",
                hidden_reason: report.reason || "Hidden by community moderation",
              }),
            }
          ).catch(() => null);
          if (!hideRes?.ok) {
            throw new Error("Could not hide reported SikhStacks article.");
          }
          setArticles((prev) =>
            prev.map((a) =>
              a.id === report.target_id ? { ...a, status: "hidden" } : a
            )
          );
        } else if (report.target_type === "comment" && report.target_id) {
          const hideRes = await fetch(
            `/api/post-comments?commentId=${encodeURIComponent(report.target_id)}&reason=${encodeURIComponent(report.reason || "Hidden by moderation")}`,
            { method: "DELETE", credentials: "include" }
          ).catch(() => null);
          if (!hideRes?.ok) {
            throw new Error("Could not hide reported comment.");
          }
        } else if (report.target_type === "samagam_flyer" && report.target_id) {
          const matchedFlyer = flyers.find((f) => f.id === report.target_id);
          if (matchedFlyer) {
            await deleteSamagamFlyerDoc(matchedFlyer).catch(() => null);
            setFlyers((prev) => prev.filter((f) => f.id !== report.target_id));
          }
        } else if (report.target_type === "vichaar" && report.target_id) {
          const hideRes = await fetch("/api/vichaars/moderate", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: report.target_id,
              action: "hide",
              reason: report.reason || "Hidden by community moderation",
            }),
          }).catch(() => null);
          if (!hideRes?.ok) {
            throw new Error("Could not hide reported Vichaar.");
          }
        }
        await updateModerationReportStatus(
          report.id,
          "hidden",
          actor,
          "Content reversibly hidden by moderator"
        );
        if (user?.id) {
          await appendModerationLog({
            action: `hide_${report.target_type}`,
            target_type: report.target_type,
            target_id: report.target_id,
            reason: report.reason || "Hidden by community moderation",
            moderator_uid: user.id,
            moderator_name: actor,
            moderator_role: myRole,
            reversible: true,
          });
        }
        setReports((prev) =>
          prev.map((r) => (r.id === report.id ? { ...r, status: "hidden" } : r))
        );
        showToast("ok", "Content hidden/deleted and report resolved.");
      } else if (action === "warn") {
        if (report.target_author_uid) {
          const targetUser = users.find((u) => u.uid === report.target_author_uid);
          const nextCount = (targetUser?.warnings_count || 0) + 1;
          await updateUserRoleOrSanction(report.target_author_uid, {
            warnings_count: nextCount,
          });
          setUsers((prev) =>
            prev.map((u) =>
              u.uid === report.target_author_uid
                ? { ...u, warnings_count: nextCount }
                : u
            )
          );
        }
        await updateModerationReportStatus(
          report.id,
          "warned",
          actor,
          "Formal warning issued to author"
        );
        setReports((prev) =>
          prev.map((r) => (r.id === report.id ? { ...r, status: "warned" } : r))
        );
        showToast("ok", "Warning recorded on member profile.");
      } else if (action === "mute24h" || action === "mute7d") {
        const hours = action === "mute24h" ? 24 : 24 * 7;
        const untilDate = new Date(Date.now() + hours * 60 * 60 * 1000);
        if (report.target_author_uid) {
          await updateUserRoleOrSanction(report.target_author_uid, {
            muted_until: Timestamp.fromDate(untilDate),
          });
          setUsers((prev) =>
            prev.map((u) =>
              u.uid === report.target_author_uid
                ? { ...u, muted_until: untilDate.toISOString() }
                : u
            )
          );
        }
        await updateModerationReportStatus(
          report.id,
          "muted",
          actor,
          `Author muted for ${action === "mute24h" ? "24 hours" : "7 days"}`
        );
        setReports((prev) =>
          prev.map((r) => (r.id === report.id ? { ...r, status: "muted" } : r))
        );
        showToast(
          "ok",
          `Author muted for ${action === "mute24h" ? "24 hours" : "7 days"}.`
        );
      }
    } catch (err) {
      showToast(
        "err",
        err instanceof Error ? err.message : "Moderation action failed."
      );
    } finally {
      setBusyKey(null);
    }
  };

  // User Role & Sanction Actions
  const handleChangeRole = async (uid: string, nextRole: SangatRole) => {
    setBusyKey(`user-${uid}`);
    try {
      await updateUserRoleOrSanction(uid, { role: nextRole });
      setUsers((prev) =>
        prev.map((u) => (u.uid === uid ? { ...u, role: nextRole } : u))
      );
      showToast("ok", `Updated role to ${ROLE_META[nextRole].label}.`);
    } catch (err) {
      showToast(
        "err",
        err instanceof Error ? err.message : "Could not update role."
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleMuteUser = async (uid: string, hours: number | null) => {
    setBusyKey(`user-${uid}`);
    try {
      const untilDate =
        hours !== null ? new Date(Date.now() + hours * 60 * 60 * 1000) : null;
      await updateUserRoleOrSanction(uid, {
        muted_until: untilDate ? Timestamp.fromDate(untilDate) : null,
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === uid
            ? { ...u, muted_until: untilDate ? untilDate.toISOString() : null }
            : u
        )
      );
      showToast(
        "ok",
        hours === null
          ? "Member unmuted."
          : `Member muted for ${hours === 24 ? "24h" : "7 days"}.`
      );
    } catch (err) {
      showToast(
        "err",
        err instanceof Error ? err.message : "Could not update mute status."
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleBanUser = async (target: ManagedUserProfile) => {
    setBusyKey(`user-${target.uid}`);
    const nextBanned = !target.is_banned;
    try {
      await updateUserRoleOrSanction(target.uid, { is_banned: nextBanned });
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === target.uid ? { ...u, is_banned: nextBanned } : u
        )
      );
      showToast(
        "ok",
        nextBanned
          ? `${target.display_name} has been banned from posting.`
          : `${target.display_name} has been unbanned.`
      );
    } catch (err) {
      showToast(
        "err",
        err instanceof Error ? err.message : "Could not update ban status."
      );
    } finally {
      setBusyKey(null);
    }
  };

  // Helper to update appearance draft & mark unsaved
  const updateAppearanceDraft = (
    updater: (prev: SiteAppearanceSettings) => SiteAppearanceSettings
  ) => {
    setAppearance((prev) => updater(prev));
    setAppearanceSaveState("unsaved");
    setAppearanceError(null);
  };

  // Appearance Save (verifies persistence via Firestore read-back & rolls back on failure)
  const handleSaveAppearance = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAppearance(true);
    setAppearanceSaveState("saving");
    setAppearanceError(null);
    try {
      const result = await saveSiteAppearanceSettings(
        appearance,
        user?.email || "Admin"
      );
      if (result.conflict && result.latestSettings) {
        setAppearance(result.latestSettings);
        setLastConfirmedAppearance(result.latestSettings);
        setAppearanceSaveState("failed");
        setAppearanceError(
          result.error ||
            "Conflict: Another administrator saved newer settings. Loaded latest Firebase configuration."
        );
        showToast(
          "err",
          "Another admin updated appearance concurrently — loaded latest saved settings."
        );
        return;
      }
      if (!result.ok || !result.settings) {
        // Restore previous confirmed Firebase settings on failure
        setAppearance(lastConfirmedAppearance);
        setAppearanceSaveState("failed");
        const msg =
          result.error || "Failed to save site appearance to Firebase.";
        setAppearanceError(msg);
        showToast("err", msg);
        return;
      }
      setAppearance(result.settings);
      setLastConfirmedAppearance(result.settings);
      setAppearanceSaveState("saved");
      showToast(
        "ok",
        `Saved & verified in Firebase (v${result.settings.version ?? 1}) — live across all tabs!`
      );
    } catch (err) {
      setAppearance(lastConfirmedAppearance);
      setAppearanceSaveState("failed");
      const msg =
        err instanceof Error ? err.message : "Failed to save site appearance.";
      setAppearanceError(msg);
      showToast("err", msg);
    } finally {
      setSavingAppearance(false);
    }
  };

  // Flyer & Article Manager Actions
  const handleToggleVerifyFlyer = async (flyer: SamagamFlyerRecord) => {
    setBusyKey(`flyer-${flyer.id}`);
    const next = !flyer.is_verified_organizer;
    try {
      await toggleFlyerVerifiedDoc(flyer.id, next);
      setFlyers((prev) =>
        prev.map((f) =>
          f.id === flyer.id ? { ...f, is_verified_organizer: next } : f
        )
      );
      showToast(
        "ok",
        next ? "Organizer verified on flyer!" : "Organizer verification removed."
      );
    } catch (err) {
      showToast(
        "err",
        err instanceof Error ? err.message : "Could not update flyer."
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteFlyer = async (flyer: SamagamFlyerRecord) => {
    if (!window.confirm(`Delete flyer "${flyer.title}"?`)) return;
    setBusyKey(`flyer-${flyer.id}`);
    try {
      await deleteSamagamFlyerDoc(flyer);
      setFlyers((prev) => prev.filter((f) => f.id !== flyer.id));
      showToast("ok", "Samagam flyer removed.");
    } catch (err) {
      showToast(
        "err",
        err instanceof Error ? err.message : "Could not delete flyer."
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleFeatureArticle = async (article: ArticleRecord) => {
    setBusyKey(`art-${article.id}`);
    const isFeatured =
      article.is_featured === true ||
      (Array.isArray(article.tags) && article.tags.includes("Featured"));
    try {
      const res = await fetch(
        `/api/articles/${encodeURIComponent(article.id)}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_featured: !isFeatured }),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not update article.");
      }
      setArticles((prev) =>
        prev.map((a) => (a.id === article.id ? (data.article as ArticleRecord) : a))
      );
      showToast(
        "ok",
        isFeatured
          ? "Article unfeatured (author preserved)."
          : "Article marked as Featured (author preserved)!"
      );
    } catch (err) {
      showToast(
        "err",
        err instanceof Error ? err.message : "Could not update article."
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleHideArticle = async (article: ArticleRecord) => {
    const isHidden = article.status === "hidden";
    const reason = isHidden
      ? "Restored by moderator"
      : window.prompt(
          `Reason for reversibly hiding "${article.title}" (logged in audit trail):`,
          "Policy review / moderation hold"
        );
    if (!isHidden && reason === null) return;
    setBusyKey(`art-${article.id}`);
    try {
      const res = await fetch(
        `/api/articles/${encodeURIComponent(article.id)}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: isHidden ? "published" : "hidden",
            hidden_reason: isHidden ? null : reason || "Hidden by moderation",
          }),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not update article status.");
      }
      setArticles((prev) =>
        prev.map((a) => (a.id === article.id ? (data.article as ArticleRecord) : a))
      );
      showToast(
        "ok",
        isHidden ? "Article restored to published." : "Article reversibly hidden."
      );
    } catch (err) {
      showToast(
        "err",
        err instanceof Error ? err.message : "Could not update article."
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleEditorialReview = async (
    article: ArticleRecord,
    action: "approve" | "independent_review" | "request_revisions"
  ) => {
    setBusyKey(`ed-${article.id}`);
    try {
      const payload: Record<string, unknown> =
        action === "approve"
          ? { status: "published", review_status: "unreviewed" }
          : action === "independent_review"
            ? {
                status: "published",
                review_status: "independently_reviewed",
                review_note: "Independently reviewed for scholarly accuracy and citations.",
              }
            : {
                status: "draft",
                review_status: "unreviewed",
                review_note: "Returned to draft for author revisions.",
              };

      const res = await fetch(
        `/api/articles/${encodeURIComponent(article.id)}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Editorial action failed.");
      }
      setArticles((prev) =>
        prev.map((a) => (a.id === article.id ? (data.article as ArticleRecord) : a))
      );
      showToast(
        "ok",
        action === "independent_review"
          ? "Marked as Independently Reviewed."
          : action === "approve"
            ? "Article approved and published."
            : "Returned to draft for revisions."
      );
    } catch (err) {
      showToast(
        "err",
        err instanceof Error ? err.message : "Editorial action failed."
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleReviewApplication = async (
    app: RoleApplicationRecord,
    status: "approved" | "declined"
  ) => {
    const note = window.prompt(
      `Optional note for ${app.applicant_name} (${status}):`,
      status === "approved"
        ? `Welcome as ${app.requested_role.replace("_", " ")} on Learn Sikhi!`
        : ""
    );
    if (note === null) return;
    setBusyKey(`app-${app.id}`);
    try {
      const res = await fetch("/api/role-applications", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: app.id, status, review_note: note }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not review application.");
      }
      setRoleApps((prev) =>
        prev.map((a) =>
          a.id === app.id ? (data.application as RoleApplicationRecord) : a
        )
      );
      showToast(
        "ok",
        status === "approved"
          ? `Approved ${app.applicant_name} as ${app.requested_role.replace("_", " ")}.`
          : `Declined application for ${app.applicant_name}.`
      );
    } catch (err) {
      showToast(
        "err",
        err instanceof Error ? err.message : "Could not update application."
      );
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div
      style={{
        backgroundColor: "transparent",
        color: "var(--text-primary)",
      }}
      className="min-h-screen flex flex-col"
    >
      <Header solid />

      <main className="relative z-10 flex-1 w-full min-w-0 max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 pb-24">
        {!accessChecked ? (
          <div className="flex items-center justify-center py-24 gap-2 text-sm opacity-75">
            <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-primary)]" />
            Verifying Command Center credentials…
          </div>
        ) : !hasAdminAccess ? (
          <section className="theme-card max-w-lg mx-auto my-12 rounded-3xl border p-8 text-center space-y-4 shadow-xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-400/15 text-gold">
              <Shield className="h-6 w-6" />
            </div>
            <h1 className="font-serif text-2xl font-bold">
              Admin &amp; Sevadar Command Center
            </h1>
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-xs sm:text-sm leading-relaxed"
            >
              {unverifiedAdminWarning
                ? `Signed in as ${user?.email}, but Firebase Auth reports this email is not yet verified (email_verified: false). For platform security, verify your email address below and then refresh your session to unlock the Founder Command Center.`
                : user
                  ? `Signed in as ${user.email || user.id}, which does not currently have verified Founder, Sevadar, Page Editor, or Scholar access.`
                  : "This workspace is restricted to verified LearnSikhi Founders, Sevadars, Page Editors, and Scholars. Please sign in with an authorized account to continue."}
            </p>
            {verifyFeedback && (
              <p
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  verifyFeedback.kind === "ok"
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                    : "border-red-500/40 bg-red-500/10 text-red-300"
                }`}
              >
                {verifyFeedback.text}
              </p>
            )}
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              {unverifiedAdminWarning ? (
                <>
                  <button
                    type="button"
                    disabled={verifyingEmailAction !== null}
                    onClick={async () => {
                      setVerifyingEmailAction("send");
                      setVerifyFeedback(null);
                      try {
                        const fbUser = getFirebaseAuth()?.currentUser;
                        if (!fbUser) {
                          throw new Error("No active Firebase session found.");
                        }
                        await sendEmailVerification(fbUser);
                        setVerifyFeedback({
                          kind: "ok",
                          text: `Verification email sent to ${fbUser.email}. Click the link in your inbox, then click "I've Verified — Refresh Session" below.`,
                        });
                      } catch (err) {
                        setVerifyFeedback({
                          kind: "err",
                          text:
                            err instanceof Error
                              ? err.message
                              : "Could not send verification email.",
                        });
                      } finally {
                        setVerifyingEmailAction(null);
                      }
                    }}
                    style={{
                      background:
                        "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                      color: "var(--cta-text)",
                    }}
                    className="rounded-xl px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider shadow-sm hover:brightness-105 disabled:opacity-50"
                  >
                    {verifyingEmailAction === "send"
                      ? "Sending…"
                      : "Send Verification Email"}
                  </button>
                  <button
                    type="button"
                    disabled={verifyingEmailAction !== null}
                    onClick={async () => {
                      setVerifyingEmailAction("refresh");
                      setVerifyFeedback(null);
                      try {
                        const refreshed = await refreshSession();
                        if (refreshed?.emailVerified) {
                          setVerifyFeedback({
                            kind: "ok",
                            text: "Email verified! Unlocking Founder Command Center…",
                          });
                        } else {
                          setVerifyFeedback({
                            kind: "err",
                            text: "Firebase Auth still reports this email as unverified. Please click the verification link in your inbox first, then try again.",
                          });
                        }
                      } catch (err) {
                        setVerifyFeedback({
                          kind: "err",
                          text:
                            err instanceof Error
                              ? err.message
                              : "Could not refresh session.",
                        });
                      } finally {
                        setVerifyingEmailAction(null);
                      }
                    }}
                    style={{ borderColor: "var(--accent-primary)" }}
                    className="rounded-xl border px-4 py-2.5 text-xs font-bold hover:bg-amber-400/10 disabled:opacity-50"
                  >
                    {verifyingEmailAction === "refresh"
                      ? "Refreshing…"
                      : "I've Verified — Refresh Session"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOut("/login?next=%2Fadmin")}
                    style={{ borderColor: "var(--card-border)" }}
                    className="rounded-xl border px-4 py-2.5 text-xs font-bold opacity-85 hover:opacity-100"
                  >
                    Sign Out &amp; Switch Account
                  </button>
                </>
              ) : user ? (
                <>
                  <button
                    type="button"
                    onClick={() => void signOut("/login?next=%2Fadmin")}
                    style={{
                      background:
                        "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                      color: "var(--cta-text)",
                    }}
                    className="rounded-xl px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider shadow-sm hover:brightness-105"
                  >
                    Sign Out &amp; Switch Account
                  </button>
                  <Link
                    href="/"
                    style={{ borderColor: "var(--card-border)" }}
                    className="rounded-xl border px-4 py-2.5 text-xs font-bold"
                  >
                    Return Home
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    href="/login?next=%2Fadmin"
                    style={{
                      background:
                        "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                      color: "var(--cta-text)",
                    }}
                    className="rounded-xl px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider shadow-sm hover:brightness-105"
                  >
                    Sign In with Admin Account
                  </Link>
                  <Link
                    href="/"
                    style={{ borderColor: "var(--card-border)" }}
                    className="rounded-xl border px-4 py-2.5 text-xs font-bold"
                  >
                    Return Home
                  </Link>
                </>
              )}
            </div>
          </section>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start min-w-0 max-w-full">
            {/* ==============================================================
                SIDEBAR NAVIGATION
            ============================================================== */}
            <aside
              style={{
                top: "calc(var(--site-header-height, 108px) + 16px)",
                maxHeight: "calc(100vh - var(--site-header-height, 108px) - 32px)",
              }}
              className="lg:col-span-3 lg:sticky lg:overflow-y-auto no-scrollbar space-y-4 min-w-0 max-w-full"
            >
              <div className="theme-card rounded-3xl border p-4 sm:p-5 space-y-4 shadow-sm min-w-0 max-w-full">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--card-border)]">
                  <div className="min-w-0">
                    <p
                      style={{ color: "var(--accent-text, var(--accent-primary))" }}
                      className="text-[10px] font-extrabold uppercase tracking-[0.2em]"
                    >
                      Admin Command Center
                    </p>
                    <h1 className="font-serif text-lg font-bold truncate">
                      LearnSikhi Ops
                    </h1>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${ROLE_META[myRole].colorClass}`}
                  >
                    {ROLE_META[myRole].label}
                  </span>
                </div>

                {/* Desktop vertical nav / Mobile scrollable pills */}
                <nav
                  aria-label="Admin sections"
                  className="flex lg:flex-col gap-1.5 overflow-x-auto no-scrollbar lg:overflow-visible pb-1 lg:pb-0 max-w-full"
                >
                  {(() => {
                    const effectiveRole = isFounder ? "founder" : myRole;
                    const visibleItems = NAV_ITEMS.filter((item) =>
                      item.roles.includes(effectiveRole) && (item.id !== "kirtan" || canManageKirtan) &&
                      (item.id !== "automation" || canUseAutomation)
                    );
                    return visibleItems.map((item, idx) => {
                      const prevGroup = idx > 0 ? visibleItems[idx - 1].group : null;
                      const showGroupHeader = item.group !== prevGroup;
                      const active = section === item.id;
                      return (
                        <React.Fragment key={item.id}>
                          {showGroupHeader && (
                            <p
                              style={{ color: "var(--theme-text-muted)" }}
                              className={`hidden lg:block px-2.5 text-[10px] font-extrabold uppercase tracking-[0.18em] opacity-75 ${
                                idx > 0 ? "pt-2.5" : "pt-0.5"
                              }`}
                            >
                              {item.group}
                            </p>
                          )}
                          <button
                            type="button"
                            onClick={() => setSection(item.id)}
                            style={
                              active
                                ? {
                                    backgroundColor: "var(--card-hover)",
                                    borderColor: "var(--accent-primary)",
                                    color: "var(--text-primary)",
                                  }
                                : {
                                    borderColor: "transparent",
                                    color: "var(--theme-text-muted)",
                                  }
                            }
                            className="shrink-0 lg:shrink flex items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition hover:text-[var(--text-primary)]"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                style={
                                  active
                                    ? { color: "var(--accent-primary)" }
                                    : undefined
                                }
                              >
                                {item.icon}
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-bold truncate">
                                  {item.label}
                                </p>
                                <p className="hidden lg:block text-[10px] opacity-75 truncate">
                                  {item.description}
                                </p>
                              </div>
                            </div>
                            {item.id === "moderation" && pendingReportsCount > 0 && (
                              <span className="shrink-0 rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                                {pendingReportsCount}
                              </span>
                            )}
                          </button>
                        </React.Fragment>
                      );
                    });
                  })()}
                </nav>

                <div className="pt-3 border-t border-[var(--card-border)] flex flex-wrap lg:flex-col gap-2">
                  {isFounder && (
                    <button
                      type="button"
                      onClick={() => setLiveEditMode(!liveEditMode)}
                      className={`w-full rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        liveEditMode
                          ? "bg-emerald-600 text-white border-emerald-500"
                          : "border-[var(--card-border)] hover:border-[var(--accent-primary)]"
                      }`}
                    >
                      ✏️ Live Page Edit: {liveEditMode ? "ON" : "OFF"}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={loadingData}
                    onClick={() => void refreshAllData()}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--card-border)",
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold hover:border-[var(--accent-primary)] disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${loadingData ? "animate-spin" : ""}`}
                    />
                    Refresh Live Data
                  </button>
                </div>
              </div>
            </aside>

            {/* ==============================================================
                MAIN TABBED DASHBOARD WORKSPACE
            ============================================================== */}
            <div className="lg:col-span-9 space-y-5 min-w-0">
              <AnimatePresence>
                {toast && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    className={`rounded-2xl border px-4 py-3 text-xs font-bold flex items-center gap-2 ${
                      toast.kind === "err"
                        ? "border-red-500/50 bg-red-500/10 text-red-400"
                        : "border-emerald-500/50 bg-emerald-500/10 text-emerald-400"
                    }`}
                  >
                    {toast.kind === "err" ? (
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                    )}
                    <span>{toast.text}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* ------------------------------------------------------------
                  SECTION 1: OVERVIEW
              ------------------------------------------------------------ */}
              {section === "overview" && (
                <div className="space-y-6">
                  {dataError && (
                    <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-300 flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>Some dashboard collections could not be loaded: {dataError}</span>
                    </div>
                  )}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {(
                      [
                        {
                          label: "Sangat Members",
                          metric: overviewStats?.members,
                          icon: <Users className="h-4 w-4" />,
                          target: "users" as CommandSection,
                        },
                        {
                          label: "SikhStacks Articles",
                          metric: overviewStats?.articles,
                          icon: <FileText className="h-4 w-4" />,
                          target: "content" as CommandSection,
                        },
                        {
                          label: "Samagam Flyers",
                          metric: overviewStats?.flyers,
                          icon: <Globe2 className="h-4 w-4" />,
                          target: "content" as CommandSection,
                        },
                        {
                          label: "Pending Reports",
                          metric: overviewStats?.pendingReports,
                          icon: <Flag className="h-4 w-4" />,
                          target: "moderation" as CommandSection,
                          highlight:
                            (overviewStats?.pendingReports?.count ?? 0) > 0,
                        },
                        {
                          label: "Ask the Sangat Q&A",
                          metric: overviewStats?.qnaQuestions,
                          icon: <Sparkles className="h-4 w-4" />,
                          target: "overview" as CommandSection,
                        },
                        {
                          label: "Puratan Digital Library",
                          metric: overviewStats?.libraryWorks,
                          icon: <Shield className="h-4 w-4" />,
                          target: "editorial" as CommandSection,
                        },
                        {
                          label: "Pending Role Apps",
                          metric: overviewStats?.pendingRoleApps,
                          icon: <BadgeCheck className="h-4 w-4" />,
                          target: "applications" as CommandSection,
                          highlight:
                            (overviewStats?.pendingRoleApps?.count ?? 0) > 0,
                        },
                        {
                          label: "Articles Pending Review",
                          metric: overviewStats?.pendingArticles,
                          icon: <ShieldAlert className="h-4 w-4" />,
                          target: "editorial" as CommandSection,
                          highlight:
                            (overviewStats?.pendingArticles?.count ?? 0) > 0,
                        },
                      ] as Array<{
                        label: string;
                        metric: DashboardStatMetric | undefined;
                        icon: React.ReactNode;
                        target: CommandSection;
                        highlight?: boolean;
                      }>
                    ).map((stat) => {
                      const renderValue = () => {
                        if (loadingData && !stat.metric) return "Loading…";
                        if (!stat.metric) return "Unavailable";
                        if (stat.metric.state === "permission_denied")
                          return "Restricted";
                        if (stat.metric.state === "unavailable")
                          return "Unavailable";
                        return stat.metric.count ?? 0;
                      };
                      const val = renderValue();
                      const isNumeric = typeof val === "number";
                      return (
                        <button
                          key={stat.label}
                          type="button"
                          onClick={() => setSection(stat.target)}
                          className="theme-card theme-card-hover rounded-2xl border p-5 text-left space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              style={{
                                color: stat.highlight
                                  ? "#EF4444"
                                  : "var(--accent-primary)",
                              }}
                            >
                              {stat.icon}
                            </span>
                            {stat.highlight && (
                              <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-extrabold text-red-400">
                                Needs Review
                              </span>
                            )}
                          </div>
                          <p
                            className={
                              isNumeric
                                ? "font-serif text-3xl font-bold"
                                : "text-sm font-bold opacity-70 pt-2"
                            }
                          >
                            {val}
                          </p>
                          <p
                            style={{ color: "var(--theme-text-muted)" }}
                            className="text-xs font-semibold"
                          >
                            {stat.label}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  <div className="theme-card rounded-3xl border p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="font-serif text-xl font-bold">
                          Debate-Friendly AI Moderation Active
                        </h2>
                        <p
                          style={{ color: "var(--theme-text-muted)" }}
                          className="text-xs sm:text-sm mt-1 leading-relaxed"
                        >
                          LearnSikhi&apos;s <code>/api/moderate</code> guard
                          protects respectful Sikh debates, historical inquiry,
                          and Gurbani questions while flagging hate speech,
                          Gurbani mockery, harassment, or spam directly into the
                          Moderation Queue.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSection("moderation")}
                        style={{
                          background:
                            "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                          color: "var(--cta-text)",
                        }}
                        className="rounded-xl px-4 py-2 text-xs font-extrabold shadow-sm hover:brightness-105"
                      >
                        Open Moderation Queue ({pendingReportsCount})
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* ------------------------------------------------------------
                  SECTION 2: MODERATION QUEUE
              ------------------------------------------------------------ */}
              {section === "moderation" && (
                <section className="theme-card rounded-3xl border p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-serif text-2xl font-bold">
                        Moderation Queue
                      </h2>
                      <p
                        style={{ color: "var(--theme-text-muted)" }}
                        className="text-xs mt-0.5"
                      >
                        Review AI-flagged and community-reported items with
                        one-click actions.
                      </p>
                    </div>

                    <div
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--card-border)",
                      }}
                      className="inline-flex rounded-xl border p-1 text-xs font-bold"
                    >
                      {(["pending", "resolved", "all"] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setReportFilter(f)}
                          className={`rounded-lg px-3 py-1.5 capitalize transition ${
                            reportFilter === f
                              ? "bg-gradient-to-r from-gold to-saffron text-on-gold"
                              : "opacity-75 hover:opacity-100"
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredReports.length === 0 ? (
                    <div
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--card-border)",
                        color: "var(--theme-text-muted)",
                      }}
                      className="rounded-2xl border p-10 text-center text-sm space-y-1"
                    >
                      <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-500" />
                      <p className="font-bold text-[var(--text-primary)]">
                        Queue is clear!
                      </p>
                      <p className="text-xs">
                        No {reportFilter === "all" ? "" : reportFilter} reports
                        to review right now.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredReports.map((rep) => {
                        const busy = busyKey === `rep-${rep.id}`;
                        return (
                          <div
                            key={rep.id}
                            style={{
                              backgroundColor: "var(--bg-tertiary)",
                              borderColor: "var(--card-border)",
                            }}
                            className="rounded-2xl border p-4 sm:p-5 space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`rounded-full border px-2.5 py-0.5 font-extrabold uppercase ${
                                    rep.source === "ai"
                                      ? "border-purple-400/50 bg-purple-500/15 text-purple-300"
                                      : "border-amber-400/50 bg-amber-400/15 text-gold"
                                  }`}
                                >
                                  {rep.source === "ai"
                                    ? `AI Flag • ${rep.ai_category || "review"}`
                                    : "User Report"}
                                </span>
                                <span
                                  style={{ borderColor: "var(--card-border)" }}
                                  className="rounded-full border px-2 py-0.5 font-semibold uppercase"
                                >
                                  {rep.target_type}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 font-bold uppercase ${
                                    rep.status === "pending"
                                      ? "bg-red-500/15 text-red-400"
                                      : "bg-emerald-500/15 text-emerald-400"
                                  }`}
                                >
                                  {rep.status}
                                </span>
                              </div>
                              <span style={{ color: "var(--theme-text-muted)" }}>
                                Author: <strong>{rep.target_author_name}</strong>{" "}
                                · Reported by {rep.reporter_name}
                              </span>
                            </div>

                            <div className="space-y-1">
                              <h3 className="font-serif text-base font-bold">
                                {rep.target_title}
                              </h3>
                              <p className="text-xs font-semibold text-red-400">
                                Reason: {rep.reason}
                              </p>
                              {rep.content_excerpt && (
                                <p
                                  style={{
                                    backgroundColor: "var(--card-bg)",
                                    borderColor: "var(--card-border)",
                                    color: "var(--theme-text-muted)",
                                  }}
                                  className="rounded-xl border p-3 text-xs leading-relaxed line-clamp-4"
                                >
                                  {rep.content_excerpt}
                                </p>
                              )}
                            </div>

                            {rep.status === "pending" ? (
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleReportAction(rep, "approve")
                                  }
                                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleReportAction(rep, "hide")
                                  }
                                  className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-50"
                                >
                                  <EyeOff className="h-3.5 w-3.5" />
                                  Hide / Delete
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleReportAction(rep, "warn")
                                  }
                                  className="inline-flex items-center gap-1 rounded-xl border border-amber-400/50 bg-amber-400/15 px-3 py-1.5 text-xs font-bold text-gold hover:bg-amber-400/25 disabled:opacity-50"
                                >
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                  Warn
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleReportAction(rep, "mute24h")
                                  }
                                  className="inline-flex items-center gap-1 rounded-xl border border-orange-400/50 bg-orange-500/15 px-3 py-1.5 text-xs font-bold text-orange-400 hover:bg-orange-500/25 disabled:opacity-50"
                                >
                                  <VolumeX className="h-3.5 w-3.5" />
                                  Mute 24h
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleReportAction(rep, "mute7d")
                                  }
                                  className="inline-flex items-center gap-1 rounded-xl border border-red-400/50 bg-red-500/15 px-3 py-1.5 text-xs font-bold text-red-400 hover:bg-red-500/25 disabled:opacity-50"
                                >
                                  <VolumeX className="h-3.5 w-3.5" />
                                  Mute 7d
                                </button>
                              </div>
                            ) : (
                              <p
                                style={{ color: "var(--theme-text-muted)" }}
                                className="text-[11px]"
                              >
                                Resolved by {rep.resolved_by || "Moderator"}
                                {rep.resolution_note
                                  ? ` • ${rep.resolution_note}`
                                  : ""}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* ------------------------------------------------------------
                  SECTION 3: USERS & ROLES
              ------------------------------------------------------------ */}
              {section === "users" && (
                <section className="theme-card rounded-3xl border p-5 sm:p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="font-serif text-2xl font-bold">
                        Users &amp; Roles ({users.length})
                      </h2>
                      <p
                        style={{ color: "var(--theme-text-muted)" }}
                        className="text-xs mt-0.5"
                      >
                        Assign Page &amp; Content Editor, Flyer Uploader /
                        Organizer, Sevadar, or Scholar roles, or mute/ban abusive
                        accounts.
                      </p>
                    </div>

                    <div className="relative w-full sm:w-72">
                      <Search
                        style={{ color: "var(--theme-text-muted)" }}
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                      />
                      <input
                        type="search"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Search name, @handle, role…"
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--card-border)",
                          color: "var(--text-primary)",
                        }}
                        className="w-full rounded-xl border py-2 pl-9 pr-3 text-xs focus:border-[var(--accent-primary)] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Role Access Matrix */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {SANGAT_ROLES.map((r) => (
                      <div
                        key={r}
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--card-border)",
                        }}
                        className="rounded-xl border px-3 py-2 space-y-0.5"
                      >
                        <span
                          className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase ${ROLE_META[r].colorClass}`}
                        >
                          {ROLE_META[r].label}
                        </span>
                        <p
                          style={{ color: "var(--theme-text-muted)" }}
                          className="text-[11px] leading-snug"
                        >
                          {ROLE_META[r].description}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2.5">
                    {filteredUsers.map((u) => {
                      const busy = busyKey === `user-${u.uid}`;
                      const muted = isCurrentlyMuted(u.muted_until);
                      return (
                        <div
                          key={u.uid}
                          style={{
                            backgroundColor: "var(--bg-tertiary)",
                            borderColor: "var(--card-border)",
                          }}
                          className="rounded-2xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <SikhHeritageAvatar
                              preset={u.avatar_preset}
                              customDataUrl={u.avatar_url}
                              size="md"
                            />
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-sm font-bold truncate">
                                  {u.display_name}
                                </p>
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase ${ROLE_META[u.role].colorClass}`}
                                >
                                  {ROLE_META[u.role].label}
                                </span>
                                {u.is_banned && (
                                  <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                                    BANNED
                                  </span>
                                )}
                                {muted && (
                                  <span className="rounded-full bg-orange-500/20 px-2 py-0.5 text-[10px] font-extrabold text-orange-400">
                                    MUTED
                                  </span>
                                )}
                                {u.warnings_count > 0 && (
                                  <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-gold">
                                    {u.warnings_count} warn
                                  </span>
                                )}
                              </div>
                              <p
                                style={{ color: "var(--theme-text-muted)" }}
                                className="text-[11px] font-mono truncate"
                              >
                                @{u.handle} • {u.uid.slice(0, 12)}…
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <select
                              aria-label={`Role for ${u.display_name}`}
                              disabled={busy || !isFounder}
                              title={
                                isFounder
                                  ? "Assign role"
                                  : "Only Founders (Admins) can change user roles"
                              }
                              value={u.role}
                              onChange={(e) =>
                                void handleChangeRole(
                                  u.uid,
                                  e.target.value as SangatRole
                                )
                              }
                              style={{
                                backgroundColor: "var(--card-bg)",
                                borderColor: "var(--card-border)",
                                color: "var(--text-primary)",
                              }}
                              className="rounded-xl border px-2.5 py-1.5 text-xs font-bold focus:border-[var(--accent-primary)] focus:outline-none"
                            >
                              {SANGAT_ROLES.map((r) => (
                                <option
                                  key={r}
                                  value={r}
                                  disabled={r === "founder" && !isFounder}
                                >
                                  {ROLE_META[r].label}
                                </option>
                              ))}
                            </select>

                            {muted ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleMuteUser(u.uid, null)}
                                className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-bold text-emerald-400"
                              >
                                Unmute
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleMuteUser(u.uid, 24)}
                                  className="rounded-xl border border-orange-400/40 bg-orange-500/10 px-2.5 py-1.5 text-xs font-bold text-orange-400"
                                >
                                  Mute 24h
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleMuteUser(u.uid, 24 * 7)
                                  }
                                  className="rounded-xl border border-orange-400/40 bg-orange-500/10 px-2.5 py-1.5 text-xs font-bold text-orange-400"
                                >
                                  Mute 7d
                                </button>
                              </>
                            )}

                            <button
                              type="button"
                              disabled={busy || !isFounder || u.role === "founder"}
                              title={
                                isFounder
                                  ? u.is_banned
                                    ? "Unban user"
                                    : "Ban user"
                                  : "Only Founders (Admins) can ban or unban accounts"
                              }
                              onClick={() => void handleToggleBanUser(u)}
                              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold disabled:opacity-40 ${
                                u.is_banned
                                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
                                  : "border-red-500/40 bg-red-500/10 text-red-400 hover:bg-red-500/20"
                              }`}
                            >
                              <Ban className="h-3.5 w-3.5" />
                              {u.is_banned ? "Unban" : "Ban"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* ------------------------------------------------------------
                  SECTION 4: APPEARANCE & CARD CONTROLS
              ------------------------------------------------------------ */}
              {section === "appearance" && (
                <form
                  onSubmit={(e) => void handleSaveAppearance(e)}
                  className="theme-card rounded-3xl border p-5 sm:p-7 space-y-6"
                >
                  <div>
                    <h2 className="font-serif text-2xl font-bold">
                      Design Studio — Themes, Backgrounds &amp; Typography
                    </h2>
                    <p
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-xs mt-0.5"
                    >
                      Configure the default Learn Sikhi theme, ambient
                      background effects, typography, and announcement banner.
                      Visitors can still choose their own personal reading theme.
                    </p>
                  </div>

                  {/* Site Announcement Banner */}
                  <div
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--card-border)",
                    }}
                    className="rounded-2xl border p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Megaphone className="h-4 w-4 text-[var(--accent-primary)]" />
                        <span className="text-sm font-bold">
                          Site Announcement Banner
                        </span>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={appearance.announcement_enabled}
                          onChange={(e) =>
                            updateAppearanceDraft((prev) => ({
                              ...prev,
                              announcement_enabled: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 accent-gold"
                        />
                        {appearance.announcement_enabled ? "Visible" : "Hidden"}
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        maxLength={280}
                        value={appearance.announcement_text}
                        onChange={(e) =>
                          updateAppearanceDraft((prev) => ({
                            ...prev,
                            announcement_text: e.target.value,
                          }))
                        }
                        placeholder="e.g., Vaheguru Ji! Submit your local Gurpurab Samagam flyer in Explore & News."
                        style={{
                          backgroundColor: "var(--card-bg)",
                          borderColor: "var(--card-border)",
                          color: "var(--text-primary)",
                        }}
                        className="w-full rounded-xl border px-3.5 py-2 text-xs sm:text-sm focus:border-[var(--accent-primary)] focus:outline-none"
                      />
                      <input
                        type="text"
                        maxLength={300}
                        value={appearance.announcement_link}
                        onChange={(e) =>
                          updateAppearanceDraft((prev) => ({
                            ...prev,
                            announcement_link: e.target.value,
                          }))
                        }
                        placeholder="Optional link (e.g. /news or https://…)"
                        style={{
                          backgroundColor: "var(--card-bg)",
                          borderColor: "var(--card-border)",
                          color: "var(--text-primary)",
                        }}
                        className="w-full rounded-xl border px-3.5 py-2 text-xs sm:text-sm focus:border-[var(--accent-primary)] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Featured Card Accent Color */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="block text-xs font-extrabold uppercase tracking-[0.18em] text-[var(--accent-primary)]">
                        Featured Card Accent Color
                      </label>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          appearanceSaveState === "saved"
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
                            : appearanceSaveState === "saving"
                              ? "border-amber-400/40 bg-amber-400/15 text-gold"
                              : appearanceSaveState === "unsaved"
                                ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                                : appearanceSaveState === "failed"
                                  ? "border-red-500/50 bg-red-500/15 text-red-400"
                                  : "border-zinc-500/40 opacity-75"
                        }`}
                      >
                        {appearanceSaveState === "saved"
                          ? `Published Live (Rev ${appearance.version ?? 1})`
                          : appearanceSaveState === "saving"
                            ? "Publishing…"
                            : appearanceSaveState === "unsaved"
                              ? "Unsaved Draft"
                              : appearanceSaveState === "failed"
                                ? "Save Failed"
                                : `Published (Rev ${appearance.version ?? 0})`}
                      </span>
                    </div>
                    {appearanceError && (
                      <p className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                        {appearanceError}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {ACCENT_CHOICES.map((c) => {
                        const active = appearance.featured_accent === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() =>
                              updateAppearanceDraft((prev) => ({
                                ...prev,
                                featured_accent: c.id,
                              }))
                            }
                            style={{
                              backgroundColor: active
                                ? "var(--card-hover)"
                                : "var(--bg-tertiary)",
                              borderColor: active
                                ? c.swatch
                                : "var(--card-border)",
                            }}
                            className="inline-flex items-center gap-2 rounded-full border-2 px-3.5 py-1.5 text-xs font-bold transition"
                          >
                            <span
                              style={{ backgroundColor: c.swatch }}
                              className="h-3.5 w-3.5 rounded-full"
                            />
                            {c.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Administrator Default Site Theme (6 Modern Heritage Presets) */}
                  <div className="space-y-2.5">
                    <label className="block text-xs font-extrabold uppercase tracking-[0.18em] text-[var(--accent-primary)]">
                      Default Site Theme (6 Modern Presets)
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {(
                        [
                          { id: "ivory", label: "Ivory Editorial", desc: "Crisp sunlit paper & warm gold", bg: "#FAF8F4", accent: "#B4831D" },
                          { id: "parchment", label: "Puratan Parchment", desc: "Warm manuscript sepia & brass", bg: "#F4ECD8", accent: "#9A6B16" },
                          { id: "indigo", label: "Midnight Heritage", desc: "Deep charcoal & Darbar gold", bg: "#0E1015", accent: "#D4AF37" },
                          { id: "emerald", label: "Emerald Sanctuary", desc: "Serene pine forest & gold", bg: "#0B1612", accent: "#D4AF37" },
                          { id: "sapphire", label: "Royal Sapphire", desc: "Deep blue night & luminous gold", bg: "#0B1222", accent: "#EAB308" },
                          { id: "obsidian", label: "Titanium OLED", desc: "True black high-contrast studio", bg: "#000000", accent: "#E5C158" },
                        ] as { id: SiteDefaultThemeId; label: string; desc: string; bg: string; accent: string }[]
                      ).map((t) => {
                        const active = (appearance.default_theme || "ivory") === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() =>
                              updateAppearanceDraft((prev) => ({
                                ...prev,
                                default_theme: t.id,
                              }))
                            }
                            style={{
                              backgroundColor: active
                                ? "var(--card-hover)"
                                : "var(--bg-tertiary)",
                              borderColor: active
                                ? "var(--accent-primary)"
                                : "var(--card-border)",
                            }}
                            className="rounded-2xl border-2 p-3.5 text-left space-y-1.5 transition"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                style={{ backgroundColor: t.bg, borderColor: t.accent }}
                                className="h-4 w-4 rounded-full border-2 shrink-0"
                              />
                              <p className="text-sm font-bold">{t.label}</p>
                            </div>
                            <p
                              style={{ color: "var(--theme-text-muted)" }}
                              className="text-[11px]"
                            >
                              {t.desc}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Independent Background Effects & Watermark Controls */}
                  <div
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--card-border)",
                    }}
                    className="rounded-2xl border p-4 sm:p-5 space-y-4"
                  >
                    <label className="block text-xs font-extrabold uppercase tracking-[0.18em] text-[var(--accent-primary)]">
                      Background Effect &amp; Sacred Watermark Controls
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                      {(
                        [
                          { id: "minimal", label: "Minimal" },
                          { id: "aurora", label: "Soft Aurora" },
                          { id: "watermark", label: "Watermark" },
                          { id: "ambient_glow", label: "Ambient Glow" },
                          { id: "pure_oled", label: "Pure Flat" },
                          { id: "off", label: "Off" },
                        ] as { id: BackgroundEffectId; label: string }[]
                      ).map((eff) => {
                        const active = (appearance.background_effect || "minimal") === eff.id;
                        return (
                          <button
                            key={eff.id}
                            type="button"
                            onClick={() =>
                              updateAppearanceDraft((prev) => ({
                                ...prev,
                                background_effect: eff.id,
                              }))
                            }
                            style={{
                              backgroundColor: active
                                ? "var(--accent-primary)"
                                : "var(--card-bg)",
                              color: active
                                ? "var(--cta-text)"
                                : "var(--text-primary)",
                              borderColor: active
                                ? "var(--accent-primary)"
                                : "var(--card-border)",
                            }}
                            className="rounded-xl border px-2.5 py-2 text-xs font-bold transition"
                          >
                            {eff.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                      <label className="space-y-1">
                        <span className="font-bold">
                          Watermark Opacity ({Math.round((appearance.watermark_opacity ?? 0.08) * 100)}%)
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={0.25}
                          step={0.01}
                          value={appearance.watermark_opacity ?? 0.08}
                          onChange={(e) =>
                            updateAppearanceDraft((prev) => ({
                              ...prev,
                              watermark_opacity: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-[var(--accent-primary)]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold">
                          Watermark Scale ({(appearance.watermark_scale ?? 1).toFixed(1)}x)
                        </span>
                        <input
                          type="range"
                          min={0.6}
                          max={1.6}
                          step={0.1}
                          value={appearance.watermark_scale ?? 1}
                          onChange={(e) =>
                            updateAppearanceDraft((prev) => ({
                              ...prev,
                              watermark_scale: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-[var(--accent-primary)]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold block">Watermark Position</span>
                        <select
                          value={appearance.watermark_position || "center"}
                          onChange={(e) =>
                            updateAppearanceDraft((prev) => ({
                              ...prev,
                              watermark_position: e.target.value as WatermarkPositionId,
                            }))
                          }
                          style={{
                            backgroundColor: "var(--card-bg)",
                            borderColor: "var(--card-border)",
                          }}
                          className="w-full rounded-lg border px-2.5 py-1.5"
                        >
                          <option value="center">Centered</option>
                          <option value="top_right">Top Right</option>
                          <option value="bottom_right">Bottom Right</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold block">Effect Intensity</span>
                        <select
                          value={appearance.effect_intensity || "subtle"}
                          onChange={(e) =>
                            updateAppearanceDraft((prev) => ({
                              ...prev,
                              effect_intensity: e.target.value as EffectIntensityId,
                            }))
                          }
                          style={{
                            backgroundColor: "var(--card-bg)",
                            borderColor: "var(--card-border)",
                          }}
                          className="w-full rounded-lg border px-2.5 py-1.5"
                        >
                          <option value="subtle">Subtle</option>
                          <option value="balanced">Balanced</option>
                          <option value="rich">Rich</option>
                        </select>
                      </label>
                    </div>
                  </div>

                  {/* Independent Typography Family Controls */}
                  <div className="space-y-2.5">
                    <label className="block text-xs font-extrabold uppercase tracking-[0.18em] text-[var(--accent-primary)]">
                      Independent Typography Families
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                      <label className="space-y-1">
                        <span className="font-bold block">UI Interface Font</span>
                        <select
                          value={appearance.ui_font || "sans"}
                          onChange={(e) =>
                            updateAppearanceDraft((prev) => ({
                              ...prev,
                              ui_font: e.target.value as FontStyleId,
                            }))
                          }
                          style={{
                            backgroundColor: "var(--bg-tertiary)",
                            borderColor: "var(--card-border)",
                          }}
                          className="w-full rounded-xl border px-3 py-2"
                        >
                          <option value="sans">Modern Sans (Inter / Jakarta)</option>
                          <option value="serif">Heritage Serif</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold block">Heading Font</span>
                        <select
                          value={appearance.heading_font || "serif"}
                          onChange={(e) =>
                            updateAppearanceDraft((prev) => ({
                              ...prev,
                              heading_font: e.target.value as FontStyleId,
                            }))
                          }
                          style={{
                            backgroundColor: "var(--bg-tertiary)",
                            borderColor: "var(--card-border)",
                          }}
                          className="w-full rounded-xl border px-3 py-2"
                        >
                          <option value="serif">Editorial Serif (Playfair)</option>
                          <option value="sans">Clean Modern Sans</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold block">Long-Form Reading Font</span>
                        <select
                          value={appearance.reading_font || "serif"}
                          onChange={(e) =>
                            updateAppearanceDraft((prev) => ({
                              ...prev,
                              reading_font: e.target.value as FontStyleId,
                            }))
                          }
                          style={{
                            backgroundColor: "var(--bg-tertiary)",
                            borderColor: "var(--card-border)",
                          }}
                          className="w-full rounded-xl border px-3 py-2"
                        >
                          <option value="serif">Classic Reading Serif</option>
                          <option value="sans">Clean Modern Sans</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold block">Gurmukhi Script Font</span>
                        <select
                          value={appearance.gurmukhi_font || "noto"}
                          onChange={(e) =>
                            updateAppearanceDraft((prev) => ({
                              ...prev,
                              gurmukhi_font: e.target.value as GurmukhiFontId,
                            }))
                          }
                          style={{
                            backgroundColor: "var(--bg-tertiary)",
                            borderColor: "var(--card-border)",
                          }}
                          className="w-full rounded-xl border px-3 py-2"
                        >
                          <option value="noto">Noto Sans Gurmukhi</option>
                          <option value="classic">Classic Manuscript Gurmukhi</option>
                        </select>
                      </label>
                    </div>
                  </div>

                  {/* Typography Scale & Page Transitions */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="block text-xs font-extrabold uppercase tracking-[0.18em] text-[var(--accent-primary)]">
                        Global Typography Scale
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            { id: "compact", label: "Compact" },
                            { id: "standard", label: "Standard" },
                            { id: "comfortable", label: "Comfortable" },
                          ] as { id: SiteFontScaleId; label: string }[]
                        ).map((fs) => {
                          const active = (appearance.font_scale || "standard") === fs.id;
                          return (
                            <button
                              key={fs.id}
                              type="button"
                              onClick={() =>
                                updateAppearanceDraft((prev) => ({
                                  ...prev,
                                  font_scale: fs.id,
                                }))
                              }
                              style={{
                                backgroundColor: active
                                  ? "var(--card-hover)"
                                  : "var(--bg-tertiary)",
                                borderColor: active
                                  ? "var(--accent-primary)"
                                  : "var(--card-border)",
                              }}
                              className="rounded-xl border-2 px-3 py-1.5 text-xs font-bold transition"
                            >
                              {fs.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-xs font-extrabold uppercase tracking-[0.18em] text-[var(--accent-primary)]">
                        Page Navigation Transition
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            { id: "fade", label: "Gentle Fade" },
                            { id: "slide", label: "Subtle Rise" },
                            { id: "none", label: "Instant (No Motion)" },
                          ] as { id: SitePageTransitionId; label: string }[]
                        ).map((tr) => {
                          const active = (appearance.page_transition || "fade") === tr.id;
                          return (
                            <button
                              key={tr.id}
                              type="button"
                              onClick={() =>
                                updateAppearanceDraft((prev) => ({
                                  ...prev,
                                  page_transition: tr.id,
                                }))
                              }
                              style={{
                                backgroundColor: active
                                  ? "var(--card-hover)"
                                  : "var(--bg-tertiary)",
                                borderColor: active
                                  ? "var(--accent-primary)"
                                  : "var(--card-border)",
                              }}
                              className="rounded-xl border-2 px-3 py-1.5 text-xs font-bold transition"
                            >
                              {tr.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Card Surface Style */}
                  <div className="space-y-2.5">
                    <label className="block text-xs font-extrabold uppercase tracking-[0.18em] text-[var(--accent-primary)]">
                      Global Card Surface Style
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {SURFACE_CHOICES.map((s) => {
                        const active = appearance.card_surface_style === s.id;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() =>
                              updateAppearanceDraft((prev) => ({
                                ...prev,
                                card_surface_style: s.id,
                              }))
                            }
                            style={{
                              backgroundColor: active
                                ? "var(--card-hover)"
                                : "var(--bg-tertiary)",
                              borderColor: active
                                ? "var(--accent-primary)"
                                : "var(--card-border)",
                            }}
                            className="rounded-2xl border-2 p-4 text-left space-y-1 transition"
                          >
                            <p className="text-sm font-bold">{s.label}</p>
                            <p
                              style={{ color: "var(--theme-text-muted)" }}
                              className="text-[11px] leading-relaxed"
                            >
                              {s.subtitle}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Optional Custom Theme Color Overrides */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="block text-xs font-extrabold uppercase tracking-[0.18em] text-[var(--accent-primary)]">
                        Optional Custom Color Overrides
                      </label>
                      {(appearance.custom_bg_color ||
                        appearance.custom_card_color ||
                        appearance.custom_text_color) && (
                        <button
                          type="button"
                          onClick={() =>
                            updateAppearanceDraft((prev) => ({
                              ...prev,
                              custom_bg_color: null,
                              custom_card_color: null,
                              custom_text_color: null,
                            }))
                          }
                          className="text-[11px] font-bold text-gold hover:underline"
                        >
                          Reset to Theme Defaults
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] px-3 py-2">
                        <span>Page Background</span>
                        <input
                          type="color"
                          value={appearance.custom_bg_color || "#0F1115"}
                          onChange={(e) =>
                            updateAppearanceDraft((prev) => ({
                              ...prev,
                              custom_bg_color: e.target.value,
                            }))
                          }
                          className="h-6 w-8 rounded border-0 bg-transparent cursor-pointer"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] px-3 py-2">
                        <span>Card Background</span>
                        <input
                          type="color"
                          value={appearance.custom_card_color || "#171B24"}
                          onChange={(e) =>
                            updateAppearanceDraft((prev) => ({
                              ...prev,
                              custom_card_color: e.target.value,
                            }))
                          }
                          className="h-6 w-8 rounded border-0 bg-transparent cursor-pointer"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] px-3 py-2">
                        <span>Primary Text</span>
                        <input
                          type="color"
                          value={appearance.custom_text_color || "#F5F2EB"}
                          onChange={(e) =>
                            updateAppearanceDraft((prev) => ({
                              ...prev,
                              custom_text_color: e.target.value,
                            }))
                          }
                          className="h-6 w-8 rounded border-0 bg-transparent cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="flex justify-end pt-2 border-t border-[var(--card-border)]">
                    <button
                      type="submit"
                      disabled={savingAppearance}
                      style={{
                        background:
                          "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                        color: "var(--cta-text)",
                      }}
                      className="inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-xs font-extrabold uppercase tracking-wider shadow-sm hover:brightness-105 disabled:opacity-50"
                    >
                      {savingAppearance ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                      Save &amp; Apply Live
                    </button>
                  </div>
                </form>
              )}

              {/* ------------------------------------------------------------
                  SECTION: KIRTAN LIBRARY & UPLOAD MANAGER
              ------------------------------------------------------------ */}
              {section === "kirtan" && canManageKirtan && (
                <KirtanManagerPanel canCleanStaging={isFounder || myRole === "sevadar"} canPermanentlyDelete={isFounder} />
              )}
              {section === "library" && (isFounder || myRole === "sevadar" || myRole === "scholar") && (
                <LibraryImporterPanel canApprove={isFounder || myRole === "sevadar"} isFounder={isFounder} actorUid={user?.id} />
              )}
              {section === "automation" && canUseAutomation && <AutomationCentre founder={isFounder} />}

              {/* ------------------------------------------------------------
                  SECTION: ADVANCED DIAGNOSTICS (FOUNDER ONLY)
              ------------------------------------------------------------ */}
              {section === "diagnostics" && isFounder && (
                <section className="theme-card rounded-3xl border p-5 sm:p-7 space-y-4">
                  <div>
                    <h2 className="font-serif text-2xl font-bold">
                      Advanced Technical Diagnostics
                    </h2>
                    <p
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-xs mt-0.5"
                    >
                      Internal persistence metadata, storage revisions, and
                      configuration health (hidden from standard editorial screens).
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    <div
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--card-border)",
                      }}
                      className="rounded-xl border p-3.5 space-y-1"
                    >
                      <p className="font-bold">Appearance Document</p>
                      <p className="font-mono opacity-80">site_settings/appearance</p>
                      <p style={{ color: "var(--theme-text-muted)" }}>
                        Revision: v{appearance.version ?? 0} · Theme:{" "}
                        {appearance.default_theme || "ivory"}
                      </p>
                    </div>
                    <div
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--card-border)",
                      }}
                      className="rounded-xl border p-3.5 space-y-1"
                    >
                      <p className="font-bold">Managed Kirtan Storage</p>
                      <p className="font-mono opacity-80">
                        {kirtanStorageSummary
                          ? `${(kirtanStorageSummary.totalManagedBytes / (1024 * 1024)).toFixed(2)} MB (${kirtanStorageSummary.managedTrackCount} managed files)`
                          : "Loading storage metrics…"}
                      </p>
                      <p style={{ color: "var(--theme-text-muted)" }}>
                        {kirtanStorageSummary
                          ? `${kirtanStorageSummary.publishedCount} published · ${kirtanStorageSummary.hiddenCount} hidden · ${kirtanStorageSummary.externalCount} external/Drive`
                          : "Private staging -> /kirtan-audio/** · /kirtan-hidden/**"}
                      </p>
                      <p style={{ color: "var(--theme-text-muted)" }}>
                        Stage A/B BaniDB Active · Stage C AI Disabled (Zero Cost)
                      </p>
                    </div>
                    <div
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--card-border)",
                      }}
                      className="rounded-xl border p-3.5 space-y-1"
                    >
                      <p className="font-bold">Active Session Identity</p>
                      <p className="font-mono opacity-80 truncate">
                        {user?.email || "—"}
                      </p>
                      <p style={{ color: "var(--theme-text-muted)" }}>
                        Role: {myRole} · Email Verified:{" "}
                        {user?.emailVerified ? "Yes" : "No"}
                      </p>
                    </div>
                  </div>
                </section>
              )}

              {/* ------------------------------------------------------------
                  SECTION 5: FLYER & CONTENT MANAGER
              ------------------------------------------------------------ */}
              {section === "content" && (
                <div className="space-y-6">
                  {/* Samagam Flyers */}
                  <section className="theme-card rounded-3xl border p-5 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="font-serif text-xl font-bold">
                          Samagam Flyers ({flyers.length})
                        </h2>
                        <p
                          style={{ color: "var(--theme-text-muted)" }}
                          className="text-xs"
                        >
                          Verify trusted Gurdwara organizers or remove outdated
                          flyers.
                        </p>
                      </div>
                      <Link
                        href="/news#samagam-board"
                        style={{ color: "var(--accent-text, var(--accent-primary))" }}
                        className="text-xs font-bold hover:underline"
                      >
                        Open Flyer Board ↗
                      </Link>
                    </div>

                    {flyers.length === 0 ? (
                      <p
                        style={{ color: "var(--theme-text-muted)" }}
                        className="text-xs py-6 text-center"
                      >
                        No uploaded Samagam flyers in Firestore yet.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {flyers.map((flyer) => {
                          const busy = busyKey === `flyer-${flyer.id}`;
                          return (
                            <div
                              key={flyer.id}
                              style={{
                                backgroundColor: "var(--bg-tertiary)",
                                borderColor: "var(--card-border)",
                              }}
                              className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="text-sm font-bold truncate">
                                    {flyer.title}
                                  </p>
                                  {flyer.is_verified_organizer && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                                      <BadgeCheck className="h-3 w-3" />
                                      Verified
                                    </span>
                                  )}
                                </div>
                                <p
                                  style={{ color: "var(--theme-text-muted)" }}
                                  className="text-xs truncate"
                                >
                                  {flyer.organizer_name} • {flyer.venue},{" "}
                                  {flyer.city} ({flyer.country}) •{" "}
                                  {formatEventDateLabel(flyer.event_date)}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleToggleVerifyFlyer(flyer)
                                  }
                                  className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold disabled:opacity-50 ${
                                    flyer.is_verified_organizer
                                      ? "border-amber-400/50 bg-amber-400/15 text-gold"
                                      : "border-emerald-500/50 bg-emerald-500/15 text-emerald-400"
                                  }`}
                                >
                                  <BadgeCheck className="h-3.5 w-3.5" />
                                  {flyer.is_verified_organizer
                                    ? "Unverify"
                                    : "Verify Organizer"}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDeleteFlyer(flyer)}
                                  className="inline-flex items-center gap-1 rounded-xl border border-red-500/40 px-2.5 py-1.5 text-xs font-bold text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* SikhStacks Articles */}
                  <section className="theme-card rounded-3xl border p-5 sm:p-6 space-y-4">
                    <div>
                      <h2 className="font-serif text-xl font-bold">
                        SikhStacks Articles ({articles.length})
                      </h2>
                      <p
                        style={{ color: "var(--theme-text-muted)" }}
                        className="text-xs"
                      >
                        Feature standout scholarship or remove violating posts.
                      </p>
                    </div>

                    {articles.length === 0 ? (
                      <p
                        style={{ color: "var(--theme-text-muted)" }}
                        className="text-xs py-6 text-center"
                      >
                        No community SikhStacks articles published yet.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {articles.map((art) => {
                          const busy = busyKey === `art-${art.id}`;
                          const isFeatured =
                            Array.isArray(art.tags) &&
                            art.tags.includes("Featured");
                          return (
                            <div
                              key={art.id}
                              style={{
                                backgroundColor: "var(--bg-tertiary)",
                                borderColor: "var(--card-border)",
                              }}
                              className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="text-sm font-bold truncate">
                                    {art.title}
                                  </p>
                                  {isFeatured && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-gold">
                                      <Star className="h-3 w-3 fill-current" />
                                      Featured
                                    </span>
                                  )}
                                </div>
                                <p
                                  style={{ color: "var(--theme-text-muted)" }}
                                  className="text-xs truncate"
                                >
                                  By {art.author_name} • {art.category} •{" "}
                                  {art.status}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleToggleFeatureArticle(art)
                                  }
                                  className="inline-flex items-center gap-1 rounded-xl border border-amber-400/50 bg-amber-400/15 px-3 py-1.5 text-xs font-bold text-gold hover:bg-amber-400/25 disabled:opacity-50"
                                >
                                  <Star className="h-3.5 w-3.5" />
                                  {isFeatured ? "Unfeature" : "Feature"}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleToggleHideArticle(art)}
                                  className="inline-flex items-center gap-1 rounded-xl border border-red-500/40 px-2.5 py-1.5 text-xs font-bold text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                                >
                                  <EyeOff className="h-3.5 w-3.5" />
                                  {art.status === "hidden" ? "Restore" : "Hide"}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* EDITORIAL REVIEW QUEUE (Scholars, Sevadars, Founders — separate from moderation) */}
              {section === "editorial" && (
                <div className="space-y-6">
                <section className="theme-card rounded-3xl border p-5 sm:p-6 space-y-4">
                  <div>
                    <h2 className="font-serif text-xl font-bold">
                      SikhStacks Editorial Review ({articles.length})
                    </h2>
                    <p
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-xs"
                    >
                      Review pending submissions and mark independent scholarly
                      reviews. Authors cannot independently review their own work.
                    </p>
                  </div>
                  {articles.length === 0 ? (
                    <p
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-xs py-6 text-center"
                    >
                      No articles found in the editorial queue.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {articles.map((art) => {
                        const busy = busyKey === `ed-${art.id}`;
                        const isOwn = Boolean(
                          user?.id && art.author_id && user.id === art.author_id
                        );
                        const canIndependentReview =
                          (isFounder || myRole === "scholar") && !isOwn;
                        return (
                          <div
                            key={art.id}
                            style={{
                              backgroundColor: "var(--bg-tertiary)",
                              borderColor: "var(--card-border)",
                            }}
                            className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Link
                                  href={`/articles/${encodeURIComponent(art.slug)}`}
                                  className="text-sm font-bold hover:underline truncate"
                                >
                                  {art.title}
                                </Link>
                                <span className="rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase">
                                  {art.status.replace("_", " ")}
                                </span>
                                <span className="rounded-full border border-purple-400/40 bg-purple-500/10 px-2 py-0.5 text-[10px] font-bold text-purple-300">
                                  {art.publication_tier === "scholarly"
                                    ? "Scholarly"
                                    : "Community"}
                                </span>
                                {art.review_status === "independently_reviewed" && (
                                  <span className="rounded-full border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                                    Independently Reviewed
                                  </span>
                                )}
                              </div>
                              <p
                                style={{ color: "var(--theme-text-muted)" }}
                                className="text-xs truncate"
                              >
                                By {art.author_name} • {art.category}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {art.status === "pending_review" && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleEditorialReview(art, "approve")
                                    }
                                    className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-400 hover:bg-emerald-500/25 disabled:opacity-50"
                                  >
                                    Approve & Publish
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleEditorialReview(
                                        art,
                                        "request_revisions"
                                      )
                                    }
                                    className="rounded-xl border border-amber-500/40 px-3 py-1.5 text-xs font-bold text-amber-400 hover:bg-amber-500/10 disabled:opacity-50"
                                  >
                                    Request Revisions
                                  </button>
                                </>
                              )}
                              {canIndependentReview &&
                                art.status !== "hidden" &&
                                art.review_status !== "independently_reviewed" && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleEditorialReview(
                                        art,
                                        "independent_review"
                                      )
                                    }
                                    className="rounded-xl border border-purple-400/50 bg-purple-500/15 px-3 py-1.5 text-xs font-bold text-purple-300 hover:bg-purple-500/25 disabled:opacity-50"
                                  >
                                    Mark Independently Reviewed
                                  </button>
                                )}
                              {isOwn && (
                                <span className="text-[11px] opacity-60">
                                  Own article (cannot self-review)
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Puratan Digital Library Editorial Queue */}
                <section className="theme-card rounded-3xl border p-5 sm:p-6 space-y-4">
                  <div>
                    <h2 className="font-serif text-xl font-bold">
                      Puratan Digital Library Review ({libraryWorks.length})
                    </h2>
                    <p
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-xs"
                    >
                      Approve pending scholar library submissions and editions.
                      Independent approval requires another reviewer. Founders may publish their own new external-reference-only entries administratively.
                    </p>
                  </div>
                  <div className="space-y-2.5">
                    {libraryWorks.map((wk) => {
                      const isOwnSub = Boolean(
                        user?.id &&
                          wk.submitted_by_uid &&
                          wk.submitted_by_uid === user.id
                      );
                      const pendingRev = wk.pending_revision || null;
                      const isOwnRev = Boolean(
                        user?.id &&
                          pendingRev?.submitted_by_uid &&
                          pendingRev.submitted_by_uid === user.id
                      );
                      const busy = busyKey === `lib-${wk.id}`;
                      return (
                        <div
                          key={wk.id}
                          style={{
                            backgroundColor: "var(--bg-tertiary)",
                            borderColor: "var(--card-border)",
                          }}
                          className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-bold truncate">
                                {wk.title_english}
                              </span>
                              <span className="rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase">
                                {wk.status.replace("_", " ")}
                              </span>
                              {wk.review_kind === "independent_scholarly_review" && (
                                <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                                  Independently Reviewed
                                </span>
                              )}
                              {wk.review_kind === "administrative_publication" && (
                                <span className="rounded-full border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold text-sky-400">
                                  Administratively Published
                                </span>
                              )}
                              {pendingRev && (
                                <span className="rounded-full border border-amber-400/50 bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-gold">
                                  Pending{" "}
                                  {pendingRev.kind === "add_edition"
                                    ? "Edition"
                                    : "Metadata Revision"}
                                </span>
                              )}
                            </div>
                            <p
                              style={{ color: "var(--theme-text-muted)" }}
                              className="text-xs truncate"
                            >
                              {wk.author} • {wk.category} • {wk.editions.length} edition(s)
                            </p>
                            {pendingRev && (
                              <p className="text-[11px] text-amber-300/90">
                                Proposed by {pendingRev.submitted_by_name}:{" "}
                                {pendingRev.kind === "add_edition"
                                  ? `Add edition "${pendingRev.proposed_edition?.label || "Untitled"}"`
                                  : pendingRev.change_note || "Metadata update"}{" "}
                                (live work remains published)
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {wk.status === "pending_review" &&
                              (!isOwnSub || (isFounder && wk.licensing_status === "external_reference_only" && Boolean(wk.source_url) && wk.editions.every(edition => edition.licensing_status === "external_reference_only"))) && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={async () => {
                                    if (isOwnSub && !window.confirm("Have you checked the metadata and external source? Publish the reference only, without independent review or scan permissions?")) return;
                                    setBusyKey(`lib-${wk.id}`);
                                    try {
                                      const res = await fetch(
                                        `/api/library/${encodeURIComponent(wk.id)}`,
                                        {
                                          method: "PATCH",
                                          credentials: "include",
                                          headers: { ...(await getFreshAuthHeaders()), "Content-Type": "application/json" },
                                          body: JSON.stringify(isOwnSub ? { action: "publish_own_catalogue_entry", confirm_external_reference_only: true } : { action: "approve" }),
                                        }
                                      );
                                      const data = await res.json().catch(() => null);
                                      if (!res.ok || !data?.ok)
                                        throw new Error(data?.error || "Approval failed.");
                                      setLibraryWorks((prev) =>
                                        prev.map((x) =>
                                          x.id === wk.id
                                            ? (data.work as PuratanLibraryWorkRecord)
                                            : x
                                        )
                                      );
                                      showToast(
                                        "ok",
                                        isOwnSub
                                          ? "Published administratively (not marked independently reviewed)."
                                          : "Library work independently reviewed & approved!"
                                      );
                                    } catch (err) {
                                      showToast(
                                        "err",
                                        err instanceof Error
                                          ? err.message
                                          : "Could not approve work."
                                      );
                                    } finally {
                                      setBusyKey(null);
                                    }
                                  }}
                                  className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-400 hover:bg-emerald-500/25 disabled:opacity-50"
                                >
                                  {isOwnSub
                                    ? "Publish Reference Only"
                                    : "Approve (Independent Review)"}
                                </button>
                              )}
                            {wk.status === "approved" && pendingRev && (
                              <>
                                {!isOwnRev && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={async () => {
                                      setBusyKey(`lib-${wk.id}`);
                                      try {
                                        const res = await fetch(
                                          `/api/library/${encodeURIComponent(wk.id)}`,
                                          {
                                            method: "PATCH",
                                            credentials: "include",
                                            headers: { "Content-Type": "application/json" },
                                            body: JSON.stringify({
                                              action: "approve_revision",
                                            }),
                                          }
                                        );
                                        const data = await res.json().catch(() => null);
                                        if (!res.ok || !data?.ok)
                                          throw new Error(
                                            data?.error || "Revision approval failed."
                                          );
                                        setLibraryWorks((prev) =>
                                          prev.map((x) =>
                                            x.id === wk.id
                                              ? (data.work as PuratanLibraryWorkRecord)
                                              : x
                                          )
                                        );
                                        showToast("ok", "Pending revision approved & merged!");
                                      } catch (err) {
                                        showToast(
                                          "err",
                                          err instanceof Error
                                            ? err.message
                                            : "Could not approve revision."
                                        );
                                      } finally {
                                        setBusyKey(null);
                                      }
                                    }}
                                    className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-400 hover:bg-emerald-500/25 disabled:opacity-50"
                                  >
                                    {isOwnRev
                                      ? "Publish Revision Administratively"
                                      : "Approve Revision"}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={async () => {
                                    setBusyKey(`lib-${wk.id}`);
                                    try {
                                      const res = await fetch(
                                        `/api/library/${encodeURIComponent(wk.id)}`,
                                        {
                                          method: "PATCH",
                                          credentials: "include",
                                          headers: { "Content-Type": "application/json" },
                                          body: JSON.stringify({
                                            action: "reject_revision",
                                            reason: "Declined in editorial review",
                                          }),
                                        }
                                      );
                                      const data = await res.json().catch(() => null);
                                      if (!res.ok || !data?.ok)
                                        throw new Error("Could not reject revision.");
                                      setLibraryWorks((prev) =>
                                        prev.map((x) =>
                                          x.id === wk.id
                                            ? { ...x, pending_revision: null }
                                            : x
                                        )
                                      );
                                      showToast("ok", "Pending revision declined; live work unchanged.");
                                    } catch {
                                      showToast("err", "Could not decline revision.");
                                    } finally {
                                      setBusyKey(null);
                                    }
                                  }}
                                  className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-bold text-red-400 hover:bg-red-500/20 disabled:opacity-50"
                                >
                                  Decline Revision
                                </button>
                              </>
                            )}
                            {(isFounder || myRole === "sevadar") && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  setBusyKey(`lib-${wk.id}`);
                                  const nextAction =
                                    wk.status === "hidden" ? "restore" : "hide";
                                  try {
                                    const res = await fetch(
                                      `/api/library/${encodeURIComponent(wk.id)}`,
                                      {
                                        method: "PATCH",
                                        credentials: "include",
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({
                                          action: nextAction,
                                          reason: "Editorial / moderation review",
                                        }),
                                      }
                                    );
                                    if (!res.ok) throw new Error("Update failed.");
                                    setLibraryWorks((prev) =>
                                      prev.map((x) =>
                                        x.id === wk.id
                                          ? {
                                              ...x,
                                              status:
                                                nextAction === "hide"
                                                  ? "hidden"
                                                  : "approved",
                                            }
                                          : x
                                      )
                                    );
                                    showToast(
                                      "ok",
                                      nextAction === "hide"
                                        ? "Library work reversibly hidden."
                                        : "Library work restored."
                                    );
                                  } catch {
                                    showToast("err", "Could not update work.");
                                  } finally {
                                    setBusyKey(null);
                                  }
                                }}
                                className="rounded-xl border border-red-500/40 px-2.5 py-1.5 text-xs font-bold text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                              >
                                {wk.status === "hidden" ? "Restore" : "Hide"}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {isFounder && <ScholarlySourcesPanel onToast={showToast} />}
                </div>
              )}

              {/* PRIVATE ROLE APPLICATIONS (Founder-only) */}
              {section === "applications" && isFounder && (
                <section className="theme-card rounded-3xl border p-5 sm:p-6 space-y-4">
                  <div>
                    <h2 className="font-serif text-xl font-bold">
                      Private Role Applications ({roleApps.length})
                    </h2>
                    <p
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-xs"
                    >
                      Confidential applications for Verified Scholar, Sevadar, and
                      Verified Organiser roles. Visible to Founders only.
                    </p>
                  </div>
                  {roleApps.length === 0 ? (
                    <p
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-xs py-6 text-center"
                    >
                      No role applications submitted yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {roleApps.map((app) => {
                        const busy = busyKey === `app-${app.id}`;
                        return (
                          <div
                            key={app.id}
                            style={{
                              backgroundColor: "var(--bg-tertiary)",
                              borderColor: "var(--card-border)",
                            }}
                            className="rounded-2xl border p-4 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold">
                                  {app.applicant_name}
                                </span>
                                <span className="rounded-full border border-purple-400/40 bg-purple-500/15 px-2.5 py-0.5 text-[11px] font-bold text-purple-300 capitalize">
                                  {app.requested_role.replace("_", " ")}
                                </span>
                                <span className="rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase">
                                  {app.status}
                                </span>
                              </div>
                              {app.status === "pending" && (
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleReviewApplication(app, "approved")
                                    }
                                    className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-400 hover:bg-emerald-500/25 disabled:opacity-50"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleReviewApplication(app, "declined")
                                    }
                                    className="rounded-xl border border-red-500/40 px-3 py-1.5 text-xs font-bold text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                                  >
                                    Decline
                                  </button>
                                </div>
                              )}
                            </div>
                            <p className="text-xs leading-relaxed">
                              {app.statement}
                            </p>
                            <div
                              style={{ color: "var(--theme-text-muted)" }}
                              className="text-[11px] space-y-0.5"
                            >
                              {app.traditional_education && (
                                <p>
                                  <strong>Traditional Education:</strong>{" "}
                                  {app.traditional_education}
                                </p>
                              )}
                              {app.academic_affiliations && (
                                <p>
                                  <strong>Affiliations:</strong>{" "}
                                  {app.academic_affiliations}
                                </p>
                              )}
                              {app.research_interests && (
                                <p>
                                  <strong>Research Interests:</strong>{" "}
                                  {app.research_interests}
                                </p>
                              )}
                              {app.languages_scripts && (
                                <p>
                                  <strong>Languages & Scripts:</strong>{" "}
                                  {app.languages_scripts}
                                </p>
                              )}
                              {app.contact_note && (
                                <p>
                                  <strong>Private Note:</strong> {app.contact_note}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* APPEND-ONLY MODERATION AUDIT LOG (Founders & Sevadars) */}
              {section === "audit" && (isFounder || myRole === "sevadar") && (
                <section className="theme-card rounded-3xl border p-5 sm:p-6 space-y-4">
                  <div>
                    <h2 className="font-serif text-xl font-bold">
                      Moderation & Governance Audit Log ({auditLogs.length})
                    </h2>
                    <p
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-xs"
                    >
                      Append-only accountability trail. Entries cannot be edited
                      or deleted.
                    </p>
                  </div>
                  {auditLogs.length === 0 ? (
                    <p
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-xs py-6 text-center"
                    >
                      No moderation or governance actions logged yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {auditLogs.map((log) => (
                        <div
                          key={log.id}
                          style={{
                            backgroundColor: "var(--bg-tertiary)",
                            borderColor: "var(--card-border)",
                          }}
                          className="rounded-xl border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold">{log.action}</span>
                              <span className="opacity-60">
                                ({log.target_type}: {log.target_id.slice(0, 20)})
                              </span>
                              <span className="rounded-full border px-2 py-0.5 text-[10px]">
                                {log.reversible ? "Reversible" : "Permanent"}
                              </span>
                            </div>
                            <p style={{ color: "var(--theme-text-muted)" }}>
                              {log.reason}
                            </p>
                          </div>
                          <div
                            style={{ color: "var(--theme-text-muted)" }}
                            className="text-[11px] text-right"
                          >
                            <p className="font-semibold">
                              {log.moderator_name} ({log.moderator_role})
                            </p>
                            <p>{new Date(log.created_at).toLocaleString()}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
