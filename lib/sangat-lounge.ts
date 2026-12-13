"use client";

import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from "firebase/firestore";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { getFirebaseDb } from "@/lib/firebase/client-db";
import { compressUploadImage } from "@/lib/client-image-compress";
import type { SangatRole } from "@/lib/admin-command";

export const VICHAAR_CHANNELS = [
  {
    id: "open-thoughts",
    label: "open-thoughts",
    title: "Open Thoughts & Reflections",
    description:
      "Share everyday inspirations, questions for the Sangat, or creative projects in an open spirit.",
  },
  {
    id: "gurbani-vichaar",
    label: "gurbani-vichaar",
    title: "Gurbani Vichaar & Panktis",
    description:
      "Discuss Sri Guru Granth Sahib Ji Shabads, Gurbani grammar, and respectful interpretations.",
  },
  {
    id: "sikh-history",
    label: "sikh-history",
    title: "Sikh Itihaas & Primary Chronicles",
    description:
      "Explore Puratan manuscripts, Vaaran, Ghadar heritage, and lively historical scholarship.",
  },
  {
    id: "kirtan-raags",
    label: "kirtan-raags",
    title: "Kirtan, Tanti Saaj & 31 Raags",
    description:
      "Compare compositions, Rabab/Dilruba practice notes, Pehar timings, and Partaal rhythms.",
  },
  {
    id: "diaspora-talk",
    label: "diaspora-talk",
    title: "Global Sangat & Diaspora",
    description:
      "Connect across UK, Canada, Punjab, USA, Australia, and Europe—camps, Seva drives, and campus life.",
  },
] as const;

export type VichaarChannelId = (typeof VICHAAR_CHANNELS)[number]["id"];

export const VICHAAR_QUICK_REACTIONS = ["🙏", "💡", "❤️", "🔥"] as const;

export const MAX_LOUNGE_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_LOUNGE_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export type VichaarMediaType = "image" | "gif";

export interface VichaarRecord {
  id: string;
  channel: VichaarChannelId;
  parent_id: string | null;
  author_uid: string;
  author_name: string;
  author_handle: string;
  author_role: SangatRole;
  author_avatar_preset: string;
  author_avatar_url: string | null;
  body: string;
  media_url?: string | null;
  media_type?: VichaarMediaType | null;
  reactions: Record<string, string[]>;
  created_at: string;
  edited_at?: string | null;
  isStarterSeed?: boolean;
}

export function normalizeVichaarTimestamp(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (typeof value === "string") return value;
  if (value instanceof Timestamp) return value.toDate().toISOString();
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

export function docToVichaar(
  id: string,
  data: Record<string, unknown>
): VichaarRecord {
  const channelRaw = String(data.channel || "open-thoughts");
  const validChannel = VICHAAR_CHANNELS.some((c) => c.id === channelRaw)
    ? (channelRaw as VichaarChannelId)
    : "open-thoughts";

  const rawReactions = (data.reactions || {}) as Record<string, unknown>;
  const reactions: Record<string, string[]> = {};
  for (const [emoji, list] of Object.entries(rawReactions)) {
    if (Array.isArray(list)) {
      reactions[emoji] = list.map((x) => String(x || "").trim()).filter(Boolean);
    }
  }

  const roleRaw = String(data.author_role || "member");
  const validRole: SangatRole =
    roleRaw === "founder" ||
    roleRaw === "sevadar" ||
    roleRaw === "page_editor" ||
    roleRaw === "verified_organizer" ||
    roleRaw === "scholar" ||
    roleRaw === "member"
      ? roleRaw
      : "member";

  return {
    id: String(data.id || id),
    channel: validChannel,
    parent_id:
      typeof data.parent_id === "string" && data.parent_id.trim()
        ? data.parent_id.trim()
        : null,
    author_uid: String(data.author_uid || ""),
    author_name: String(data.author_name || "Sangat Member"),
    author_handle: String(data.author_handle || "sangat_member"),
    author_role: validRole,
    author_avatar_preset: String(data.author_avatar_preset || "khanda-crest"),
    author_avatar_url:
      typeof data.author_avatar_url === "string" && data.author_avatar_url.trim()
        ? data.author_avatar_url.trim()
        : null,
    body: String(data.body || ""),
    media_url:
      typeof data.media_url === "string" && data.media_url.trim()
        ? data.media_url.trim()
        : null,
    media_type:
      data.media_type === "gif"
        ? "gif"
        : data.media_type === "image"
          ? "image"
          : null,
    reactions,
    created_at: normalizeVichaarTimestamp(data.created_at),
    edited_at: data.edited_at ? normalizeVichaarTimestamp(data.edited_at) : null,
    isStarterSeed: false,
  };
}

export async function uploadLoungeImage(file: File): Promise<string> {
  if (!ALLOWED_LOUNGE_IMAGE_TYPES.has(file.type.toLowerCase())) {
    throw new Error("Please select a JPG, PNG, WebP, or GIF image.");
  }
  if (file.size > MAX_LOUNGE_IMAGE_BYTES) {
    throw new Error("Image must be 5 MB or smaller.");
  }
  const auth = getFirebaseAuth();
  const fbUser = auth?.currentUser;
  if (!fbUser) {
    throw new Error("Please sign in to upload an image.");
  }
  const preparedFile = await compressUploadImage(file, "lounge");
  const idToken = await fbUser.getIdToken();
  const formData = new FormData();
  formData.append("file", preparedFile);
  formData.append("folder", "lounge");
  formData.append("recordId", `vc-${fbUser.uid.slice(0, 8)}-${Date.now()}`);

  const res = await fetch("/api/upload-image", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
    body: formData,
  });

  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    url?: string;
    error?: string;
  } | null;

  if (!res.ok || !data?.ok || !data.url) {
    throw new Error(data?.error || "Image upload failed. Please try again.");
  }
  const uploadedUrl = String(data.url).trim();
  if (
    uploadedUrl.startsWith("data:") ||
    (!uploadedUrl.startsWith("https://") && !uploadedUrl.startsWith("/"))
  ) {
    throw new Error("Invalid image URL returned from upload service.");
  }
  return uploadedUrl;
}

export async function createVichaarDoc(params: {
  channel: VichaarChannelId;
  parentId: string | null;
  uid: string;
  authorName: string;
  authorHandle: string;
  authorRole: SangatRole;
  avatarPreset: string;
  avatarUrl: string | null;
  body: string;
  mediaUrl?: string | null;
  mediaType?: VichaarMediaType | null;
}): Promise<string> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firestore is not configured.");

  const trimmed = params.body.trim().slice(0, 2000);
  const rawMediaUrl = typeof params.mediaUrl === "string" ? params.mediaUrl.trim() : "";
  const validMediaUrl =
    rawMediaUrl &&
    !rawMediaUrl.startsWith("data:") &&
    rawMediaUrl.length <= 2500 &&
    (rawMediaUrl.startsWith("https://") || rawMediaUrl.startsWith("/"))
      ? rawMediaUrl
      : null;

  if (trimmed.length < 2 && !validMediaUrl) {
    throw new Error("Write a message or attach an image/GIF.");
  }

  const cleanAuthorName = (params.authorName || "").trim().slice(0, 100) || "Sangat Member";
  const cleanAuthorHandle =
    (params.authorHandle || "").replace(/^@+/, "").trim().slice(0, 50) ||
    "sangat_member";
  const cleanAvatarUrl =
    typeof params.avatarUrl === "string" &&
    !params.avatarUrl.startsWith("data:") &&
    params.avatarUrl.trim().length > 0 &&
    params.avatarUrl.trim().length <= 1000 &&
    (params.avatarUrl.trim().startsWith("https://") ||
      params.avatarUrl.trim().startsWith("/"))
      ? params.avatarUrl.trim()
      : null;

  const vichaarId = `vc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await setDoc(doc(db, "vichaars", vichaarId), {
    id: vichaarId,
    channel: params.channel,
    parent_id: params.parentId || null,
    author_uid: params.uid,
    author_name: cleanAuthorName,
    author_handle: cleanAuthorHandle,
    author_role: params.authorRole || "member",
    author_avatar_preset: (params.avatarPreset || "khanda-crest").slice(0, 60),
    author_avatar_url: cleanAvatarUrl,
    body: trimmed,
    media_url: validMediaUrl,
    media_type: validMediaUrl ? (params.mediaType === "gif" ? "gif" : "image") : null,
    reactions: {},
    created_at: serverTimestamp(),
  });

  return vichaarId;
}

export async function updateVichaarBodyDoc(
  vichaarId: string,
  body: string
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firestore is not configured.");
  const trimmed = body.trim().slice(0, 2000);
  if (trimmed.length < 2) {
    throw new Error("Message must be at least 2 characters.");
  }
  await updateDoc(doc(db, "vichaars", vichaarId), {
    body: trimmed,
    edited_at: serverTimestamp(),
  });
}

export async function deleteVichaarDoc(vichaarId: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firestore is not configured.");
  await deleteDoc(doc(db, "vichaars", vichaarId));
}

export async function toggleVichaarReactionDoc(
  vichaarId: string,
  emoji: string,
  uid: string,
  currentReactions: Record<string, string[]>
): Promise<Record<string, string[]>> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firestore is not configured.");

  const next: Record<string, string[]> = {};
  for (const [k, list] of Object.entries(currentReactions || {})) {
    if (Array.isArray(list) && list.length > 0) {
      next[k] = [...list];
    }
  }

  const currentList = next[emoji] || [];
  if (currentList.includes(uid)) {
    const filtered = currentList.filter((id) => id !== uid);
    if (filtered.length > 0) {
      next[emoji] = filtered;
    } else {
      delete next[emoji];
    }
  } else {
    next[emoji] = [...currentList, uid];
  }

  await updateDoc(doc(db, "vichaars", vichaarId), {
    reactions: next,
  });

  return next;
}

export const STARTER_VICHAAR_MESSAGES: Record<VichaarChannelId, VichaarRecord[]> = {
  "open-thoughts": [
    {
      id: "starter-vc-open-1",
      channel: "open-thoughts",
      parent_id: null,
      author_uid: "learnsikhi-commons",
      author_name: "LearnSikhi Lounge",
      author_handle: "sangat_commons",
      author_role: "founder",
      author_avatar_preset: "khanda-crest",
      author_avatar_url: null,
      body: "Welcome to #open-thoughts — an open Sangat space for honest reflections, respectful debate, questions on Sikhi, and daily inspiration. Share a thought or start a thread below!",
      reactions: { "🙏": ["seed-1"], "💡": ["seed-2"] },
      created_at: "2026-11-29T12:00:00.000Z",
      isStarterSeed: true,
    },
  ],
  "gurbani-vichaar": [
    {
      id: "starter-vc-gurbani-1",
      channel: "gurbani-vichaar",
      parent_id: null,
      author_uid: "learnsikhi-scholar",
      author_name: "Gurbani Vichaar Circle",
      author_handle: "gurbani_study",
      author_role: "scholar",
      author_avatar_preset: "sggs-pothi",
      author_avatar_url: null,
      body: "What Pankti from Sri Guru Granth Sahib Ji stayed with you this week, and how did Prof. Sahib Singh's Gurbani Viyakaran or Santheya deepen your understanding of it?",
      reactions: { "🙏": ["seed-1"], "❤️": ["seed-2"] },
      created_at: "2026-11-29T10:00:00.000Z",
      isStarterSeed: true,
    },
  ],
  "sikh-history": [
    {
      id: "starter-vc-history-1",
      channel: "sikh-history",
      parent_id: null,
      author_uid: "learnsikhi-itihaas",
      author_name: "Itihaas Research Desk",
      author_handle: "puratan_chronicles",
      author_role: "scholar",
      author_avatar_preset: "nishan-sahib",
      author_avatar_url: null,
      body: "When reading Bhai Gurdas Ji's Vaaran alongside later chronicles like Pracheen Panth Prakash, which historical episode deserves deeper open-access research on LearnSikhi?",
      reactions: { "💡": ["seed-1"], "🔥": ["seed-2"] },
      created_at: "2026-11-29T09:00:00.000Z",
      isStarterSeed: true,
    },
  ],
  "kirtan-raags": [
    {
      id: "starter-vc-kirtan-1",
      channel: "kirtan-raags",
      parent_id: null,
      author_uid: "learnsikhi-sangeet",
      author_name: "Gurmat Sangeet Guild",
      author_handle: "tanti_saaj",
      author_role: "verified_organizer",
      author_avatar_preset: "rabab-strings",
      author_avatar_url: null,
      body: "Anyone practicing Raag Asa or Raag Bhairao on Rabab, Dilruba, or Taus for Amrit Vela? Share bandishes, recordings, or learning tips here.",
      reactions: { "🙏": ["seed-1"], "🔥": ["seed-2"] },
      created_at: "2026-11-29T08:00:00.000Z",
      isStarterSeed: true,
    },
  ],
  "diaspora-talk": [
    {
      id: "starter-vc-diaspora-1",
      channel: "diaspora-talk",
      parent_id: null,
      author_uid: "learnsikhi-global",
      author_name: "Global Sangat Network",
      author_handle: "global_sangat",
      author_role: "sevadar",
      author_avatar_preset: "darbar-dome",
      author_avatar_url: null,
      body: "Drop your city and what your local Gurdwara, university Sikh society, or Youth Camp is organizing next!",
      reactions: { "🙏": ["seed-1"], "❤️": ["seed-2"] },
      created_at: "2026-11-29T07:00:00.000Z",
      isStarterSeed: true,
    },
  ],
};
