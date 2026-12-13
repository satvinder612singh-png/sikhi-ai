"use client";

import React, { useEffect, useState, useRef } from "react";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { claimHandle } from "@/lib/claim-handle";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { getFirebaseDb } from "@/lib/firebase/client-db";
import { PROFILE_ACCENT_PRESETS } from "@/lib/sangat-social";
import {
  clearProfileAvatar,
  resizeAvatarFile,
  uploadProfileAvatar,
} from "@/lib/avatar-upload";
import { DiscordProfilePopoutModal } from "@/components/social/discord-profile-popout";
import { ModalPortal } from "@/components/ui/modal-portal";
import {
  DEFAULT_SANGAT_PROFILE,
  ROLE_BADGE_OPTIONS,
  SIKH_HERITAGE_AVATARS,
  SUGGESTED_INTEREST_TAGS,
  SikhHeritageAvatar,
  type AvatarPresetId,
  type PublishedSummaryItem,
  type RoleBadgeOption,
  type SangatUserProfile,
} from "@/components/sangat/sikh-heritage-avatar";

export {
  DEFAULT_SANGAT_PROFILE,
  ROLE_BADGE_OPTIONS,
  SIKH_HERITAGE_AVATARS,
  SUGGESTED_INTEREST_TAGS,
  SikhHeritageAvatar,
  type AvatarPresetId,
  type PublishedSummaryItem,
  type RoleBadgeOption,
  type SangatUserProfile,
};

export function ProfileStudioModal({
  isOpen,
  onClose,
  profile,
  onSaveProfile,
  userEmail,
  myBlogsCount,
  myPinsCount,
  myDilPostsCount,
  savedPinsCount,
  publishedItems,
}: {
  isOpen: boolean;
  onClose: () => void;
  profile: SangatUserProfile;
  onSaveProfile: (updated: SangatUserProfile) => void;
  userEmail?: string | null;
  myBlogsCount: number;
  myPinsCount: number;
  myDilPostsCount: number;
  savedPinsCount: number;
  publishedItems: PublishedSummaryItem[];
}) {
  const [activeTab, setActiveTab] = useState<"studio" | "dashboard">("studio");
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [handle, setHandle] = useState(profile.handle);
  const [roleBadge, setRoleBadge] = useState<RoleBadgeOption>(
    profile.roleBadge
  );
  const [bio, setBio] = useState(profile.bio);
  const [avatarPreset, setAvatarPreset] = useState<AvatarPresetId>(
    profile.avatarPreset
  );
  const [customAvatarDataUrl, setCustomAvatarDataUrl] = useState<string | null>(
    profile.customAvatarDataUrl
  );
  const [accentColor, setAccentColor] = useState<string>(
    profile.accentColor || "darbar-gold"
  );
  const [interests, setInterests] = useState<string[]>(profile.interests);
  const [customTagInput, setCustomTagInput] = useState("");
  const [saveBanner, setSaveBanner] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const studioScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen && studioScrollRef.current) {
      studioScrollRef.current.scrollTop = 0;
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleUploadAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setAvatarError(null);
    setAvatarUploading(true);
    try {
      const auth = getFirebaseAuth();
      const uid = auth?.currentUser?.uid;

      if (uid) {
        // Show instant resized preview, then upload to Firebase Storage (`avatars/{uid}/profile`)
        const resized = await resizeAvatarFile(file);
        setCustomAvatarDataUrl(resized.previewUrl);

        const uploadedUrl = await uploadProfileAvatar({
          uid,
          file,
          displayName: displayName.trim() || "Sangat Researcher",
          bio: bio.trim(),
        });
        URL.revokeObjectURL(resized.previewUrl);
        setCustomAvatarDataUrl(uploadedUrl);
        onSaveProfile({
          displayName: displayName.trim() || "Sangat Researcher",
          handle:
            handle.trim().replace(/^@+/, "").replace(/\s+/g, "_").toLowerCase() ||
            "khalsa_seeker",
          roleBadge,
          bio: bio.trim(),
          avatarPreset,
          customAvatarDataUrl: uploadedUrl,
          accentColor,
          interests,
        });
        setSaveBanner("Profile photo uploaded to Firebase Storage and synced!");
        window.setTimeout(() => setSaveBanner(null), 3500);
      } else {
        // Preview mode when signed out
        const resized = await resizeAvatarFile(file);
        const reader = new FileReader();
        reader.onload = () => {
          URL.revokeObjectURL(resized.previewUrl);
          if (typeof reader.result === "string") {
            setCustomAvatarDataUrl(reader.result);
          }
        };
        reader.readAsDataURL(resized.blob);
      }
    } catch (err) {
      setAvatarError(
        err instanceof Error ? err.message : "Could not upload profile photo."
      );
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleRemoveCustomAvatar = async () => {
    setAvatarError(null);
    setCustomAvatarDataUrl(null);
    const uid = getFirebaseAuth()?.currentUser?.uid;
    if (uid) {
      try {
        await clearProfileAvatar({
          uid,
          displayName: displayName.trim() || "Sangat Researcher",
          bio: bio.trim(),
        });
      } catch {
        // Ignore transient cleanup failure
      }
    }
  };

  const toggleInterestTag = (tag: string) => {
    if (interests.includes(tag)) {
      setInterests(interests.filter((t) => t !== tag));
    } else {
      setInterests([...interests, tag]);
    }
  };

  const handleAddCustomInterest = () => {
    const trimmed = customTagInput.trim();
    if (!trimmed) return;
    if (!interests.includes(trimmed)) {
      setInterests([...interests, trimmed]);
    }
    setCustomTagInput("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedHandle = handle
      .trim()
      .replace(/^@+/, "")
      .replace(/\s+/g, "_")
      .toLowerCase();

    const updated: SangatUserProfile = {
      displayName: displayName.trim() || "Sangat Researcher",
      handle: cleanedHandle || "khalsa_seeker",
      roleBadge,
      bio: bio.trim(),
      avatarPreset,
      customAvatarDataUrl,
      accentColor,
      interests,
    };

    const auth = getFirebaseAuth();
    const db = getFirebaseDb();

    // Signed-in members: the handle must be claimed on the server FIRST. If the
    // claim is refused or cannot be confirmed, nothing is saved (not even
    // locally), so a rejected handle can never be displayed or persisted.
    if (auth?.currentUser && db) {
      const claim = await claimHandle(updated.handle);
      if (!claim.ok) {
        setSaveBanner(claim.message);
        return;
      }
    }

    onSaveProfile(updated);

    // Sync to Cloud Firestore profiles/{uid} if signed in
    if (auth?.currentUser && db) {
      try {
        const uid = auth.currentUser.uid;
        await setDoc(
          doc(db, "profiles", uid),
          {
            id: uid,
            display_name: updated.displayName,
            bio: updated.bio,
            ...(updated.customAvatarDataUrl === null ||
            /^https?:\/\//i.test(updated.customAvatarDataUrl)
              ? { avatar_url: updated.customAvatarDataUrl }
              : {}),
            sangat_profile: {
              display_name: updated.displayName,
              handle: updated.handle,
              role_badge: updated.roleBadge,
              bio: updated.bio,
              avatar_preset: updated.avatarPreset,
              custom_avatar_data_url: updated.customAvatarDataUrl,
              accent_color: updated.accentColor || "darbar-gold",
              interests: updated.interests,
              updated_at: serverTimestamp(),
            },
            updated_at: serverTimestamp(),
          },
          { merge: true }
        );
      } catch {
        // LocalStorage already persisted
      }
    }

    setSaveBanner("Profile Studio saved and synced across SikhInterest & Vichaar!");
    window.setTimeout(() => setSaveBanner(null), 3500);
  };

  return (
    <ModalPortal lockScroll>
      <div
        ref={studioScrollRef}
        role="dialog"
        aria-modal="true"
        aria-label="Researcher & Sangat Profile Studio"
        className="fixed inset-0 z-[100] h-[100dvh] w-full flex items-stretch md:items-center justify-center bg-black/75 p-0 md:p-5 backdrop-blur-sm overflow-y-auto overscroll-contain"
      >
        <div
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--accent-primary)",
            color: "var(--text-primary)",
          }}
          className="w-full min-h-[100dvh] md:min-h-0 md:max-w-4xl rounded-none md:rounded-3xl border-0 md:border-2 p-4 sm:p-8 shadow-2xl space-y-6 md:my-6 md:max-h-[92vh] overflow-y-auto overscroll-contain pb-[calc(env(safe-area-inset-bottom)+1.5rem)]"
        >
          {/* Modal Header (Sticky on Mobile) */}
          <div
            style={{ backgroundColor: "var(--bg-surface)" }}
            className="sticky top-0 z-20 -mx-4 px-4 pt-1 pb-4 sm:static sm:mx-0 sm:px-0 sm:pt-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gold/25 backdrop-blur-md"
          >
          <div className="flex items-center gap-4">
            <SikhHeritageAvatar
              preset={avatarPreset}
              customDataUrl={customAvatarDataUrl}
              size="lg"
            />
            <div>
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-gold">
                SIKHINTEREST &amp; VICHAAR • PROFILE STUDIO
              </span>
              <h2 className="text-xl sm:text-2xl font-serif font-bold mt-0.5">
                {displayName || "Sangat Researcher"}{" "}
                <span className="text-xs font-sans font-normal text-gold">
                  @{handle.replace(/^@/, "")}
                </span>
              </h2>
              <p
                style={{ color: "var(--theme-text-muted)" }}
                className="text-xs"
              >
                {roleBadge}{" "}
                {userEmail ? `• ${userEmail}` : "• Preview Mode"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("studio")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                activeTab === "studio"
                  ? "bg-gradient-to-r from-gold to-saffron text-on-gold"
                  : "border border-gold/40"
              }`}
            >
              ੧ · Avatar &amp; Identity Studio
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("dashboard")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                activeTab === "dashboard"
                  ? "bg-gradient-to-r from-gold to-saffron text-on-gold"
                  : "border border-gold/40"
              }`}
            >
              ੨ · My Blogs, Pins &amp; Saved ({publishedItems.length})
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-xl border border-gold/45 text-xs font-bold hover:border-gold"
            >
              ✕ Close
            </button>
          </div>
        </div>

        {saveBanner && (
          <div className="p-3.5 rounded-2xl border border-gold bg-gold/15 text-xs font-bold text-gold">
            ✓ {saveBanner}
          </div>
        )}

        {/* TAB 1: AVATAR & IDENTITY STUDIO */}
        {activeTab === "studio" && (
          <form onSubmit={handleSave} className="space-y-6">
            {/* Avatar Selector Section */}
            <div
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
              className="p-5 rounded-2xl border space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-serif font-bold">
                    1. Choose Your Regal Sikh Heritage Emblem or Upload Custom Photo
                  </h3>
                  <p
                    style={{ color: "var(--theme-text-muted)" }}
                    className="text-xs"
                  >
                    Pick from 8 curated Panthic heritage medallions or upload your own portrait/artwork.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleUploadAvatarFile(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={avatarUploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-gold to-saffron text-on-gold text-xs font-bold disabled:opacity-60"
                  >
                    {avatarUploading
                      ? "Uploading Photo…"
                      : "📷 Upload Profile Photo"}
                  </button>
                  <span
                    style={{ color: "var(--theme-text-muted)" }}
                    className="text-[11px]"
                  >
                    JPG, PNG or WebP (max 2MB)
                  </span>
                  {customAvatarDataUrl && (
                    <button
                      type="button"
                      disabled={avatarUploading}
                      onClick={() => void handleRemoveCustomAvatar()}
                      className="px-3 py-2 rounded-xl border border-gold/40 text-xs font-bold text-gold"
                    >
                      Use Heritage Emblem Instead
                    </button>
                  )}
                </div>
              </div>
              {avatarError && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-400">
                  {avatarError}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {SIKH_HERITAGE_AVATARS.map((av) => {
                  const selected =
                    !customAvatarDataUrl && avatarPreset === av.id;
                  return (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => {
                        setCustomAvatarDataUrl(null);
                        setAvatarPreset(av.id);
                      }}
                      style={{
                        backgroundColor: "var(--bg-surface)",
                      }}
                      className={`p-3 rounded-2xl border text-left transition flex items-center gap-3 ${
                        selected
                          ? "border-2 border-gold shadow-md"
                          : "border-gold/30 hover:border-gold"
                      }`}
                    >
                      <SikhHeritageAvatar preset={av.id} size="md" />
                      <div className="min-w-0">
                        <p
                          lang="pa"
                          className="font-gurmukhi text-xs font-bold text-gold truncate"
                        >
                          {av.gurmukhi}
                        </p>
                        <p className="text-xs font-bold truncate">{av.name}</p>
                        <p
                          style={{ color: "var(--theme-text-muted)" }}
                          className="text-[10px] truncate"
                        >
                          {av.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Profile Card Accent Banner Picker */}
              <div className="pt-3 border-t border-gold/20 space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-gold">
                  Profile Card Accent Banner
                </p>
                <div className="flex flex-wrap gap-2">
                  {PROFILE_ACCENT_PRESETS.map((preset) => {
                    const active = accentColor === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setAccentColor(preset.id)}
                        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? "border-2 border-gold shadow-sm"
                            : "border-gold/25 opacity-80 hover:opacity-100"
                        }`}
                      >
                        <span
                          style={{ background: preset.bannerGradient }}
                          className="h-3.5 w-3.5 rounded-full border border-white/30"
                        />
                        <span>{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Identity Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1">
                  Display Name *
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g., Dr. Kirpal Singh"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="w-full rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none focus:border-gold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  @handle *
                </label>
                <input
                  type="text"
                  required
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="e.g., kirpal_singh"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="w-full rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none focus:border-gold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Role / Title Badge
                </label>
                <select
                  value={roleBadge}
                  onChange={(e) =>
                    setRoleBadge(e.target.value as RoleBadgeOption)
                  }
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="w-full rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none focus:border-gold"
                >
                  {ROLE_BADGE_OPTIONS.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">
                Researcher &amp; Sangat Bio
              </label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Share your research interests, favorite Banis, or artistic focus..."
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="w-full rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none focus:border-gold"
              />
            </div>

            {/* Interests Tags */}
            <div className="space-y-2.5">
              <label className="block text-xs font-bold">
                Personal Research &amp; Sangati Interests
              </label>
              <div className="flex flex-wrap gap-2">
                {SUGGESTED_INTEREST_TAGS.map((tag) => {
                  const active = interests.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleInterestTag(tag)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                        active
                          ? "bg-gradient-to-r from-gold to-saffron text-on-gold border-gold"
                          : "border-gold/35 text-gold"
                      }`}
                    >
                      {active ? `✓ ${tag}` : `+ ${tag}`}
                    </button>
                  );
                })}
              </div>

              <div className="flex gap-2 pt-1 max-w-md">
                <input
                  type="text"
                  value={customTagInput}
                  onChange={(e) => setCustomTagInput(e.target.value)}
                  placeholder="Add custom interest tag..."
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="flex-1 rounded-xl border px-3 py-1.5 text-xs focus:outline-none focus:border-gold"
                />
                <button
                  type="button"
                  onClick={handleAddCustomInterest}
                  className="px-3.5 py-1.5 rounded-xl border border-gold/50 text-xs font-bold text-gold"
                >
                  + Add Tag
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t border-gold/25">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-gold/40 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-gold to-saffron text-on-gold text-xs font-bold uppercase tracking-wider shadow-sm hover:brightness-105 transition"
              >
                Save Profile Studio →
              </button>
            </div>
          </form>
        )}

        {/* TAB 2: MY PUBLISHED BLOGS, PINS & SAVED COLLECTION DASHBOARD */}
        {activeTab === "dashboard" && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: "Published Essays", count: myBlogsCount },
                { label: "SikhInterest Pins", count: myPinsCount },
                { label: "Dil Di Baat Posts", count: myDilPostsCount },
                { label: "Saved Collection", count: savedPinsCount },
              ].map((stat) => (
                <div
                  key={stat.label}
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="p-4 rounded-2xl border text-center"
                >
                  <p className="text-2xl font-serif font-bold text-gold">
                    {stat.count}
                  </p>
                  <p
                    style={{ color: "var(--theme-text-muted)" }}
                    className="text-xs font-semibold mt-0.5"
                  >
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>

            <div className="space-y-3">
              <h3 className="text-base font-serif font-bold">
                Your Published Essays, Pins &amp; Dil Di Baat Reflections
              </h3>

              {publishedItems.length === 0 ? (
                <div
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--theme-text-muted)",
                  }}
                  className="p-8 rounded-2xl border text-center text-xs sm:text-sm"
                >
                  You haven&apos;t published any custom blogs, pins, or reflections yet. Use the buttons on /sangat to share your first contribution!
                </div>
              ) : (
                <div className="space-y-2.5">
                  {publishedItems.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        backgroundColor: "var(--bg-primary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="p-4 rounded-2xl border flex items-center justify-between gap-4"
                    >
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-gold">
                          {item.type === "blog"
                            ? "📜 Research Blog"
                            : item.type === "pin"
                            ? "📌 SikhInterest Pin"
                            : "💛 Dil Di Baat"}
                          {" • "}
                          {item.subtitleOrCategory}
                        </span>
                        <h4 className="text-sm sm:text-base font-serif font-bold mt-0.5">
                          {item.title}
                        </h4>
                        <p
                          style={{ color: "var(--theme-text-muted)" }}
                          className="text-[11px]"
                        >
                          Published {item.createdAt}
                        </p>
                      </div>

                      {item.onDelete && (
                        <button
                          type="button"
                          onClick={() => item.onDelete?.(item.id)}
                          className="px-3 py-1.5 rounded-xl border border-red-500/40 text-xs font-bold text-red-500 hover:bg-red-500/10"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
    </ModalPortal>
  );
}

/**
 * Public Researcher Profile Card Modal when clicking any author's name on /sangat.
 * Powered by the Discord-style glassmorphic profile card with live Friend / DM actions.
 */
export function PublicResearcherProfileModal({
  author,
  onClose,
}: {
  author: {
    uid?: string | null;
    name: string;
    handle: string;
    role: string;
    bio: string;
    avatarPreset: AvatarPresetId | string;
    customAvatar?: string | null;
    accentColor?: string;
    interests: string[];
    contributionsCount: number;
  } | null;
  onClose: () => void;
}) {
  return (
    <DiscordProfilePopoutModal
      profile={
        author
          ? {
              uid: author.uid ?? null,
              displayName: author.name,
              handle: author.handle,
              roleBadge: author.role,
              bio: author.bio,
              avatarPreset: author.avatarPreset,
              customAvatarUrl: author.customAvatar ?? null,
              accentColor: author.accentColor || "darbar-gold",
              interests: author.interests,
              contributionsCount: author.contributionsCount,
            }
          : null
      }
      onClose={onClose}
    />
  );
}
