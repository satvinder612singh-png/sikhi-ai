"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  PanelRightClose,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { collection, limit, onSnapshot, query, where } from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase/client-db";
import { useAuth } from "@/components/auth-provider";
import { SANGAT_CHAT_ENABLED } from "@/lib/public-feature-gates";
import { useSangatSocial } from "@/components/social/sangat-social-provider";
import { SikhHeritageAvatar } from "@/components/sangat/sikh-heritage-avatar";
import { ModalPortal } from "@/components/ui/modal-portal";
import type { PublicSangatMember } from "@/app/api/profiles/route";
import { CmsText } from "@/components/cms/editable-text";

type RoleGroupKey = "founder" | "sevadar" | "scholar" | "member";

const ROLE_GROUPS: {
  key: RoleGroupKey;
  title: string;
  badgeColor: string;
}[] = [
  { key: "founder", title: "Founders", badgeColor: "#E5A93C" },
  { key: "sevadar", title: "Sevadars", badgeColor: "#34D399" },
  { key: "scholar", title: "Scholars", badgeColor: "#A78BFA" },
  { key: "member", title: "Sangat", badgeColor: "var(--theme-text-muted)" },
];

function resolveGroupKey(role: PublicSangatMember["role"]): RoleGroupKey {
  if (role === "founder") return "founder";
  if (role === "sevadar") return "sevadar";
  if (role === "scholar") return "scholar";
  return "member";
}

function getPresenceTone(
  uid: string,
  currentUid: string | undefined,
  updatedAt: string
): { dotClass: string; label: string } {
  if (currentUid && uid === currentUid) {
    return { dotClass: "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]", label: "Online (You)" };
  }
  const ts = Date.parse(updatedAt);
  if (Number.isFinite(ts)) {
    const hoursAgo = (Date.now() - ts) / 3600000;
    if (hoursAgo <= 24) {
      return { dotClass: "bg-emerald-400", label: "Active today" };
    }
    if (hoursAgo <= 24 * 7) {
      return { dotClass: "bg-amber-400", label: "Active this week" };
    }
  }
  return { dotClass: "bg-zinc-400/70", label: "Sangat Member" };
}

function docToDirectoryMember(
  id: string,
  data: Record<string, unknown>
): PublicSangatMember | null {
  if (data.is_banned === true) return null;
  const sp = (data.sangat_profile || {}) as Record<string, unknown>;
  const rawRole = String(data.role || "").trim().toLowerCase();
  const rawBadge = String(sp.role_badge || "").trim();

  let role: PublicSangatMember["role"] = "member";
  if (
    rawRole === "founder" ||
    rawRole === "sevadar" ||
    rawRole === "page_editor" ||
    rawRole === "verified_organizer" ||
    rawRole === "scholar" ||
    rawRole === "member"
  ) {
    role = rawRole;
  }

  let updatedAt = new Date(0).toISOString();
  const rawTs = data.updated_at || data.created_at;
  if (typeof rawTs === "string") {
    updatedAt = rawTs;
  } else if (
    rawTs &&
    typeof rawTs === "object" &&
    "toDate" in rawTs &&
    typeof (rawTs as { toDate: () => Date }).toDate === "function"
  ) {
    updatedAt = (rawTs as { toDate: () => Date }).toDate().toISOString();
  }

  const avatarUrl =
    typeof data.avatar_url === "string" && data.avatar_url.trim()
      ? data.avatar_url.trim()
      : typeof sp.custom_avatar_data_url === "string" &&
          sp.custom_avatar_data_url.trim()
        ? sp.custom_avatar_data_url.trim()
        : null;

  return {
    uid: id,
    username: String(sp.handle || data.username || `member_${id.slice(0, 6)}`),
    display_name: String(
      sp.display_name || data.display_name || "Sangat Member"
    ),
    bio: String(sp.bio || data.bio || ""),
    role,
    role_badge:
      rawBadge ||
      (role === "founder"
        ? "Founder"
        : role === "sevadar"
          ? "Sevadar"
          : role === "scholar"
            ? "Scholar"
            : role === "verified_organizer"
              ? "Verified Organizer"
              : "Sangat Member"),
    avatar_preset:
      typeof sp.avatar_preset === "string" && sp.avatar_preset
        ? sp.avatar_preset
        : "khanda-crest",
    avatar_url: avatarUrl,
    accent_color:
      typeof sp.accent_color === "string" && sp.accent_color
        ? sp.accent_color
        : "darbar-gold",
    interests: Array.isArray(sp.interests)
      ? sp.interests.map((x) => String(x || "").trim()).filter(Boolean)
      : [],
    updated_at: updatedAt,
  };
}

export function SangatMemberRail() {
  const { user } = useAuth();
  const prefersReducedMotion = useReducedMotion();
  const {
    memberRailOpen,
    setMemberRailOpen,
    toggleMemberRail,
    openProfileCard,
    myProfile,
  } = useSangatSocial();

  const [members, setMembers] = useState<PublicSangatMember[]>([]);
  const [filterText, setFilterText] = useState("");
  const [loading, setLoading] = useState(true);
  const [isMobileViewport, setIsMobileViewport] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 1279px)");
    const sync = (isInitial = false) => {
      setIsMobileViewport(mq.matches);
      if (!isInitial && mq.matches) {
        setMemberRailOpen(false);
      }
    };
    sync(true);
    const onChange = () => sync(false);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [setMemberRailOpen]);

  // Directory is fetched only once the rail is opened, never on unrelated page loads.
  const directoryRequestedRef = React.useRef(false);
  useEffect(() => {
    if (!memberRailOpen || directoryRequestedRef.current) return;
    directoryRequestedRef.current = true;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 5000);
    let active = true;
    let finished = false;

    void fetch("/api/profiles?directory=true", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.ok || !Array.isArray(data.members)) return;
        setMembers(data.members as PublicSangatMember[]);
      })
      .catch(() => {
        // Fallback to live listener / self card
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
        finished = true;
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
      // Closing mid-request cancels it; a completed fetch is kept (no refetch on reopen).
      if (!finished) directoryRequestedRef.current = false;
    };
  }, [memberRailOpen]);

  // Real-time Firestore listener ONLY when signed in AND the member rail is open
  // (avoids 30 Firestore reads on every page load while the rail is collapsed)
  useEffect(() => {
    if (!user?.id || !memberRailOpen) return;
    const db = getFirebaseDb();
    if (!db) return;

    // Listed members only: being in the Sangat directory is each member's choice.
    const q = query(collection(db, "profiles"), where("directory_listed", "==", true), limit(30));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const liveMap = new Map<string, PublicSangatMember>();
        snap.forEach((d) => {
          const parsed = docToDirectoryMember(
            d.id,
            d.data() as Record<string, unknown>
          );
          if (parsed) liveMap.set(parsed.uid, parsed);
        });
        if (liveMap.size > 0) {
          setMembers((prev) => {
            const merged = new Map<string, PublicSangatMember>();
            for (const m of prev) merged.set(m.uid, m);
            for (const [k, v] of liveMap.entries()) merged.set(k, v);
            return Array.from(merged.values());
          });
        }
      },
      () => {
        // Non-fatal
      }
    );
    return () => unsub();
  }, [user?.id, memberRailOpen]);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!memberRailOpen || typeof window === "undefined") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && window.innerWidth < 1280) {
        setMemberRailOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [memberRailOpen, setMemberRailOpen]);

  const effectiveMembers = useMemo(() => {
    const map = new Map<string, PublicSangatMember>();
    for (const m of members) map.set(m.uid, m);
    if (user?.id && myProfile && !map.has(user.id)) {
      map.set(user.id, {
        uid: user.id,
        username: myProfile.handle,
        display_name: myProfile.display_name,
        bio: "",
        role: "member",
        role_badge: myProfile.role_badge,
        avatar_preset: myProfile.avatar_preset,
        avatar_url: myProfile.custom_avatar_data_url,
        accent_color: myProfile.accent_color,
        interests: [],
        updated_at: new Date().toISOString(),
      });
    }
    return Array.from(map.values());
  }, [members, user?.id, myProfile]);

  const grouped = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const filtered = q
      ? effectiveMembers.filter(
          (m) =>
            m.display_name.toLowerCase().includes(q) ||
            m.username.toLowerCase().includes(q) ||
            m.role_badge.toLowerCase().includes(q)
        )
      : effectiveMembers;

    return ROLE_GROUPS.map((group) => ({
      ...group,
      items: filtered.filter((m) => resolveGroupKey(m.role) === group.key),
    })).filter((g) => g.items.length > 0);
  }, [effectiveMembers, filterText]);

  const handleSelectMember = (m: PublicSangatMember) => {
    openProfileCard({
      uid: m.uid,
      displayName: m.display_name,
      handle: m.username,
      bio: m.bio,
      roleBadge: m.role_badge,
      avatarPreset: m.avatar_preset,
      customAvatarUrl: m.avatar_url,
      accentColor: m.accent_color,
      interests: m.interests,
    });
    if (typeof window !== "undefined" && window.innerWidth < 1280) {
      setMemberRailOpen(false);
    }
  };

  const renderRailBody = () => (
    <div className="flex h-full flex-col">
      {/* Rail Header */}
      <div
        style={{ borderColor: "var(--card-border)" }}
        className="flex items-center justify-between gap-2 border-b px-4 py-3.5"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Users className="h-4 w-4 text-gold shrink-0" />
          <div className="min-w-0">
            <CmsText
              slotKey="sangat.directory.title"
              label="Sangat Directory Title"
              as="h2"
              defaultText="Sangat Directory"
              className="text-xs font-bold uppercase tracking-[0.14em] truncate"
            />
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-[11px] truncate"
            >
              {effectiveMembers.length}{" "}
              {effectiveMembers.length === 1 ? "member" : "members"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMemberRailOpen(false)}
          aria-label="Hide Sangat Member Rail"
          title="Hide Sangat Rail"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            borderColor: "var(--card-border)",
            color: "var(--theme-text-muted)",
          }}
          className="inline-flex h-11 w-11 xl:h-7 xl:w-7 items-center justify-center rounded-lg border hover:border-gold hover:text-[var(--text-primary)] transition-colors shrink-0"
        >
          <PanelRightClose className="h-3.5 w-3.5 hidden xl:block" />
          <X className="h-3.5 w-3.5 xl:hidden" />
        </button>
      </div>

      {/* Member Filter Input */}
      <div
        style={{ borderColor: "var(--card-border)" }}
        className="border-b px-3 py-2.5"
      >
        <div className="relative">
          <Search
            style={{ color: "var(--theme-text-muted)" }}
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
          />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter Sangat…"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--card-border)",
              color: "var(--theme-text-primary)",
            }}
            className="w-full rounded-lg border py-1.5 pl-8 pr-2.5 text-xs focus:border-gold focus:outline-none"
          />
        </div>
      </div>

      {/* Grouped Members Scroll List */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {loading && effectiveMembers.length === 0 ? (
          <div className="space-y-2.5 px-1.5">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="flex items-center gap-2.5 rounded-xl p-2 animate-pulse"
              >
                <div className="h-8 w-8 rounded-full bg-current opacity-15 shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-24 rounded bg-current opacity-15" />
                  <div className="h-2.5 w-16 rounded bg-current opacity-10" />
                </div>
              </div>
            ))}
          </div>
        ) : grouped.length === 0 ? (
          <div className="px-2 py-6 text-center space-y-1.5">
            <Sparkles className="h-4 w-4 text-gold mx-auto" />
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-xs leading-relaxed"
            >
              {filterText ? (
                <CmsText
                  slotKey="sangat.directory.emptysearch"
                  label="Sangat Directory Empty Search"
                  as="span"
                  defaultText="No Sangat members match that search."
                />
              ) : (
                <CmsText
                  slotKey="sangat.directory.emptysignedout"
                  label="Sangat Directory Signed-Out Prompt"
                  as="span"
                  defaultText="Sign in to view and connect with the Sangat community."
                />
              )}
            </p>
          </div>
        ) : (
          grouped.map((group) => (
            <div key={group.key} className="space-y-1">
              <div className="flex items-center justify-between px-2 py-1">
                <span
                  style={{ color: group.badgeColor }}
                  className="text-[10px] font-extrabold uppercase tracking-[0.16em]"
                >
                  {group.title} — {group.items.length}
                </span>
              </div>
              <div className="space-y-0.5">
                {group.items.map((member) => {
                  const presence = getPresenceTone(
                    member.uid,
                    user?.id,
                    member.updated_at
                  );
                  return (
                    <button
                      key={member.uid}
                      type="button"
                      onClick={() => handleSelectMember(member)}
                      title={`View ${member.display_name}'s profile`}
                      className="w-full flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-left hover:bg-[var(--card-hover)] transition-colors group"
                    >
                      <div className="relative shrink-0">
                        <SikhHeritageAvatar
                          preset={member.avatar_preset || "khanda-crest"}
                          customDataUrl={member.avatar_url}
                          size="sm"
                          className="!h-8 !w-8 !rounded-full !border"
                        />
                        <span
                          aria-label={presence.label}
                          title={presence.label}
                          style={{ borderColor: "var(--bg-surface)" }}
                          className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 ${presence.dotClass}`}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold truncate group-hover:text-gold transition-colors">
                          {member.display_name}
                        </p>
                        <p
                          style={{ color: "var(--theme-text-muted)" }}
                          className="text-[10px] truncate"
                        >
                          @{member.username}
                          {group.key !== "member" ? ` · ${member.role_badge}` : ""}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Rail Footer */}
      <div
        style={{
          borderColor: "var(--card-border)",
          color: "var(--theme-text-muted)",
        }}
        className="border-t px-4 py-2.5 xl:pb-20 text-[10px] leading-snug"
      >
        {SANGAT_CHAT_ENABLED ? "Click any member to inspect bio, Add Friend, or send a DM." : "Click any member to see their profile."}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed 260px Right-Hand Rail */}
      <AnimatePresence initial={false}>
        {memberRailOpen && (
          <motion.aside data-cms-locked="members"
            key="desktop-sangat-rail"
            aria-label="Sangat Members Sidebar"
            initial={prefersReducedMotion ? { opacity: 0 } : { x: 260, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { x: 260, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--card-border)",
              color: "var(--theme-text-primary)",
            }}
            className="hidden xl:flex fixed top-0 right-0 bottom-0 z-[38] w-[260px] flex-col border-l shadow-sm"
          >
            {renderRailBody()}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Mobile / Tablet Slide-Over Drawer (< 1280px) */}
      {memberRailOpen && isMobileViewport && (
        <ModalPortal lockScroll>
          <AnimatePresence>
            <motion.div
              key="mobile-sangat-rail-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => {
                if (e.target === e.currentTarget) setMemberRailOpen(false);
              }}
              className="xl:hidden fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex justify-end overscroll-contain"
            >
              <motion.aside data-cms-locked="members"
                aria-label="Sangat Members Drawer"
                initial={prefersReducedMotion ? { opacity: 0 } : { x: "100%" }}
                animate={{ x: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { x: "100%" }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--card-border)",
                  color: "var(--theme-text-primary)",
                }}
                className="h-[100dvh] w-[min(300px,88vw)] border-l shadow-2xl flex flex-col pb-[env(safe-area-inset-bottom)] overscroll-contain"
              >
                {renderRailBody()}
              </motion.aside>
            </motion.div>
          </AnimatePresence>
        </ModalPortal>
      )}
    </>
  );
}
