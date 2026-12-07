import { NextRequest, NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  getVerifiedUserWithRole,
  writeServerModerationLog,
} from "@/lib/firebase/admin";
import {
  addCacheEpochBumpToBatch,
  clearLocalPublicContentCache,
  getEpochValidatedPublicCache,
  setEpochValidatedPublicCache,
} from "@/lib/public-content-cache";
import {
  DEFAULT_VISUAL_CMS_STATE,
  MAX_CMS_PAYLOAD_BYTES,
  estimateUtf8Bytes,
  normalizeVisualCmsDraft,
  normalizeVisualCmsRevision,
  normalizeVisualCmsState,
  sanitizeCmsAnnouncement,
  sanitizeCmsSections,
  sanitizeCmsSlots,
  sanitizeCmsText,
  sanitizeEditorPermissions,
  sanitizeNavItems,
  sanitizeVisualTokens,
  toPublicVisualCmsState,
  type CmsEditorCapabilities,
  type VisualCmsDraft,
  type VisualCmsRevision,
  type VisualCmsState,
} from "@/lib/visual-cms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PUBLISHED_DOC_ID = "visual_cms";
const DRAFT_DOC_ID = "visual_cms_draft";
const MAX_REVISIONS = 25;

function buildCapabilities(
  role: string,
  isFounder: boolean,
  published: VisualCmsState
): CmsEditorCapabilities {
  const perms = published.editorPermissions;
  return {
    role,
    isFounder,
    canEdit: true,
    canPublish: isFounder || perms.pageEditorCanPublish,
    canEditNavigation: isFounder || perms.pageEditorCanEditNavigation,
    canEditDesignTokens: isFounder || perms.pageEditorCanEditDesignTokens,
    canManagePermissions: isFounder,
  };
}

async function readPublishedCmsState(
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

function navChanged(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) !== JSON.stringify(b);
}

function tokensChanged(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) !== JSON.stringify(b);
}

async function pruneExcessRevisions(
  pubRef: FirebaseFirestore.DocumentReference
): Promise<VisualCmsRevision[]> {
  const revSnap = await pubRef
    .collection("revisions")
    .orderBy("version", "desc")
    .limit(MAX_REVISIONS + 20)
    .get();

  const kept: VisualCmsRevision[] = [];
  const toDelete: FirebaseFirestore.DocumentReference[] = [];
  revSnap.docs.forEach((docSnap, idx) => {
    if (idx < MAX_REVISIONS) {
      const parsed = normalizeVisualCmsRevision(docSnap.data());
      if (parsed) kept.push(parsed);
    } else {
      toDelete.push(docSnap.ref);
    }
  });

  if (toDelete.length > 0 && pubRef.firestore) {
    const pruneBatch = pubRef.firestore.batch();
    for (const ref of toDelete) pruneBatch.delete(ref);
    await pruneBatch.commit().catch(() => {});
  }
  return kept;
}

/**
 * GET /api/cms
 * - Default (public): returns epoch-cached published visual CMS state (zero draft/private data).
 * - `?mode=editor`: requires verified `founder` or `page_editor` and returns published, draft,
 *   revision history, and server-computed capabilities.
 */
export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get("mode");
  const bypassCache = req.nextUrl.searchParams.get("fresh") === "1" || mode === "editor";

  if (mode !== "editor") {
    try {
      const { state, fallback } = await readPublishedCmsState(bypassCache);
      return NextResponse.json(
        {
          ok: true,
          published: toPublicVisualCmsState(state),
          ...(fallback ? { fallback: true } : {}),
        },
        {
          headers: {
            "Cache-Control": "public, max-age=30, stale-while-revalidate=120",
          },
        }
      );
    } catch {
      return NextResponse.json(
        {
          ok: true,
          published: toPublicVisualCmsState(
            normalizeVisualCmsState(DEFAULT_VISUAL_CMS_STATE)
          ),
          fallback: true,
        },
        { headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }
  }

  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }
  if (auth.isRestricted || (!auth.isAdmin && !auth.isPageEditor)) {
    return NextResponse.json(
      {
        ok: false,
        error: "Forbidden: Visual CMS editor access requires Founder or Page & Content Editor role.",
      },
      { status: 403 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: error || "Firestore is unavailable." },
      { status: 503 }
    );
  }

  try {
    const publishedSnap = await db.collection("site_settings").doc(PUBLISHED_DOC_ID).get();
    const published = normalizeVisualCmsState(
      publishedSnap.exists ? publishedSnap.data() : null
    );
    const draftSnap = await db.collection("site_settings").doc(DRAFT_DOC_ID).get();
    const draft = draftSnap.exists
      ? normalizeVisualCmsDraft(draftSnap.data(), published)
      : null;

    const revSnap = await db
      .collection("site_settings")
      .doc(PUBLISHED_DOC_ID)
      .collection("revisions")
      .orderBy("version", "desc")
      .limit(MAX_REVISIONS)
      .get();

    const revisions: VisualCmsRevision[] = [];
    for (const docSnap of revSnap.docs) {
      const parsed = normalizeVisualCmsRevision(docSnap.data());
      if (parsed) revisions.push(parsed);
    }

    return NextResponse.json(
      {
        ok: true,
        published,
        draft,
        revisions,
        capabilities: buildCapabilities(auth.role, auth.isAdmin, published),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Could not load Visual CMS editor state.",
      },
      { status: 503 }
    );
  }
}

/**
 * POST /api/cms
 * Server-enforced actions: `save_draft`, `publish`, `discard_draft`, `rollback`, `update_permissions`.
 */
export async function POST(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }
  if (auth.isRestricted || (!auth.isAdmin && !auth.isPageEditor)) {
    return NextResponse.json(
      {
        ok: false,
        error: "Forbidden: Visual CMS writes require Founder or Page & Content Editor role.",
      },
      { status: 403 }
    );
  }

  const { db, error } = getSafeAdminDb();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: error || "Firestore is unavailable." },
      { status: 503 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const action = String(body.action || "").trim();
  const actor = (auth.user.email || auth.user.id).slice(0, 120);
  const nowIso = new Date().toISOString();

  try {
    const pubRef = db.collection("site_settings").doc(PUBLISHED_DOC_ID);
    const draftRef = db.collection("site_settings").doc(DRAFT_DOC_ID);
    const pubSnap = await pubRef.get();
    const published = normalizeVisualCmsState(pubSnap.exists ? pubSnap.data() : null);
    const capabilities = buildCapabilities(auth.role, auth.isAdmin, published);

    if (action === "save_draft") {
      const { slots, rejectedKeys } = sanitizeCmsSlots(body.slots, actor);
      if (rejectedKeys.length > 0) {
        return NextResponse.json(
          {
            ok: false,
            error: `Canonical or security-protected keys cannot be edited via Visual CMS: ${rejectedKeys.join(", ")}`,
          },
          { status: 400 }
        );
      }

      const incomingNav = sanitizeNavItems(body.navigation, published.navigation);
      const incomingSections = sanitizeCmsSections(
        body.sections !== undefined ? body.sections : published.sections
      );
      const incomingAnnouncement = sanitizeCmsAnnouncement(
        body.announcement,
        published.announcement
      );
      const incomingTokens = sanitizeVisualTokens(
        body.visualTokens,
        published.visualTokens
      );

      if (!capabilities.canEditNavigation && navChanged(incomingNav, published.navigation)) {
        return NextResponse.json(
          {
            ok: false,
            error: "Forbidden: Navigation editing is currently restricted to Founders.",
          },
          { status: 403 }
        );
      }
      if (
        !capabilities.canEditDesignTokens &&
        tokensChanged(incomingTokens, published.visualTokens)
      ) {
        return NextResponse.json(
          {
            ok: false,
            error: "Forbidden: Visual design tokens are currently restricted to Founders.",
          },
          { status: 403 }
        );
      }

      const existingDraftSnap = await draftRef.get();
      const existingDraft = existingDraftSnap.exists
        ? normalizeVisualCmsDraft(existingDraftSnap.data(), published)
        : null;

      if (
        typeof body.expectedDraftVersion === "number" &&
        existingDraft &&
        existingDraft.draftVersion !== body.expectedDraftVersion
      ) {
        return NextResponse.json(
          {
            ok: false,
            conflict: true,
            error: `Draft conflict: another editor (${existingDraft.updatedBy || "someone"}) saved draft v${existingDraft.draftVersion}. Reload editor state before saving.`,
            draft: existingDraft,
          },
          { status: 409 }
        );
      }

      const nextDraft: VisualCmsDraft = {
        slots,
        navigation: incomingNav,
        sections: incomingSections,
        announcement: incomingAnnouncement,
        visualTokens: incomingTokens,
        baseVersion: published.version,
        draftVersion: (existingDraft?.draftVersion || 0) + 1,
        updatedAt: nowIso,
        updatedBy: actor,
        note: sanitizeCmsText(body.note, 200) || undefined,
      };

      const draftBytes = estimateUtf8Bytes(nextDraft);
      if (draftBytes > MAX_CMS_PAYLOAD_BYTES) {
        return NextResponse.json(
          {
            ok: false,
            error: `Visual CMS draft exceeds the ${Math.round(MAX_CMS_PAYLOAD_BYTES / 1024)} KB Firestore safety limit (${Math.round(draftBytes / 1024)} KB).`,
          },
          { status: 413 }
        );
      }

      await draftRef.set({
        ...nextDraft,
        updated_at_ts: Timestamp.now(),
      });

      await writeServerModerationLog({
        action: "cms_save_draft",
        targetType: "visual_cms",
        targetId: DRAFT_DOC_ID,
        reason: `Saved Visual CMS draft v${nextDraft.draftVersion} (${Object.keys(slots).length} slots)`,
        moderatorUid: auth.user.id,
        moderatorName: actor,
        moderatorRole: auth.role,
      });

      return NextResponse.json({
        ok: true,
        draft: nextDraft,
        published,
        capabilities,
      });
    }

    if (action === "publish") {
      if (!capabilities.canPublish) {
        return NextResponse.json(
          {
            ok: false,
            error: "Forbidden: Publishing requires Founder approval or delegated publish permission.",
          },
          { status: 403 }
        );
      }

      if (
        typeof body.expectedVersion === "number" &&
        published.version !== body.expectedVersion
      ) {
        return NextResponse.json(
          {
            ok: false,
            conflict: true,
            error: `Publish conflict: site was updated to v${published.version} by ${published.updatedBy || "another editor"}. Review latest changes before publishing.`,
            published,
          },
          { status: 409 }
        );
      }

      const { slots, rejectedKeys } = sanitizeCmsSlots(body.slots, actor);
      if (rejectedKeys.length > 0) {
        return NextResponse.json(
          {
            ok: false,
            error: `Protected keys rejected: ${rejectedKeys.join(", ")}`,
          },
          { status: 400 }
        );
      }

      const nextVersion = published.version + 1;
      const nextPublished: VisualCmsState = {
        slots,
        navigation: sanitizeNavItems(body.navigation, published.navigation),
        sections: sanitizeCmsSections(
          body.sections !== undefined ? body.sections : published.sections
        ),
        announcement: sanitizeCmsAnnouncement(
          body.announcement,
          published.announcement
        ),
        visualTokens: sanitizeVisualTokens(body.visualTokens, published.visualTokens),
        editorPermissions: published.editorPermissions,
        version: nextVersion,
        updatedAt: nowIso,
        updatedBy: actor,
      };

      const pubBytes = estimateUtf8Bytes(nextPublished);
      if (pubBytes > MAX_CMS_PAYLOAD_BYTES) {
        return NextResponse.json(
          {
            ok: false,
            error: `Visual CMS payload exceeds the ${Math.round(MAX_CMS_PAYLOAD_BYTES / 1024)} KB Firestore safety limit (${Math.round(pubBytes / 1024)} KB).`,
          },
          { status: 413 }
        );
      }

      const note = sanitizeCmsText(body.note, 200) || `Published v${nextVersion}`;
      const batch = db.batch();

      // Archive previous published version before overwriting
      const archiveRev: VisualCmsRevision = {
        version: published.version,
        savedAt: nowIso,
        savedBy: published.updatedBy || actor,
        note: `Replaced by v${nextVersion} (${note})`,
        state: {
          slots: published.slots,
          navigation: published.navigation,
          sections: published.sections,
          announcement: published.announcement,
          visualTokens: published.visualTokens,
          editorPermissions: published.editorPermissions,
          updatedAt: published.updatedAt,
          updatedBy: published.updatedBy,
        },
      };
      batch.set(
        pubRef.collection("revisions").doc(String(published.version)),
        archiveRev
      );
      batch.set(pubRef, { ...nextPublished, updated_at_ts: Timestamp.now() });
      batch.delete(draftRef);
      addCacheEpochBumpToBatch(db, batch, "visual_cms");
      await batch.commit();
      clearLocalPublicContentCache("visual_cms");

      await writeServerModerationLog({
        action: "cms_publish",
        targetType: "visual_cms",
        targetId: PUBLISHED_DOC_ID,
        reason: `Published Visual CMS v${nextVersion}: ${note}`,
        moderatorUid: auth.user.id,
        moderatorName: actor,
        moderatorRole: auth.role,
      });

      const revisions = await pruneExcessRevisions(pubRef);

      return NextResponse.json({
        ok: true,
        published: nextPublished,
        draft: null,
        revisions,
        capabilities: buildCapabilities(auth.role, auth.isAdmin, nextPublished),
      });
    }

    if (action === "discard_draft") {
      await draftRef.delete();
      await writeServerModerationLog({
        action: "cms_discard_draft",
        targetType: "visual_cms",
        targetId: DRAFT_DOC_ID,
        reason: "Discarded Visual CMS draft",
        moderatorUid: auth.user.id,
        moderatorName: actor,
        moderatorRole: auth.role,
      });
      return NextResponse.json({
        ok: true,
        draft: null,
        published,
        capabilities,
      });
    }

    if (action === "rollback") {
      if (!capabilities.canPublish) {
        return NextResponse.json(
          {
            ok: false,
            error: "Forbidden: Rolling back published content requires publish permission.",
          },
          { status: 403 }
        );
      }

      const targetVersion = Number(body.targetVersion);
      if (!Number.isFinite(targetVersion) || targetVersion < 0) {
        return NextResponse.json(
          { ok: false, error: "Valid targetVersion is required for rollback." },
          { status: 400 }
        );
      }

      const targetSnap = await pubRef
        .collection("revisions")
        .doc(String(targetVersion))
        .get();
      const targetRev = targetSnap.exists
        ? normalizeVisualCmsRevision(targetSnap.data())
        : null;

      if (!targetRev) {
        return NextResponse.json(
          { ok: false, error: `Revision v${targetVersion} was not found.` },
          { status: 404 }
        );
      }

      const nextVersion = published.version + 1;
      const restored: VisualCmsState = {
        slots: targetRev.state.slots,
        navigation: targetRev.state.navigation,
        sections: targetRev.state.sections,
        announcement: targetRev.state.announcement,
        visualTokens: targetRev.state.visualTokens,
        editorPermissions: published.editorPermissions,
        version: nextVersion,
        updatedAt: nowIso,
        updatedBy: actor,
      };

      const batch = db.batch();
      const archiveCurrent: VisualCmsRevision = {
        version: published.version,
        savedAt: nowIso,
        savedBy: published.updatedBy || actor,
        note: `Pre-rollback snapshot (rolled back to v${targetVersion})`,
        state: {
          slots: published.slots,
          navigation: published.navigation,
          sections: published.sections,
          announcement: published.announcement,
          visualTokens: published.visualTokens,
          editorPermissions: published.editorPermissions,
          updatedAt: published.updatedAt,
          updatedBy: published.updatedBy,
        },
      };
      batch.set(
        pubRef.collection("revisions").doc(String(published.version)),
        archiveCurrent
      );
      batch.set(pubRef, { ...restored, updated_at_ts: Timestamp.now() });
      batch.delete(draftRef);
      addCacheEpochBumpToBatch(db, batch, "visual_cms");
      await batch.commit();
      clearLocalPublicContentCache("visual_cms");

      await writeServerModerationLog({
        action: "cms_rollback",
        targetType: "visual_cms",
        targetId: PUBLISHED_DOC_ID,
        reason: `Rolled back Visual CMS from v${published.version} to v${targetVersion} (now v${nextVersion})`,
        moderatorUid: auth.user.id,
        moderatorName: actor,
        moderatorRole: auth.role,
      });

      const revisions = await pruneExcessRevisions(pubRef);

      return NextResponse.json({
        ok: true,
        published: restored,
        draft: null,
        revisions,
        capabilities: buildCapabilities(auth.role, auth.isAdmin, restored),
      });
    }

    if (action === "update_permissions") {
      if (!auth.isAdmin) {
        return NextResponse.json(
          {
            ok: false,
            error: "Forbidden: Only Founders can configure Page & Content Editor permissions.",
          },
          { status: 403 }
        );
      }

      const nextPerms = sanitizeEditorPermissions(
        body.editorPermissions,
        published.editorPermissions
      );
      const nextPublished: VisualCmsState = {
        ...published,
        editorPermissions: nextPerms,
        version: published.version + 1,
        updatedAt: nowIso,
        updatedBy: actor,
      };

      const batch = db.batch();
      batch.set(pubRef, { ...nextPublished, updated_at_ts: Timestamp.now() });
      addCacheEpochBumpToBatch(db, batch, "visual_cms");
      await batch.commit();
      clearLocalPublicContentCache("visual_cms");

      await writeServerModerationLog({
        action: "cms_update_permissions",
        targetType: "visual_cms",
        targetId: PUBLISHED_DOC_ID,
        reason: `Updated Page Editor permissions: publish=${nextPerms.pageEditorCanPublish}, nav=${nextPerms.pageEditorCanEditNavigation}, design=${nextPerms.pageEditorCanEditDesignTokens}`,
        moderatorUid: auth.user.id,
        moderatorName: actor,
        moderatorRole: auth.role,
      });

      return NextResponse.json({
        ok: true,
        published: nextPublished,
        capabilities: buildCapabilities(auth.role, auth.isAdmin, nextPublished),
      });
    }

    return NextResponse.json(
      { ok: false, error: `Unsupported action "${action}".` },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Visual CMS operation failed.",
      },
      { status: 500 }
    );
  }
}
