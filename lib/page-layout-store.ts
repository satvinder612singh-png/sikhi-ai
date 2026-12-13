"use client";

import { useCallback, useEffect, useState } from "react";
/** The database library is downloaded only when one of these functions actually runs (never at page load). */
const loadFirestore = () =>
  Promise.all([import("firebase/firestore"), import("@/lib/firebase/client-db")]).then(([fs, c]) => ({ ...fs, db: c.getFirebaseDb() }));
import { useAuth } from "@/components/auth-provider";

export type CardColumnSpan = 1 | 2 | "full";
export type CardTextAlign = "left" | "center";
export type CardAccentStyle =
  | "default"
  | "gold"
  | "indigo"
  | "emerald"
  | "crimson";

export interface CardOverride {
  title?: string;
  subtitle?: string;
  body?: string;
  gurmukhi?: string;
  translation?: string;
  icon?: string;
  iconUrl?: string;
  meta?: Record<string, string>;
  colSpan?: CardColumnSpan;
  textAlign?: CardTextAlign;
  hidden?: boolean;
}

export interface CustomLayoutCard {
  id: string;
  title: string;
  subtitle?: string;
  body: string;
  imageUrl?: string;
  ctaLabel?: string;
  ctaHref?: string;
  accent?: CardAccentStyle;
  colSpan?: CardColumnSpan;
  textAlign?: CardTextAlign;
  afterCardId?: string | null;
  rowId?: string | null;
  createdAt: string;
}

export interface CustomLayoutRow {
  id: string;
  title?: string;
  columns: 1 | 2 | 3 | 4;
  order: number;
  cards: CustomLayoutCard[];
}

export interface PageLayoutRevision {
  version: number;
  savedAt: string;
  savedBy?: string;
  label?: string;
  cardOrder: string[];
  cardOverrides: Record<string, CardOverride>;
  customCards: CustomLayoutCard[];
  customRows: CustomLayoutRow[];
  gridColumns?: 1 | 2 | 3 | 4;
}

export interface PageLayoutDocument {
  pageSlug: string;
  cardOrder: string[];
  cardOverrides: Record<string, CardOverride>;
  customCards: CustomLayoutCard[];
  customRows: CustomLayoutRow[];
  gridColumns?: 1 | 2 | 3 | 4;
  version?: number;
  versionHistory?: PageLayoutRevision[];
  updatedAt: string;
  updatedBy?: string;
}

const MAX_LAYOUT_HISTORY = 10;

const LAYOUT_STORAGE_PREFIX = "learnsikhi_page_layout_v1_";

export const ADD_ROW_EVENT = "learnsikhi-open-add-row";

export function normalizePageSlug(pathname: string | null | undefined): string {
  const clean = (pathname || "/").split("?")[0].replace(/\/+$/, "") || "/";
  if (clean === "/" || clean === "/sangat") return "home";
  const stripped = clean.replace(/^\/+/, "").toLowerCase();
  if (
    stripped === "foundations" ||
    stripped === "matriarchs" ||
    stripped === "granths" ||
    stripped === "games" ||
    stripped === "news" ||
    stripped === "explore" ||
    stripped === "sources" ||
    stripped === "ask"
  ) {
    return stripped === "explore" ? "news" : stripped;
  }
  const safe = stripped.replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
  return (safe || "home").slice(0, 80);
}

export function createEmptyPageLayout(pageSlug: string): PageLayoutDocument {
  return {
    pageSlug,
    cardOrder: [],
    cardOverrides: {},
    customCards: [],
    customRows: [],
    updatedAt: "",
  };
}

function sanitizeCardOverride(raw: CardOverride | undefined): CardOverride {
  const out: CardOverride = {};
  if (!raw) return out;
  if (typeof raw.title === "string") out.title = raw.title;
  if (typeof raw.subtitle === "string") out.subtitle = raw.subtitle;
  if (typeof raw.body === "string") out.body = raw.body;
  if (typeof raw.gurmukhi === "string") out.gurmukhi = raw.gurmukhi;
  if (typeof raw.translation === "string") out.translation = raw.translation;
  if (typeof raw.icon === "string") out.icon = raw.icon;
  if (typeof raw.iconUrl === "string") out.iconUrl = raw.iconUrl;
  if (raw.meta && typeof raw.meta === "object" && !Array.isArray(raw.meta)) {
    const cleanMeta: Record<string, string> = {};
    for (const [mk, mv] of Object.entries(raw.meta)) {
      if (typeof mv === "string") {
        cleanMeta[mk] = mv;
      }
    }
    if (Object.keys(cleanMeta).length > 0) {
      out.meta = cleanMeta;
    }
  }
  if (raw.colSpan === 1 || raw.colSpan === 2 || raw.colSpan === "full") {
    out.colSpan = raw.colSpan;
  }
  if (raw.textAlign === "left" || raw.textAlign === "center") {
    out.textAlign = raw.textAlign;
  }
  if (typeof raw.hidden === "boolean") out.hidden = raw.hidden;
  return out;
}

function sanitizeCustomCard(raw: CustomLayoutCard): CustomLayoutCard {
  const out: CustomLayoutCard = {
    id: String(raw.id),
    title: String(raw.title || "Untitled Card"),
    body: String(raw.body || ""),
    createdAt: raw.createdAt || new Date().toISOString(),
  };
  if (typeof raw.subtitle === "string" && raw.subtitle.trim()) {
    out.subtitle = raw.subtitle;
  }
  if (typeof raw.imageUrl === "string" && raw.imageUrl.trim()) {
    out.imageUrl = raw.imageUrl.trim();
  }
  if (typeof raw.ctaLabel === "string" && raw.ctaLabel.trim()) {
    out.ctaLabel = raw.ctaLabel;
  }
  if (typeof raw.ctaHref === "string" && raw.ctaHref.trim()) {
    out.ctaHref = raw.ctaHref.trim();
  }
  if (
    raw.accent === "default" ||
    raw.accent === "gold" ||
    raw.accent === "indigo" ||
    raw.accent === "emerald" ||
    raw.accent === "crimson"
  ) {
    out.accent = raw.accent;
  }
  if (raw.colSpan === 1 || raw.colSpan === 2 || raw.colSpan === "full") {
    out.colSpan = raw.colSpan;
  }
  if (raw.textAlign === "left" || raw.textAlign === "center") {
    out.textAlign = raw.textAlign;
  }
  if (raw.afterCardId !== undefined) out.afterCardId = raw.afterCardId;
  if (raw.rowId !== undefined) out.rowId = raw.rowId;
  return out;
}

function sanitizePageLayout(
  pageSlug: string,
  raw: Partial<PageLayoutDocument> | null | undefined,
  updatedBy?: string
): PageLayoutDocument {
  const overrides: Record<string, CardOverride> = {};
  if (raw?.cardOverrides && typeof raw.cardOverrides === "object") {
    for (const [k, v] of Object.entries(raw.cardOverrides)) {
      const cleaned = sanitizeCardOverride(v);
      if (Object.keys(cleaned).length > 0) {
        overrides[k] = cleaned;
      }
    }
  }

  const customCards: CustomLayoutCard[] = Array.isArray(raw?.customCards)
    ? raw.customCards.map(sanitizeCustomCard)
    : [];

  const customRows: CustomLayoutRow[] = Array.isArray(raw?.customRows)
    ? raw.customRows.map((row, idx) => {
        const cleanedRow: CustomLayoutRow = {
          id: String(row.id || `row-${idx}`),
          columns:
            row.columns === 1 ||
            row.columns === 2 ||
            row.columns === 3 ||
            row.columns === 4
              ? row.columns
              : 3,
          order: typeof row.order === "number" ? row.order : idx,
          cards: Array.isArray(row.cards) ? row.cards.map(sanitizeCustomCard) : [],
        };
        if (typeof row.title === "string" && row.title.trim()) {
          cleanedRow.title = row.title;
        }
        return cleanedRow;
      })
    : [];

  const cleanDoc: PageLayoutDocument = {
    pageSlug,
    cardOrder: Array.isArray(raw?.cardOrder)
      ? raw.cardOrder.filter((id): id is string => typeof id === "string" && id.length > 0)
      : [],
    cardOverrides: overrides,
    customCards,
    customRows,
    updatedAt: raw?.updatedAt || new Date().toISOString(),
  };

  if (
    raw?.gridColumns === 1 ||
    raw?.gridColumns === 2 ||
    raw?.gridColumns === 3 ||
    raw?.gridColumns === 4
  ) {
    cleanDoc.gridColumns = raw.gridColumns;
  }

  const author = updatedBy || raw?.updatedBy;
  if (typeof author === "string" && author.trim()) {
    cleanDoc.updatedBy = author;
  }

  if (typeof raw?.version === "number" && Number.isFinite(raw.version)) {
    cleanDoc.version = Math.max(0, Math.floor(raw.version));
  }

  if (Array.isArray(raw?.versionHistory)) {
    cleanDoc.versionHistory = raw.versionHistory
      .slice(0, MAX_LAYOUT_HISTORY)
      .map((rev, idx) => ({
        version:
          typeof rev?.version === "number" && Number.isFinite(rev.version)
            ? rev.version
            : idx + 1,
        savedAt:
          typeof rev?.savedAt === "string" && rev.savedAt
            ? rev.savedAt
            : new Date().toISOString(),
        ...(typeof rev?.savedBy === "string" && rev.savedBy
          ? { savedBy: rev.savedBy }
          : {}),
        ...(typeof rev?.label === "string" && rev.label
          ? { label: rev.label }
          : {}),
        cardOrder: Array.isArray(rev?.cardOrder)
          ? rev.cardOrder.filter((id): id is string => typeof id === "string")
          : [],
        cardOverrides:
          rev?.cardOverrides && typeof rev.cardOverrides === "object"
            ? Object.fromEntries(
                Object.entries(rev.cardOverrides).map(([k, v]) => [
                  k,
                  sanitizeCardOverride(v),
                ])
              )
            : {},
        customCards: Array.isArray(rev?.customCards)
          ? rev.customCards.map(sanitizeCustomCard)
          : [],
        customRows: Array.isArray(rev?.customRows)
          ? rev.customRows.map((row, rIdx) => ({
              id: String(row.id || `row-${rIdx}`),
              columns:
                row.columns === 1 ||
                row.columns === 2 ||
                row.columns === 3 ||
                row.columns === 4
                  ? row.columns
                  : 3,
              order: typeof row.order === "number" ? row.order : rIdx,
              cards: Array.isArray(row.cards)
                ? row.cards.map(sanitizeCustomCard)
                : [],
              ...(typeof row.title === "string" && row.title.trim()
                ? { title: row.title }
                : {}),
            }))
          : [],
        ...(rev?.gridColumns === 1 ||
        rev?.gridColumns === 2 ||
        rev?.gridColumns === 3 ||
        rev?.gridColumns === 4
          ? { gridColumns: rev.gridColumns }
          : {}),
      }));
  }

  return cleanDoc;
}

function readCachedLayout(pageSlug: string): PageLayoutDocument | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${LAYOUT_STORAGE_PREFIX}${pageSlug}`);
    if (!raw) return null;
    return sanitizePageLayout(pageSlug, JSON.parse(raw) as Partial<PageLayoutDocument>);
  } catch {
    return null;
  }
}

export type LayoutPublishState = "published" | "draft" | "saving" | "failed";

interface LayoutStoreSnapshot {
  layout: PageLayoutDocument;
  publishedLayout: PageLayoutDocument;
  hasDraft: boolean;
  publishState: LayoutPublishState;
  draftLabel: string | null;
  loading: boolean;
  saving: boolean;
  saveError: string | null;
  canUndo: boolean;
  canRedo: boolean;
}

interface LayoutStoreEntry {
  snapshot: LayoutStoreSnapshot;
  lastSerialized: string;
  draftLayout: PageLayoutDocument | null;
  undoStack: PageLayoutDocument[];
  redoStack: PageLayoutDocument[];
  listeners: Set<(snap: LayoutStoreSnapshot) => void>;
  unsub: (() => void) | null;
}

const layoutStores = new Map<string, LayoutStoreEntry>();

function serializeLayoutCore(docObj: PageLayoutDocument): string {
  return JSON.stringify({
    pageSlug: docObj.pageSlug,
    cardOrder: docObj.cardOrder,
    cardOverrides: docObj.cardOverrides,
    customCards: docObj.customCards,
    customRows: docObj.customRows,
    gridColumns: docObj.gridColumns ?? null,
    version: docObj.version ?? 0,
    updatedAt: docObj.updatedAt,
    updatedBy: docObj.updatedBy ?? null,
  });
}

function getOrCreateLayoutEntry(pageSlug: string): LayoutStoreEntry {
  let entry = layoutStores.get(pageSlug);
  if (!entry) {
    // Always initialize identically on SSR and first client render to prevent React hydration mismatches.
    // Cached localStorage layout is hydrated safely inside useEffect after mount.
    const initial = createEmptyPageLayout(pageSlug);
    entry = {
      snapshot: {
        layout: initial,
        publishedLayout: initial,
        hasDraft: false,
        publishState: "published",
        draftLabel: null,
        loading: true,
        saving: false,
        saveError: null,
        canUndo: false,
        canRedo: false,
      },
      lastSerialized: serializeLayoutCore(initial),
      draftLayout: null,
      undoStack: [],
      redoStack: [],
      listeners: new Set(),
      unsub: null,
    };
    layoutStores.set(pageSlug, entry);
  }
  return entry;
}

function notifyLayoutListeners(entry: LayoutStoreEntry) {
  for (const listener of entry.listeners) {
    listener(entry.snapshot);
  }
}

function writeCachedLayout(pageSlug: string, next: PageLayoutDocument) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `${LAYOUT_STORAGE_PREFIX}${pageSlug}`,
      JSON.stringify(next)
    );
  } catch {
    // ignore storage quota errors
  }
}

function ensureLayoutSubscription(pageSlug: string) {
  const entry = getOrCreateLayoutEntry(pageSlug);
  if (entry.unsub) return;

  // Reserve the slot at once; the database library loads in the background.
  let stopped = false;
  entry.unsub = () => {
    stopped = true;
  };
  void loadFirestore().then(({ db, doc, onSnapshot }) => {
  if (stopped) return;
  if (!db) {
    if (entry.snapshot.loading) {
      entry.snapshot = { ...entry.snapshot, loading: false };
      notifyLayoutListeners(entry);
    }
    return;
  }

  const ref = doc(db, "site_layouts", pageSlug);
  entry.unsub = onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const parsed = sanitizePageLayout(
          pageSlug,
          snap.data() as Partial<PageLayoutDocument>
        );
        const nextSerialized = serializeLayoutCore(parsed);
        if (nextSerialized !== entry.lastSerialized || entry.snapshot.loading) {
          entry.lastSerialized = nextSerialized;
          writeCachedLayout(pageSlug, parsed);
          // Preserve active local editor draft while keeping publishedLayout synced
          entry.snapshot = {
            ...entry.snapshot,
            publishedLayout: parsed,
            layout: entry.draftLayout || parsed,
            loading: false,
          };
          notifyLayoutListeners(entry);
        }
        return;
      }
      if (entry.snapshot.loading) {
        entry.snapshot = { ...entry.snapshot, loading: false };
        notifyLayoutListeners(entry);
      }
    },
    () => {
      if (entry.snapshot.loading) {
        entry.snapshot = { ...entry.snapshot, loading: false };
        notifyLayoutListeners(entry);
      }
    }
  );
  });
}

export function usePageLayout(pageSlug: string) {
  const { user } = useAuth();
  const [snapState, setSnapState] = useState<LayoutStoreSnapshot>(
    () => getOrCreateLayoutEntry(pageSlug).snapshot
  );

  useEffect(() => {
    const entry = getOrCreateLayoutEntry(pageSlug);
    const listener = (nextSnap: LayoutStoreSnapshot) => {
      setSnapState(nextSnap);
    };
    entry.listeners.add(listener);
    // Hydrate cached local layout safely post-mount (never during SSR/hydration render)
    const cached = readCachedLayout(pageSlug);
    if (cached && entry.snapshot.loading) {
      const cachedSer = serializeLayoutCore(cached);
      if (cachedSer !== entry.lastSerialized) {
        entry.lastSerialized = cachedSer;
        entry.snapshot = {
          ...entry.snapshot,
          publishedLayout: cached,
          layout: entry.draftLayout || cached,
        };
      }
    }
    setSnapState(entry.snapshot);
    ensureLayoutSubscription(pageSlug);

    const onStorage = (e: StorageEvent) => {
      if (e.key !== `${LAYOUT_STORAGE_PREFIX}${pageSlug}` || !e.newValue) return;
      try {
        const parsed = sanitizePageLayout(
          pageSlug,
          JSON.parse(e.newValue) as Partial<PageLayoutDocument>
        );
        const ser = serializeLayoutCore(parsed);
        if (ser !== entry.lastSerialized) {
          entry.lastSerialized = ser;
          entry.snapshot = { ...entry.snapshot, layout: parsed };
          notifyLayoutListeners(entry);
        }
      } catch {
        // ignore invalid storage JSON
      }
    };
    window.addEventListener("storage", onStorage);

    return () => {
      window.removeEventListener("storage", onStorage);
      entry.listeners.delete(listener);
      if (entry.listeners.size === 0 && entry.unsub) {
        entry.unsub();
        entry.unsub = null;
      }
    };
  }, [pageSlug]);

  const stageDraftLayout = useCallback(
    (
      nextDoc: PageLayoutDocument,
      options?: { pushUndo?: boolean; label?: string }
    ) => {
      const entry = getOrCreateLayoutEntry(pageSlug);
      const current = entry.draftLayout || entry.snapshot.publishedLayout;
      const sanitizedDraft = sanitizePageLayout(
        pageSlug,
        {
          ...nextDoc,
          pageSlug,
          version: entry.snapshot.publishedLayout.version ?? 0,
          versionHistory: entry.snapshot.publishedLayout.versionHistory,
          updatedAt: new Date().toISOString(),
        },
        user?.email || undefined
      );

      if (options?.pushUndo !== false) {
        entry.undoStack = [
          ...entry.undoStack.slice(-(MAX_LAYOUT_HISTORY - 1)),
          current,
        ];
        entry.redoStack = [];
      }

      entry.draftLayout = sanitizedDraft;
      entry.snapshot = {
        ...entry.snapshot,
        layout: sanitizedDraft,
        hasDraft: true,
        publishState: "draft",
        draftLabel: options?.label || "Unpublished layout draft",
        saveError: null,
        canUndo: entry.undoStack.length > 0,
        canRedo: entry.redoStack.length > 0,
      };
      notifyLayoutListeners(entry);
    },
    [pageSlug, user?.email]
  );

  const publishDraft = useCallback(
    async (labelOverride?: string): Promise<boolean> => {
      const entry = getOrCreateLayoutEntry(pageSlug);
      const draft = entry.draftLayout;
      if (!draft) return true;

      const basePublished = entry.snapshot.publishedLayout;
      const prevVersion = basePublished.version ?? 0;
      const nextVersion = prevVersion + 1;

      const snapshotEntry: PageLayoutRevision = {
        version: prevVersion,
        savedAt: basePublished.updatedAt || new Date().toISOString(),
        ...(basePublished.updatedBy ? { savedBy: basePublished.updatedBy } : {}),
        ...(labelOverride || entry.snapshot.draftLabel
          ? { label: labelOverride || entry.snapshot.draftLabel || undefined }
          : {}),
        cardOrder: basePublished.cardOrder,
        cardOverrides: basePublished.cardOverrides,
        customCards: basePublished.customCards,
        customRows: basePublished.customRows,
        ...(basePublished.gridColumns
          ? { gridColumns: basePublished.gridColumns }
          : {}),
      };

      const nextHistory = [
        snapshotEntry,
        ...(basePublished.versionHistory || []),
      ].slice(0, MAX_LAYOUT_HISTORY);

      const updated = sanitizePageLayout(
        pageSlug,
        {
          ...draft,
          pageSlug,
          version: nextVersion,
          versionHistory: nextHistory,
          updatedAt: new Date().toISOString(),
        },
        user?.email || undefined
      );

      const { db, doc, getDoc, setDoc } = await loadFirestore();
      if (!db) {
        entry.snapshot = {
          ...entry.snapshot,
          publishState: "failed",
          saveError: "Database connection unavailable — draft was NOT published.",
        };
        notifyLayoutListeners(entry);
        return false;
      }

      entry.snapshot = {
        ...entry.snapshot,
        saving: true,
        publishState: "saving",
        saveError: null,
      };
      notifyLayoutListeners(entry);

      try {
        const ref = doc(db, "site_layouts", pageSlug);
        const remoteSnap = await getDoc(ref);
        if (remoteSnap.exists()) {
          const remoteData = remoteSnap.data() as Partial<PageLayoutDocument>;
          const remoteVersion =
            typeof remoteData.version === "number" ? remoteData.version : 0;
          if (remoteVersion > prevVersion) {
            const refreshed = sanitizePageLayout(pageSlug, remoteData);
            entry.lastSerialized = serializeLayoutCore(refreshed);
            writeCachedLayout(pageSlug, refreshed);
            entry.snapshot = {
              ...entry.snapshot,
              publishedLayout: refreshed,
              publishState: "failed",
              saveError:
                "Concurrent edit detected: another editor saved a newer revision of this page. Discard or review before publishing so newer changes are not overwritten.",
              saving: false,
            };
            notifyLayoutListeners(entry);
            return false;
          }
        }
        await setDoc(ref, updated);
        entry.draftLayout = null;
        entry.undoStack = [];
        entry.redoStack = [];
        entry.lastSerialized = serializeLayoutCore(updated);
        writeCachedLayout(pageSlug, updated);
        entry.snapshot = {
          ...entry.snapshot,
          layout: updated,
          publishedLayout: updated,
          hasDraft: false,
          publishState: "published",
          draftLabel: null,
          saving: false,
          saveError: null,
          canUndo: false,
          canRedo: false,
        };
        notifyLayoutListeners(entry);
        return true;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Failed to publish layout draft.";
        // Keep publishedLayout untouched and preserve editor draft with clear error state
        entry.snapshot = {
          ...entry.snapshot,
          saving: false,
          publishState: "failed",
          saveError: msg,
        };
        notifyLayoutListeners(entry);
        return false;
      }
    },
    [pageSlug, user?.email]
  );

  const discardDraft = useCallback(() => {
    const entry = getOrCreateLayoutEntry(pageSlug);
    entry.draftLayout = null;
    entry.undoStack = [];
    entry.redoStack = [];
    entry.snapshot = {
      ...entry.snapshot,
      layout: entry.snapshot.publishedLayout,
      hasDraft: false,
      publishState: "published",
      draftLabel: null,
      saveError: null,
      canUndo: false,
      canRedo: false,
    };
    notifyLayoutListeners(entry);
  }, [pageSlug]);

  const mutateLayout = useCallback(
    async (
      updater: (current: PageLayoutDocument) => PageLayoutDocument,
      label?: string
    ) => {
      const entry = getOrCreateLayoutEntry(pageSlug);
      const base = entry.draftLayout || entry.snapshot.publishedLayout;
      const next = updater(base);
      stageDraftLayout(next, { pushUndo: true, label });
    },
    [pageSlug, stageDraftLayout]
  );

  const undoLayout = useCallback(async () => {
    const entry = getOrCreateLayoutEntry(pageSlug);
    if (entry.undoStack.length === 0) return;
    const current = entry.draftLayout || entry.snapshot.publishedLayout;
    const previous = entry.undoStack[entry.undoStack.length - 1];
    entry.undoStack = entry.undoStack.slice(0, -1);
    entry.redoStack = [...entry.redoStack.slice(-(MAX_LAYOUT_HISTORY - 1)), current];

    const matchesPublished =
      serializeLayoutCore(previous) ===
      serializeLayoutCore(entry.snapshot.publishedLayout);
    if (matchesPublished) {
      entry.draftLayout = null;
      entry.snapshot = {
        ...entry.snapshot,
        layout: entry.snapshot.publishedLayout,
        hasDraft: false,
        publishState: "published",
        draftLabel: null,
        saveError: null,
        canUndo: entry.undoStack.length > 0,
        canRedo: entry.redoStack.length > 0,
      };
      notifyLayoutListeners(entry);
      return;
    }

    stageDraftLayout(previous, { pushUndo: false, label: "Undo change" });
  }, [pageSlug, stageDraftLayout]);

  const redoLayout = useCallback(async () => {
    const entry = getOrCreateLayoutEntry(pageSlug);
    if (entry.redoStack.length === 0) return;
    const current = entry.draftLayout || entry.snapshot.publishedLayout;
    const next = entry.redoStack[entry.redoStack.length - 1];
    entry.redoStack = entry.redoStack.slice(0, -1);
    entry.undoStack = [...entry.undoStack.slice(-(MAX_LAYOUT_HISTORY - 1)), current];
    stageDraftLayout(next, { pushUndo: false, label: "Redo change" });
  }, [pageSlug, stageDraftLayout]);

  const restoreLayoutVersion = useCallback(
    async (revisionIndex: number) => {
      const entry = getOrCreateLayoutEntry(pageSlug);
      const base = entry.snapshot.publishedLayout;
      const rev = base.versionHistory?.[revisionIndex];
      if (!rev) return;
      const restored: PageLayoutDocument = {
        ...base,
        cardOrder: rev.cardOrder,
        cardOverrides: rev.cardOverrides,
        customCards: rev.customCards,
        customRows: rev.customRows,
        gridColumns: rev.gridColumns,
      };
      stageDraftLayout(restored, {
        pushUndo: true,
        label: `Restored revision v${rev.version} (draft)`,
      });
    },
    [pageSlug, stageDraftLayout]
  );

  return {
    layout: snapState.layout,
    publishedLayout: snapState.publishedLayout,
    hasDraft: snapState.hasDraft,
    publishState: snapState.publishState,
    draftLabel: snapState.draftLabel,
    loading: snapState.loading,
    saving: snapState.saving,
    saveError: snapState.saveError,
    canUndo: snapState.canUndo,
    canRedo: snapState.canRedo,
    mutateLayout,
    publishDraft,
    discardDraft,
    undoLayout,
    redoLayout,
    restoreLayoutVersion,
  };
}

/* ============================================================================
   PURE LAYOUT MUTATION HELPERS
============================================================================ */

export function applyCardOverride(
  docState: PageLayoutDocument,
  cardId: string,
  patch: Partial<CardOverride>
): PageLayoutDocument {
  const currentOverride = docState.cardOverrides[cardId] || {};
  const nextOverride: CardOverride = { ...currentOverride, ...patch };

  const customIndex = docState.customCards.findIndex((c) => c.id === cardId);
  let nextCustomCards = docState.customCards;
  if (customIndex >= 0) {
    nextCustomCards = docState.customCards.map((c, idx) =>
      idx === customIndex
        ? {
            ...c,
            title: patch.title !== undefined ? patch.title : c.title,
            subtitle: patch.subtitle !== undefined ? patch.subtitle : c.subtitle,
            body: patch.body !== undefined ? patch.body : c.body,
            colSpan: patch.colSpan !== undefined ? patch.colSpan : c.colSpan,
            textAlign: patch.textAlign !== undefined ? patch.textAlign : c.textAlign,
          }
        : c
    );
  }

  const nextCustomRows = docState.customRows.map((row) => ({
    ...row,
    cards: row.cards.map((c) =>
      c.id === cardId
        ? {
            ...c,
            title: patch.title !== undefined ? patch.title : c.title,
            subtitle: patch.subtitle !== undefined ? patch.subtitle : c.subtitle,
            body: patch.body !== undefined ? patch.body : c.body,
            colSpan: patch.colSpan !== undefined ? patch.colSpan : c.colSpan,
            textAlign: patch.textAlign !== undefined ? patch.textAlign : c.textAlign,
          }
        : c
    ),
  }));

  return {
    ...docState,
    cardOverrides: {
      ...docState.cardOverrides,
      [cardId]: nextOverride,
    },
    customCards: nextCustomCards,
    customRows: nextCustomRows,
  };
}

export function applyReorderCards(
  docState: PageLayoutDocument,
  orderedIds: string[]
): PageLayoutDocument {
  return {
    ...docState,
    cardOrder: Array.from(new Set(orderedIds)),
  };
}

export function applyNudgeCard(
  docState: PageLayoutDocument,
  visibleIds: string[],
  cardId: string,
  delta: -1 | 1
): PageLayoutDocument {
  const idx = visibleIds.indexOf(cardId);
  if (idx < 0) return docState;
  const targetIdx = idx + delta;
  if (targetIdx < 0 || targetIdx >= visibleIds.length) return docState;
  const nextVisible = [...visibleIds];
  const [moved] = nextVisible.splice(idx, 1);
  nextVisible.splice(targetIdx, 0, moved);

  const hiddenTail = docState.cardOrder.filter((id) => !nextVisible.includes(id));
  return {
    ...docState,
    cardOrder: [...nextVisible, ...hiddenTail],
  };
}

export function applyAddCustomCardBeside(
  docState: PageLayoutDocument,
  currentVisibleIds: string[],
  afterCardId: string | null,
  input: Omit<CustomLayoutCard, "id" | "createdAt" | "afterCardId">
): PageLayoutDocument {
  const id = `custom-card-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const newCard: CustomLayoutCard = {
    ...input,
    id,
    afterCardId,
    createdAt: new Date().toISOString(),
  };

  const baseOrder = Array.from(new Set([...currentVisibleIds, ...docState.cardOrder]));
  const insertIdx = afterCardId ? baseOrder.indexOf(afterCardId) : -1;
  const nextOrder = [...baseOrder];
  if (insertIdx >= 0) {
    nextOrder.splice(insertIdx + 1, 0, id);
  } else {
    nextOrder.push(id);
  }

  return {
    ...docState,
    customCards: [...docState.customCards, newCard],
    cardOrder: nextOrder,
  };
}

export function applyDeleteCustomCard(
  docState: PageLayoutDocument,
  cardId: string
): PageLayoutDocument {
  const nextOverrides = { ...docState.cardOverrides };
  delete nextOverrides[cardId];

  return {
    ...docState,
    customCards: docState.customCards.filter((c) => c.id !== cardId),
    customRows: docState.customRows.map((row) => ({
      ...row,
      cards: row.cards.filter((c) => c.id !== cardId),
    })),
    cardOrder: docState.cardOrder.filter((id) => id !== cardId),
    cardOverrides: nextOverrides,
  };
}

export function applyHideCard(
  docState: PageLayoutDocument,
  cardId: string,
  hidden = true
): PageLayoutDocument {
  return applyCardOverride(docState, cardId, { hidden });
}

export function applyRestoreHiddenCard(
  docState: PageLayoutDocument,
  cardId: string
): PageLayoutDocument {
  const current = docState.cardOverrides[cardId];
  if (!current) return docState;
  const next = { ...current };
  delete next.hidden;
  const nextOverrides = { ...docState.cardOverrides };
  if (Object.keys(next).length === 0) {
    delete nextOverrides[cardId];
  } else {
    nextOverrides[cardId] = next;
  }
  return {
    ...docState,
    cardOverrides: nextOverrides,
  };
}

export function applyRestoreAllHiddenCards(
  docState: PageLayoutDocument
): PageLayoutDocument {
  const nextOverrides: Record<string, CardOverride> = {};
  for (const [k, v] of Object.entries(docState.cardOverrides)) {
    const copy = { ...v };
    delete copy.hidden;
    if (Object.keys(copy).length > 0) {
      nextOverrides[k] = copy;
    }
  }
  return {
    ...docState,
    cardOverrides: nextOverrides,
  };
}

export function applyAddCustomRow(
  docState: PageLayoutDocument,
  input: { title?: string; columns: 1 | 2 | 3 | 4 }
): PageLayoutDocument {
  const row: CustomLayoutRow = {
    id: `custom-row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: input.title?.trim() || undefined,
    columns: input.columns,
    order: docState.customRows.length,
    cards: [],
  };
  return {
    ...docState,
    customRows: [...docState.customRows, row],
  };
}

export function applyAddCardToRow(
  docState: PageLayoutDocument,
  rowId: string,
  input: Omit<CustomLayoutCard, "id" | "createdAt" | "rowId">
): PageLayoutDocument {
  const card: CustomLayoutCard = {
    ...input,
    id: `custom-row-card-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    rowId,
    createdAt: new Date().toISOString(),
  };
  return {
    ...docState,
    customRows: docState.customRows.map((row) =>
      row.id === rowId ? { ...row, cards: [...row.cards, card] } : row
    ),
  };
}

export function applyUpdateRowColumns(
  docState: PageLayoutDocument,
  rowId: string,
  columns: 1 | 2 | 3 | 4
): PageLayoutDocument {
  return {
    ...docState,
    customRows: docState.customRows.map((row) =>
      row.id === rowId ? { ...row, columns } : row
    ),
  };
}

export function applyDeleteCustomRow(
  docState: PageLayoutDocument,
  rowId: string
): PageLayoutDocument {
  return {
    ...docState,
    customRows: docState.customRows.filter((row) => row.id !== rowId),
  };
}

export function applyDeleteCardFromRow(
  docState: PageLayoutDocument,
  rowId: string,
  cardId: string
): PageLayoutDocument {
  return {
    ...docState,
    customRows: docState.customRows.map((row) =>
      row.id === rowId
        ? { ...row, cards: row.cards.filter((c) => c.id !== cardId) }
        : row
    ),
  };
}

export type OrderedGridEntry<T> =
  | {
      kind: "builtin";
      id: string;
      item: T;
      override: CardOverride;
    }
  | {
      kind: "custom";
      id: string;
      card: CustomLayoutCard;
      override: CardOverride;
    };

export function resolveOrderedGridItems<T>(
  builtInItems: T[],
  getId: (item: T) => string,
  layout: PageLayoutDocument,
  includeHidden = false
): OrderedGridEntry<T>[] {
  const map = new Map<string, OrderedGridEntry<T>>();
  const defaultOrder: string[] = [];

  for (const item of builtInItems) {
    const id = getId(item);
    defaultOrder.push(id);
    map.set(id, {
      kind: "builtin",
      id,
      item,
      override: layout.cardOverrides[id] || {},
    });
  }

  for (const custom of layout.customCards) {
    if (!custom.rowId) {
      map.set(custom.id, {
        kind: "custom",
        id: custom.id,
        card: custom,
        override: layout.cardOverrides[custom.id] || {},
      });
      if (!defaultOrder.includes(custom.id)) {
        const afterIdx = custom.afterCardId
          ? defaultOrder.indexOf(custom.afterCardId)
          : -1;
        if (afterIdx >= 0) {
          defaultOrder.splice(afterIdx + 1, 0, custom.id);
        } else {
          defaultOrder.push(custom.id);
        }
      }
    }
  }

  const seen = new Set<string>();
  const resolved: OrderedGridEntry<T>[] = [];

  for (const id of layout.cardOrder) {
    const entry = map.get(id);
    if (entry && !seen.has(id)) {
      seen.add(id);
      if (includeHidden || !entry.override.hidden) {
        resolved.push(entry);
      }
    }
  }

  for (const id of defaultOrder) {
    const entry = map.get(id);
    if (entry && !seen.has(id)) {
      seen.add(id);
      if (includeHidden || !entry.override.hidden) {
        resolved.push(entry);
      }
    }
  }

  return resolved;
}

export function getColSpanClass(span?: CardColumnSpan): string {
  if (span === "full") return "col-span-full";
  if (span === 2) return "md:col-span-2";
  return "";
}
