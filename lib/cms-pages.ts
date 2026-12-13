import {
  sanitizeCmsHref,
  sanitizeCmsImageUrl,
  sanitizeCmsText,
  type CmsNavItem,
} from "@/lib/visual-cms";

/**
 * Founder-built pages made from reusable content blocks.
 *
 * Safety model: blocks hold PLAIN TEXT and validated URLs only. There is no
 * HTML, script, embed or style field anywhere, so a page can never carry
 * executable code. No block type renders scripture: verified Gurbani is only
 * shown by the protected canonical components elsewhere in the site.
 */

export const MAX_CMS_PAGES = 40;
export const MAX_BLOCKS_PER_PAGE = 60;
export const MAX_RECYCLE_ITEMS = 50;
export const RECYCLE_RETENTION_DAYS = 30;

export type CmsBlockType =
  | "heading"
  | "paragraph"
  | "image"
  | "button"
  | "callout"
  | "list"
  | "cards"
  | "divider";

export interface CmsCardItem {
  title: string;
  text: string;
  href: string;
  imageUrl: string;
}

export interface CmsBlock {
  id: string;
  type: CmsBlockType;
  text?: string;
  level?: 2 | 3;
  href?: string;
  imageUrl?: string;
  alt?: string;
  tone?: "info" | "note" | "calm";
  items?: string[];
  cards?: CmsCardItem[];
  hiddenOnMobile?: boolean;
  hiddenOnDesktop?: boolean;
}

export type CmsPageTemplateId = "landing" | "article" | "gallery" | "faq" | "blank";

export interface CmsPage {
  id: string;
  slug: string;
  title: string;
  description: string;
  template: CmsPageTemplateId;
  blocks: CmsBlock[];
  hidden: boolean;
  updatedAt: string;
  updatedBy?: string;
}

export interface CmsRecycleItem {
  id: string;
  kind: "page" | "nav";
  label: string;
  deletedAt: string;
  deletedBy: string;
  page?: CmsPage;
  nav?: CmsNavItem;
}

const BLOCK_TYPES = new Set<CmsBlockType>([
  "heading", "paragraph", "image", "button", "callout", "list", "cards", "divider",
]);
const TEMPLATE_IDS = new Set<CmsPageTemplateId>(["landing", "article", "gallery", "faq", "blank"]);
const TONES = new Set(["info", "note", "calm"]);
const ID_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;
export const PAGE_SLUG_RE = /^[a-z0-9][a-z0-9-]{1,59}$/;

function cleanId(raw: unknown, fallback: string): string {
  const v = sanitizeCmsText(raw, 48).toLowerCase().replace(/[^a-z0-9_-]/g, "");
  return ID_RE.test(v) ? v : fallback;
}

export function sanitizeCmsBlock(raw: unknown, index: number): CmsBlock | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const type = String(r.type || "") as CmsBlockType;
  if (!BLOCK_TYPES.has(type)) return null;
  const block: CmsBlock = { id: cleanId(r.id, `b${index + 1}`), type };
  if (r.hiddenOnMobile === true) block.hiddenOnMobile = true;
  if (r.hiddenOnDesktop === true) block.hiddenOnDesktop = true;

  switch (type) {
    case "heading":
      block.text = sanitizeCmsText(r.text, 200);
      block.level = r.level === 3 ? 3 : 2;
      break;
    case "paragraph":
      block.text = sanitizeCmsText(r.text, 4000);
      break;
    case "image":
      block.imageUrl = sanitizeCmsImageUrl(r.imageUrl);
      if (!block.imageUrl) return null;
      block.alt = sanitizeCmsText(r.alt, 200);
      block.text = sanitizeCmsText(r.text, 300); // caption
      break;
    case "button":
      block.text = sanitizeCmsText(r.text, 80);
      block.href = sanitizeCmsHref(r.href);
      if (!block.text || !block.href) return null;
      break;
    case "callout":
      block.text = sanitizeCmsText(r.text, 1200);
      block.tone = TONES.has(String(r.tone)) ? (r.tone as CmsBlock["tone"]) : "info";
      break;
    case "list":
      block.items = (Array.isArray(r.items) ? r.items : [])
        .slice(0, 30)
        .map((i) => sanitizeCmsText(i, 300))
        .filter(Boolean);
      break;
    case "cards":
      block.cards = (Array.isArray(r.cards) ? r.cards : [])
        .slice(0, 12)
        .map((c) => {
          const cr = (c && typeof c === "object" ? c : {}) as Record<string, unknown>;
          return {
            title: sanitizeCmsText(cr.title, 120),
            text: sanitizeCmsText(cr.text, 500),
            href: sanitizeCmsHref(cr.href),
            imageUrl: sanitizeCmsImageUrl(cr.imageUrl),
          };
        })
        .filter((c) => c.title);
      break;
    case "divider":
      break;
  }
  return block;
}

export function sanitizeCmsPage(raw: unknown, actor?: string): CmsPage | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const slug = sanitizeCmsText(r.slug, 60).toLowerCase();
  if (!PAGE_SLUG_RE.test(slug)) return null;
  const title = sanitizeCmsText(r.title, 160);
  if (!title) return null;
  const seen = new Set<string>();
  const blocks: CmsBlock[] = [];
  for (const [i, b] of (Array.isArray(r.blocks) ? r.blocks : []).slice(0, MAX_BLOCKS_PER_PAGE).entries()) {
    const clean = sanitizeCmsBlock(b, i);
    if (!clean) continue;
    let id = clean.id;
    while (seen.has(id)) id = `${clean.id}-${seen.size}`;
    seen.add(id);
    blocks.push({ ...clean, id });
  }
  return {
    id: cleanId(r.id, `page-${slug}`),
    slug,
    title,
    description: sanitizeCmsText(r.description, 300),
    template: TEMPLATE_IDS.has(r.template as CmsPageTemplateId) ? (r.template as CmsPageTemplateId) : "blank",
    blocks,
    hidden: r.hidden === true,
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt.slice(0, 40) : "",
    updatedBy: actor ?? (typeof r.updatedBy === "string" ? r.updatedBy.slice(0, 120) : undefined),
  };
}

/** Keyed by slug; duplicate slugs keep the first. */
export function sanitizeCmsPages(raw: unknown, actor?: string): Record<string, CmsPage> {
  const out: Record<string, CmsPage> = {};
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object"
      ? Object.values(raw as Record<string, unknown>)
      : [];
  for (const item of list.slice(0, MAX_CMS_PAGES * 2)) {
    if (Object.keys(out).length >= MAX_CMS_PAGES) break;
    const page = sanitizeCmsPage(item, actor);
    if (page && !out[page.slug]) out[page.slug] = page;
  }
  return out;
}

export function sanitizeRecycleBin(raw: unknown): CmsRecycleItem[] {
  if (!Array.isArray(raw)) return [];
  const out: CmsRecycleItem[] = [];
  for (const item of raw.slice(0, MAX_RECYCLE_ITEMS)) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const kind = r.kind === "nav" ? "nav" : r.kind === "page" ? "page" : null;
    if (!kind) continue;
    const entry: CmsRecycleItem = {
      id: cleanId(r.id, `rb-${out.length + 1}`),
      kind,
      label: sanitizeCmsText(r.label, 160),
      deletedAt: typeof r.deletedAt === "string" ? r.deletedAt.slice(0, 40) : "",
      deletedBy: sanitizeCmsText(r.deletedBy, 120),
    };
    if (kind === "page") {
      const page = sanitizeCmsPage(r.page);
      if (!page) continue;
      entry.page = page;
    } else {
      const n = r.nav as Record<string, unknown> | undefined;
      if (!n || typeof n !== "object") continue;
      const href = sanitizeCmsHref(n.href);
      const label = sanitizeCmsText(n.label, 60);
      if (!href || !label) continue;
      entry.nav = {
        id: cleanId(n.id, `nav-restored-${out.length + 1}`),
        label,
        sub: sanitizeCmsText(n.sub, 120) || undefined,
        href,
        location: n.location === "footer" || n.location === "both" ? n.location : "header",
        visible: n.visible !== false,
        order: Number.isFinite(Number(n.order)) ? Number(n.order) : 999,
      };
    }
    out.push(entry);
  }
  return out;
}

/** Drops items older than the retention window. Pure; `now` injectable for tests. */
export function pruneRecycleBin(items: CmsRecycleItem[], now = Date.now()): CmsRecycleItem[] {
  const cutoff = now - RECYCLE_RETENTION_DAYS * 86_400_000;
  return items
    .filter((i) => {
      const t = Date.parse(i.deletedAt);
      return Number.isFinite(t) ? t >= cutoff : true;
    })
    .slice(0, MAX_RECYCLE_ITEMS);
}

/**
 * Computes which pages / navigation items were removed between two states and
 * returns recycle-bin entries for them (so deletion is always recoverable).
 */
export function collectRemovedForRecycle(
  before: { pages: Record<string, CmsPage>; navigation: CmsNavItem[] },
  after: { pages: Record<string, CmsPage>; navigation: CmsNavItem[] },
  actor: string,
  nowIso: string
): CmsRecycleItem[] {
  const items: CmsRecycleItem[] = [];
  for (const [slug, page] of Object.entries(before.pages)) {
    if (!after.pages[slug]) {
      items.push({
        id: cleanId(`rb-${Date.parse(nowIso) || 0}-${slug}`, `rb-${slug}`),
        kind: "page",
        label: page.title,
        deletedAt: nowIso,
        deletedBy: actor,
        page,
      });
    }
  }
  const afterIds = new Set(after.navigation.map((n) => n.id));
  for (const nav of before.navigation) {
    if (!afterIds.has(nav.id)) {
      items.push({
        id: cleanId(`rb-${Date.parse(nowIso) || 0}-${nav.id}`, `rb-${nav.id}`),
        kind: "nav",
        label: nav.label,
        deletedAt: nowIso,
        deletedBy: actor,
        nav,
      });
    }
  }
  return items;
}

/* ------------------------------------------------------------- templates */

export interface CmsPageTemplate {
  id: CmsPageTemplateId;
  label: string;
  description: string;
  blocks: CmsBlock[];
}

export const CMS_PAGE_TEMPLATES: CmsPageTemplate[] = [
  {
    id: "blank",
    label: "Blank page",
    description: "Start empty and add blocks.",
    blocks: [],
  },
  {
    id: "landing",
    label: "Landing page",
    description: "Introduction, key points and a call to action.",
    blocks: [
      { id: "intro-h", type: "heading", level: 2, text: "Page heading" },
      { id: "intro-p", type: "paragraph", text: "Write a short, welcoming introduction here." },
      { id: "points", type: "cards", cards: [
        { title: "First point", text: "Describe it briefly.", href: "", imageUrl: "" },
        { title: "Second point", text: "Describe it briefly.", href: "", imageUrl: "" },
        { title: "Third point", text: "Describe it briefly.", href: "", imageUrl: "" },
      ] },
      { id: "cta", type: "button", text: "Learn more", href: "/" },
    ],
  },
  {
    id: "article",
    label: "Article",
    description: "Long-form reading page.",
    blocks: [
      { id: "title", type: "heading", level: 2, text: "Article title" },
      { id: "lead", type: "callout", tone: "calm", text: "A one-sentence summary for readers." },
      { id: "body", type: "paragraph", text: "Write the article here. Add sources as a list below." },
      { id: "sources-h", type: "heading", level: 3, text: "Sources" },
      { id: "sources", type: "list", items: ["Add a source reference"] },
    ],
  },
  {
    id: "gallery",
    label: "Gallery",
    description: "Image-led cards.",
    blocks: [
      { id: "g-h", type: "heading", level: 2, text: "Gallery" },
      { id: "g-cards", type: "cards", cards: [
        { title: "Item one", text: "", href: "", imageUrl: "" },
        { title: "Item two", text: "", href: "", imageUrl: "" },
      ] },
    ],
  },
  {
    id: "faq",
    label: "Questions and answers",
    description: "Frequently asked questions list.",
    blocks: [
      { id: "faq-h", type: "heading", level: 2, text: "Frequently asked questions" },
      { id: "q1", type: "heading", level: 3, text: "Question one?" },
      { id: "a1", type: "paragraph", text: "Answer one." },
    ],
  },
];

/**
 * Removes permanently purged content from an archived state so that neither a
 * revision view nor a rollback can bring it back. A page slug or menu id that
 * is live again today is a different, newer item, so it is left alone.
 */
export function scrubPurgedFromArchivedState<
  S extends { pages?: Record<string, CmsPage>; navigation?: CmsNavItem[]; recycleBin?: CmsRecycleItem[] }
>(state: S, purged: CmsRecycleItem[], livePageSlugs: Set<string>, liveNavIds: Set<string>): { state: S; changed: boolean } {
  const purgedIds = new Set(purged.map((p) => p.id));
  const pageSlugs = new Set(
    purged.filter((p) => p.kind === "page" && p.page && !livePageSlugs.has(p.page.slug)).map((p) => p.page!.slug)
  );
  const navIds = new Set(
    purged.filter((p) => p.kind === "nav" && p.nav && !liveNavIds.has(p.nav.id)).map((p) => p.nav!.id)
  );
  let changed = false;
  const next: S = { ...state };
  if (state.recycleBin) {
    // Older bin snapshots of the same page / menu item (a different deletion of
    // the same content) are removed too, not just the entry with the same id.
    const bin = state.recycleBin.filter(
      (i) =>
        !purgedIds.has(i.id) &&
        !(i.kind === "page" && i.page && pageSlugs.has(i.page.slug)) &&
        !(i.kind === "nav" && i.nav && navIds.has(i.nav.id))
    );
    if (bin.length !== state.recycleBin.length) { next.recycleBin = bin; changed = true; }
  }
  if (state.pages) {
    const pages = Object.fromEntries(Object.entries(state.pages).filter(([slug]) => !pageSlugs.has(slug)));
    if (Object.keys(pages).length !== Object.keys(state.pages).length) { next.pages = pages; changed = true; }
  }
  if (state.navigation) {
    const nav = state.navigation.filter((n) => !navIds.has(n.id));
    if (nav.length !== state.navigation.length) { next.navigation = nav; changed = true; }
  }
  return { state: next, changed };
}
