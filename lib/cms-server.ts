import { headers } from "next/headers";
import { getSafeAdminDb, getVerifiedUserWithRole } from "@/lib/firebase/admin";
import { sanitizeCmsPages, type CmsPage } from "@/lib/cms-pages";
import {
  getEpochValidatedPublicCache,
  setEpochValidatedPublicCache,
} from "@/lib/public-content-cache";
import {
  DEFAULT_VISUAL_CMS_STATE,
  normalizeVisualCmsState,
  type VisualCmsState,
} from "@/lib/visual-cms";

const PUBLISHED_DOC_ID = "visual_cms";

/** Epoch-validated read of the published CMS state (shared by the API and server pages). */
export async function readPublishedCmsState(
  bypassCache = false
): Promise<{
  state: VisualCmsState;
  epoch: number | null;
  fallback: boolean;
}> {
  if (!bypassCache) {
    const { hit } = await getEpochValidatedPublicCache<VisualCmsState>(
      "visual_cms",
      "published"
    );
    if (hit) {
      return { state: hit, epoch: null, fallback: false };
    }
  }

  const { db } = getSafeAdminDb();
  if (!db) {
    return {
      state: normalizeVisualCmsState(DEFAULT_VISUAL_CMS_STATE),
      epoch: null,
      fallback: true,
    };
  }

  const { epoch } = await getEpochValidatedPublicCache<VisualCmsState>(
    "visual_cms",
    "published"
  );
  const snap = await db.collection("site_settings").doc(PUBLISHED_DOC_ID).get();
  const state = normalizeVisualCmsState(snap.exists ? snap.data() : null);

  setEpochValidatedPublicCache("visual_cms", "published", state, epoch, 300_000);
  return { state, epoch, fallback: false };
}

/**
 * Draft/hidden page preview for signed-in editors ONLY (Founder or Page Editor).
 * Returns the page from the unpublished draft, or a hidden published page, or
 * null for everyone else (guests, members, scholars), so unpublished pages are
 * never exposed publicly. The caller must render this response uncached.
 */
export async function readEditorPreviewPage(slug: string): Promise<CmsPage | null> {
  try {
    const h = await headers();
    const req = new Request("https://preview.internal/", { headers: h });
    const auth = await getVerifiedUserWithRole(req);
    if (!auth.user || auth.isRestricted || !(auth.isAdmin || auth.isPageEditor)) return null;
    const { db } = getSafeAdminDb();
    if (!db) return null;
    const [draftSnap, pubSnap] = await Promise.all([
      db.collection("site_settings").doc("visual_cms_draft").get(),
      db.collection("site_settings").doc(PUBLISHED_DOC_ID).get(),
    ]);
    const fromDraft = draftSnap.exists ? sanitizeCmsPages((draftSnap.data() as Record<string, unknown>)?.pages)[slug] : undefined;
    if (fromDraft) return fromDraft;
    const fromPublished = pubSnap.exists ? sanitizeCmsPages((pubSnap.data() as Record<string, unknown>)?.pages)[slug] : undefined;
    return fromPublished ?? null;
  } catch {
    return null;
  }
}
