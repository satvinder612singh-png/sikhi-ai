import { sanitizeColorOverrides, type CmsColorOverrides } from "@/lib/design-tokens";
import { sanitizeSafeExternalUrl } from "@/lib/citations";
import { isLocalPicture } from "@/lib/local-picture";
import { publicRecords, sanitizeRecords, type CmsRecords } from "@/lib/collections";
import {
  sanitizeCmsBlock,
  sanitizeCmsPages,
  sanitizeRecycleBin,
  type CmsBlock,
  type CmsPage,
  type CmsRecycleItem,
} from "@/lib/cms-pages";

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
  /** Founder removed this section from the page. It stays recoverable (restore) and never deletes code. */
  removed?: boolean;
  /** A Founder-added section made of plain-text blocks, shown right after `anchor` (another section key). */
  custom?: CmsCustomSection;
}

export interface CmsCustomSection {
  label: string;
  /** Section key this one is placed after in the page. */
  anchor: string;
  blocks: CmsBlock[];
}

export const MAX_CUSTOM_SECTIONS = 40;
export const MAX_CUSTOM_BLOCKS = 24;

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
  /** "main" is the menu at the top of every page. The others are the lists of further links. */
  location: "main" | "header" | "footer" | "both";
  labelPa?: string;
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
  headingFont: "theme" | "serif" | "sans";
  bodyFont: "theme" | "serif" | "sans";
  headingScale: "compact" | "standard" | "large";
  lineHeight: "snug" | "standard" | "relaxed";
  contentWidth: "narrow" | "standard" | "wide";
  backgroundStyle: "theme" | "plain" | "soft-glow";
  borderStyle: "none" | "subtle" | "defined";
  motion: "none" | "subtle" | "standard";
  /** Optional hex overrides; empty = use the active theme's own colours. */
  colors: CmsColorOverrides;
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
  /** Founder-built pages (rendered at /p/<slug>). */
  pages: Record<string, CmsPage>;
  /** The Founder's edits to the site's collections (timeline, sources and so on), by "collection:entry". */
  records: CmsRecords;
  /** Recoverable deletions (pages, navigation items). Staff-only. */
  recycleBin: CmsRecycleItem[];
  version: number;
  /**
   * Unique, never-reused identity of this published version (a new one on every publish, rollback or other change,
   * even when a rollback brings back older content). Older stored states without one read as "legacy-v<version>".
   */
  revisionId: string;
  /** Set when this version was made by rolling back: the version and identity whose content it brought back. */
  restoredFrom?: { version: number; revisionId: string };
  updatedAt: string;
  updatedBy?: string;
}

export type PublicVisualCmsState = Omit<VisualCmsState, "editorPermissions" | "recycleBin">;

export interface VisualCmsDraft {
  slots: Record<string, CmsSlotValue>;
  navigation: CmsNavItem[];
  sections: Record<string, CmsSectionConfig>;
  announcement: CmsAnnouncement;
  visualTokens: CmsVisualTokens;
  pages: Record<string, CmsPage>;
  records: CmsRecords;
  /** The published version (and its unique identity) this draft's content is based on. */
  baseVersion: number;
  basePublishedRevision: string;
  /** Display counter only ("Draft v3"). It restarts when a draft is discarded, so it is NEVER used for checks. */
  draftVersion: number;
  /** Unique, never-reused identity of this saved draft. A new one on every save; discarding and recreating a draft
   *  never brings an old identity back. All draft checks use this. */
  draftRevision: string;
  updatedAt: string;
  updatedBy?: string;
  note?: string;
}

export interface VisualCmsRevision {
  version: number;
  /** Identity of the archived published version. */
  revisionId?: string;
  savedAt: string;
  savedBy: string;
  note?: string;
  state: Omit<VisualCmsState, "version" | "revisionId" | "restoredFrom">;
}

/** A fresh, unique identity for a published version or a saved draft. */
export function newCmsRevisionId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

export const legacyPublishedRevision = (version: number) => `legacy-v${version}`;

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
const MAX_SLOTS = 3000;
const MAX_NAV_ITEMS = 60;
const MAX_SECTIONS = 120;
export const MAX_CMS_PAYLOAD_BYTES = 700_000;

export const DEFAULT_CMS_NAVIGATION: CmsNavItem[] = [
  {
    id: "home",
    label: "Discover",
    sub: "Start here",
    href: "/",
    location: "header",
    visible: true,
    order: 0,
  },
  {
    id: "research",
    label: "Research",
    sub: "Khoji, sources, history, manuscripts and catalogue",
    href: "/khoji",
    location: "header",
    visible: true,
    order: 1,
  },
  {
    id: "learn",
    label: "Education",
    sub: "Lessons, Gurmukhi, dictionary and exhibitions",
    href: "/learn",
    location: "header",
    visible: true,
    order: 2,
  },
  {
    id: "publications",
    label: "Publishing",
    sub: "SikhStacks essays, SikhInterest and writing studio",
    href: "/sikhstacks",
    location: "header",
    visible: true,
    order: 3,
  },
  {
    id: "sangat",
    label: "Collaboration",
    sub: "Sangat dialogue, Q&A and study circles",
    href: "/sangat",
    location: "header",
    visible: true,
    order: 4,
  },
  {
    id: "research-studio",
    label: "Research Studio",
    sub: "Collections, citations and peer review",
    href: "/research",
    location: "footer",
    visible: true,
    order: 5,
  },
  {
    id: "sources",
    label: "Sources",
    sub: "Primary texts and archival references",
    href: "/sources",
    location: "footer",
    visible: true,
    order: 6,
  },
  {
    id: "dictionary",
    label: "Dictionary",
    sub: "Bilingual vocabulary comparisons",
    href: "/dictionary",
    location: "footer",
    visible: true,
    order: 7,
  },
  {
    id: "sikhinterest",
    label: "SikhInterest",
    sub: "Attributed art and curated boards",
    href: "/sikhinterest",
    location: "footer",
    visible: true,
    order: 8,
  },
  {
    id: "qna",
    label: "Questions & answers",
    sub: "Ask the Sangat",
    href: "/qna",
    location: "footer",
    visible: true,
    order: 9,
  },
  {
    id: "circles",
    label: "Study circles",
    sub: "Moderated reading groups",
    href: "/circles",
    location: "footer",
    visible: true,
    order: 10,
  },
  {
    id: "studio",
    label: "Write",
    sub: "Draft and publish research essays",
    href: "/studio",
    location: "footer",
    visible: true,
    order: 11,
  },
];

/** The menu at the top of every page until the Founder changes it. */
export const DEFAULT_MAIN_MENU: CmsNavItem[] = [
  { id: "main-discover", label: "Discover", labelPa: "ਖੋਜੋ", href: "/" },
  { id: "main-research", label: "Research", labelPa: "ਖੋਜ", href: "/khoji" },
  { id: "main-education", label: "Education", labelPa: "ਸਿੱਖਿਆ", href: "/learn" },
  { id: "main-publishing", label: "Publishing", labelPa: "ਪ੍ਰਕਾਸ਼ਨ", href: "/sikhstacks" },
  { id: "main-collaboration", label: "Collaboration", labelPa: "ਸਹਿਯੋਗ", href: "/sangat" },
].map((item, i) => ({ ...item, location: "main", visible: true, order: 100 + i }));
export const mainMenu = (navigation: CmsNavItem[]): CmsNavItem[] => { const own = navigation.filter((n) => n.location === "main"); return own.length ? own : DEFAULT_MAIN_MENU; };

/** The four parts of the site once the new Khoji is open. The logo leads to Discover. What the Founder saved is not touched:
    only the standard names are shown by their new name. A name he wrote himself, a link he added and anything he hid stay as they are. */
const FOUR: Record<string, [string, string]> = { "main-research": ["Khoji", "ਖੋਜੀ"], "main-education": ["Learn", "ਸਿੱਖੋ"], "main-publishing": ["SikhStacks", "ਸਿੱਖਸਟੈਕਸ"], "main-collaboration": ["Sangat", "ਸੰਗਤ"] };
export function fourParts(navigation: CmsNavItem[]): CmsNavItem[] {
  const own = navigation.filter((n) => n.location === "main"), has = new Set(own.map((n) => n.id));
  return [...own, ...DEFAULT_MAIN_MENU.filter((n) => !has.has(n.id) && (!own.length || n.id === "main-collaboration"))].flatMap((n) => {
    const standard = DEFAULT_MAIN_MENU.find((d) => d.id === n.id); if (!standard || standard.label !== n.label || standard.href !== n.href) return [n];
    const name = FOUR[n.id]; return name ? [{ ...n, label: name[0], labelPa: name[1] }] : [];
  });
}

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
  headingFont: "theme",
  bodyFont: "theme",
  headingScale: "standard",
  lineHeight: "standard",
  contentWidth: "standard",
  backgroundStyle: "theme",
  borderStyle: "subtle",
  motion: "subtle",
  colors: {},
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

/**
 * Sections the simplified design hides. This is an explicit, visible setting (never a hidden code default):
 * a NEW site starts with these set to hidden; an EXISTING site keeps them visible until the Founder reviews and
 * applies the site structure update (lib/cms-migrations.ts), which writes the same settings and can be rolled back.
 * Nothing is deleted: "Show again" brings any of them back.
 */
export const SIMPLIFIED_HIDDEN_SECTIONS = ["home.hero", "home.journey", "home.quicklinks", "home.interests", "explore.featured"] as const;

export const DEFAULT_VISUAL_CMS_STATE: VisualCmsState = {
  slots: {},
  navigation: DEFAULT_CMS_NAVIGATION,
  sections: Object.fromEntries(SIMPLIFIED_HIDDEN_SECTIONS.map((k) => [k, { hidden: true }])),
  announcement: DEFAULT_CMS_ANNOUNCEMENT,
  visualTokens: DEFAULT_CMS_VISUAL_TOKENS,
  editorPermissions: DEFAULT_CMS_EDITOR_PERMISSIONS,
  pages: {},
  records: {},
  recycleBin: [],
  version: 0,
  revisionId: "legacy-v0",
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
  if (isLocalPicture(raw)) return raw;
  const trimmed = raw.trim().slice(0, 1000);
  if (!trimmed) return "";
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed.replace(/[\u0000-\u001F\u007F\s<>"]/g, "");
  }
  return sanitizeSafeExternalUrl(trimmed) || "";
}

export const TOKEN_ENUMS = {
  headingFont: ["theme", "serif", "sans"],
  bodyFont: ["theme", "serif", "sans"],
  headingScale: ["compact", "standard", "large"],
  lineHeight: ["snug", "standard", "relaxed"],
  contentWidth: ["narrow", "standard", "wide"],
  backgroundStyle: ["theme", "plain", "soft-glow"],
  borderStyle: ["none", "subtle", "defined"],
  motion: ["none", "subtle", "standard"],
} as const;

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

  const pick = <K extends keyof typeof TOKEN_ENUMS>(key: K) => {
    const v = String(input[key] ?? "");
    return ((TOKEN_ENUMS[key] as readonly string[]).includes(v)
      ? v
      : (fallback as unknown as Record<string, unknown>)[key]) as string;
  };

  return {
    headingFont: pick("headingFont") as CmsVisualTokens["headingFont"],
    bodyFont: pick("bodyFont") as CmsVisualTokens["bodyFont"],
    headingScale: pick("headingScale") as CmsVisualTokens["headingScale"],
    lineHeight: pick("lineHeight") as CmsVisualTokens["lineHeight"],
    contentWidth: pick("contentWidth") as CmsVisualTokens["contentWidth"],
    backgroundStyle: pick("backgroundStyle") as CmsVisualTokens["backgroundStyle"],
    borderStyle: pick("borderStyle") as CmsVisualTokens["borderStyle"],
    motion: pick("motion") as CmsVisualTokens["motion"],
    colors:
      input.colors === undefined
        ? sanitizeColorOverrides(fallback.colors)
        : sanitizeColorOverrides(input.colors),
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
  let customCount = 0;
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
    if (typeof rec.removed === "boolean") {
      cfg.removed = rec.removed;
    }
    const customRaw = rec.custom;
    if (customRaw && typeof customRaw === "object" && !Array.isArray(customRaw)) {
      const c = customRaw as Record<string, unknown>;
      const anchor = typeof c.anchor === "string" ? c.anchor.trim().toLowerCase() : "";
      if (SLOT_KEY_RE.test(anchor) && cleanKey.startsWith("custom.") && customCount < MAX_CUSTOM_SECTIONS) {
        const blocks = (Array.isArray(c.blocks) ? c.blocks : [])
          .slice(0, MAX_CUSTOM_BLOCKS)
          .map((b, i) => sanitizeCmsBlock(b, i))
          .filter((b): b is CmsBlock => b !== null);
        cfg.custom = { label: sanitizeCmsText(c.label, 80) || "Added section", anchor, blocks };
        customCount += 1;
      }
    }
    if (
      cfg.order !== undefined ||
      cfg.hidden !== undefined ||
      cfg.removed !== undefined ||
      cfg.custom !== undefined ||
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
  // Only a missing / malformed value falls back to the defaults. An explicit
  // empty list is the Founder's choice (every item removed) and must stay empty,
  // otherwise deleted menu items would reappear.
  if (!Array.isArray(raw)) {
    return fallback.map((item) => ({ ...item }));
  }
  if (raw.length === 0) return [];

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
      locRaw === "main" || locRaw === "header" || locRaw === "footer" || locRaw === "both"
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
      ...(sanitizeCmsText(rec.labelPa, 60) ? { labelPa: sanitizeCmsText(rec.labelPa, 60) } : {}),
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
      visualTokens: sanitizeVisualTokens(DEFAULT_CMS_VISUAL_TOKENS),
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
    pages: sanitizeCmsPages(rec.pages),
    records: sanitizeRecords(rec.records),
    recycleBin: sanitizeRecycleBin(rec.recycleBin),
    version: Number.isFinite(Number(rec.version)) ? Number(rec.version) : 0,
    revisionId:
      typeof rec.revisionId === "string" && rec.revisionId
        ? rec.revisionId
        : legacyPublishedRevision(Number.isFinite(Number(rec.version)) ? Number(rec.version) : 0),
    ...(rec.restoredFrom && typeof rec.restoredFrom === "object"
      ? {
          restoredFrom: {
            version: Number((rec.restoredFrom as Record<string, unknown>).version) || 0,
            revisionId: String((rec.restoredFrom as Record<string, unknown>).revisionId || ""),
          },
        }
      : {}),
    updatedAt: typeof rec.updatedAt === "string" ? rec.updatedAt : "",
    updatedBy: typeof rec.updatedBy === "string" ? rec.updatedBy : undefined,
  };
}

/**
 * Keys that record which editor made a change (for example `updatedBy`, which
 * holds the editor's email). They are kept in the stored document and in the
 * editor view for audit, and removed at any depth from what visitors receive.
 */
const EDITOR_IDENTITY_KEY =
  /^(?:updated|created|saved|deleted|edited|published|restored|approved|reviewed|uploaded|modified|changed)By$|^(?:editor|author|actor|uploader|owner)(?:Email|Uid|Id)$/;

function withoutEditorIdentity<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => withoutEditorIdentity(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (EDITOR_IDENTITY_KEY.test(key)) continue;
      out[key] = withoutEditorIdentity(child);
    }
    return out as T;
  }
  return value;
}

export function toPublicVisualCmsState(
  state: VisualCmsState
): PublicVisualCmsState {
  const { editorPermissions: _perms, recycleBin: _bin, ...publicState } = state;
  void _perms;
  void _bin;
  return withoutEditorIdentity({
    ...publicState,
    // Hidden pages are not served to the public at all.
    pages: Object.fromEntries(
      Object.entries(state.pages || {}).filter(([, p]) => !p.hidden)
    ),
    records: publicRecords(state.records || {}),
  });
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
    pages: sanitizeCmsPages(rec.pages),
    records: sanitizeRecords(rec.records),
    baseVersion: Number.isFinite(Number(rec.baseVersion))
      ? Number(rec.baseVersion)
      : published.version,
    basePublishedRevision:
      typeof rec.basePublishedRevision === "string" && rec.basePublishedRevision
        ? rec.basePublishedRevision
        : // Older drafts: based on the live version if their base number matches it, otherwise an older one.
          (Number.isFinite(Number(rec.baseVersion)) ? Number(rec.baseVersion) : published.version) === published.version
          ? published.revisionId
          : legacyPublishedRevision(Number(rec.baseVersion)),
    draftVersion: Number.isFinite(Number(rec.draftVersion))
      ? Number(rec.draftVersion)
      : 1,
    draftRevision:
      typeof rec.draftRevision === "string" && rec.draftRevision
        ? rec.draftRevision
        : `legacy-d${Number(rec.draftVersion) || 1}-${typeof rec.updatedAt === "string" ? rec.updatedAt : "0"}`,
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
    ...(typeof rec.revisionId === "string" && rec.revisionId ? { revisionId: rec.revisionId } : {}),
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
      pages: state.pages,
      records: state.records,
      recycleBin: state.recycleBin,
      updatedAt: state.updatedAt,
      updatedBy: state.updatedBy,
    },
  };
}
