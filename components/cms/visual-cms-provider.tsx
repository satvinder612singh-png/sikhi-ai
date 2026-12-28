"use client";

import { DeviceFrame, DEVICE_FRAME_PARAM, DEVICE_STATE_MESSAGE } from "@/components/cms/device-frame";
import { STRUCTURE_UPDATE_ID, type StructureUpdateSummary } from "@/lib/cms-migrations";
import { canonicalJson } from "@/lib/cms-modes";
import { PageWords } from "@/components/cms/page-words";
import { isVisitorPreviewFrame } from "@/lib/visitor-preview";
import { rebaseCmsContent } from "@/lib/cms-rebase";
import { CMS_EDIT_FLAG_KEY, type EditSessionBase, CMS_UNSAVED_KEY, decodeEditSession, encodeEditSession, fingerprintState } from "@/lib/cms-edit-session";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import { colorOverrideVars, COLOR_VAR_NAMES } from "@/lib/design-tokens";
import { getFreshAuthHeaders, useCurrentUserRole } from "@/lib/admin-command";
import { AREA_MODE, changedAreas, type CmsMode } from "@/lib/cms-modes";
import { recordKey, type CmsRecord, type CmsRecords, type RecordValue } from "@/lib/collections";
import { setHiddenPages, setKhojiOpen } from "@/components/cms/hidden-pages";
import type { CmsBlock, CmsPage, CmsRecycleItem } from "@/lib/cms-pages";
import { buildSectionTemplate, type CmsSectionTemplateId } from "@/lib/cms-section-templates";
import {
  DEFAULT_CMS_ANNOUNCEMENT,
  DEFAULT_VISUAL_CMS_STATE,
  isProtectedSlotKey,
  normalizeVisualCmsState,
  sanitizeCmsHref,
  sanitizeCmsImageUrl,
  sanitizeCmsText,
  type CmsAnnouncement,
  type CmsEditorCapabilities,
  type CmsEditorPermissions,
  type CmsNavItem,
  type CmsSectionConfig,
  type CmsSlotValue,
  type CmsVisualTokens,
  type VisualCmsDraft,
  type VisualCmsRevision,
  type VisualCmsState,
} from "@/lib/visual-cms";

const FounderBar = dynamic(() => import("./founder-bar").then((m) => m.FounderBar), { ssr: false });

const CACHE_KEY = "learnsikhi_visual_cms_v1";
const CACHE_TTL_MS = 120_000;
const MAX_HISTORY = 30;

export type CmsViewportPreview = "desktop" | "tablet" | "mobile";

export interface CmsSlotMeta {
  slotKey: string;
  label: string;
  defaultText: string;
  defaultTextPa?: string;
  lockedCanonical?: boolean;
  allowsHref?: boolean;
  allowsImage?: boolean;
  defaultHref?: string;
  defaultImageUrl?: string;
}

export interface CmsSectionMeta {
  sectionKey: string;
  label: string;
  defaultOrder: number;
  /** Tucked away unless the Founder has chosen to show it (nothing is deleted; Show restores it). */
  defaultHidden?: boolean;
}

interface WorkingSnapshot {
  slots: Record<string, CmsSlotValue>;
  navigation: CmsNavItem[];
  sections: Record<string, CmsSectionConfig>;
  announcement: CmsAnnouncement;
  visualTokens: CmsVisualTokens;
  pages: Record<string, CmsPage>;
  records: CmsRecords;
}

/** What to do on screen after a write: take over what was stored, load it again under unsaved changes, or load it afresh. */
type AfterWrite = "saved" | "refresh" | "reload";

interface VisualCmsContextValue {
  published: VisualCmsState;
  draft: VisualCmsDraft | null;
  revisions: VisualCmsRevision[];
  capabilities: CmsEditorCapabilities | null;
  canEdit: boolean;
  /** True while the page shows its editing controls. */
  editMode: boolean;
  /** True from "Edit this page" to "Done", also while looking at the page as a visitor. */
  editing: boolean;
  /** The page as visitors will see it, with the unpublished changes in it and no editing controls. */
  peek: boolean;
  setPeek: (next: boolean) => void;
  setEditMode: (next: boolean) => void;
  previewDraft: boolean;
  setPreviewDraft: (next: boolean) => void;
  viewportPreview: CmsViewportPreview;
  setViewportPreview: (next: CmsViewportPreview) => void;
  selectedSlotKey: string | null;
  setSelectedSlotKey: (key: string | null) => void;
  activeSlots: Record<string, CmsSlotValue>;
  navigation: CmsNavItem[];
  sections: Record<string, CmsSectionConfig>;
  announcement: CmsAnnouncement;
  visualTokens: CmsVisualTokens;
  /** Founder-built pages (published, or the working copy while previewing a draft). */
  pages: Record<string, CmsPage>;
  /** The Founder's edits to the site's collections: published, or the working copy while editing. */
  records: CmsRecords;
  /** Changes one field of an entry. An empty patch value of `undefined` puts the built-in wording back. */
  updateRecord: (collection: string, id: string, patch: Partial<Omit<CmsRecord, "values">> & { values?: Record<string, RecordValue | undefined> }) => void;
  addRecord: (collection: string, id: string, values: Record<string, RecordValue>) => void;
  orderRecords: (collection: string, ids: string[]) => void;
  /** Removes the Founder's changes to a built-in entry, or an added entry that was never published. */
  resetRecord: (collection: string, id: string) => void;
  recycleBin: CmsRecycleItem[];
  /** Editing mode. The server still decides what each save may change. */
  mode: CmsMode;
  setMode: (next: CmsMode) => void;
  updatePages: (next: Record<string, CmsPage>) => void;
  exportConfig: () => Promise<unknown | null>;
  importConfig: (config: unknown) => Promise<boolean>;
  restoreRecycled: (itemId: string) => Promise<boolean>;
  purgeRecycled: (itemId: string | "all", confirm: string) => Promise<boolean>;
  slotRegistry: Record<string, CmsSlotMeta>;
  sectionRegistry: Record<string, CmsSectionMeta>;
  registerSlotMeta: (meta: CmsSlotMeta) => void;
  registerSectionMeta: (meta: CmsSectionMeta) => void;
  updateSlot: (slotKey: string, patch: Partial<CmsSlotValue>) => void;
  resetSlot: (slotKey: string) => void;
  updateNavigation: (nextNav: CmsNavItem[]) => void;
  updateSection: (sectionKey: string, patch: Partial<CmsSectionConfig>) => void;
  resetSection: (sectionKey: string) => void;
  /** Gives the listed section keys the order they are listed in (one undo step). */
  reorderSections: (orderedKeys: string[]) => void;
  /** Adds a Founder-made section right after `anchorKey`, then re-numbers the page's sections. Returns the new key. */
  insertSectionAfter: (anchorKey: string, template: CmsSectionTemplateId, siblingKeys: string[]) => string;
  /** Copies a Founder-added section directly after itself. Returns the new key, or null when not allowed. */
  duplicateSection: (sectionKey: string, siblingKeys: string[]) => string | null;
  /** Removes a section from the page. Added sections are deleted; built-in ones are hidden and can be restored. */
  removeSection: (sectionKey: string) => void;
  restoreSection: (sectionKey: string) => void;
  setCustomSectionBlocks: (sectionKey: string, blocks: CmsBlock[], label?: string) => void;
  updateAnnouncement: (patch: Partial<CmsAnnouncement>) => void;
  updateVisualTokens: (patch: Partial<CmsVisualTokens>) => void;
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  hasUnsavedChanges: boolean;
  saving: boolean;
  statusMessage: string | null;
  errorMessage: string | null;
  /** True after the server refused a save because someone else changed the site or draft. */
  editConflict: boolean;
  /** Saves the editor's unsaved work to a file so it can be re-applied after reloading. */
  downloadMyEdits: () => void;
  /** Set when a save was refused because the site or draft changed elsewhere. Unsaved changes are kept meanwhile. */
  conflict: CmsConflictInfo | null;
  /** Explicit re-base: put this editor's unsaved changes on top of the latest version (nothing is saved). */
  rebaseOntoLatest: () => void;
  /** Discards local edits and loads the latest version from the server. */
  loadLatestAfterConflict: () => Promise<void>;
  clearMessages: () => void;
  /** Saves the draft. `quiet` is used when it saves itself: no message, and no entry in the activity log. */
  saveDraft: (note?: string, quiet?: boolean) => Promise<boolean>;
  publish: (note?: string) => Promise<boolean>;
  discardDraft: () => Promise<boolean>;
  finishEditing: () => Promise<boolean>;
  /** Whether publishing now would change anything for visitors. */
  differs: boolean;
  /** The saved draft has been loaded, so what is on the page is the latest. */
  ready: boolean;
  rollback: (targetVersion: number) => Promise<boolean>;
  /** Founder only: applies the reviewed site structure update. */
  applyStructureUpdate: (planFingerprint: string) => Promise<boolean>;
  /** Founder only: reverses only what the structure update changed ("Undo menu update"). Never a full rollback. */
  revertStructureUpdate: () => Promise<boolean>;
  /** Whether the structure update is applied (and can be undone) on this site. */
  structureUpdate: StructureUpdateSummary | null;
  updatePermissions: (nextPerms: Partial<CmsEditorPermissions>) => Promise<boolean>;
  reloadEditorState: () => Promise<void>;
}

const VisualCmsContext = createContext<VisualCmsContextValue | null>(null);

let cachedPublished: VisualCmsState | null = null;
let cachedAt = 0;
let inFlightPublicFetch: Promise<VisualCmsState> | null = null;

function readClientCache(): VisualCmsState | null {
  if (typeof window === "undefined") return null;
  if (cachedPublished && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedPublished;
  }
  try {
    const raw = window.sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { ts?: number; data?: unknown };
    if (
      parsed &&
      typeof parsed.ts === "number" &&
      Date.now() - parsed.ts < CACHE_TTL_MS &&
      parsed.data
    ) {
      const normalized = normalizeVisualCmsState(parsed.data);
      cachedPublished = normalized;
      cachedAt = parsed.ts;
      return normalized;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeClientCache(state: VisualCmsState): void {
  cachedPublished = state;
  cachedAt = Date.now();
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ ts: cachedAt, data: state })
    );
  } catch {
    // ignore quota errors
  }
}

async function fetchPublishedCmsOnce(force = false): Promise<VisualCmsState> {
  if (inFlightPublicFetch) return inFlightPublicFetch;
  if (!force) {
    const cached = readClientCache();
    if (cached) return cached;
  }

  // "no-cache" = always revalidate with the server (cheap 304 when unchanged),
  // never trust a stored copy for freshness.
  inFlightPublicFetch = fetch("/api/cms", { cache: "no-cache" })
    .then(async (res) => {
      if (!res.ok) return DEFAULT_VISUAL_CMS_STATE;
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        published?: unknown;
        hiddenPages?: unknown;
        khojiOpen?: unknown;
      } | null;
      setHiddenPages(json?.hiddenPages); setKhojiOpen(json?.khojiOpen);
      const state = normalizeVisualCmsState(json?.published);
      writeClientCache(state);
      return state;
    })
    .catch(() => DEFAULT_VISUAL_CMS_STATE)
    .finally(() => {
      inFlightPublicFetch = null;
    });

  return inFlightPublicFetch;
}

export interface CmsConflictInfo {
  kind: "site" | "draft" | "base";
  message: string;
  latestPublished: VisualCmsState;
  latestDraft: VisualCmsDraft | null;
  /** What this editor's changes were made on; null when that is unknown (then only "load latest" is safe). */
  mergeBase: WorkingSnapshot | null;
}

type SessionBase = EditSessionBase<WorkingSnapshot>;

/** What an editor that just loaded this server state is based on. */
function sessionBaseFrom(pub: VisualCmsState, draft: VisualCmsDraft | null): SessionBase {
  return {
    version: pub.version,
    revisionId: pub.revisionId,
    draftRevision: draft?.draftRevision ?? null,
    baseRevisionId: draft ? draft.basePublishedRevision : pub.revisionId,
    snapshot: cloneSnapshot(snapshotOf(draft ?? pub)),
  };
}

function snapshotOf(source: {
  slots: WorkingSnapshot["slots"];
  navigation: WorkingSnapshot["navigation"];
  sections?: WorkingSnapshot["sections"];
  announcement?: WorkingSnapshot["announcement"];
  visualTokens: WorkingSnapshot["visualTokens"];
  pages?: WorkingSnapshot["pages"];
  records?: WorkingSnapshot["records"];
}): WorkingSnapshot {
  return {
    slots: source.slots,
    navigation: source.navigation,
    sections: source.sections || {},
    announcement: source.announcement || DEFAULT_CMS_ANNOUNCEMENT,
    visualTokens: source.visualTokens,
    pages: source.pages || {},
    records: source.records || {},
  };
}

function isWorkingSnapshot(v: unknown): v is WorkingSnapshot {
  const o = v as Partial<WorkingSnapshot> | null;
  return Boolean(o && typeof o === "object" && o.slots && typeof o.slots === "object" && o.sections && typeof o.sections === "object" && Array.isArray(o.navigation));
}

function cloneSnapshot(snap: WorkingSnapshot): WorkingSnapshot {
  return {
    slots: JSON.parse(JSON.stringify(snap.slots)) as Record<string, CmsSlotValue>,
    navigation: JSON.parse(JSON.stringify(snap.navigation)) as CmsNavItem[],
    sections: JSON.parse(JSON.stringify(snap.sections)) as Record<string, CmsSectionConfig>,
    announcement: { ...snap.announcement },
    visualTokens: { ...snap.visualTokens },
    pages: JSON.parse(JSON.stringify(snap.pages || {})) as Record<string, CmsPage>,
    records: JSON.parse(JSON.stringify(snap.records || {})) as CmsRecords,
  };
}

export function VisualCmsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isAdmin, isPageEditor, loaded: roleLoaded } = useCurrentUserRole();
  const canEdit = Boolean(roleLoaded && (isAdmin || isPageEditor));

  const [published, setPublished] = useState<VisualCmsState>(
    DEFAULT_VISUAL_CMS_STATE
  );
  const [draft, setDraft] = useState<VisualCmsDraft | null>(null);
  const [revisions, setRevisions] = useState<VisualCmsRevision[]>([]);
  const [capabilities, setCapabilities] = useState<CmsEditorCapabilities | null>(
    null
  );
  const [structureUpdate, setStructureUpdate] = useState<StructureUpdateSummary | null>(null);

  const [editMode, setEditModeState] = useState(false);
  const [previewDraft, setPreviewDraft] = useState(true);
  const [peek, setPeek] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => { if (!editMode) setPeek(false); }, [editMode]);
  const [mode, setModeState] = useState<CmsMode>("content");
  const [viewportPreview, setViewportPreview] =
    useState<CmsViewportPreview>("desktop");
  const [selectedSlotKey, setSelectedSlotKey] = useState<string | null>(null);

  const [working, setWorking] = useState<WorkingSnapshot>(() => ({
    slots: {},
    navigation: DEFAULT_VISUAL_CMS_STATE.navigation,
    sections: {},
    announcement: DEFAULT_CMS_ANNOUNCEMENT,
    visualTokens: DEFAULT_VISUAL_CMS_STATE.visualTokens,
    pages: {},
    records: {},
  }));
  const [past, setPast] = useState<WorkingSnapshot[]>([]);
  const [future, setFuture] = useState<WorkingSnapshot[]>([]);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  // History lives in refs so each edit/undo/redo is one plain, synchronous step. (State updater functions must be
  // pure: React may run them twice, which used to record every edit twice and made Undo look like it did nothing.)
  const workingRef = useRef(working);
  workingRef.current = working;
  const pastRef = useRef<WorkingSnapshot[]>([]);
  // Fingerprint of the draft/published state the current history was recorded against (see lib/cms-edit-session).
  const baseFingerprintRef = useRef("");
  // The last saved state (draft, or published when there is no draft), as canonical JSON. "Unsaved changes" means the
  // working copy differs from it, so undoing back to it is correctly reported as nothing unsaved.
  const baselineJsonRef = useRef<string | null>(null);
  const isDirty = useCallback((snap: WorkingSnapshot) => baselineJsonRef.current !== null && canonicalJson(snap) !== baselineJsonRef.current, []);
  // True once the editor state (and any restored session) is in place. Nothing is written to or removed from the
  // stored session before that, so a quick second refresh cannot wipe it.
  const editorReadyRef = useRef(false);
  const editModeRef = useRef(false);
  const persistSessionNowRef = useRef<() => void>(() => {});
  const futureRef = useRef<WorkingSnapshot[]>([]);
  pastRef.current = past;
  futureRef.current = future;

  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [editConflict, setEditConflict] = useState(false);
  const [conflict, setConflict] = useState<CmsConflictInfo | null>(null);
  const conflictRef = useRef<CmsConflictInfo | null>(null);
  conflictRef.current = conflict;
  // What the working copy is built on. Every write sends exactly this, and it changes ONLY when this editor loads
  // server state, saves, or explicitly re-bases: never because some other part of the page fetched newer content.
  const sessionBaseRef = useRef<SessionBase | null>(null);

  const slotRegistryRef = useRef<Record<string, CmsSlotMeta>>({});
  const [slotRegistry, setSlotRegistry] = useState<Record<string, CmsSlotMeta>>(
    {}
  );
  const sectionRegistryRef = useRef<Record<string, CmsSectionMeta>>({});
  const [sectionRegistry, setSectionRegistry] = useState<
    Record<string, CmsSectionMeta>
  >({});

  // Initial deduplicated public load (max 1 fetch per page load)
  useEffect(() => {
    let active = true;
    const apply = (state: VisualCmsState) => {
      // Once the editor has loaded its own state, the public copy must not replace the working copy or what it is
      // based on (that is how an older page could otherwise be saved over a newer one).
      if (!active || editorReadyRef.current) return;
      setPublished(state);
      setWorking({
        slots: state.slots,
        navigation: state.navigation,
        sections: state.sections,
        announcement: state.announcement,
        visualTokens: state.visualTokens,
        pages: state.pages || {},
        records: state.records || {},
      });
    };
    // Paint from the session copy at once, then ALWAYS revalidate so a newly
    // published change is visible on this very visit.
    const hadCache = Boolean(readClientCache());
    void fetchPublishedCmsOnce().then((state) => {
      apply(state);
      if (!hadCache) return; // that was already a network revalidation
      void fetchPublishedCmsOnce(true).then((fresh) => {
        if (JSON.stringify(fresh) !== JSON.stringify(state)) apply(fresh);
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const reloadEditorState = useCallback(async () => {
    if (!canEdit) return;
    try {
      const headers = await getFreshAuthHeaders();
      const res = await fetch("/api/cms?mode=editor", {
        headers,
        cache: "no-store",
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        published?: unknown;
        draft?: VisualCmsDraft | null;
        draftBase?: unknown;
        revisions?: VisualCmsRevision[];
        capabilities?: CmsEditorCapabilities;
        structureUpdate?: StructureUpdateSummary | null;
        error?: string;
      } | null;
      if (!res.ok || !json?.ok) {
        setErrorMessage(json?.error || "Could not load editor state.");
        return;
      }
      setStructureUpdate(json.structureUpdate ?? null);
      const nextPub = normalizeVisualCmsState(json.published);
      const nextDraft = json.draft || null;
      setPublished(nextPub);
      writeClientCache(nextPub);
      setDraft(nextDraft);
      setRevisions(Array.isArray(json.revisions) ? json.revisions : []);
      setCapabilities(json.capabilities || null);
      sessionBaseRef.current = sessionBaseFrom(nextPub, nextDraft);
      setConflict(null);
      setEditConflict(false);

      const source = json.draft || nextPub;
      baseFingerprintRef.current = fingerprintState(snapshotOf(source));
      const saved = cloneSnapshot(snapshotOf(source));
      baselineJsonRef.current = canonicalJson(saved);
      workingRef.current = saved;
      pastRef.current = [];
      futureRef.current = [];
      setWorking(saved);
      setPast([]);
      setFuture([]);
      const restored = decodeEditSession(restoreUnsavedRef.current, baseFingerprintRef.current, isWorkingSnapshot);
      restoreUnsavedRef.current = null;
      editorReadyRef.current = true;
      setReady(true);
      const serverBase = sessionBaseRef.current;
      // Only unsaved changes need protecting: a stored session whose working copy equals what it was based on
      // (for example just Undo history after a publish) is simply replaced by the latest version.
      const restoredHasChanges =
        restored && (!restored.session || canonicalJson(restored.working) !== canonicalJson(restored.session.snapshot));
      const restoredIsStale =
        restored &&
        restoredHasChanges &&
        (restored.session
          ? restored.session.version !== serverBase.version ||
            restored.session.revisionId !== serverBase.revisionId ||
            restored.session.draftRevision !== serverBase.draftRevision
          : !restored.historyKept);
      if (restored && restoredIsStale) {
        // The unsaved changes were made on a version that has since changed (another tab or editor saved or
        // published). Keep them here, unsaved, and ask before anything is combined: never adopt them silently.
        workingRef.current = cloneSnapshot(restored.working);
        pastRef.current = [];
        futureRef.current = [];
        setWorking(workingRef.current);
        setPast([]);
        setFuture([]);
        setHasUnsavedChanges(true);
        if (restored.session) sessionBaseRef.current = restored.session;
        setConflict({
          kind: restored.session && restored.session.draftRevision !== serverBase.draftRevision ? "draft" : "site",
          message:
            "Your unsaved changes were kept, but the site or draft was changed elsewhere since you made them (another tab or editor). Nothing has been saved or combined yet.",
          latestPublished: nextPub,
          latestDraft: nextDraft,
          mergeBase: restored.session ? restored.session.snapshot : null,
        });
        setEditConflict(true);
      } else if (restored && !restoredHasChanges && restored.session && restored.session.version !== serverBase.version) {
        // Nothing unsaved, and the site moved on: show the latest version, start a fresh history.
        setHasUnsavedChanges(false);
      } else if (restored) {
        workingRef.current = cloneSnapshot(restored.working);
        pastRef.current = restored.past.map(cloneSnapshot);
        futureRef.current = restored.future.map(cloneSnapshot);
        setWorking(workingRef.current);
        setPast(pastRef.current);
        setFuture(futureRef.current);
        setHasUnsavedChanges(isDirty(workingRef.current));
        if (isDirty(workingRef.current)) setStatusMessage(
          restored.historyKept
            ? "Your unsaved changes were restored."
            : "Your unsaved changes were restored. Undo history was cleared because this content was saved or published elsewhere since."
        );
      } else {
        setHasUnsavedChanges(false);
      }
      // A draft saved before Fix Pack 3 on an older live version must be re-based before it can be saved.
      if (nextDraft && nextDraft.basePublishedRevision !== nextPub.revisionId && !(restored && restoredIsStale)) {
        const draftBase = json.draftBase ? normalizeVisualCmsState(json.draftBase) : null;
        setConflict({
          kind: "base",
          message:
            "This draft was started on an older version of the live site. Put its changes on top of the latest version before saving or publishing, so newer published changes are not undone.",
          latestPublished: nextPub,
          latestDraft: nextDraft,
          mergeBase: draftBase ? cloneSnapshot(snapshotOf(draftBase)) : null,
        });
        setEditConflict(true);
      }
    } catch {
      setErrorMessage("Network error while loading Visual CMS editor state.");
    }
  }, [canEdit, isDirty]);

  /** Reads the editor state from the server without changing anything on screen. */
  const fetchEditorState = useCallback(async () => {
    try {
      const res = await fetch("/api/cms?mode=editor", { headers: await getFreshAuthHeaders(), cache: "no-store" });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        published?: unknown;
        draft?: VisualCmsDraft | null;
        revisions?: VisualCmsRevision[];
        capabilities?: CmsEditorCapabilities;
        structureUpdate?: StructureUpdateSummary | null;
      } | null;
      if (!res.ok || !json?.ok) return null;
      return { ...json, published: normalizeVisualCmsState(json.published), draft: json.draft || null };
    } catch {
      return null;
    }
  }, []);

  /**
   * After an action that changed saved content on the server (restore, rollback, import, permissions, menu update):
   * load the new state and keep this editor's unsaved changes on top of it (they are not lost and not saved).
   */
  const refreshKeepingUnsaved = useCallback(async () => {
    const latest = await fetchEditorState();
    if (!latest) {
      await reloadEditorState();
      return;
    }
    const oldBase = sessionBaseRef.current;
    const theirs = cloneSnapshot(snapshotOf(latest.draft ?? latest.published));
    const merged = oldBase ? rebaseCmsContent(oldBase.snapshot, workingRef.current, theirs).merged : theirs;
    setPublished(latest.published);
    writeClientCache(latest.published);
    setDraft(latest.draft);
    if (Array.isArray(latest.revisions)) setRevisions(latest.revisions);
    if (latest.capabilities) setCapabilities(latest.capabilities);
    setStructureUpdate(latest.structureUpdate ?? null);
    sessionBaseRef.current = sessionBaseFrom(latest.published, latest.draft);
    baseFingerprintRef.current = fingerprintState(theirs);
    baselineJsonRef.current = canonicalJson(theirs);
    workingRef.current = cloneSnapshot(merged);
    pastRef.current = [];
    futureRef.current = [];
    setWorking(workingRef.current);
    setPast([]);
    setFuture([]);
    setHasUnsavedChanges(isDirty(workingRef.current));
  }, [fetchEditorState, reloadEditorState, isDirty]);

  const setEditMode = useCallback(
    (next: boolean) => {
      if (next && !canEdit) return;
      if (!next && hasUnsavedChanges) {
        const confirmed =
          typeof window === "undefined" ||
          window.confirm(
            "You have unsaved Visual CMS changes. Exit Edit Mode without saving?"
          );
        if (!confirmed) return;
      }
      setEditModeState(next);
      if (next) {
        void reloadEditorState();
      } else {
        setSelectedSlotKey(null);
        setViewportPreview("desktop");
        setHasUnsavedChanges(false);
      }
    },
    [canEdit, hasUnsavedChanges, reloadEditorState]
  );

  // Editing survives moving between pages and a full reload (this browser tab only): the editing switch and any
  // unsaved working copy are kept in sessionStorage, and cleared on exit, save, publish or discard.
  const EDIT_FLAG_KEY = CMS_EDIT_FLAG_KEY;
  const UNSAVED_KEY = CMS_UNSAVED_KEY;
  const restoreUnsavedRef = useRef<string | null>(null);
  const resumedRef = useRef(false);
  useEffect(() => {
    if (resumedRef.current || !canEdit) return;
    resumedRef.current = true;
    // The device-preview iframe shares this tab's sessionStorage; it must stay view-only and never resume editing.
    if (new URLSearchParams(window.location.search).get(DEVICE_FRAME_PARAM) === "1") return;
    try {
      if (window.sessionStorage.getItem(EDIT_FLAG_KEY) !== "1") return;
      restoreUnsavedRef.current = window.sessionStorage.getItem(UNSAVED_KEY);
    } catch { return; }
    setEditModeState(true);
    void reloadEditorState();
  }, [canEdit, reloadEditorState]);
  editModeRef.current = editMode;
  const wasEditingRef = useRef(false);
  useEffect(() => {
    // Only a real switch from editing to not editing clears the stored session. (On load, resuming sets edit mode
    // one render later; treating that first render as an "exit" used to wipe the stored session for a moment, so a
    // quick second refresh could lose it.)
    const wasEditing = wasEditingRef.current;
    wasEditingRef.current = editMode;
    if (!editMode && !wasEditing) return;
    try {
      if (editMode) window.sessionStorage.setItem(EDIT_FLAG_KEY, "1");
      else {
        editorReadyRef.current = false;
        setReady(false);
        window.sessionStorage.removeItem(EDIT_FLAG_KEY);
        window.sessionStorage.removeItem(UNSAVED_KEY);
      }
    } catch { /* storage unavailable: editing still works, it just will not resume */ }
  }, [editMode]);
  // Written synchronously on every edit, undo and redo (not after a delay), again after each render, and once more
  // when the page is being left, so an immediate refresh keeps the latest change and its undo history.
  persistSessionNowRef.current = () => {
    if (!editModeRef.current || !editorReadyRef.current || isVisitorPreviewFrame()) return;
    try {
      const keep = isDirty(workingRef.current) || pastRef.current.length > 0 || futureRef.current.length > 0;
      if (keep) window.sessionStorage.setItem(UNSAVED_KEY, encodeEditSession(baseFingerprintRef.current, workingRef.current, pastRef.current, futureRef.current, sessionBaseRef.current));
      else window.sessionStorage.removeItem(UNSAVED_KEY);
    } catch { /* too large or unavailable */ }
  };
  useEffect(() => {
    persistSessionNowRef.current();
  }, [editMode, hasUnsavedChanges, working, past, future]);
  useEffect(() => {
    if (!editMode) return;
    const flush = () => persistSessionNowRef.current();
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
    };
  }, [editMode]);

  // Warn before closing tab with unsaved changes
  useEffect(() => {
    if (!editMode || !hasUnsavedChanges) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [editMode, hasUnsavedChanges]);

  // Device preview: inside the preview iframe (?cms-device=1) the Founder's unsaved working copy arrives by
  // postMessage from the same origin and is rendered as if it were the draft view. The frame is view-only.
  const [frameWorking, setFrameWorking] = useState<WorkingSnapshot | null>(null);
  const isDeviceFrame = typeof window !== "undefined" && new URLSearchParams(window.location.search).get(DEVICE_FRAME_PARAM) === "1";
  useEffect(() => {
    if (!isDeviceFrame) return;
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const d = e.data as { type?: string; working?: WorkingSnapshot } | null;
      if (d?.type === DEVICE_STATE_MESSAGE && d.working && typeof d.working === "object") setFrameWorking(d.working);
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [isDeviceFrame]);
  const draftSource: WorkingSnapshot = frameWorking ?? working;
  const showDraft = !!frameWorking || (editMode && previewDraft);

  // Apply controlled visual token attributes on <html>
  const effectiveTokens = useMemo(() => {
    if (showDraft) return draftSource.visualTokens;
    if (editMode && !previewDraft) return published.visualTokens;
    return published.visualTokens;
  }, [showDraft, editMode, previewDraft, draftSource.visualTokens, published.visualTokens]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.setAttribute("data-cms-radius", effectiveTokens.cardRadius);
    root.setAttribute("data-cms-shadow", effectiveTokens.cardShadow);
    root.setAttribute("data-cms-spacing", effectiveTokens.sectionSpacing);
    root.setAttribute("data-cms-hover", effectiveTokens.hoverAnimation);
    root.setAttribute("data-cms-grid", effectiveTokens.gridStyle);
    root.setAttribute("data-cms-surface", effectiveTokens.cardSurface);
    root.setAttribute("data-cms-font-scale", effectiveTokens.fontScale);
    root.setAttribute("data-cms-accent", effectiveTokens.accentPreset);
    root.setAttribute("data-cms-card-density", effectiveTokens.cardDensity);
    root.setAttribute(
      "data-cms-magnetic-intensity",
      effectiveTokens.magneticIntensity
    );
    root.setAttribute(
      "data-cms-magnetic",
      effectiveTokens.magneticCards ? "on" : "off"
    );
    root.setAttribute("data-cms-edit-mode", editMode && ready && !peek ? "on" : "off");
    root.setAttribute("data-cms-heading-font", effectiveTokens.headingFont);
    root.setAttribute("data-cms-body-font", effectiveTokens.bodyFont);
    root.setAttribute("data-cms-heading-scale", effectiveTokens.headingScale);
    root.setAttribute("data-cms-line-height", effectiveTokens.lineHeight);
    root.setAttribute("data-cms-width", effectiveTokens.contentWidth);
    root.setAttribute("data-cms-bg", effectiveTokens.backgroundStyle);
    root.setAttribute("data-cms-border", effectiveTokens.borderStyle);
    root.setAttribute("data-cms-motion", effectiveTokens.motion);
    // Colour overrides: inline custom properties beat every theme block.
    const nextVars = colorOverrideVars(effectiveTokens.colors || {});
    for (const name of COLOR_VAR_NAMES) {
      if (!(name in nextVars)) root.style.removeProperty(name);
    }
    for (const [name, value] of Object.entries(nextVars)) {
      root.style.setProperty(name, value);
    }
  }, [effectiveTokens, editMode, ready, peek]);

  const registerSlotMeta = useCallback((meta: CmsSlotMeta) => {
    const existing = slotRegistryRef.current[meta.slotKey];
    if (
      existing &&
      existing.label === meta.label &&
      existing.defaultText === meta.defaultText &&
      existing.defaultTextPa === meta.defaultTextPa &&
      Boolean(existing.lockedCanonical) === Boolean(meta.lockedCanonical) &&
      Boolean(existing.allowsImage) === Boolean(meta.allowsImage) &&
      Boolean(existing.allowsHref) === Boolean(meta.allowsHref)
    ) {
      return;
    }
    slotRegistryRef.current[meta.slotKey] = meta;
    setSlotRegistry({ ...slotRegistryRef.current });
  }, []);

  const registerSectionMeta = useCallback((meta: CmsSectionMeta) => {
    const existing = sectionRegistryRef.current[meta.sectionKey];
    if (
      existing &&
      existing.label === meta.label &&
      existing.defaultOrder === meta.defaultOrder
    ) {
      return;
    }
    sectionRegistryRef.current[meta.sectionKey] = meta;
    setSectionRegistry({ ...sectionRegistryRef.current });
  }, []);

  const commitWorkingChange = useCallback(
    (updater: (prev: WorkingSnapshot) => WorkingSnapshot) => {
      const prev = workingRef.current;
      const next = updater(cloneSnapshot(prev));
      const nextPast = [...pastRef.current.slice(-(MAX_HISTORY - 1)), cloneSnapshot(prev)];
      workingRef.current = next;
      pastRef.current = nextPast;
      futureRef.current = [];
      setWorking(next);
      setPast(nextPast);
      setFuture([]);
      setHasUnsavedChanges(isDirty(next));
      persistSessionNowRef.current();
    },
    [isDirty]
  );

  const updateSlot = useCallback(
    (slotKey: string, patch: Partial<CmsSlotValue>) => {
      const cleanKey = slotKey.trim().toLowerCase();
      if (isProtectedSlotKey(cleanKey)) {
        setErrorMessage(
          `Canonical or security-protected key "${slotKey}" cannot be edited inline.`
        );
        return;
      }
      const meta = slotRegistryRef.current[cleanKey];
      if (meta?.lockedCanonical) {
        setErrorMessage(
          `"${meta.label}" is locked to protect canonical Gurbani or primary source text.`
        );
        return;
      }

      commitWorkingChange((prev) => {
        const current = prev.slots[cleanKey] || {};
        const nextSlot: CmsSlotValue = { ...current };
        if (patch.text !== undefined) {
          nextSlot.text = sanitizeCmsText(patch.text, 2000);
        }
        if (patch.textPa !== undefined) {
          nextSlot.textPa = sanitizeCmsText(patch.textPa, 2000);
        }
        if (patch.href !== undefined) {
          nextSlot.href = sanitizeCmsHref(patch.href);
        }
        if (patch.imageUrl !== undefined) {
          nextSlot.imageUrl = sanitizeCmsImageUrl(patch.imageUrl);
        }
        if (typeof patch.posX === "number" && Number.isFinite(patch.posX)) {
          nextSlot.posX = Math.max(0, Math.min(100, Math.round(patch.posX)));
        }
        if (typeof patch.posY === "number" && Number.isFinite(patch.posY)) {
          nextSlot.posY = Math.max(0, Math.min(100, Math.round(patch.posY)));
        }
        if (typeof patch.zoom === "number" && Number.isFinite(patch.zoom)) {
          nextSlot.zoom = Math.max(80, Math.min(200, Math.round(patch.zoom)));
        }
        if (patch.aspectRatio !== undefined) {
          nextSlot.aspectRatio = patch.aspectRatio;
        }
        if (patch.hidden !== undefined) {
          nextSlot.hidden = Boolean(patch.hidden);
        }
        nextSlot.updatedAt = new Date().toISOString();
        return {
          ...prev,
          slots: { ...prev.slots, [cleanKey]: nextSlot },
        };
      });
    },
    [commitWorkingChange]
  );

  const resetSlot = useCallback(
    (slotKey: string) => {
      const cleanKey = slotKey.trim().toLowerCase();
      commitWorkingChange((prev) => {
        const nextSlots = { ...prev.slots };
        delete nextSlots[cleanKey];
        return { ...prev, slots: nextSlots };
      });
    },
    [commitWorkingChange]
  );

  const updateNavigation = useCallback(
    (nextNav: CmsNavItem[]) => {
      commitWorkingChange((prev) => ({
        ...prev,
        navigation: nextNav.map((item, idx) => ({ ...item, order: idx })),
      }));
    },
    [commitWorkingChange]
  );

  const updateSection = useCallback(
    (sectionKey: string, patch: Partial<CmsSectionConfig>) => {
      const cleanKey = sectionKey.trim().toLowerCase();
      commitWorkingChange((prev) => ({
        ...prev,
        sections: {
          ...prev.sections,
          [cleanKey]: { ...(prev.sections[cleanKey] || {}), ...patch },
        },
      }));
    },
    [commitWorkingChange]
  );

  const reorderSections = useCallback(
    (orderedKeys: string[]) => {
      commitWorkingChange((prev) => {
        const sections = { ...prev.sections };
        orderedKeys.forEach((rawKey, idx) => {
          const k = rawKey.trim().toLowerCase();
          sections[k] = { ...(sections[k] || {}), order: Math.min(500, idx * 5) };
        });
        return { ...prev, sections };
      });
    },
    [commitWorkingChange]
  );

  const insertSectionAfter = useCallback(
    (anchorKey: string, template: CmsSectionTemplateId, siblingKeys: string[]) => {
      const anchor = anchorKey.trim().toLowerCase();
      const key = `custom.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      const t = buildSectionTemplate(template);
      commitWorkingChange((prev) => {
        const order = siblingKeys.map((k) => k.trim().toLowerCase());
        const at = order.indexOf(anchor);
        order.splice(at >= 0 ? at + 1 : order.length, 0, key);
        const sections = { ...prev.sections, [key]: { custom: { label: t.label, anchor, blocks: t.blocks } } as CmsSectionConfig };
        order.forEach((k, idx) => {
          sections[k] = { ...(sections[k] || {}), order: Math.min(500, idx * 5) };
        });
        return { ...prev, sections };
      });
      return key;
    },
    [commitWorkingChange]
  );

  const duplicateSection = useCallback(
    (sectionKey: string, siblingKeys: string[]) => {
      const src = sectionKey.trim().toLowerCase();
      const cfg = working.sections[src];
      if (!cfg?.custom) return null;
      const key = `custom.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      commitWorkingChange((prev) => {
        const order = siblingKeys.map((k) => k.trim().toLowerCase());
        const at = order.indexOf(src);
        order.splice(at >= 0 ? at + 1 : order.length, 0, key);
        const base = prev.sections[src];
        const sections = {
          ...prev.sections,
          [key]: { custom: { ...base.custom!, label: `${base.custom!.label} (copy)`.slice(0, 80), blocks: JSON.parse(JSON.stringify(base.custom!.blocks)) } } as CmsSectionConfig,
        };
        order.forEach((k, idx) => {
          sections[k] = { ...(sections[k] || {}), order: Math.min(500, idx * 5) };
        });
        return { ...prev, sections };
      });
      return key;
    },
    [commitWorkingChange, working.sections]
  );

  const removeSection = useCallback(
    (sectionKey: string) => {
      const k = sectionKey.trim().toLowerCase();
      commitWorkingChange((prev) => {
        const sections = { ...prev.sections };
        if (sections[k]?.custom) delete sections[k];
        else sections[k] = { ...(sections[k] || {}), removed: true, hidden: true };
        return { ...prev, sections };
      });
    },
    [commitWorkingChange]
  );

  const restoreSection = useCallback(
    (sectionKey: string) => {
      const k = sectionKey.trim().toLowerCase();
      commitWorkingChange((prev) => ({
        ...prev,
        sections: { ...prev.sections, [k]: { ...(prev.sections[k] || {}), removed: false, hidden: false } },
      }));
    },
    [commitWorkingChange]
  );

  const setCustomSectionBlocks = useCallback(
    (sectionKey: string, blocks: CmsBlock[], label?: string) => {
      const k = sectionKey.trim().toLowerCase();
      commitWorkingChange((prev) => {
        const cur = prev.sections[k];
        if (!cur?.custom) return prev;
        return { ...prev, sections: { ...prev.sections, [k]: { ...cur, custom: { ...cur.custom, blocks, label: label ?? cur.custom.label } } } };
      });
    },
    [commitWorkingChange]
  );

  const resetSection = useCallback(
    (sectionKey: string) => {
      const cleanKey = sectionKey.trim().toLowerCase();
      const prefix = `${cleanKey}.`;
      commitWorkingChange((prev) => {
        const nextSections = { ...prev.sections };
        delete nextSections[cleanKey];
        const nextSlots: Record<string, CmsSlotValue> = {};
        for (const [k, v] of Object.entries(prev.slots)) {
          if (!k.startsWith(prefix)) {
            nextSlots[k] = v;
          }
        }
        return {
          ...prev,
          sections: nextSections,
          slots: nextSlots,
        };
      });
    },
    [commitWorkingChange]
  );

  const updateAnnouncement = useCallback(
    (patch: Partial<CmsAnnouncement>) => {
      commitWorkingChange((prev) => ({
        ...prev,
        announcement: {
          ...prev.announcement,
          ...(patch.enabled !== undefined ? { enabled: Boolean(patch.enabled) } : {}),
          ...(patch.text !== undefined
            ? { text: sanitizeCmsText(patch.text, 280) }
            : {}),
          ...(patch.href !== undefined ? { href: sanitizeCmsHref(patch.href) } : {}),
        },
      }));
    },
    [commitWorkingChange]
  );

  const updateVisualTokens = useCallback(
    (patch: Partial<CmsVisualTokens>) => {
      commitWorkingChange((prev) => ({
        ...prev,
        visualTokens: { ...prev.visualTokens, ...patch },
      }));
    },
    [commitWorkingChange]
  );

  const updateRecord = useCallback<VisualCmsContextValue["updateRecord"]>((collection, id, { values, ...flags }) => {
    commitWorkingChange((prev) => {
      const key = recordKey(collection, id), before = prev.records[key] ?? {}, merged: Record<string, RecordValue> = { ...before.values };
      for (const [field, value] of Object.entries(values ?? {})) if (value === undefined) delete merged[field]; else merged[field] = value;
      const next: CmsRecord = { ...before, ...flags, values: merged, updatedAt: new Date().toISOString() };
      for (const flag of ["hidden", "archived"] as const) if (!next[flag]) delete next[flag];
      if (!Object.keys(merged).length) delete next.values;
      const records = { ...prev.records };
      if (next.values || next.hidden || next.archived || next.added) records[key] = next; else delete records[key];
      return { ...prev, records };
    });
  }, [commitWorkingChange]);
  const addRecord = useCallback<VisualCmsContextValue["addRecord"]>((collection, id, values) => {
    commitWorkingChange((prev) => ({ ...prev, records: { ...prev.records, [recordKey(collection, id)]: { added: true, values, updatedAt: new Date().toISOString() } } }));
  }, [commitWorkingChange]);
  const orderRecords = useCallback<VisualCmsContextValue["orderRecords"]>((collection, ids) => {
    commitWorkingChange((prev) => ({ ...prev, records: { ...prev.records, [recordKey(collection, "@order")]: { order: ids } } }));
  }, [commitWorkingChange]);
  const resetRecord = useCallback<VisualCmsContextValue["resetRecord"]>((collection, id) => {
    commitWorkingChange((prev) => { const records = { ...prev.records }; delete records[recordKey(collection, id)]; return { ...prev, records }; });
  }, [commitWorkingChange]);

  const updatePages = useCallback(
    (next: Record<string, CmsPage>) => {
      commitWorkingChange((prev) => ({ ...prev, pages: next }));
    },
    [commitWorkingChange]
  );

  const undo = useCallback(() => {
    const past = pastRef.current;
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    const current = workingRef.current;
    const nextPast = past.slice(0, -1);
    const nextFuture = [cloneSnapshot(current), ...futureRef.current.slice(0, MAX_HISTORY - 1)];
    workingRef.current = cloneSnapshot(previous);
    pastRef.current = nextPast;
    futureRef.current = nextFuture;
    setWorking(workingRef.current);
    setPast(nextPast);
    setFuture(nextFuture);
    setHasUnsavedChanges(isDirty(workingRef.current));
    persistSessionNowRef.current();
  }, [isDirty]);

  const redo = useCallback(() => {
    const future = futureRef.current;
    if (future.length === 0) return;
    const next = future[0];
    const current = workingRef.current;
    const nextPast = [...pastRef.current.slice(-(MAX_HISTORY - 1)), cloneSnapshot(current)];
    const nextFuture = future.slice(1);
    workingRef.current = cloneSnapshot(next);
    pastRef.current = nextPast;
    futureRef.current = nextFuture;
    setWorking(workingRef.current);
    setPast(nextPast);
    setFuture(nextFuture);
    setHasUnsavedChanges(isDirty(workingRef.current));
    persistSessionNowRef.current();
  }, [isDirty]);

  const downloadMyEdits = useCallback(() => {
    try {
      const blob = new Blob([JSON.stringify(workingRef.current, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `my-unsaved-edits-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      /* ignore */
    }
  }, []);

  const loadLatestAfterConflict = useCallback(async () => {
    // Explicit choice to drop the unsaved changes (the person can download them first).
    try {
      window.sessionStorage.removeItem(UNSAVED_KEY);
    } catch {
      /* unavailable */
    }
    restoreUnsavedRef.current = null;
    await reloadEditorState();
    setConflict(null);
    setEditConflict(false);
    setErrorMessage(null);
    setStatusMessage("Loaded the latest version. Your unsaved changes were not kept.");
  }, [reloadEditorState, UNSAVED_KEY]);

  const rebaseOntoLatest = useCallback(() => {
    const c = conflict;
    if (!c || !c.mergeBase) return;
    // For a draft built on an older live version, the changes go on top of the live site; otherwise on top of the
    // latest saved draft (or the live site when there is no draft).
    const theirsSource = c.kind === "base" || !c.latestDraft ? c.latestPublished : c.latestDraft;
    const theirs = cloneSnapshot(snapshotOf(theirsSource));
    const result = rebaseCmsContent(c.mergeBase, workingRef.current, theirs);
    setPublished(c.latestPublished);
    setDraft(c.latestDraft);
    sessionBaseRef.current = {
      version: c.latestPublished.version,
      revisionId: c.latestPublished.revisionId,
      draftRevision: c.latestDraft?.draftRevision ?? null,
      // The combined content is now built on the current live version.
      baseRevisionId: c.latestPublished.revisionId,
      snapshot: theirs,
    };
    baseFingerprintRef.current = fingerprintState(theirs);
    baselineJsonRef.current = canonicalJson(theirs);
    workingRef.current = cloneSnapshot(result.merged);
    pastRef.current = [];
    futureRef.current = [];
    setWorking(workingRef.current);
    setPast([]);
    setFuture([]);
    setHasUnsavedChanges(isDirty(workingRef.current));
    setConflict(null);
    setEditConflict(false);
    setErrorMessage(null);
    setStatusMessage(
      `Your changes are now on top of the latest version (nothing saved yet). Review the page, then Save or Publish.` +
        (result.bothChanged.length
          ? ` Changed in both places (your version kept): ${result.bothChanged.slice(0, 6).join(", ")}${result.bothChanged.length > 6 ? "…" : ""}.`
          : "")
    );
    persistSessionNowRef.current();
  }, [conflict, isDirty]);

  const clearMessages = useCallback(() => {
    setStatusMessage(null);
    setErrorMessage(null);
  }, []);

  // One request at a time: a draft that is saving itself and a press of Publish must not look like two editors.
  const requestQueue = useRef<Promise<unknown>>(Promise.resolve());
  const runCmsMutation = useCallback(
    async (rawPayload: Record<string, unknown>, successMsg: string, after: AfterWrite = "saved") => {
      if (!canEdit) return false;
      const turn = requestQueue.current;
      let done: () => void = () => {};
      requestQueue.current = new Promise<void>((resolve) => { done = resolve; });
      await turn;
      try { return await sendCmsMutation.current(rawPayload, successMsg, after); } finally { done(); }
    },
    [canEdit]
  );
  const sendCmsMutation = useRef<(rawPayload: Record<string, unknown>, successMsg: string, after: AfterWrite) => Promise<boolean>>(async () => false);
  sendCmsMutation.current =
    async (rawPayload, successMsg, after) => {
      const base = sessionBaseRef.current;
      if (!base) {
        setErrorMessage("The editor is still loading. Try again in a moment.");
        return false;
      }
      if (conflictRef.current) {
        setErrorMessage("Resolve the conflict first: put your changes on top of the latest version, or load the latest.");
        return false;
      }
      // Every write says exactly what it was based on (as loaded by THIS editor), so the server can refuse it if
      // the live site or the draft changed in the meantime.
      const payload = {
        ...rawPayload,
        expectedVersion: base.version,
        expectedRevisionId: base.revisionId,
        expectedDraftRevision: base.draftRevision,
        baseRevisionId: base.baseRevisionId,
      };
      setEditConflict(false);
      setSaving(true);
      setErrorMessage(null);
      setStatusMessage(null);
      try {
        const authHeaders = await getFreshAuthHeaders();
        const res = await fetch("/api/cms", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...authHeaders,
          },
          body: JSON.stringify(payload),
        });
        const json = (await res.json().catch(() => null)) as {
          ok?: boolean;
          conflict?: boolean;
          conflictKind?: string;
          error?: string;
          published?: unknown;
          draft?: VisualCmsDraft | null;
          revisions?: VisualCmsRevision[];
          capabilities?: CmsEditorCapabilities;
        } | null;

        if (!res.ok || !json?.ok) {
          if (res.status === 409 || json?.conflict) {
            // Keep the working copy exactly as it is; fetch what changed so the person can choose what to do.
            const latest = await fetchEditorState();
            setConflict({
              kind: json?.conflictKind === "draft" || json?.conflictKind === "base" ? json.conflictKind : "site",
              message: json?.error || "This was changed elsewhere. Nothing was saved.",
              latestPublished: latest?.published ?? (json?.published ? normalizeVisualCmsState(json.published) : published),
              latestDraft: latest ? latest.draft : json?.draft ?? null,
              mergeBase: base.snapshot,
            });
            setEditConflict(true);
          }
          setErrorMessage(json?.error || "Visual CMS request failed.");
          return false;
        }

        if (after !== "saved") {
          if (after === "reload") { restoreUnsavedRef.current = null; await reloadEditorState(); }
          else await refreshKeepingUnsaved();
          setStatusMessage(successMsg);
          return true;
        }

        let nextPubForBase: VisualCmsState | null = null;
        if (json.published) {
          const nextPub = normalizeVisualCmsState(json.published);
          nextPubForBase = nextPub;
          setPublished(nextPub);
          writeClientCache(nextPub);
        }
        if (json.draft !== undefined) {
          setDraft(json.draft);
        }
        // This editor is now based on exactly what the server just stored.
        if (nextPubForBase) sessionBaseRef.current = sessionBaseFrom(nextPubForBase, json.draft !== undefined ? json.draft ?? null : null);
        // Later undo history is recorded against what the server now holds.
        const baseSource = json.draft || nextPubForBase;
        if (baseSource) baseFingerprintRef.current = fingerprintState(snapshotOf(baseSource));
        if (Array.isArray(json.revisions)) {
          setRevisions(json.revisions);
        }
        if (json.capabilities) {
          setCapabilities(json.capabilities);
        }

        if (rawPayload.action === "save_draft" || rawPayload.action === "publish") {
          // What was just sent is the new "nothing unsaved" point. Anything typed while it was being saved still counts
          // as unsaved, and undoing back to what was sent reads as clean.
          baselineJsonRef.current = canonicalJson(snapshotOf(rawPayload as unknown as WorkingSnapshot));
          // The server tidies what it stores. Taking its copy over means opening another page finds nothing "unsaved".
          if (baseSource && !isDirty(workingRef.current)) {
            workingRef.current = cloneSnapshot(snapshotOf(baseSource));
            baselineJsonRef.current = canonicalJson(workingRef.current);
            setWorking(workingRef.current);
          }
        } else baselineJsonRef.current = canonicalJson(workingRef.current);
        setHasUnsavedChanges(isDirty(workingRef.current));
        setStatusMessage(successMsg || null);
        return true;
      } catch {
        setErrorMessage("The website could not be reached, so your last changes are not saved yet. They are still here.");
        return false;
      } finally {
        setSaving(false);
      }
    };

  /**
   * Builds a save payload for one editing mode. Areas that belong to other modes
   * are sent with their last saved values, so a Content-mode save never carries
   * unsaved Design or Management edits (the server would refuse it). The server
   * re-checks everything; this only keeps the browser from asking for the wrong thing.
   */
  const payloadForMode = useCallback(
    (m: CmsMode) => {
      const base = draft ?? published;
      const areas = changedAreas({ ...base, pages: base.pages || {} }, working);
      const insideMode = areas.every((a) => AREA_MODE[a] === m);
      if (!insideMode) {
        // A Founder editing directly on the page naturally mixes words, layout and structure in one
        // draft. Send everything WITHOUT a declared mode so nothing is silently left behind; the
        // server still checks each changed area against the signed-in person's role.
        return {
          slots: working.slots,
          announcement: working.announcement,
          sections: working.sections,
          visualTokens: working.visualTokens,
          navigation: working.navigation,
          pages: working.pages,
          records: working.records,
        };
      }
      return {
        mode: m,
        slots: working.slots,
        announcement: working.announcement,
        sections: working.sections,
        visualTokens: working.visualTokens,
        navigation: working.navigation,
        pages: working.pages,
        records: working.records,
      };
    },
    [draft, published, working]
  );

  const saveDraft = useCallback(
    async (note?: string, quiet = false) => {
      const payload = payloadForMode(mode);
      return runCmsMutation(
        { action: "save_draft", ...payload, note, ...(quiet ? { autosave: true } : {}) },
        quiet ? "" : "Draft saved. Visitors do not see it until you publish."
      );
    },
    [runCmsMutation, payloadForMode, mode]
  );

  // The draft saves itself a moment after the last change. After a failed attempt it waits longer before trying again.
  const failedSaves = useRef(0);
  useEffect(() => {
    if (!editMode || !hasUnsavedChanges || saving || conflict) return;
    const wait = failedSaves.current ? 20_000 : 2_500;
    const timer = setTimeout(() => void saveDraft(undefined, true).then((ok) => { failedSaves.current = ok ? 0 : failedSaves.current + 1; }), wait);
    return () => clearTimeout(timer);
  }, [editMode, hasUnsavedChanges, saving, conflict, working, saveDraft]);

  const publish = useCallback(
    async (note?: string) => {
      return runCmsMutation(
        {
          action: "publish",
          slots: working.slots,
          navigation: working.navigation,
          sections: working.sections,
          announcement: working.announcement,
          visualTokens: working.visualTokens,
          pages: working.pages,
          records: working.records,
          note,
        },
        "Published. Visitors can see your changes now."
      );
    },
    [runCmsMutation, working, published.version]
  );

  /** Leaves editing. Changes that are not saved yet are saved first; if that fails, editing stays open. */
  const finishEditing = useCallback(async () => {
    if (isDirty(workingRef.current) && !conflictRef.current && !(await saveDraft(undefined, true))) return false;
    if (conflictRef.current && !window.confirm("Your changes could not be saved because the site was changed somewhere else. Leave without them?")) return false;
    setEditModeState(false);
    setPeek(false);
    setSelectedSlotKey(null);
    setViewportPreview("desktop");
    setHasUnsavedChanges(false);
    return true;
  }, [isDirty, saveDraft]);

  const differs = useMemo(() => editMode && canonicalJson(working) !== canonicalJson(snapshotOf(published)), [editMode, working, published]);

  const discardDraft = useCallback(async () => {
    const ok = await runCmsMutation(
      { action: "discard_draft" },
      "Draft discarded."
    );
    if (ok) {
      const live = cloneSnapshot(snapshotOf(published));
      baselineJsonRef.current = canonicalJson(live);
      workingRef.current = live;
      pastRef.current = [];
      futureRef.current = [];
      setWorking(live);
      setPast([]);
      setFuture([]);
    }
    return ok;
  }, [runCmsMutation, published]);

  const rollback = useCallback(
    async (targetVersion: number) => {
      return runCmsMutation(
        { action: "rollback", targetVersion },
        "The earlier version is back on the website. The one before it is kept in History.",
        "reload"
      );
    },
    [runCmsMutation]
  );

  const applyStructureUpdate = useCallback(
    async (planFingerprint: string) => {
      const ok = await runCmsMutation(
        { action: "apply_structure_update", updateId: STRUCTURE_UPDATE_ID, confirm: true, planFingerprint },
        "Site structure update applied. You can undo it with “Undo menu update”.",
        "refresh"
      );
      return ok;
    },
    [runCmsMutation]
  );

  const revertStructureUpdate = useCallback(async () => {
    const ok = await runCmsMutation(
      { action: "revert_structure_update", updateId: STRUCTURE_UPDATE_ID },
      "Menu update undone. Only the items it changed were put back; nothing else was touched.",
      "refresh"
    );
    return ok;
  }, [runCmsMutation]);

  const updatePermissions = useCallback(
    async (nextPerms: Partial<CmsEditorPermissions>) => {
      return runCmsMutation(
        {
          action: "update_permissions",
          editorPermissions: {
            ...published.editorPermissions,
            ...nextPerms,
          },
        },
        "Editor permissions updated.",
        "refresh"
      );
    },
    [runCmsMutation, published.editorPermissions]
  );

  const exportConfig = useCallback(async () => {
    if (!canEdit) return null;
    try {
      const authHeaders = await getFreshAuthHeaders();
      const res = await fetch("/api/cms", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ action: "export_config" }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; config?: unknown } | null;
      if (!res.ok || !json?.ok) {
        setErrorMessage(json?.error || "Could not export the configuration.");
        return null;
      }
      setStatusMessage("Configuration exported.");
      return json.config ?? null;
    } catch {
      setErrorMessage("Network error while exporting the configuration.");
      return null;
    }
  }, [canEdit]);

  const importConfig = useCallback(
    async (config: unknown) => {
      const ok = await runCmsMutation(
        { action: "import_config", config },
        "Configuration imported as a draft. Review it, then publish.",
        "refresh"
      );
      return ok;
    },
    [runCmsMutation]
  );

  const restoreRecycled = useCallback(
    async (itemId: string) => {
      const ok = await runCmsMutation(
        { action: "restore_recycled", itemId },
        "Item restored from the recycle bin.",
        "refresh"
      );
      return ok;
    },
    [runCmsMutation]
  );

  const purgeRecycled = useCallback(
    async (itemId: string | "all", confirm: string) =>
      runCmsMutation(
        { action: "purge_recycled", itemId, confirm },
        "Recycled item permanently removed.",
        "refresh"
      ),
    [runCmsMutation]
  );

  const activePages = useMemo(() => {
    if (showDraft) return draftSource.pages;
    return published.pages || {};
  }, [showDraft, draftSource.pages, published.pages]);
  const activeRecords = useMemo(() => (showDraft ? draftSource.records : published.records) || {}, [showDraft, draftSource.records, published.records]);

  const activeSlots = useMemo(() => {
    if (showDraft) return draftSource.slots;
    return published.slots;
  }, [showDraft, draftSource.slots, published.slots]);

  const activeNavigation = useMemo(() => {
    if (showDraft) return draftSource.navigation;
    return published.navigation;
  }, [showDraft, draftSource.navigation, published.navigation]);

  const activeSections = useMemo(() => {
    if (showDraft) return draftSource.sections;
    return published.sections;
  }, [showDraft, draftSource.sections, published.sections]);

  const activeAnnouncement = useMemo(() => {
    if (showDraft) return draftSource.announcement;
    return published.announcement;
  }, [showDraft, draftSource.announcement, published.announcement]);

  const previewShellStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (!editMode || viewportPreview === "desktop") return undefined;
    return {
      maxWidth: "100%",
      marginLeft: "auto",
      marginRight: "auto",
      boxShadow: "0 24px 64px rgba(0,0,0,0.28)",
      borderLeft: "1px solid var(--card-border)",
      borderRight: "1px solid var(--card-border)",
      minHeight: "100dvh",
      transition: "max-width 220ms ease",
    };
  }, [editMode, viewportPreview]);

  const value: VisualCmsContextValue = {
    published,
    draft,
    revisions,
    capabilities,
    canEdit,
    // Controls appear once the saved draft is loaded. A change made before that would be replaced by it.
    editMode: editMode && ready && !peek,
    editing: editMode,
    peek,
    setPeek,
    setEditMode,
    previewDraft,
    setPreviewDraft,
    viewportPreview,
    setViewportPreview,
    selectedSlotKey,
    setSelectedSlotKey,
    activeSlots,
    navigation: activeNavigation,
    sections: activeSections,
    announcement: activeAnnouncement,
    visualTokens: effectiveTokens,
    pages: activePages,
    records: activeRecords,
    updateRecord, addRecord, orderRecords, resetRecord,
    recycleBin: published.recycleBin || [],
    mode,
    setMode: setModeState,
    updatePages,
    exportConfig,
    importConfig,
    restoreRecycled,
    purgeRecycled,
    slotRegistry,
    sectionRegistry,
    registerSlotMeta,
    registerSectionMeta,
    updateSlot,
    resetSlot,
    updateNavigation,
    updateSection,
    resetSection,
    reorderSections,
    insertSectionAfter,
    duplicateSection,
    removeSection,
    restoreSection,
    setCustomSectionBlocks,
    updateAnnouncement,
    updateVisualTokens,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    undo,
    redo,
    hasUnsavedChanges,
    saving,
    statusMessage,
    errorMessage,
    editConflict,
    conflict,
    rebaseOntoLatest,
    downloadMyEdits,
    loadLatestAfterConflict,
    clearMessages,
    saveDraft,
    publish,
    discardDraft,
    finishEditing,
    differs,
    ready,
    rollback,
    applyStructureUpdate,
    revertStructureUpdate,
    structureUpdate,
    updatePermissions,
    reloadEditorState,
  };

  return (
    <VisualCmsContext.Provider value={value}>
      <div style={previewShellStyle} className={editMode && ready && canEdit && !peek ? "cms-editing-shell" : undefined}>{children}</div>
      {canEdit && editMode && viewportPreview !== "desktop" && <DeviceFrame device={viewportPreview} working={working} />}
      <PageWords />
      {canEdit && !isDeviceFrame && !isVisitorPreviewFrame() && <FounderBar />}
    </VisualCmsContext.Provider>
  );
}

export function useVisualCms(): VisualCmsContextValue {
  const ctx = useContext(VisualCmsContext);
  if (!ctx) {
    return {
      published: DEFAULT_VISUAL_CMS_STATE,
      draft: null,
      revisions: [],
      capabilities: null,
      canEdit: false,
      editMode: false,
      editing: false,
      peek: false,
      setPeek: () => {},
      setEditMode: () => {},
      previewDraft: true,
      setPreviewDraft: () => {},
      viewportPreview: "desktop",
      setViewportPreview: () => {},
      selectedSlotKey: null,
      setSelectedSlotKey: () => {},
      activeSlots: {},
      navigation: DEFAULT_VISUAL_CMS_STATE.navigation,
      sections: {},
      announcement: DEFAULT_CMS_ANNOUNCEMENT,
      visualTokens: DEFAULT_VISUAL_CMS_STATE.visualTokens,
      pages: {},
      records: {},
      updateRecord: () => {},
      addRecord: () => {},
      orderRecords: () => {},
      resetRecord: () => {},
      recycleBin: [],
      mode: "content",
      setMode: () => {},
      updatePages: () => {},
      exportConfig: async () => null,
      importConfig: async () => false,
      restoreRecycled: async () => false,
      purgeRecycled: async () => false,
      slotRegistry: {},
      sectionRegistry: {},
      registerSlotMeta: () => {},
      registerSectionMeta: () => {},
      updateSlot: () => {},
      resetSlot: () => {},
      updateNavigation: () => {},
      updateSection: () => {},
      resetSection: () => {},
      reorderSections: () => {},
      insertSectionAfter: () => "",
      duplicateSection: () => null,
      removeSection: () => {},
      restoreSection: () => {},
      setCustomSectionBlocks: () => {},
      updateAnnouncement: () => {},
      updateVisualTokens: () => {},
      canUndo: false,
      canRedo: false,
      undo: () => {},
      redo: () => {},
      hasUnsavedChanges: false,
      saving: false,
      statusMessage: null,
      errorMessage: null,
      editConflict: false,
      conflict: null,
      rebaseOntoLatest: () => {},
      downloadMyEdits: () => {},
      loadLatestAfterConflict: async () => {},
      clearMessages: () => {},
      saveDraft: async () => false,
      publish: async () => false,
      discardDraft: async () => false,
      finishEditing: async () => true,
      differs: false,
      ready: false,
      rollback: async () => false,
      applyStructureUpdate: async () => false,
      revertStructureUpdate: async () => false,
      structureUpdate: null,
      updatePermissions: async () => false,
      reloadEditorState: async () => {},
    };
  }
  return ctx;
}
