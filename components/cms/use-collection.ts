"use client";

import { useMemo } from "react";
import { useVisualCms } from "@/components/cms/visual-cms-provider";
import { applyRecords } from "@/lib/collections";
import { useHiddenPages } from "@/components/cms/hidden-pages";
import { isClosedHref } from "@/lib/page-visibility";
import { groupsWith, SITE_LINKS } from "@/lib/site-structure";

/** A collection as it should be shown: the built-in entries with the Founder's changes. While editing, hidden ones are shown too. */
export function useCollection<T extends { id: string }>(id: string, defaults: readonly T[]): T[] {
  const { records, editMode } = useVisualCms();
  return useMemo(() => applyRecords(id, defaults, records, editMode ? "hidden" : "shown"), [id, defaults, records, editMode]);
}
/** The links under each menu item, with the Founder’s changes. */
export function useSiteLinks() {
  const links = useCollection("links", SITE_LINKS), closed = useHiddenPages();
  return useMemo(() => { const open = links.filter((l) => l.href && !isClosedHref(l.href, closed)); return { links: open, groups: groupsWith(open) }; }, [links, closed]);
}
/** Marks an element as one entry, so the Founder gets its controls. Visitors are not affected. */
export const entry = (collection: string, id: string) => ({ "data-edit-record": `${collection}:${id}` });
