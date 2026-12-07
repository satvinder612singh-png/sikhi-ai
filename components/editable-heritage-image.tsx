"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { onAuthStateChanged } from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { SlidePresentationCanvas } from "@/components/inline-cms-editor";
import { getFreshAuthHeaders, useCurrentUserRole } from "@/lib/admin-command";

export const APPROVED_HERITAGE_IMAGES: {
  label: string;
  src: string;
  attribution: string;
}[] = [
  {
    label: "Sri Harmandir Sahib — Golden Reflection",
    src: "/images/harmandir-hero.jpg",
    attribution: "Learn Sikhi Heritage Archive (Public Domain / Seva)",
  },
  {
    label: "Puratan Darbar Sanctuary",
    src: "/images/puratan-darbar.jpg",
    attribution: "Learn Sikhi Heritage Archive",
  },
  {
    label: "Sri Guru Granth Sahib Ji Prakash",
    src: "/images/sggs-prakash.jpg",
    attribution: "Learn Sikhi Heritage Archive",
  },
];

export type FrameOrientation =
  | "natural"
  | "auto"
  | "landscape"
  | "portrait"
  | "square";
export type FrameFitMode = "contain-museum" | "cover";

export interface HeritageFrameSettings {
  src: string;
  orientation: FrameOrientation;
  fitMode: FrameFitMode;
  posX: number;
  posY: number;
  zoom: number;
  hidden: boolean;
  altText?: string;
  attribution?: string;
  licensing?: string;
  previousSrc?: string;
}

export interface EditableHeritageImageProps {
  imageKey: string;
  legacyKeys?: string[];
  defaultSrc: string;
  alt: string;
  defaultOrientation?: FrameOrientation;
  defaultFit?: FrameFitMode;
  aspectClassName?: string;
  className?: string;
  allowUserEdit?: boolean;
  fallbackNode?: React.ReactNode;
  onImageChange?: (newSrc: string) => void;
}

export type CmsFontScale = "sm" | "md" | "lg" | "xl";
export type CmsFontFamily =
  | "serif-heritage"
  | "sans-modern"
  | "manuscript"
  | "mono-clean";

export type CmsCardWidthMode = "1/3" | "1/2" | "2/3" | "full";
export type CmsCardAlignMode = "left" | "center";
export type CmsCardSpacingMode = "compact" | "normal" | "relaxed";

export interface CmsTopicEdit {
  title?: string;
  gurmukhi?: string;
  subtitle?: string;
  description?: string;
  badge?: string;
  source?: string;
  textColor?: string;
  bgColor?: string;
  borderColor?: string;
  fontScale?: CmsFontScale;
  fontFamily?: CmsFontFamily;
  widthMode?: CmsCardWidthMode;
  textAlign?: CmsCardAlignMode;
  spacingMode?: CmsCardSpacingMode;
}

export interface CmsCustomTopic {
  id: string;
  title: string;
  gurmukhi?: string;
  subtitle?: string;
  description: string;
  badge?: string;
  source?: string;
  imageKey?: string;
  textColor?: string;
  bgColor?: string;
  borderColor?: string;
  fontScale?: CmsFontScale;
  createdAt: string;
}

export type CmsPageTransition =
  | "fade"
  | "slide-up"
  | "scale-zoom"
  | "blur-reveal"
  | "none";

export interface CmsLayoutConfig {
  feedLayout?: "grid-3" | "grid-2" | "editorial";
  heroHeight?: "compact" | "standard" | "cinema";
  accentStyle?: "classic-gold" | "minimal" | "museum-frame";
  fontFamily?: CmsFontFamily;
  headingScale?: CmsFontScale;
  bodyScale?: CmsFontScale;
  gurmukhiScale?: CmsFontScale;
  pageBgColor?: string;
  cardBgColor?: string;
  headingTextColor?: string;
  bodyTextColor?: string;
  accentColor?: string;
  defaultSiteTheme?: string;
  pageTransition?: CmsPageTransition;
}

export interface CmsSecurityConfig {
  requireEmailVerification?: boolean;
  requireSignInForSubmissions?: boolean;
  requireAdminApproval?: boolean;
  allowGuestKirtanPlay?: boolean;
  readOnlyMaintenanceMode?: boolean;
  hideSubmitterIdentity?: boolean;
}

export interface CmsKirtanTrack {
  id: string;
  title: string;
  gurmukhi?: string;
  ragi: string;
  raag?: string;
  pehar?: string;
  sourceUrl: string;
  duration?: string;
  imageUrl?: string;
  imageKey?: string;
  createdAt: string;
}

export interface CmsSiteState {
  frames: Record<string, HeritageFrameSettings>;
  customPosts?: { links?: unknown[]; blogs?: unknown[]; pins?: unknown[] };
  kirtanTracks?: CmsKirtanTrack[];
  deletedIds: string[];
  heroBannerUrl: string | null;
  sectionOrder: Record<string, string[]>;
  pinnedIds: string[];
  archivedIds: string[];
  topicEdits: Record<string, CmsTopicEdit>;
  customTopics: Record<string, CmsCustomTopic[]>;
  layoutConfig: CmsLayoutConfig;
  securityConfig?: CmsSecurityConfig;
  sectionLayoutMap?: Record<string, unknown>;
  storageMode?: string;
  updatedAt?: string;
}

export const EMPTY_CMS_STATE: CmsSiteState = {
  frames: {},
  deletedIds: [],
  heroBannerUrl: null,
  sectionOrder: {},
  pinnedIds: [],
  archivedIds: [],
  topicEdits: {},
  customTopics: {},
  layoutConfig: {
    feedLayout: "grid-3",
    heroHeight: "standard",
    accentStyle: "classic-gold",
    fontFamily: "serif-heritage",
    headingScale: "md",
    bodyScale: "md",
    gurmukhiScale: "md",
    pageTransition: "fade",
  },
  securityConfig: {
    requireEmailVerification: false,
    requireSignInForSubmissions: false,
    requireAdminApproval: true,
    allowGuestKirtanPlay: true,
    readOnlyMaintenanceMode: false,
    hideSubmitterIdentity: false,
  },
};

export const CMS_CACHE_KEY = "learnsikhi_cms_cache_v1";
const CMS_UPDATED_EVENT = "learnsikhi-cms-updated";

function sanitizeHex(val: unknown): string | undefined {
  if (typeof val === "string" && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
    return val.trim();
  }
  return undefined;
}

function sanitizeLayoutColors(cfg?: CmsLayoutConfig): CmsLayoutConfig {
  const next: CmsLayoutConfig = { ...EMPTY_CMS_STATE.layoutConfig, ...(cfg || {}) };
  next.pageBgColor = sanitizeHex(next.pageBgColor);
  next.cardBgColor = sanitizeHex(next.cardBgColor);
  next.headingTextColor = sanitizeHex(next.headingTextColor);
  next.bodyTextColor = sanitizeHex(next.bodyTextColor);
  next.accentColor = sanitizeHex(next.accentColor);
  return next;
}

export function readCmsCache(): CmsSiteState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(CMS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CmsSiteState>;
    if (!parsed || typeof parsed !== "object") return null;
    return {
      ...EMPTY_CMS_STATE,
      ...parsed,
      layoutConfig: sanitizeLayoutColors(parsed.layoutConfig),
      securityConfig: { ...EMPTY_CMS_STATE.securityConfig, ...(parsed.securityConfig || {}) },
      sectionLayoutMap: parsed.sectionLayoutMap || {},
      sectionOrder: parsed.sectionOrder || {},
      pinnedIds: Array.isArray(parsed.pinnedIds) ? parsed.pinnedIds : [],
      archivedIds: Array.isArray(parsed.archivedIds) ? parsed.archivedIds : [],
      deletedIds: Array.isArray(parsed.deletedIds) ? parsed.deletedIds : [],
      topicEdits: parsed.topicEdits || {},
      customTopics: parsed.customTopics || {},
      frames: parsed.frames || {},
    };
  } catch {
    return null;
  }
}

export function writeCmsCache(data: Partial<CmsSiteState>): CmsSiteState {
  const prev = readCmsCache() || EMPTY_CMS_STATE;
  const mergedTopicEdits =
    data.topicEdits && typeof data.topicEdits === "object"
      ? Object.entries(data.topicEdits).reduce<Record<string, CmsTopicEdit>>(
          (acc, [k, v]) => {
            const cleanEdit = { ...(acc[k] || {}), ...(v || {}) };
            delete cleanEdit.bgColor;
            delete cleanEdit.textColor;
            acc[k] = cleanEdit;
            return acc;
          },
          { ...(prev.topicEdits || {}) }
        )
      : prev.topicEdits;

  const mergedSectionLayoutMap =
    data.sectionLayoutMap && typeof data.sectionLayoutMap === "object"
      ? Object.entries(data.sectionLayoutMap).reduce<Record<string, unknown>>(
          (acc, [k, v]) => {
            const existingVal =
              acc[k] && typeof acc[k] === "object"
                ? (acc[k] as Record<string, unknown>)
                : {};
            const nextVal =
              v && typeof v === "object" ? (v as Record<string, unknown>) : {};
            acc[k] = { ...existingVal, ...nextVal };
            return acc;
          },
          { ...(prev.sectionLayoutMap || {}) }
        )
      : prev.sectionLayoutMap;

  const merged: CmsSiteState = {
    ...prev,
    ...data,
    layoutConfig: sanitizeLayoutColors({ ...prev.layoutConfig, ...(data.layoutConfig || {}) }),
    securityConfig: { ...prev.securityConfig, ...(data.securityConfig || {}) },
    sectionLayoutMap: mergedSectionLayoutMap,
    sectionOrder: data.sectionOrder
      ? { ...(prev.sectionOrder || {}), ...data.sectionOrder }
      : prev.sectionOrder,
    pinnedIds: Array.isArray(data.pinnedIds) ? data.pinnedIds : prev.pinnedIds,
    archivedIds: Array.isArray(data.archivedIds) ? data.archivedIds : prev.archivedIds,
    deletedIds: Array.isArray(data.deletedIds) ? data.deletedIds : prev.deletedIds,
    kirtanTracks: Array.isArray(data.kirtanTracks) ? data.kirtanTracks : prev.kirtanTracks,
    topicEdits: mergedTopicEdits,
    customTopics: data.customTopics
      ? { ...(prev.customTopics || {}), ...data.customTopics }
      : prev.customTopics,
    frames: data.frames ?? prev.frames,
  };
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(CMS_CACHE_KEY, JSON.stringify(merged));
    } catch {
      // ignore storage quota errors
    }
    try {
      window.dispatchEvent(new Event(CMS_UPDATED_EVENT));
    } catch {
      // ignore
    }
  }
  return merged;
}

export function useCmsSiteState(): CmsSiteState {
  const [cms, setCms] = useState<CmsSiteState>(EMPTY_CMS_STATE);

  useEffect(() => {
    let active = true;
    const cached = readCmsCache();
    if (cached) setCms(cached);

    const onUpdated = () => {
      if (!active) return;
      const fresh = readCmsCache();
      if (fresh) setCms(fresh);
    };
    window.addEventListener(CMS_UPDATED_EVENT, onUpdated);

    void syncRemoteFramesOnce().then(() => {
      if (!active) return;
      const fresh = readCmsCache();
      if (fresh) setCms(fresh);
    });

    return () => {
      active = false;
      window.removeEventListener(CMS_UPDATED_EVENT, onUpdated);
    };
  }, []);

  return cms;
}

const LIVE_EDIT_MODE_KEY = "learnsikhi_live_edit_mode_v1";
const LIVE_EDIT_MODE_EVENT = "learnsikhi-edit-mode-change";

export function useAdminEditMode(): [boolean, (next: boolean) => void] {
  const [liveEditMode, setLiveEditModeState] = useState(false);

  useEffect(() => {
    const sync = () => {
      try {
        const nextVal =
          window.localStorage.getItem(LIVE_EDIT_MODE_KEY) === "true";
        setLiveEditModeState((prev) => (prev === nextVal ? prev : nextVal));
      } catch {
        setLiveEditModeState((prev) => (prev ? false : prev));
      }
    };
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(LIVE_EDIT_MODE_EVENT, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(LIVE_EDIT_MODE_EVENT, sync);
    };
  }, []);

  const setLiveEditMode = useCallback((next: boolean) => {
    setLiveEditModeState((prev) => (prev === next ? prev : next));
    if (typeof window === "undefined") return;
    let changed = false;
    try {
      const currentStored =
        window.localStorage.getItem(LIVE_EDIT_MODE_KEY) === "true";
      if (currentStored !== next) {
        changed = true;
        if (next) {
          window.localStorage.setItem(LIVE_EDIT_MODE_KEY, "true");
        } else {
          window.localStorage.removeItem(LIVE_EDIT_MODE_KEY);
        }
      }
    } catch {
      // ignore storage errors
    }
    if (changed) {
      try {
        window.dispatchEvent(new Event(LIVE_EDIT_MODE_EVENT));
      } catch {
        // ignore
      }
    }
  }, []);

  return [liveEditMode, setLiveEditMode];
}

export function getPageTransitionClass(transition?: string): string {
  switch (transition) {
    case "slide-up":
      return "transition-all duration-300 ease-out animate-fade-in-up";
    case "scale-zoom":
      return "transition-all duration-300 ease-out scale-100 opacity-100";
    case "blur-reveal":
      return "transition-all duration-300 ease-out opacity-100 blur-0";
    case "none":
      return "";
    case "fade":
    default:
      return "transition-opacity duration-300 ease-out opacity-100";
  }
}

export const CMS_SAVE_STATUS_EVENT = "learnsikhi-cms-save-status";

function emitCmsSaveStatus(
  state: "saving" | "saved" | "failed",
  error?: string
) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(CMS_SAVE_STATUS_EVENT, { detail: { state, error } })
  );
}

export async function pushAdminCmsPatch(
  patch: Partial<CmsSiteState>
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const previousSnapshot = readCmsCache() || EMPTY_CMS_STATE;
  const expectedVersion =
    typeof (previousSnapshot as unknown as Record<string, unknown>).version ===
    "number"
      ? ((previousSnapshot as unknown as Record<string, unknown>)
          .version as number)
      : undefined;

  writeCmsCache(patch);
  emitCmsSaveStatus("saving");
  try {
    let token = await getVerifiedAdminToken();
    if (!token) {
      try {
        const auth = getFirebaseAuth();
        token = (await auth?.currentUser?.getIdToken()) || null;
      } catch {
        token = null;
      }
    }
    const xToken =
      window.localStorage.getItem(ADMIN_VERIFIED_TOKEN_KEY) || "";
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (xToken) headers["x-admin-token"] = xToken;

    const res = await fetch("/api/site-frames", {
      method: "POST",
      credentials: "include",
      headers,
      body: JSON.stringify({
        ...patch,
        ...(typeof expectedVersion === "number" ? { expectedVersion } : {}),
      }),
      cache: "no-store",
    });
    const data = await res.json().catch(() => null);
    if (
      res.ok &&
      data &&
      typeof data === "object" &&
      data.ok === true &&
      data.storageMode === "firestore"
    ) {
      writeCmsCache(data as Partial<CmsSiteState>);
      emitCmsSaveStatus("saved");
      try {
        if (typeof BroadcastChannel !== "undefined") {
          const ch = new BroadcastChannel("learnsikhi-site-sync");
          ch.postMessage({ type: "cms-updated", data });
          ch.close();
        }
      } catch {
        // ignore
      }
      return true;
    }

    // Roll back optimistic cache to last confirmed Firebase state (or latestState on 409)
    if (res.status === 409 && data?.latestState) {
      writeCmsCache(data.latestState as Partial<CmsSiteState>);
    } else {
      writeCmsCache(previousSnapshot);
    }
    const errMsg =
      (data && typeof data.error === "string" && data.error) ||
      `Save failed (HTTP ${res.status}). Restored previous confirmed settings.`;
    emitCmsSaveStatus("failed", errMsg);
    return false;
  } catch (err) {
    writeCmsCache(previousSnapshot);
    emitCmsSaveStatus(
      "failed",
      err instanceof Error ? err.message : "Network error while saving to Firebase."
    );
    return false;
  }
}

export function resolveCmsFontFamily(fontFamily?: CmsFontFamily): string | undefined {
  switch (fontFamily) {
    case "serif-heritage":
      return 'Georgia, "Times New Roman", serif';
    case "sans-modern":
      return "system-ui, -apple-system, BlinkMacSystemFont, sans-serif";
    case "manuscript":
      return '"Palatino Linotype", "Book Antiqua", Palatino, serif';
    case "mono-clean":
      return 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    default:
      return undefined;
  }
}

export function resolveCmsHeadingClass(scale?: CmsFontScale): string {
  switch (scale) {
    case "sm":
      return "text-sm sm:text-base";
    case "lg":
      return "text-lg sm:text-xl";
    case "xl":
      return "text-xl sm:text-2xl";
    default:
      return "text-base sm:text-lg";
  }
}

export function resolveCmsBodyClass(scale?: CmsFontScale): string {
  switch (scale) {
    case "sm":
      return "text-xs";
    case "lg":
      return "text-base";
    case "xl":
      return "text-base sm:text-lg";
    default:
      return "text-sm";
  }
}

export function resolveCmsGurmukhiClass(scale?: CmsFontScale): string {
  switch (scale) {
    case "sm":
      return "text-xs sm:text-sm";
    case "lg":
      return "text-base sm:text-lg";
    case "xl":
      return "text-lg sm:text-xl";
    default:
      return "text-sm sm:text-base";
  }
}

export function resolveCmsGridClass(feedLayout?: CmsLayoutConfig["feedLayout"]): string {
  if (feedLayout === "editorial") {
    return "grid grid-cols-1 md:grid-cols-6 max-w-4xl mx-auto gap-5 items-start";
  }
  return "grid grid-cols-1 md:grid-cols-6 gap-6 items-start";
}

export function resolveCmsCardLayoutClass(
  edit?: Pick<CmsTopicEdit, "widthMode" | "textAlign" | "spacingMode">,
  defaultGrid?: CmsLayoutConfig["feedLayout"]
): string {
  let widthCls: string;
  switch (edit?.widthMode) {
    case "full":
      widthCls = "md:col-span-6 w-full";
      break;
    case "2/3":
      widthCls = "md:col-span-6 lg:col-span-4";
      break;
    case "1/2":
      widthCls = "md:col-span-3";
      break;
    case "1/3":
      widthCls = "md:col-span-3 lg:col-span-2";
      break;
    default:
      widthCls =
        defaultGrid === "editorial"
          ? "md:col-span-6 w-full"
          : defaultGrid === "grid-2"
            ? "md:col-span-3"
            : "md:col-span-3 lg:col-span-2";
      break;
  }

  const alignCls =
    edit?.textAlign === "center"
      ? "text-center items-center"
      : edit?.textAlign === "left"
        ? "text-left"
        : "";

  const spacingCls =
    edit?.spacingMode === "relaxed"
      ? "my-3 sm:py-8"
      : edit?.spacingMode === "compact"
        ? "my-0"
        : "";

  return [widthCls, alignCls, spacingCls].filter(Boolean).join(" ");
}

export function applyCmsOrder<T>(
  items: T[],
  getId: (item: T) => string,
  pageKey: string,
  cms: CmsSiteState
): T[] {
  const archived = new Set(cms.archivedIds || []);
  const pinned = new Set(cms.pinnedIds || []);
  const savedOrder = cms.sectionOrder?.[pageKey] || [];
  const orderMap = new Map(savedOrder.map((id, idx) => [id, idx]));

  return items
    .filter((item) => !archived.has(getId(item)))
    .map((item, idx) => ({ item, idx, id: getId(item) }))
    .sort((a, b) => {
      const aPinned = pinned.has(a.id) ? 0 : 1;
      const bPinned = pinned.has(b.id) ? 0 : 1;
      if (aPinned !== bPinned) return aPinned - bPinned;
      const ai = orderMap.has(a.id) ? orderMap.get(a.id)! : 10000 + a.idx;
      const bi = orderMap.has(b.id) ? orderMap.get(b.id)! : 10000 + b.idx;
      return ai - bi;
    })
    .map((x) => x.item);
}

const FRAMES_STORAGE_KEY = "learnsikhi_image_frames_v1";
const ADMIN_STORAGE_KEY = "learnsikhi_founder_admin_v1";
const ADMIN_EMAIL_STORAGE_KEY = "learnsikhi_active_email_v1";
export const ADMIN_VERIFIED_TOKEN_KEY = "learnsikhi_admin_token_v1";
const FRAME_UPDATED_EVENT = "learnsikhi-frame-updated";

export function isStealthAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  const rawConfigured = (
    process.env.NEXT_PUBLIC_FOUNDER_ADMIN_EMAIL || ""
  ).trim();
  const list = rawConfigured
    ? rawConfigured
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    : ["satvinder612singh@gmail.com", "student1313@learnsikhi.com"];
  return list.includes(normalized);
}

let cachedTokenVerification: {
  uid: string;
  ok: boolean;
  checkedAt: number;
} | null = null;
let pendingAdminCheck: Promise<boolean> | null = null;

function clearStaleAdminKeysSilently(): boolean {
  if (typeof window === "undefined") return false;
  let removedAny = false;
  try {
    for (const key of [
      ADMIN_VERIFIED_TOKEN_KEY,
      ADMIN_STORAGE_KEY,
      ADMIN_EMAIL_STORAGE_KEY,
      LIVE_EDIT_MODE_KEY,
    ]) {
      if (window.localStorage.getItem(key) !== null) {
        window.localStorage.removeItem(key);
        removedAny = true;
      }
    }
  } catch {
    // ignore
  }
  return removedAny;
}

export async function getVerifiedAdminToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  try {
    const auth = getFirebaseAuth();
    const fbUser = auth?.currentUser;
    if (!fbUser) return null;
    if (isStealthAdminEmail(fbUser.email)) {
      const idToken = await fbUser.getIdToken();
      if (idToken) return idToken;
    }
    const tokenResult = await fbUser.getIdTokenResult().catch(() => null);
    const claims = tokenResult?.claims;
    if (
      claims &&
      (claims.admin === true ||
        claims.founder === true ||
        claims.role === "admin" ||
        claims.role === "founder" ||
        claims.role === "page_editor")
    ) {
      const idToken = await fbUser.getIdToken();
      if (idToken) return idToken;
    }
  } catch {
    // ignore session check errors
  }

  return null;
}

export async function checkVerifiedAdminStatus(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const auth = getFirebaseAuth();
  const fbUser = auth?.currentUser;
  const uid = fbUser?.uid || "signed-out";

  if (
    cachedTokenVerification &&
    cachedTokenVerification.uid === uid &&
    Date.now() - cachedTokenVerification.checkedAt < 5000
  ) {
    return cachedTokenVerification.ok;
  }

  if (pendingAdminCheck) {
    return pendingAdminCheck;
  }

  pendingAdminCheck = (async () => {
    try {
      // Strictly require an active Firebase signed-in session — never trust stale localStorage when logged out
      if (!fbUser) {
        clearStaleAdminKeysSilently();
        cachedTokenVerification = { uid: "signed-out", ok: false, checkedAt: Date.now() };
        return false;
      }

      if (isStealthAdminEmail(fbUser.email)) {
        try {
          window.localStorage.setItem(ADMIN_STORAGE_KEY, "true");
        } catch {
          // ignore
        }
        cachedTokenVerification = { uid: fbUser.uid, ok: true, checkedAt: Date.now() };
        return true;
      }

      const tokenResult = await fbUser.getIdTokenResult().catch(() => null);
      const claims = tokenResult?.claims;
      if (
        claims &&
        (claims.admin === true ||
          claims.founder === true ||
          claims.role === "admin" ||
          claims.role === "founder" ||
          claims.role === "page_editor")
      ) {
        try {
          window.localStorage.setItem(ADMIN_STORAGE_KEY, "true");
        } catch {
          // ignore
        }
        cachedTokenVerification = { uid: fbUser.uid, ok: true, checkedAt: Date.now() };
        return true;
      }

      clearStaleAdminKeysSilently();
      cachedTokenVerification = { uid: fbUser.uid, ok: false, checkedAt: Date.now() };
      return false;
    } catch {
      clearStaleAdminKeysSilently();
      cachedTokenVerification = { uid, ok: false, checkedAt: Date.now() };
      return false;
    } finally {
      pendingAdminCheck = null;
    }
  })();

  return pendingAdminCheck;
}

export function clearAdminAuthTokens(forceBroadcast = false): void {
  cachedTokenVerification = null;
  if (typeof window === "undefined") return;
  const removedAny = clearStaleAdminKeysSilently();
  if (!removedAny && !forceBroadcast) return;
  try {
    window.dispatchEvent(new Event("learnsikhi-admin-change"));
    window.dispatchEvent(new Event(LIVE_EDIT_MODE_EVENT));
  } catch {
    // ignore
  }
}

export function compressImageFile(
  file: File,
  maxDim = 1000,
  quality = 0.72
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file || (!file.type.startsWith("image/") && !/\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name))) {
      reject(new Error("Unsupported file type. Please select an image (JPG, PNG, or WebP)."));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file from device."));
    reader.onload = () => {
      const rawUrl = typeof reader.result === "string" ? reader.result : "";
      if (!rawUrl) {
        reject(new Error("Image file was empty."));
        return;
      }
      const img = new Image();
      img.onerror = () =>
        reject(
          new Error(
            "Could not decode this image format (e.g. HEIC). Please convert to JPG, PNG, or WebP."
          )
        );
      img.onload = () => {
        try {
          const largest = Math.max(img.width || 1, img.height || 1);
          const scale = largest > maxDim ? maxDim / largest : 1;
          const targetW = Math.max(1, Math.round(img.width * scale));
          const targetH = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement("canvas");
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            reject(new Error("Canvas 2D context is unavailable in this browser."));
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const compressed = canvas.toDataURL("image/jpeg", quality);
          if (!compressed || compressed === "data:,") {
            reject(new Error("Image compression produced an empty result."));
            return;
          }
          resolve(compressed);
        } catch (err) {
          reject(
            err instanceof Error
              ? err
              : new Error("Failed to compress image on canvas.")
          );
        }
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

let memoryFramesCache: Record<string, HeritageFrameSettings> = {};
let remoteSyncPromise: Promise<void> | null = null;
let lastSyncedCmsState: CmsSiteState | null = null;
let legacyMigrationRan = false;

export function migrateLegacyChitrakariFramesOnce(): void {
  if (typeof window === "undefined" || legacyMigrationRan) return;
  legacyMigrationRan = true;

  try {
    const legacyEntries: Record<string, string> = {};
    const knownMapKeys = ["learnsikhi_chitrakari_v1", "learnsikhi_custom_chitrakari_v1"];

    for (const mapKey of knownMapKeys) {
      const raw = window.localStorage.getItem(mapKey);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        if (parsed && typeof parsed === "object") {
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === "string" && (v.startsWith("data:image/") || v.startsWith("http"))) {
              legacyEntries[k] = v;
            }
          }
        }
      } catch {
        // ignore malformed JSON
      }
    }

    for (let i = 0; i < window.localStorage.length; i++) {
      const storageKey = window.localStorage.key(i);
      if (!storageKey) continue;
      if (
        storageKey === FRAMES_STORAGE_KEY ||
        knownMapKeys.includes(storageKey)
      ) {
        continue;
      }
      if (
        storageKey.startsWith("sikhi_custom_chitrakari_") ||
        storageKey.includes("chitrakari")
      ) {
        const rawVal = window.localStorage.getItem(storageKey);
        if (!rawVal) continue;
        if (rawVal.startsWith("data:image/") || rawVal.startsWith("http")) {
          const cleanKey = storageKey.replace(/^sikhi_custom_chitrakari_/, "");
          legacyEntries[cleanKey] = rawVal;
        }
      }
    }

    const keys = Object.keys(legacyEntries);
    if (keys.length === 0) return;

    const existing = readAllFrames();
    const migratedFrames: Record<string, HeritageFrameSettings> = {};

    for (const rawKey of keys) {
      const src = legacyEntries[rawKey];
      const baseKey = rawKey.replace(/^(chitrakari-|matriarch-|foundations-card-)/, "");
      const targets = [
        `chitrakari-${baseKey}`,
        `matriarch-${baseKey}`,
        `foundations-card-${baseKey}`,
      ];
      for (const targetKey of targets) {
        if (!existing[targetKey]?.src) {
          const frame: HeritageFrameSettings = {
            src,
            orientation: "natural",
            fitMode: "contain-museum",
            posX: 50,
            posY: 35,
            zoom: 100,
            hidden: false,
          };
          existing[targetKey] = frame;
          migratedFrames[targetKey] = frame;
        }
      }
    }

    if (Object.keys(migratedFrames).length === 0) return;

    memoryFramesCache = existing;
    try {
      window.localStorage.setItem(FRAMES_STORAGE_KEY, JSON.stringify(existing));
    } catch {
      // ignore quota errors
    }
    window.dispatchEvent(new CustomEvent(FRAME_UPDATED_EVENT, { detail: {} }));

    void (async () => {
      const token = await getVerifiedAdminToken();
      if (!token) return;
      await fetch("/api/site-frames", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ frames: migratedFrames }),
        cache: "no-store",
      }).catch(() => {
        // ignore offline errors
      });
    })();
  } catch {
    // ignore storage read errors
  }
}

function syncRemoteFramesOnce(force = false): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (remoteSyncPromise && !force) return remoteSyncPromise;

  remoteSyncPromise = fetch(`/api/site-frames?t=${Date.now()}`, {
    cache: "no-store",
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (!data || typeof data !== "object") return;
      lastSyncedCmsState = writeCmsCache(data as Partial<CmsSiteState>);
      if (!data.frames) return;
      const remoteFrames = data.frames as Record<string, HeritageFrameSettings>;
      const localFrames = readAllFrames();
      const merged: Record<string, HeritageFrameSettings> = {
        ...localFrames,
        ...remoteFrames,
      };
      // Never let a background/focus sync clobber an image frame currently being uploaded/saved
      for (const key of inFlightFrameKeys) {
        if (localFrames[key]) {
          merged[key] = localFrames[key];
        }
      }
      memoryFramesCache = merged;
      try {
        window.localStorage.setItem(FRAMES_STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // QuotaExceededError must not abort state sync
      }
      window.dispatchEvent(new CustomEvent(FRAME_UPDATED_EVENT, { detail: {} }));
    })
    .catch(() => {
      // ignore network errors offline
    });

  return remoteSyncPromise;
}

export async function fetchSiteFramesOnce(force = false): Promise<CmsSiteState | null> {
  await syncRemoteFramesOnce(force);
  return lastSyncedCmsState || readCmsCache();
}

const framePushTimers: Record<string, number> = {};

const inFlightFrameKeys = new Set<string>();

async function pushFrameToServerNow(
  imageKey: string,
  next: HeritageFrameSettings | null,
  onStatus?: (status: "syncing" | "synced" | "error", msg?: string) => void
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  inFlightFrameKeys.add(imageKey);
  onStatus?.("syncing", "Saving image changes…");
  try {
    const freshHeaders = await getFreshAuthHeaders();
    const token = await getVerifiedAdminToken();
    const storedAdminToken =
      window.localStorage.getItem(ADMIN_VERIFIED_TOKEN_KEY) || "";
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...freshHeaders,
    };
    if (!headers.Authorization && token) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (storedAdminToken) {
      headers["x-admin-token"] = storedAdminToken;
    }
    const res = await fetch("/api/site-frames", {
      method: "POST",
      credentials: "include",
      headers,
      body: JSON.stringify({
        frames: { [imageKey]: next },
      }),
      cache: "no-store",
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      storageMode?: "firestore" | "fallback" | "failed";
      dbError?: string;
      frames?: Record<string, HeritageFrameSettings>;
      error?: string;
    } | null;
    if (!res.ok || !data?.ok || data.storageMode !== "firestore") {
      throw new Error(
        data?.error || data?.dbError || `Save failed (HTTP ${res.status})`
      );
    }
    if (data.frames) {
      writeCmsCache({ frames: data.frames });
    }
    onStatus?.("synced", "Saved & verified");
    return true;
  } catch (err) {
    onStatus?.(
      "error",
      err instanceof Error ? err.message : "Could not save image changes."
    );
    return false;
  } finally {
    window.setTimeout(() => inFlightFrameKeys.delete(imageKey), 600);
  }
}

function pushFrameToServer(
  imageKey: string,
  next: HeritageFrameSettings | null,
  onStatus?: (status: "syncing" | "synced" | "error", msg?: string) => void
) {
  if (typeof window === "undefined") return;
  if (framePushTimers[imageKey]) {
    window.clearTimeout(framePushTimers[imageKey]);
  }
  onStatus?.("syncing", "Saving…");
  framePushTimers[imageKey] = window.setTimeout(() => {
    void pushFrameToServerNow(imageKey, next, onStatus);
  }, 180);
}

export function saveAndSyncFrame(
  imageKey: string,
  settings: HeritageFrameSettings
) {
  if (typeof window === "undefined") return;
  writeFrame(imageKey, settings);
  pushFrameToServer(imageKey, settings);
}

function readAllFrames(): Record<string, HeritageFrameSettings> {
  try {
    const raw = window.localStorage.getItem(FRAMES_STORAGE_KEY);
    if (!raw) return { ...memoryFramesCache };
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? { ...(parsed as Record<string, HeritageFrameSettings>), ...memoryFramesCache }
      : { ...memoryFramesCache };
  } catch {
    return { ...memoryFramesCache };
  }
}

function writeFrame(imageKey: string, next: HeritageFrameSettings | null) {
  const all = readAllFrames();
  if (next === null) {
    delete all[imageKey];
  } else {
    all[imageKey] = next;
  }
  memoryFramesCache = all;
  try {
    window.localStorage.setItem(FRAMES_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // QuotaExceededError must not abort React state or server POST
  }
  try {
    window.dispatchEvent(
      new CustomEvent(FRAME_UPDATED_EVENT, { detail: { imageKey } })
    );
  } catch {
    // ignore
  }
}

export function EditableHeritageImage({
  imageKey,
  legacyKeys = [],
  defaultSrc,
  alt,
  defaultOrientation = "auto",
  defaultFit = "contain-museum",
  aspectClassName,
  className = "",
  allowUserEdit = false,
  fallbackNode,
  onImageChange,
}: EditableHeritageImageProps) {
  const { user } = useAuth();
  const router = useRouter();

  const buildDefaults = (): HeritageFrameSettings => ({
    src: defaultSrc,
    orientation: defaultOrientation,
    fitMode: defaultFit,
    posX: 50,
    posY: 35,
    zoom: 100,
    hidden: false,
  });

  const [settings, setSettings] = useState<HeritageFrameSettings>(buildDefaults);
  const [naturalRatio, setNaturalRatio] = useState<number | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const { canLiveEdit } = useCurrentUserRole();
  const [isStealthAdmin, setIsStealthAdmin] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [urlDraft, setUrlDraft] = useState("");
  const [dragOrigin, setDragOrigin] = useState<{
    x: number;
    y: number;
    posX: number;
    posY: number;
  } | null>(null);
  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "synced" | "error">("idle");
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const canEdit = isStealthAdmin || canLiveEdit || allowUserEdit;

  // Sync verified admin status from Firebase Auth or signed server token
  useEffect(() => {
    let active = true;
    const syncAdmin = async () => {
      const verified = await checkVerifiedAdminStatus();
      if (active) setIsStealthAdmin(verified);
    };
    void syncAdmin();

    const auth = getFirebaseAuth();
    const unsubAuth = auth
      ? onAuthStateChanged(auth, () => {
          void syncAdmin();
        })
      : null;

    const onSyncEvent = () => {
      void syncAdmin();
    };
    window.addEventListener("storage", onSyncEvent);
    window.addEventListener("focus", onSyncEvent);
    window.addEventListener("learnsikhi-admin-change", onSyncEvent);
    return () => {
      active = false;
      unsubAuth?.();
      window.removeEventListener("storage", onSyncEvent);
      window.removeEventListener("focus", onSyncEvent);
      window.removeEventListener("learnsikhi-admin-change", onSyncEvent);
    };
  }, [user?.email]);

  // Sync persisted frame settings for imageKey (and legacyKeys)
  useEffect(() => {
    migrateLegacyChitrakariFramesOnce();
    const legacyKeySignature = legacyKeys.join("|");
    const syncFrame = () => {
      const all = readAllFrames();
      let saved = all[imageKey];
      if (!saved && legacyKeySignature) {
        for (const lk of legacyKeySignature.split("|")) {
          if (lk && all[lk]) {
            saved = all[lk];
            break;
          }
        }
      }
      if (saved) {
        setSettings({
          src: saved.src ?? defaultSrc,
          orientation: saved.orientation ?? defaultOrientation,
          fitMode: saved.fitMode ?? defaultFit,
          posX: typeof saved.posX === "number" ? saved.posX : 50,
          posY: typeof saved.posY === "number" ? saved.posY : 35,
          zoom: typeof saved.zoom === "number" ? saved.zoom : 100,
          hidden: Boolean(saved.hidden),
          altText: saved.altText,
          attribution: saved.attribution,
          previousSrc: saved.previousSrc,
        });
      } else {
        setSettings({
          src: defaultSrc,
          orientation: defaultOrientation,
          fitMode: defaultFit,
          posX: 50,
          posY: 35,
          zoom: 100,
          hidden: false,
        });
      }
    };

    syncFrame();
    void syncRemoteFramesOnce();
    const onFocusSync = () => {
      void syncRemoteFramesOnce(true);
    };
    const onFrameUpdated = (e: Event) => {
      const detail = (e as CustomEvent<{ imageKey?: string }>).detail;
      if (!detail?.imageKey || detail.imageKey === imageKey) {
        syncFrame();
      }
    };
    window.addEventListener("storage", syncFrame);
    window.addEventListener("focus", onFocusSync);
    window.addEventListener(FRAME_UPDATED_EVENT, onFrameUpdated);
    return () => {
      window.removeEventListener("storage", syncFrame);
      window.removeEventListener("focus", onFocusSync);
      window.removeEventListener(FRAME_UPDATED_EVENT, onFrameUpdated);
    };
  }, [imageKey, defaultSrc, defaultOrientation, defaultFit]);

  const effectiveSrc = (settings.src || "").trim();
  const hasVisibleImage = Boolean(effectiveSrc) && !settings.hidden && !imgFailed;

  useEffect(() => {
    setImgFailed(false);
  }, [effectiveSrc]);

  useEffect(() => {
    if (!isEditing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setIsEditing(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isEditing]);

  if (!hasVisibleImage && !isEditing && !fallbackNode) {
    return null;
  }

  const handleSyncFeedback = (status: "syncing" | "synced" | "error", msg?: string) => {
    setSyncStatus(status);
    if (status === "syncing") {
      setSyncMessage("Uploading & syncing image...");
    } else if (status === "synced") {
      setSyncMessage(msg || "✓ Image saved & synced globally");
      window.setTimeout(() => {
        setSyncStatus((curr) => (curr === "synced" ? "idle" : curr));
      }, 3500);
    } else {
      setSyncMessage(msg || "Failed to sync image globally.");
    }
  };

  const updateSettings = (patch: Partial<HeritageFrameSettings>) => {
    const next: HeritageFrameSettings = { ...settings, ...patch };
    setSettings(next);
    writeFrame(imageKey, next);
    pushFrameToServer(imageKey, next, handleSyncFeedback);
    if (patch.src !== undefined && onImageChange) {
      onImageChange(patch.src);
    }
  };

  const handleReset = () => {
    const fresh = buildDefaults();
    setSettings(fresh);
    writeFrame(imageKey, null);
    pushFrameToServer(imageKey, null, handleSyncFeedback);
    setNaturalRatio(null);
    if (onImageChange) {
      onImageChange(defaultSrc);
    }
  };

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setSyncStatus("syncing");
    setSyncMessage("Optimising & uploading image…");
    inFlightFrameKeys.add(imageKey);
    try {
      // Client-side optimise oversized photos into WebP/JPEG (<= 1600px) before upload
      let uploadBlob: File = file;
      if (file.size > 1.5 * 1024 * 1024 && file.type !== "image/gif") {
        try {
          const dataUrl = await compressImageFile(file, 1600, 0.84);
          const blobRes = await fetch(dataUrl);
          const blob = await blobRes.blob();
          uploadBlob = new File(
            [blob],
            file.name.replace(/\.[^.]+$/, "") + ".jpg",
            { type: "image/jpeg" }
          );
        } catch {
          uploadBlob = file;
        }
      }

      const freshHeaders = await getFreshAuthHeaders();
      const token = await getVerifiedAdminToken();
      const formData = new FormData();
      formData.append("file", uploadBlob);
      formData.append(
        "folder",
        allowUserEdit && !canLiveEdit && !isStealthAdmin
          ? "uploads"
          : "heritage-frames"
      );
      formData.append("recordId", imageKey);

      const headers: Record<string, string> = { ...freshHeaders };
      if (!headers.Authorization && token) {
        headers.Authorization = `Bearer ${token}`;
        headers["x-admin-token"] = token;
      }

      const uploadRes = await fetch("/api/upload-image", {
        method: "POST",
        credentials: "include",
        headers,
        body: formData,
        cache: "no-store",
      });
      const uploadJson = (await uploadRes.json().catch(() => null)) as {
        ok?: boolean;
        publicUrl?: string;
        error?: string;
      } | null;

      if (uploadRes.ok && uploadJson?.ok && uploadJson.publicUrl) {
        const prevSrc = settings.src || defaultSrc;
        const nextFrame: HeritageFrameSettings = {
          ...settings,
          src: uploadJson.publicUrl,
          previousSrc: prevSrc !== uploadJson.publicUrl ? prevSrc : settings.previousSrc,
          orientation: "natural",
          fitMode: "contain-museum",
          hidden: false,
        };
        setNaturalRatio(null);
        setSettings(nextFrame);
        writeFrame(imageKey, nextFrame);
        if (onImageChange) onImageChange(uploadJson.publicUrl);
        // Await persistence directly so focus/refresh never reverts the newly uploaded image!
        const persisted = await pushFrameToServerNow(
          imageKey,
          nextFrame,
          handleSyncFeedback
        );
        if (persisted) {
          setUrlDraft(uploadJson.publicUrl);
        }
        return;
      }

      // Surface real Storage error visibly — NEVER write large base64 blobs into Firestore
      const storageErr =
        uploadJson?.error ||
        `Upload failed (HTTP ${uploadRes.status}). Image was not saved.`;
      console.error("[EditableHeritageImage] Storage upload failed:", storageErr);
      setSyncStatus("error");
      setSyncMessage(storageErr);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to upload image.";
      console.error("[EditableHeritageImage] Upload exception:", err);
      setSyncStatus("error");
      setSyncMessage(msg);
    } finally {
      window.setTimeout(() => inFlightFrameKeys.delete(imageKey), 600);
    }
  };

  // Resolve effective orientation & fit mode
  const isAutoPortrait =
    settings.orientation === "auto" && naturalRatio !== null && naturalRatio < 1.05;
  const resolvedOrientation: Exclude<FrameOrientation, "auto"> =
    settings.orientation === "auto"
      ? isAutoPortrait
        ? "natural"
        : "landscape"
      : settings.orientation;

  const resolvedFit: FrameFitMode =
    resolvedOrientation === "natural"
      ? "contain-museum"
      : settings.orientation === "auto" && isAutoPortrait
        ? "contain-museum"
        : settings.fitMode;

  const aspectClass =
    resolvedOrientation === "natural"
      ? ""
      : aspectClassName
        ? aspectClassName
        : resolvedOrientation === "portrait"
          ? "aspect-[3/4] w-full"
          : resolvedOrientation === "square"
            ? "aspect-square w-full"
            : "aspect-[16/9] w-full";

  const zoomScale = Math.max(100, Math.min(150, settings.zoom)) / 100;

  const renderInnerMedia = () => {
    if (!hasVisibleImage) {
      return fallbackNode && !isEditing ? (
        <SlidePresentationCanvas
          id={`heritage-caption-${imageKey}`}
          parentId={`heritage-frame-${imageKey}`}
          isMicroElement={true}
          label="Caption / Emblem"
          elementType="Text"
          className={resolvedOrientation === "natural" ? "w-full" : "w-full h-full"}
        >
          <div className="w-full">{fallbackNode}</div>
        </SlidePresentationCanvas>
      ) : (
        <SlidePresentationCanvas
          id={`heritage-caption-${imageKey}`}
          parentId={`heritage-frame-${imageKey}`}
          isMicroElement={true}
          label="Empty Caption"
          elementType="Text"
          className={resolvedOrientation === "natural" ? "w-full" : "w-full h-full"}
        >
          <p className="p-6 text-center text-xs text-[#FAF7F0]/70">
            No image set. Paste a URL or upload a painting below.
          </p>
        </SlidePresentationCanvas>
      );
    }

    return (
      <SlidePresentationCanvas
        id={`heritage-img-${imageKey}`}
        parentId={`heritage-frame-${imageKey}`}
        isMicroElement={true}
        label="Image Layer"
        elementType="Image"
        className={resolvedOrientation === "natural" ? "w-full" : "w-full h-full"}
      >
        {resolvedOrientation === "natural" ? (
          <img
            src={effectiveSrc}
            alt={alt}
            loading="lazy"
            decoding="async"
            onLoad={(e) => {
              const img = e.currentTarget;
              if (img.naturalWidth && img.naturalHeight) {
                setNaturalRatio(img.naturalWidth / img.naturalHeight);
              }
            }}
            className="w-full h-auto max-h-[520px] object-contain block mx-auto"
          />
        ) : resolvedFit === "contain-museum" ? (
          <>
            <img
              src={effectiveSrc}
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-35 pointer-events-none select-none"
            />
            <img
              src={effectiveSrc}
              alt={settings.altText || alt}
              loading="lazy"
              decoding="async"
              onError={() => setImgFailed(true)}
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth && img.naturalHeight) {
                  setNaturalRatio(img.naturalWidth / img.naturalHeight);
                }
              }}
              style={{
                objectPosition: `${settings.posX}% ${settings.posY}%`,
                transform: `scale(${zoomScale})`,
              }}
              className="relative z-10 w-full h-full object-contain transition-transform duration-150"
            />
          </>
        ) : (
          <img
            src={effectiveSrc}
            alt={settings.altText || alt}
            loading="lazy"
            decoding="async"
            draggable={false}
            data-no-micro-drag={isEditing ? "true" : undefined}
            onError={() => setImgFailed(true)}
            onLoad={(e) => {
              const img = e.currentTarget;
              if (img.naturalWidth && img.naturalHeight) {
                setNaturalRatio(img.naturalWidth / img.naturalHeight);
              }
            }}
            onPointerDown={(e) => {
              if (!canEdit || !isEditing) return;
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              setDragOrigin({
                x: e.clientX,
                y: e.clientY,
                posX: settings.posX,
                posY: settings.posY,
              });
            }}
            onPointerMove={(e) => {
              if (!dragOrigin) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const dx = ((e.clientX - dragOrigin.x) / Math.max(1, rect.width)) * 100;
              const dy = ((e.clientY - dragOrigin.y) / Math.max(1, rect.height)) * 100;
              updateSettings({
                posX: Math.round(Math.max(0, Math.min(100, dragOrigin.posX - dx))),
                posY: Math.round(Math.max(0, Math.min(100, dragOrigin.posY - dy))),
              });
            }}
            onPointerUp={() => setDragOrigin(null)}
            onPointerCancel={() => setDragOrigin(null)}
            style={{
              objectPosition: `${settings.posX}% ${settings.posY}%`,
              transform: `scale(${zoomScale})`,
            }}
            className={`w-full h-full object-cover transition-transform duration-150 touch-none ${
              canEdit && isEditing ? "cursor-grab active:cursor-grabbing select-none" : ""
            }`}
          />
        )}
      </SlidePresentationCanvas>
    );
  };

  return (
    <div className={`relative w-full group/frame ${className}`}>
      <SlidePresentationCanvas
        id={`heritage-frame-${imageKey}`}
        isMicroElement={true}
        label="Border Frame"
        elementType="Frame"
        className={resolvedOrientation === "natural" ? "w-full" : "w-full h-full"}
      >
        <div
          key={effectiveSrc || "empty-frame"}
          style={{ backgroundColor: "var(--bg-tertiary)" }}
          className={`relative w-full overflow-hidden rounded-xl flex items-center justify-center ${aspectClass}`}
        >
          {renderInnerMedia()}

          {/* Frame / Reposition Pill Button */}
          {canEdit && (
            <SlidePresentationCanvas
              id={`heritage-badge-${imageKey}`}
              parentId={`heritage-frame-${imageKey}`}
              isMicroElement={true}
              label="Frame Badge"
              elementType="Badge"
              className="absolute top-2.5 right-2.5 z-20 inline-block w-fit"
            >
              <button
                type="button"
                data-no-micro-drag="true"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsEditing((v) => !v);
                }}
                className="px-2.5 py-1 rounded-full bg-black/80 text-[#E5C158] border border-[#C59B27]/60 text-[11px] font-bold shadow-md hover:bg-black transition"
              >
                {hasVisibleImage ? "⚙️ Frame / Reposition" : "⚙️ Upload / Frame Painting"}
              </button>
            </SlidePresentationCanvas>
          )}
        </div>
      </SlidePresentationCanvas>

      {/* Inline Frame Editor Popover */}
      {canEdit && isEditing && (
        <div
          onClick={(e) => {
            e.stopPropagation();
          }}
          className="absolute top-11 right-2 z-30 w-72 sm:w-80 max-h-[75vh] overflow-y-auto rounded-2xl border border-[#C59B27]/50 bg-[#111318] text-[#FAF7F0] p-4 shadow-2xl space-y-3.5 text-xs"
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
            <span className="font-extrabold text-[#E5C158]">Frame &amp; Painting Editor</span>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsEditing(false);
              }}
              className="px-2 py-0.5 rounded-md border border-white/20 text-[11px] hover:border-[#C59B27]"
            >
              Done ✕
            </button>
          </div>

          {syncStatus !== "idle" && syncMessage && (
            <div
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${
                syncStatus === "error"
                  ? "bg-red-500/20 text-red-300 border border-red-500/40"
                  : syncStatus === "synced"
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                    : "bg-[#C59B27]/20 text-[#E5C158] border border-[#C59B27]/40"
              }`}
            >
              {syncMessage}
            </div>
          )}

          {/* Sizing Mode Buttons */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-bold uppercase tracking-wider opacity-75">
              Sizing &amp; Orientation
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: "natural", label: "Natural Size (Full Picture)" },
                  { id: "portrait", label: "Portrait (3:4)" },
                  { id: "landscape", label: "Landscape (16:9)" },
                  { id: "square", label: "Square (1:1)" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    updateSettings({
                      orientation: opt.id,
                      fitMode: opt.id === "natural" ? "contain-museum" : "cover",
                    });
                  }}
                  className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition ${
                    settings.orientation === opt.id
                      ? "border-[#C59B27] bg-[#C59B27]/20 text-[#E5C158]"
                      : "border-white/15 opacity-80 hover:opacity-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Display Mode */}
          {resolvedOrientation !== "natural" && (
            <div className="space-y-1.5">
              <span className="block text-[11px] font-bold uppercase tracking-wider opacity-75">
                Display Mode
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    updateSettings({ fitMode: "contain-museum" });
                  }}
                  className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition ${
                    settings.fitMode === "contain-museum"
                      ? "border-[#C59B27] bg-[#C59B27]/20 text-[#E5C158]"
                      : "border-white/15 opacity-80 hover:opacity-100"
                  }`}
                >
                  Full Painting (Zero Crop)
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    updateSettings({ fitMode: "cover" });
                  }}
                  className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition ${
                    settings.fitMode === "cover"
                      ? "border-[#C59B27] bg-[#C59B27]/20 text-[#E5C158]"
                      : "border-white/15 opacity-80 hover:opacity-100"
                  }`}
                >
                  Fill Frame (Drag to Pan)
                </button>
              </div>
            </div>
          )}

          {/* Position, Nudge & Zoom Controls */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] opacity-80">Nudge Position</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    updateSettings({ posX: Math.max(0, settings.posX - 5) });
                  }}
                  className="px-2 py-0.5 rounded border border-white/20 hover:border-[#C59B27]"
                >
                  ⬅
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    updateSettings({ posY: Math.max(0, settings.posY - 5) });
                  }}
                  className="px-2 py-0.5 rounded border border-white/20 hover:border-[#C59B27]"
                >
                  ⬆
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    updateSettings({ posY: Math.min(100, settings.posY + 5) });
                  }}
                  className="px-2 py-0.5 rounded border border-white/20 hover:border-[#C59B27]"
                >
                  ⬇
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    updateSettings({ posX: Math.min(100, settings.posX + 5) });
                  }}
                  className="px-2 py-0.5 rounded border border-white/20 hover:border-[#C59B27]"
                >
                  ➡
                </button>
              </div>
            </div>

            <label className="block">
              <span className="flex justify-between text-[11px] opacity-80 mb-0.5">
                <span>Horizontal (X)</span>
                <span>{settings.posX}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={settings.posX}
                onChange={(e) => updateSettings({ posX: Number(e.target.value) })}
                className="w-full accent-[#C59B27]"
              />
            </label>

            <label className="block">
              <span className="flex justify-between text-[11px] opacity-80 mb-0.5">
                <span>Vertical (Y)</span>
                <span>{settings.posY}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={settings.posY}
                onChange={(e) => updateSettings({ posY: Number(e.target.value) })}
                className="w-full accent-[#C59B27]"
              />
            </label>

            <div className="block">
              <span className="flex items-center justify-between text-[11px] opacity-80 mb-0.5">
                <span>Zoom ({settings.zoom}%)</span>
                <span className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      updateSettings({ zoom: Math.max(100, settings.zoom - 5) });
                    }}
                    className="px-1.5 py-0 rounded border border-white/20 hover:border-[#C59B27]"
                  >
                    -
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      updateSettings({ zoom: Math.min(150, settings.zoom + 5) });
                    }}
                    className="px-1.5 py-0 rounded border border-white/20 hover:border-[#C59B27]"
                  >
                    +
                  </button>
                </span>
              </span>
              <input
                type="range"
                min={100}
                max={150}
                value={settings.zoom}
                onChange={(e) => updateSettings({ zoom: Number(e.target.value) })}
                className="w-full accent-[#C59B27]"
              />
            </div>
          </div>

          {/* Replace Image, Approved Library, Alt Text & Attribution */}
          <div className="space-y-2 pt-1.5 border-t border-white/10">
            <span className="block text-[11px] font-bold uppercase tracking-wider opacity-75">
              Replace Image
            </span>
            <label className="block cursor-pointer text-center px-2.5 py-1.5 rounded-lg border border-[#C59B27]/50 bg-[#C59B27]/10 text-[#E5C158] font-semibold hover:border-[#C59B27]">
              <span>Upload Image File</span>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.avif,.gif,image/*"
                className="sr-only"
                onChange={(e) => {
                  const picked = e.target.files?.[0];
                  e.currentTarget.value = "";
                  void handleFileUpload(picked);
                }}
              />
            </label>

            <div className="flex gap-1.5">
              <input
                type="url"
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                placeholder="Or paste image URL (https://...)"
                className="flex-1 min-w-0 rounded-lg border border-white/20 bg-black/40 px-2.5 py-1.5 text-[11px] text-[#FAF7F0] focus:outline-none focus:border-[#C59B27]"
              />
              <button
                type="button"
                onClick={() => {
                  const clean = urlDraft.trim();
                  if (!clean) return;
                  const prevSrc = settings.src || defaultSrc;
                  setNaturalRatio(null);
                  updateSettings({
                    src: clean,
                    previousSrc: prevSrc !== clean ? prevSrc : settings.previousSrc,
                    hidden: false,
                  });
                }}
                className="shrink-0 rounded-lg border border-[#C59B27]/50 bg-[#C59B27]/20 px-2.5 py-1.5 text-[11px] font-bold text-[#E5C158] hover:bg-[#C59B27]/30"
              >
                Apply
              </button>
            </div>

            <select
              aria-label="Choose approved heritage image"
              defaultValue=""
              onChange={(e) => {
                const chosen = APPROVED_HERITAGE_IMAGES.find(
                  (img) => img.src === e.target.value
                );
                if (!chosen) return;
                const prevSrc = settings.src || defaultSrc;
                setNaturalRatio(null);
                updateSettings({
                  src: chosen.src,
                  previousSrc: prevSrc !== chosen.src ? prevSrc : settings.previousSrc,
                  attribution: chosen.attribution,
                  hidden: false,
                });
                e.currentTarget.value = "";
              }}
              className="w-full rounded-lg border border-white/20 bg-black/50 px-2 py-1.5 text-[11px] text-[#FAF7F0]"
            >
              <option value="">Select approved heritage image…</option>
              {APPROVED_HERITAGE_IMAGES.map((img) => (
                <option key={img.src} value={img.src}>
                  {img.label}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={settings.altText || ""}
              onChange={(e) => updateSettings({ altText: e.target.value })}
              placeholder={`Alt text (default: ${alt.slice(0, 42)})`}
              className="w-full rounded-lg border border-white/20 bg-black/40 px-2.5 py-1.5 text-[11px] text-[#FAF7F0] focus:outline-none focus:border-[#C59B27]"
            />
            <input
              type="text"
              value={settings.attribution || ""}
              onChange={(e) => updateSettings({ attribution: e.target.value })}
              placeholder="Attribution & licensing (e.g. Public Domain / Museum Ref)"
              className="w-full rounded-lg border border-white/20 bg-black/40 px-2.5 py-1.5 text-[11px] text-[#FAF7F0] focus:outline-none focus:border-[#C59B27]"
            />

            {settings.previousSrc && settings.previousSrc !== effectiveSrc && (
              <button
                type="button"
                onClick={() => {
                  const prev = settings.previousSrc!;
                  setNaturalRatio(null);
                  updateSettings({
                    src: prev,
                    previousSrc: effectiveSrc,
                    hidden: false,
                  });
                }}
                className="w-full rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
              >
                ↺ Restore Previous Image
              </button>
            )}
          </div>

          {/* Remove / Reset */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
            <button
              type="button"
              onClick={() => {
                updateSettings({ hidden: !settings.hidden });
                if (!settings.hidden) setIsEditing(false);
              }}
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-red-500/40 text-red-300 font-semibold hover:bg-red-500/15"
            >
              {settings.hidden ? "Show Image" : "Hide Image"}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-white/20 font-semibold hover:border-[#C59B27]"
            >
              Reset Default
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
