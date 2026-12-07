"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  Calendar,
  Check,
  Flag,
  Lock,
  Megaphone,
  MessageSquare,
  Plus,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { CmsMagneticCard, CmsSection, CmsText } from "@/components/cms/editable-text";
import { useAuth } from "@/components/auth-provider";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import { useLocale } from "@/components/locale-provider";
import {
  STUDY_CIRCLE_CATEGORIES,
  type SocietyCommitteeRole,
  type SocietyProfile,
  type StudyCircleCategory,
  type StudyCircleDirectorySummary,
  type StudyCircleRecord,
} from "@/lib/study-circles";

type DetailTab = "discussions" | "reading" | "sessions" | "announcements" | "members";

export function SangatStudyCircles() {
  const { user, authReady } = useAuth();
  return <StudyCirclesForAccount key={authReady ? user?.id || "guest" : "loading"} />;
}

function StudyCirclesForAccount() {
  const { user, authReady } = useAuth();
  const { locale, t } = useLocale();

  const [circles, setCircles] = useState<StudyCircleDirectorySummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [mineOnly, setMineOnly] = useState(false);

  const [selectedCircle, setSelectedCircle] = useState<StudyCircleRecord | null>(
    null
  );
  const [detailTab, setDetailTab] = useState<DetailTab>("discussions");
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  // Create Circle form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] =
    useState<StudyCircleCategory>("gurbani_nitnem");
  const [newDesc, setNewDesc] = useState("");
  const [newVisibility, setNewVisibility] = useState<"public" | "private">(
    "public"
  );
  const [newApprovalRequired, setNewApprovalRequired] = useState(false);
  const [socInstitution, setSocInstitution] = useState("");
  const [socCampusCity, setSocCampusCity] = useState("");
  const [socWebsiteUrl, setSocWebsiteUrl] = useState("");
  const [socCommitteeText, setSocCommitteeText] = useState("");
  const [socPartnersText, setSocPartnersText] = useState("");

  // Detail interactive inputs
  const [threadBody, setThreadBody] = useState("");
  const [threadTitle, setThreadTitle] = useState("");
  const [readingTitle, setReadingTitle] = useState("");
  const [readingCitation, setReadingCitation] = useState("");
  const [readingHref, setReadingHref] = useState("");
  const [sessionTitle, setSessionTitle] = useState("");
  const [sessionWhen, setSessionWhen] = useState("");
  const [sessionFormat, setSessionFormat] = useState<
    "online" | "in_person" | "hybrid"
  >("online");
  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");

  const notify = (msg: string, isError = false) => {
    if (isError) {
      setErrorNotice(msg);
      setStatusNotice(null);
    } else {
      setStatusNotice(msg);
      setErrorNotice(null);
    }
    window.setTimeout(() => {
      setStatusNotice(null);
      setErrorNotice(null);
    }, 3500);
  };

  const loadDirectory = useCallback(async () => {
    setLoadingList(true);
    try {
      const headers = user?.id ? await getFreshAuthHeaders() : {};
      const params = new URLSearchParams();
      if (categoryFilter !== "all") params.set("category", categoryFilter);
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (mineOnly && user?.id) params.set("mine", "true");
      params.set("limit", "30");

      const res = await fetch(`/api/study-circles?${params.toString()}`, {
        headers,
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.circles)) {
        setCircles(data.circles);
      }
    } catch {
      notify("Could not load Study Circles.", true);
    } finally {
      setLoadingList(false);
    }
  }, [categoryFilter, searchQuery, mineOnly, user?.id]);

  const loadCircleDetail = useCallback(
    async (id: string, background = false) => {
      try {
        const headers = user?.id ? await getFreshAuthHeaders() : {};
        const res = await fetch(`/api/study-circles/${encodeURIComponent(id)}`, {
          headers,
          cache: "no-store",
        });
        const data = await res.json();
        if (res.ok && data.circle) {
          setSelectedCircle(current => !background || current?.id === id ? data.circle : current);
        } else {
          if (res.status === 403 || res.status === 404) {
            setSelectedCircle(current => current?.id === id ? null : current);
          }
          notify(data.error || "Unable to open circle.", true);
        }
      } catch {
        notify("Network error loading Study Circle.", true);
      }
    },
    [user?.id]
  );

  useEffect(() => {
    if (!authReady) return;
    void loadDirectory();
  }, [authReady, loadDirectory]);

  useEffect(() => {
    if (typeof window === "undefined" || !authReady) return;
    const sp = new URLSearchParams(window.location.search);
    const id = sp.get("id");
    if (id) void loadCircleDetail(id);
  }, [authReady, loadCircleDetail]);

  const selectedId = selectedCircle?.id;
  useEffect(() => {
    if (!selectedId) return;
    const refresh = () => {
      void loadCircleDetail(selectedId, true);
      if (user?.id) void loadDirectory();
    };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [selectedId, loadCircleDetail, loadDirectory, user?.id]);

  const parseSocietyPayload = (): SocietyProfile | undefined => {
    if (newCategory !== "university_society") return undefined;
    const committee_roles: SocietyCommitteeRole[] = socCommitteeText
      .split(/\n|;/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [rolePart, ...holderParts] = line.split(":");
        return {
          role: (rolePart || "").trim(),
          holder_name: holderParts.join(":").trim(),
        };
      })
      .filter((r) => r.role && r.holder_name)
      .slice(0, 8);

    const partner_circle_ids = socPartnersText
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);

    if (
      !socInstitution.trim() &&
      !socCampusCity.trim() &&
      !socWebsiteUrl.trim() &&
      committee_roles.length === 0 &&
      partner_circle_ids.length === 0
    ) {
      return undefined;
    }

    return {
      institution: socInstitution.trim(),
      campus_city: socCampusCity.trim(),
      website_url: socWebsiteUrl.trim(),
      verified_society: false,
      committee_roles,
      partner_circle_ids,
    };
  };

  const handleCreateCircle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    try {
      const headers = await getFreshAuthHeaders();
      const society_profile = parseSocietyPayload();
      const res = await fetch("/api/study-circles", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle,
          category: newCategory,
          description: newDesc,
          visibility: newVisibility,
          approval_required: newApprovalRequired,
          ...(society_profile ? { society_profile } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Failed to create Study Circle.", true);
        return;
      }
      setNewTitle("");
      setNewDesc("");
      setSocInstitution("");
      setSocCampusCity("");
      setSocWebsiteUrl("");
      setSocCommitteeText("");
      setSocPartnersText("");
      setShowCreateForm(false);
      setSelectedCircle(data.circle);
      notify("Study Circle created.");
      void loadDirectory();
    } catch {
      notify("Error creating Study Circle.", true);
    }
  };

  const runCircleAction = async (
    circleId: string,
    payload: Record<string, unknown>,
    successMsg?: string
  ) => {
    if (!user?.id) {
      notify("Please sign in to participate in Study Circles.", true);
      return;
    }
    try {
      const headers = await getFreshAuthHeaders();
      const res = await fetch(
        `/api/study-circles/${encodeURIComponent(circleId)}`,
        {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Action failed.", true);
        return;
      }
      if (data.circle) setSelectedCircle(data.circle);
      if (successMsg || data.message) notify(successMsg || data.message);
      void loadDirectory();
    } catch {
      notify("Network error updating Study Circle.", true);
    }
  };

  const uid = user?.id || "";
  const isHost = Boolean(selectedCircle && uid && selectedCircle.host_uid === uid);
  const isMember = Boolean(
    selectedCircle &&
      uid &&
      (isHost || selectedCircle.member_uids.includes(uid))
  );
  const isPending = Boolean(
    selectedCircle && uid && selectedCircle.pending_uids.includes(uid)
  );

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 mx-auto w-full max-w-[1440px] px-3 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
        <CmsSection
          sectionKey="circles.hero"
          label="Sangat Study Circles Header"
          defaultOrder={0}
          className="space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2 max-w-3xl">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#C59B27]">
                Moderated Sangat Learning · Research &amp; University Societies
              </p>
              <h1 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight">
                <CmsText
                  slotKey="circles.hero.title"
                  label="Study Circles Title"
                  as="span"
                  defaultText="Sangat Study Circles"
                  defaultTextPa={t("circles.title")}
                />
              </h1>
              <p
                style={{ color: "var(--theme-text-muted)" }}
                className="text-sm sm:text-base leading-relaxed"
              >
                <CmsText
                  slotKey="circles.hero.subtitle"
                  label="Study Circles Subtitle"
                  as="span"
                  defaultText="Connect through moderated study groups covering Gurbani, Nitnem, Gurmukhi, Sikh history, Granths, university Sikh societies, and Raag Kirtan."
                  defaultTextPa={t("circles.subtitle")}
                />
              </p>
            </div>

            {user ? (
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                style={{
                  backgroundColor: "var(--accent-primary)",
                  color: "var(--cta-text)",
                }}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold hover:brightness-105"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span>{t("circles.create")}</span>
              </button>
            ) : (
              <Link
                href="/auth"
                style={{
                  backgroundColor: "var(--accent-primary)",
                  color: "var(--cta-text)",
                }}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold hover:brightness-105"
              >
                Sign In to Host or Join
              </Link>
            )}
          </div>

          {statusNotice && (
            <p role="status" aria-live="polite" className="text-xs font-semibold text-emerald-500">
              {statusNotice}
            </p>
          )}
          {errorNotice && (
            <p role="alert" className="text-xs font-semibold text-rose-500">
              {errorNotice}
            </p>
          )}

          {/* Create Circle Modal/Drawer Card */}
          {showCreateForm && user && (
            <form
              onSubmit={handleCreateCircle}
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-2xl border p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-bold text-base">Start a Sangat Study Circle</h2>
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="text-xs font-semibold opacity-75 hover:opacity-100"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Circle Name</label>
                  <input
                    required
                    minLength={3}
                    maxLength={120}
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. Evening Rehras & Gurbani Vichaar Circle"
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="w-full min-h-[42px] rounded-xl border px-3 py-2 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Topic Category</label>
                  <select
                    value={newCategory}
                    onChange={(e) =>
                      setNewCategory(e.target.value as StudyCircleCategory)
                    }
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="w-full min-h-[42px] rounded-xl border px-3 py-2 text-xs font-semibold"
                  >
                    {STUDY_CIRCLE_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {locale === "pa" ? c.labelPa : c.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Purpose &amp; Study Focus</label>
                <textarea
                  required
                  minLength={10}
                  maxLength={1000}
                  rows={3}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Describe readings, cadence, and guidelines for respectful Sangat discussion..."
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="w-full rounded-xl border px-3 py-2 text-xs"
                />
              </div>

              {newCategory === "university_society" && (
                <div
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="rounded-xl border p-4 space-y-3"
                >
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#C59B27]">
                    Optional University Sikh Society Profile &amp; Inter-Society Collaboration
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <input
                      type="text"
                      value={socInstitution}
                      onChange={(e) => setSocInstitution(e.target.value)}
                      placeholder="University / Institution (e.g. Imperial College London)"
                      aria-label="Society University or Institution"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="min-h-[38px] rounded-lg border px-2.5"
                    />
                    <input
                      type="text"
                      value={socCampusCity}
                      onChange={(e) => setSocCampusCity(e.target.value)}
                      placeholder="Campus / City (e.g. London, UK)"
                      aria-label="Society Campus or City"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="min-h-[38px] rounded-lg border px-2.5"
                    />
                    <input
                      type="url"
                      value={socWebsiteUrl}
                      onChange={(e) => setSocWebsiteUrl(e.target.value)}
                      placeholder="Society Website (https://...)"
                      aria-label="Society Website URL"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="min-h-[38px] rounded-lg border px-2.5"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <input
                      type="text"
                      value={socCommitteeText}
                      onChange={(e) => setSocCommitteeText(e.target.value)}
                      placeholder="Committee roles (e.g. President: Simran Kaur; Sevadar: Harpreet Singh)"
                      aria-label="Society Committee Roles"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="min-h-[38px] rounded-lg border px-2.5"
                    />
                    <input
                      type="text"
                      value={socPartnersText}
                      onChange={(e) => setSocPartnersText(e.target.value)}
                      placeholder="Partner circle IDs (comma-separated, optional)"
                      aria-label="Partner Society Circle IDs"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="min-h-[38px] rounded-lg border px-2.5"
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 font-semibold">
                    Visibility:
                    <select
                      value={newVisibility}
                      onChange={(e) =>
                        setNewVisibility(e.target.value as "public" | "private")
                      }
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="rounded-lg border px-2.5 py-1"
                    >
                      <option value="public">Public Directory</option>
                      <option value="private">Private (Members Only)</option>
                    </select>
                  </label>
                  <label className="inline-flex items-center gap-2 font-semibold">
                    <input
                      type="checkbox"
                      checked={newVisibility === "private" || newApprovalRequired}
                      disabled={newVisibility === "private"}
                      onChange={(e) => setNewApprovalRequired(e.target.checked)}
                    />
                    Require Host Approval to Join
                  </label>
                </div>
                <button
                  type="submit"
                  style={{
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                  }}
                  className="min-h-[42px] rounded-xl px-4 py-2 font-bold"
                >
                  Publish Study Circle
                </button>
              </div>
            </form>
          )}

          {/* Filters Bar */}
          <div
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-2xl border p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center gap-2">
              <div
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="flex-1 min-w-[210px] rounded-xl border px-3 py-2 flex items-center gap-2"
              >
                <Search className="h-4 w-4 text-[#C59B27] shrink-0" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search study circles, university societies, or hosts..."
                  className="w-full bg-transparent text-xs sm:text-sm focus:outline-none"
                />
              </div>
              {user && (
                <button
                  type="button"
                  onClick={() => setMineOnly((v) => !v)}
                  aria-pressed={mineOnly}
                  style={{
                    backgroundColor: mineOnly
                      ? "var(--accent-primary)"
                      : "var(--bg-tertiary)",
                    color: mineOnly ? "var(--cta-text)" : "var(--text-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="min-h-[40px] rounded-xl border px-3.5 py-2 text-xs font-bold"
                >
                  My Circles
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCategoryFilter("all")}
                aria-pressed={categoryFilter === "all"}
                style={{
                  backgroundColor:
                    categoryFilter === "all"
                      ? "var(--accent-primary)"
                      : "var(--bg-tertiary)",
                  color:
                    categoryFilter === "all"
                      ? "var(--cta-text)"
                      : "var(--text-primary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="min-h-[36px] rounded-xl border px-3 py-1 text-xs font-bold"
              >
                All Topics
              </button>
              {STUDY_CIRCLE_CATEGORIES.map((c) => {
                const active = categoryFilter === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategoryFilter(c.id)}
                    aria-pressed={active}
                    style={{
                      backgroundColor: active
                        ? "var(--accent-primary)"
                        : "var(--bg-tertiary)",
                      color: active ? "var(--cta-text)" : "var(--text-primary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className={`min-h-[36px] rounded-xl border px-3 py-1 text-xs font-semibold ${
                      locale === "pa" ? "font-gurmukhi" : ""
                    }`}
                  >
                    {locale === "pa" ? c.labelPa : c.labelEn}
                  </button>
                );
              })}
            </div>
          </div>
        </CmsSection>

        {/* Active Circle Detail View OR Directory Grid */}
        {selectedCircle ? (
          <section
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-3xl border p-5 sm:p-7 space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-4" style={{ borderColor: "var(--border-subtle)" }}>
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCircle(null)}
                  className="text-xs font-bold text-[#C59B27] hover:underline"
                >
                  ← Back to All Study Circles
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-serif text-2xl sm:text-3xl font-bold">
                    {selectedCircle.title}
                  </h2>
                  {selectedCircle.visibility === "private" && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-500">
                      <Lock className="h-3 w-3" /> Private Circle
                    </span>
                  )}
                </div>
                <p style={{ color: "var(--theme-text-muted)" }} className="text-sm">
                  Hosted by <strong>{selectedCircle.host_name}</strong>
                  {selectedCircle.host_badge ? ` · ${selectedCircle.host_badge}` : ""} ·{" "}
                  {selectedCircle.member_uids.length} members
                </p>
                <p className="text-sm leading-relaxed max-w-3xl pt-1">
                  {selectedCircle.description}
                </p>
                {selectedCircle.category === "university_society" &&
                  selectedCircle.society_profile && (
                    <div
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="mt-2 rounded-xl border p-3.5 space-y-2 text-xs max-w-3xl"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#C59B27]">
                          {selectedCircle.society_profile.institution ||
                            "University Sikh Society"}
                        </span>
                        {selectedCircle.society_profile.campus_city && (
                          <span className="opacity-80">
                            · {selectedCircle.society_profile.campus_city}
                          </span>
                        )}
                        {selectedCircle.society_profile.verified_society && (
                          <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-500">
                            Verified University Society
                          </span>
                        )}
                        {selectedCircle.society_profile.website_url && (
                          <a
                            href={selectedCircle.society_profile.website_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#C59B27] hover:underline"
                          >
                            Website <ArrowUpRight className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                      {selectedCircle.society_profile.committee_roles.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {selectedCircle.society_profile.committee_roles.map((r, i) => (
                            <span
                              key={`${r.role}-${i}`}
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                              }}
                              className="rounded-lg border px-2 py-0.5"
                            >
                              <strong>{r.role}:</strong> {r.holder_name}
                            </span>
                          ))}
                        </div>
                      )}
                      {selectedCircle.society_profile.partner_circle_ids.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold opacity-80">
                            Partner Societies:
                          </span>
                          {selectedCircle.society_profile.partner_circle_ids.map((pid) => (
                            <button
                              key={pid}
                              type="button"
                              onClick={() => void loadCircleDetail(pid)}
                              className="font-bold text-[#C59B27] hover:underline"
                            >
                              #{pid}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {user && !isMember && !isPending && (
                  <button
                    type="button"
                    onClick={() =>
                      void runCircleAction(selectedCircle.id, { action: "join" })
                    }
                    style={{
                      backgroundColor: "var(--accent-primary)",
                      color: "var(--cta-text)",
                    }}
                    className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
                  >
                    <UserPlus className="h-4 w-4" />
                    {selectedCircle.approval_required ||
                    selectedCircle.visibility === "private"
                      ? "Request to Join"
                      : "Join Circle"}
                  </button>
                )}
                {isPending && (
                  <span className="rounded-xl border px-3 py-2 text-xs font-semibold opacity-80">
                    Pending Host Approval
                  </span>
                )}
                {user && isMember && !isHost && (
                  <button
                    type="button"
                    onClick={() =>
                      void runCircleAction(
                        selectedCircle.id,
                        { action: "leave" },
                        "Left Study Circle."
                      )
                    }
                    style={{ borderColor: "var(--border-subtle)" }}
                    className="min-h-[42px] rounded-xl border px-3.5 py-2 text-xs font-semibold"
                  >
                    Leave Circle
                  </button>
                )}
                {user && (
                  <button
                    type="button"
                    onClick={() =>
                      void runCircleAction(selectedCircle.id, {
                        action: "report",
                        reason: "Member flagged content for moderator review",
                      })
                    }
                    style={{ borderColor: "var(--border-subtle)" }}
                    className="min-h-[42px] inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold opacity-80 hover:opacity-100"
                    title="Flag circle or spam for moderator review"
                  >
                    <Flag className="h-3.5 w-3.5" /> Report
                  </button>
                )}
              </div>
            </div>

            {/* Detail Sub-Tabs */}
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: "discussions", label: `Discussions (${selectedCircle.threads.length})`, icon: MessageSquare },
                  { id: "reading", label: `Reading List (${selectedCircle.reading_list.length})`, icon: BookOpen },
                  { id: "sessions", label: `Sessions (${selectedCircle.sessions.length})`, icon: Calendar },
                  { id: "announcements", label: `Announcements (${selectedCircle.announcements.length})`, icon: Megaphone },
                  { id: "members", label: `Members (${selectedCircle.member_uids.length})`, icon: Users },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = detailTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDetailTab(tab.id)}
                    aria-pressed={active}
                    style={{
                      backgroundColor: active
                        ? "var(--accent-primary)"
                        : "var(--bg-tertiary)",
                      color: active ? "var(--cta-text)" : "var(--text-primary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold"
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {detailTab === "discussions" && (
              <div className="space-y-4">
                {isMember && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void runCircleAction(
                        selectedCircle.id,
                        { action: "post_thread", title: threadTitle, body: threadBody },
                        "Discussion posted."
                      ).then(() => {
                        setThreadTitle("");
                        setThreadBody("");
                      });
                    }}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="rounded-2xl border p-4 space-y-2.5"
                  >
                    <input
                      type="text"
                      value={threadTitle}
                      onChange={(e) => setThreadTitle(e.target.value)}
                      placeholder="Topic heading (optional)"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="w-full min-h-[38px] rounded-xl border px-3 py-1.5 text-xs"
                    />
                    <textarea
                      required
                      minLength={3}
                      rows={3}
                      value={threadBody}
                      onChange={(e) => setThreadBody(e.target.value)}
                      placeholder="Share a reflection, question, or primary reference..."
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="w-full rounded-xl border px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      style={{
                        backgroundColor: "var(--accent-primary)",
                        color: "var(--cta-text)",
                      }}
                      className="min-h-[38px] rounded-xl px-4 py-1.5 text-xs font-bold"
                    >
                      Post Reflection
                    </button>
                  </form>
                )}

                {selectedCircle.threads.length === 0 ? (
                  <p style={{ color: "var(--theme-text-muted)" }} className="text-xs">
                    No discussion threads yet. Join the circle to start the conversation.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {selectedCircle.threads.map((th) => (
                      <article
                        key={th.id}
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-2xl border p-4 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold">{th.author_name}</span>
                            {th.author_badge && (
                              <span className="rounded-full bg-[#C59B27]/15 px-2 py-0.5 text-[10px] font-bold text-[#C59B27]">
                                {th.author_badge}
                              </span>
                            )}
                          </div>
                          {(th.author_uid === uid || isHost) && (
                            <button
                              type="button"
                              onClick={() =>
                                void runCircleAction(
                                  selectedCircle.id,
                                  { action: "delete_thread", threadId: th.id },
                                  "Message removed."
                                )
                              }
                              aria-label="Delete discussion message"
                              className="opacity-70 hover:opacity-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        {th.title && <h3 className="font-bold text-sm">{th.title}</h3>}
                        <p className="text-sm leading-relaxed whitespace-pre-wrap">
                          {th.body}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}

            {detailTab === "reading" && (
              <div className="space-y-4">
                {isMember && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void runCircleAction(
                        selectedCircle.id,
                        {
                          action: "add_reading_item",
                          title: readingTitle,
                          citation: readingCitation,
                          href: readingHref,
                        },
                        "Shared reading added."
                      ).then(() => {
                        setReadingTitle("");
                        setReadingCitation("");
                        setReadingHref("");
                      });
                    }}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="rounded-2xl border p-4 grid grid-cols-1 md:grid-cols-3 gap-2.5"
                  >
                    <input
                      required
                      minLength={3}
                      value={readingTitle}
                      onChange={(e) => setReadingTitle(e.target.value)}
                      placeholder="Reading / Granth title"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="min-h-[38px] rounded-xl border px-3 py-1.5 text-xs"
                    />
                    <input
                      value={readingCitation}
                      onChange={(e) => setReadingCitation(e.target.value)}
                      placeholder="Citation / Ang reference"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="min-h-[38px] rounded-xl border px-3 py-1.5 text-xs"
                    />
                    <div className="flex gap-2">
                      <input
                        value={readingHref}
                        onChange={(e) => setReadingHref(e.target.value)}
                        placeholder="Link (/granths?ang=1 or https://...)"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="flex-1 min-h-[38px] rounded-xl border px-3 py-1.5 text-xs"
                      />
                      <button
                        type="submit"
                        style={{
                          backgroundColor: "var(--accent-primary)",
                          color: "var(--cta-text)",
                        }}
                        className="min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-bold shrink-0"
                      >
                        Add
                      </button>
                    </div>
                  </form>
                )}

                {selectedCircle.reading_list.length === 0 ? (
                  <p style={{ color: "var(--theme-text-muted)" }} className="text-xs">
                    No shared readings added yet.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {selectedCircle.reading_list.map((r) => (
                      <li
                        key={r.id}
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-bold text-sm block">{r.title}</span>
                          {r.citation && (
                            <span style={{ color: "var(--theme-text-muted)" }}>
                              {r.citation} · Added by {r.added_by_name}
                              {r.added_by_badge ? ` (${r.added_by_badge})` : ""}
                            </span>
                          )}
                        </div>
                        {r.href && (
                          <Link
                            href={r.href}
                            className="font-bold text-[#C59B27] hover:underline inline-flex items-center gap-1"
                          >
                            Open Resource <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {detailTab === "sessions" && (
              <div className="space-y-4">
                {isHost && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void runCircleAction(
                        selectedCircle.id,
                        {
                          action: "schedule_session",
                          title: sessionTitle,
                          scheduled_for: sessionWhen,
                          format: sessionFormat,
                        },
                        "Study session scheduled."
                      ).then(() => {
                        setSessionTitle("");
                        setSessionWhen("");
                      });
                    }}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="rounded-2xl border p-4 flex flex-wrap gap-2.5"
                  >
                    <input
                      required
                      minLength={3}
                      value={sessionTitle}
                      onChange={(e) => setSessionTitle(e.target.value)}
                      placeholder="Session title (e.g. Asa Di Vaar Vichaar)"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="flex-1 min-w-[180px] min-h-[38px] rounded-xl border px-3 py-1.5 text-xs"
                    />
                    <input
                      required
                      minLength={3}
                      value={sessionWhen}
                      onChange={(e) => setSessionWhen(e.target.value)}
                      placeholder="When (e.g. Sundays 6:00 PM GMT)"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="min-w-[180px] min-h-[38px] rounded-xl border px-3 py-1.5 text-xs"
                    />
                    <select
                      value={sessionFormat}
                      onChange={(e) =>
                        setSessionFormat(
                          e.target.value as "online" | "in_person" | "hybrid"
                        )
                      }
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-semibold"
                    >
                      <option value="online">Online</option>
                      <option value="in_person">In-Person</option>
                      <option value="hybrid">Hybrid</option>
                    </select>
                    <button
                      type="submit"
                      style={{
                        backgroundColor: "var(--accent-primary)",
                        color: "var(--cta-text)",
                      }}
                      className="min-h-[38px] rounded-xl px-4 py-1.5 text-xs font-bold"
                    >
                      Schedule
                    </button>
                  </form>
                )}

                {selectedCircle.sessions.length === 0 ? (
                  <p style={{ color: "var(--theme-text-muted)" }} className="text-xs">
                    No scheduled study sessions yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {selectedCircle.sessions.map((s) => (
                      <div
                        key={s.id}
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-xl border p-3.5 text-xs space-y-1"
                      >
                        <div className="font-bold text-sm">{s.title}</div>
                        <div style={{ color: "var(--theme-text-muted)" }}>
                          {s.scheduled_for} · {s.format.replace("_", " ")}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {detailTab === "announcements" && (
              <div className="space-y-4">
                {isHost && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void runCircleAction(
                        selectedCircle.id,
                        {
                          action: "post_announcement",
                          title: annTitle,
                          body: annBody,
                        },
                        "Announcement posted."
                      ).then(() => {
                        setAnnTitle("");
                        setAnnBody("");
                      });
                    }}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="rounded-2xl border p-4 space-y-2.5"
                  >
                    <input
                      required
                      minLength={3}
                      value={annTitle}
                      onChange={(e) => setAnnTitle(e.target.value)}
                      placeholder="Announcement heading"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="w-full min-h-[38px] rounded-xl border px-3 py-1.5 text-xs"
                    />
                    <textarea
                      required
                      minLength={3}
                      rows={2}
                      value={annBody}
                      onChange={(e) => setAnnBody(e.target.value)}
                      placeholder="Announcement details..."
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="w-full rounded-xl border px-3 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      style={{
                        backgroundColor: "var(--accent-primary)",
                        color: "var(--cta-text)",
                      }}
                      className="min-h-[38px] rounded-xl px-4 py-1.5 text-xs font-bold"
                    >
                      Post Announcement
                    </button>
                  </form>
                )}

                {selectedCircle.announcements.length === 0 ? (
                  <p style={{ color: "var(--theme-text-muted)" }} className="text-xs">
                    No announcements yet.
                  </p>
                ) : (
                  selectedCircle.announcements.map((a) => (
                    <div
                      key={a.id}
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="rounded-xl border p-4 text-xs space-y-1"
                    >
                      <div className="font-bold text-sm">{a.title}</div>
                      <p className="leading-relaxed">{a.body}</p>
                      <span style={{ color: "var(--theme-text-muted)" }}>
                        Posted by {a.posted_by_name}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}

            {detailTab === "members" && (
              <div className="space-y-4 text-xs">
                {isHost && selectedCircle.pending_members.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="font-bold uppercase tracking-wider text-[#C59B27]">
                      Pending Membership Requests ({selectedCircle.pending_members.length})
                    </h3>
                    {selectedCircle.pending_members.map((pm) => (
                      <div
                        key={pm.uid}
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-xl border p-3 flex items-center justify-between gap-2"
                      >
                        <span className="font-bold">{pm.display_name}</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void runCircleAction(
                                selectedCircle.id,
                                { action: "approve_member", targetUid: pm.uid },
                                `Approved ${pm.display_name}`
                              )
                            }
                            style={{
                              backgroundColor: "var(--accent-primary)",
                              color: "var(--cta-text)",
                            }}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold"
                          >
                            <Check className="h-3.5 w-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void runCircleAction(
                                selectedCircle.id,
                                { action: "reject_member", targetUid: pm.uid },
                                "Request declined."
                              )
                            }
                            style={{ borderColor: "var(--border-subtle)" }}
                            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold"
                          >
                            <X className="h-3.5 w-3.5" /> Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {selectedCircle.members.map((m) => (
                    <div
                      key={m.uid}
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="rounded-xl border p-3 flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-bold block">{m.display_name}</span>
                        <span style={{ color: "var(--theme-text-muted)" }} className="text-[11px] capitalize">
                          {m.uid === selectedCircle.host_uid ? "Circle Host" : m.role.replace("_", " ")}
                        </span>
                      </div>
                      {isHost && m.uid !== selectedCircle.host_uid && (
                        <button
                          type="button"
                          onClick={() =>
                            void runCircleAction(
                              selectedCircle.id,
                              { action: "remove_member", targetUid: m.uid },
                              "Member removed."
                            )
                          }
                          aria-label={`Remove ${m.display_name}`}
                          className="opacity-70 hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        ) : loadingList ? (
          <p className="text-sm opacity-75">Loading Sangat Study Circles...</p>
        ) : circles.length === 0 ? (
          <div
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-2xl border p-8 text-center space-y-2"
          >
            <Users className="h-6 w-6 text-[#C59B27] mx-auto" />
            <p className="font-bold text-sm">No Study Circles match this filter yet.</p>
            <p style={{ color: "var(--theme-text-muted)" }} className="text-xs">
              Registered members can create public or private study circles above.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {circles.map((c) => {
              const catMeta = STUDY_CIRCLE_CATEGORIES.find(
                (x) => x.id === c.category
              );
              return (
                <CmsMagneticCard
                  key={c.id}
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="rounded-2xl border p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold uppercase tracking-wider text-[#C59B27]">
                        {catMeta
                          ? locale === "pa"
                            ? catMeta.labelPa
                            : catMeta.labelEn
                          : c.category}
                      </span>
                      <span
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-full border px-2 py-0.5 font-semibold inline-flex items-center gap-1"
                      >
                        {c.visibility === "private" ? (
                          <>
                            <Lock className="h-3 w-3" /> Private
                          </>
                        ) : (
                          <>
                            <Shield className="h-3 w-3 text-[#C59B27]" /> Public
                          </>
                        )}
                      </span>
                    </div>

                    <h2 className="font-serif text-xl font-bold leading-snug">
                      {c.title}
                    </h2>
                    {c.category === "university_society" && c.society_profile && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        {c.society_profile.institution && (
                          <span className="font-semibold text-[#C59B27]">
                            {c.society_profile.institution}
                            {c.society_profile.campus_city
                              ? ` · ${c.society_profile.campus_city}`
                              : ""}
                          </span>
                        )}
                        {c.society_profile.verified_society && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                            Verified Society
                          </span>
                        )}
                      </div>
                    )}
                    <p
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-xs leading-relaxed line-clamp-3"
                    >
                      {c.description}
                    </p>
                  </div>

                  <div className="space-y-3 pt-2 border-t text-xs" style={{ borderColor: "var(--border-subtle)" }}>
                    <div className="flex flex-wrap items-center justify-between gap-2" style={{ color: "var(--theme-text-muted)" }}>
                      <span>Host: {c.host_name}</span>
                      <span>
                        {c.member_count} members · {c.threads_count} threads
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadCircleDetail(c.id)}
                      style={{
                        backgroundColor: "var(--accent-primary)",
                        color: "var(--cta-text)",
                      }}
                      className="w-full min-h-[40px] rounded-xl px-4 py-2 font-bold inline-flex items-center justify-center gap-1.5 hover:brightness-105"
                    >
                      <UserCheck className="h-4 w-4" />
                      <span>Open Study Circle</span>
                    </button>
                  </div>
                </CmsMagneticCard>
              );
            })}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
