"use client";

import { useEffect, useState } from "react";
import type { Timestamp } from "firebase/firestore";
import { getFirebaseAuth } from "@/lib/firebase/client";
/** The database library is downloaded only when one of these functions actually runs (never at page load). */
const loadFirestore = () =>
  Promise.all([import("firebase/firestore"), import("@/lib/firebase/client-db")]).then(([fs, c]) => ({ ...fs, db: c.getFirebaseDb() }));
import { useAuth } from "@/components/auth-provider";
import { normalizeFlyerTimestamp } from "@/lib/admin-identity";
import { useVerifiedServerRole } from "@/lib/verified-role-client";

export const SANGAT_ROLES = [
  "founder",
  "sevadar",
  "page_editor",
  "verified_organizer",
  "scholar",
  "member",
] as const;

export type SangatRole = (typeof SANGAT_ROLES)[number];

export const ROLE_META: Record<
  SangatRole,
  { label: string; colorClass: string; description: string }
> = {
  founder: {
    label: "Founder",
    colorClass: "border-amber-400/60 bg-amber-400/15 text-amber-400",
    description: "Full platform stewardship & role control",
  },
  sevadar: {
    label: "Sevadar",
    colorClass: "border-emerald-400/50 bg-emerald-500/15 text-emerald-400",
    description: "Community moderation, reports & flyers",
  },
  page_editor: {
    label: "Page & Content Editor",
    colorClass: "border-cyan-400/50 bg-cyan-500/15 text-cyan-300",
    description: "Edit page cards, icons/logos, layouts & Samagam flyers",
  },
  verified_organizer: {
    label: "Flyer Uploader / Organizer",
    colorClass: "border-sky-400/50 bg-sky-500/15 text-sky-400",
    description: "Upload & manage verified Gurdwara Samagam flyers",
  },
  scholar: {
    label: "Scholar",
    colorClass: "border-purple-400/50 bg-purple-500/15 text-purple-300",
    description: "Gurbani, history & manuscript researcher",
  },
  member: {
    label: "Member",
    colorClass: "border-zinc-500/40 bg-zinc-500/10 text-zinc-400",
    description: "Standard Sangat community member",
  },
};

export type ReportTargetType = "sikhstacks" | "comment" | "samagam_flyer" | "vichaar";
export type ReportStatus = "pending" | "approved" | "hidden" | "warned" | "muted";

export interface ModerationReportRecord {
  id: string;
  target_type: ReportTargetType;
  target_id: string;
  target_title: string;
  content_excerpt: string;
  target_author_uid: string | null;
  target_author_name: string;
  reason: string;
  source: "user" | "ai";
  ai_category: string | null;
  status: ReportStatus;
  reporter_uid: string | null;
  reporter_name: string;
  created_at: string;
  resolved_at: string | null;
  resolved_by: string | null;
  resolution_note: string | null;
}

export type CardSurfaceStyle = "glass" | "solid" | "subtle-border";
export type FeaturedAccentId = "gold" | "indigo" | "emerald" | "saffron" | "crimson";
export type SiteDefaultThemeId =
  | "ivory"
  | "parchment"
  | "indigo"
  | "emerald"
  | "sapphire"
  | "obsidian";
export type SiteFontScaleId = "compact" | "standard" | "comfortable";
export type SitePageTransitionId = "fade" | "slide" | "none";
export type BackgroundEffectId =
  | "minimal"
  | "aurora"
  | "watermark"
  | "ambient_glow"
  | "pure_oled"
  | "off";
export type WatermarkPositionId = "center" | "top_right" | "bottom_right";
export type EffectIntensityId = "subtle" | "balanced" | "rich";
export type FontStyleId = "sans" | "serif";
export type GurmukhiFontId = "noto" | "classic";

export interface SiteAppearanceSettings {
  announcement_enabled: boolean;
  announcement_text: string;
  announcement_link: string;
  featured_accent: FeaturedAccentId;
  card_surface_style: CardSurfaceStyle;
  default_theme?: SiteDefaultThemeId;
  font_scale?: SiteFontScaleId;
  page_transition?: SitePageTransitionId;
  background_effect?: BackgroundEffectId;
  watermark_opacity?: number;
  watermark_scale?: number;
  watermark_position?: WatermarkPositionId;
  effect_intensity?: EffectIntensityId;
  ui_font?: FontStyleId;
  heading_font?: FontStyleId;
  reading_font?: FontStyleId;
  gurmukhi_font?: GurmukhiFontId;
  custom_bg_color?: string | null;
  custom_card_color?: string | null;
  custom_text_color?: string | null;
  version?: number;
  updated_at?: string;
  updated_by?: string;
}

export const DEFAULT_SITE_APPEARANCE: SiteAppearanceSettings = {
  announcement_enabled: false,
  announcement_text: "",
  announcement_link: "",
  featured_accent: "gold",
  card_surface_style: "glass",
  default_theme: "ivory",
  font_scale: "standard",
  page_transition: "fade",
  background_effect: "watermark",
  watermark_opacity: 0.12,
  watermark_scale: 1.0,
  watermark_position: "bottom_right",
  effect_intensity: "subtle",
  ui_font: "sans",
  heading_font: "serif",
  reading_font: "serif",
  gurmukhi_font: "noto",
  custom_bg_color: null,
  custom_card_color: null,
  custom_text_color: null,
  version: 0,
};

/**
 * Returns fresh Firebase Auth Bearer headers when signed in so authenticated
 * admin/editor API requests never fail due to __session cookie sync races.
 */
export async function getFreshAuthHeaders(): Promise<Record<string, string>> {
  try {
    const auth = getFirebaseAuth();
    const token = await auth?.currentUser?.getIdToken();
    if (token) {
      return { Authorization: `Bearer ${token}` };
    }
  } catch {
    // Fallback to HTTP-only cookie
  }
  return {};
}

export interface ManagedUserProfile {
  uid: string;
  display_name: string;
  handle: string;
  role: SangatRole;
  role_badge: string;
  avatar_preset: string;
  avatar_url: string | null;
  is_banned: boolean;
  muted_until: string | null;
  warnings_count: number;
  updated_at: string;
}

export function normalizeRole(raw: unknown): SangatRole {
  const val = String(raw || "").trim().toLowerCase();
  if (
    val === "founder" ||
    val === "sevadar" ||
    val === "page_editor" ||
    val === "verified_organizer" ||
    val === "scholar" ||
    val === "member"
  ) {
    return val;
  }
  return "member";
}

export interface CurrentUserRoleState {
  role: SangatRole;
  isAdmin: boolean;
  isModerator: boolean;
  isScholar: boolean;
  canReviewEditorial: boolean;
  isPageEditor: boolean;
  canLiveEdit: boolean;
  canManageFlyers: boolean;
  loaded: boolean;
}

interface RoleStoreState {
  uid: string | null;
  profileRole: SangatRole;
  loaded: boolean;
}

let roleStoreState: RoleStoreState = {
  uid: null,
  profileRole: "member",
  loaded: false,
};
let activeRoleUnsub: (() => void) | null = null;
const roleStoreListeners = new Set<(state: RoleStoreState) => void>();

function notifyRoleListeners() {
  for (const listener of roleStoreListeners) {
    listener(roleStoreState);
  }
}

function detachRoleListener() {
  if (activeRoleUnsub) {
    activeRoleUnsub();
    activeRoleUnsub = null;
  }
}

function attachSingletonRoleListener(uid: string | null, emailAdmin: boolean) {
  if (!uid) {
    detachRoleListener();
    if (
      roleStoreState.uid !== null ||
      roleStoreState.profileRole !== "member" ||
      !roleStoreState.loaded
    ) {
      roleStoreState = { uid: null, profileRole: "member", loaded: true };
      notifyRoleListeners();
    }
    return;
  }

  if (roleStoreState.uid !== uid) {
    detachRoleListener();
    roleStoreState = {
      uid,
      profileRole: emailAdmin ? "founder" : "member",
      loaded: false,
    };
    notifyRoleListeners();
  }

  if (activeRoleUnsub) return;

  // Reserve the slot at once so a second caller does not start another listener while the library loads.
  let stopped = false;
  activeRoleUnsub = () => {
    stopped = true;
  };
  void loadFirestore().then(({ db, doc, onSnapshot }) => {
  if (stopped) return;
  if (!db) {
    roleStoreState = {
      uid,
      profileRole: emailAdmin ? "founder" : "member",
      loaded: true,
    };
    notifyRoleListeners();
    return;
  }

  activeRoleUnsub = onSnapshot(
    doc(db, "profiles", uid),
    (snap) => {
      const nextRole = snap.exists()
        ? normalizeRole((snap.data() as Record<string, unknown>).role)
        : "member";
      if (
        roleStoreState.uid === uid &&
        roleStoreState.profileRole === nextRole &&
        roleStoreState.loaded
      ) {
        return;
      }
      roleStoreState = { uid, profileRole: nextRole, loaded: true };
      notifyRoleListeners();
    },
    () => {
      if (
        roleStoreState.uid === uid &&
        roleStoreState.profileRole === "member" &&
        roleStoreState.loaded
      ) {
        return;
      }
      roleStoreState = { uid, profileRole: "member", loaded: true };
      notifyRoleListeners();
    }
  );
  });
}

export function useCurrentUserRole(): CurrentUserRoleState {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  // Founder status comes only from the server (verified sign-in), never from an email list in the browser.
  const serverRole = useVerifiedServerRole(uid);
  const emailAdmin = Boolean(user && serverRole.isFounder);

  const [storeSnap, setStoreSnap] = useState<RoleStoreState>(() => {
    if (!uid) {
      return { uid: null, profileRole: "member", loaded: true };
    }
    if (roleStoreState.uid === uid) {
      return roleStoreState;
    }
    return {
      uid,
      profileRole: emailAdmin ? "founder" : "member",
      loaded: false,
    };
  });

  useEffect(() => {
    const listener = (nextState: RoleStoreState) => {
      setStoreSnap((prev) =>
        prev.uid === nextState.uid &&
        prev.profileRole === nextState.profileRole &&
        prev.loaded === nextState.loaded
          ? prev
          : nextState
      );
    };
    roleStoreListeners.add(listener);
    attachSingletonRoleListener(uid, emailAdmin);

    if (roleStoreState.uid === uid) {
      listener(roleStoreState);
    }

    return () => {
      roleStoreListeners.delete(listener);
      if (roleStoreListeners.size === 0) {
        detachRoleListener();
      }
    };
  }, [uid, emailAdmin]);

  if (!user) {
    return {
      role: "member",
      isAdmin: false,
      isModerator: false,
      isScholar: false,
      canReviewEditorial: false,
      isPageEditor: false,
      canLiveEdit: false,
      canManageFlyers: false,
      loaded: true,
    };
  }

  const verifiedFounder = serverRole.isFounder;
  const resolvedRole: SangatRole = verifiedFounder
    ? "founder"
    : storeSnap.profileRole;
  // Never grant Founder privileges from client-editable data: the server decides.
  const isAdmin = verifiedFounder;
  const isModerator = isAdmin || resolvedRole === "sevadar";
  const isScholar = !isAdmin && resolvedRole === "scholar";
  const canReviewEditorial = isModerator || isScholar;
  const isPageEditor = !isAdmin && resolvedRole === "page_editor";
  const canLiveEdit = isAdmin || isPageEditor;
  const canManageFlyers =
    isModerator ||
    isPageEditor ||
    resolvedRole === "verified_organizer";

  return {
    role: resolvedRole,
    isAdmin,
    isModerator,
    isScholar,
    canReviewEditorial,
    isPageEditor,
    canLiveEdit,
    canManageFlyers,
    loaded: storeSnap.loaded && serverRole.loaded,
  };
}

export function normalizeNullableIso(val: unknown): string | null {
  if (!val) return null;
  if ((val !== null && typeof val === "object" && typeof (val as { toDate?: unknown }).toDate === "function")) return (val as { toDate: () => Date }).toDate().toISOString();
  if (typeof val === "string") return val;
  if (
    typeof val === "object" &&
    val !== null &&
    "toDate" in val &&
    typeof (val as { toDate: () => Date }).toDate === "function"
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return null;
}

export function isCurrentlyMuted(mutedUntilIso: string | null): boolean {
  if (!mutedUntilIso) return false;
  const ts = Date.parse(mutedUntilIso);
  return Number.isFinite(ts) && ts > Date.now();
}

export async function submitModerationReport(input: {
  targetType: ReportTargetType;
  targetId: string;
  targetTitle: string;
  contentExcerpt: string;
  targetAuthorUid?: string | null;
  targetAuthorName?: string;
  reason: string;
  reporterUid: string;
  reporterName: string;
}): Promise<string> {
  const { db, doc, serverTimestamp, setDoc } = await loadFirestore();
  if (!db) throw new Error("Firebase is not configured.");

  const reportId = `rep_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;

  await setDoc(doc(db, "moderation_reports", reportId), {
    id: reportId,
    target_type: input.targetType,
    target_id: input.targetId.slice(0, 140),
    target_title: input.targetTitle.trim().slice(0, 200) || "Untitled content",
    content_excerpt: input.contentExcerpt.trim().slice(0, 600),
    target_author_uid: input.targetAuthorUid || null,
    target_author_name: (input.targetAuthorName || "Sangat Member").slice(0, 100),
    reason: input.reason.trim().slice(0, 400),
    source: "user",
    ai_category: null,
    status: "pending",
    reporter_uid: input.reporterUid,
    reporter_name: input.reporterName.trim().slice(0, 100) || "Sangat Member",
    created_at: serverTimestamp(),
  });

  return reportId;
}

export async function checkContentWithAiModeration(input: {
  text: string;
  title?: string;
  targetType: ReportTargetType;
  targetId?: string;
  authorUid?: string | null;
  authorName?: string;
  autoQueue?: boolean;
}): Promise<{
  flagged: boolean;
  category: string;
  reason: string;
}> {
  try {
    const auth = getFirebaseAuth();
    const idToken = await auth?.currentUser?.getIdToken().catch(() => null);
    if (!idToken) {
      return { flagged: false, category: "safe", reason: "" };
    }
    const res = await fetch("/api/moderate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(input),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      flagged?: boolean;
      category?: string;
      reason?: string;
    } | null;
    if (res.ok && data?.ok) {
      return {
        flagged: Boolean(data.flagged),
        category: data.category || "safe",
        reason: data.reason || "",
      };
    }
  } catch {
    // Non-blocking fallback
  }
  return { flagged: false, category: "safe", reason: "" };
}

export async function fetchManagedUsers(): Promise<ManagedUserProfile[]> {
  const { db, collection, getDocs, limit, query } = await loadFirestore();
  if (!db) return [];

  const q = query(collection(db, "profiles"), limit(100));
  const snap = await getDocs(q);
  const users: ManagedUserProfile[] = [];
  snap.forEach((docSnap) => {
    const data = docSnap.data() as Record<string, unknown>;
    const nested =
      data.sangat_profile && typeof data.sangat_profile === "object"
        ? (data.sangat_profile as Record<string, unknown>)
        : {};
    const displayName = String(
      nested.display_name || data.display_name || data.username || "Sangat Member"
    );
    const handle = String(
      nested.handle || data.username || docSnap.id.slice(0, 10)
    );
    const avatarUrl =
      typeof data.avatar_url === "string" && data.avatar_url.trim()
        ? data.avatar_url.trim()
        : typeof nested.custom_avatar_data_url === "string" &&
            nested.custom_avatar_data_url.trim()
          ? nested.custom_avatar_data_url.trim()
          : null;

    users.push({
      uid: docSnap.id,
      display_name: displayName,
      handle,
      role: normalizeRole(data.role),
      role_badge: String(nested.role_badge || "Sangat Member"),
      avatar_preset: String(nested.avatar_preset || "khanda-crest"),
      avatar_url: avatarUrl,
      is_banned: Boolean(data.is_banned),
      muted_until: normalizeNullableIso(data.muted_until),
      warnings_count: Number(data.warnings_count || 0),
      updated_at: normalizeFlyerTimestamp(data.updated_at),
    });
  });

  return users.sort((a, b) => a.display_name.localeCompare(b.display_name));
}

export async function fetchModerationReports(): Promise<ModerationReportRecord[]> {
  const { db, collection, getDocs, limit, orderBy, query } = await loadFirestore();
  if (!db) return [];

  const q = query(
    collection(db, "moderation_reports"),
    orderBy("created_at", "desc"),
    limit(100)
  );
  const snap = await getDocs(q);
  const reports: ModerationReportRecord[] = [];
  snap.forEach((docSnap) => {
    const d = docSnap.data() as Record<string, unknown>;
    reports.push({
      id: String(d.id || docSnap.id),
      target_type: (d.target_type as ReportTargetType) || "sikhstacks",
      target_id: String(d.target_id || ""),
      target_title: String(d.target_title || "Reported Content"),
      content_excerpt: String(d.content_excerpt || ""),
      target_author_uid:
        typeof d.target_author_uid === "string" ? d.target_author_uid : null,
      target_author_name: String(d.target_author_name || "Sangat Member"),
      reason: String(d.reason || ""),
      source: d.source === "ai" ? "ai" : "user",
      ai_category: typeof d.ai_category === "string" ? d.ai_category : null,
      status: (d.status as ReportStatus) || "pending",
      reporter_uid: typeof d.reporter_uid === "string" ? d.reporter_uid : null,
      reporter_name: String(d.reporter_name || "System"),
      created_at: normalizeFlyerTimestamp(d.created_at),
      resolved_at: normalizeNullableIso(d.resolved_at),
      resolved_by: typeof d.resolved_by === "string" ? d.resolved_by : null,
      resolution_note:
        typeof d.resolution_note === "string" ? d.resolution_note : null,
    });
  });

  return reports;
}

export async function updateUserRoleOrSanction(
  uid: string,
  patch: {
    role?: SangatRole;
    is_banned?: boolean;
    muted_until?: Timestamp | null;
    warnings_count?: number;
  }
): Promise<void> {
  const { db, doc, serverTimestamp, updateDoc } = await loadFirestore();
  if (!db) throw new Error("Firebase is not configured.");
  await updateDoc(doc(db, "profiles", uid), {
    ...patch,
    updated_at: serverTimestamp(),
  });
}

export async function updateModerationReportStatus(
  reportId: string,
  status: ReportStatus,
  resolvedBy: string,
  resolutionNote: string
): Promise<void> {
  const { db, doc, serverTimestamp, updateDoc } = await loadFirestore();
  if (!db) throw new Error("Firebase is not configured.");
  await updateDoc(doc(db, "moderation_reports", reportId), {
    status,
    resolved_by: resolvedBy,
    resolution_note: resolutionNote,
    resolved_at: serverTimestamp(),
  });
}

export interface SaveAppearanceResult {
  ok: boolean;
  verified?: boolean;
  conflict?: boolean;
  settings?: SiteAppearanceSettings;
  latestSettings?: SiteAppearanceSettings;
  error?: string;
}

/**
 * Persists site appearance via the authenticated Founder-only server API
 * (`POST /api/admin/appearance`) with optimistic concurrency control (`expectedVersion`)
 * and Firestore read-back verification. Broadcasts updates across all open tabs.
 */
export async function saveSiteAppearanceSettings(
  settings: SiteAppearanceSettings,
  _updatedBy: string
): Promise<SaveAppearanceResult> {
  const authHeaders = await getFreshAuthHeaders();
  const res = await fetch("/api/admin/appearance", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders,
    },
    body: JSON.stringify({
      ...settings,
      expectedVersion:
        typeof settings.version === "number" ? settings.version : undefined,
    }),
  });

  const data = (await res.json().catch(() => null)) as SaveAppearanceResult | null;
  if (res.status === 409 && data?.conflict) {
    return {
      ok: false,
      conflict: true,
      latestSettings: data.latestSettings,
      error:
        data.error ||
        "Another administrator updated appearance settings while you were editing. Loaded the latest saved settings.",
    };
  }

  if (!res.ok || !data?.ok || !data.settings) {
    return {
      ok: false,
      error:
        data?.error ||
        `Failed to save appearance settings to Firebase (HTTP ${res.status}).`,
    };
  }

  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(
        "learnsikhi_site_appearance_v1",
        JSON.stringify({ ts: Date.now(), data: data.settings })
      );
      window.localStorage.setItem(
        "learnsikhi_site_appearance_sync_v1",
        JSON.stringify({ ts: Date.now(), data: data.settings })
      );
    } catch {
      // ignore storage quota errors
    }
    window.dispatchEvent(
      new CustomEvent("learnsikhi-appearance-updated", { detail: data.settings })
    );
    try {
      if (typeof BroadcastChannel !== "undefined") {
        const ch = new BroadcastChannel("learnsikhi-site-sync");
        ch.postMessage({ type: "appearance-updated", settings: data.settings });
        ch.close();
      }
    } catch {
      // ignore unsupported BroadcastChannel
    }
  }

  return {
    ok: true,
    verified: Boolean(data.verified),
    settings: data.settings,
  };
}

export interface ModerationLogRecord {
  id: string;
  action: string;
  target_type: string;
  target_id: string;
  reason: string;
  moderator_uid: string;
  moderator_name: string;
  moderator_role: SangatRole;
  reversible: boolean;
  created_at: string;
}

export async function appendModerationLog(entry: {
  action: string;
  target_type: string;
  target_id: string;
  reason: string;
  moderator_uid: string;
  moderator_name: string;
  moderator_role: SangatRole;
  reversible?: boolean;
}): Promise<void> {
  const { db, doc, serverTimestamp, setDoc } = await loadFirestore();
  if (!db) return;
  try {
    const id = `log_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 8)}`;
    await setDoc(doc(db, "moderation_logs", id), {
      id,
      action: entry.action.slice(0, 80),
      target_type: entry.target_type.slice(0, 60),
      target_id: entry.target_id.slice(0, 160),
      reason: entry.reason.slice(0, 500),
      moderator_uid: entry.moderator_uid.slice(0, 128),
      moderator_name: entry.moderator_name.slice(0, 100),
      moderator_role: entry.moderator_role,
      reversible: entry.reversible !== false,
      created_at: serverTimestamp(),
    });
  } catch {
    // Non-fatal client audit log failure
  }
}

export async function fetchModerationLogs(maxItems = 80): Promise<ModerationLogRecord[]> {
  const { db, collection, getDocs, limit, orderBy, query } = await loadFirestore();
  if (!db) return [];
  const snap = await getDocs(
    query(
      collection(db, "moderation_logs"),
      orderBy("created_at", "desc"),
      limit(Math.min(150, Math.max(1, maxItems)))
    )
  );
  const logs: ModerationLogRecord[] = [];
  snap.forEach((docSnap) => {
    const d = (docSnap.data() || {}) as Record<string, unknown>;
    logs.push({
      id: String(d.id || docSnap.id),
      action: String(d.action || ""),
      target_type: String(d.target_type || ""),
      target_id: String(d.target_id || ""),
      reason: String(d.reason || ""),
      moderator_uid: String(d.moderator_uid || ""),
      moderator_name: String(d.moderator_name || "Moderator"),
      moderator_role: normalizeRole(d.moderator_role),
      reversible: d.reversible !== false,
      created_at: normalizeFlyerTimestamp(d.created_at),
    });
  });
  return logs;
}
