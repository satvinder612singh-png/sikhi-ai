"use client";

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
import { getFreshAuthHeaders, useCurrentUserRole } from "@/lib/admin-command";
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

const VisualCmsStudio = dynamic(
  () => import("./visual-cms-studio").then((m) => m.VisualCmsStudio),
  { ssr: false }
);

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
}

interface WorkingSnapshot {
  slots: Record<string, CmsSlotValue>;
  navigation: CmsNavItem[];
  sections: Record<string, CmsSectionConfig>;
  announcement: CmsAnnouncement;
  visualTokens: CmsVisualTokens;
}

interface VisualCmsContextValue {
  published: VisualCmsState;
  draft: VisualCmsDraft | null;
  revisions: VisualCmsRevision[];
  capabilities: CmsEditorCapabilities | null;
  canEdit: boolean;
  editMode: boolean;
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
  slotRegistry: Record<string, CmsSlotMeta>;
  sectionRegistry: Record<string, CmsSectionMeta>;
  registerSlotMeta: (meta: CmsSlotMeta) => void;
  registerSectionMeta: (meta: CmsSectionMeta) => void;
  updateSlot: (slotKey: string, patch: Partial<CmsSlotValue>) => void;
  resetSlot: (slotKey: string) => void;
  updateNavigation: (nextNav: CmsNavItem[]) => void;
  updateSection: (sectionKey: string, patch: Partial<CmsSectionConfig>) => void;
  resetSection: (sectionKey: string) => void;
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
  clearMessages: () => void;
  saveDraft: (note?: string) => Promise<boolean>;
  publish: (note?: string) => Promise<boolean>;
  discardDraft: () => Promise<boolean>;
  rollback: (targetVersion: number) => Promise<boolean>;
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
  if (!force) {
    const cached = readClientCache();
    if (cached) return cached;
    if (inFlightPublicFetch) return inFlightPublicFetch;
  }

  inFlightPublicFetch = fetch(force ? "/api/cms?fresh=1" : "/api/cms", {
    cache: force ? "no-store" : "default",
  })
    .then(async (res) => {
      if (!res.ok) return DEFAULT_VISUAL_CMS_STATE;
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        published?: unknown;
      } | null;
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

function cloneSnapshot(snap: WorkingSnapshot): WorkingSnapshot {
  return {
    slots: JSON.parse(JSON.stringify(snap.slots)) as Record<string, CmsSlotValue>,
    navigation: JSON.parse(JSON.stringify(snap.navigation)) as CmsNavItem[],
    sections: JSON.parse(JSON.stringify(snap.sections)) as Record<string, CmsSectionConfig>,
    announcement: { ...snap.announcement },
    visualTokens: { ...snap.visualTokens },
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

  const [editMode, setEditModeState] = useState(false);
  const [previewDraft, setPreviewDraft] = useState(true);
  const [viewportPreview, setViewportPreview] =
    useState<CmsViewportPreview>("desktop");
  const [selectedSlotKey, setSelectedSlotKey] = useState<string | null>(null);

  const [working, setWorking] = useState<WorkingSnapshot>(() => ({
    slots: {},
    navigation: DEFAULT_VISUAL_CMS_STATE.navigation,
    sections: {},
    announcement: DEFAULT_CMS_ANNOUNCEMENT,
    visualTokens: DEFAULT_VISUAL_CMS_STATE.visualTokens,
  }));
  const [past, setPast] = useState<WorkingSnapshot[]>([]);
  const [future, setFuture] = useState<WorkingSnapshot[]>([]);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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
    void fetchPublishedCmsOnce().then((state) => {
      if (!active) return;
      setPublished(state);
      setWorking({
        slots: state.slots,
        navigation: state.navigation,
        sections: state.sections,
        announcement: state.announcement,
        visualTokens: state.visualTokens,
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
        revisions?: VisualCmsRevision[];
        capabilities?: CmsEditorCapabilities;
        error?: string;
      } | null;
      if (!res.ok || !json?.ok) {
        setErrorMessage(json?.error || "Could not load editor state.");
        return;
      }
      const nextPub = normalizeVisualCmsState(json.published);
      setPublished(nextPub);
      writeClientCache(nextPub);
      setDraft(json.draft || null);
      setRevisions(Array.isArray(json.revisions) ? json.revisions : []);
      setCapabilities(json.capabilities || null);

      const source = json.draft || nextPub;
      setWorking(
        cloneSnapshot({
          slots: source.slots,
          navigation: source.navigation,
          sections: source.sections || {},
          announcement: source.announcement || DEFAULT_CMS_ANNOUNCEMENT,
          visualTokens: source.visualTokens,
        })
      );
      setPast([]);
      setFuture([]);
      setHasUnsavedChanges(false);
    } catch {
      setErrorMessage("Network error while loading Visual CMS editor state.");
    }
  }, [canEdit]);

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

  // Apply controlled visual token attributes on <html>
  const effectiveTokens = useMemo(() => {
    if (editMode && previewDraft) return working.visualTokens;
    if (editMode && !previewDraft) return published.visualTokens;
    return published.visualTokens;
  }, [editMode, previewDraft, working.visualTokens, published.visualTokens]);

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
    root.setAttribute("data-cms-edit-mode", editMode ? "on" : "off");
  }, [effectiveTokens, editMode]);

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
      setWorking((prev) => {
        const next = updater(cloneSnapshot(prev));
        setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), cloneSnapshot(prev)]);
        setFuture([]);
        setHasUnsavedChanges(true);
        return next;
      });
    },
    []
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

  const undo = useCallback(() => {
    setPast((prevPast) => {
      if (prevPast.length === 0) return prevPast;
      const previous = prevPast[prevPast.length - 1];
      setWorking((curr) => {
        setFuture((f) => [cloneSnapshot(curr), ...f.slice(0, MAX_HISTORY - 1)]);
        return cloneSnapshot(previous);
      });
      setHasUnsavedChanges(true);
      return prevPast.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((prevFuture) => {
      if (prevFuture.length === 0) return prevFuture;
      const next = prevFuture[0];
      setWorking((curr) => {
        setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), cloneSnapshot(curr)]);
        return cloneSnapshot(next);
      });
      setHasUnsavedChanges(true);
      return prevFuture.slice(1);
    });
  }, []);

  const clearMessages = useCallback(() => {
    setStatusMessage(null);
    setErrorMessage(null);
  }, []);

  const runCmsMutation = useCallback(
    async (payload: Record<string, unknown>, successMsg: string) => {
      if (!canEdit) return false;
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
          error?: string;
          published?: unknown;
          draft?: VisualCmsDraft | null;
          revisions?: VisualCmsRevision[];
          capabilities?: CmsEditorCapabilities;
        } | null;

        if (!res.ok || !json?.ok) {
          setErrorMessage(json?.error || "Visual CMS request failed.");
          return false;
        }

        if (json.published) {
          const nextPub = normalizeVisualCmsState(json.published);
          setPublished(nextPub);
          writeClientCache(nextPub);
        }
        if (json.draft !== undefined) {
          setDraft(json.draft);
        }
        if (Array.isArray(json.revisions)) {
          setRevisions(json.revisions);
        }
        if (json.capabilities) {
          setCapabilities(json.capabilities);
        }

        setHasUnsavedChanges(false);
        setStatusMessage(successMsg);
        return true;
      } catch {
        setErrorMessage("Network error while saving Visual CMS changes.");
        return false;
      } finally {
        setSaving(false);
      }
    },
    [canEdit]
  );

  const saveDraft = useCallback(
    async (note?: string) => {
      return runCmsMutation(
        {
          action: "save_draft",
          slots: working.slots,
          navigation: working.navigation,
          sections: working.sections,
          announcement: working.announcement,
          visualTokens: working.visualTokens,
          expectedDraftVersion: draft?.draftVersion,
          note,
        },
        "Draft saved for review."
      );
    },
    [runCmsMutation, working, draft?.draftVersion]
  );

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
          expectedVersion: published.version,
          note,
        },
        `Published live (v${published.version + 1}).`
      );
    },
    [runCmsMutation, working, published.version]
  );

  const discardDraft = useCallback(async () => {
    const ok = await runCmsMutation(
      { action: "discard_draft" },
      "Draft discarded."
    );
    if (ok) {
      setWorking(
        cloneSnapshot({
          slots: published.slots,
          navigation: published.navigation,
          sections: published.sections,
          announcement: published.announcement,
          visualTokens: published.visualTokens,
        })
      );
      setPast([]);
      setFuture([]);
    }
    return ok;
  }, [runCmsMutation, published]);

  const rollback = useCallback(
    async (targetVersion: number) => {
      const ok = await runCmsMutation(
        { action: "rollback", targetVersion },
        `Rolled back to revision v${targetVersion}.`
      );
      if (ok) {
        await reloadEditorState();
      }
      return ok;
    },
    [runCmsMutation, reloadEditorState]
  );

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
        "Editor permissions updated."
      );
    },
    [runCmsMutation, published.editorPermissions]
  );

  const activeSlots = useMemo(() => {
    if (editMode && previewDraft) return working.slots;
    return published.slots;
  }, [editMode, previewDraft, working.slots, published.slots]);

  const activeNavigation = useMemo(() => {
    if (editMode && previewDraft) return working.navigation;
    return published.navigation;
  }, [editMode, previewDraft, working.navigation, published.navigation]);

  const activeSections = useMemo(() => {
    if (editMode && previewDraft) return working.sections;
    return published.sections;
  }, [editMode, previewDraft, working.sections, published.sections]);

  const activeAnnouncement = useMemo(() => {
    if (editMode && previewDraft) return working.announcement;
    return published.announcement;
  }, [editMode, previewDraft, working.announcement, published.announcement]);

  const previewShellStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (!editMode || viewportPreview === "desktop") return undefined;
    return {
      maxWidth: viewportPreview === "mobile" ? "390px" : "768px",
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
    editMode,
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
    slotRegistry,
    sectionRegistry,
    registerSlotMeta,
    registerSectionMeta,
    updateSlot,
    resetSlot,
    updateNavigation,
    updateSection,
    resetSection,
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
    clearMessages,
    saveDraft,
    publish,
    discardDraft,
    rollback,
    updatePermissions,
    reloadEditorState,
  };

  return (
    <VisualCmsContext.Provider value={value}>
      <div style={previewShellStyle}>{children}</div>
      {canEdit && editMode && <VisualCmsStudio />}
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
      slotRegistry: {},
      sectionRegistry: {},
      registerSlotMeta: () => {},
      registerSectionMeta: () => {},
      updateSlot: () => {},
      resetSlot: () => {},
      updateNavigation: () => {},
      updateSection: () => {},
      resetSection: () => {},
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
      clearMessages: () => {},
      saveDraft: async () => false,
      publish: async () => false,
      discardDraft: async () => false,
      rollback: async () => false,
      updatePermissions: async () => false,
      reloadEditorState: async () => {},
    };
  }
  return ctx;
}
