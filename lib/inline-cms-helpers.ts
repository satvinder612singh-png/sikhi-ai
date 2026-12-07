"use client";

import {
  pushAdminCmsPatch,
  type CmsCustomTopic,
  type CmsSiteState,
} from "@/components/editable-heritage-image";

export interface RegisteredCanvasNode {
  id: string;
  sectionId: string;
  pageKey: string;
  storageKey: string;
  type: string;
  label: string;
  scope: "root" | "child" | "micro" | "text";
}

export const CANVAS_REGISTRY_EVENT = "learnsikhi-canvas-registry-change";
const registeredCanvasNodesMap = new Map<string, RegisteredCanvasNode>();
export let registeredNodesVersion = 0;

export function registerCanvasNode(node: RegisteredCanvasNode) {
  const prev = registeredCanvasNodesMap.get(node.storageKey);
  if (
    prev &&
    prev.sectionId === node.sectionId &&
    prev.pageKey === node.pageKey &&
    prev.type === node.type &&
    prev.label === node.label
  ) {
    return;
  }
  registeredCanvasNodesMap.set(node.storageKey, node);
  registeredNodesVersion += 1;
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new Event(CANVAS_REGISTRY_EVENT));
    } catch {
      // ignore
    }
  }
}

export function unregisterCanvasNode(storageKey: string) {
  if (!registeredCanvasNodesMap.has(storageKey)) return;
  registeredCanvasNodesMap.delete(storageKey);
  registeredNodesVersion += 1;
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(new Event(CANVAS_REGISTRY_EVENT));
    } catch {
      // ignore
    }
  }
}

export function getRegisteredCanvasNodesSnapshot(): Record<
  string,
  RegisteredCanvasNode
> {
  const out: Record<string, RegisteredCanvasNode> = {};
  registeredCanvasNodesMap.forEach((v, k) => {
    out[k] = v;
  });
  return out;
}

export async function toggleCmsArchiveItem(
  cms: CmsSiteState,
  itemId: string
): Promise<boolean> {
  const existingArchived = Array.isArray(cms.archivedIds) ? cms.archivedIds : [];
  const existingPinned = Array.isArray(cms.pinnedIds) ? cms.pinnedIds : [];
  const isArchived = existingArchived.includes(itemId);
  const nextArchived = isArchived
    ? existingArchived.filter((id) => id !== itemId)
    : Array.from(new Set([...existingArchived, itemId]));

  return pushAdminCmsPatch({
    archivedIds: nextArchived,
    pinnedIds: isArchived
      ? existingPinned
      : existingPinned.filter((id) => id !== itemId),
  });
}

export async function permanentlyDeleteCmsItem(
  cms: CmsSiteState,
  itemId: string
): Promise<boolean> {
  const existingDeleted = Array.isArray(cms.deletedIds) ? cms.deletedIds : [];
  const existingArchived = Array.isArray(cms.archivedIds) ? cms.archivedIds : [];
  const existingPinned = Array.isArray(cms.pinnedIds) ? cms.pinnedIds : [];

  const nextCustomTopics: Record<string, CmsCustomTopic[]> = {};
  for (const [k, list] of Object.entries(cms.customTopics || {})) {
    if (Array.isArray(list)) {
      nextCustomTopics[k] = list.filter((t) => t.id !== itemId);
    }
  }

  const filterPostList = (arr?: unknown[]) =>
    Array.isArray(arr)
      ? arr.filter(
          (entry) =>
            !(
              entry &&
              typeof entry === "object" &&
              "id" in entry &&
              String((entry as { id: unknown }).id) === itemId
            )
        )
      : undefined;

  return pushAdminCmsPatch({
    deletedIds: Array.from(new Set([...existingDeleted, itemId])),
    archivedIds: existingArchived.filter((id) => id !== itemId),
    pinnedIds: existingPinned.filter((id) => id !== itemId),
    customTopics: nextCustomTopics,
    ...(cms.customPosts
      ? {
          customPosts: {
            links: filterPostList(cms.customPosts.links) || [],
            blogs: filterPostList(cms.customPosts.blogs) || [],
            pins: filterPostList(cms.customPosts.pins) || [],
          },
        }
      : {}),
  });
}

export function clampFloatingWidgetPos(
  rawRight?: unknown,
  rawBottom?: unknown
): { right: number; bottom: number; needsHeal: boolean } {
  const r = typeof rawRight === "number" ? rawRight : Number.NaN;
  const b = typeof rawBottom === "number" ? rawBottom : Number.NaN;
  if (typeof window === "undefined") {
    return {
      right: Number.isFinite(r) && r >= 16 ? Math.round(r) : 24,
      bottom: Number.isFinite(b) && b >= 16 ? Math.round(b) : 24,
      needsHeal: false,
    };
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const maxR = Math.max(16, vw - 72);
  const maxB = Math.max(16, vh - 72);
  if (
    !Number.isFinite(r) ||
    !Number.isFinite(b) ||
    r < 0 ||
    b < 0 ||
    r > vw ||
    b > vh
  ) {
    return {
      right: Math.min(maxR, 24),
      bottom: Math.min(maxB, 24),
      needsHeal: rawRight !== undefined || rawBottom !== undefined,
    };
  }
  const clampedR = Math.round(Math.min(maxR, Math.max(16, r)));
  const clampedB = Math.round(Math.min(maxB, Math.max(16, b)));
  return {
    right: clampedR,
    bottom: clampedB,
    needsHeal: clampedR !== Math.round(r) || clampedB !== Math.round(b),
  };
}
