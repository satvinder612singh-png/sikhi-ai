/**
 * Site structure update for EXISTING sites (Founder approval required; reversible from History).
 *
 * The redesigned defaults only apply to a NEW site. An existing site keeps its published menu and keeps every
 * section visible, so this planner proposes the smallest change that brings it in line, and nothing else:
 *
 * - Only the menu and the visibility of the sections the simplified design hides are changed. Pages, words, banner,
 *   design, every other section setting, recycle bin, member accounts and posts are never touched.
 * - A section is hidden only if the Founder never chose a visibility for it. A section the Founder explicitly showed,
 *   hid or removed is kept exactly as it is. Hidden sections are not deleted ("Show again" brings them back).
 * - A menu item's label, address or placement is updated ONLY while it still has a value that an earlier version of
 *   the site shipped by default. Anything the Founder renamed, moved or re-pointed is kept exactly as it is.
 * - Visibility is never changed: an item the Founder hid stays hidden, a visible item stays visible.
 * - Custom items are kept untouched and in place.
 * - Only destinations that are new in this update (Heritage, Sangat, Publications) are added. Items the Founder
 *   removed earlier are not brought back.
 *
 * The same pure function runs in the Founder's preview and on the server when applying, and the server refuses to
 * apply if the plan it computes differs from the one the Founder reviewed.
 */
import { canonicalJson } from "@/lib/cms-modes";
import { DEFAULT_CMS_NAVIGATION, SIMPLIFIED_HIDDEN_SECTIONS, type CmsNavItem, type CmsSectionConfig } from "@/lib/visual-cms";
import type { CmsRecycleItem } from "@/lib/cms-pages";

export const STRUCTURE_UPDATE_ID = "structure-2026-12";

/** Values earlier versions of the site shipped as defaults, per menu item id (from this repository's history). */
const PREVIOUS_DEFAULTS: Record<string, { labels: string[]; hrefs: string[]; locations: CmsNavItem["location"][] }> = {
  home: { labels: ["Home"], hrefs: ["/"], locations: ["both", "header"] },
  qna: { labels: ["Ask the Sangat", "Q&A"], hrefs: ["/qna"], locations: ["header"] },
  foundations: { labels: ["Foundations", "Learn"], hrefs: ["/foundations", "/learn"], locations: ["both", "header"] },
  granths: { labels: ["Granths & Kirtan", "Scriptures & Kirtan"], hrefs: ["/granths"], locations: ["both", "header"] },
  matriarchs: { labels: ["Sikh Women"], hrefs: ["/matriarchs"], locations: ["both", "footer"] },
  games: { labels: ["Games"], hrefs: ["/games"], locations: ["both", "footer"] },
  news: { labels: ["Explore", "News & Events"], hrefs: ["/news"], locations: ["both", "header"] },
  explore: { labels: ["Explore"], hrefs: ["/explore"], locations: ["footer"] },
};

/** Destinations introduced by the research-first structure update; only these are ever added. */
const NEW_IN_THIS_UPDATE = new Set(["research", "sangat", "publications"]);

/** Plain names for the sections the simplified design hides (keys: SIMPLIFIED_HIDDEN_SECTIONS). */
export const SECTION_NAMES: Record<(typeof SIMPLIFIED_HIDDEN_SECTIONS)[number], string> = {
  "home.hero": "Homepage: the older large welcome banner",
  "home.journey": "Homepage: the learning journey band",
  "home.quicklinks": "Homepage: the quick links strip",
  "home.interests": "Homepage: the interests picker",
  "explore.featured": "Explore: the two featured cards",
};

export type StructureChange = {
  area: "menu" | "section";
  kind: "add" | "update" | "keep" | "not-added" | "hide";
  id: string;
  label: string;
  detail: string;
};

export interface StructureUpdatePlan {
  id: typeof STRUCTURE_UPDATE_ID;
  upToDate: boolean;
  before: CmsNavItem[];
  after: CmsNavItem[];
  /** The full sections map after the update (only SIMPLIFIED_HIDDEN_SECTIONS entries can differ). */
  sectionsAfter: Record<string, CmsSectionConfig>;
  changes: StructureChange[];
  untouched: string[];
  /** Identifies exactly this plan; the server refuses to apply a plan that differs from the reviewed one. */
  fingerprint: string;
}

const placeName = (l: CmsNavItem["location"]) => (l === "header" ? "top menu" : l === "footer" ? "footer" : "top menu and footer");

export function planStructureUpdate(input: {
  navigation: CmsNavItem[];
  sections: Record<string, CmsSectionConfig>;
  recycleBin?: Pick<CmsRecycleItem, "kind" | "nav">[];
}): StructureUpdatePlan {
  const before = input.navigation.map((n) => ({ ...n }));
  const removedEarlier = new Set(
    (input.recycleBin || []).filter((r) => r.kind === "nav" && r.nav?.id).map((r) => String(r.nav!.id))
  );
  const defaults = new Map(DEFAULT_CMS_NAVIGATION.map((d) => [d.id, d]));
  const changes: StructureChange[] = [];

  // 1. Existing items: update only values that are still an earlier default.
  const after: CmsNavItem[] = before.map((item) => {
    // The menu at the top of the public pages is newer than this update and has its own editor.
    if (item.location === "main") return { ...item };
    const def = defaults.get(item.id);
    const prev = PREVIOUS_DEFAULTS[item.id];
    if (!def || !prev) {
      changes.push({ area: "menu", kind: "keep", id: item.id, label: item.label, detail: "Your own menu item: kept as it is." });
      return { ...item };
    }
    const next = { ...item };
    const notes: string[] = [];
    if (item.label !== def.label && prev.labels.includes(item.label)) {
      next.label = def.label;
      notes.push(`renamed from "${item.label}" to "${def.label}"`);
    }
    if (item.href !== def.href && prev.hrefs.includes(item.href)) {
      next.href = def.href;
      notes.push(`now opens ${def.href} (was ${item.href})`);
    }
    if (item.location !== def.location && prev.locations.includes(item.location)) {
      next.location = def.location;
      notes.push(`moves to the ${placeName(def.location)} (was ${placeName(item.location)})`);
    }
    if (!item.sub && def.sub) {
      next.sub = def.sub;
      notes.push(`gets the short description "${def.sub}" (it had none)`);
    }
    if (notes.length > 0) {
      changes.push({ area: "menu", kind: "update", id: item.id, label: item.label, detail: notes.join("; ") + (item.visible ? "." : ". It stays hidden.") });
    } else {
      changes.push({ area: "menu", kind: "keep", id: item.id, label: item.label, detail: "You changed this item yourself (or it already matches): kept as it is." });
    }
    return next;
  });

  // 2. New destinations, placed right after the default item that precedes them.
  const present = new Set(after.map((n) => n.id));
  for (const def of DEFAULT_CMS_NAVIGATION) {
    if (present.has(def.id)) continue;
    if (!NEW_IN_THIS_UPDATE.has(def.id)) {
      changes.push({ area: "menu", kind: "not-added", id: def.id, label: def.label, detail: "Not in your menu (perhaps removed earlier), so it is not brought back. You can add it under “More links”." });
      continue;
    }
    if (removedEarlier.has(def.id)) {
      changes.push({ area: "menu", kind: "not-added", id: def.id, label: def.label, detail: "You removed this earlier, so it is not added again." });
      continue;
    }
    if (after.filter((n) => n.location !== "main").length >= 20) {
      changes.push({ area: "menu", kind: "not-added", id: def.id, label: def.label, detail: "Your menu is full (20 items), so it was not added." });
      continue;
    }
    const defIdx = DEFAULT_CMS_NAVIGATION.findIndex((d) => d.id === def.id);
    let insertAt = 0;
    for (let k = defIdx - 1; k >= 0; k--) {
      const at = after.findIndex((n) => n.id === DEFAULT_CMS_NAVIGATION[k].id);
      if (at >= 0) { insertAt = at + 1; break; }
    }
    after.splice(insertAt, 0, { ...def });
    present.add(def.id);
    changes.push({
      area: "menu", kind: "add", id: def.id, label: def.label,
      detail: `Added to the ${placeName(def.location)}, opening ${def.href}${def.sub ? `, with the short description "${def.sub}"` : ""}.`,
    });
  }
  const ordered = after.map((n, i) => ({ ...n, order: i }));

  // 3. Sections the simplified design hides: only where the Founder never chose a visibility.
  const sectionsAfter: Record<string, CmsSectionConfig> = { ...input.sections };
  for (const key of SIMPLIFIED_HIDDEN_SECTIONS) {
    const cfg = input.sections[key];
    const name = SECTION_NAMES[key];
    if (cfg?.removed) {
      changes.push({ area: "section", kind: "keep", id: key, label: name, detail: "You removed this section: kept as it is." });
    } else if (cfg?.hidden === true) {
      changes.push({ area: "section", kind: "keep", id: key, label: name, detail: "Already hidden: kept as it is." });
    } else if (cfg?.hidden === false) {
      changes.push({ area: "section", kind: "keep", id: key, label: name, detail: "You chose to show this: it stays visible." });
    } else {
      sectionsAfter[key] = { ...(cfg || {}), hidden: true };
      changes.push({ area: "section", kind: "hide", id: key, label: name, detail: "Will be hidden from visitors. Nothing is deleted; “Show again” brings it back." });
    }
  }

  const upToDate =
    canonicalJson(ordered) === canonicalJson(before.map((n, i) => ({ ...n, order: i }))) &&
    canonicalJson(sectionsAfter) === canonicalJson(input.sections);
  const plan = {
    id: STRUCTURE_UPDATE_ID,
    upToDate,
    before,
    after: ordered,
    sectionsAfter,
    changes,
    untouched: [
      "your pages and their words",
      "the banner and every edited text",
      "design settings, section order and every section you showed, hid or removed yourself",
      "the recycle bin",
      "member accounts, posts, lessons and progress",
    ],
  } as const;
  return { ...plan, changes: [...plan.changes], untouched: [...plan.untouched], fingerprint: fingerprintPlan(ordered, before, sectionsAfter, input.sections) };
}

function fingerprintPlan(after: CmsNavItem[], before: CmsNavItem[], sectionsAfter: unknown, sectionsBefore: unknown): string {
  const s = canonicalJson({ id: STRUCTURE_UPDATE_ID, after, before, sectionsAfter, sectionsBefore });
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/* ----------------------------------------------------------------------------------------------------------------
 * Undo of the update ("Undo menu update"): a narrowly scoped reversal, never a full-site rollback.
 * Applying the update stores exactly what it changed. Undo reverts only those values, and only where each one is
 * still exactly as the update left it. If anything the update touched has been changed since (by anyone), nothing is
 * reverted and the Founder is told which items changed. Every other menu item, section, word, page and draft is left
 * alone.
 * ---------------------------------------------------------------------------------------------------------------- */

const NAV_FIELDS = ["label", "href", "location", "sub"] as const;
type NavField = (typeof NAV_FIELDS)[number];

export interface StructureUpdateRecord {
  id: string;
  status: "applied" | "reverted";
  fromVersion: number;
  appliedVersion: number;
  /** Menu items exactly as written by the update (only items the update added or changed). */
  navAdded: CmsNavItem[];
  navChanged: { id: string; before: Partial<Record<NavField, string>>; after: Partial<Record<NavField, string>> }[];
  /** Section settings the update changed: the previous value (null = no setting) and the value it wrote. */
  sectionsChanged: { key: string; before: CmsSectionConfig | null; after: CmsSectionConfig }[];
  appliedAt: string;
  appliedBy: string;
  revertedAt?: string;
  revertedBy?: string;
  revertedVersion?: number;
}

const pickNav = (n: CmsNavItem) => ({ label: n.label, href: n.href, location: n.location, sub: n.sub || "", visible: n.visible, children: n.children || [] });

/** What the update actually wrote, computed from the state before and the state written. */
export function buildStructureUpdateRecord(args: {
  navBefore: CmsNavItem[];
  navAfter: CmsNavItem[];
  sectionsBefore: Record<string, CmsSectionConfig>;
  sectionsAfter: Record<string, CmsSectionConfig>;
  fromVersion: number;
  appliedVersion: number;
  actor: string;
  nowIso: string;
}): StructureUpdateRecord {
  const beforeById = new Map(args.navBefore.map((n) => [n.id, n]));
  const navAdded: CmsNavItem[] = [];
  const navChanged: StructureUpdateRecord["navChanged"] = [];
  for (const n of args.navAfter) {
    const b = beforeById.get(n.id);
    if (!b) {
      navAdded.push({ ...n });
      continue;
    }
    const before: Partial<Record<NavField, string>> = {};
    const after: Partial<Record<NavField, string>> = {};
    for (const f of NAV_FIELDS) {
      const bv = (b[f] as string | undefined) || "";
      const av = (n[f] as string | undefined) || "";
      if (bv !== av) {
        before[f] = bv;
        after[f] = av;
      }
    }
    if (Object.keys(after).length) navChanged.push({ id: n.id, before, after });
  }
  const keys = new Set([...Object.keys(args.sectionsBefore), ...Object.keys(args.sectionsAfter)]);
  const sectionsChanged: StructureUpdateRecord["sectionsChanged"] = [];
  for (const key of keys) {
    const b = args.sectionsBefore[key];
    const a = args.sectionsAfter[key];
    if (a && canonicalJson(b ?? null) !== canonicalJson(a)) sectionsChanged.push({ key, before: b ? { ...b } : null, after: { ...a } });
  }
  return {
    id: STRUCTURE_UPDATE_ID,
    status: "applied",
    fromVersion: args.fromVersion,
    appliedVersion: args.appliedVersion,
    navAdded,
    navChanged,
    sectionsChanged,
    appliedAt: args.nowIso,
    appliedBy: args.actor,
  };
}

export type StructureReversal =
  | { ok: true; navigation: CmsNavItem[]; sections: Record<string, CmsSectionConfig>; notes: string[] }
  | { ok: false; conflicts: string[] };

/** Reverts only what the update wrote, against the CURRENT published state. Pure; nothing is written here. */
export function planStructureReversal(
  record: StructureUpdateRecord,
  current: { navigation: CmsNavItem[]; sections: Record<string, CmsSectionConfig> }
): StructureReversal {
  const conflicts: string[] = [];
  const notes: string[] = [];
  const byId = new Map(current.navigation.map((n) => [n.id, n]));
  const removeIds = new Set<string>();

  for (const added of record.navAdded) {
    const now = byId.get(added.id);
    if (!now) {
      notes.push(`"${added.label}" was already removed from the menu.`);
      continue;
    }
    if (canonicalJson(pickNav(now)) !== canonicalJson(pickNav(added))) {
      conflicts.push(`Menu item "${now.label}" (added by the update) was changed afterwards.`);
      continue;
    }
    removeIds.add(added.id);
  }

  const fieldReverts = new Map<string, Partial<Record<NavField, string>>>();
  for (const ch of record.navChanged) {
    const now = byId.get(ch.id);
    if (!now) {
      notes.push(`Menu item "${ch.after.label || ch.id}" was removed afterwards, so it stays removed.`);
      continue;
    }
    for (const f of Object.keys(ch.after) as NavField[]) {
      if (((now[f] as string | undefined) || "") !== (ch.after[f] || "")) {
        conflicts.push(`Menu item "${now.label}" was changed afterwards (${f}).`);
      }
    }
    fieldReverts.set(ch.id, ch.before);
  }

  const sections: Record<string, CmsSectionConfig> = { ...current.sections };
  for (const sc of record.sectionsChanged) {
    const now = current.sections[sc.key];
    if (canonicalJson(now ?? null) !== canonicalJson(sc.after)) {
      conflicts.push(`Section "${SECTION_NAMES[sc.key as keyof typeof SECTION_NAMES] || sc.key}" was changed afterwards.`);
      continue;
    }
    if (sc.before === null) delete sections[sc.key];
    else sections[sc.key] = { ...sc.before };
  }

  if (conflicts.length) return { ok: false, conflicts };

  const navigation = current.navigation
    .filter((n) => !removeIds.has(n.id))
    .map((n) => {
      const before = fieldReverts.get(n.id);
      if (!before) return { ...n };
      const next: CmsNavItem = { ...n };
      for (const f of Object.keys(before) as NavField[]) {
        const v = before[f] || "";
        if (f === "sub") {
          if (v) next.sub = v;
          else delete next.sub;
        } else if (f === "location") next.location = v as CmsNavItem["location"];
        else next[f] = v;
      }
      return next;
    })
    .map((n, i) => ({ ...n, order: i }));
  return { ok: true, navigation, sections, notes };
}

export function normalizeStructureUpdateRecord(raw: unknown): StructureUpdateRecord | null {
  const r = raw as Partial<StructureUpdateRecord> | null;
  if (!r || typeof r !== "object" || r.id !== STRUCTURE_UPDATE_ID) return null;
  if (r.status !== "applied" && r.status !== "reverted") return null;
  return {
    id: r.id,
    status: r.status,
    fromVersion: Number(r.fromVersion) || 0,
    appliedVersion: Number(r.appliedVersion) || 0,
    navAdded: Array.isArray(r.navAdded) ? r.navAdded : [],
    navChanged: Array.isArray(r.navChanged) ? r.navChanged : [],
    sectionsChanged: Array.isArray(r.sectionsChanged) ? r.sectionsChanged : [],
    appliedAt: String(r.appliedAt || ""),
    appliedBy: String(r.appliedBy || ""),
    ...(r.revertedAt ? { revertedAt: String(r.revertedAt), revertedBy: String(r.revertedBy || ""), revertedVersion: Number(r.revertedVersion) || 0 } : {}),
  };
}

/** What the editor needs to show the undo button (no stored values). */
export interface StructureUpdateSummary {
  status: "applied" | "reverted";
  appliedVersion: number;
  appliedAt: string;
  appliedBy: string;
}
export function summarizeStructureUpdate(r: StructureUpdateRecord): StructureUpdateSummary {
  return { status: r.status, appliedVersion: r.appliedVersion, appliedAt: r.appliedAt, appliedBy: r.appliedBy };
}
