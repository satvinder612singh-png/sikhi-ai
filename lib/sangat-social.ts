"use client";

import type { Timestamp } from "firebase/firestore";
/** The database library is downloaded only when one of these functions actually runs (never at page load). */
const loadFirestore = () =>
  Promise.all([import("firebase/firestore"), import("@/lib/firebase/client-db")]).then(([fs, c]) => ({ ...fs, db: c.getFirebaseDb() }));
import type { AvatarPresetId } from "@/components/sangat/sikh-heritage-avatar";

export type ProfileAccentId =
  | "darbar-gold"
  | "amrit-indigo"
  | "saffron-dawn"
  | "emerald-manuscript"
  | "royal-crimson"
  | "obsidian-slate";

export const PROFILE_ACCENT_PRESETS: {
  id: ProfileAccentId;
  label: string;
  hex: string;
  bannerGradient: string;
}[] = [
  {
    id: "darbar-gold",
    label: "Darbar Gold",
    hex: "#C59B27",
    bannerGradient: "linear-gradient(135deg, #2D220A 0%, #6D4C0E 52%, #C59B27 100%)",
  },
  {
    id: "amrit-indigo",
    label: "Amrit Indigo",
    hex: "#3B82F6",
    bannerGradient: "linear-gradient(135deg, #0F172A 0%, #1E3A8A 55%, #3B82F6 100%)",
  },
  {
    id: "saffron-dawn",
    label: "Kesri Dawn",
    hex: "#D97706",
    bannerGradient: "linear-gradient(135deg, #431407 0%, #9A3412 50%, #F59E0B 100%)",
  },
  {
    id: "emerald-manuscript",
    label: "Anandpur Emerald",
    hex: "#10B981",
    bannerGradient: "linear-gradient(135deg, #052E16 0%, #065F46 52%, #10B981 100%)",
  },
  {
    id: "royal-crimson",
    label: "Royal Maroon",
    hex: "#E11D48",
    bannerGradient: "linear-gradient(135deg, #3B0718 0%, #881337 52%, #E11D48 100%)",
  },
  {
    id: "obsidian-slate",
    label: "Obsidian Steel",
    hex: "#94A3B8",
    bannerGradient: "linear-gradient(135deg, #090D16 0%, #1E293B 55%, #475569 100%)",
  },
];

export function resolveAccentPreset(accent?: string | null) {
  if (!accent) return PROFILE_ACCENT_PRESETS[0];
  const byId = PROFILE_ACCENT_PRESETS.find((p) => p.id === accent);
  if (byId) return byId;
  const byHex = PROFILE_ACCENT_PRESETS.find(
    (p) => p.hex.toLowerCase() === accent.toLowerCase()
  );
  if (byHex) return byHex;
  if (/^#[0-9a-f]{6}$/i.test(accent)) {
    return {
      id: "darbar-gold" as ProfileAccentId,
      label: "Custom",
      hex: accent,
      bannerGradient: `linear-gradient(135deg, #0F141F 0%, ${accent}cc 60%, ${accent} 100%)`,
    };
  }
  return PROFILE_ACCENT_PRESETS[0];
}

export interface SocialUserSnapshot {
  uid: string;
  display_name: string;
  handle: string;
  role_badge: string;
  avatar_preset: AvatarPresetId | string;
  custom_avatar_data_url: string | null;
  accent_color: string;
}

export interface SocialUserSummary {
  uid: string | null;
  displayName: string;
  handle: string;
  bio: string;
  roleBadge: string;
  avatarPreset: AvatarPresetId | string;
  customAvatarUrl: string | null;
  accentColor: string;
  interests: string[];
  contributionsCount?: number;
  instagramUrl?: string | null;
  linkedinUrl?: string | null;
  xUrl?: string | null;
  substackUrl?: string | null;
  websiteUrl?: string | null;
  joinedAt?: string;
}

export type FriendRequestStatus = "pending" | "accepted" | "declined";

export interface FriendRequestRecord {
  id: string;
  participants: [string, string];
  from_uid: string;
  to_uid: string;
  status: FriendRequestStatus;
  from_profile: SocialUserSnapshot;
  to_profile: SocialUserSnapshot;
  created_at: string;
  updated_at: string;
}

export interface DmThreadRecord {
  id: string;
  participants: [string, string];
  participant_profiles: Record<string, SocialUserSnapshot>;
  last_message: string;
  last_sender_uid: string | null;
  last_message_at: string;
  unread_counts: Record<string, number>;
  created_at: string;
  updated_at: string;
}

export interface DmMessageRecord {
  id: string;
  sender_uid: string;
  text: string;
  created_at: string;
}

export type RelationshipStatus =
  | "self"
  | "unauthenticated"
  | "unresolvable"
  | "none"
  | "outgoing_pending"
  | "incoming_pending"
  | "accepted"
  | "declined";

/**
 * Deterministic pair ID for both `friend_requests/{pairId}` and `dm_threads/{pairId}`.
 * Prevents self-requests and duplicate requests/threads between the same two UIDs.
 */
export function getPairId(uidA: string, uidB: string): string {
  const a = uidA.trim();
  const b = uidB.trim();
  if (!a || !b) {
    throw new Error("Both user IDs are required.");
  }
  if (a === b) {
    throw new Error("You cannot send a friend request or message to yourself.");
  }
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}

export function getSortedParticipants(uidA: string, uidB: string): [string, string] {
  const a = uidA.trim();
  const b = uidB.trim();
  return a < b ? [a, b] : [b, a];
}

export function toIsoTimestamp(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (typeof value === "string") return value;
  if ((value !== null && typeof value === "object" && typeof (value as { toDate?: unknown }).toDate === "function")) return (value as { toDate: () => Date }).toDate().toISOString();
  if (
    typeof value === "object" &&
    value !== null &&
    "toDate" in value &&
    typeof (value as { toDate: () => Date }).toDate === "function"
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export function formatChatTimestamp(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const now = Date.now();
  const diffSec = Math.max(0, Math.floor((now - ts) / 1000));
  if (diffSec < 45) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) {
    return new Date(ts).toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    });
  }
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) {
    return new Date(ts).toLocaleDateString(undefined, { weekday: "short" });
  }
  return new Date(ts).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function summaryToSnapshot(
  summary: Pick<
    SocialUserSummary,
    "displayName" | "handle" | "roleBadge" | "avatarPreset" | "customAvatarUrl" | "accentColor"
  > & { uid: string }
): SocialUserSnapshot {
  return {
    uid: summary.uid,
    display_name: (summary.displayName || "Sangat Member").slice(0, 80),
    handle: (summary.handle || "sangat_member").replace(/^@+/, "").slice(0, 40),
    role_badge: (summary.roleBadge || "Sangat Member").slice(0, 60),
    avatar_preset: String(summary.avatarPreset || "khanda-crest").slice(0, 40),
    custom_avatar_data_url:
      summary.customAvatarUrl && summary.customAvatarUrl.length <= 200000
        ? summary.customAvatarUrl
        : null,
    accent_color: (summary.accentColor || "darbar-gold").slice(0, 40),
  };
}

export function normalizeFirestoreProfile(
  uid: string,
  data: Record<string, unknown>
): SocialUserSummary {
  const sp = (data.sangat_profile || {}) as Record<string, unknown>;
  const social = (data.social_links || {}) as Record<string, unknown>;
  const displayName = String(
    data.display_name || sp.display_name || "Sangat Member"
  ).trim();
  const handle = String(
    data.username ||
      sp.handle ||
      displayName.toLowerCase().replace(/[^a-z0-9]+/g, "_") ||
      `member_${uid.slice(0, 6)}`
  )
    .replace(/^@+/, "")
    .trim();

  const rawInterests = Array.isArray(sp.interests) ? sp.interests : [];
  const interests = rawInterests
    .map((x) => String(x || "").trim())
    .filter(Boolean)
    .slice(0, 10);

  return {
    uid: String(data.id || uid),
    displayName: displayName || "Sangat Member",
    handle: handle || `member_${uid.slice(0, 6)}`,
    bio: String(data.bio || sp.bio || "").trim(),
    roleBadge: String(sp.role_badge || "Sangat Member"),
    avatarPreset: String(sp.avatar_preset || "khanda-crest"),
    customAvatarUrl:
      typeof data.avatar_url === "string" && data.avatar_url.trim()
        ? data.avatar_url
        : typeof sp.custom_avatar_data_url === "string" &&
            sp.custom_avatar_data_url.trim()
          ? sp.custom_avatar_data_url
          : null,
    accentColor: String(sp.accent_color || "darbar-gold"),
    interests,
    instagramUrl:
      typeof data.instagram_url === "string"
        ? data.instagram_url
        : typeof social.instagram_url === "string"
          ? social.instagram_url
          : null,
    linkedinUrl:
      typeof data.linkedin_url === "string"
        ? data.linkedin_url
        : typeof social.linkedin_url === "string"
          ? social.linkedin_url
          : null,
    xUrl:
      typeof data.x_url === "string"
        ? data.x_url
        : typeof social.x_url === "string"
          ? social.x_url
          : null,
    substackUrl:
      typeof data.substack_url === "string"
        ? data.substack_url
        : typeof social.substack_url === "string"
          ? social.substack_url
          : null,
    websiteUrl:
      typeof data.website_url === "string"
        ? data.website_url
        : typeof social.website_url === "string"
          ? social.website_url
          : null,
    joinedAt: data.created_at ? toIsoTimestamp(data.created_at) : undefined,
  };
}

/**
 * Resolves a public Sangat profile by UID or username handle.
 * Uses direct Firestore `profiles/{uid}` read when signed in, falling back to `/api/profiles`.
 */
export async function fetchPublicProfile(
  uidOrHandle: string,
  isSignedIn: boolean
): Promise<SocialUserSummary | null> {
  const key = uidOrHandle.trim();
  if (!key) return null;

  const { db, doc, getDoc } = await loadFirestore();
  if (db && isSignedIn && !key.includes(" ") && key.length >= 12) {
    try {
      const snap = await getDoc(doc(db, "profiles", key));
      if (snap.exists()) {
        return normalizeFirestoreProfile(
          snap.id,
          snap.data() as Record<string, unknown>
        );
      }
    } catch {
      // Fall back to API route lookup (handles usernames / legacy IDs)
    }
  }

  try {
    const res = await fetch(`/api/profiles?id=${encodeURIComponent(key)}`, {
      cache: "no-store",
    });
    const json = await res.json().catch(() => null);
    if (!json?.ok || !json.profile) return null;
    const p = json.profile as Record<string, unknown>;
    if (json.isDefaultShell) {
      return null;
    }
    return normalizeFirestoreProfile(String(p.id || key), p);
  } catch {
    return null;
  }
}

export interface ResolvedAvatarInfo {
  avatarUrl: string | null;
  avatarPreset: string;
}

const avatarCache = new Map<string, ResolvedAvatarInfo>();

/**
 * Batch-resolves `avatar_url` and `avatar_preset` for a list of UIDs with in-memory caching,
 * allowing SikhStacks cards, comments, and profile badges to render real uploaded avatars smoothly.
 */
export async function resolveUserAvatarMap(
  uids: Array<string | null | undefined>,
  isSignedIn: boolean
): Promise<Record<string, ResolvedAvatarInfo>> {
  const unique = Array.from(
    new Set(uids.map((u) => (u || "").trim()).filter(Boolean))
  );
  const out: Record<string, ResolvedAvatarInfo> = {};
  const missing: string[] = [];

  for (const uid of unique) {
    const cached = avatarCache.get(uid);
    if (cached) {
      out[uid] = cached;
    } else {
      missing.push(uid);
    }
  }

  await Promise.all(
    missing.slice(0, 16).map(async (uid) => {
      try {
        const fetched = await fetchPublicProfile(uid, isSignedIn);
        const info: ResolvedAvatarInfo = {
          avatarUrl: fetched?.customAvatarUrl || null,
          avatarPreset: fetched?.avatarPreset || "khanda-crest",
        };
        avatarCache.set(uid, info);
        out[uid] = info;
      } catch {
        // Ignore transient lookup failure
      }
    })
  );

  return out;
}

/** Directory snapshots are reused for this long, so typing in the Friends search costs one read of 25 profiles, not one per pause. */
export const DIRECTORY_CACHE_MS = 60_000;

// Scoped to the viewer who fetched it: a different account (or signing out and
// in) never sees another session's snapshot. Firestore rules give every signed-in
// user the same profile list reads, so this is isolation hygiene, not a rules bypass.
let directoryCache: { at: number; viewer: string; list: SocialUserSummary[] } | null = null;

/** Pure filter used by the directory search (exported for tests). */
export function filterDirectoryProfiles(
  list: SocialUserSummary[],
  searchTerm: string,
  excludeUid?: string
): SocialUserSummary[] {
  const needle = searchTerm.trim().toLowerCase();
  return list.filter((p) => {
    if (excludeUid && p.uid === excludeUid) return false;
    if (!needle) return true;
    const hay = `${p.displayName} ${p.handle} ${p.roleBadge} ${p.bio}`.toLowerCase();
    return hay.includes(needle);
  });
}

/** Returns the cached directory when still fresh, else null (exported for tests). */
export function readDirectoryCache(
  now: number,
  viewer: string
): SocialUserSummary[] | null {
  if (
    directoryCache &&
    directoryCache.viewer === viewer &&
    now - directoryCache.at < DIRECTORY_CACHE_MS
  ) {
    return directoryCache.list;
  }
  return null;
}

export function writeDirectoryCache(
  list: SocialUserSummary[],
  now: number,
  viewer: string
): void {
  directoryCache = { at: now, viewer, list };
}

export function clearDirectoryCache(): void {
  directoryCache = null;
}

/**
 * Searches public Sangat profiles (capped to 25) for signed-in users so members
 * can find and connect with friends directly inside the Sangat Inbox.
 * The 25-profile snapshot is cached for DIRECTORY_CACHE_MS to cut Firestore reads;
 * filtering happens locally on that snapshot, as before.
 */
export async function searchSangatProfiles(
  searchTerm: string,
  excludeUid?: string
): Promise<SocialUserSummary[]> {
  const { db, collection, getDocs, limit, query, where } = await loadFirestore();
  if (!db) return [];

  // Without a viewer id the result is never cached (and never served from cache).
  const viewer = excludeUid || "";
  let list = viewer ? readDirectoryCache(Date.now(), viewer) : null;
  if (!list) {
    // Only members who chose to be listed in the Sangat directory can be found.
    const snap = await getDocs(query(collection(db, "profiles"), where("directory_listed", "==", true), limit(25)));
    const fresh: SocialUserSummary[] = [];
    snap.forEach((docSnap) => {
      fresh.push(
        normalizeFirestoreProfile(
          docSnap.id,
          docSnap.data() as Record<string, unknown>
        )
      );
    });
    if (viewer) writeDirectoryCache(fresh, Date.now(), viewer);
    list = fresh;
  }

  return filterDirectoryProfiles(list, searchTerm, excludeUid);
}

/**
 * Sends a friend request using deterministic doc ID `sortedUid1_sortedUid2`.
 * Prevents self-requests and duplicate active requests.
 */
export async function sendFriendRequestDoc(
  fromProfile: SocialUserSnapshot,
  toProfile: SocialUserSnapshot
): Promise<{ pairId: string; status: FriendRequestStatus }> {
  const { db, doc, getDoc, serverTimestamp, setDoc, updateDoc } = await loadFirestore();
  if (!db) throw new Error("Firebase is not configured.");

  const pairId = getPairId(fromProfile.uid, toProfile.uid);
  const participants = getSortedParticipants(fromProfile.uid, toProfile.uid);
  const ref = doc(db, "friend_requests", pairId);

  const existing = await getDoc(ref);
  if (existing.exists()) {
    const data = existing.data() as Record<string, unknown>;
    const currentStatus = String(data.status || "");
    if (currentStatus === "accepted") {
      return { pairId, status: "accepted" };
    }
    if (currentStatus === "pending") {
      return { pairId, status: "pending" };
    }
    if (currentStatus === "declined") {
      await updateDoc(ref, {
        from_uid: fromProfile.uid,
        to_uid: toProfile.uid,
        status: "pending",
        from_profile: fromProfile,
        to_profile: toProfile,
        updated_at: serverTimestamp(),
      });
      return { pairId, status: "pending" };
    }
  }

  await setDoc(ref, {
    id: pairId,
    participants,
    from_uid: fromProfile.uid,
    to_uid: toProfile.uid,
    status: "pending",
    from_profile: fromProfile,
    to_profile: toProfile,
    created_at: serverTimestamp(),
    updated_at: serverTimestamp(),
  });

  return { pairId, status: "pending" };
}

export async function cancelFriendRequestDoc(
  myUid: string,
  targetUid: string
): Promise<void> {
  const { db, deleteDoc, doc } = await loadFirestore();
  if (!db) throw new Error("Firebase is not configured.");
  const pairId = getPairId(myUid, targetUid);
  await deleteDoc(doc(db, "friend_requests", pairId));
}

export async function respondFriendRequestDoc(
  myUid: string,
  otherUid: string,
  decision: "accepted" | "declined"
): Promise<void> {
  const { db, doc, serverTimestamp, updateDoc } = await loadFirestore();
  if (!db) throw new Error("Firebase is not configured.");
  const pairId = getPairId(myUid, otherUid);
  await updateDoc(doc(db, "friend_requests", pairId), {
    status: decision,
    updated_at: serverTimestamp(),
  });
}

export async function removeFriendDoc(
  myUid: string,
  otherUid: string
): Promise<void> {
  const { db, deleteDoc, doc } = await loadFirestore();
  if (!db) throw new Error("Firebase is not configured.");
  const pairId = getPairId(myUid, otherUid);
  await deleteDoc(doc(db, "friend_requests", pairId));
}

/**
 * Ensures the deterministic `dm_threads/{sortedUid1_sortedUid2}` document exists.
 * Firestore Security Rules enforce that both users MUST have an accepted friend_request.
 */
export async function ensureDmThreadDoc(
  myProfile: SocialUserSnapshot,
  otherProfile: SocialUserSnapshot
): Promise<string> {
  const { db, doc, getDoc, serverTimestamp, setDoc } = await loadFirestore();
  if (!db) throw new Error("Firebase is not configured.");

  const threadId = getPairId(myProfile.uid, otherProfile.uid);
  const participants = getSortedParticipants(myProfile.uid, otherProfile.uid);
  const threadRef = doc(db, "dm_threads", threadId);

  const existing = await getDoc(threadRef);
  if (existing.exists()) {
    return threadId;
  }

  await setDoc(threadRef, {
    id: threadId,
    participants,
    participant_profiles: {
      [myProfile.uid]: myProfile,
      [otherProfile.uid]: otherProfile,
    },
    last_message: "",
    last_sender_uid: null,
    last_message_at: serverTimestamp(),
    unread_counts: {
      [myProfile.uid]: 0,
      [otherProfile.uid]: 0,
    },
    created_at: serverTimestamp(),
    updated_at: serverTimestamp(),
  });

  return threadId;
}

/**
 * Sends a direct message and updates the thread preview & recipient unread counter atomically.
 */
export async function sendDmMessageDoc(
  myProfile: SocialUserSnapshot,
  otherProfile: SocialUserSnapshot,
  rawText: string
): Promise<void> {
  const { db, collection, doc, increment, serverTimestamp, writeBatch } = await loadFirestore();
  if (!db) throw new Error("Firebase is not configured.");

  const text = rawText.trim();
  if (!text) return;
  if (text.length > 2000) {
    throw new Error("Message must be 2,000 characters or fewer.");
  }

  const threadId = await ensureDmThreadDoc(myProfile, otherProfile);
  const threadRef = doc(db, "dm_threads", threadId);
  const msgRef = doc(collection(db, "dm_threads", threadId, "messages"));

  const batch = writeBatch(db);
  batch.set(msgRef, {
    sender_uid: myProfile.uid,
    text,
    created_at: serverTimestamp(),
  });
  batch.update(threadRef, {
    participant_profiles: {
      [myProfile.uid]: myProfile,
      [otherProfile.uid]: otherProfile,
    },
    last_message: text.slice(0, 280),
    last_sender_uid: myProfile.uid,
    last_message_at: serverTimestamp(),
    [`unread_counts.${otherProfile.uid}`]: increment(1),
    [`unread_counts.${myProfile.uid}`]: 0,
    updated_at: serverTimestamp(),
  });

  await batch.commit();
}

export async function markDmThreadReadDoc(
  threadId: string,
  myUid: string
): Promise<void> {
  const { db, doc, serverTimestamp, updateDoc } = await loadFirestore();
  if (!db || !threadId || !myUid) return;
  try {
    await updateDoc(doc(db, "dm_threads", threadId), {
      [`unread_counts.${myUid}`]: 0,
      updated_at: serverTimestamp(),
    });
  } catch {
    // Ignore if thread was not created yet or transient offline state
  }
}
