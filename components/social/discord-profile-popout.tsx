"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ModalPortal } from "@/components/ui/modal-portal";
import {
  ArrowUpRight,
  Award,
  Check,
  Clock,
  Globe,
  Loader2,
  MessageCircle,
  Sparkles,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from "lucide-react";
import { SikhHeritageAvatar } from "@/components/sangat/profile-studio-modal";
import { useSangatSocial } from "@/components/social/sangat-social-provider";
import {
  resolveAccentPreset,
  summaryToSnapshot,
  type SocialUserSummary,
} from "@/lib/sangat-social";
import { FUTURISTIC_EASE, FUTURISTIC_SPRING } from "@/lib/motion-presets";

export function DiscordProfilePopoutModal({
  profile,
  loading = false,
  onClose,
}: {
  profile: SocialUserSummary | null;
  loading?: boolean;
  onClose: () => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const {
    getRelationship,
    sendFriendRequest,
    cancelFriendRequest,
    acceptFriendRequest,
    declineFriendRequest,
    unfriend,
    openDirectMessage,
    friends,
  } = useSangatSocial();

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const sheetScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setActionError(null);
    setBusyAction(null);
    if (profile && sheetScrollRef.current) {
      sheetScrollRef.current.scrollTop = 0;
    }
  }, [profile?.uid, profile?.handle, profile]);

  useEffect(() => {
    if (!profile) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [profile, onClose]);

  const accent = resolveAccentPreset(profile?.accentColor);
  const rel = getRelationship(profile?.uid);

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyAction(key);
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not complete this action."
      );
    } finally {
      setBusyAction(null);
    }
  };

  const targetSnapshot =
    profile && profile.uid
      ? summaryToSnapshot({
          uid: profile.uid,
          displayName: profile.displayName,
          handle: profile.handle,
          roleBadge: profile.roleBadge,
          avatarPreset: profile.avatarPreset,
          customAvatarUrl: profile.customAvatarUrl,
          accentColor: profile.accentColor,
        })
      : null;

  const isFriend = rel.status === "accepted";

  return (
    <ModalPortal lockScroll={Boolean(profile)}>
      <AnimatePresence>
        {profile && (
          <motion.div
            ref={sheetScrollRef}
            key="discord-profile-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={`Sangat Profile: ${profile.displayName}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.1 : 0.2 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) onClose();
            }}
            className="fixed inset-0 z-[105] h-[100dvh] w-full overflow-y-auto overscroll-contain flex items-stretch md:items-center justify-center bg-black/75 p-0 md:p-4 backdrop-blur-md"
          >
            <motion.div
              key={`discord-profile-card-${profile.uid || profile.handle}`}
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 18, scale: 0.96, filter: "blur(6px)" }
              }
              animate={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : {
                      opacity: 1,
                      y: 0,
                      scale: 1,
                      filter: "blur(0px)",
                      transitionEnd: { filter: "none" },
                    }
              }
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 12, scale: 0.97, filter: "blur(4px)" }
              }
              transition={
                prefersReducedMotion
                  ? { duration: 0.12 }
                  : {
                      y: FUTURISTIC_SPRING,
                      scale: FUTURISTIC_SPRING,
                      opacity: { duration: 0.22, ease: FUTURISTIC_EASE },
                      filter: { duration: 0.24, ease: FUTURISTIC_EASE },
                    }
              }
              style={{
                backgroundColor: "var(--header-glass-bg-scrolled, var(--bg-surface))",
                borderColor: `${accent.hex}66`,
                color: "var(--text-primary)",
                boxShadow: `0 28px 64px -20px rgba(0,0,0,0.65), 0 0 0 1px ${accent.hex}33`,
              }}
              className="relative w-full min-h-[100dvh] md:min-h-0 md:max-h-[90vh] md:max-w-[440px] overflow-y-auto overscroll-contain rounded-none md:rounded-3xl border-0 md:border backdrop-blur-2xl pb-[env(safe-area-inset-bottom)]"
            >
            {/* Custom Discord-Style Accent Banner */}
            <div
              style={{ background: accent.bannerGradient }}
              className="relative h-28 w-full overflow-hidden"
            >
              {/* Subtle geometric heritage diamond lattice */}
              <svg
                aria-hidden="true"
                viewBox="0 0 440 120"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
                fill="none"
              >
                <defs>
                  <pattern
                    id="sangat-banner-grid"
                    width="28"
                    height="28"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M14 0L28 14L14 28L0 14Z"
                      stroke="#FFFFFF"
                      strokeWidth="0.7"
                    />
                  </pattern>
                </defs>
                <rect width="440" height="120" fill="url(#sangat-banner-grid)" />
              </svg>

              {/* Soft vignette for contrast */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/15" />

              {/* Top Banner Controls */}
              <div className="relative z-10 flex items-center justify-between px-4 pt-3.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/35 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white backdrop-blur-md">
                  <Sparkles className="h-3 w-3 text-amber-300" />
                  Sangat Profile
                </span>

                <div className="flex items-center gap-1.5">
                  {profile.uid && (
                    <Link
                      href={`/u/${encodeURIComponent(profile.uid)}`}
                      onClick={onClose}
                      title="Open full profile page"
                      className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-black/40 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md hover:bg-black/60 transition"
                    >
                      Profile
                      <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close profile card"
                    className="inline-flex h-10 w-10 md:h-8 md:w-8 items-center justify-center rounded-full border border-white/25 bg-black/45 text-white backdrop-blur-md hover:bg-black/65 transition"
                  >
                    <X className="h-4 w-4 md:h-3.5 md:w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Overlapping Avatar + Identity Section */}
            <div className="relative px-5 pb-5">
              <div className="-mt-11 flex items-end justify-between gap-3">
                <div className="relative">
                  <div
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      boxShadow: `0 0 0 4px var(--bg-surface), 0 10px 24px -8px rgba(0,0,0,0.45)`,
                    }}
                    className="rounded-2xl p-0.5"
                  >
                    <SikhHeritageAvatar
                      preset={profile.avatarPreset}
                      customDataUrl={profile.customAvatarUrl}
                      size="lg"
                    />
                  </div>
                  {/* Live status dot */}
                  <span
                    title={
                      isFriend
                        ? "Connected Friend"
                        : rel.status === "self"
                          ? "Your Profile"
                          : "Sangat Member"
                    }
                    style={{
                      borderColor: "var(--bg-surface)",
                      backgroundColor: isFriend
                        ? "#10B981"
                        : accent.hex,
                    }}
                    className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full border-[3px] shadow-sm"
                  />
                </div>

                {/* Role Badge Pill */}
                <span
                  style={{
                    backgroundColor: `${accent.hex}20`,
                    borderColor: `${accent.hex}55`,
                    color: "var(--accent-text, var(--accent-primary))",
                  }}
                  className="mb-1 inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-bold"
                >
                  <Award className="h-3 w-3 shrink-0" />
                  <span className="truncate max-w-[190px]">
                    {profile.roleBadge || "Sangat Member"}
                  </span>
                </span>
              </div>

              {/* Name & Handle */}
              <div className="mt-3 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-serif text-2xl font-bold leading-tight truncate">
                    {profile.displayName}
                  </h3>
                  <p
                    style={{ color: "var(--theme-text-muted)" }}
                    className="text-xs font-mono mt-0.5 truncate"
                  >
                    @{profile.handle.replace(/^@+/, "")}
                  </p>
                </div>
                {loading && (
                  <Loader2 className="h-4 w-4 animate-spin text-[#C59B27] shrink-0 mt-1" />
                )}
              </div>

              {/* Compact Sangat Stats Strip */}
              <div
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="mt-4 grid grid-cols-3 divide-x rounded-2xl border py-2.5 text-center"
              >
                <div className="px-2">
                  <p className="text-sm font-bold text-[#C59B27]">
                    {profile.interests.length}
                  </p>
                  <p
                    style={{ color: "var(--theme-text-muted)" }}
                    className="text-[10px] font-semibold uppercase tracking-wider"
                  >
                    Interests
                  </p>
                </div>
                <div
                  style={{ borderColor: "var(--border-subtle)" }}
                  className="px-2"
                >
                  <p className="text-sm font-bold text-[#C59B27]">
                    {typeof profile.contributionsCount === "number"
                      ? profile.contributionsCount
                      : rel.status === "self"
                        ? friends.length
                        : "✦"}
                  </p>
                  <p
                    style={{ color: "var(--theme-text-muted)" }}
                    className="text-[10px] font-semibold uppercase tracking-wider"
                  >
                    {typeof profile.contributionsCount === "number"
                      ? "Dispatches"
                      : rel.status === "self"
                        ? "Friends"
                        : "Scholar"}
                  </p>
                </div>
                <div
                  style={{ borderColor: "var(--border-subtle)" }}
                  className="px-2"
                >
                  <p className="text-xs font-bold truncate" style={{ color: isFriend ? "#10B981" : "var(--text-primary)" }}>
                    {isFriend
                      ? "Connected"
                      : rel.status === "self"
                        ? "You"
                        : rel.status === "outgoing_pending"
                          ? "Pending"
                          : rel.status === "incoming_pending"
                            ? "Invited"
                            : "Sangat"}
                  </p>
                  <p
                    style={{ color: "var(--theme-text-muted)" }}
                    className="text-[10px] font-semibold uppercase tracking-wider"
                  >
                    Status
                  </p>
                </div>
              </div>

              {/* Bio Card */}
              <div
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="mt-3.5 rounded-2xl border p-3.5 space-y-2"
              >
                <p
                  style={{ color: "var(--accent-text, var(--accent-primary))" }}
                  className="text-[10px] font-bold uppercase tracking-[0.18em]"
                >
                  About Me
                </p>
                <p
                  style={{ color: "var(--theme-text-muted)" }}
                  className="text-xs sm:text-[13px] leading-relaxed"
                >
                  {profile.bio ||
                    "Exploring Gurbani, classical Sikh history, and Panthic scholarship with the LearnSikhi Sangat."}
                </p>

                {profile.interests.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1.5">
                    {profile.interests.slice(0, 6).map((tag) => (
                      <span
                        key={tag}
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                        className="rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {profile.websiteUrl && (
                  <div className="pt-1">
                    <a
                      href={profile.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#C59B27] hover:underline"
                    >
                      <Globe className="h-3 w-3" />
                      {profile.websiteUrl.replace(/^https?:\/\//i, "").replace(/\/$/, "")}
                    </a>
                  </div>
                )}
              </div>

              {/* Action Error Feedback */}
              {actionError && (
                <div className="mt-3 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-400">
                  {actionError}
                </div>
              )}

              {/* Live Relationship Action Footer */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {rel.status === "self" && (
                  <Link
                    href="/profile"
                    onClick={onClose}
                    style={{
                      backgroundColor: "var(--accent-primary)",
                      color: "var(--cta-text)",
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-sm hover:brightness-105 transition"
                  >
                    Edit Your Profile
                  </Link>
                )}

                {rel.status === "unauthenticated" && (
                  <Link
                    href="/login"
                    onClick={onClose}
                    style={{
                      backgroundColor: "var(--accent-primary)",
                      color: "var(--cta-text)",
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-sm hover:brightness-105 transition"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Sign in to Add Friend &amp; Message
                  </Link>
                )}

                {rel.status === "unresolvable" && (
                  <div
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--theme-text-muted)",
                    }}
                    className="flex-1 rounded-xl border px-3.5 py-2.5 text-center text-[11px] font-medium"
                  >
                    Verified LearnSikhi account required for friend requests &amp; DMs.
                  </div>
                )}

                {(rel.status === "none" || rel.status === "declined") &&
                  targetSnapshot && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() =>
                        void runAction("add", () =>
                          sendFriendRequest(targetSnapshot)
                        )
                      }
                      style={{
                        background:
                          "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                        color: "var(--cta-text)",
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-md hover:brightness-105 disabled:opacity-60 transition"
                    >
                      {busyAction === "add" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <UserPlus className="h-3.5 w-3.5" />
                      )}
                      Add Friend
                    </button>
                  )}

                {rel.status === "outgoing_pending" && profile.uid && (
                  <>
                    <div
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold opacity-90"
                    >
                      <Clock className="h-3.5 w-3.5 text-[#C59B27]" />
                      Request Pending
                    </div>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() =>
                        void runAction("cancel", () =>
                          cancelFriendRequest(profile.uid!)
                        )
                      }
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs font-bold text-red-400 hover:bg-red-500/20 disabled:opacity-60 transition"
                    >
                      {busyAction === "cancel" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <X className="h-3.5 w-3.5" />
                      )}
                      Cancel
                    </button>
                  </>
                )}

                {rel.status === "incoming_pending" && profile.uid && (
                  <>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() =>
                        void runAction("accept", () =>
                          acceptFriendRequest(profile.uid!)
                        )
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-60 transition"
                    >
                      {busyAction === "accept" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      Accept Request
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() =>
                        void runAction("decline", () =>
                          declineFriendRequest(profile.uid!)
                        )
                      }
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-bold hover:border-red-500/50 hover:text-red-400 disabled:opacity-60 transition"
                    >
                      {busyAction === "decline" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <X className="h-3.5 w-3.5" />
                      )}
                      Decline
                    </button>
                  </>
                )}

                {rel.status === "accepted" && targetSnapshot && profile.uid && (
                  <>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() =>
                        void runAction("message", () =>
                          openDirectMessage(targetSnapshot)
                        )
                      }
                      style={{
                        background:
                          "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                        color: "var(--cta-text)",
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-md hover:brightness-105 disabled:opacity-60 transition"
                    >
                      {busyAction === "message" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <MessageCircle className="h-3.5 w-3.5" />
                      )}
                      Message
                    </button>
                    <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2.5 text-xs font-bold text-emerald-500">
                      <UserCheck className="h-3.5 w-3.5" />
                      Friends
                    </span>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      title="Remove friend"
                      onClick={() =>
                        void runAction("unfriend", () => unfriend(profile.uid!))
                      }
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border text-xs hover:border-red-500/50 hover:text-red-400 disabled:opacity-60 transition"
                    >
                      {busyAction === "unfriend" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <UserMinus className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </ModalPortal>
  );
}
