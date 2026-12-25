/**
 * "Put my changes on top of the latest version" (an explicit re-base, chosen by the editor after a conflict).
 *
 * Three-way merge of the editor's working copy:
 *   base   = what this editor's changes were made on (what it loaded),
 *   mine   = the editor's current working copy,
 *   theirs = the latest saved state (draft, or live site).
 * Per item (each word slot, section, page, menu item, design setting, the banner):
 *   - changed only by me      -> mine
 *   - changed only by them    -> theirs (their newer published change is kept)
 *   - changed by both, same   -> that value
 *   - changed by both, differ -> mine, and it is listed so the editor can review it before saving
 * Pure and deterministic; nothing is saved here.
 */
import { canonicalJson } from "@/lib/cms-modes";
import type { CmsNavItem, VisualCmsState } from "@/lib/visual-cms";

export type CmsContent = Pick<VisualCmsState, "slots" | "navigation" | "sections" | "announcement" | "visualTokens" | "pages"> & Partial<Pick<VisualCmsState, "records">>;

export interface RebaseResult<T extends CmsContent> {
  merged: T;
  /** Items both sides changed differently; "mine" was kept. Plain descriptions. */
  bothChanged: string[];
  /** How many items this editor had changed (carried over). */
  mineCount: number;
}

const same = (a: unknown, b: unknown) => canonicalJson(a ?? null) === canonicalJson(b ?? null);

function mergeMap<V>(
  base: Record<string, V> | undefined,
  mine: Record<string, V> | undefined,
  theirs: Record<string, V> | undefined,
  label: (key: string) => string,
  out: { both: string[]; mine: number }
): Record<string, V> {
  const b = base || {};
  const m = mine || {};
  const t = theirs || {};
  const result: Record<string, V> = {};
  const keys = new Set([...Object.keys(b), ...Object.keys(m), ...Object.keys(t)]);
  for (const k of [...keys].sort()) {
    const mineChanged = !same(m[k], b[k]);
    const theirsChanged = !same(t[k], b[k]);
    let v: V | undefined;
    if (mineChanged) {
      out.mine++;
      v = m[k];
      if (theirsChanged && !same(m[k], t[k])) out.both.push(label(k));
    } else {
      v = t[k];
    }
    if (v !== undefined) result[k] = v;
  }
  return result;
}

function mergeNavigation(base: CmsNavItem[], mine: CmsNavItem[], theirs: CmsNavItem[], out: { both: string[]; mine: number }): CmsNavItem[] {
  const byId = (list: CmsNavItem[]) => Object.fromEntries(list.map((n) => [n.id, { ...n, order: 0 }]));
  const merged = mergeMap(byId(base), byId(mine), byId(theirs), (id) => `Menu item "${(mine.find((n) => n.id === id) || theirs.find((n) => n.id === id))?.label || id}"`, out);
  const order = (list: CmsNavItem[]) => list.map((n) => n.id).join("|");
  const mineReordered = order(mine) !== order(base);
  if (mineReordered) out.mine++;
  const first = mineReordered ? mine : theirs;
  const second = mineReordered ? theirs : mine;
  const ids: string[] = [];
  for (const n of [...first, ...second]) if (merged[n.id] && !ids.includes(n.id)) ids.push(n.id);
  return ids.map((id, i) => ({ ...merged[id], order: i }));
}

export function rebaseCmsContent<T extends CmsContent>(base: CmsContent, mine: T, theirs: CmsContent): RebaseResult<T> {
  const out = { both: [] as string[], mine: 0 };
  const slots = mergeMap(base.slots, mine.slots, theirs.slots, (k) => `Text "${k}"`, out);
  const sections = mergeMap(base.sections, mine.sections, theirs.sections, (k) => `Section "${k}"`, out);
  const pages = mergeMap(base.pages, mine.pages, theirs.pages, (k) => `Page "/p/${k}"`, out);
  const records = mergeMap(base.records, mine.records, theirs.records, (k) => `Entry "${k}"`, out);
  const visualTokens = mergeMap(
    base.visualTokens as unknown as Record<string, unknown>,
    mine.visualTokens as unknown as Record<string, unknown>,
    theirs.visualTokens as unknown as Record<string, unknown>,
    (k) => `Design setting "${k}"`,
    out
  ) as unknown as T["visualTokens"];
  let announcement = theirs.announcement;
  if (!same(mine.announcement, base.announcement)) {
    out.mine++;
    announcement = mine.announcement;
    if (!same(theirs.announcement, base.announcement) && !same(mine.announcement, theirs.announcement)) out.both.push("The banner");
  }
  const navigation = mergeNavigation(base.navigation || [], mine.navigation || [], theirs.navigation || [], out);
  return {
    merged: { ...mine, slots, sections, pages, visualTokens, announcement, navigation, ...(base.records || mine.records || theirs.records ? { records } : {}) },
    bothChanged: out.both,
    mineCount: out.mine,
  };
}
