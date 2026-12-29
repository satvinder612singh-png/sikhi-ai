"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Highlighter,
  ArrowUpRight,
  AtSign,
  BadgeCheck,
  BookOpen,
  Briefcase,
  Check,
  Clock,
  Edit3,
  Globe,
  Image as ImageIcon,
  MessageCircle,
  Repeat2,
  Save,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { useAuth } from "@/components/auth-provider";
import { SANGAT_CHAT_ENABLED } from "@/lib/public-feature-gates";
import { useSangatSocial } from "@/components/social/sangat-social-provider";
import { SikhHeritageAvatar } from "@/components/sangat/sikh-heritage-avatar";
import { RoleApplicationCard } from "@/components/profile/role-application-card";
import { CmsText } from "@/components/cms/editable-text";
import { summaryToSnapshot } from "@/lib/sangat-social";
import {
  clearProfileAvatar,
  resizeAvatarFile,
  uploadProfileAvatar,
} from "@/lib/avatar-upload";
import type { UserProfileRecord } from "@/app/api/profiles/route";
import type { ReshareRecord } from "@/app/api/reshares/route";
import type { ArticleRecord } from "@/lib/articles-store";
import type { ResearchCollection } from "@/lib/research-studio";

interface PinSummary {
  id: string;
  title: string;
  description?: string;
  category?: string;
  authorName?: string;
  authorHandle?: string;
  imageDataUrl?: string | null;
  imageUrl?: string | null;
  createdAt?: string;
}

type ProfileTab = "sikhstacks" | "collections" | "sikhinterest" | "reshares";

export function UserProfileView({ profileId }: { profileId?: string }) {
  const { user } = useAuth();
  const {
    getRelationship,
    openProfileCard,
    sendFriendRequest,
    cancelFriendRequest,
    acceptFriendRequest,
    declineFriendRequest,
    openDirectMessage,
  } = useSangatSocial();
  const effectiveLookup = profileId || user?.id || "";
  const [socialBusy, setSocialBusy] = useState(false);

  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [articles, setArticles] = useState<ArticleRecord[]>([]);
  const [publicCollections, setPublicCollections] = useState<ResearchCollection[]>([]);
  const [pins, setPins] = useState<PinSummary[]>([]);
  const [reshares, setReshares] = useState<ReshareRecord[]>([]);
  const [resharesCursor, setResharesCursor] = useState<string | null>(null);
  const [resharesOwnerId, setResharesOwnerId] = useState<string>("");
  const [resharesLoadingMore, setResharesLoadingMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ProfileTab>("sikhstacks");

  // Edit profile state
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [instagramUrl, setInstagramUrl] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [xUrl, setXUrl] = useState("");
  const [substackUrl, setSubstackUrl] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [researchInterests, setResearchInterests] = useState("");
  const [directoryListed, setDirectoryListed] = useState(false);
  const [isPrivate, setIsPrivate] = useState(false);
  const [academicAffiliations, setAcademicAffiliations] = useState("");
  const [traditionalEducation, setTraditionalEducation] = useState("");
  const [languagesScripts, setLanguagesScripts] = useState("");
  const [publishedWorksText, setPublishedWorksText] = useState("");
  const [orcidId, setOrcidId] = useState("");
  const [qualifications, setQualifications] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const avatarInputRef = React.useRef<HTMLInputElement | null>(null);

  const isOwnProfile = Boolean(
    user && (!profileId || profileId === user.id || profile?.id === user.id)
  );

  const loadProfileData = useCallback(async () => {
    if (!effectiveLookup) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const profRes = await fetch(
        `/api/profiles?id=${encodeURIComponent(effectiveLookup)}`,
        { cache: "no-store" }
      );
      const profData = await profRes.json().catch(() => null);
      // The member has not chosen to be listed: show nothing else about them.
      if (profRes.status === 404) {
        setIsPrivate(true);
        setProfile(null);
        return;
      }
      setIsPrivate(false);
      const loadedProf: UserProfileRecord | null = profData?.ok
        ? profData.profile
        : null;
      setProfile(loadedProf);

      if (loadedProf) {
        setDisplayName(loadedProf.display_name || "");
        setUsername(loadedProf.username || "");
        setBio(loadedProf.bio || "");
        setInstagramUrl(loadedProf.instagram_url || "");
        setLinkedinUrl(loadedProf.linkedin_url || "");
        setXUrl(loadedProf.x_url || "");
        setSubstackUrl(loadedProf.substack_url || "");
        setWebsiteUrl(loadedProf.website_url || "");
        setResearchInterests(loadedProf.research_interests || "");
        setDirectoryListed(loadedProf.directory_listed === true);
        setAcademicAffiliations(loadedProf.academic_affiliations || "");
        setTraditionalEducation(loadedProf.traditional_education || "");
        setLanguagesScripts(loadedProf.languages_scripts || "");
        setOrcidId(loadedProf.orcid_id || "");
        setQualifications(loadedProf.qualifications || "");
        setPublishedWorksText(
          Array.isArray(loadedProf.published_works)
            ? loadedProf.published_works
                .map((w) => `${w.title} | ${w.url}`)
                .join("\n")
            : ""
        );
        setAvatarUrl(
          loadedProf.avatar_url ||
            loadedProf.sangat_profile?.custom_avatar_data_url ||
            null
        );
      }

      const resolvedId = loadedProf?.id || effectiveLookup;
      const resolvedName = (loadedProf?.display_name || "").toLowerCase();
      const resolvedUsername = (loadedProf?.username || "").toLowerCase();

      const [articlesRes, collectionsRes, sikhinterestRes, framesRes, resharesRes] = await Promise.all([
        fetch("/api/articles", { cache: "no-store" }),
        fetch(
          `/api/research/collections?scope=public&ownerUid=${encodeURIComponent(resolvedId)}`,
          { cache: "no-store" }
        ),
        fetch("/api/sikhinterest", { cache: "no-store" }),
        fetch("/api/site-frames", { cache: "no-store" }),
        fetch(`/api/reshares?userId=${encodeURIComponent(resolvedId)}`, {
          cache: "no-store",
        }),
      ]);

      const collectionsJson = await collectionsRes.json().catch(() => null);
      if (collectionsJson?.ok && Array.isArray(collectionsJson.collections)) {
        setPublicCollections(collectionsJson.collections as ResearchCollection[]);
      }

      const articlesJson = await articlesRes.json().catch(() => null);
      if (articlesJson?.ok && Array.isArray(articlesJson.articles)) {
        const mine = (articlesJson.articles as ArticleRecord[]).filter((a) => {
          if (!a?.id) return false;
          if (a.author_id && a.author_id === resolvedId) return true;
          const an = (a.author_name || "").trim().toLowerCase();
          return (
            Boolean(an) &&
            (an === resolvedName ||
              an === resolvedUsername ||
              an === effectiveLookup.toLowerCase())
          );
        });
        setArticles(mine);
      }

      const sikhinterestJson = await sikhinterestRes.json().catch(() => null);
      const dbPins: PinSummary[] = Array.isArray(sikhinterestJson?.posts)
        ? sikhinterestJson.posts
            .filter((row: Record<string, unknown>) => {
              if (!row?.id) return false;
              if (row.author_id && String(row.author_id) === resolvedId) return true;
              const handle = String(row.author_handle || "").trim().toLowerCase();
              const an = String(row.author_name || "").trim().toLowerCase();
              return (
                (handle &&
                  (handle === resolvedUsername ||
                    handle === effectiveLookup.toLowerCase())) ||
                (an && (an === resolvedName || an === effectiveLookup.toLowerCase()))
              );
            })
            .map((row: Record<string, unknown>) => ({
              id: String(row.id || ""),
              title: String(row.title || "Untitled Visual"),
              category: String(row.category || "Sikh Art"),
              caption: String(row.description || ""),
              gurmukhiCalligraphy: String(row.gurmukhi_calligraphy || ""),
              authorName: String(row.author_name || "Sangat Artist"),
              authorHandle: String(row.author_handle || ""),
              imageDataUrl: typeof row.image_url === "string" ? row.image_url : undefined,
              likes: Number(row.likes_count || 0),
            }))
        : [];

      const framesJson = await framesRes.json().catch(() => null);
      const rawPins: PinSummary[] = Array.isArray(framesJson?.customPosts?.pins)
        ? framesJson.customPosts.pins
        : [];
      const legacyPins = rawPins.filter((p) => {
        if (!p?.id) return false;
        const handle = (p.authorHandle || "").trim().toLowerCase();
        const an = (p.authorName || "").trim().toLowerCase();
        return (
          (handle &&
            (handle === resolvedUsername ||
              handle === effectiveLookup.toLowerCase())) ||
          (an && (an === resolvedName || an === effectiveLookup.toLowerCase()))
        );
      });
      const seenPinIds = new Set(dbPins.map((p) => p?.id).filter(Boolean));
      setPins([
        ...dbPins,
        ...legacyPins.filter((p) => Boolean(p?.id) && !seenPinIds.has(p.id)),
      ]);

      const resharesJson = await resharesRes.json().catch(() => null);
      if (resharesJson?.ok && Array.isArray(resharesJson.reshares)) {
        setReshares(
          (resharesJson.reshares as ReshareRecord[]).filter((r) => Boolean(r?.id))
        );
        setResharesOwnerId(resolvedId);
        setResharesCursor(
          typeof resharesJson.nextCursor === "string" ? resharesJson.nextCursor : null
        );
      }
    } catch {
      // ignore transient errors
    } finally {
      setLoading(false);
    }
  }, [effectiveLookup]);

  useEffect(() => {
    void loadProfileData();
  }, [loadProfileData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    try {
      const parsedWorks = publishedWorksText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [rawTitle, rawUrl] = line.includes("|")
            ? line.split("|").map((s) => s.trim())
            : [line, line];
          return { title: rawTitle || rawUrl, url: rawUrl || rawTitle };
        })
        .filter((w) => w.title && w.url);

      const res = await fetch("/api/profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: displayName,
          username,
          bio,
          avatar_url: avatarUrl,
          instagram_url: instagramUrl,
          linkedin_url: linkedinUrl,
          x_url: xUrl,
          substack_url: substackUrl,
          website_url: websiteUrl,
          research_interests: researchInterests,
          academic_affiliations: academicAffiliations,
          traditional_education: traditionalEducation,
          languages_scripts: languagesScripts,
          orcid_id: orcidId.trim() || null,
          qualifications,
          published_works: parsedWorks,
          directory_listed: directoryListed,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data.profile) {
        throw new Error(data?.error || "Could not save profile.");
      }
      setProfile(data.profile as UserProfileRecord);
      setIsEditing(false);
      setSaveMessage("Profile saved.");
      window.setTimeout(() => setSaveMessage(null), 2500);
    } catch (err) {
      setSaveMessage(
        err instanceof Error ? err.message : "Could not save profile."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleLoadMoreReshares = async () => {
    if (!resharesCursor || !resharesOwnerId || resharesLoadingMore) return;
    setResharesLoadingMore(true);
    try {
      const res = await fetch(
        `/api/reshares?userId=${encodeURIComponent(resharesOwnerId)}&cursor=${encodeURIComponent(resharesCursor)}`,
        { cache: "no-store" }
      );
      const json = res.ok ? await res.json().catch(() => null) : null;
      if (!json?.ok || !Array.isArray(json.reshares)) return;
      const more = (json.reshares as ReshareRecord[]).filter((r) => Boolean(r?.id));
      setReshares((prev) => {
        const seen = new Set(prev.map((r) => r.id));
        const added = more.filter((r) => !seen.has(r.id));
        setResharesCursor(
          typeof json.nextCursor === "string" && json.nextCursor !== resharesCursor
            ? json.nextCursor
            : null
        );
        return [...prev, ...added];
      });
    } catch {
      // keep the button so the reader can retry
    } finally {
      setResharesLoadingMore(false);
    }
  };

  const handleDeleteReshare = async (id: string) => {
    try {
      const res = await fetch(`/api/reshares?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setReshares((prev) => prev.filter((r) => r.id !== id));
      }
    } catch {
      // ignore
    }
  };

  const socialPills = useMemo(() => {
    if (!profile) return [];
    const list: { label: string; url: string; icon: React.ReactNode }[] = [];
    if (profile.instagram_url) {
      list.push({
        label: "Instagram",
        url: profile.instagram_url,
        icon: <AtSign className="w-3.5 h-3.5" />,
      });
    }
    if (profile.linkedin_url) {
      list.push({
        label: "LinkedIn",
        url: profile.linkedin_url,
        icon: <Briefcase className="w-3.5 h-3.5" />,
      });
    }
    if (profile.x_url) {
      list.push({
        label: "X",
        url: profile.x_url,
        icon: <span className="font-bold text-xs leading-none">𝕏</span>,
      });
    }
    if (profile.substack_url) {
      list.push({
        label: "Substack",
        url: profile.substack_url,
        icon: <BookOpen className="w-3.5 h-3.5" />,
      });
    }
    if (profile.website_url) {
      list.push({
        label: "Website",
        url: profile.website_url,
        icon: <Globe className="w-3.5 h-3.5" />,
      });
    }
    return list;
  }, [profile]);

  return (
    <div
      style={{
        backgroundColor: "transparent",
        color: "var(--text-primary)",
      }}
      className="min-h-screen flex flex-col"
    >
      <Header solid />

      <main data-cms-locked="members" className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 pb-28 space-y-8">
        {isPrivate ? (
          <div
            style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
            className="rounded-2xl border p-10 text-center space-y-2"
          >
            <h1 className="font-serif text-2xl font-semibold">This profile is private</h1>
            <p style={{ color: "var(--theme-text-muted)" }}>
              Members choose whether to appear in the Sangat directory. This member hasn’t.
            </p>
          </div>
        ) : !effectiveLookup ? (
          <div
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-2xl border p-10 text-center space-y-4"
          >
            <h1 className="font-serif text-3xl font-bold">Your Profile</h1>
            <p style={{ color: "var(--theme-text-muted)" }} className="text-sm">
              Sign in to customize your profile, add your social links, and view
              your SikhStacks essays, SikhInterest uploads, and Reshares.
            </p>
            <Link
              href="/login?next=%2Fprofile"
              style={{
                backgroundColor: "var(--accent-primary)",
                color: "var(--cta-text)",
              }}
              className="inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold"
            >
              Sign In
            </Link>
          </div>
        ) : loading ? (
          <div
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-2xl border p-8 space-y-4 animate-pulse"
          >
            <div className="h-7 w-48 rounded bg-current opacity-15" />
            <div className="h-4 w-72 rounded bg-current opacity-10" />
          </div>
        ) : (
          <>
            {/* Profile Header Card */}
            <section
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-2xl border p-6 sm:p-8 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  <SikhHeritageAvatar
                    preset={profile?.sangat_profile?.avatar_preset || "khanda-crest"}
                    customDataUrl={
                      avatarUrl ||
                      profile?.avatar_url ||
                      profile?.sangat_profile?.custom_avatar_data_url ||
                      null
                    }
                    enlargeFor={profile?.display_name || "Sangat Member"}
                    size="lg"
                  />
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight">
                        {profile?.display_name || "Sangat Member"}
                      </h1>
                      {profile?.role === "scholar" && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-purple-400/50 bg-purple-500/15 px-2.5 py-0.5 text-[11px] font-bold text-purple-300">
                          <BadgeCheck className="w-3.5 h-3.5" />
                          Verified Scholar
                        </span>
                      )}
                      {profile?.role === "founder" && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-400">
                          <BadgeCheck className="w-3.5 h-3.5" />
                          Founder
                        </span>
                      )}
                      {profile?.role === "sevadar" && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400">
                          <BadgeCheck className="w-3.5 h-3.5" />
                          Sevadar
                        </span>
                      )}
                      {profile?.role === "verified_organizer" && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/50 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-bold text-sky-400">
                          <BadgeCheck className="w-3.5 h-3.5" />
                          Verified Organiser
                        </span>
                      )}
                      {profile?.role === "page_editor" && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/50 bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-bold text-cyan-300">
                          Page Editor
                        </span>
                      )}
                    </div>
                    {profile?.username && (
                      <p
                        style={{ color: "var(--theme-text-muted)" }}
                        className="text-xs sm:text-sm font-medium"
                      >
                        @{profile.username}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (!profile) return;
                        openProfileCard({
                          uid: profile.id,
                          displayName: profile.display_name,
                          handle: profile.username,
                          bio: profile.bio,
                          roleBadge: profile.sangat_profile?.role_badge || "Sangat Member",
                          avatarPreset: profile.sangat_profile?.avatar_preset || "khanda-crest",
                          customAvatarUrl: profile.sangat_profile?.custom_avatar_data_url || null,
                          accentColor: profile.sangat_profile?.accent_color || "darbar-gold",
                          interests: profile.sangat_profile?.interests || [],
                          contributionsCount: articles.length + pins.length,
                        });
                      }}
                      className="text-xs font-semibold underline underline-offset-2"
                    >
                      Open Sangat profile card
                    </button>
                    {profile?.bio && (
                      <p
                        style={{ color: "var(--theme-text-muted)" }}
                        className="text-sm leading-relaxed max-w-xl pt-1"
                      >
                        {profile.bio}
                      </p>
                    )}
                  </div>
                </div>

                {isOwnProfile && (
                  <Link href="/profile/highlights" style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold hover:border-[var(--accent-primary)] shrink-0">
                    <Highlighter className="w-3.5 h-3.5" aria-hidden="true" />
                    My highlights
                  </Link>
                )}
                {isOwnProfile ? (
                  <button
                    type="button"
                    onClick={() => setIsEditing((v) => !v)}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold hover:border-[var(--accent-primary)] shrink-0"
                  >
                    {isEditing ? (
                      <>
                        <X className="w-3.5 h-3.5" />
                        Cancel
                      </>
                    ) : (
                      <>
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit Profile
                      </>
                    )}
                  </button>
                ) : !SANGAT_CHAT_ENABLED ? null : (
                  (() => {
                    const targetUid = profile?.id || null;
                    const rel = getRelationship(targetUid);
                    const targetSnap = targetUid
                      ? summaryToSnapshot({
                          uid: targetUid,
                          displayName: profile?.display_name || "Sangat Member",
                          handle: profile?.username || "sangat_member",
                          roleBadge:
                            profile?.sangat_profile?.role_badge || "Sangat Member",
                          avatarPreset:
                            profile?.sangat_profile?.avatar_preset || "khanda-crest",
                          customAvatarUrl:
                            profile?.sangat_profile?.custom_avatar_data_url || null,
                          accentColor:
                            profile?.sangat_profile?.accent_color || "darbar-gold",
                        })
                      : null;

                    if (rel.status === "unauthenticated") {
                      return (
                        <Link
                          href="/login"
                          style={{
                            backgroundColor: "var(--accent-primary)",
                            color: "var(--cta-text)",
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold shrink-0"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Sign in to Connect
                        </Link>
                      );
                    }
                    if (!targetUid || !targetSnap) return null;

                    if (rel.status === "accepted") {
                      return (
                        <button
                          type="button"
                          disabled={socialBusy}
                          onClick={async () => {
                            setSocialBusy(true);
                            try {
                              await openDirectMessage(targetSnap);
                            } finally {
                              setSocialBusy(false);
                            }
                          }}
                          style={{
                            background:
                              "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                            color: "var(--cta-text)",
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold shadow-sm hover:brightness-105 disabled:opacity-60 shrink-0"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          Message
                        </button>
                      );
                    }

                    if (rel.status === "incoming_pending") {
                      return (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={socialBusy}
                            onClick={async () => {
                              setSocialBusy(true);
                              try {
                                await acceptFriendRequest(targetUid);
                              } finally {
                                setSocialBusy(false);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-60"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Accept
                          </button>
                          <button
                            type="button"
                            disabled={socialBusy}
                            onClick={async () => {
                              setSocialBusy(true);
                              try {
                                await declineFriendRequest(targetUid);
                              } finally {
                                setSocialBusy(false);
                              }
                            }}
                            style={{
                              backgroundColor: "var(--bg-tertiary)",
                              borderColor: "var(--border-subtle)",
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold hover:border-red-500/50 hover:text-red-400"
                          >
                            <X className="w-3.5 h-3.5" />
                            Decline
                          </button>
                        </div>
                      );
                    }

                    if (rel.status === "outgoing_pending") {
                      return (
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            style={{
                              backgroundColor: "var(--bg-tertiary)",
                              borderColor: "var(--border-subtle)",
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold"
                          >
                            <Clock className="w-3.5 h-3.5 text-gold" />
                            Request Pending
                          </span>
                          <button
                            type="button"
                            disabled={socialBusy}
                            onClick={async () => {
                              setSocialBusy(true);
                              try {
                                await cancelFriendRequest(targetUid);
                              } finally {
                                setSocialBusy(false);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-400 hover:bg-red-500/20"
                          >
                            Cancel
                          </button>
                        </div>
                      );
                    }

                    return (
                      <button
                        type="button"
                        disabled={socialBusy}
                        onClick={async () => {
                          setSocialBusy(true);
                          try {
                            await sendFriendRequest(targetSnap);
                          } finally {
                            setSocialBusy(false);
                          }
                        }}
                        style={{
                          background:
                            "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                          color: "var(--cta-text)",
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold shadow-sm hover:brightness-105 disabled:opacity-60 shrink-0"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Add Friend
                      </button>
                    );
                  })()
                )}
              </div>

              {/* Active Social Links */}
              {socialPills.length > 0 && !isEditing && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {socialPills.map((s) => (
                    <a
                      key={s.label}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium hover:border-[var(--accent-primary)] transition-colors duration-150"
                    >
                      {s.icon}
                      <span>{s.label}</span>
                      <ArrowUpRight className="w-3 h-3 opacity-60" />
                    </a>
                  ))}
                </div>
              )}

              {/* Optional Scholarly & Research Background */}
              {!isEditing &&
                (profile?.research_interests ||
                  profile?.academic_affiliations ||
                  profile?.traditional_education ||
                  profile?.languages_scripts ||
                  profile?.orcid_id ||
                  profile?.qualifications ||
                  (profile?.published_works && profile.published_works.length > 0)) && (
                  <div
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="rounded-xl border p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs"
                  >
                    {profile?.research_interests && (
                      <div>
                        <CmsText
                          slotKey="profile.section.research"
                          label="Profile Research Interests Heading"
                          as="span"
                          defaultText="Research Interests"
                          className="font-semibold opacity-75 block"
                        />
                        <p className="mt-0.5 leading-relaxed">
                          {profile.research_interests}
                        </p>
                      </div>
                    )}
                    {profile?.traditional_education && (
                      <div>
                        <CmsText
                          slotKey="profile.section.traditional"
                          label="Profile Traditional Education Heading"
                          as="span"
                          defaultText="Traditional Sikh Education & Experience"
                          className="font-semibold opacity-75 block"
                        />
                        <p className="mt-0.5 leading-relaxed">
                          {profile.traditional_education}
                        </p>
                      </div>
                    )}
                    {profile?.academic_affiliations && (
                      <div>
                        <CmsText
                          slotKey="profile.section.academic"
                          label="Profile Academic Affiliations Heading"
                          as="span"
                          defaultText="Academic / Institutional Affiliations"
                          className="font-semibold opacity-75 block"
                        />
                        <p className="mt-0.5 leading-relaxed">
                          {profile.academic_affiliations}
                        </p>
                      </div>
                    )}
                    {profile?.languages_scripts && (
                      <div>
                        <CmsText
                          slotKey="profile.section.languages"
                          label="Profile Languages Heading"
                          as="span"
                          defaultText="Languages & Scripts"
                          className="font-semibold opacity-75 block"
                        />
                        <p className="mt-0.5 leading-relaxed">
                          {profile.languages_scripts}
                        </p>
                      </div>
                    )}
                    {profile?.qualifications && (
                      <div>
                        <span className="font-semibold opacity-75 block">
                          Academic Qualifications (Self-Declared)
                        </span>
                        <p className="mt-0.5 leading-relaxed">
                          {profile.qualifications}
                        </p>
                      </div>
                    )}
                    {profile?.orcid_id && (
                      <div>
                        <span className="font-semibold opacity-75 block">
                          ORCID Identifier (Self-Declared)
                        </span>
                        <a
                          href={`https://orcid.org/${profile.orcid_id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: "var(--accent-text)" }}
                          className="mt-0.5 inline-flex items-center gap-1 font-mono font-semibold hover:underline"
                        >
                          {profile.orcid_id}
                          <ArrowUpRight className="w-3 h-3" />
                        </a>
                      </div>
                    )}
                    {profile?.published_works &&
                      profile.published_works.length > 0 && (
                        <div className="sm:col-span-2">
                          <CmsText
                            slotKey="profile.section.works"
                            label="Profile Published Works Heading"
                            as="span"
                            defaultText="Published Works & Research Links"
                            className="font-semibold opacity-75 block mb-1"
                          />
                          <div className="flex flex-wrap gap-2">
                            {profile.published_works.map((w, idx) => (
                              <a
                                key={`${w.url}-${idx}`}
                                href={w.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  backgroundColor: "var(--bg-secondary)",
                                  borderColor: "var(--border-subtle)",
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 hover:border-[var(--accent-primary)]"
                              >
                                <BookOpen className="w-3 h-3 opacity-70" />
                                <span>{w.title}</span>
                                <ArrowUpRight className="w-3 h-3 opacity-60" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                  </div>
                )}

              {saveMessage && (
                <p
                  style={{ color: "var(--accent-text)" }}
                  className="text-xs font-medium"
                >
                  {saveMessage}
                </p>
              )}

              {/* Inline Edit Profile Form */}
              {isEditing && isOwnProfile && (
                <form
                  onSubmit={handleSaveProfile}
                  className="pt-4 border-t space-y-4"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  {/* Profile Photo Upload (Firebase Storage: avatars/{uid}/profile) */}
                  <div
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5"
                  >
                    <div className="flex items-center gap-3">
                      <SikhHeritageAvatar
                        preset={profile?.sangat_profile?.avatar_preset || "khanda-crest"}
                        customDataUrl={avatarUrl}
                        size="md"
                      />
                      <div>
                        <p className="text-xs font-bold">Profile Photo</p>
                        <p
                          style={{ color: "var(--theme-text-muted)" }}
                          className="text-[11px]"
                        >
                          JPG, PNG, or WebP • max 2MB
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file || !user?.id) return;
                          setAvatarUploading(true);
                          setSaveMessage(null);
                          try {
                            const preview = await resizeAvatarFile(file);
                            setAvatarUrl(preview.previewUrl);
                            const url = await uploadProfileAvatar({
                              uid: user.id,
                              file,
                              displayName: displayName || profile?.display_name || "Sangat Member",
                              bio: bio || profile?.bio || "",
                            });
                            URL.revokeObjectURL(preview.previewUrl);
                            setAvatarUrl(url);
                            setProfile((prev) =>
                              prev ? { ...prev, avatar_url: url } : prev
                            );
                            setSaveMessage("Profile photo uploaded and saved.");
                            window.setTimeout(() => setSaveMessage(null), 2500);
                          } catch (err) {
                            setSaveMessage(
                              err instanceof Error
                                ? err.message
                                : "Failed to upload photo."
                            );
                          } finally {
                            setAvatarUploading(false);
                          }
                        }}
                      />
                      <button
                        type="button"
                        disabled={avatarUploading}
                        onClick={() => avatarInputRef.current?.click()}
                        style={{
                          background:
                            "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                          color: "var(--cta-text)",
                        }}
                        className="rounded-lg px-3 py-1.5 text-xs font-bold disabled:opacity-60"
                      >
                        {avatarUploading ? "Uploading…" : "Upload Profile Photo"}
                      </button>
                      {avatarUrl && (
                        <button
                          type="button"
                          disabled={avatarUploading}
                          onClick={async () => {
                            if (!user?.id) return;
                            setAvatarUploading(true);
                            try {
                              await clearProfileAvatar({
                                uid: user.id,
                                displayName: displayName || profile?.display_name || "Sangat Member",
                                bio: bio || profile?.bio || "",
                              });
                              setAvatarUrl(null);
                              setProfile((prev) =>
                                prev ? { ...prev, avatar_url: null } : prev
                              );
                            } finally {
                              setAvatarUploading(false);
                            }
                          }}
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                          className="rounded-lg border px-3 py-1.5 text-xs font-semibold hover:border-red-500/50 hover:text-red-400"
                        >
                          Remove Photo
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-medium opacity-80">
                        Display Name
                      </label>
                      <input
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                        className="w-full rounded-lg border px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium opacity-80">
                        Username
                      </label>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="your_handle"
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                        className="w-full rounded-lg border px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium opacity-80">Bio</label>
                    <textarea
                      rows={3}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Tell the Sangat what you study, write, or create..."
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                      className="w-full rounded-lg border px-3 py-2 text-sm"
                    />
                  </div>

                  {/* Optional Scholarly & Research Background Fields */}
                  <div
                    style={{ borderColor: "var(--border-subtle)" }}
                    className="pt-3 border-t space-y-3"
                  >
                    <p className="text-xs font-semibold opacity-80">
                      Optional Research & Sikh Study Background
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={researchInterests}
                        onChange={(e) => setResearchInterests(e.target.value)}
                        placeholder="Research interests (e.g., Gurbani grammar, Janamsakhis)"
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                        className="w-full rounded-lg border px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={languagesScripts}
                        onChange={(e) => setLanguagesScripts(e.target.value)}
                        placeholder="Languages & scripts (e.g., Gurmukhi, Braj, Persian, English)"
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                        className="w-full rounded-lg border px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={traditionalEducation}
                        onChange={(e) => setTraditionalEducation(e.target.value)}
                        placeholder="Traditional Sikh education (Santhiya, Vidyala, Katha, independent)"
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                        className="w-full rounded-lg border px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={academicAffiliations}
                        onChange={(e) => setAcademicAffiliations(e.target.value)}
                        placeholder="Academic / institutional affiliations (optional)"
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                        className="w-full rounded-lg border px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={qualifications}
                        onChange={(e) => setQualifications(e.target.value)}
                        placeholder="Academic qualifications (optional, e.g., PhD Sikh History)"
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                        className="w-full rounded-lg border px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={orcidId}
                        onChange={(e) => setOrcidId(e.target.value)}
                        placeholder="ORCID iD (e.g., 0000-0002-1825-0097, optional)"
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                        className="w-full rounded-lg border px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={publishedWorksText}
                      onChange={(e) => setPublishedWorksText(e.target.value)}
                      placeholder="Published works & research links (one per line: Title | https://...)"
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                      className="w-full rounded-lg border px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="url"
                      value={instagramUrl}
                      onChange={(e) => setInstagramUrl(e.target.value)}
                      placeholder="Instagram URL (https://instagram.com/...)"
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                      className="w-full rounded-lg border px-3 py-2 text-sm"
                    />
                    <input
                      type="url"
                      value={linkedinUrl}
                      onChange={(e) => setLinkedinUrl(e.target.value)}
                      placeholder="LinkedIn URL (https://linkedin.com/in/...)"
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                      className="w-full rounded-lg border px-3 py-2 text-sm"
                    />
                    <input
                      type="url"
                      value={xUrl}
                      onChange={(e) => setXUrl(e.target.value)}
                      placeholder="X URL (https://x.com/...)"
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                      className="w-full rounded-lg border px-3 py-2 text-sm"
                    />
                    <input
                      type="url"
                      value={substackUrl}
                      onChange={(e) => setSubstackUrl(e.target.value)}
                      placeholder="Substack URL (https://substack.com/@...)"
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                      className="w-full rounded-lg border px-3 py-2 text-sm"
                    />
                    <input
                      type="url"
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      placeholder="Website URL (optional)"
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                      className="w-full rounded-lg border px-3 py-2 text-sm sm:col-span-2"
                    />
                  </div>

                  <label
                    style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                    className="flex items-start gap-3 rounded-xl border p-3.5 text-sm"
                  >
                    <input
                      type="checkbox"
                      className="mt-1 h-4 w-4"
                      checked={directoryListed}
                      onChange={(e) => setDirectoryListed(e.target.checked)}
                    />
                    <span>
                      <span className="font-semibold">Show my profile in the Sangat directory</span>
                      <span className="mt-0.5 block text-xs" style={{ color: "var(--theme-text-muted)" }}>
                        Other members can then find you and see your name, photo, bio and the links above. Leave this off to keep your profile private; you can change it at any time.
                      </span>
                    </span>
                  </label>

                  <div className="flex justify-end gap-2">
                    <button
                      type="submit"
                      disabled={saving}
                      style={{
                        backgroundColor: "var(--accent-primary)",
                        color: "var(--cta-text)",
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {saving ? "Saving…" : "Save Profile"}
                    </button>
                  </div>
                </form>
              )}
            </section>

            {isOwnProfile && user && (
              <div className="space-y-3">
                <RoleApplicationCard
                  currentRole={profile?.role || "member"}
                  defaultName={profile?.display_name || displayName || ""}
                />
                <div className="flex flex-wrap justify-end gap-2">
                  <Link
                    href="/workspace"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold hover:border-gold"
                  >
                    Open Personal Workspace <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    href="/research"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold hover:border-gold"
                  >
                    Open Personal Research Studio <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            )}

            {/* Profile Tabs: SikhStacks | Collections | SikhInterest | Reshares */}
            <div
              className="flex flex-wrap items-center gap-2 border-b pb-3"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {(
                [
                  {
                    id: "sikhstacks",
                    label: "SikhStacks",
                    count: articles.length,
                    icon: <BookOpen className="w-3.5 h-3.5" />,
                  },
                  {
                    id: "collections",
                    label: "Collections",
                    count: publicCollections.length,
                    icon: <Globe className="w-3.5 h-3.5" />,
                  },
                  {
                    id: "sikhinterest",
                    label: "SikhInterest",
                    count: pins.length,
                    icon: <ImageIcon className="w-3.5 h-3.5" />,
                  },
                  {
                    id: "reshares",
                    label: "Reshares",
                    count: reshares.length,
                    icon: <Repeat2 className="w-3.5 h-3.5" />,
                  },
                ] as const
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
                    className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors duration-150"
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                    <span className="opacity-70">({tab.count})</span>
                  </button>
                );
              })}
            </div>

            {/* Tab Panel Content */}
            {activeTab === "collections" && (
              <div className="space-y-4">
                {publicCollections.length === 0 ? (
                  <div
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--theme-text-muted)",
                    }}
                    className="rounded-xl border p-8 text-center text-sm"
                  >
                    No public research collections shared yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {publicCollections.map((col) => (
                      <Link
                        key={col.id}
                        href={`/research/collections/${encodeURIComponent(col.slug)}`}
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-xl border p-4 space-y-1.5 hover:border-gold transition block"
                      >
                        <div className="flex items-center justify-between text-[11px] opacity-75">
                          <span>Public Collection</span>
                          <span>{col.item_count} items</span>
                        </div>
                        <p className="font-serif text-lg font-bold">{col.title}</p>
                        {col.description && (
                          <p
                            style={{ color: "var(--theme-text-muted)" }}
                            className="text-xs line-clamp-2"
                          >
                            {col.description}
                          </p>
                        )}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === "sikhstacks" && (
              <div className="space-y-4">
                {articles.length === 0 ? (
                  <div
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--theme-text-muted)",
                    }}
                    className="rounded-2xl border p-8 text-center text-sm"
                  >
                    No SikhStacks essays published yet.
                  </div>
                ) : (
                  articles.map((art) => (
                    <Link
                      key={art.id}
                      href={`/articles/${art.slug}`}
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="block rounded-xl border p-5 space-y-2 hover:border-[var(--accent-primary)] transition-colors duration-150"
                    >
                      <span
                        style={{ color: "var(--accent-text)" }}
                        className="text-xs font-semibold"
                      >
                        {art.category}
                      </span>
                      <h3 className="font-serif text-xl font-bold">
                        {art.title}
                      </h3>
                      <p
                        style={{ color: "var(--theme-text-muted)" }}
                        className="text-sm line-clamp-2"
                      >
                        {art.summary_short}
                      </p>
                    </Link>
                  ))
                )}
              </div>
            )}

            {activeTab === "sikhinterest" && (
              <div>
                {pins.length === 0 ? (
                  <div
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--theme-text-muted)",
                    }}
                    className="rounded-2xl border p-8 text-center text-sm"
                  >
                    No SikhInterest artwork uploaded yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {pins.map((pin) => {
                      const img = pin.imageDataUrl || pin.imageUrl;
                      return (
                        <div
                          key={pin.id}
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                          className="rounded-xl border overflow-hidden"
                        >
                          {img && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={img}
                              alt={pin.title}
                              className="w-full h-48 object-cover"
                            />
                          )}
                          <div className="p-4 space-y-1.5">
                            <h3 className="font-serif text-lg font-bold">
                              {pin.title}
                            </h3>
                            {pin.description && (
                              <p
                                style={{ color: "var(--theme-text-muted)" }}
                                className="text-xs line-clamp-2"
                              >
                                {pin.description}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeTab === "reshares" && (
              <div className="space-y-4">
                {reshares.length === 0 ? (
                  <div
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--theme-text-muted)",
                    }}
                    className="rounded-2xl border p-8 text-center text-sm"
                  >
                    No reshares yet. Use the Reshare button on any SikhStacks
                    essay or SikhInterest artwork to share it with your
                    commentary.
                  </div>
                ) : (
                  reshares.map((r) => (
                    <div
                      key={r.id}
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="rounded-2xl border p-5 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span
                          style={{ color: "var(--theme-text-muted)" }}
                          className="inline-flex items-center gap-1.5 font-medium"
                        >
                          <Repeat2
                            className="w-3.5 h-3.5"
                            style={{ color: "var(--accent-text)" }}
                          />
                          {profile?.display_name || r.user_name} reshared
                        </span>
                        {isOwnProfile && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteReshare(r.id)}
                            className="inline-flex items-center gap-1 text-red-500 hover:underline text-xs"
                          >
                            <Trash2 className="w-3 h-3" />
                            Remove
                          </button>
                        )}
                      </div>

                      {r.comment && (
                        <p className="text-sm sm:text-base leading-relaxed whitespace-pre-wrap">
                          {r.comment}
                        </p>
                      )}

                      {/* Embedded Original Post Preview */}
                      <div
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-xl border p-4 space-y-1.5"
                      >
                        <div className="flex items-center gap-2 text-[11px]">
                          <span
                            style={{ color: "var(--accent-text)" }}
                            className="font-semibold uppercase tracking-wider"
                          >
                            {r.target_type === "sikhstacks"
                              ? "SikhStacks"
                              : "SikhInterest"}
                          </span>
                          {r.target_author_name && (
                            <span style={{ color: "var(--theme-text-muted)" }}>
                              · {r.target_author_name}
                            </span>
                          )}
                        </div>
                        <p className="font-serif text-lg font-bold">
                          {r.target_title}
                        </p>
                        {r.target_summary && (
                          <p
                            style={{ color: "var(--theme-text-muted)" }}
                            className="text-xs line-clamp-2"
                          >
                            {r.target_summary}
                          </p>
                        )}
                      </div>
                    </div>
                  ))
                )}
                {resharesCursor && (
                  <button
                    type="button"
                    onClick={() => void handleLoadMoreReshares()}
                    disabled={resharesLoadingMore}
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--theme-text)",
                    }}
                    className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50"
                  >
                    {resharesLoadingMore ? "Loading…" : "Load more reshares"}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
