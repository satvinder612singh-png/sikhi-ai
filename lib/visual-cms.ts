import { sanitizeSafeExternalUrl } from "@/lib/citations";

export interface CmsSlotValue {
  text?: string;
  textPa?: string;
  href?: string;
  imageUrl?: string;
  posX?: number;
  posY?: number;
  zoom?: number;
  aspectRatio?: "auto" | "16/9" | "4/3" | "1/1" | "3/4";
  hidden?: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface CmsSectionConfig {
  order?: number;
  hidden?: boolean;
  spacing?: "compact" | "standard" | "airy";
  alignment?: "left" | "center" | "right";
}

export interface CmsAnnouncement {
  enabled: boolean;
  text: string;
  href: string;
}

export interface CmsNavChildItem {
  id: string;
  label: string;
  href: string;
  visible: boolean;
}

export interface CmsNavItem {
  id: string;
  label: string;
  sub?: string;
  href: string;
  location: "header" | "footer" | "both";
  visible: boolean;
  order: number;
  children?: CmsNavChildItem[];
}

export interface CmsVisualTokens {
  magneticCards: boolean;
  magneticIntensity: "subtle" | "medium" | "strong";
  cardDensity: "compact" | "comfortable" | "spacious";
  cardSurface: "glass" | "solid" | "subtle-border";
  cardRadius: "md" | "lg" | "xl" | "2xl";
  cardShadow: "none" | "soft" | "elevated";
  sectionSpacing: "compact" | "standard" | "airy";
  hoverAnimation: "none" | "lift" | "glow" | "magnetic";
  gridStyle: "standard" | "bento" | "editorial";
  fontScale: "compact" | "standard" | "comfortable";
  accentPreset: "theme" | "gold" | "indigo" | "emerald" | "saffron" | "crimson";
}

export interface CmsEditorPermissions {
  pageEditorCanPublish: boolean;
  pageEditorCanEditNavigation: boolean;
  pageEditorCanEditDesignTokens: boolean;
}

export interface VisualCmsState {
  slots: Record<string, CmsSlotValue>;
  navigation: CmsNavItem[];
  sections: Record<string, CmsSectionConfig>;
  announcement: CmsAnnouncement;
  visualTokens: CmsVisualTokens;
  editorPermissions: CmsEditorPermissions;
  version: number;
  updatedAt: string;
  updatedBy?: string;
}

export type PublicVisualCmsState = Omit<VisualCmsState, "editorPermissions">;

export interface VisualCmsDraft {
  slots: Record<string, CmsSlotValue>;
  navigation: CmsNavItem[];
  sections: Record<string, CmsSectionConfig>;
  announcement: CmsAnnouncement;
  visualTokens: CmsVisualTokens;
  baseVersion: number;
  draftVersion: number;
  updatedAt: string;
  updatedBy?: string;
  note?: string;
}

export interface VisualCmsRevision {
  version: number;
  savedAt: string;
  savedBy: string;
  note?: string;
  state: Omit<VisualCmsState, "version">;
}

export interface CmsEditorCapabilities {
  role: string;
  isFounder: boolean;
  canEdit: boolean;
  canPublish: boolean;
  canEditNavigation: boolean;
  canEditDesignTokens: boolean;
  canManagePermissions: boolean;
}

export const PROTECTED_SLOT_PREFIXES = [
  "gurbani.",
  "canonical.",
  "scripture.",
  "sggs.",
  "auth.",
  "security.",
  "rules.",
  "roles.",
  "admin.security.",
] as const;

const SLOT_KEY_RE = /^[a-z0-9][a-z0-9._-]{1,95}$/;
const MAX_SLOTS = 400;
const MAX_NAV_ITEMS = 20;
const MAX_SECTIONS = 120;
export const MAX_CMS_PAYLOAD_BYTES = 700_000;

export const DEFAULT_CMS_NAVIGATION: CmsNavItem[] = [
  {
    id: "home",
    label: "Home",
    sub: "Daily Gurbani, Essays & Community",
    href: "/",
    location: "both",
    visible: true,
    order: 0,
  },
  {
    id: "qna",
    label: "Q&A",
    sub: "Ask Scholars & Community",
    href: "/qna",
    location: "header",
    visible: true,
    order: 1,
  },
  {
    id: "foundations",
    label: "Learn",
    sub: "Foundations & Learning Pathways",
    href: "/foundations",
    location: "both",
    visible: true,
    order: 2,
  },
  {
    id: "granths",
    label: "Scriptures & Kirtan",
    sub: "Sri Guru Granth Sahib Ji & Raag Kirtan",
    href: "/granths",
    location: "both",
    visible: true,
    order: 3,
  },
  {
    id: "matriarchs",
    label: "Sikh Women",
    sub: "Matriarchs & Kaur Heritage",
    href: "/matriarchs",
    location: "both",
    visible: true,
    order: 4,
  },
  {
    id: "games",
    label: "Games",
    sub: "Interactive Quizzes & Study",
    href: "/games",
    location: "both",
    visible: true,
    order: 5,
  },
  {
    id: "news",
    label: "News & Events",
    sub: "Sikh News & Community Samagams",
    href: "/news",
    location: "both",
    visible: true,
    order: 6,
  },
];

export const DEFAULT_CMS_VISUAL_TOKENS: CmsVisualTokens = {
  magneticCards: false,
  magneticIntensity: "subtle",
  cardDensity: "comfortable",
  cardSurface: "glass",
  cardRadius: "2xl",
  cardShadow: "soft",
  sectionSpacing: "standard",
  hoverAnimation: "lift",
  gridStyle: "standard",
  fontScale: "standard",
  accentPreset: "theme",
};

export const DEFAULT_CMS_ANNOUNCEMENT: CmsAnnouncement = {
  enabled: false,
  text: "",
  href: "",
};

export const DEFAULT_CMS_EDITOR_PERMISSIONS: CmsEditorPermissions = {
  pageEditorCanPublish: false,
  pageEditorCanEditNavigation: true,
  pageEditorCanEditDesignTokens: false,
};

export const DEFAULT_VISUAL_CMS_STATE: VisualCmsState = {
  slots: {},
  navigation: DEFAULT_CMS_NAVIGATION,
  sections: {},
  announcement: DEFAULT_CMS_ANNOUNCEMENT,
  visualTokens: DEFAULT_CMS_VISUAL_TOKENS,
  editorPermissions: DEFAULT_CMS_EDITOR_PERMISSIONS,
  version: 0,
  updatedAt: "",
};

const VALID_CARD_SURFACES = new Set<CmsVisualTokens["cardSurface"]>([
  "glass",
  "solid",
  "subtle-border",
]);
const VALID_CARD_RADII = new Set<CmsVisualTokens["cardRadius"]>([
  "md",
  "lg",
  "xl",
  "2xl",
]);
const VALID_CARD_SHADOWS = new Set<CmsVisualTokens["cardShadow"]>([
  "none",
  "soft",
  "elevated",
]);
const VALID_SECTION_SPACING = new Set<CmsVisualTokens["sectionSpacing"]>([
  "compact",
  "standard",
  "airy",
]);
const VALID_HOVER_ANIMATIONS = new Set<CmsVisualTokens["hoverAnimation"]>([
  "none",
  "lift",
  "glow",
  "magnetic",
]);
const VALID_MAGNETIC_INTENSITY = new Set<CmsVisualTokens["magneticIntensity"]>([
  "subtle",
  "medium",
  "strong",
]);
const VALID_FONT_SCALES = new Set<CmsVisualTokens["fontScale"]>([
  "compact",
  "standard",
  "comfortable",
]);
const VALID_ACCENT_PRESETS = new Set<CmsVisualTokens["accentPreset"]>([
  "theme",
  "gold",
  "indigo",
  "emerald",
  "saffron",
  "crimson",
]);
const VALID_GRID_STYLES = new Set<CmsVisualTokens["gridStyle"]>([
  "standard",
  "bento",
  "editorial",
]);
const VALID_CARD_DENSITY = new Set<CmsVisualTokens["cardDensity"]>([
  "compact",
  "comfortable",
  "spacious",
]);
const VALID_ASPECT_RATIOS = new Set<NonNullable<CmsSlotValue["aspectRatio"]>>([
  "auto",
  "16/9",
  "4/3",
  "1/1",
  "3/4",
]);
const VALID_SECTION_ALIGNS = new Set<NonNullable<CmsSectionConfig["alignment"]>>([
  "left",
  "center",
  "right",
]);

export function estimateUtf8Bytes(val: unknown): number {
  const json = JSON.stringify(val) || "";
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(json).byteLength;
  }
  return Buffer.byteLength(json, "utf8");
}

/**
 * Returns true if the slot key is invalid or belongs to a protected canonical/security domain
 * that cannot be altered via the visual inline CMS.
 */
export function isProtectedSlotKey(key: string): boolean {
  const clean = String(key || "").trim().toLowerCase();
  if (!SLOT_KEY_RE.test(clean)) return true;
  return PROTECTED_SLOT_PREFIXES.some((prefix) => clean.startsWith(prefix));
}

/**
 * Strips HTML/script/style tags and control characters from plain editable copy.
 */
export function sanitizeCmsText(raw: unknown, maxLen = 1200): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maxLen);
}

/**
 * Allows only safe internal `/...` paths (never `//`) or `http:`/`https:` URLs.
 * Rejects `javascript:`, `data:`, `vbscript:`, etc.
 */
export function sanitizeCmsHref(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim().slice(0, 500);
  if (!trimmed) return "";
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed.replace(/[\u0000-\u001F\u007F\s<>"]/g, "");
  }
  return sanitizeSafeExternalUrl(trimmed) || "";
}

export function sanitizeCmsImageUrl(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim().slice(0, 1000);
  if (!trimmed) return "";
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed.replace(/[\u0000-\u001F\u007F\s<>"]/g, "");
  }
  return sanitizeSafeExternalUrl(trimmed) || "";
}

export function sanitizeVisualTokens(
  raw: unknown,
  fallback: CmsVisualTokens = DEFAULT_CMS_VISUAL_TOKENS
): CmsVisualTokens {
  const input =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const magneticIntensity = String(
    input.magneticIntensity || fallback.magneticIntensity
  ) as CmsVisualTokens["magneticIntensity"];
  const cardSurface = String(input.cardSurface || fallback.cardSurface) as CmsVisualTokens["cardSurface"];
  const cardRadius = String(input.cardRadius || fallback.cardRadius) as CmsVisualTokens["cardRadius"];
  const cardShadow = String(input.cardShadow || fallback.cardShadow) as CmsVisualTokens["cardShadow"];
  const sectionSpacing = String(input.sectionSpacing || fallback.sectionSpacing) as CmsVisualTokens["sectionSpacing"];
  const hoverAnimation = String(input.hoverAnimation || fallback.hoverAnimation) as CmsVisualTokens["hoverAnimation"];
  const gridStyle = String(input.gridStyle || fallback.gridStyle) as CmsVisualTokens["gridStyle"];
  const cardDensity = String(input.cardDensity || fallback.cardDensity) as CmsVisualTokens["cardDensity"];
  const fontScale = String(input.fontScale || fallback.fontScale) as CmsVisualTokens["fontScale"];
  const accentPreset = String(input.accentPreset || fallback.accentPreset) as CmsVisualTokens["accentPreset"];

  return {
    magneticCards:
      typeof input.magneticCards === "boolean"
        ? input.magneticCards
        : fallback.magneticCards,
    magneticIntensity: VALID_MAGNETIC_INTENSITY.has(magneticIntensity)
      ? magneticIntensity
      : fallback.magneticIntensity,
    cardDensity: VALID_CARD_DENSITY.has(cardDensity)
      ? cardDensity
      : fallback.cardDensity,
    cardSurface: VALID_CARD_SURFACES.has(cardSurface)
      ? cardSurface
      : fallback.cardSurface,
    cardRadius: VALID_CARD_RADII.has(cardRadius)
      ? cardRadius
      : fallback.cardRadius,
    cardShadow: VALID_CARD_SHADOWS.has(cardShadow)
      ? cardShadow
      : fallback.cardShadow,
    sectionSpacing: VALID_SECTION_SPACING.has(sectionSpacing)
      ? sectionSpacing
      : fallback.sectionSpacing,
    hoverAnimation: VALID_HOVER_ANIMATIONS.has(hoverAnimation)
      ? hoverAnimation
      : fallback.hoverAnimation,
    gridStyle: VALID_GRID_STYLES.has(gridStyle)
      ? gridStyle
      : fallback.gridStyle,
    fontScale: VALID_FONT_SCALES.has(fontScale)
      ? fontScale
      : fallback.fontScale,
    accentPreset: VALID_ACCENT_PRESETS.has(accentPreset)
      ? accentPreset
      : fallback.accentPreset,
  };
}

export function sanitizeCmsSections(
  raw: unknown
): Record<string, CmsSectionConfig> {
  const out: Record<string, CmsSectionConfig> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  let count = 0;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= MAX_SECTIONS) break;
    const cleanKey = key.trim().toLowerCase();
    if (!SLOT_KEY_RE.test(cleanKey) || isProtectedSlotKey(cleanKey)) continue;
    if (!val || typeof val !== "object" || Array.isArray(val)) continue;
    const rec = val as Record<string, unknown>;
    const cfg: CmsSectionConfig = {};
    if (typeof rec.order === "number" && Number.isFinite(rec.order)) {
      cfg.order = Math.max(0, Math.min(500, Math.round(rec.order)));
    }
    if (typeof rec.hidden === "boolean") {
      cfg.hidden = rec.hidden;
    }
    if (
      typeof rec.spacing === "string" &&
      VALID_SECTION_SPACING.has(rec.spacing as CmsVisualTokens["sectionSpacing"])
    ) {
      cfg.spacing = rec.spacing as CmsSectionConfig["spacing"];
    }
    if (
      typeof rec.alignment === "string" &&
      VALID_SECTION_ALIGNS.has(rec.alignment as NonNullable<CmsSectionConfig["alignment"]>)
    ) {
      cfg.alignment = rec.alignment as CmsSectionConfig["alignment"];
    }
    if (
      cfg.order !== undefined ||
      cfg.hidden !== undefined ||
      cfg.spacing !== undefined ||
      cfg.alignment !== undefined
    ) {
      out[cleanKey] = cfg;
      count += 1;
    }
  }
  return out;
}

export function sanitizeCmsAnnouncement(
  raw: unknown,
  fallback: CmsAnnouncement = DEFAULT_CMS_ANNOUNCEMENT
): CmsAnnouncement {
  const rec =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    enabled:
      typeof rec.enabled === "boolean" ? rec.enabled : fallback.enabled,
    text:
      typeof rec.text === "string"
        ? sanitizeCmsText(rec.text, 280)
        : fallback.text,
    href:
      typeof rec.href === "string"
        ? sanitizeCmsHref(rec.href)
        : fallback.href,
  };
}

export function sanitizeNavItems(
  raw: unknown,
  fallback: CmsNavItem[] = DEFAULT_CMS_NAVIGATION
): CmsNavItem[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return fallback.map((item) => ({ ...item }));
  }

  const out: CmsNavItem[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < Math.min(raw.length, MAX_NAV_ITEMS); i++) {
    const item = raw[i];
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const rawId = sanitizeCmsText(rec.id, 40)
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "");
    const id = rawId || `nav-${i + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const label = sanitizeCmsText(rec.label, 60);
    const href = sanitizeCmsHref(rec.href);
    if (!label || !href) continue;

    const sub = sanitizeCmsText(rec.sub, 100);
    const locRaw = String(rec.location || "both");
    const location: CmsNavItem["location"] =
      locRaw === "header" || locRaw === "footer" || locRaw === "both"
        ? locRaw
        : "both";

    let children: CmsNavChildItem[] | undefined;
    if (Array.isArray(rec.children) && rec.children.length > 0) {
      const cleanChildren: CmsNavChildItem[] = [];
      for (let c = 0; c < Math.min(rec.children.length, 10); c++) {
        const ch = rec.children[c];
        if (!ch || typeof ch !== "object") continue;
        const chRec = ch as Record<string, unknown>;
        const chLabel = sanitizeCmsText(chRec.label, 60);
        const chHref = sanitizeCmsHref(chRec.href);
        if (!chLabel || !chHref) continue;
        const chId =
          sanitizeCmsText(chRec.id, 40)
            .toLowerCase()
            .replace(/[^a-z0-9_-]/g, "") || `${id}-child-${c + 1}`;
        cleanChildren.push({
          id: chId,
          label: chLabel,
          href: chHref,
          visible: chRec.visible !== false,
        });
      }
      if (cleanChildren.length > 0) children = cleanChildren;
    }

    out.push({
      id,
      label,
      ...(sub ? { sub } : {}),
      href,
      location,
      visible: rec.visible !== false,
      order: Number.isFinite(Number(rec.order)) ? Number(rec.order) : i,
      ...(children ? { children } : {}),
    });
  }

  if (out.length === 0) {
    return fallback.map((item) => ({ ...item }));
  }

  return out
    .sort((a, b) => a.order - b.order)
    .map((item, idx) => ({ ...item, order: idx }));
}

export function sanitizeCmsSlots(
  raw: unknown,
  actor?: string
): { slots: Record<string, CmsSlotValue>; rejectedKeys: string[] } {
  const slots: Record<string, CmsSlotValue> = {};
  const rejectedKeys: string[] = [];

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { slots, rejectedKeys };
  }

  const now = new Date().toISOString();
  let count = 0;

  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = key.trim().toLowerCase();
    if (isProtectedSlotKey(cleanKey)) {
      rejectedKeys.push(key);
      continue;
    }
    if (count >= MAX_SLOTS) break;
    if (!val || typeof val !== "object" || Array.isArray(val)) continue;

    const rec = val as Record<string, unknown>;
    const nextSlot: CmsSlotValue = {};

    if (typeof rec.text === "string") {
      nextSlot.text = sanitizeCmsText(rec.text, 2000);
    }
    if (typeof rec.textPa === "string") {
      nextSlot.textPa = sanitizeCmsText(rec.textPa, 2000);
    }
    if (typeof rec.href === "string") {
      const safeHref = sanitizeCmsHref(rec.href);
      if (safeHref || rec.href.trim() === "") {
        nextSlot.href = safeHref;
      }
    }
    if (typeof rec.imageUrl === "string") {
      const safeImg = sanitizeCmsImageUrl(rec.imageUrl);
      if (safeImg || rec.imageUrl.trim() === "") {
        nextSlot.imageUrl = safeImg;
      }
    }
    if (typeof rec.posX === "number" && Number.isFinite(rec.posX)) {
      nextSlot.posX = Math.max(0, Math.min(100, Math.round(rec.posX)));
    }
    if (typeof rec.posY === "number" && Number.isFinite(rec.posY)) {
      nextSlot.posY = Math.max(0, Math.min(100, Math.round(rec.posY)));
    }
    if (typeof rec.zoom === "number" && Number.isFinite(rec.zoom)) {
      nextSlot.zoom = Math.max(80, Math.min(200, Math.round(rec.zoom)));
    }
    if (
      typeof rec.aspectRatio === "string" &&
      VALID_ASPECT_RATIOS.has(rec.aspectRatio as NonNullable<CmsSlotValue["aspectRatio"]>)
    ) {
      nextSlot.aspectRatio = rec.aspectRatio as CmsSlotValue["aspectRatio"];
    }
    if (typeof rec.hidden === "boolean") {
      nextSlot.hidden = rec.hidden;
    }

    if (
      nextSlot.text !== undefined ||
      nextSlot.textPa !== undefined ||
      nextSlot.href !== undefined ||
      nextSlot.imageUrl !== undefined ||
      nextSlot.posX !== undefined ||
      nextSlot.posY !== undefined ||
      nextSlot.zoom !== undefined ||
      nextSlot.aspectRatio !== undefined ||
      nextSlot.hidden !== undefined
    ) {
      nextSlot.updatedAt =
        typeof rec.updatedAt === "string" && rec.updatedAt ? rec.updatedAt : now;
      nextSlot.updatedBy =
        actor || (typeof rec.updatedBy === "string" ? rec.updatedBy : undefined);
      slots[cleanKey] = nextSlot;
      count += 1;
    }
  }

  return { slots, rejectedKeys };
}

export function sanitizeEditorPermissions(
  raw: unknown,
  fallback: CmsEditorPermissions = DEFAULT_CMS_EDITOR_PERMISSIONS
): CmsEditorPermissions {
  const rec =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    pageEditorCanPublish:
      typeof rec.pageEditorCanPublish === "boolean"
        ? rec.pageEditorCanPublish
        : fallback.pageEditorCanPublish,
    pageEditorCanEditNavigation:
      typeof rec.pageEditorCanEditNavigation === "boolean"
        ? rec.pageEditorCanEditNavigation
        : fallback.pageEditorCanEditNavigation,
    pageEditorCanEditDesignTokens:
      typeof rec.pageEditorCanEditDesignTokens === "boolean"
        ? rec.pageEditorCanEditDesignTokens
        : fallback.pageEditorCanEditDesignTokens,
  };
}

export function normalizeVisualCmsState(raw: unknown): VisualCmsState {
  if (!raw || typeof raw !== "object") {
    return {
      ...DEFAULT_VISUAL_CMS_STATE,
      navigation: DEFAULT_CMS_NAVIGATION.map((n) => ({ ...n })),
    };
  }
  const rec = raw as Record<string, unknown>;
  const { slots } = sanitizeCmsSlots(rec.slots);
  return {
    slots,
    navigation: sanitizeNavItems(rec.navigation, DEFAULT_CMS_NAVIGATION),
    sections: sanitizeCmsSections(rec.sections),
    announcement: sanitizeCmsAnnouncement(
      rec.announcement,
      DEFAULT_CMS_ANNOUNCEMENT
    ),
    visualTokens: sanitizeVisualTokens(rec.visualTokens, DEFAULT_CMS_VISUAL_TOKENS),
    editorPermissions: sanitizeEditorPermissions(
      rec.editorPermissions,
      DEFAULT_CMS_EDITOR_PERMISSIONS
    ),
    version: Number.isFinite(Number(rec.version)) ? Number(rec.version) : 0,
    updatedAt: typeof rec.updatedAt === "string" ? rec.updatedAt : "",
    updatedBy: typeof rec.updatedBy === "string" ? rec.updatedBy : undefined,
  };
}

export function toPublicVisualCmsState(
  state: VisualCmsState
): PublicVisualCmsState {
  const { editorPermissions: _omitted, ...publicState } = state;
  return publicState;
}

export function normalizeVisualCmsDraft(
  raw: unknown,
  published: VisualCmsState
): VisualCmsDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const rec = raw as Record<string, unknown>;
  const { slots } = sanitizeCmsSlots(rec.slots);
  return {
    slots,
    navigation: sanitizeNavItems(rec.navigation, published.navigation),
    sections: sanitizeCmsSections(rec.sections),
    announcement: sanitizeCmsAnnouncement(
      rec.announcement,
      published.announcement
    ),
    visualTokens: sanitizeVisualTokens(rec.visualTokens, published.visualTokens),
    baseVersion: Number.isFinite(Number(rec.baseVersion))
      ? Number(rec.baseVersion)
      : published.version,
    draftVersion: Number.isFinite(Number(rec.draftVersion))
      ? Number(rec.draftVersion)
      : 1,
    updatedAt: typeof rec.updatedAt === "string" ? rec.updatedAt : "",
    updatedBy: typeof rec.updatedBy === "string" ? rec.updatedBy : undefined,
    note: typeof rec.note === "string" ? sanitizeCmsText(rec.note, 200) : undefined,
  };
}

export function normalizeVisualCmsRevision(raw: unknown): VisualCmsRevision | null {
  if (!raw || typeof raw !== "object") return null;
  const rec = raw as Record<string, unknown>;
  const version = Number(rec.version);
  if (!Number.isFinite(version) || version < 0) return null;
  const state = normalizeVisualCmsState(rec.state);
  return {
    version,
    savedAt: typeof rec.savedAt === "string" ? rec.savedAt : "",
    savedBy: typeof rec.savedBy === "string" ? rec.savedBy : "Admin",
    note: typeof rec.note === "string" ? sanitizeCmsText(rec.note, 200) : undefined,
    state: {
      slots: state.slots,
      navigation: state.navigation,
      sections: state.sections,
      announcement: state.announcement,
      visualTokens: state.visualTokens,
      editorPermissions: state.editorPermissions,
      updatedAt: state.updatedAt,
      updatedBy: state.updatedBy,
    },
  };
}
