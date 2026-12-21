"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { useLocale } from "@/components/locale-provider";
import {
  MAX_SAVED_ITEMS,
  type SavedItemKind,
  type SavedWorkspaceItem,
} from "@/lib/user-workspace";

const GUEST_SAVED_KEY = "learnsikhi_discover_saved_v1";
const LEGACY_BOOKMARKS_KEY = "learnsikhi_sikhstacks_bookmarks_v1";
const SAVES_CHANNEL = "learnsikhi-discover-saves-sync";

export type DiscoverSaveInput = {
  id: string;
  kind: SavedItemKind;
  title: string;
  href: string;
  subtitle?: string;
  storyId?: string;
  folder?: string;
};

export function normalizeBoardName(folder?: string | null): string {
  const cleaned = String(folder || "").trim().replace(/\s+/g, " ").slice(0, 50);
  return cleaned || "Discover";
}

export type SaveLoadState = "loading" | "ready" | "error";

export function canMutateSavedWorkspace(params: {
  authReady: boolean;
  loadState: SaveLoadState;
  loadedOwnerKey: string | null;
  currentOwnerKey: string | null;
}): boolean {
  return Boolean(
    params.authReady &&
      params.currentOwnerKey &&
      params.loadState === "ready" &&
      params.loadedOwnerKey === params.currentOwnerKey
  );
}

function loadGuestSavedItems(): SavedWorkspaceItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(GUEST_SAVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? (parsed as SavedWorkspaceItem[]).slice(0, MAX_SAVED_ITEMS)
      : [];
  } catch {
    return [];
  }
}

function writeGuestSavedItems(items: SavedWorkspaceItem[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      GUEST_SAVED_KEY,
      JSON.stringify(items.slice(0, MAX_SAVED_ITEMS))
    );
  } catch {
    // ignore storage quota errors
  }
}

function syncGuestArticleBookmark(storyId: string, saved: boolean) {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(LEGACY_BOOKMARKS_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    if (saved) {
      map[storyId] = true;
    } else {
      delete map[storyId];
    }
    window.localStorage.setItem(LEGACY_BOOKMARKS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function broadcastSaveChange(ownerKey: string) {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return;
  }
  try {
    const channel = new BroadcastChannel(SAVES_CHANNEL);
    channel.postMessage({ ownerKey });
    channel.close();
  } catch {
    // ignore unsupported BroadcastChannel
  }
}

export function useDiscoverSaves(
  onCapacityReached?: () => void,
  { capacityAnnouncedByDialog = false }: { capacityAnnouncedByDialog?: boolean } = {}
) {
  const { user, authReady } = useAuth();
  const { locale, t } = useLocale();

  const [savedItems, setSavedItems] = useState<SavedWorkspaceItem[]>([]);
  const [loadState, setLoadState] = useState<SaveLoadState>("loading");
  const [loadedOwnerKey, setLoadedOwnerKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [capacityMessage, setCapacityMessage] = useState<string | null>(null);

  const savedItemsRef = useRef<SavedWorkspaceItem[]>([]);
  const loadStateRef = useRef<SaveLoadState>("loading");
  const loadedOwnerRef = useRef<string | null>(null);
  const activeOwnerRef = useRef<string | null>(null);
  const fetchSeqRef = useRef(0);
  const mutationQueueRef = useRef<Promise<void>>(Promise.resolve());
  const onCapacityRef = useRef(onCapacityReached);
  onCapacityRef.current = onCapacityReached;

  useEffect(() => {
    savedItemsRef.current = savedItems;
  }, [savedItems]);

  useEffect(() => {
    loadStateRef.current = loadState;
  }, [loadState]);

  useEffect(() => {
    loadedOwnerRef.current = loadedOwnerKey;
  }, [loadedOwnerKey]);

  const ownerKey = authReady ? user?.id ?? "guest" : null;
  activeOwnerRef.current = ownerKey;

  const loadWorkspaceForCurrentUser = useCallback(async () => {
    if (!authReady) return;
    const targetOwner = user?.id ?? "guest";
    const reqSeq = ++fetchSeqRef.current;

    if (!user) {
      const guestItems = loadGuestSavedItems();
      if (fetchSeqRef.current !== reqSeq || activeOwnerRef.current !== "guest") {
        return;
      }
      savedItemsRef.current = guestItems;
      setSavedItems(guestItems);
      setLoadState("ready");
      loadStateRef.current = "ready";
      setLoadedOwnerKey("guest");
      loadedOwnerRef.current = "guest";
      setLoadError(null);
      setCapacityMessage(null);
      return;
    }

    // Clear any prior guest or previous-account items immediately on account switch
    savedItemsRef.current = [];
    setSavedItems([]);
    setLoadState("loading");
    loadStateRef.current = "loading";
    setLoadedOwnerKey(null);
    loadedOwnerRef.current = null;
    setLoadError(null);
    setCapacityMessage(null);

    try {
      const res = await fetch("/api/workspace", {
        cache: "no-store",
        credentials: "include",
      });
      const data = await res.json().catch(() => null);
      if (
        fetchSeqRef.current !== reqSeq ||
        activeOwnerRef.current !== targetOwner
      ) {
        return;
      }
      if (!res.ok || !data?.ok || !Array.isArray(data?.workspace?.saved_items)) {
        throw new Error(
          data?.error || "Could not load your saved workspace items."
        );
      }
      const nextList = data.workspace.saved_items as SavedWorkspaceItem[];
      savedItemsRef.current = nextList;
      setSavedItems(nextList);
      setLoadState("ready");
      loadStateRef.current = "ready";
      setLoadedOwnerKey(targetOwner);
      loadedOwnerRef.current = targetOwner;
      setLoadError(null);
    } catch (err) {
      if (
        fetchSeqRef.current !== reqSeq ||
        activeOwnerRef.current !== targetOwner
      ) {
        return;
      }
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "Could not load your saved workspace items.";
      savedItemsRef.current = [];
      setSavedItems([]);
      setLoadState("error");
      loadStateRef.current = "error";
      setLoadedOwnerKey(null);
      loadedOwnerRef.current = null;
      setLoadError(msg);
    }
  }, [authReady, user]);

  useEffect(() => {
    void loadWorkspaceForCurrentUser();
  }, [loadWorkspaceForCurrentUser]);

  // Reconcile concurrent tabs via storage events (guest) and BroadcastChannel / window focus
  useEffect(() => {
    if (typeof window === "undefined") return;

    const refreshIfMatching = (incomingOwner?: string) => {
      if (!authReady) return;
      const currentOwner = user?.id ?? "guest";
      if (incomingOwner && incomingOwner !== currentOwner) return;
      if (!user) {
        const latest = loadGuestSavedItems();
        savedItemsRef.current = latest;
        setSavedItems(latest);
      } else if (loadStateRef.current === "ready") {
        void fetch("/api/workspace", { cache: "no-store", credentials: "include" })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (
              activeOwnerRef.current === currentOwner &&
              Array.isArray(data?.workspace?.saved_items)
            ) {
              const latest = data.workspace.saved_items as SavedWorkspaceItem[];
              savedItemsRef.current = latest;
              setSavedItems(latest);
            }
          })
          .catch(() => {
            // keep existing verified state on background sync errors
          });
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === GUEST_SAVED_KEY && !user) {
        refreshIfMatching("guest");
      }
    };

    const onFocus = () => refreshIfMatching();

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(SAVES_CHANNEL);
        channel.onmessage = (ev: MessageEvent<{ ownerKey?: string }>) => {
          refreshIfMatching(ev.data?.ownerKey);
        };
      } catch {
        channel = null;
      }
    }

    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
      channel?.close();
    };
  }, [authReady, user]);

  const savedMap = useMemo(() => {
    const map = new Map<string, SavedWorkspaceItem>();
    for (const item of savedItems) {
      map.set(item.id, item);
    }
    return map;
  }, [savedItems]);

  const savedIds = useMemo(
    () => new Set(savedItems.map((item) => item.id)),
    [savedItems]
  );

  const isSaved = useCallback((id: string) => savedIds.has(id), [savedIds]);
  const getSavedItem = useCallback((id: string) => savedMap.get(id), [savedMap]);

  const clearCapacityNotice = useCallback(() => {
    setCapacityMessage(null);
  }, []);

  const runSaveMutation = useCallback(
    (
      mode: "toggle" | "save_to_folder" | "remove",
      input: DiscoverSaveInput,
      requestedFolder?: string
    ): Promise<boolean> => {
      const task = mutationQueueRef.current.then(async () => {
        if (!authReady) {
          setStatusMessage(
            locale === "pa"
              ? "ਖਾਤਾ ਲੋਡ ਹੋਣ ਤੱਕ ਉਡੀਕੋ।"
              : "Please wait while your session finishes loading."
          );
          return false;
        }

        const currentOwner = user?.id ?? "guest";

        // Strictly refuse writes unless the current account's workspace loaded cleanly
        if (
          !canMutateSavedWorkspace({
            authReady,
            loadState: loadStateRef.current,
            loadedOwnerKey: loadedOwnerRef.current,
            currentOwnerKey: currentOwner,
          })
        ) {
          setStatusMessage(
            locale === "pa"
              ? "ਤੁਹਾਡੀ ਸੰਭਾਲੀ ਸੂਚੀ ਲੋਡ ਨਹੀਂ ਹੋ ਸਕੀ। ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਤਾਜ਼ਾ ਕਰੋ।"
              : "Saved list has not finished loading safely. Retry loading before saving."
          );
          return false;
        }

        const currentList = user
          ? savedItemsRef.current
          : loadGuestSavedItems();
        const existingItem = currentList.find((item) => item.id === input.id);
        const exists = Boolean(existingItem);
        const targetFolder = normalizeBoardName(requestedFolder ?? input.folder);

        let effectiveOp: "add" | "remove" | "move";
        if (mode === "remove") {
          if (!exists) return true;
          effectiveOp = "remove";
        } else if (mode === "save_to_folder") {
          effectiveOp = exists ? "move" : "add";
        } else {
          effectiveOp = exists ? "remove" : "add";
        }

        if (effectiveOp === "add" && currentList.length >= MAX_SAVED_ITEMS) {
          const msg =
            locale === "pa"
              ? `ਸੰਭਾਲਣ ਦੀ ਸੀਮਾ (${MAX_SAVED_ITEMS} ਆਈਟਮਾਂ) ਪੂਰੀ ਹੋ ਗਈ ਹੈ। ਨਵਾਂ ਸੰਭਾਲਣ ਲਈ ਪਹਿਲਾਂ ਕੋਈ ਪੁਰਾਣੀ ਆਈਟਮ ਹਟਾਓ।`
              : `Saved limit reached (${MAX_SAVED_ITEMS} items). Remove an item from your saved list before adding another.`;
          setCapacityMessage(msg);
          setStatusMessage(capacityAnnouncedByDialog ? null : msg);
          onCapacityRef.current?.();
          return false;
        }

        if (!user) {
          let nextGuest: SavedWorkspaceItem[];
          if (effectiveOp === "remove") {
            nextGuest = currentList.filter((item) => item.id !== input.id);
          } else if (effectiveOp === "move") {
            nextGuest = currentList.map((item) =>
              item.id === input.id ? { ...item, folder: targetFolder } : item
            );
          } else {
            nextGuest = [
              {
                id: input.id,
                kind: input.kind,
                title: input.title,
                href: input.href,
                subtitle: input.subtitle,
                folder: targetFolder,
                tags: [],
                saved_at: new Date().toISOString(),
              },
              ...currentList,
            ];
          }
          savedItemsRef.current = nextGuest;
          setSavedItems(nextGuest);
          writeGuestSavedItems(nextGuest);
          if (input.storyId && effectiveOp !== "move") {
            syncGuestArticleBookmark(input.storyId, effectiveOp === "add");
          }
          setCapacityMessage(null);
          setStatusMessage(
            effectiveOp === "remove"
              ? locale === "pa"
                ? "ਸਥਾਨਕ ਸੂਚੀ ਵਿੱਚੋਂ ਹਟਾਇਆ ਗਿਆ।"
                : "Removed from local saved list."
              : effectiveOp === "move"
                ? locale === "pa"
                  ? `ਬੋਰਡ "${targetFolder}" ਵਿੱਚ ਭੇਜਿਆ ਗਿਆ।`
                  : `Moved to "${targetFolder}".`
                : t("status.saved_guest")
          );
          broadcastSaveChange("guest");
          return true;
        }

        // Signed-in path: send conflict-safe per-item transaction operation
        const payload =
          effectiveOp === "remove"
            ? { saved_item_operation: { action: "remove", id: input.id } }
            : effectiveOp === "move"
              ? {
                  saved_item_operation: {
                    action: "move",
                    id: input.id,
                    folder: targetFolder,
                  },
                }
              : {
                  saved_item_operation: {
                    action: "add",
                    item: {
                      id: input.id,
                      kind: input.kind,
                      title: input.title,
                      href: input.href,
                      subtitle: input.subtitle,
                      folder: targetFolder,
                      tags: [],
                    },
                  },
                };

        try {
          const res = await fetch("/api/workspace", {
            method: "PATCH",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          const data = await res.json().catch(() => null);

          if (activeOwnerRef.current !== currentOwner) {
            return false;
          }

          if (
            res.status === 409 &&
            data?.code === "SAVED_ITEMS_LIMIT_REACHED"
          ) {
            if (Array.isArray(data?.workspace?.saved_items)) {
              const serverList = data.workspace
                .saved_items as SavedWorkspaceItem[];
              savedItemsRef.current = serverList;
              setSavedItems(serverList);
            }
            const msg =
              data?.error ||
              `Saved limit reached (${MAX_SAVED_ITEMS} items). Choose an item to remove first.`;
            setCapacityMessage(msg);
            setStatusMessage(capacityAnnouncedByDialog ? null : msg);
            onCapacityRef.current?.();
            return false;
          }

          if (
            !res.ok ||
            !data?.ok ||
            !Array.isArray(data?.workspace?.saved_items)
          ) {
            throw new Error(data?.error || "Could not update saved items.");
          }

          const updatedList = data.workspace
            .saved_items as SavedWorkspaceItem[];
          savedItemsRef.current = updatedList;
          setSavedItems(updatedList);
          setCapacityMessage(null);
          setStatusMessage(
            effectiveOp === "remove"
              ? locale === "pa"
                ? "ਤੁਹਾਡੇ ਵਰਕਸਪੇਸ ਵਿੱਚੋਂ ਹਟਾਇਆ ਗਿਆ।"
                : "Removed from your Personal Workspace."
              : effectiveOp === "move"
                ? locale === "pa"
                  ? `ਬੋਰਡ "${targetFolder}" ਵਿੱਚ ਭੇਜਿਆ ਗਿਆ।`
                  : `Moved to "${targetFolder}".`
                : t("status.saved_workspace")
          );
          broadcastSaveChange(currentOwner);
          return true;
        } catch (err) {
          const msg =
            err instanceof Error && err.message
              ? err.message
              : "Could not save right now. Please try again.";
          setStatusMessage(msg);
          return false;
        }
      });

      mutationQueueRef.current = task.then(
        () => undefined,
        () => undefined
      );
      return task;
    },
    [authReady, capacityAnnouncedByDialog, locale, t, user]
  );

  const toggleSave = useCallback(
    (input: DiscoverSaveInput): Promise<void> =>
      runSaveMutation("toggle", input).then(() => undefined),
    [runSaveMutation]
  );

  const saveToFolder = useCallback(
    (input: DiscoverSaveInput, folder: string): Promise<boolean> =>
      runSaveMutation("save_to_folder", input, folder),
    [runSaveMutation]
  );

  const removeSaved = useCallback(
    (id: string, storyId?: string): Promise<boolean> =>
      runSaveMutation("remove", {
        id,
        kind: "other",
        title: id,
        href: "/",
        storyId,
      }),
    [runSaveMutation]
  );

  return {
    savedItems,
    savedIds,
    isSaved,
    getSavedItem,
    toggleSave,
    saveToFolder,
    removeSaved,
    loadingSaves: loadState === "loading",
    loadState,
    loadError,
    retryLoad: loadWorkspaceForCurrentUser,
    statusMessage,
    capacityMessage,
    clearCapacityNotice,
    maxSavedItems: MAX_SAVED_ITEMS,
  };
}
