import { readOne } from "@/lib/khoji-one/store";
import { readHiddenPages } from "@/lib/page-visibility-server";
import { legacyPublishedRevision, newCmsRevisionId } from "@/lib/visual-cms";
import {
  buildStructureUpdateRecord,
  normalizeStructureUpdateRecord,
  planStructureReversal,
  planStructureUpdate,
  STRUCTURE_UPDATE_ID,
  summarizeStructureUpdate,
} from "@/lib/cms-migrations";
import { NextRequest, NextResponse } from "next/server";
import { Timestamp } from "firebase-admin/firestore";
import {
  getSafeAdminDb,
  getVerifiedUserWithRole,
  writeServerModerationLog,
} from "@/lib/firebase/admin";
import { readPublishedCmsState } from "@/lib/cms-server";
import {
  addCacheEpochBumpToBatch,
  clearLocalPublicContentCache,
  getEpochValidatedPublicCache,
  setEpochValidatedPublicCache,
} from "@/lib/public-content-cache";
import {
  authorizeCmsChange,
  changedAreas,
} from "@/lib/cms-modes";
import {
  buildConfigExport,
  parseConfigImport,
} from "@/lib/cms-config-io";
import {
  collectRemovedForRecycle,
  scrubPurgedFromArchivedState,
  pruneRecycleBin,
  sanitizeCmsPages,
  sanitizeCmsPage,
  MAX_RECYCLE_ITEMS,
} from "@/lib/cms-pages";
import { sanitizeRecords } from "@/lib/collections";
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

function contentEtag(value: unknown): string {
  const text = JSON.stringify(value);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return `W/"cms-${(h >>> 0).toString(36)}-${text.length}"`;
}


function navChanged(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) !== JSON.stringify(b);
}

function tokensChanged(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) !== JSON.stringify(b);
}


class CmsConflictError extends Error {
  constructor(public latest: VisualCmsState, public what: "site" | "draft") {
    super("cms-conflict");
  }
}


/**
 * Collects writes like a WriteBatch but commits them in ONE transaction that
 * first re-reads the published (and draft) document and refuses to write if
 * either moved since this request read them. Two editors can therefore never
 * silently overwrite each other, whatever the timing.
 */
/**
 * Every write states what it was based on, and is refused (409, nothing changed) if any of it moved:
 * - expectedVersion (+ optional expectedRevisionId): the live version the editor loaded;
 * - expectedDraftRevision: the unique identity of the draft the editor saw, or null for "I saw no draft";
 * - baseRevisionId (save and publish): the live version the editor's content is built on.
 * Draft identities are random and never reused, so a draft that was discarded and recreated can never be mistaken
 * for the one an older tab saw. The same checks run again inside the Firestore transaction (guardedBatch).
 */
const UNKNOWN_DRAFT = "__unknown-draft__";
function expectedDraftRevision(body: Record<string, unknown>): string | null {
  if (typeof body.expectedDraftRevision === "string" && body.expectedDraftRevision) return body.expectedDraftRevision;
  if (body.expectedDraftRevision === null) return null;
  // Older callers only send the draft counter. 0 (or nothing) means "I saw no draft". Any other number is
  // ambiguous (the counter restarts after a discard), so it never proves which draft was seen.
  const n = body.expectedDraftVersion;
  if (n === undefined || n === null || n === 0) return null;
  return UNKNOWN_DRAFT;
}

type ConflictKind = "site" | "draft" | "base";
function conflictResponse(kind: ConflictKind, message: string, published: VisualCmsState, draft: VisualCmsDraft | null) {
  return NextResponse.json(
    { ok: false, conflict: true, conflictKind: kind, error: message, published: toPublicVisualCmsState(published), draft },
    { status: 409 }
  );
}

async function readDraft(draftRef: FirebaseFirestore.DocumentReference, published: VisualCmsState) {
  const snap = await draftRef.get();
  return snap.exists ? normalizeVisualCmsDraft(snap.data(), published) : null;
}

/** The live version and the draft the caller saw must both still be current. */
function sessionConflict(
  body: Record<string, unknown>,
  published: VisualCmsState,
  draft: VisualCmsDraft | null,
  what: string
): NextResponse | null {
  const siteMoved =
    typeof body.expectedVersion !== "number" ||
    body.expectedVersion !== published.version ||
    (typeof body.expectedRevisionId === "string" && body.expectedRevisionId !== published.revisionId);
  if (siteMoved) {
    return conflictResponse(
      "site",
      `The live site changed since this editor loaded it (now v${published.version}${published.updatedBy ? `, by ${published.updatedBy}` : ""}). ${what} was not done and nothing was changed. Your unsaved changes are kept in the editor.`,
      published,
      draft
    );
  }
  const expected = expectedDraftRevision(body);
  const current = draft?.draftRevision ?? null;
  if (expected !== current) {
    return conflictResponse(
      "draft",
      draft
        ? `A different draft is saved now (draft v${draft.draftVersion}${draft.updatedBy ? ` by ${draft.updatedBy}` : ""}, perhaps from another tab). ${what} was not done and that draft was not changed. Your unsaved changes are kept in the editor.`
        : `The draft this editor was based on has since been published or discarded. ${what} was not done. Your unsaved changes are kept in the editor.`,
      published,
      draft
    );
  }
  return null;
}

/** Save and publish: the content must be built on the CURRENT live version, so older edits cannot undo newer ones. */
function baseConflict(body: Record<string, unknown>, published: VisualCmsState, draft: VisualCmsDraft | null): NextResponse | null {
  const base =
    typeof body.baseRevisionId === "string" && body.baseRevisionId
      ? body.baseRevisionId
      : draft
        ? draft.basePublishedRevision
        : published.revisionId;
  if (base === published.revisionId) return null;
  return conflictResponse(
    "base",
    "These changes were made on an older version of the live site, so saving them would undo newer published changes. Nothing was changed. Put your changes on top of the latest version (or load the latest) first.",
    published,
    draft
  );
}

/** A draft written as part of another action gets a new identity and is re-based on the new live version. */
function rebasedDraft(draft: VisualCmsDraft, live: VisualCmsState, nowIso: string): VisualCmsDraft {
  return { ...draft, baseVersion: live.version, basePublishedRevision: live.revisionId, draftRevision: newCmsRevisionId(), updatedAt: nowIso };
}

function guardedBatch(
  db: FirebaseFirestore.Firestore,
  pubRef: FirebaseFirestore.DocumentReference,
  draftRef: FirebaseFirestore.DocumentReference,
  base: { pubVersion: number; pubRevision?: string; draftRevision?: string | null }
) {
  type Op =
    | { kind: "set"; ref: FirebaseFirestore.DocumentReference; data: unknown; opts?: { merge?: boolean } }
    | { kind: "delete"; ref: FirebaseFirestore.DocumentReference };
  const ops: Op[] = [];
  const api = {
    set(ref: FirebaseFirestore.DocumentReference, data: unknown, opts?: { merge?: boolean }) {
      ops.push({ kind: "set", ref, data, opts });
      return api;
    },
    delete(ref: FirebaseFirestore.DocumentReference) {
      ops.push({ kind: "delete", ref });
      return api;
    },
    async commit() {
      await db.runTransaction(async (tx) => {
        const pubSnap = await tx.get(pubRef);
        const live = normalizeVisualCmsState(pubSnap.exists ? pubSnap.data() : null);
        if (live.version !== base.pubVersion) throw new CmsConflictError(live, "site");
        if (base.pubRevision !== undefined && live.revisionId !== base.pubRevision) throw new CmsConflictError(live, "site");
        if (base.draftRevision !== undefined) {
          const dSnap = await tx.get(draftRef);
          const current = dSnap.exists ? (normalizeVisualCmsDraft(dSnap.data(), live)?.draftRevision ?? null) : null;
          if (current !== base.draftRevision) throw new CmsConflictError(live, "draft");
        }
        for (const op of ops) {
          if (op.kind === "set") {
            if (op.opts) tx.set(op.ref, op.data as FirebaseFirestore.DocumentData, op.opts);
            else tx.set(op.ref, op.data as FirebaseFirestore.DocumentData);
          } else tx.delete(op.ref);
        }
      });
    },
  };
  return api as unknown as FirebaseFirestore.WriteBatch;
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
      const pub = toPublicVisualCmsState(state), [hiddenPages, { open: khojiOpen }] = await Promise.all([readHiddenPages(), readOne()]);
      // Always revalidate: browsers and CDNs may keep a copy but must ask us
      // first, and a matching ETag costs only a 304. A fresh publish therefore
      // reaches returning visitors on their very next request.
      const etag = contentEtag({ pub, hiddenPages, khojiOpen });
      const headers = {
        "Cache-Control": "public, max-age=0, must-revalidate",
        ETag: etag,
      };
      if (!fallback && req.headers.get("if-none-match") === etag) {
        return new NextResponse(null, { status: 304, headers });
      }
      return NextResponse.json(
        { ok: true, published: pub, hiddenPages, khojiOpen, ...(fallback ? { fallback: true } : {}) },
        { headers: fallback ? { "Cache-Control": "no-store, max-age=0" } : headers }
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

    // A draft built on an older live version (only possible for drafts saved before Fix Pack 3) must be re-based
    // before it can be saved or published; send the live version it was built on so the editor can do that.
    let draftBase: VisualCmsState | null = null;
    if (draft && draft.basePublishedRevision !== published.revisionId) {
      const baseSnap = await db.collection("site_settings").doc(PUBLISHED_DOC_ID).collection("revisions").doc(String(draft.baseVersion)).get();
      const baseRev = baseSnap.exists ? normalizeVisualCmsRevision(baseSnap.data()) : null;
      if (baseRev) draftBase = { ...baseRev.state, version: baseRev.version, revisionId: baseRev.revisionId || legacyPublishedRevision(baseRev.version) };
    }

    const structureRecord = normalizeStructureUpdateRecord(
      (await db.collection("site_settings").doc(PUBLISHED_DOC_ID).collection("migrations").doc(STRUCTURE_UPDATE_ID).get()).data()
    );

    return NextResponse.json(
      {
        ok: true,
        published,
        draft,
        draftBase,
        revisions,
        structureUpdate: structureRecord ? summarizeStructureUpdate(structureRecord) : null,
        capabilities: buildCapabilities(auth.role, auth.isAdmin, published),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: "Could not load Visual CMS editor state.",
      },
      { status: 503 }
    );
  }
}

/**
 * POST /api/cms
 * Server-enforced actions: `save_draft`, `publish`, `discard_draft`, `rollback`, `update_permissions`,
 * and Founder-only Management actions `export_config`, `import_config`, `restore_recycled`, `purge_recycled`,
 * `apply_structure_update` (menu + simplified section visibility; previewed, explicitly confirmed, reversible).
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

      const incomingPages = sanitizeCmsPages(
        body.pages !== undefined ? body.pages : published.pages,
        actor
      );
      const existingDraftSnap = await draftRef.get();
      const existingDraft = existingDraftSnap.exists
        ? normalizeVisualCmsDraft(existingDraftSnap.data(), published)
        : null;
      // A draft is judged against the previous draft (what this save changes),
      // falling back to the published site when there is no draft yet.
      const baseline = existingDraft ?? published;
      const incomingRecords = sanitizeRecords(body.records !== undefined ? body.records : baseline.records, actor);
      const authz = authorizeCmsChange(
        capabilities,
        changedAreas(baseline, {
          slots,
          announcement: incomingAnnouncement,
          sections: incomingSections,
          visualTokens: incomingTokens,
          navigation: incomingNav,
          pages: incomingPages,
          records: incomingRecords,
        }),
        body.mode
      );
      if (!authz.ok) {
        return NextResponse.json({ ok: false, error: authz.error }, { status: authz.status });
      }

      const saveConflict = sessionConflict(body, published, existingDraft, "Saving the draft") || baseConflict(body, published, existingDraft);
      if (saveConflict) return saveConflict;

      const nextDraft: VisualCmsDraft = {
        slots,
        navigation: incomingNav,
        sections: incomingSections,
        announcement: incomingAnnouncement,
        visualTokens: incomingTokens,
        pages: incomingPages,
        records: incomingRecords,
        baseVersion: published.version,
        basePublishedRevision: published.revisionId,
        draftVersion: (existingDraft?.draftVersion || 0) + 1,
        draftRevision: newCmsRevisionId(),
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

      await guardedBatch(db, pubRef, draftRef, {
        pubVersion: published.version,
        pubRevision: published.revisionId,
        draftRevision: existingDraft?.draftRevision ?? null,
      })
        .set(draftRef, { ...nextDraft, updated_at_ts: Timestamp.now() })
        .commit();

      // Drafts that save themselves are not written to the activity log one by one. Publishing always is.
      if (body.autosave !== true) await writeServerModerationLog({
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

      if (typeof body.expectedVersion !== "number") {
        return NextResponse.json(
          { ok: false, error: "expectedVersion is required to publish. Reload the editor and try again." },
          { status: 400 }
        );
      }
      const draftAtPublish = await readDraft(draftRef, published);
      const publishConflict = sessionConflict(body, published, draftAtPublish, "Publishing") || baseConflict(body, published, draftAtPublish);
      if (publishConflict) return publishConflict;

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
      const pubNav = sanitizeNavItems(body.navigation, published.navigation);
      const pubSections = sanitizeCmsSections(
        body.sections !== undefined ? body.sections : published.sections
      );
      const pubAnnouncement = sanitizeCmsAnnouncement(
        body.announcement,
        published.announcement
      );
      const pubTokens = sanitizeVisualTokens(body.visualTokens, published.visualTokens);
      const pubPages = sanitizeCmsPages(
        body.pages !== undefined ? body.pages : published.pages,
        actor
      );

      const pubRecords = sanitizeRecords(body.records !== undefined ? body.records : published.records, actor);
      // Publishing is subject to the same server-side area/mode/role checks as drafts.
      const publishAuthz = authorizeCmsChange(
        capabilities,
        changedAreas(published, {
          slots,
          announcement: pubAnnouncement,
          sections: pubSections,
          visualTokens: pubTokens,
          navigation: pubNav,
          pages: pubPages,
          records: pubRecords,
        }),
        body.mode
      );
      if (!publishAuthz.ok) {
        return NextResponse.json(
          { ok: false, error: publishAuthz.error },
          { status: publishAuthz.status }
        );
      }

      // Anything removed by this publish (pages, navigation items) is recoverable.
      const recycled = collectRemovedForRecycle(
        published,
        { pages: pubPages, navigation: pubNav },
        actor,
        nowIso
      );
      const nextPublished: VisualCmsState = {
        slots,
        navigation: pubNav,
        sections: pubSections,
        announcement: pubAnnouncement,
        visualTokens: pubTokens,
        editorPermissions: published.editorPermissions,
        pages: pubPages,
        records: pubRecords,
        recycleBin: pruneRecycleBin([...recycled, ...published.recycleBin]),
        version: nextVersion,
        revisionId: newCmsRevisionId(),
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
      const batch = guardedBatch(db, pubRef, draftRef, {
        pubVersion: published.version,
        pubRevision: published.revisionId,
        draftRevision: draftAtPublish?.draftRevision ?? null,
      });

      // Archive previous published version before overwriting
      const archiveRev: VisualCmsRevision = {
        version: published.version,
        revisionId: published.revisionId,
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
          pages: published.pages,
          records: published.records,
          recycleBin: published.recycleBin,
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
      // Only the exact draft this editor saw can be discarded. A replacement draft (saved in another tab, or
      // recreated after a discard) has a different identity and is left untouched.
      const draftToDiscard = await readDraft(draftRef, published);
      if (typeof body.expectedDraftRevision !== "string" && body.expectedDraftRevision !== null) {
        return conflictResponse("draft", "Reload the editor before discarding: which draft you saw is required. Nothing was discarded.", published, draftToDiscard);
      }
      const expectedForDiscard = expectedDraftRevision(body);
      if (expectedForDiscard !== (draftToDiscard?.draftRevision ?? null)) {
        return conflictResponse(
          "draft",
          draftToDiscard
            ? "A different draft is saved now (perhaps from another tab), so it was not discarded. Nothing was changed."
            : "There is no saved draft any more (it was published or discarded elsewhere). Nothing was changed.",
          published,
          draftToDiscard
        );
      }
      const discardBatch = guardedBatch(db, pubRef, draftRef, {
        pubVersion: published.version,
        draftRevision: draftToDiscard?.draftRevision ?? null,
      });
      discardBatch.delete(draftRef);
      await discardBatch.commit();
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

      const draftAtRollback = await readDraft(draftRef, published);
      const rollbackConflict = sessionConflict(body, published, draftAtRollback, "Rolling back");
      if (rollbackConflict) return rollbackConflict;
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
        pages: targetRev.state.pages,
        records: targetRev.state.records,
        // Keep the current bin and add anything this rollback removes.
        recycleBin: pruneRecycleBin([
          ...collectRemovedForRecycle(
            published,
            { pages: targetRev.state.pages, navigation: targetRev.state.navigation },
            actor,
            nowIso
          ),
          ...published.recycleBin,
        ]),
        version: nextVersion,
        // A rollback is a NEW version with a new identity; it never reuses the identity of the version it restores.
        revisionId: newCmsRevisionId(),
        restoredFrom: { version: targetRev.version, revisionId: targetRev.revisionId || legacyPublishedRevision(targetRev.version) },
        updatedAt: nowIso,
        updatedBy: actor,
      };

      const batch = guardedBatch(db, pubRef, draftRef, {
        pubVersion: published.version,
        pubRevision: published.revisionId,
        draftRevision: draftAtRollback?.draftRevision ?? null,
      });
      const archiveCurrent: VisualCmsRevision = {
        version: published.version,
        revisionId: published.revisionId,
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
          pages: published.pages,
          records: published.records,
          recycleBin: published.recycleBin,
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

    if (action === "apply_structure_update") {
      // Founder-only, explicit approval, exactly the plan that was previewed, reversible from History.
      if (!capabilities.isFounder) {
        return NextResponse.json({ ok: false, error: "Forbidden: Only the Founder can apply a site structure update." }, { status: 403 });
      }
      if (body.confirm !== true || body.updateId !== STRUCTURE_UPDATE_ID) {
        return NextResponse.json({ ok: false, error: "Review the update and confirm it before applying." }, { status: 400 });
      }
      if (typeof body.expectedVersion !== "number" || body.expectedVersion !== published.version) {
        return NextResponse.json(
          { ok: false, conflict: true, error: `The site changed (now v${published.version}). Reload and review the update again.`, published },
          { status: 409 }
        );
      }
      const draftSnapForUpdate = await draftRef.get();
      if (draftSnapForUpdate.exists) {
        return NextResponse.json(
          { ok: false, conflict: true, error: "A draft has been saved (perhaps in another tab). The update was not applied, and the draft was not changed. Publish or discard the draft first." },
          { status: 409 }
        );
      }
      const plan = planStructureUpdate({ navigation: published.navigation, sections: published.sections, recycleBin: published.recycleBin });
      if (plan.upToDate) {
        return NextResponse.json({ ok: false, error: "Your site already has this structure. Nothing to apply." }, { status: 400 });
      }
      if (body.planFingerprint !== plan.fingerprint) {
        return NextResponse.json(
          { ok: false, conflict: true, error: "The update no longer matches what you reviewed. Reload and review it again.", published },
          { status: 409 }
        );
      }

      const nextVersion = published.version + 1;
      const nextNav = sanitizeNavItems(plan.after, published.navigation);
      const nextSections = sanitizeCmsSections(plan.sectionsAfter);
      const nextPublished: VisualCmsState = { ...published, navigation: nextNav, sections: nextSections, version: nextVersion, revisionId: newCmsRevisionId(), updatedAt: nowIso, updatedBy: actor };
      // What this update wrote, so "Undo menu update" can reverse exactly that and nothing else.
      const updateRecord = buildStructureUpdateRecord({
        navBefore: published.navigation, navAfter: nextNav, sectionsBefore: published.sections, sectionsAfter: nextSections,
        fromVersion: published.version, appliedVersion: nextVersion, actor, nowIso,
      });
      const note = `Site structure update (${STRUCTURE_UPDATE_ID}): menu and simplified section visibility`;
      const batch = guardedBatch(db, pubRef, draftRef, { pubVersion: published.version, pubRevision: published.revisionId, draftRevision: null }); // no draft may appear meanwhile
      const archiveRev: VisualCmsRevision = {
        version: published.version,
        revisionId: published.revisionId,
        savedAt: nowIso,
        savedBy: published.updatedBy || actor,
        note: `Before ${note}`,
        state: {
          slots: published.slots,
          navigation: published.navigation,
          sections: published.sections,
          announcement: published.announcement,
          visualTokens: published.visualTokens,
          editorPermissions: published.editorPermissions,
          pages: published.pages,
          records: published.records,
          recycleBin: published.recycleBin,
          updatedAt: published.updatedAt,
          updatedBy: published.updatedBy,
        },
      };
      batch.set(pubRef.collection("revisions").doc(String(published.version)), archiveRev);
      batch.set(pubRef, { ...nextPublished, updated_at_ts: Timestamp.now() });
      batch.set(pubRef.collection("migrations").doc(STRUCTURE_UPDATE_ID), updateRecord);
      addCacheEpochBumpToBatch(db, batch, "visual_cms");
      await batch.commit();
      clearLocalPublicContentCache("visual_cms");

      await writeServerModerationLog({
        action: "cms_publish",
        targetType: "visual_cms",
        targetId: PUBLISHED_DOC_ID,
        reason: `${note}. Previous state kept as revision v${published.version} (roll back from History).`,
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
        structureUpdate: summarizeStructureUpdate(updateRecord),
        capabilities: buildCapabilities(auth.role, auth.isAdmin, nextPublished),
      });
    }

    if (action === "revert_structure_update") {
      // "Undo menu update": reverses ONLY what the update wrote, only where it is unchanged since, never touches a
      // draft, and refuses (changing nothing) when that cannot be done safely.
      if (!capabilities.isFounder) {
        return NextResponse.json({ ok: false, error: "Forbidden: Only the Founder can undo the site structure update." }, { status: 403 });
      }
      if (body.updateId !== STRUCTURE_UPDATE_ID) {
        return NextResponse.json({ ok: false, error: "Unknown update." }, { status: 400 });
      }
      if (typeof body.expectedVersion !== "number" || body.expectedVersion !== published.version) {
        return NextResponse.json(
          { ok: false, conflict: true, error: `The site changed (now v${published.version}). Reload, then try Undo menu update again.`, published },
          { status: 409 }
        );
      }
      const recRef = pubRef.collection("migrations").doc(STRUCTURE_UPDATE_ID);
      const record = normalizeStructureUpdateRecord((await recRef.get()).data());
      if (!record || record.status !== "applied") {
        return NextResponse.json({ ok: false, error: "There is no applied menu update to undo." }, { status: 400 });
      }
      if ((await draftRef.get()).exists) {
        return NextResponse.json(
          {
            ok: false,
            conflict: true,
            error:
              "A draft has been saved (perhaps in another tab). Undo was not done, and the draft was not changed. Publish or discard that draft first, then undo the menu update.",
          },
          { status: 409 }
        );
      }
      const reversal = planStructureReversal(record, { navigation: published.navigation, sections: published.sections });
      if (!reversal.ok) {
        return NextResponse.json(
          {
            ok: false,
            conflict: true,
            conflicts: reversal.conflicts,
            error: `The menu update cannot be undone safely, because something it changed has been edited since: ${reversal.conflicts.join(" ")} Nothing was changed. You can adjust these items by hand under Nav.`,
          },
          { status: 409 }
        );
      }
      const nextVersion = published.version + 1;
      const reverted: VisualCmsState = {
        ...published,
        navigation: sanitizeNavItems(reversal.navigation, published.navigation),
        sections: sanitizeCmsSections(reversal.sections),
        version: nextVersion,
        revisionId: newCmsRevisionId(),
        updatedAt: nowIso,
        updatedBy: actor,
      };
      const batch = guardedBatch(db, pubRef, draftRef, { pubVersion: published.version, pubRevision: published.revisionId, draftRevision: null });
      batch.set(pubRef.collection("revisions").doc(String(published.version)), {
        version: published.version,
        revisionId: published.revisionId,
        savedAt: nowIso,
        savedBy: published.updatedBy || actor,
        note: `Before undoing the site structure update (${STRUCTURE_UPDATE_ID})`,
        state: {
          slots: published.slots,
          navigation: published.navigation,
          sections: published.sections,
          announcement: published.announcement,
          visualTokens: published.visualTokens,
          editorPermissions: published.editorPermissions,
          pages: published.pages,
          records: published.records,
          recycleBin: published.recycleBin,
          updatedAt: published.updatedAt,
          updatedBy: published.updatedBy,
        },
      } satisfies VisualCmsRevision);
      batch.set(pubRef, { ...reverted, updated_at_ts: Timestamp.now() });
      batch.set(recRef, { ...record, status: "reverted", revertedAt: nowIso, revertedBy: actor, revertedVersion: nextVersion });
      addCacheEpochBumpToBatch(db, batch, "visual_cms");
      await batch.commit();
      clearLocalPublicContentCache("visual_cms");
      await writeServerModerationLog({
        action: "cms_publish",
        targetType: "visual_cms",
        targetId: PUBLISHED_DOC_ID,
        reason: `Undid the site structure update (${STRUCTURE_UPDATE_ID}): menu items and section settings it changed were reverted; nothing else changed.`,
        moderatorUid: auth.user.id,
        moderatorName: actor,
        moderatorRole: auth.role,
      });
      const revisions = await pruneExcessRevisions(pubRef);
      return NextResponse.json({
        ok: true,
        published: reverted,
        revisions,
        notes: reversal.notes,
        structureUpdate: summarizeStructureUpdate({ ...record, status: "reverted" }),
        capabilities: buildCapabilities(auth.role, auth.isAdmin, reverted),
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
        revisionId: newCmsRevisionId(),
        updatedAt: nowIso,
        updatedBy: actor,
      };

      // Permissions are not part of a draft, so an open draft stays valid: it is re-based on the new live version
      // (with a new identity, so editors with an older view are asked to refresh rather than overwrite).
      const draftAtPerms = await readDraft(draftRef, published);
      const batch = guardedBatch(db, pubRef, draftRef, {
        pubVersion: published.version,
        pubRevision: published.revisionId,
        draftRevision: draftAtPerms?.draftRevision ?? null,
      });
      batch.set(pubRef, { ...nextPublished, updated_at_ts: Timestamp.now() });
      if (draftAtPerms) batch.set(draftRef, { ...rebasedDraft(draftAtPerms, nextPublished, nowIso), updated_at_ts: Timestamp.now() });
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

    // ---- Management-mode actions (Founder only, server-enforced) -------------
    const managementOnly = ["export_config", "import_config", "restore_recycled", "purge_recycled"];
    if (managementOnly.includes(action) && !auth.isAdmin) {
      return NextResponse.json(
        { ok: false, error: "Forbidden: Only Founders can use Management mode actions." },
        { status: 403 }
      );
    }

    if (action === "export_config") {
      await writeServerModerationLog({
        action: "cms_export_config",
        targetType: "visual_cms",
        targetId: PUBLISHED_DOC_ID,
        reason: `Exported site configuration v${published.version}`,
        moderatorUid: auth.user.id,
        moderatorName: actor,
        moderatorRole: auth.role,
      });
      return NextResponse.json({ ok: true, config: buildConfigExport(published, nowIso) });
    }

    if (action === "import_config") {
      // Imports never go live directly: they become the draft, to be previewed and published.
      const parsed = parseConfigImport(body.config, actor);
      if (!parsed.ok) {
        return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
      }
      const existingDraft = await readDraft(draftRef, published);
      const importConflict = sessionConflict(body, published, existingDraft, "Importing");
      if (importConflict) return importConflict;
      const importedDraft: VisualCmsDraft = {
        ...parsed.data,
        records: parsed.data.records ?? existingDraft?.records ?? published.records,
        baseVersion: published.version,
        basePublishedRevision: published.revisionId,
        draftVersion: (existingDraft?.draftVersion || 0) + 1,
        draftRevision: newCmsRevisionId(),
        updatedAt: nowIso,
        updatedBy: actor,
        note: "Imported configuration (not yet published)",
      };
      if (estimateUtf8Bytes(importedDraft) > MAX_CMS_PAYLOAD_BYTES) {
        return NextResponse.json(
          { ok: false, error: "Imported configuration is larger than the allowed size." },
          { status: 413 }
        );
      }
      const importBatch = guardedBatch(db, pubRef, draftRef, {
        pubVersion: published.version,
        pubRevision: published.revisionId,
        draftRevision: existingDraft?.draftRevision ?? null,
      });
      importBatch.set(draftRef, { ...importedDraft, updated_at_ts: Timestamp.now() });
      await importBatch.commit();
      await writeServerModerationLog({
        action: "cms_import_config",
        targetType: "visual_cms",
        targetId: DRAFT_DOC_ID,
        reason: `Imported site configuration as draft v${importedDraft.draftVersion}`,
        moderatorUid: auth.user.id,
        moderatorName: actor,
        moderatorRole: auth.role,
      });
      return NextResponse.json({
        ok: true,
        draft: importedDraft,
        published,
        capabilities,
        droppedProtectedKeys: parsed.dropped.slots.length,
      });
    }

    if (action === "restore_recycled") {
      const draftAtRestore = await readDraft(draftRef, published);
      const restoreConflict = sessionConflict(body, published, draftAtRestore, "Restoring");
      if (restoreConflict) return restoreConflict;
      const itemId = String(body.itemId || "");
      const item = published.recycleBin.find((i) => i.id === itemId);
      if (!item) {
        return NextResponse.json({ ok: false, error: "That item is no longer in the recycle bin." }, { status: 404 });
      }
      const restoredPages = { ...published.pages };
      let restoredNav = published.navigation;
      if (item.kind === "page" && item.page) {
        if (restoredPages[item.page.slug]) {
          return NextResponse.json(
            { ok: false, error: `A page with the address "${item.page.slug}" already exists. Rename or delete it first.` },
            { status: 409 }
          );
        }
        const page = sanitizeCmsPage({ ...item.page, updatedAt: nowIso }, actor);
        if (page) restoredPages[page.slug] = page;
      } else if (item.kind === "nav" && item.nav) {
        const taken = new Set(published.navigation.map((n) => n.id));
        let id = item.nav.id;
        while (taken.has(id)) id = `${id}-r`;
        restoredNav = [...published.navigation, { ...item.nav, id }];
      }
      const nextVersion = published.version + 1;
      const restoredState: VisualCmsState = {
        ...published,
        pages: restoredPages,
        navigation: restoredNav,
        recycleBin: published.recycleBin.filter((i) => i.id !== itemId),
        version: nextVersion,
        revisionId: newCmsRevisionId(),
        updatedAt: nowIso,
        updatedBy: actor,
      };
      // An open draft gets the same item back, so publishing that draft later cannot silently remove it again.
      let restoredDraft: VisualCmsDraft | null = null;
      if (draftAtRestore) {
        const dPages = { ...draftAtRestore.pages };
        let dNav = draftAtRestore.navigation;
        if (item.kind === "page" && item.page) {
          if (dPages[item.page.slug]) {
            return conflictResponse("draft", `Your draft already has a page at "${item.page.slug}". Rename or remove it in the draft first. Nothing was restored.`, published, draftAtRestore);
          }
          const page = restoredPages[item.page.slug];
          if (page) dPages[page.slug] = page;
        } else if (item.kind === "nav" && item.nav) {
          const added = restoredNav.find((n) => !published.navigation.some((p) => p.id === n.id));
          if (added && !dNav.some((n) => n.id === added.id)) dNav = [...dNav, added];
        }
        restoredDraft = rebasedDraft({ ...draftAtRestore, pages: dPages, navigation: dNav }, restoredState, nowIso);
      }
      const batch = guardedBatch(db, pubRef, draftRef, {
        pubVersion: published.version,
        pubRevision: published.revisionId,
        draftRevision: draftAtRestore?.draftRevision ?? null,
      });
      if (restoredDraft) batch.set(draftRef, { ...restoredDraft, updated_at_ts: Timestamp.now() });
      batch.set(pubRef.collection("revisions").doc(String(published.version)), {
        version: published.version,
        revisionId: published.revisionId,
        savedAt: nowIso,
        savedBy: published.updatedBy || actor,
        note: `Before restoring "${item.label}" from recycle bin`,
        state: {
          slots: published.slots,
          navigation: published.navigation,
          sections: published.sections,
          announcement: published.announcement,
          visualTokens: published.visualTokens,
          editorPermissions: published.editorPermissions,
          pages: published.pages,
          records: published.records,
          recycleBin: published.recycleBin,
          updatedAt: published.updatedAt,
          updatedBy: published.updatedBy,
        },
      } satisfies VisualCmsRevision);
      batch.set(pubRef, { ...restoredState, updated_at_ts: Timestamp.now() });
      addCacheEpochBumpToBatch(db, batch, "visual_cms");
      await batch.commit();
      clearLocalPublicContentCache("visual_cms");
      await writeServerModerationLog({
        action: "cms_restore_recycled",
        targetType: "visual_cms",
        targetId: PUBLISHED_DOC_ID,
        reason: `Restored ${item.kind} "${item.label}" from recycle bin (now v${nextVersion})`,
        moderatorUid: auth.user.id,
        moderatorName: actor,
        moderatorRole: auth.role,
      });
      return NextResponse.json({
        ok: true,
        published: restoredState,
        draft: restoredDraft,
        capabilities: buildCapabilities(auth.role, auth.isAdmin, restoredState),
      });
    }

    if (action === "purge_recycled") {
      // Permanent removal of recycle-bin entries only (never touches live content).
      if (body.confirm !== "DELETE-FOREVER") {
        return NextResponse.json(
          { ok: false, error: 'Type the confirmation word DELETE-FOREVER to permanently remove recycled items.' },
          { status: 400 }
        );
      }
      const itemId = String(body.itemId || "");
      const remaining =
        itemId === "all" ? [] : published.recycleBin.filter((i) => i.id !== itemId);
      if (itemId !== "all" && remaining.length === published.recycleBin.length) {
        return NextResponse.json({ ok: false, error: "That item is no longer in the recycle bin." }, { status: 404 });
      }
      const purged = published.recycleBin.length - remaining.length;
      const draftAtPurge = await readDraft(draftRef, published);
      const purgeConflict = sessionConflict(body, published, draftAtPurge, "Deleting forever");
      if (purgeConflict) return purgeConflict;
      const nextState: VisualCmsState = {
        ...published,
        recycleBin: remaining.slice(0, MAX_RECYCLE_ITEMS),
        version: published.version + 1,
        revisionId: newCmsRevisionId(),
        updatedAt: nowIso,
        updatedBy: actor,
      };
      const batch = guardedBatch(db, pubRef, draftRef, {
        pubVersion: published.version,
        pubRevision: published.revisionId,
        draftRevision: draftAtPurge?.draftRevision ?? null,
      });
      // Permanent means permanent: also scrub the purged content out of every
      // stored revision (and the draft) so a rollback cannot bring it back.
      const purgedItems = published.recycleBin.filter((i) => !remaining.some((r) => r.id === i.id));
      const liveSlugs = new Set(Object.keys(published.pages || {}));
      const liveNav = new Set(published.navigation.map((n) => n.id));
      const revSnap = await pubRef.collection("revisions").limit(200).get();
      for (const rd of revSnap.docs) {
        const rev = normalizeVisualCmsRevision(rd.data());
        if (!rev) continue;
        const { state: cleaned, changed } = scrubPurgedFromArchivedState(rev.state, purgedItems, liveSlugs, liveNav);
        if (changed) batch.set(rd.ref, { ...rev, state: cleaned });
      }
      let purgedDraft: VisualCmsDraft | null = null;
      if (draftAtPurge) {
        const { state: cleanedDraft } = scrubPurgedFromArchivedState(draftAtPurge, purgedItems, liveSlugs, liveNav);
        // Always re-based with a new identity (the live version changes), whether or not anything was scrubbed.
        purgedDraft = rebasedDraft(cleanedDraft as VisualCmsDraft, nextState, nowIso);
        batch.set(draftRef, { ...purgedDraft, updated_at_ts: Timestamp.now() });
      }
      batch.set(pubRef, { ...nextState, updated_at_ts: Timestamp.now() });
      addCacheEpochBumpToBatch(db, batch, "visual_cms");
      await batch.commit();
      clearLocalPublicContentCache("visual_cms");
      await writeServerModerationLog({
        action: "cms_purge_recycled",
        targetType: "visual_cms",
        targetId: PUBLISHED_DOC_ID,
        reason: `Permanently removed ${purged} recycled item(s)`,
        moderatorUid: auth.user.id,
        moderatorName: actor,
        moderatorRole: auth.role,
      });
      return NextResponse.json({
        ok: true,
        published: nextState,
        capabilities: buildCapabilities(auth.role, auth.isAdmin, nextState),
      });
    }

    return NextResponse.json(
      { ok: false, error: `Unsupported action "${action}".` },
      { status: 400 }
    );
  } catch (err) {
    if (err instanceof CmsConflictError) {
      return NextResponse.json(
        {
          ok: false,
          conflict: true,
          conflictKind: err.what,
          error:
            err.what === "draft"
              ? "A different draft was saved at the same moment (perhaps in another tab). Nothing was overwritten. Your unsaved changes are kept in the editor."
              : `The live site was updated to v${err.latest.version}${err.latest.updatedBy ? ` by ${err.latest.updatedBy}` : ""} at the same moment. Nothing was overwritten. Your unsaved changes are kept in the editor.`,
          published: toPublicVisualCmsState(err.latest),
        },
        { status: 409 }
      );
    }
    console.error("[/api/cms] operation failed:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      {
        ok: false,
        error: "Visual CMS operation failed.",
      },
      { status: 500 }
    );
  }
}
