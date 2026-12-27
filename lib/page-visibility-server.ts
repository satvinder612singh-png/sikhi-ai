import { createElement, Fragment, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { getSafeAdminDb } from "@/lib/firebase/admin";
import { cleanHidden, DEFAULT_HIDDEN_PAGES, insteadOf } from "@/lib/page-visibility";
import { getEpochValidatedPublicCache, setEpochValidatedPublicCache } from "@/lib/public-content-cache";

export const VISIBILITY_DOC = "page_visibility";

export async function readHiddenPages(): Promise<string[]> {
  try {
    const { db } = getSafeAdminDb();
    if (!db) return DEFAULT_HIDDEN_PAGES;
    const { hit, epoch } = await getEpochValidatedPublicCache<string[]>("visual_cms", "hidden-pages");
    if (hit) return hit;
    const snap = await db.collection("site_settings").doc(VISIBILITY_DOC).get(), hidden = cleanHidden(snap.exists ? snap.data()?.hidden : undefined);
    setEpochValidatedPublicCache("visual_cms", "hidden-pages", hidden, epoch, 300_000);
    return hidden;
  } catch {
    return DEFAULT_HIDDEN_PAGES;
  }
}

/** The layout of a page that can be hidden. The server decides, so a hidden page is never sent to anyone. */
export function hideableLayout(page: string) {
  return async function HideablePage({ children }: { children: ReactNode }) {
    const hidden = await readHiddenPages();
    if (hidden.includes(page)) redirect(insteadOf(page, hidden));
    return createElement(Fragment, null, children);
  };
}
