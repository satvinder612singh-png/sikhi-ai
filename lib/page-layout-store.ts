"use client";

import { useCallback, useEffect, useState } from "react";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase/client";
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

export interface PageLayoutDocument {
  pageSlug: string;
  cardOrder: string[];
  cardOverrides: Record<string, CardOverride>;
  customCards: CustomLayoutCard[];
  customRows: CustomLayoutRow[];
  gridColumns?: 1 | 2 | 3 | 4;
  updatedAt: string;
  updatedBy?: string;
}

const LAYOUT_STORAGE_PREFIX = "learnsikhi_page_layout_v1_";
const LAYOUT_CHANGE_EVENT = "learnsikhi-page-layout-change";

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

function writeCachedLayout(pageSlug: string, next: PageLayoutDocument) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `${LAYOUT_STORAGE_PREFIX}${pageSlug}`,
      JSON.stringify(next)
    );
    window.dispatchEvent(
      new CustomEvent(LAYOUT_CHANGE_EVENT, { detail: { pageSlug, doc: next } })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function usePageLayout(pageSlug: string) {
  const { user } = useAuth();
  const [layout, setLayout] = useState<PageLayoutDocument>(() =>
    readCachedLayout(pageSlug) || createEmptyPageLayout(pageSlug)
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    const cached = readCachedLayout(pageSlug);
    setLayout(cached || createEmptyPageLayout(pageSlug));
  }, [pageSlug]);

  useEffect(() => {
    const onLocalSync = (e: Event) => {
      const detail = (
        e as CustomEvent<{ pageSlug?: string; doc?: PageLayoutDocument }>
      ).detail;
      if (detail?.pageSlug === pageSlug && detail.doc) {
        setLayout(detail.doc);
      }
    };
    window.addEventListener(LAYOUT_CHANGE_EVENT, onLocalSync);
    return () => window.removeEventListener(LAYOUT_CHANGE_EVENT, onLocalSync);
  }, [pageSlug]);

  useEffect(() => {
    const db = getFirebaseDb();
    if (!db) {
      setLoading(false);
      return;
    }

    const ref = doc(db, "site_layouts", pageSlug);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const parsed = sanitizePageLayout(
            pageSlug,
            snap.data() as Partial<PageLayoutDocument>
          );
          setLayout(parsed);
          writeCachedLayout(pageSlug, parsed);
        }
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );

    return () => unsub();
  }, [pageSlug]);

  const mutateLayout = useCallback(
    async (updater: (current: PageLayoutDocument) => PageLayoutDocument) => {
      const base = readCachedLayout(pageSlug) || layout || createEmptyPageLayout(pageSlug);
      const updated = sanitizePageLayout(
        pageSlug,
        {
          ...updater(base),
          pageSlug,
          updatedAt: new Date().toISOString(),
        },
        user?.email || undefined
      );

      setLayout(updated);
      writeCachedLayout(pageSlug, updated);
      setSaveError(null);

      const db = getFirebaseDb();
      if (!db) return;

      setSaving(true);
      try {
        const ref = doc(db, "site_layouts", pageSlug);
        await setDoc(ref, updated);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Failed to save layout to Firestore";
        setSaveError(msg);
      } finally {
        setSaving(false);
      }
    },
    [layout, pageSlug, user?.email]
  );

  return {
    layout,
    loading,
    saving,
    saveError,
    mutateLayout,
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
