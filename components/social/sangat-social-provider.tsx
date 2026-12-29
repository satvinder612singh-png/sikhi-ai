"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { isSocialRoute, railInitiallyOpen } from "@/lib/member-rail";
import { SANGAT_CHAT_ENABLED } from "@/lib/public-feature-gates";
import { useAuth } from "@/components/auth-provider";
import {
  cancelFriendRequestDoc,
  ensureDmThreadDoc,
  fetchPublicProfile,
  getPairId,
  markDmThreadReadDoc,
  normalizeFirestoreProfile,
  removeFriendDoc,
  respondFriendRequestDoc,
  sendDmMessageDoc,
  sendFriendRequestDoc,
  summaryToSnapshot,
  toIsoTimestamp,
  type DmThreadRecord,
  type FriendRequestRecord,
  type RelationshipStatus,
  type SocialUserSnapshot,
  type SocialUserSummary,
} from "@/lib/sangat-social";
const DiscordProfilePopoutModal = dynamic(
  () =>
    import("@/components/social/discord-profile-popout").then(
      (m) => m.DiscordProfilePopoutModal
    ),
  { ssr: false }
);

const SangatInboxDrawer = dynamic(
  () =>
    import("@/components/social/sangat-inbox-drawer").then(
      (m) => m.SangatInboxDrawer
    ),
  { ssr: false }
);

const CommandPalette = dynamic(
  () =>
    import("@/components/command-palette").then((m) => m.CommandPalette),
  { ssr: false }
);

const MEMBER_RAIL_STORAGE_KEY = "learnsikhi_member_rail_v1";

export type InboxTab = "messages" | "friends" | "requests";

export interface ProfileCardSeed {
  uid?: string | null;
  displayName?: string;
  handle?: string;
  bio?: string;
  roleBadge?: string;
  avatarPreset?: string;
  customAvatarUrl?: string | null;
  accentColor?: string;
  interests?: string[];
  contributionsCount?: number;
}

interface SangatSocialContextValue {
  myProfile: SocialUserSnapshot | null;
  requests: FriendRequestRecord[];
  friends: FriendRequestRecord[];
  incomingRequests: FriendRequestRecord[];
  outgoingRequests: FriendRequestRecord[];
  threads: DmThreadRecord[];
  totalUnreadDms: number;
  totalBadgeCount: number;
  getRelationship: (targetUid: string | null | undefined) => {
    status: RelationshipStatus;
    record: FriendRequestRecord | null;
  };
  openProfileCard: (seed: ProfileCardSeed | string) => void;
  closeProfileCard: () => void;
  openInbox: (tab?: InboxTab, threadId?: string | null) => void;
  closeInbox: () => void;
  sendFriendRequest: (target: SocialUserSnapshot) => Promise<void>;
  cancelFriendRequest: (targetUid: string) => Promise<void>;
  acceptFriendRequest: (otherUid: string) => Promise<void>;
  declineFriendRequest: (otherUid: string) => Promise<void>;
  unfriend: (otherUid: string) => Promise<void>;
  openDirectMessage: (target: SocialUserSnapshot) => Promise<void>;
  sendDirectMessage: (target: SocialUserSnapshot, text: string) => Promise<void>;
  markThreadRead: (threadId: string) => Promise<void>;
  memberRailOpen: boolean;
  setMemberRailOpen: (open: boolean) => void;
  toggleMemberRail: () => void;
  commandPaletteOpen: boolean;
  openCommandPalette: () => void;
  closeCommandPalette: () => void;
}

/** Stops every new request or message while the feature is archived, wherever the call comes from. */
function requireChat() {
  if (!SANGAT_CHAT_ENABLED) throw new Error("Private messages and friend requests are switched off for now.");
}

const SangatSocialContext = createContext<SangatSocialContextValue | null>(null);

function normalizeRequestDoc(
  id: string,
  data: Record<string, unknown>
): FriendRequestRecord {
  const participants = Array.isArray(data.participants)
    ? [String(data.participants[0] || ""), String(data.participants[1] || "")]
    : ["", ""];
  const fallbackSnap = (uid: string): SocialUserSnapshot => ({
    uid,
    display_name: "Sangat Member",
    handle: `member_${uid.slice(0, 6)}`,
    role_badge: "Sangat Member",
    avatar_preset: "khanda-crest",
    custom_avatar_data_url: null,
    accent_color: "darbar-gold",
  });

  const fromUid = String(data.from_uid || participants[0] || "");
  const toUid = String(data.to_uid || participants[1] || "");

  return {
    id,
    participants: [participants[0], participants[1]],
    from_uid: fromUid,
    to_uid: toUid,
    status:
      data.status === "accepted" || data.status === "declined"
        ? data.status
        : "pending",
    from_profile:
      (data.from_profile as SocialUserSnapshot | undefined) || fallbackSnap(fromUid),
    to_profile:
      (data.to_profile as SocialUserSnapshot | undefined) || fallbackSnap(toUid),
    created_at: toIsoTimestamp(data.created_at),
    updated_at: toIsoTimestamp(data.updated_at || data.created_at),
  };
}

function normalizeThreadDoc(
  id: string,
  data: Record<string, unknown>
): DmThreadRecord {
  const participants = Array.isArray(data.participants)
    ? [String(data.participants[0] || ""), String(data.participants[1] || "")]
    : ["", ""];
  const rawUnread = (data.unread_counts || {}) as Record<string, unknown>;
  const unread_counts: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawUnread)) {
    unread_counts[k] = typeof v === "number" && Number.isFinite(v) ? Math.max(0, v) : 0;
  }

  return {
    id,
    participants: [participants[0], participants[1]],
    participant_profiles:
      (data.participant_profiles as Record<string, SocialUserSnapshot>) || {},
    last_message: String(data.last_message || ""),
    last_sender_uid:
      typeof data.last_sender_uid === "string" ? data.last_sender_uid : null,
    last_message_at: toIsoTimestamp(
      data.last_message_at || data.updated_at || data.created_at
    ),
    unread_counts,
    created_at: toIsoTimestamp(data.created_at),
    updated_at: toIsoTimestamp(data.updated_at || data.created_at),
  };
}

export function SangatSocialProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const userEmailRef = useRef<string | null | undefined>(user?.email);
  userEmailRef.current = user?.email;
  const [myProfile, setMyProfile] = useState<SocialUserSnapshot | null>(null);
  const [requests, setRequests] = useState<FriendRequestRecord[]>([]);
  const [threads, setThreads] = useState<DmThreadRecord[]>([]);

  // Global Discord-style profile popout state
  const [activeProfile, setActiveProfile] = useState<SocialUserSummary | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  // Global Inbox / DM drawer state
  const [inboxOpen, setInboxOpen] = useState(false);
  const [inboxTab, setInboxTab] = useState<InboxTab>("messages");
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [pendingChatTarget, setPendingChatTarget] = useState<SocialUserSnapshot | null>(
    null
  );

  // Collapsible right-hand Sangat Member Rail & Universal Ctrl+K Command Palette
  const [memberRailOpen, setMemberRailOpenState] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  const pathname = usePathname();
  useEffect(() => {
    if (typeof window === "undefined") return;
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(MEMBER_RAIL_STORAGE_KEY);
    } catch {
      // storage unavailable: fall back to defaults
    }
    // Unrelated pages always start collapsed; social routes honour the saved choice.
    setMemberRailOpenState(railInitiallyOpen({ pathname, saved, viewportWidth: window.innerWidth }));
  }, [pathname]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.setAttribute(
      "data-member-rail",
      memberRailOpen ? "open" : "closed"
    );
  }, [memberRailOpen]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        const input = document.querySelector<HTMLInputElement>(".kx-search input");
        if (input && !document.querySelector("dialog[open]")) { input.focus(); return; }
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const setMemberRailOpen = useCallback((open: boolean) => {
    setMemberRailOpenState(open);
    // A choice made on an unrelated page is for that visit only.
    if (!isSocialRoute(window.location.pathname)) return;
    try {
      window.localStorage.setItem(
        MEMBER_RAIL_STORAGE_KEY,
        open ? "open" : "closed"
      );
    } catch {
      // ignore storage error
    }
  }, []);

  const toggleMemberRail = useCallback(() => {
    setMemberRailOpenState((prev) => {
      const next = !prev;
      if (isSocialRoute(window.location.pathname)) {
        try {
          window.localStorage.setItem(
            MEMBER_RAIL_STORAGE_KEY,
            next ? "open" : "closed"
          );
        } catch {
          // ignore storage error
        }
      }
      return next;
    });
  }, []);

  const openCommandPalette = useCallback(() => {
    setCommandPaletteOpen(true);
  }, []);

  const closeCommandPalette = useCallback(() => {
    setCommandPaletteOpen(false);
  }, []);

  // Subscribe to own profile, friend_requests, and dm_threads when signed in
  useEffect(() => {
    if (!user?.id) {
      setMyProfile(null);
      setRequests([]);
      setThreads([]);
      setInboxOpen(false);
      setActiveThreadId(null);
      setPendingChatTarget(null);
      return;
    }

    const fallbackEmail = userEmailRef.current;
    const fallbackName =
      fallbackEmail?.split("@")[0]?.replace(/[._-]+/g, " ") || "Sangat Member";
    const defaultSelf: SocialUserSnapshot = {
      uid: user.id,
      display_name: fallbackName,
      handle:
        fallbackEmail?.split("@")[0]?.toLowerCase().replace(/[^a-z0-9_]+/g, "_") ||
        `member_${user.id.slice(0, 6)}`,
      role_badge: "Sangat Member",
      avatar_preset: "khanda-crest",
      custom_avatar_data_url: null,
      accent_color: "darbar-gold",
    };
    setMyProfile(defaultSelf);

    // The database library is only downloaded once someone is signed in (never for ordinary visitors).
    let cancelled = false;
    const unsubs: Array<() => void> = [];
    void (async () => {
    const [{ collection, doc, limit, onSnapshot, orderBy, query, where }, { getFirebaseDb }] = await Promise.all([
      import("firebase/firestore"),
      import("@/lib/firebase/client-db"),
    ]);
    if (cancelled) return;
    const db = getFirebaseDb();
    if (!db) return;

    const unsubProfile = onSnapshot(
      doc(db, "profiles", user.id),
      (snap) => {
        if (snap.exists()) {
          const norm = normalizeFirestoreProfile(
            snap.id,
            snap.data() as Record<string, unknown>
          );
          setMyProfile(
            summaryToSnapshot({
              ...norm,
              uid: user.id,
            })
          );
        }
      },
      () => {
        // Keep fallback snapshot on transient listener error
      }
    );

    unsubs.push(unsubProfile);
    // Archived: nobody's requests or messages are loaded.
    if (!SANGAT_CHAT_ENABLED) return;

    const reqQuery = query(
      collection(db, "friend_requests"),
      where("participants", "array-contains", user.id),
      orderBy("updated_at", "desc"),
      limit(50)
    );
    const unsubRequests = onSnapshot(
      reqQuery,
      (snap) => {
        const list: FriendRequestRecord[] = [];
        snap.forEach((docSnap) => {
          list.push(
            normalizeRequestDoc(
              docSnap.id,
              docSnap.data() as Record<string, unknown>
            )
          );
        });
        setRequests(list);
      },
      () => {
        // Keep existing state if rules/index still warming up
      }
    );

    const dmQuery = query(
      collection(db, "dm_threads"),
      where("participants", "array-contains", user.id),
      orderBy("last_message_at", "desc"),
      limit(50)
    );
    const unsubThreads = onSnapshot(
      dmQuery,
      (snap) => {
        const list: DmThreadRecord[] = [];
        snap.forEach((docSnap) => {
          list.push(
            normalizeThreadDoc(
              docSnap.id,
              docSnap.data() as Record<string, unknown>
            )
          );
        });
        setThreads(list);
      },
      () => {
        // Ignore transient error
      }
    );

    unsubs.push(unsubRequests, unsubThreads);
    })();

    return () => {
      cancelled = true;
      unsubs.forEach((u) => u());
    };
  }, [user?.id]);

  const friends = useMemo(
    () => requests.filter((r) => r.status === "accepted"),
    [requests]
  );

  const incomingRequests = useMemo(
    () =>
      requests.filter(
        (r) => r.status === "pending" && Boolean(user?.id) && r.to_uid === user?.id
      ),
    [requests, user?.id]
  );

  const outgoingRequests = useMemo(
    () =>
      requests.filter(
        (r) => r.status === "pending" && Boolean(user?.id) && r.from_uid === user?.id
      ),
    [requests, user?.id]
  );

  const totalUnreadDms = useMemo(() => {
    if (!user?.id) return 0;
    return threads.reduce((acc, t) => acc + (t.unread_counts[user.id] || 0), 0);
  }, [threads, user?.id]);

  const totalBadgeCount = incomingRequests.length + totalUnreadDms;

  const getRelationship = useCallback(
    (
      targetUid: string | null | undefined
    ): { status: RelationshipStatus; record: FriendRequestRecord | null } => {
      if (!targetUid) return { status: "unresolvable", record: null };
      if (!user?.id) return { status: "unauthenticated", record: null };
      if (targetUid === user.id) return { status: "self", record: null };

      const pairId = getPairId(user.id, targetUid);
      const found = requests.find((r) => r.id === pairId) || null;
      if (!found) return { status: "none", record: null };
      if (found.status === "accepted") return { status: "accepted", record: found };
      if (found.status === "declined") return { status: "declined", record: found };
      if (found.from_uid === user.id) {
        return { status: "outgoing_pending", record: found };
      }
      return { status: "incoming_pending", record: found };
    },
    [requests, user?.id]
  );

  const openProfileCard = useCallback(
    (seedInput: ProfileCardSeed | string) => {
      const seed: ProfileCardSeed =
        typeof seedInput === "string" ? { uid: seedInput } : seedInput;

      const initialSummary: SocialUserSummary = {
        uid: seed.uid || null,
        displayName: seed.displayName || "Sangat Member",
        handle: (seed.handle || seed.displayName || "sangat_member")
          .replace(/^@+/, "")
          .toLowerCase()
          .replace(/[^a-z0-9_.-]+/g, "_"),
        bio: seed.bio || "",
        roleBadge: seed.roleBadge || "Sangat Member",
        avatarPreset: seed.avatarPreset || "khanda-crest",
        customAvatarUrl: seed.customAvatarUrl || null,
        accentColor: seed.accentColor || "darbar-gold",
        interests: Array.isArray(seed.interests) ? seed.interests : [],
        contributionsCount: seed.contributionsCount,
      };

      setActiveProfile(initialSummary);

      const lookupKey = (seed.uid || seed.handle || "").trim();
      if (!lookupKey) return;

      setProfileLoading(true);
      void fetchPublicProfile(lookupKey, Boolean(user?.id))
        .then((fetched) => {
          if (!fetched) return;
          setActiveProfile((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              ...fetched,
              // Preserve seed metadata if Firestore doc had empty values
              bio: fetched.bio || prev.bio,
              interests:
                fetched.interests.length > 0 ? fetched.interests : prev.interests,
              contributionsCount: prev.contributionsCount,
            };
          });
        })
        .finally(() => setProfileLoading(false));
    },
    [user?.id]
  );

  const closeProfileCard = useCallback(() => {
    setActiveProfile(null);
    setProfileLoading(false);
  }, []);

  const openInbox = useCallback(
    (tab: InboxTab = "messages", threadId: string | null = null) => {
      if (!SANGAT_CHAT_ENABLED) return;
      setInboxTab(tab);
      if (threadId !== undefined) {
        setActiveThreadId(threadId);
      }
      setInboxOpen(true);
    },
    []
  );

  const closeInbox = useCallback(() => {
    setInboxOpen(false);
  }, []);

  const handleSelectThread = useCallback(
    (tid: string | null, target?: SocialUserSnapshot | null) => {
      setActiveThreadId(tid);
      if (target !== undefined) setPendingChatTarget(target);
    },
    []
  );

  const ensureMySnapshot = useCallback((): SocialUserSnapshot => {
    if (!user?.id) throw new Error("Sign in required.");
    if (myProfile) return myProfile;
    return {
      uid: user.id,
      display_name: user.email?.split("@")[0] || "Sangat Member",
      handle: `member_${user.id.slice(0, 6)}`,
      role_badge: "Sangat Member",
      avatar_preset: "khanda-crest",
      custom_avatar_data_url: null,
      accent_color: "darbar-gold",
    };
  }, [myProfile, user?.email, user?.id]);

  const sendFriendRequest = useCallback(
    async (target: SocialUserSnapshot) => {
      requireChat();
      const me = ensureMySnapshot();
      await sendFriendRequestDoc(me, target);
    },
    [ensureMySnapshot]
  );

  const cancelFriendRequest = useCallback(
    async (targetUid: string) => {
      requireChat();
      if (!user?.id) throw new Error("Sign in required.");
      await cancelFriendRequestDoc(user.id, targetUid);
    },
    [user?.id]
  );

  const acceptFriendRequest = useCallback(
    async (otherUid: string) => {
      requireChat();
      if (!user?.id) throw new Error("Sign in required.");
      await respondFriendRequestDoc(user.id, otherUid, "accepted");
    },
    [user?.id]
  );

  const declineFriendRequest = useCallback(
    async (otherUid: string) => {
      requireChat();
      if (!user?.id) throw new Error("Sign in required.");
      await respondFriendRequestDoc(user.id, otherUid, "declined");
    },
    [user?.id]
  );

  const unfriend = useCallback(
    async (otherUid: string) => {
      requireChat();
      if (!user?.id) throw new Error("Sign in required.");
      await removeFriendDoc(user.id, otherUid);
    },
    [user?.id]
  );

  const openDirectMessage = useCallback(
    async (target: SocialUserSnapshot) => {
      requireChat();
      const me = ensureMySnapshot();
      const threadId = await ensureDmThreadDoc(me, target);
      setActiveProfile(null);
      setPendingChatTarget(target);
      setActiveThreadId(threadId);
      setInboxTab("messages");
      setInboxOpen(true);
    },
    [ensureMySnapshot]
  );

  const sendDirectMessage = useCallback(
    async (target: SocialUserSnapshot, text: string) => {
      requireChat();
      const me = ensureMySnapshot();
      await sendDmMessageDoc(me, target, text);
    },
    [ensureMySnapshot]
  );

  const markThreadRead = useCallback(
    async (threadId: string) => {
      if (!user?.id) return;
      await markDmThreadReadDoc(threadId, user.id);
    },
    [user?.id]
  );

  const value = useMemo<SangatSocialContextValue>(
    () => ({
      myProfile,
      requests,
      friends,
      incomingRequests,
      outgoingRequests,
      threads,
      totalUnreadDms,
      totalBadgeCount,
      getRelationship,
      openProfileCard,
      closeProfileCard,
      openInbox,
      closeInbox,
      sendFriendRequest,
      cancelFriendRequest,
      acceptFriendRequest,
      declineFriendRequest,
      unfriend,
      openDirectMessage,
      sendDirectMessage,
      markThreadRead,
      memberRailOpen,
      setMemberRailOpen,
      toggleMemberRail,
      commandPaletteOpen,
      openCommandPalette,
      closeCommandPalette,
    }),
    [
      myProfile,
      requests,
      friends,
      incomingRequests,
      outgoingRequests,
      threads,
      totalUnreadDms,
      totalBadgeCount,
      getRelationship,
      openProfileCard,
      closeProfileCard,
      openInbox,
      closeInbox,
      sendFriendRequest,
      cancelFriendRequest,
      acceptFriendRequest,
      declineFriendRequest,
      unfriend,
      openDirectMessage,
      sendDirectMessage,
      markThreadRead,
      memberRailOpen,
      setMemberRailOpen,
      toggleMemberRail,
      commandPaletteOpen,
      openCommandPalette,
      closeCommandPalette,
    ]
  );

  return (
    <SangatSocialContext.Provider value={value}>
      {children}
      {activeProfile && (
        <DiscordProfilePopoutModal
          profile={activeProfile}
          loading={profileLoading}
          onClose={closeProfileCard}
        />
      )}
      {SANGAT_CHAT_ENABLED && inboxOpen && (
        <SangatInboxDrawer
          isOpen={inboxOpen}
          onClose={closeInbox}
          activeTab={inboxTab}
          onTabChange={setInboxTab}
          activeThreadId={activeThreadId}
          onSelectThread={handleSelectThread}
          pendingChatTarget={pendingChatTarget}
        />
      )}
      {commandPaletteOpen && (
        <CommandPalette
          isOpen={commandPaletteOpen}
          onClose={closeCommandPalette}
        />
      )}
    </SangatSocialContext.Provider>
  );
}

export function useSangatSocial() {
  const ctx = useContext(SangatSocialContext);
  if (!ctx) {
    throw new Error("useSangatSocial must be used inside <SangatSocialProvider>");
  }
  return ctx;
}
