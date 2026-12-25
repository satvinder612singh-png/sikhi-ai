import type { CmsPage } from "@/lib/cms-pages";
import type { CmsRecords } from "@/lib/collections";
import type {
  CmsAnnouncement,
  CmsEditorCapabilities,
  CmsNavItem,
  CmsSectionConfig,
  CmsSlotValue,
  CmsVisualTokens,
} from "@/lib/visual-cms";

/**
 * Editing modes. The browser shows one mode at a time, but the SERVER decides
 * what a request may change: it diffs the incoming content against the published
 * state, works out which areas changed, and checks both the caller's role and the
 * mode the request declares.
 *
 *  Content    - words, images, links, page block content, announcement
 *  Design     - section layout, visual tokens
 *  Management - navigation, page structure (create/delete/reorder/template),
 *               import/export, restore, permissions
 */
export type CmsMode = "content" | "design" | "management";
export const CMS_MODES: CmsMode[] = ["content", "design", "management"];

export type CmsArea =
  | "slots"
  | "announcement"
  | "pageContent"
  | "sections"
  | "tokens"
  | "navigation"
  | "pageStructure"
  | "records";

export const AREA_MODE: Record<CmsArea, CmsMode> = {
  slots: "content",
  announcement: "content",
  pageContent: "content",
  sections: "design",
  tokens: "design",
  navigation: "management",
  pageStructure: "management",
  records: "content",
};

export interface CmsComparable {
  slots: Record<string, CmsSlotValue>;
  announcement: CmsAnnouncement;
  sections: Record<string, CmsSectionConfig>;
  visualTokens: CmsVisualTokens;
  navigation: CmsNavItem[];
  pages: Record<string, CmsPage>;
  records?: CmsRecords;
}

export function isCmsMode(v: unknown): v is CmsMode {
  return v === "content" || v === "design" || v === "management";
}

function stripStamps(slots: Record<string, CmsSlotValue> | CmsRecords) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(slots)) {
    const { updatedAt: _a, updatedBy: _b, ...rest } = v;
    void _a;
    void _b;
    out[k] = rest;
  }
  return out;
}

function stripPageStamps(p: CmsPage) {
  const { updatedAt: _a, updatedBy: _b, ...rest } = p;
  void _a;
  void _b;
  return rest;
}

/** JSON with recursively sorted keys and no undefined values: key order never matters. */
export function canonicalJson(value: unknown): string {
  const norm = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(norm);
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(v as Record<string, unknown>).sort()) {
        const x = (v as Record<string, unknown>)[k];
        if (x !== undefined) out[k] = norm(x);
      }
      return out;
    }
    return v;
  };
  return JSON.stringify(norm(value));
}

const same = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b);

function pageStructure(p: CmsPage) {
  return {
    id: p.id,
    slug: p.slug,
    template: p.template,
    hidden: p.hidden,
    blocks: p.blocks.map((b) => [b.id, b.type]),
  };
}

/** Which areas differ between the published state and an incoming change. */
export function changedAreas(published: CmsComparable, incoming: CmsComparable): CmsArea[] {
  const areas: CmsArea[] = [];
  if (!same(stripStamps(published.slots), stripStamps(incoming.slots))) areas.push("slots");
  if (!same(published.announcement, incoming.announcement)) areas.push("announcement");
  if (!same(published.sections, incoming.sections)) areas.push("sections");
  if (!same(published.visualTokens, incoming.visualTokens)) areas.push("tokens");
  if (!same(published.navigation, incoming.navigation)) areas.push("navigation");
  if (!same(stripStamps(published.records ?? {}), stripStamps(incoming.records ?? {}))) areas.push("records");

  const pubSlugs = Object.keys(published.pages).sort();
  const incSlugs = Object.keys(incoming.pages).sort();
  let structural = !same(pubSlugs, incSlugs);
  let content = false;
  if (!structural) {
    for (const slug of pubSlugs) {
      const a = published.pages[slug];
      const b = incoming.pages[slug];
      if (!same(pageStructure(a), pageStructure(b))) {
        structural = true;
        break;
      }
      if (!same(stripPageStamps(a), stripPageStamps(b))) content = true;
    }
  }
  if (structural) areas.push("pageStructure");
  else if (content) areas.push("pageContent");
  return areas;
}

export type CmsAuthorization =
  | { ok: true; areas: CmsArea[] }
  | { ok: false; status: 403; error: string; areas: CmsArea[] };

/**
 * Role rules (unchanged for existing features):
 *  - Founders may change everything.
 *  - Page Editors may change content and section layout; navigation only when the
 *    Founder allowed it; visual tokens only when the Founder allowed it; page
 *    structure never.
 * Mode rule: when the request declares a mode, it may only touch that mode's areas.
 */
export function authorizeCmsChange(
  caps: Pick<CmsEditorCapabilities, "isFounder" | "canEditNavigation" | "canEditDesignTokens">,
  areas: CmsArea[],
  declaredMode?: unknown
): CmsAuthorization {
  if (declaredMode !== undefined && declaredMode !== null && !isCmsMode(declaredMode)) {
    return { ok: false, status: 403, error: "Unknown editing mode.", areas };
  }
  if (isCmsMode(declaredMode)) {
    const outside = areas.filter((a) => AREA_MODE[a] !== declaredMode);
    if (outside.length > 0) {
      return {
        ok: false,
        status: 403,
        error: `These changes belong to a different editing mode (${[...new Set(outside.map((a) => AREA_MODE[a]))].join(", ")}). Switch mode and save again.`,
        areas,
      };
    }
  }
  if (!caps.isFounder) {
    if (areas.includes("pageStructure")) {
      return { ok: false, status: 403, error: "Forbidden: Only Founders can create, delete, reorder or re-template pages.", areas };
    }
    if (areas.includes("navigation") && !caps.canEditNavigation) {
      return { ok: false, status: 403, error: "Forbidden: Navigation editing is currently restricted to Founders.", areas };
    }
    if (areas.includes("records")) {
      return { ok: false, status: 403, error: "Forbidden: Only the Founder can change the timeline, sources and other collections.", areas };
    }
    if (areas.includes("tokens") && !caps.canEditDesignTokens) {
      return { ok: false, status: 403, error: "Forbidden: Visual design tokens are currently restricted to Founders.", areas };
    }
  }
  return { ok: true, areas };
}
