import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { Timestamp } from "firebase-admin/firestore";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  getSafeAdminDb,
  getVerifiedSessionUser,
  getVerifiedUserWithRole,
} from "@/lib/firebase/admin";
import { getClientIp, rateLimit } from "@/lib/rate-limit";
import { sanitizeImageUrl } from "@/lib/storage-safety";
import { sanitizeSafeExternalUrl } from "@/lib/citations";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export interface FrameRecord {
  src: string;
  orientation: "natural" | "auto" | "landscape" | "portrait" | "square";
  fitMode: "contain-museum" | "cover";
  posX: number;
  posY: number;
  zoom: number;
  hidden: boolean;
  updatedAt?: string;
}

export type FontScaleOption = "sm" | "md" | "lg" | "xl";
export type FontFamilyOption =
  | "serif-heritage"
  | "sans-modern"
  | "manuscript"
  | "mono-clean";

export interface TopicEdit {
  title?: string;
  gurmukhi?: string;
  subtitle?: string;
  description?: string;
  badge?: string;
  source?: string;
  textColor?: string;
  bgColor?: string;
  borderColor?: string;
  fontScale?: FontScaleOption;
}

export interface CustomTopic {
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
  fontScale?: FontScaleOption;
  createdAt: string;
}

export interface LayoutConfig {
  feedLayout?: "grid-3" | "grid-2" | "editorial";
  heroHeight?: "compact" | "standard" | "cinema";
  accentStyle?: "classic-gold" | "minimal" | "museum-frame";
  fontFamily?: FontFamilyOption;
  headingScale?: FontScaleOption;
  bodyScale?: FontScaleOption;
  gurmukhiScale?: FontScaleOption;
  pageBgColor?: string;
  cardBgColor?: string;
  headingTextColor?: string;
  bodyTextColor?: string;
  accentColor?: string;
  defaultSiteTheme?: string;
  pageTransition?: "fade" | "slide-up" | "scale-zoom" | "blur-reveal" | "none";
}

export interface SecurityConfig {
  requireEmailVerification?: boolean;
  requireSignInForSubmissions?: boolean;
  requireAdminApproval?: boolean;
  allowGuestKirtanPlay?: boolean;
  readOnlyMaintenanceMode?: boolean;
  hideSubmitterIdentity?: boolean;
}

export interface KirtanTrackRecord {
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

export interface KirtanTrackEdit {
  title?: string;
  gurmukhi?: string;
  ragi?: string;
  raag?: string;
  sourceUrl?: string;
  imageUrl?: string;
  deleted?: boolean;
}

export interface PendingSubmission {
  id: string;
  type: "post" | "kirtan" | "pdf";
  title: string;
  subtitle?: string;
  description?: string;
  url: string;
  image?: string;
  submittedBy: string;
  createdAt: string;
}

export interface SectionLayoutEntry {
  page?: string;
  positionOrder?: number;
  titleAlign?: "left" | "center" | "right";
  widthMode?: "full" | "contained" | "compact";
  customTitle?: string;
  customSubtitle?: string;
  hidden?: boolean;
}

export interface SiteFramesPayload {
  frames: Record<string, FrameRecord>;
  customPosts: {
    links: unknown[];
    blogs: unknown[];
    pins: unknown[];
  };
  deletedIds: string[];
  heroBannerUrl: string | null;
  sectionOrder: Record<string, string[]>;
  pinnedIds: string[];
  archivedIds: string[];
  topicEdits: Record<string, TopicEdit>;
  customTopics: Record<string, CustomTopic[]>;
  layoutConfig: LayoutConfig;
  securityConfig: SecurityConfig;
  kirtanTracks: KirtanTrackRecord[];
  kirtanEdits: Record<string, KirtanTrackEdit>;
  pendingSubmissions: PendingSubmission[];
  sectionLayoutMap: Record<string, SectionLayoutEntry>;
  updatedAt: string;
}

const DEFAULT_STATE: SiteFramesPayload = {
  frames: {},
  customPosts: {
    links: [],
    blogs: [],
    pins: [],
  },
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
  kirtanTracks: [],
  kirtanEdits: {},
  pendingSubmissions: [],
  sectionLayoutMap: {},
  updatedAt: new Date(0).toISOString(),
};

const STATE_KEY = "learnsikhi_global_site_frames_v1";
const FALLBACK_FILE = path.join(os.tmpdir(), "learnsikhi-site-frames.json");

const globalStore = globalThis as unknown as {
  __learnsikhiSiteFrames?: SiteFramesPayload;
};

/**
 * Verifies the caller as a Founder or Page Editor using ONLY a verified Firebase
 * Authentication identity (session cookie or Bearer ID token). The legacy
 * shared-password / HMAC "admin token" path has been retired.
 */
async function verifyAdminRequest(req: Request): Promise<{
  verified: boolean;
  isFounder: boolean;
  isPageEditor: boolean;
  email: string | null;
}> {
  const auth = await getVerifiedUserWithRole(req);
  if (auth.user && auth.isAdmin && auth.user.email) {
    return {
      verified: true,
      isFounder: true,
      isPageEditor: false,
      email: auth.user.email.toLowerCase(),
    };
  }
  if (auth.user && auth.isPageEditor && !auth.isRestricted) {
    return {
      verified: true,
      isFounder: false,
      isPageEditor: true,
      email: auth.user.email?.toLowerCase() ?? auth.user.id,
    };
  }
  return { verified: false, isFounder: false, isPageEditor: false, email: null };
}

/** Maximum community submissions waiting for review (bounds the Firestore doc). */
const MAX_PENDING_SUBMISSIONS = 100;

/**
 * Removes data that only the Founder should see. The moderation queue contains
 * submitter names and unreviewed URLs and must never be served to guests.
 */
function toClientState<T extends { pendingSubmissions: PendingSubmission[] }>(
  state: T,
  includePrivate: boolean
): T {
  return includePrivate ? state : { ...state, pendingSubmissions: [] };
}

const SECURITY_FLAG_KEYS: Array<keyof SecurityConfig> = [
  "requireEmailVerification",
  "requireSignInForSubmissions",
  "requireAdminApproval",
  "allowGuestKirtanPlay",
  "readOnlyMaintenanceMode",
  "hideSubmitterIdentity",
];

/** Keeps only known boolean flags; anything else a client sends is dropped. */
function sanitizeSecurityConfig(input: unknown): SecurityConfig {
  const out: SecurityConfig = {};
  if (!input || typeof input !== "object") return out;
  const src = input as Record<string, unknown>;
  for (const key of SECURITY_FLAG_KEYS) {
    if (typeof src[key] === "boolean") out[key] = src[key] as boolean;
  }
  return out;
}

function cleanText(v: unknown, max: number): string | undefined {
  return typeof v === "string" ? v.trim().slice(0, max) : undefined;
}

/** Only whitelisted, length-capped fields; URLs must pass the safe-URL check. */
function sanitizeKirtanEdit(input: unknown): KirtanTrackEdit | null {
  if (!input || typeof input !== "object") return null;
  const src = input as Record<string, unknown>;
  const out: KirtanTrackEdit = {};
  for (const k of ["title", "gurmukhi", "ragi", "raag"] as const) {
    const t = cleanText(src[k], 200);
    if (t !== undefined) out[k] = t;
  }
  if (typeof src.sourceUrl === "string" && src.sourceUrl) {
    const u = sanitizeSafeExternalUrl(src.sourceUrl);
    if (!u) return null;
    out.sourceUrl = u;
  }
  if (typeof src.imageUrl === "string" && src.imageUrl) {
    const u = sanitizeImageUrl(src.imageUrl);
    if (!u) return null;
    out.imageUrl = u;
  }
  if (typeof src.deleted === "boolean") out.deleted = src.deleted;
  return out;
}

function containsOversizedBase64Image(val: unknown): boolean {
  if (typeof val === "string") {
    return val.startsWith("data:image/") && val.length > 20_000;
  }
  if (Array.isArray(val)) {
    return val.some((item) => containsOversizedBase64Image(item));
  }
  if (val && typeof val === "object") {
    return Object.values(val as Record<string, unknown>).some((v) =>
      containsOversizedBase64Image(v)
    );
  }
  return false;
}

function normalizeState(raw: unknown): SiteFramesPayload {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const cp =
    obj.customPosts && typeof obj.customPosts === "object"
      ? (obj.customPosts as Record<string, unknown>)
      : {};
  return {
    frames:
      obj.frames && typeof obj.frames === "object"
        ? (obj.frames as Record<string, FrameRecord>)
        : {},
    customPosts: {
      links: Array.isArray(cp.links) ? cp.links : [],
      blogs: Array.isArray(cp.blogs) ? cp.blogs : [],
      pins: Array.isArray(cp.pins) ? cp.pins : [],
    },
    deletedIds: Array.isArray(obj.deletedIds)
      ? obj.deletedIds.filter((id): id is string => typeof id === "string")
      : [],
    heroBannerUrl:
      typeof obj.heroBannerUrl === "string" ? obj.heroBannerUrl : null,
    sectionOrder:
      obj.sectionOrder && typeof obj.sectionOrder === "object"
        ? (obj.sectionOrder as Record<string, string[]>)
        : {},
    pinnedIds: Array.isArray(obj.pinnedIds)
      ? obj.pinnedIds.filter((id): id is string => typeof id === "string")
      : [],
    archivedIds: Array.isArray(obj.archivedIds)
      ? obj.archivedIds.filter((id): id is string => typeof id === "string")
      : [],
    topicEdits:
      obj.topicEdits && typeof obj.topicEdits === "object"
        ? (obj.topicEdits as Record<string, TopicEdit>)
        : {},
    customTopics:
      obj.customTopics && typeof obj.customTopics === "object"
        ? (obj.customTopics as Record<string, CustomTopic[]>)
        : {},
    layoutConfig:
      obj.layoutConfig && typeof obj.layoutConfig === "object"
        ? {
            feedLayout: "grid-3",
            heroHeight: "standard",
            accentStyle: "classic-gold",
            pageTransition: "fade",
            ...(obj.layoutConfig as LayoutConfig),
          }
        : {
            feedLayout: "grid-3",
            heroHeight: "standard",
            accentStyle: "classic-gold",
            pageTransition: "fade",
          },
    securityConfig:
      obj.securityConfig && typeof obj.securityConfig === "object"
        ? {
            ...DEFAULT_STATE.securityConfig,
            ...(obj.securityConfig as SecurityConfig),
          }
        : { ...DEFAULT_STATE.securityConfig },
    kirtanTracks: Array.isArray(obj.kirtanTracks)
      ? (obj.kirtanTracks as KirtanTrackRecord[])
      : [],
    kirtanEdits:
      obj.kirtanEdits && typeof obj.kirtanEdits === "object"
        ? (obj.kirtanEdits as Record<string, KirtanTrackEdit>)
        : {},
    pendingSubmissions: Array.isArray(obj.pendingSubmissions)
      ? (obj.pendingSubmissions as PendingSubmission[])
      : [],
    sectionLayoutMap:
      obj.sectionLayoutMap && typeof obj.sectionLayoutMap === "object"
        ? (obj.sectionLayoutMap as Record<string, SectionLayoutEntry>)
        : {},
    version:
      typeof obj.version === "number" && Number.isFinite(obj.version)
        ? obj.version
        : 0,
    updatedAt:
      typeof obj.updatedAt === "string"
        ? obj.updatedAt
        : new Date().toISOString(),
  } as SiteFramesPayload & { version: number };
}

async function readLocalFallback(): Promise<SiteFramesPayload> {
  if (globalStore.__learnsikhiSiteFrames) {
    return globalStore.__learnsikhiSiteFrames;
  }
  try {
    const raw = await fs.readFile(FALLBACK_FILE, "utf8");
    const parsed = normalizeState(JSON.parse(raw));
    globalStore.__learnsikhiSiteFrames = parsed;
    return parsed;
  } catch {
    globalStore.__learnsikhiSiteFrames = { ...DEFAULT_STATE };
    return globalStore.__learnsikhiSiteFrames;
  }
}

async function writeLocalFallback(state: SiteFramesPayload): Promise<void> {
  globalStore.__learnsikhiSiteFrames = state;
  try {
    await fs.writeFile(FALLBACK_FILE, JSON.stringify(state), "utf8");
  } catch {
    // ignore read-only filesystem errors (e.g. serverless read-only dir)
  }
}

async function readGlobalState(): Promise<{
  state: SiteFramesPayload;
  source: "firestore" | "local";
}> {
  const { db } = getSafeAdminDb();
  if (db) {
    try {
      const snap = await db.collection("site_state").doc(STATE_KEY).get();
      if (snap.exists && snap.data()?.value) {
        const normalized = normalizeState(snap.data()?.value);
        await writeLocalFallback(normalized);
        return { state: normalized, source: "firestore" };
      }
    } catch {
      // Fall back to local store if Firestore read fails
    }
  }
  return { state: await readLocalFallback(), source: "local" };
}

async function writeGlobalState(state: SiteFramesPayload): Promise<{
  source: "firestore" | "local";
  dbError?: string;
}> {
  await writeLocalFallback(state);
  const { db, error: initErr } = getSafeAdminDb();
  if (db) {
    try {
      await db
        .collection("site_state")
        .doc(STATE_KEY)
        .set(
          {
            key: STATE_KEY,
            value: state,
            updated_at: Timestamp.fromDate(
              new Date(state.updatedAt || Date.now())
            ),
          },
          { merge: true }
        );
      try {
        revalidatePath("/", "layout");
        revalidatePath("/sangat");
        revalidatePath("/foundations");
        revalidatePath("/granths");
        revalidatePath("/matriarchs");
        revalidatePath("/articles");
        revalidatePath("/admin");
      } catch {
        // ignore outside Next.js request context
      }
      return { source: "firestore" };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unknown Firestore error";
      console.error("[/api/site-frames] Firestore write exception:", msg);
      return { source: "local", dbError: msg };
    }
  }
  return { source: "local", dbError: initErr || "Firestore not configured" };
}

export async function GET(req: Request) {
  const { state, source } = await readGlobalState();
  const storageMode = source === "firestore" ? "firestore" : "fallback";
  // Cheap local credential check (no Firestore read, no revocation round-trip on GET).
  const viewer = await getVerifiedSessionUser(req).catch(() => ({
    user: null,
    isAdmin: false,
  }));
  return NextResponse.json(
    { ok: true, source, storageMode, ...toClientState(state, viewer.isAdmin) },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}

function mergePostsById(existing: unknown[], incoming?: unknown[]): unknown[] {
  if (!Array.isArray(incoming) || incoming.length === 0) return existing;
  const map = new Map<string, unknown>();
  for (const item of incoming) {
    const id =
      item && typeof item === "object" && "id" in item
        ? String((item as { id: unknown }).id)
        : "";
    if (id) map.set(id, item);
  }
  for (const item of existing) {
    const id =
      item && typeof item === "object" && "id" in item
        ? String((item as { id: unknown }).id)
        : "";
    if (id && !map.has(id)) map.set(id, item);
  }
  return Array.from(map.values());
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>;

    if (body.action === "admin_login" || body.action === "verify_admin") {
      // Retired: password-based Founder login (and its non-revocable 7-day token)
      // was replaced by verified Firebase Authentication.
      return NextResponse.json(
        {
          ok: false,
          isAdmin: false,
          error:
            "Password sign-in has been retired. Sign in with your verified Founder Firebase account.",
        },
        { status: 410 }
      );
    }

    const { state: current } = await readGlobalState();
    const auth = await verifyAdminRequest(req);

    if (current.securityConfig?.readOnlyMaintenanceMode && !auth.verified) {
      return NextResponse.json(
        {
          ok: false,
          error: "Community submissions are temporarily paused by the Admin",
        },
        { status: 403 }
      );
    }

    if (body.action === "submit_for_approval") {
      // Server-side enforcement of the Founder's submission policy (previously
      // only the browser checked these flags, so a direct API call bypassed them).
      const sessionUser = (await getVerifiedSessionUser(req).catch(() => null))?.user ?? null;
      if (current.securityConfig?.requireSignInForSubmissions && !sessionUser && !auth.verified) {
        return NextResponse.json(
          { ok: false, error: "Please sign in to submit content." },
          { status: 401 }
        );
      }
      if (
        current.securityConfig?.requireEmailVerification &&
        !auth.verified &&
        !sessionUser?.emailVerified
      ) {
        return NextResponse.json(
          { ok: false, error: "Please verify your email address before submitting." },
          { status: 403 }
        );
      }

      // Throttle anonymous flooding of the shared queue document.
      const perCaller = rateLimit(
        `site-frames:submit:${sessionUser?.id || getClientIp(req)}`,
        5,
        60 * 60_000
      );
      const globalCap = rateLimit("site-frames:submit:global", 200, 60 * 60_000);
      if (!perCaller.ok || !globalCap.ok) {
        return NextResponse.json(
          { ok: false, error: "Too many submissions right now. Please try again later." },
          {
            status: 429,
            headers: {
              "Retry-After": String(
                Math.max(perCaller.retryAfter, globalCap.retryAfter, 60)
              ),
            },
          }
        );
      }

      const sub =
        body.submission && typeof body.submission === "object"
          ? (body.submission as Partial<PendingSubmission>)
          : null;
      const cleanTitle =
        typeof sub?.title === "string" ? sub.title.trim().slice(0, 200) : "";
      const cleanUrl = sanitizeSafeExternalUrl(sub?.url);
      if (!sub || !cleanTitle || !cleanUrl) {
        return NextResponse.json(
          {
            ok: false,
            error: "A title and a valid http(s) link are required for submission.",
          },
          { status: 400 }
        );
      }
      const cleanSubtitle =
        typeof sub.subtitle === "string" && sub.subtitle.trim()
          ? sub.subtitle.trim().slice(0, 200)
          : undefined;
      const cleanDescription =
        typeof sub.description === "string" && sub.description.trim()
          ? sub.description.trim().slice(0, 1000)
          : undefined;
      const cleanImage =
        typeof sub.image === "string" && sub.image.trim()
          ? sanitizeImageUrl(sub.image) || undefined
          : undefined;
      const now = new Date().toISOString();
      const submittedBy = current.securityConfig?.hideSubmitterIdentity
        ? "Sangat Contributor"
        : (typeof sub.submittedBy === "string" ? sub.submittedBy.trim().slice(0, 80) : "") ||
          "Sangat Member";
      // Server-generated ids: a client-chosen id could collide with / overwrite
      // an existing record.
      const serverId = crypto.randomUUID();

      if (current.securityConfig?.requireAdminApproval === false) {
        if (sub.type === "kirtan") {
          const track: KirtanTrackRecord = {
            id: `kirtan-${serverId}`,
            title: cleanTitle,
            ragi: cleanSubtitle || submittedBy,
            raag: "Community Kirtan",
            sourceUrl: cleanUrl,
            imageUrl: cleanImage,
            createdAt: now,
          };
          const nextState: SiteFramesPayload = {
            ...current,
            kirtanTracks: [track, ...current.kirtanTracks],
            updatedAt: now,
          };
          const { source } = await writeGlobalState(nextState);
          return NextResponse.json({
            ok: true,
            publishedDirectly: true,
            source,
            storageMode: source === "firestore" ? "firestore" : "fallback",
            ...toClientState(nextState, false),
          });
        }

        const directLink = {
          id: `link-${serverId}`,
          url: cleanUrl,
          title: cleanTitle,
          publisher: cleanSubtitle || submittedBy,
          summary: cleanDescription || cleanTitle,
          category: "essays",
          curatedBy: submittedBy,
          createdAt: "Published",
          imageUrl: cleanImage || null,
          isUserCreated: true,
        };
        const nextState: SiteFramesPayload = {
          ...current,
          customPosts: {
            ...current.customPosts,
            links: mergePostsById(current.customPosts.links, [directLink]),
          },
          updatedAt: now,
        };
        const { source } = await writeGlobalState(nextState);
        return NextResponse.json({
          ok: true,
          publishedDirectly: true,
          source,
          storageMode: source === "firestore" ? "firestore" : "fallback",
          ...toClientState(nextState, false),
        });
      }

      if (current.pendingSubmissions.length >= MAX_PENDING_SUBMISSIONS) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "The review queue is full right now. Please try again once pending items have been reviewed.",
          },
          { status: 503 }
        );
      }

      const entry: PendingSubmission = {
        id: `sub-${serverId}`,
        type: sub.type === "kirtan" || sub.type === "pdf" ? sub.type : "post",
        title: cleanTitle,
        subtitle: cleanSubtitle,
        description: cleanDescription,
        url: cleanUrl,
        image: cleanImage,
        submittedBy,
        createdAt: now,
      };
      const nextState: SiteFramesPayload = {
        ...current,
        pendingSubmissions: [entry, ...current.pendingSubmissions],
        updatedAt: now,
      };
      const { source } = await writeGlobalState(nextState);
      return NextResponse.json({
        ok: true,
        publishedDirectly: false,
        source,
        storageMode: source === "firestore" ? "firestore" : "fallback",
        // Echo only what the submitter sent; never other people's queue items.
        submission: { id: entry.id, title: entry.title, type: entry.type },
      });
    }

    const mutatesProtectedFramework =
      Boolean(body.frames) ||
      Boolean(body.customPosts) ||
      Boolean(body.frameUpdate) ||
      Boolean(body.frameKey) ||
      body.heroBannerUrl !== undefined ||
      Boolean(body.deletedIds) ||
      Boolean(body.sectionOrder) ||
      Array.isArray(body.pinnedIds) ||
      Array.isArray(body.archivedIds) ||
      Boolean(body.topicEdits) ||
      Boolean(body.customTopics) ||
      Boolean(body.layoutConfig) ||
      Boolean(body.securityConfig) ||
      Array.isArray(body.kirtanTracks) ||
      Boolean(body.kirtanEdits) ||
      Array.isArray(body.pendingSubmissions) ||
      Boolean(body.sectionLayoutMap);

    if (mutatesProtectedFramework && !auth.verified) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Unauthorized: Verified Founder or Page Editor sign-in required.",
        },
        { status: 401 }
      );
    }

    // Page Editors can edit authorized page layouts & frames, but NEVER global security settings
    if (body.securityConfig && !auth.isFounder) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Forbidden: Only verified Founders can modify global security settings.",
        },
        { status: 403 }
      );
    }

    // The moderation queue is Founder-only: Page Editors must not be able to
    // read, replace, wipe or inject submissions.
    if (Array.isArray(body.pendingSubmissions) && !auth.isFounder) {
      return NextResponse.json(
        { ok: false, error: "Forbidden: Only verified Founders can manage the review queue." },
        { status: 403 }
      );
    }

    if ((Array.isArray(body.kirtanTracks) || body.kirtanEdits) && !auth.isFounder) {
      return NextResponse.json(
        { ok: false, error: "Manage recordings through the Kirtan Library dashboard." },
        { status: 403 }
      );
    }

    // Prevent large base64 data URIs from breaching Firestore's 1 MiB document limit
    if (containsOversizedBase64Image(body)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Large inline base64 images are not allowed in Firestore layout documents. Please upload images via Firebase Storage.",
        },
        { status: 400 }
      );
    }

    // Optimistic concurrency guard: prevent silent overwrites by concurrent editors
    const currentVersion =
      typeof (current as unknown as Record<string, unknown>).version === "number"
        ? ((current as unknown as Record<string, unknown>).version as number)
        : 0;
    if (
      typeof body.expectedVersion === "number" &&
      Number.isFinite(body.expectedVersion) &&
      body.expectedVersion !== currentVersion
    ) {
      return NextResponse.json(
        {
          ok: false,
          conflict: true,
          error:
            "Another editor saved newer layout changes. Reloaded the latest Firebase state.",
          latestState: toClientState(current, auth.isFounder),
        },
        { status: 409 }
      );
    }
    const now = new Date().toISOString();

    const nextFrames: Record<string, FrameRecord> = { ...current.frames };

    if (body.frameUpdate && typeof body.frameUpdate === "object") {
      const fu = body.frameUpdate as {
        imageKey?: string;
        settings?: FrameRecord | null;
      };
      if (fu.imageKey) {
        if (fu.settings === null) {
          delete nextFrames[fu.imageKey];
        } else if (fu.settings && typeof fu.settings === "object") {
          nextFrames[fu.imageKey] = {
            ...fu.settings,
            updatedAt: now,
          };
        }
      }
    }

    if (typeof body.frameKey === "string" && body.frameKey) {
      if (body.frameData === null) {
        delete nextFrames[body.frameKey];
      } else if (body.frameData && typeof body.frameData === "object") {
        nextFrames[body.frameKey] = {
          ...(body.frameData as FrameRecord),
          updatedAt: now,
        };
      }
    }

    if (body.frames && typeof body.frames === "object") {
      for (const [k, v] of Object.entries(body.frames as Record<string, FrameRecord | null>)) {
        if (v === null) {
          delete nextFrames[k];
        } else if (v && typeof v === "object") {
          nextFrames[k] = { ...v, updatedAt: now };
        }
      }
    }

    const incomingPosts =
      body.customPosts && typeof body.customPosts === "object"
        ? (body.customPosts as {
            links?: unknown[];
            blogs?: unknown[];
            pins?: unknown[];
          })
        : null;

    const nextState: SiteFramesPayload = {
      frames: nextFrames,
      customPosts: {
        links: mergePostsById(current.customPosts.links, incomingPosts?.links),
        blogs: mergePostsById(current.customPosts.blogs, incomingPosts?.blogs),
        pins: mergePostsById(current.customPosts.pins, incomingPosts?.pins),
      },
      deletedIds: body.replaceDeletedIds === true && Array.isArray(body.deletedIds)
        ? body.deletedIds.filter((id): id is string => typeof id === "string")
        : Array.isArray(body.deletedIds)
          ? Array.from(
              new Set([
                ...current.deletedIds,
                ...body.deletedIds.filter((id): id is string => typeof id === "string"),
              ])
            )
          : current.deletedIds,
      heroBannerUrl:
        body.heroBannerUrl !== undefined
          ? typeof body.heroBannerUrl === "string"
            ? body.heroBannerUrl
            : null
          : current.heroBannerUrl,
      sectionOrder:
        body.sectionOrder && typeof body.sectionOrder === "object"
          ? {
              ...current.sectionOrder,
              ...(body.sectionOrder as Record<string, string[]>),
            }
          : current.sectionOrder,
      pinnedIds: Array.isArray(body.pinnedIds)
        ? body.pinnedIds.filter((id): id is string => typeof id === "string")
        : current.pinnedIds,
      archivedIds: Array.isArray(body.archivedIds)
        ? body.archivedIds.filter((id): id is string => typeof id === "string")
        : current.archivedIds,
      topicEdits:
        body.topicEdits && typeof body.topicEdits === "object"
          ? Object.entries(
              body.topicEdits as Record<string, TopicEdit>
            ).reduce<Record<string, TopicEdit>>(
              (acc, [k, v]) => {
                acc[k] = { ...(acc[k] || {}), ...v };
                return acc;
              },
              { ...current.topicEdits }
            )
          : current.topicEdits,
      customTopics:
        body.customTopics && typeof body.customTopics === "object"
          ? {
              ...current.customTopics,
              ...(body.customTopics as Record<string, CustomTopic[]>),
            }
          : current.customTopics,
      layoutConfig:
        body.layoutConfig && typeof body.layoutConfig === "object"
          ? {
              ...current.layoutConfig,
              ...(body.layoutConfig as LayoutConfig),
            }
          : current.layoutConfig,
      securityConfig:
        body.securityConfig && typeof body.securityConfig === "object"
          ? {
              ...current.securityConfig,
              ...sanitizeSecurityConfig(body.securityConfig),
            }
          : current.securityConfig,
      kirtanTracks: Array.isArray(body.kirtanTracks)
        ? (body.kirtanTracks as KirtanTrackRecord[])
        : current.kirtanTracks,
      kirtanEdits:
        body.kirtanEdits && typeof body.kirtanEdits === "object"
          ? Object.entries(
              body.kirtanEdits as Record<string, KirtanTrackEdit>
            ).reduce<Record<string, KirtanTrackEdit>>(
              (acc, [k, v]) => {
                const clean = sanitizeKirtanEdit(v);
                if (clean && /^[A-Za-z0-9_-]{1,128}$/.test(k)) {
                  acc[k] = { ...(acc[k] || {}), ...clean };
                }
                return acc;
              },
              { ...current.kirtanEdits }
            )
          : current.kirtanEdits,
      pendingSubmissions: Array.isArray(body.pendingSubmissions)
        ? (body.pendingSubmissions as PendingSubmission[]).slice(0, MAX_PENDING_SUBMISSIONS)
        : current.pendingSubmissions,
      sectionLayoutMap:
        body.sectionLayoutMap && typeof body.sectionLayoutMap === "object"
          ? Object.entries(
              body.sectionLayoutMap as Record<string, SectionLayoutEntry>
            ).reduce<Record<string, SectionLayoutEntry>>(
              (acc, [k, v]) => {
                acc[k] = { ...(acc[k] || {}), ...v };
                return acc;
              },
              { ...current.sectionLayoutMap }
            )
          : current.sectionLayoutMap,
      updatedAt: now,
    };

    const nextVersion = currentVersion + 1;
    const stateWithVersion = {
      ...nextState,
      version: nextVersion,
    } as SiteFramesPayload & { version: number };

    const { source } = await writeGlobalState(stateWithVersion);
    if (source !== "firestore") {
      return NextResponse.json(
        {
          ok: false,
          storageMode: "failed",
          error: "Could not persist layout changes to Firebase Firestore.",
        },
        { status: 503 }
      );
    }

    // Read-back verification from Firestore to confirm persistence
    const { state: verifiedState, source: readSource } = await readGlobalState();
    if (readSource !== "firestore") {
      return NextResponse.json(
        {
          ok: false,
          storageMode: "failed",
          error:
            "Saved layout could not be verified on read-back from Firebase Firestore.",
        },
        { status: 503 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        verified: true,
        source: "firestore",
        storageMode: "firestore",
        ...toClientState(verifiedState, auth.isFounder),
        version: nextVersion,
      },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
    );
  } catch (err) {
    console.error(
      "[/api/site-frames] POST failed:",
      err instanceof Error ? err.message : err
    );
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }
}
