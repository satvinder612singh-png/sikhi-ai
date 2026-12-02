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
} from "lucide-react";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  Timestamp,
} from "firebase/firestore";
import Header from "@/components/header";
import Footer from "@/components/footer";
import { useAuth } from "@/components/auth-provider";
import { SikhHeritageAvatar } from "@/components/sangat/profile-studio-modal";
import { useAdminEditMode } from "@/components/editable-heritage-image";
import { getFirebaseDb } from "@/lib/firebase/client";
import {
  DEFAULT_SITE_APPEARANCE,
  fetchManagedUsers,
  fetchModerationReports,
  isCurrentlyMuted,
  normalizeRole,
  ROLE_META,
  SANGAT_ROLES,
  saveSiteAppearanceSettings,
  updateModerationReportStatus,
  updateUserRoleOrSanction,
  type CardSurfaceStyle,
  type FeaturedAccentId,
  type ManagedUserProfile,
  type ModerationReportRecord,
  type SangatRole,
  type SiteAppearanceSettings,
} from "@/lib/admin-command";
import {
  deleteSamagamFlyerDoc,
  formatEventDateLabel,
  isOfficialAdminEmail,
  normalizeFlyerTimestamp,
  toggleFlyerVerifiedDoc,
  type SamagamFlyerRecord,
} from "@/lib/samagam-flyers";
import type { ArticleRecord } from "@/lib/articles-store";

type CommandSection =
  | "overview"
  | "moderation"
  | "users"
  | "appearance"
  | "content";

const NAV_ITEMS: {
  id: CommandSection;
  label: string;
  description: string;
  icon: React.ReactNode;
}[] = [
  {
    id: "overview",
    label: "Overview",
    description: "Live sanctuary pulse & metrics",
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    id: "moderation",
    label: "Moderation Queue",
    description: "AI flags & community reports",
    icon: <ShieldAlert className="h-4 w-4" />,
  },
  {
    id: "users",
    label: "Users & Roles",
    description: "Assign roles, mute or ban",
    icon: <Users className="h-4 w-4" />,
  },
  {
    id: "appearance",
    label: "Appearance & Cards",
    description: "Banners, accents & surfaces",
    icon: <Palette className="h-4 w-4" />,
  },
  {
    id: "content",
    label: "Flyer & Content",
    description: "Verify flyers & feature posts",
    icon: <FileText className="h-4 w-4" />,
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
  const { user } = useAuth();
  const [liveEditMode, setLiveEditMode] = useAdminEditMode();

  const [section, setSection] = useState<CommandSection>("overview");
  const [accessChecked, setAccessChecked] = useState(false);
  const [hasAdminAccess, setHasAdminAccess] = useState(false);
  const [isFounder, setIsFounder] = useState(false);
  const [myRole, setMyRole] = useState<SangatRole>("member");

  // Data state
  const [loadingData, setLoadingData] = useState(false);
  const [users, setUsers] = useState<ManagedUserProfile[]>([]);
  const [reports, setReports] = useState<ModerationReportRecord[]>([]);
  const [articles, setArticles] = useState<ArticleRecord[]>([]);
  const [flyers, setFlyers] = useState<SamagamFlyerRecord[]>([]);
  const [appearance, setAppearance] = useState<SiteAppearanceSettings>(
    DEFAULT_SITE_APPEARANCE
  );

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

  // Verify whether signed-in user is Founder Admin or Sevadar
  useEffect(() => {
    let active = true;

    const verifyAccess = async () => {
      if (!user) {
        if (active) {
          setHasAdminAccess(false);
          setIsFounder(false);
          setMyRole("member");
          setAccessChecked(true);
        }
        return;
      }

      const emailAdmin = isOfficialAdminEmail(user.email);
      let resolvedRole: SangatRole = emailAdmin ? "founder" : "member";

      try {
        const db = getFirebaseDb();
        if (db && user.id) {
          const snap = await getDoc(doc(db, "profiles", user.id));
          if (snap.exists()) {
            const r = normalizeRole(
              (snap.data() as Record<string, unknown>).role
            );
            if (r !== "member") resolvedRole = r;
            if (emailAdmin) resolvedRole = "founder";
          }
        }
      } catch {
        // Fallback to emailAdmin check
      }

      if (active) {
        setMyRole(resolvedRole);
        setIsFounder(emailAdmin || resolvedRole === "founder");
        setHasAdminAccess(
          emailAdmin || resolvedRole === "founder" || resolvedRole === "sevadar"
        );
        setAccessChecked(true);
      }
    };

    void verifyAccess();
    return () => {
      active = false;
    };
  }, [user]);

  // Fetch all Command Center collections
  const refreshAllData = useCallback(async () => {
    setLoadingData(true);
    try {
      const db = getFirebaseDb();

      const [usersList, reportsList, articlesRes, flyersSnap, appearanceSnap] =
        await Promise.all([
          fetchManagedUsers().catch(() => [] as ManagedUserProfile[]),
          fetchModerationReports().catch(() => [] as ModerationReportRecord[]),
          fetch("/api/articles?all=1", { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
          db
            ? getDocs(
                query(
                  collection(db, "samagam_flyers"),
                  orderBy("created_at", "desc"),
                  limit(80)
                )
              ).catch(() => null)
            : Promise.resolve(null),
          db
            ? getDoc(doc(db, "site_settings", "appearance")).catch(() => null)
            : Promise.resolve(null),
        ]);

      setUsers(usersList);
      setReports(reportsList);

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

      if (appearanceSnap && appearanceSnap.exists()) {
        const d = appearanceSnap.data() as Record<string, unknown>;
        setAppearance({
          announcement_enabled: Boolean(d.announcement_enabled),
          announcement_text: String(d.announcement_text || ""),
          announcement_link: String(d.announcement_link || ""),
          featured_accent:
            (d.featured_accent as FeaturedAccentId) || "gold",
          card_surface_style:
            (d.card_surface_style as CardSurfaceStyle) || "glass",
        });
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (hasAdminAccess) {
      void refreshAllData();
    }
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
        setReports((prev) =>
          prev.map((r) => (r.id === report.id ? { ...r, status: "approved" } : r))
        );
        showToast("ok", "Report dismissed — content approved.");
      } else if (action === "hide") {
        if (report.target_type === "sikhstacks" && report.target_id) {
          await fetch(
            `/api/articles/${encodeURIComponent(report.target_id)}`,
            { method: "DELETE", credentials: "include" }
          ).catch(() => null);
          setArticles((prev) => prev.filter((a) => a.id !== report.target_id));
        } else if (report.target_type === "samagam_flyer" && report.target_id) {
          const matchedFlyer = flyers.find((f) => f.id === report.target_id);
          if (matchedFlyer) {
            await deleteSamagamFlyerDoc(matchedFlyer).catch(() => null);
            setFlyers((prev) => prev.filter((f) => f.id !== report.target_id));
          }
        } else if (report.target_type === "vichaar" && report.target_id) {
          const db = getFirebaseDb();
          if (db) {
            await deleteDoc(doc(db, "vichaars", report.target_id)).catch(() => null);
          }
        }
        await updateModerationReportStatus(
          report.id,
          "hidden",
          actor,
          "Content removed by moderator"
        );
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

  // Appearance Save
  const handleSaveAppearance = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAppearance(true);
    try {
      await saveSiteAppearanceSettings(appearance, user?.email || "Admin");
      showToast(
        "ok",
        "Site appearance & announcement banner saved live across LearnSikhi!"
      );
    } catch (err) {
      showToast(
        "err",
        err instanceof Error ? err.message : "Failed to save site appearance."
      );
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
    const tags = Array.isArray(article.tags) ? article.tags : [];
    const isFeatured = tags.includes("Featured");
    const nextTags = isFeatured
      ? tags.filter((t) => t !== "Featured")
      : ["Featured", ...tags];
    try {
      const res = await fetch("/api/articles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...article,
          tags: nextTags,
        }),
      });
      if (!res.ok) throw new Error("Could not update article.");
      setArticles((prev) =>
        prev.map((a) => (a.id === article.id ? { ...a, tags: nextTags } : a))
      );
      showToast(
        "ok",
        isFeatured ? "Article unfeatured." : "Article marked as Featured!"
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

  const handleDeleteArticle = async (article: ArticleRecord) => {
    if (!window.confirm(`Permanently remove "${article.title}"?`)) return;
    setBusyKey(`art-${article.id}`);
    try {
      const res = await fetch(
        `/api/articles?id=${encodeURIComponent(article.id)}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error("Could not delete article.");
      setArticles((prev) => prev.filter((a) => a.id !== article.id));
      showToast("ok", "Article removed from SikhStacks.");
    } catch (err) {
      showToast(
        "err",
        err instanceof Error ? err.message : "Could not delete article."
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
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-400/15 text-[#C59B27]">
              <Shield className="h-6 w-6" />
            </div>
            <h1 className="font-serif text-2xl font-bold">
              Admin &amp; Sevadar Command Center
            </h1>
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-xs sm:text-sm leading-relaxed"
            >
              This workspace is restricted to verified LearnSikhi Founders and
              Sevadars. Please sign in with an authorized account to continue.
            </p>
            <div className="flex justify-center gap-3 pt-2">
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
            </div>
          </section>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start min-w-0 max-w-full">
            {/* ==============================================================
                SIDEBAR NAVIGATION
            ============================================================== */}
            <aside className="lg:col-span-3 lg:sticky lg:top-24 space-y-4 min-w-0 max-w-full">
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
                  {NAV_ITEMS.map((item) => {
                    const active = section === item.id;
                    return (
                      <button
                        key={item.id}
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
                    );
                  })}
                </nav>

                <div className="pt-3 border-t border-[var(--card-border)] flex flex-wrap lg:flex-col gap-2">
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
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      {
                        label: "Sangat Members",
                        value: users.length,
                        icon: <Users className="h-4 w-4" />,
                        target: "users" as CommandSection,
                      },
                      {
                        label: "SikhStacks Articles",
                        value: articles.length,
                        icon: <FileText className="h-4 w-4" />,
                        target: "content" as CommandSection,
                      },
                      {
                        label: "Samagam Flyers",
                        value: flyers.length,
                        icon: <Globe2 className="h-4 w-4" />,
                        target: "content" as CommandSection,
                      },
                      {
                        label: "Pending Reports",
                        value: pendingReportsCount,
                        icon: <Flag className="h-4 w-4" />,
                        target: "moderation" as CommandSection,
                        highlight: pendingReportsCount > 0,
                      },
                    ].map((stat) => (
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
                        <p className="font-serif text-3xl font-bold">
                          {loadingData ? "…" : stat.value}
                        </p>
                        <p
                          style={{ color: "var(--theme-text-muted)" }}
                          className="text-xs font-semibold"
                        >
                          {stat.label}
                        </p>
                      </button>
                    ))}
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
                              ? "bg-gradient-to-r from-[#C59B27] to-[#D97706] text-[#18181B]"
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
                                      : "border-amber-400/50 bg-amber-400/15 text-[#C59B27]"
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
                                  className="inline-flex items-center gap-1 rounded-xl border border-amber-400/50 bg-amber-400/15 px-3 py-1.5 text-xs font-bold text-[#C59B27] hover:bg-amber-400/25 disabled:opacity-50"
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
                                  <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-bold text-[#C59B27]">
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
                      Appearance &amp; Card Controls
                    </h2>
                    <p
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-xs mt-0.5"
                    >
                      Saved to <code>site_settings/appearance</code> — updates
                      reflect live across every page immediately.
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
                            setAppearance((prev) => ({
                              ...prev,
                              announcement_enabled: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 accent-[#C59B27]"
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
                          setAppearance((prev) => ({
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
                          setAppearance((prev) => ({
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
                    <label className="block text-xs font-extrabold uppercase tracking-[0.18em] text-[var(--accent-primary)]">
                      Featured Card Accent Color
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {ACCENT_CHOICES.map((c) => {
                        const active = appearance.featured_accent === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() =>
                              setAppearance((prev) => ({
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
                              setAppearance((prev) => ({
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
                                      ? "border-amber-400/50 bg-amber-400/15 text-[#C59B27]"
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
                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-[#C59B27]">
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
                                  className="inline-flex items-center gap-1 rounded-xl border border-amber-400/50 bg-amber-400/15 px-3 py-1.5 text-xs font-bold text-[#C59B27] hover:bg-amber-400/25 disabled:opacity-50"
                                >
                                  <Star className="h-3.5 w-3.5" />
                                  {isFeatured ? "Unfeature" : "Feature"}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDeleteArticle(art)}
                                  className="inline-flex items-center gap-1 rounded-xl border border-red-500/40 px-2.5 py-1.5 text-xs font-bold text-red-400 hover:bg-red-500/10 disabled:opacity-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Remove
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
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
