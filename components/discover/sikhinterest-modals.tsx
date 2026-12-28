"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bookmark,
  Check,
  Download,
  ExternalLink,
  FolderPlus,
  RotateCcw,
  Share2,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { DiscoveryDialogPortal } from "@/components/discover/use-dialog-focus";
import {
  normalizeBoardName,
  type DiscoverSaveInput,
  type SaveLoadState,
} from "@/components/discover/use-discover-saves";
import {
  checkSelectionCapacity,
  findBoardNameCollision,
  formatWorkspaceCapacityMessage,
  getPermittedDownloadUrl,
  normalizeSikhInterestBoardName,
  runBatchBoardOperations,
  summarizeBatchBoardResult,
  type RelatedArtworkMatch,
  type SikhInterestArtwork,
} from "@/lib/sikhinterest";
import type { SavedWorkspaceItem } from "@/lib/user-workspace";

export function artworkToSaveInput(
  item: SikhInterestArtwork,
  folder?: string
): DiscoverSaveInput {
  return {
    id: item.id,
    kind: item.saveKind,
    title: item.title,
    href: `/sikhinterest?art=${encodeURIComponent(item.id)}`,
    subtitle: item.sourceCredit || item.creator,
    folder,
  };
}

async function copyShareUrl(url: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = url;
    textarea.setAttribute("readonly", "true");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function BoardPickerModal({
  artwork,
  open,
  locale,
  boards,
  currentSavedItem,
  savesLoadState,
  savesLoadError,
  capacityMessage,
  maxSavedItems = 100,
  isSignedIn,
  onRetryLoad,
  onClearCapacity,
  onSaveToBoard,
  onRemove,
  onClose,
}: {
  artwork: SikhInterestArtwork | null;
  open: boolean;
  locale: "en" | "pa";
  boards: { name: string; items: SavedWorkspaceItem[] }[];
  currentSavedItem: SavedWorkspaceItem | undefined;
  savesLoadState: SaveLoadState;
  savesLoadError: string | null;
  capacityMessage: string | null;
  maxSavedItems?: number;
  isSignedIn: boolean;
  onRetryLoad: () => Promise<void>;
  onClearCapacity: () => void;
  onSaveToBoard: (input: DiscoverSaveInput, boardName: string) => Promise<boolean>;
  onRemove: (id: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const confirmMoveBtnRef = useRef<HTMLButtonElement>(null);
  const [newBoardName, setNewBoardName] = useState("");
  const [busyBoard, setBusyBoard] = useState<string | null>(null);
  const [pendingMoveTarget, setPendingMoveTarget] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const gurmukhiClass = locale === "pa" ? "font-gurmukhi" : "";

  useEffect(() => {
    if (open) {
      setNewBoardName("");
      setBusyBoard(null);
      setPendingMoveTarget(null);
      setActionError(null);
    }
  }, [open, artwork?.id]);

  useEffect(() => {
    if (pendingMoveTarget) {
      confirmMoveBtnRef.current?.focus();
    }
  }, [pendingMoveTarget]);

  if (!open || !artwork) return null;

  const currentBoard = currentSavedItem
    ? normalizeBoardName(currentSavedItem.folder)
    : null;

  const existingNames = new Set(boards.map((b) => b.name));
  const boardChoices: { name: string; count: number }[] = boards.map((b) => ({
    name: b.name,
    count: b.items.length,
  }));
  if (!existingNames.has("Discover")) {
    boardChoices.unshift({ name: "Discover", count: 0 });
  }

  const displayCapacityMessage = formatWorkspaceCapacityMessage(
    capacityMessage,
    locale,
    maxSavedItems
  );

  const commitSaveOrMove = async (cleanTarget: string) => {
    setBusyBoard(cleanTarget);
    setActionError(null);
    const ok = await onSaveToBoard(
      artworkToSaveInput(artwork, cleanTarget),
      cleanTarget
    );
    setBusyBoard(null);
    if (ok) {
      setPendingMoveTarget(null);
      onClose();
    } else {
      setPendingMoveTarget(null);
      if (!displayCapacityMessage) {
        setActionError(
          locale === "pa"
            ? `"${cleanTarget}" ਵਿੱਚ ਸੰਭਾਲਿਆ ਨਹੀਂ ਜਾ ਸਕਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।`
            : `Could not update "${cleanTarget}". Please try again.`
        );
      }
    }
  };

  const handleChooseBoard = async (boardName: string) => {
    const clean = normalizeBoardName(boardName);
    setActionError(null);
    if (currentBoard && clean === currentBoard) {
      onClose();
      return;
    }
    if (currentBoard && clean !== currentBoard) {
      setPendingMoveTarget(clean);
      return;
    }
    await commitSaveOrMove(clean);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newBoardName.trim().replace(/\s+/g, " ").slice(0, 50);
    if (!trimmed) return;
    await handleChooseBoard(trimmed);
  };

  const handleConfirmMove = async () => {
    if (!pendingMoveTarget) return;
    await commitSaveOrMove(pendingMoveTarget);
  };

  const handleRemove = async () => {
    setBusyBoard("__remove__");
    setActionError(null);
    const ok = await onRemove(artwork.id);
    setBusyBoard(null);
    if (ok) {
      onClose();
    } else {
      setActionError(
        locale === "pa"
          ? "ਇਹ ਕਲਾਕ੍ਰਿਤੀ ਹਟਾਈ ਨਹੀਂ ਜਾ ਸਕੀ। ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।"
          : "Could not remove this artwork right now. Please try again."
      );
    }
  };

  return (
    <DiscoveryDialogPortal
      open={Boolean(open && artwork)}
      panelRef={panelRef}
      initialFocusRef={closeBtnRef}
      onClose={onClose}
      ariaLabelledBy="sikhinterest-board-picker-title"
      backdropClassName="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs overscroll-contain"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        style={{
          backgroundColor: "var(--dp-panel-surface)",
          color: "var(--dp-ink)",
          borderColor: "var(--dp-border-strong)",
        }}
        className="discover-preview-root sikhinterest-scope relative max-h-[88vh] w-full max-w-md overflow-y-auto overscroll-contain rounded-3xl border p-5 sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p
              style={{ color: "var(--dp-ink-muted)" }}
              className={`text-xs font-semibold uppercase tracking-[0.12em] ${gurmukhiClass}`}
            >
              {currentBoard
                ? locale === "pa"
                  ? "ਬੋਰਡ ਬਦਲੋ"
                  : "Move or manage pin"
                : locale === "pa"
                  ? "ਬੋਰਡ ਵਿੱਚ ਸੰਭਾਲੋ"
                  : "Save to board"}
            </p>
            <h2
              id="sikhinterest-board-picker-title"
              className="mt-1 font-serif text-xl font-bold leading-snug"
              lang={artwork.id.startsWith("exhibit-") ? "en" : undefined}
            >
              {artwork.title}
            </h2>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label={locale === "pa" ? "ਬੋਰਡ ਚੋਣ ਬੰਦ ਕਰੋ" : "Close board picker"}
            style={{
              backgroundColor: "var(--dp-surface-subtle)",
              color: "var(--dp-ink)",
            }}
            className="discover-focus-ring inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p
          style={{ color: "var(--dp-ink-muted)" }}
          className={`mt-2 text-xs ${gurmukhiClass}`}
        >
          {isSignedIn
            ? locale === "pa"
              ? "ਤੁਹਾਡੇ ਨਿੱਜੀ ਵਰਕਸਪੇਸ ਫੋਲਡਰ ਵਿੱਚ ਸੰਭਾਲਿਆ ਜਾਵੇਗਾ।"
              : "Saved privately to a folder in your Personal Workspace."
            : locale === "pa"
              ? "ਇਸ ਬ੍ਰਾਊਜ਼ਰ ਉੱਤੇ ਸਥਾਨਕ ਤੌਰ ਉੱਤੇ ਸੰਭਾਲਿਆ ਜਾਵੇਗਾ।"
              : "Saved locally on this browser (private to this device)."}
        </p>

        {displayCapacityMessage && (
          <div
            role="alert"
            style={{
              backgroundColor: "var(--si-marigold-bg)",
              borderColor: "var(--si-marigold-border)",
              color: "var(--si-marigold-fg)",
            }}
            className="mt-3 flex items-start justify-between gap-2 rounded-2xl border p-3 text-xs font-medium"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span className={gurmukhiClass}>{displayCapacityMessage}</span>
            </div>
            <button
              type="button"
              onClick={onClearCapacity}
              aria-label={locale === "pa" ? "ਸੂਚਨਾ ਬੰਦ ਕਰੋ" : "Dismiss notice"}
              className="discover-focus-ring rounded-full p-0.5"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {savesLoadState === "error" && (
          <div
            role="alert"
            style={{
              backgroundColor: "var(--dp-surface-subtle)",
              borderColor: "var(--dp-border-strong)",
            }}
            className="mt-3 space-y-2 rounded-2xl border p-3.5 text-xs"
          >
            <p className="font-semibold">
              {savesLoadError ||
                (locale === "pa"
                  ? "ਸੰਭਾਲੀ ਸੂਚੀ ਲੋਡ ਨਹੀਂ ਹੋ ਸਕੀ।"
                  : "Could not load your saved workspace items.")}
            </p>
            <button
              type="button"
              onClick={() => void onRetryLoad()}
              style={{ backgroundColor: "var(--dp-link)", color: "var(--dp-on-link, #ffffff)" }}
              className="discover-focus-ring inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>{locale === "pa" ? "ਦੁਬਾਰਾ ਲੋਡ ਕਰੋ" : "Retry loading"}</span>
            </button>
          </div>
        )}

        {actionError && !capacityMessage && (
          <div
            role="alert"
            style={{
              backgroundColor: "var(--si-marigold-bg)",
              borderColor: "var(--si-marigold-border)",
              color: "var(--si-marigold-fg)",
            }}
            className="mt-3 flex items-start justify-between gap-2 rounded-2xl border p-3 text-xs font-medium"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{actionError}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionError(null)}
              aria-label={locale === "pa" ? "ਸੂਚਨਾ ਬੰਦ ਕਰੋ" : "Dismiss notice"}
              className="discover-focus-ring rounded-full p-0.5"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {pendingMoveTarget && currentBoard ? (
          <div
            role="region"
            aria-labelledby="confirm-move-board-heading"
            style={{
              backgroundColor: "var(--si-marigold-bg)",
              borderColor: "var(--si-marigold-border)",
              color: "var(--si-marigold-fg)",
            }}
            className="mt-4 space-y-3 rounded-2xl border p-4"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1 text-xs sm:text-sm">
                <p id="confirm-move-board-heading" className={`font-bold ${gurmukhiClass}`}>
                  {locale === "pa"
                    ? "ਕੀ ਤੁਸੀਂ ਇਹ ਕਲਾਕ੍ਰਿਤੀ ਭੇਜਣਾ ਚਾਹੁੰਦੇ ਹੋ?"
                    : "Move this artwork to another board?"}
                </p>
                <p className={`leading-relaxed ${gurmukhiClass}`}>
                  {locale === "pa"
                    ? `"${artwork.title}" ਨੂੰ "${currentBoard}" ਤੋਂ "${pendingMoveTarget}" ਵਿੱਚ ਭੇਜਿਆ ਜਾਵੇਗਾ। ਮੌਜੂਦਾ ਵਰਕਸਪੇਸ ਟੈਗ ਸੁਰੱਖਿਅਤ ਰਹਿਣਗੇ।`
                    : `Move "${artwork.title}" from "${currentBoard}" to "${pendingMoveTarget}"? Existing workspace tags stay preserved.`}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={busyBoard !== null}
                onClick={() => setPendingMoveTarget(null)}
                style={{
                  backgroundColor: "var(--dp-surface)",
                  borderColor: "var(--dp-border-strong)",
                  color: "var(--dp-ink)",
                }}
                className={`discover-focus-ring inline-flex min-h-[38px] items-center rounded-full border px-4 py-1 text-xs font-semibold ${gurmukhiClass}`}
              >
                {locale === "pa" ? "ਰੱਦ ਕਰੋ" : "Cancel"}
              </button>
              <button
                ref={confirmMoveBtnRef}
                type="button"
                disabled={busyBoard !== null}
                onClick={() => void handleConfirmMove()}
                style={{
                  backgroundColor: "var(--dp-link)",
                  color: "var(--dp-on-link, #ffffff)",
                }}
                className={`discover-focus-ring inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 py-1 text-xs font-semibold disabled:opacity-50 ${gurmukhiClass}`}
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {busyBoard !== null
                    ? locale === "pa"
                      ? "ਭੇਜਿਆ ਜਾ ਰਿਹਾ…"
                      : "Moving…"
                    : locale === "pa"
                      ? "ਭੇਜਣ ਦੀ ਪੁਸ਼ਟੀ ਕਰੋ"
                      : "Confirm move"}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Create a new board */}
            <form onSubmit={handleCreateSubmit} className="mt-4">
              <label
                htmlFor="new-board-name-input"
                className={`block text-xs font-semibold ${gurmukhiClass}`}
              >
                {locale === "pa" ? "ਨਵਾਂ ਬੋਰਡ ਬਣਾਓ" : "Create a new board"}
              </label>
              <div className="mt-1.5 flex flex-wrap sm:flex-nowrap items-center gap-2">
                <input
                  id="new-board-name-input"
                  type="text"
                  value={newBoardName}
                  onChange={(e) => setNewBoardName(e.target.value)}
                  maxLength={50}
                  placeholder={
                    locale === "pa"
                      ? "ਉਦਾਹਰਨ: ਦਰਬਾਰ ਸਾਹਿਬ ਕਲਾ"
                      : "e.g. Sacred Architecture"
                  }
                  style={{
                    backgroundColor: "var(--dp-surface-subtle)",
                    borderColor: "var(--dp-border-strong)",
                    color: "var(--dp-ink)",
                  }}
                  className="discover-focus-ring min-h-[40px] min-w-[160px] flex-1 rounded-xl border px-3 py-1.5 text-sm"
                />
                <button
                  type="submit"
                  disabled={
                    !newBoardName.trim() ||
                    savesLoadState !== "ready" ||
                    busyBoard !== null
                  }
                  style={{
                    backgroundColor: "var(--dp-link)",
                    color: "var(--dp-on-link, #ffffff)",
                  }}
                  className={`discover-focus-ring inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50 ${gurmukhiClass}`}
                >
                  <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {currentBoard
                      ? locale === "pa"
                        ? "ਬਣਾਓ ਤੇ ਭੇਜੋ"
                        : "Create & move"
                      : locale === "pa"
                        ? "ਬਣਾਓ ਤੇ ਸੰਭਾਲੋ"
                        : "Create & save"}
                  </span>
                </button>
              </div>
            </form>

            {/* Existing board choices */}
            <div className="mt-4">
              <p className={`text-xs font-semibold ${gurmukhiClass}`}>
                {locale === "pa" ? "ਮੌਜੂਦਾ ਬੋਰਡ ਚੁਣੋ" : "Choose a board"}
              </p>
              <div className="mt-2 max-h-56 space-y-2 overflow-y-auto pr-1">
                {boardChoices.map((choice) => {
                  const isCurrent = currentBoard === choice.name;
                  return (
                    <button
                      key={choice.name}
                      type="button"
                      disabled={savesLoadState !== "ready" || busyBoard !== null}
                      onClick={() => void handleChooseBoard(choice.name)}
                      style={{
                        backgroundColor: isCurrent
                          ? "var(--si-lilac-bg)"
                          : "var(--dp-surface-subtle)",
                        borderColor: isCurrent
                          ? "var(--dp-link)"
                          : "var(--dp-border)",
                        color: "var(--dp-ink)",
                      }}
                      className="discover-focus-ring flex w-full min-h-[44px] items-center justify-between gap-2 rounded-2xl border px-3.5 py-2 text-left text-sm transition hover:opacity-95 disabled:opacity-50"
                    >
                      <span className="font-semibold truncate">{choice.name}</span>
                      <span className="inline-flex items-center gap-2 shrink-0 text-xs">
                        <span style={{ color: "var(--dp-ink-muted)" }}>
                          {choice.count}{" "}
                          {locale === "pa"
                            ? "ਕਲਾਕ੍ਰਿਤੀਆਂ"
                            : choice.count === 1
                              ? "work"
                              : "works"}
                        </span>
                        {isCurrent && (
                          <Check
                            className="h-4 w-4"
                            style={{ color: "var(--dp-link)" }}
                            aria-hidden="true"
                          />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {currentSavedItem && (
          <div
            style={{ borderColor: "var(--dp-border)" }}
            className="mt-4 border-t pt-3.5 flex items-center justify-between gap-2"
          >
            <span
              style={{ color: "var(--dp-ink-muted)" }}
              className="text-xs truncate"
            >
              {locale === "pa"
                ? `ਮੌਜੂਦਾ ਬੋਰਡ: ${currentBoard}`
                : `Saved in: ${currentBoard}`}
            </span>
            <button
              type="button"
              disabled={busyBoard !== null}
              onClick={() => void handleRemove()}
              style={{
                borderColor: "var(--dp-border-strong)",
                color: "var(--dp-kirtan-crimson)",
              }}
              className={`discover-focus-ring inline-flex min-h-[36px] items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold hover:opacity-90 ${gurmukhiClass}`}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{locale === "pa" ? "ਹਟਾਓ" : "Remove"}</span>
            </button>
          </div>
        )}
      </div>
    </DiscoveryDialogPortal>
  );
}

export function CreateBoardModal({
  open,
  locale,
  catalog,
  savesLoadState,
  isSignedIn,
  presetBoardName = null,
  alreadyInBoardIds,
  existingBoardNames,
  savedBoardById,
  allSavedIds,
  currentSavedCount,
  maxSavedItems = 100,
  capacityMessage = null,
  onClearCapacity,
  remainingCapacity,
  onSaveToBoard,
  onCreated,
  onClose,
}: {
  open: boolean;
  locale: "en" | "pa";
  catalog: SikhInterestArtwork[];
  savesLoadState: SaveLoadState;
  isSignedIn: boolean;
  presetBoardName?: string | null;
  alreadyInBoardIds?: Set<string>;
  existingBoardNames?: string[];
  savedBoardById?: Map<string, string>;
  allSavedIds?: ReadonlySet<string>;
  currentSavedCount?: number;
  maxSavedItems?: number;
  capacityMessage?: string | null;
  onClearCapacity?: () => void;
  remainingCapacity?: number;
  onSaveToBoard: (input: DiscoverSaveInput, boardName: string) => Promise<boolean>;
  onCreated: (boardName: string, partialWarning?: string) => void;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const confirmMoveBtnRef = useRef<HTMLButtonElement>(null);
  const [boardName, setBoardName] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingMoveConfirm, setPendingMoveConfirm] = useState<{
    targetBoard: string;
    movingArtworks: Array<{ id: string; title: string; fromBoard: string }>;
  } | null>(null);
  const [partialResult, setPartialResult] = useState<{
    boardName: string;
    savedCount: number;
    total: number;
    failedIds: string[];
    message: string;
  } | null>(null);
  const gurmukhiClass = locale === "pa" ? "font-gurmukhi" : "";
  const isAddMode = Boolean(presetBoardName);

  useEffect(() => {
    if (open) {
      setBoardName(presetBoardName || "");
      setSelectedIds([]);
      setSubmitting(false);
      setErrorMsg(null);
      setPendingMoveConfirm(null);
      setPartialResult(null);
    }
  }, [open, presetBoardName]);

  useEffect(() => {
    if (pendingMoveConfirm) {
      confirmMoveBtnRef.current?.focus();
    }
  }, [pendingMoveConfirm]);

  if (!open) return null;

  const availableCatalog = isAddMode
    ? catalog.filter((item) => !alreadyInBoardIds?.has(item.id))
    : catalog;

  const effectiveSavedIds = allSavedIds ?? new Set(savedBoardById?.keys() ?? []);
  const effectiveCurrentSavedCount =
    currentSavedCount ??
    Math.max(0, maxSavedItems - (remainingCapacity ?? maxSavedItems));
  const capacityCheck = checkSelectionCapacity({
    selectedIds,
    savedIds: effectiveSavedIds,
    currentSavedCount: effectiveCurrentSavedCount,
    maxItems: maxSavedItems,
  });
  const displayCapacityMessage = formatWorkspaceCapacityMessage(
    capacityMessage,
    locale,
    maxSavedItems
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    setErrorMsg(null);
    setPendingMoveConfirm(null);
  };

  const executeBatchSave = async (trimmed: string) => {
    setSubmitting(true);
    setErrorMsg(null);
    setPendingMoveConfirm(null);
    const total = selectedIds.length;
    let newAddsSucceeded = 0;
    let hitCapacity = false;
    const freeSlotsAtStart = Math.max(0, maxSavedItems - effectiveCurrentSavedCount);

    const { succeeded, failed } = await runBatchBoardOperations(
      selectedIds,
      async (id) => {
        const art = catalog.find((item) => item.id === id);
        if (!art) return false;
        const isAlreadySaved = effectiveSavedIds.has(id);
        const ok = await onSaveToBoard(artworkToSaveInput(art, trimmed), trimmed);
        if (ok) {
          if (!isAlreadySaved) {
            newAddsSucceeded += 1;
          }
          return true;
        }
        if (!isAlreadySaved && newAddsSucceeded >= freeSlotsAtStart) {
          hitCapacity = true;
        }
        return false;
      }
    );

    const savedCount = succeeded.length;
    const failedIds = failed;
    const failedTitles = failedIds.map(
      (id) => catalog.find((item) => item.id === id)?.title || id
    );

    setSubmitting(false);

    const summary = summarizeBatchBoardResult({
      total,
      savedCount,
      failedTitles,
      boardName: trimmed,
      action: isAddMode ? "add" : "create",
      capacityReached: hitCapacity || Boolean(capacityMessage),
    });

    if (summary.status === "all") {
      setPartialResult(null);
      onCreated(trimmed);
      onClose();
      return;
    }

    const localizedMsg = locale === "pa" ? summary.messagePa : summary.messageEn;

    if (summary.status === "partial") {
      setSelectedIds(failedIds);
      setPartialResult({
        boardName: trimmed,
        savedCount,
        total,
        failedIds,
        message: localizedMsg,
      });
      return;
    }

    setPartialResult(null);
    setErrorMsg(localizedMsg);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = normalizeSikhInterestBoardName(presetBoardName || boardName);
    if (!trimmed) {
      setErrorMsg(
        locale === "pa"
          ? "ਕਿਰਪਾ ਕਰਕੇ ਬੋਰਡ ਦਾ ਨਾਂ ਲਿਖੋ।"
          : "Please enter a board name."
      );
      return;
    }
    if (selectedIds.length === 0) {
      setErrorMsg(
        locale === "pa"
          ? "ਘੱਟੋ-ਘੱਟ ਇੱਕ ਕਲਾਕ੍ਰਿਤੀ ਚੁਣੋ।"
          : "Select at least one artwork to continue."
      );
      return;
    }

    if (!isAddMode && !partialResult) {
      const collision = findBoardNameCollision({
        candidateName: trimmed,
        existingBoardNames: existingBoardNames ?? [],
      });
      if (collision.collidingBoardName) {
        setErrorMsg(
          locale === "pa"
            ? `"${collision.collidingBoardName}" ਨਾਂ ਦਾ ਬੋਰਡ ਪਹਿਲਾਂ ਹੀ ਮੌਜੂਦ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਕੋਈ ਹੋਰ ਨਾਂ ਚੁਣੋ, ਜਾਂ ਉਸ ਬੋਰਡ ਨੂੰ ਖੋਲ੍ਹ ਕੇ "ਕਲਾ ਜੋੜੋ" ਵਰਤੋ।`
            : `A board named "${collision.collidingBoardName}" already exists. Choose a different name, or open "${collision.collidingBoardName}" and use "Add art".`
        );
        return;
      }
    }

    if (capacityCheck.exceeds) {
      // Pre-flight guard: leave modal open with visible free-slot warning and zero writes.
      setErrorMsg(null);
      setPendingMoveConfirm(null);
      return;
    }

    if (savedBoardById) {
      const movingArtworks: Array<{ id: string; title: string; fromBoard: string }> = [];
      for (const id of selectedIds) {
        const fromBoard = savedBoardById.get(id);
        if (fromBoard && fromBoard !== trimmed) {
          const art = catalog.find((item) => item.id === id);
          movingArtworks.push({
            id,
            title: art?.title || id,
            fromBoard,
          });
        }
      }
      if (movingArtworks.length > 0 && !pendingMoveConfirm) {
        setPendingMoveConfirm({ targetBoard: trimmed, movingArtworks });
        return;
      }
    }

    await executeBatchSave(trimmed);
  };

  return (
    <DiscoveryDialogPortal
      open={open}
      panelRef={panelRef}
      initialFocusRef={closeBtnRef}
      onClose={onClose}
      ariaLabelledBy="sikhinterest-create-board-title"
      backdropClassName="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs overscroll-contain"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        style={{
          backgroundColor: "var(--dp-panel-surface)",
          color: "var(--dp-ink)",
          borderColor: "var(--dp-border-strong)",
        }}
        className="discover-preview-root sikhinterest-scope relative max-h-[90vh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-3xl border p-5 sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="sikhinterest-create-board-title"
              className={`font-serif text-2xl font-bold leading-snug ${gurmukhiClass}`}
            >
              {isAddMode
                ? locale === "pa"
                  ? `"${presetBoardName}" ਵਿੱਚ ਕਲਾਕ੍ਰਿਤੀਆਂ ਸ਼ਾਮਲ ਕਰੋ`
                  : `Add art to "${presetBoardName}"`
                : locale === "pa"
                  ? "ਨਵਾਂ ਕਲਾ ਬੋਰਡ ਬਣਾਓ"
                  : "Create a new board"}
            </h2>
            <p
              style={{ color: "var(--dp-ink-muted)" }}
              className={`mt-1 text-xs leading-relaxed ${gurmukhiClass}`}
            >
              {isSignedIn
                ? locale === "pa"
                  ? "ਕਲਾਕ੍ਰਿਤੀਆਂ ਤੁਹਾਡੇ ਨਿੱਜੀ ਵਰਕਸਪੇਸ ਬੋਰਡ ਵਿੱਚ ਸੰਭਾਲੀਆਂ ਜਾਣਗੀਆਂ।"
                  : "Selected artworks save privately to your Personal Workspace."
                : locale === "pa"
                  ? "ਕਲਾਕ੍ਰਿਤੀਆਂ ਇਸ ਬ੍ਰਾਊਜ਼ਰ ਉੱਤੇ ਨਿੱਜੀ ਤੌਰ ਉੱਤੇ ਸੰਭਾਲੀਆਂ ਜਾਣਗੀਆਂ।"
                  : "Selected artworks save privately on this browser."}
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label={locale === "pa" ? "ਬੋਰਡ ਡਾਇਲਾਗ ਬੰਦ ਕਰੋ" : "Close board dialog"}
            style={{
              backgroundColor: "var(--dp-surface-subtle)",
              color: "var(--dp-ink)",
            }}
            className="discover-focus-ring inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {displayCapacityMessage && !partialResult && !capacityCheck.exceeds && (
          <div
            role="alert"
            style={{
              backgroundColor: "var(--si-marigold-bg)",
              borderColor: "var(--si-marigold-border)",
              color: "var(--si-marigold-fg)",
            }}
            className="mt-3 flex items-start justify-between gap-2 rounded-2xl border p-3 text-xs font-medium"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span className={gurmukhiClass}>{displayCapacityMessage}</span>
            </div>
            {onClearCapacity && (
              <button
                type="button"
                onClick={onClearCapacity}
                aria-label={locale === "pa" ? "ਸੂਚਨਾ ਬੰਦ ਕਰੋ" : "Dismiss notice"}
                className="discover-focus-ring rounded-full p-0.5"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {!isAddMode && (
            <div>
              <label
                htmlFor="create-board-title-input"
                className={`block text-xs font-semibold ${gurmukhiClass}`}
              >
                {locale === "pa" ? "ਬੋਰਡ ਦਾ ਨਾਂ" : "Board name"}
              </label>
              <input
                id="create-board-title-input"
                type="text"
                value={boardName}
                onChange={(e) => {
                  setBoardName(e.target.value);
                  setErrorMsg(null);
                  setPendingMoveConfirm(null);
                }}
                maxLength={50}
                placeholder={
                  locale === "pa"
                    ? "ਉਦਾਹਰਨ: ਪੁਰਾਤਨ ਹੱਥ-ਲਿਖਤਾਂ"
                    : "e.g. Puratan Manuscripts"
                }
                style={{
                  backgroundColor: "var(--dp-surface-subtle)",
                  borderColor: "var(--dp-border-strong)",
                  color: "var(--dp-ink)",
                }}
                className="discover-focus-ring mt-1.5 min-h-[42px] w-full rounded-xl border px-3.5 py-2 text-sm"
              />
            </div>
          )}

          <div>
            <div className="flex items-center justify-between gap-2">
              <p className={`text-xs font-semibold ${gurmukhiClass}`}>
                {locale === "pa"
                  ? "ਕਲਾਕ੍ਰਿਤੀਆਂ ਚੁਣੋ"
                  : "Choose artworks to include"}
              </p>
              <span
                style={{ color: "var(--dp-ink-muted)" }}
                className="text-xs font-medium"
              >
                {selectedIds.length} {locale === "pa" ? "ਚੁਣੀਆਂ" : "selected"}
              </span>
            </div>

            {availableCatalog.length === 0 ? (
              <p
                style={{
                  backgroundColor: "var(--si-sage-bg)",
                  borderColor: "var(--si-sage-border)",
                  color: "var(--si-sage-fg)",
                }}
                className={`mt-2 rounded-2xl border p-4 text-xs font-medium ${gurmukhiClass}`}
              >
                {locale === "pa"
                  ? "ਸਾਰੀਆਂ ਉਪਲਬਧ ਕਲਾਕ੍ਰਿਤੀਆਂ ਪਹਿਲਾਂ ਹੀ ਇਸ ਬੋਰਡ ਵਿੱਚ ਹਨ।"
                  : "All available artworks in the catalogue are already saved in this board."}
              </p>
            ) : (
              <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-96 overflow-y-auto pr-1 pb-1">
                {availableCatalog.map((art, idx) => {
                  const checked = selectedIds.includes(art.id);
                  const existingBoard = savedBoardById?.get(art.id) || null;
                  return (
                    <button
                      key={art.id}
                      type="button"
                      aria-pressed={checked}
                      onClick={() => toggleSelect(art.id)}
                      style={{
                        backgroundColor: checked
                          ? "var(--si-lilac-bg)"
                          : "var(--dp-surface-subtle)",
                        borderColor: checked
                          ? "var(--dp-link)"
                          : "var(--dp-border)",
                        color: "var(--dp-ink)",
                      }}
                      className="discover-focus-ring relative flex flex-col rounded-2xl border text-left transition"
                    >
                      <div
                        style={{ backgroundColor: "var(--si-gallery-mat)" }}
                        className="relative h-24 shrink-0 w-full overflow-hidden rounded-t-[15px] flex items-center justify-center p-1"
                      >
                        {art.imageUrl ? (
                          <img
                            src={art.imageUrl}
                            alt={art.title}
                            loading={idx < 6 ? "eager" : "lazy"}
                            decoding="sync"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <span className="px-2 text-[11px] font-semibold">
                            {locale === "pa" ? "ਪਾਠ" : "Text work"}
                          </span>
                        )}
                        {checked && (
                          <span
                            style={{
                              backgroundColor: "var(--dp-link)",
                              color: "var(--dp-on-link, #ffffff)",
                            }}
                            className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full shadow"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        )}
                      </div>
                      <div className="p-2 flex-1 flex flex-col gap-1 items-start">
                        <span
                          lang={art.id.startsWith("exhibit-") ? "en" : undefined}
                          className="text-[11px] font-semibold leading-snug line-clamp-2"
                        >
                          {art.title}
                        </span>
                        {existingBoard && (
                          <span
                            style={{
                              backgroundColor: "var(--si-marigold-bg)",
                              borderColor: "var(--si-marigold-border)",
                              color: "var(--si-marigold-fg)",
                            }}
                            className="max-w-full truncate rounded-full border px-1.5 py-0.5 text-[10px] font-semibold"
                          >
                            {locale === "pa"
                              ? `ਵਿੱਚ: ${existingBoard}`
                              : `In: ${existingBoard}`}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {pendingMoveConfirm && (
            <div
              role="region"
              aria-labelledby="create-board-move-confirm-heading"
              style={{
                backgroundColor: "var(--si-marigold-bg)",
                borderColor: "var(--si-marigold-border)",
                color: "var(--si-marigold-fg)",
              }}
              className="space-y-2.5 rounded-2xl border p-3.5 text-xs"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <p
                    id="create-board-move-confirm-heading"
                    className={`font-bold ${gurmukhiClass}`}
                  >
                    {locale === "pa"
                      ? `ਇਹ ਕਲਾਕ੍ਰਿਤੀਆਂ "${pendingMoveConfirm.targetBoard}" ਵਿੱਚ ਭੇਜਣ ਦੀ ਪੁਸ਼ਟੀ ਕਰੋ`
                      : `Confirm moving already-saved artwork into "${pendingMoveConfirm.targetBoard}"`}
                  </p>
                  <p className={`leading-relaxed ${gurmukhiClass}`}>
                    {pendingMoveConfirm.movingArtworks
                      .map((m) =>
                        locale === "pa"
                          ? `${m.title} (${m.fromBoard} ਤੋਂ)`
                          : `${m.title} (from ${m.fromBoard})`
                      )
                      .join(" · ")}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setPendingMoveConfirm(null)}
                  style={{
                    backgroundColor: "var(--dp-surface)",
                    borderColor: "var(--dp-border-strong)",
                    color: "var(--dp-ink)",
                  }}
                  className={`discover-focus-ring inline-flex min-h-[36px] items-center rounded-full border px-3.5 py-1 text-xs font-semibold ${gurmukhiClass}`}
                >
                  {locale === "pa" ? "ਰੱਦ ਕਰੋ" : "Cancel"}
                </button>
                <button
                  ref={confirmMoveBtnRef}
                  type="button"
                  disabled={submitting}
                  onClick={() => void executeBatchSave(pendingMoveConfirm.targetBoard)}
                  style={{
                    backgroundColor: "var(--dp-link)",
                    color: "var(--dp-on-link, #ffffff)",
                  }}
                  className={`discover-focus-ring inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 py-1 text-xs font-semibold disabled:opacity-50 ${gurmukhiClass}`}
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {locale === "pa" ? "ਪੁਸ਼ਟੀ ਕਰੋ ਤੇ ਭੇਜੋ" : "Confirm & move"}
                  </span>
                </button>
              </div>
            </div>
          )}

          {partialResult && (
            <div
              role="alert"
              style={{
                backgroundColor: "var(--si-marigold-bg)",
                borderColor: "var(--si-marigold-border)",
                color: "var(--si-marigold-fg)",
              }}
              className="space-y-2.5 rounded-2xl border p-3.5 text-xs font-medium"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <p className={`leading-relaxed ${gurmukhiClass}`}>
                  {partialResult.message}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onCreated(partialResult.boardName, partialResult.message);
                    onClose();
                  }}
                  style={{
                    backgroundColor: "var(--dp-surface)",
                    borderColor: "var(--dp-border-strong)",
                    color: "var(--dp-ink)",
                  }}
                  className={`discover-focus-ring inline-flex min-h-[36px] items-center rounded-full border px-3.5 py-1 text-xs font-semibold ${gurmukhiClass}`}
                >
                  {locale === "pa"
                    ? `"${partialResult.boardName}" ਖੋਲ੍ਹੋ`
                    : `Open "${partialResult.boardName}"`}
                </button>
              </div>
            </div>
          )}

          {capacityCheck.exceeds && (
            <div
              role="alert"
              style={{
                backgroundColor: "var(--si-marigold-bg)",
                borderColor: "var(--si-marigold-border)",
                color: "var(--si-marigold-fg)",
              }}
              className={`flex items-start gap-2 rounded-2xl border p-3.5 text-xs font-medium ${gurmukhiClass}`}
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="leading-relaxed">
                {locale === "pa" ? capacityCheck.messagePa : capacityCheck.messageEn}
              </span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              style={{
                backgroundColor: "var(--si-marigold-bg)",
                borderColor: "var(--si-marigold-border)",
                color: "var(--si-marigold-fg)",
              }}
              className={`flex items-start gap-2 rounded-2xl border p-3 text-xs font-semibold ${gurmukhiClass}`}
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              style={{
                borderColor: "var(--dp-border-strong)",
                color: "var(--dp-ink)",
              }}
              className={`discover-focus-ring inline-flex min-h-[40px] items-center rounded-full border px-4 py-1.5 text-sm font-semibold ${gurmukhiClass}`}
            >
              {locale === "pa" ? "ਰੱਦ ਕਰੋ" : "Cancel"}
            </button>
            {availableCatalog.length > 0 && !pendingMoveConfirm && (
              <button
                type="submit"
                disabled={submitting || savesLoadState !== "ready"}
                style={{
                  backgroundColor: "var(--dp-link)",
                  color: "var(--dp-on-link, #ffffff)",
                }}
                className={`discover-focus-ring inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-5 py-1.5 text-sm font-semibold disabled:opacity-50 ${gurmukhiClass}`}
              >
                <FolderPlus className="h-4 w-4" aria-hidden="true" />
                <span>
                  {submitting
                    ? locale === "pa"
                      ? "ਸੰਭਾਲਿਆ ਜਾ ਰਿਹਾ…"
                      : "Saving…"
                    : partialResult
                      ? locale === "pa"
                        ? "ਬਾਕੀ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ"
                        : "Retry remaining"
                      : isAddMode
                        ? locale === "pa"
                          ? "ਬੋਰਡ ਵਿੱਚ ਸ਼ਾਮਲ ਕਰੋ"
                          : "Add selected"
                        : locale === "pa"
                          ? "ਬੋਰਡ ਬਣਾਓ"
                          : "Create board"}
                </span>
              </button>
            )}
          </div>
        </form>
      </div>
    </DiscoveryDialogPortal>
  );
}

export function ArtworkDetailModal({
  open,
  artwork,
  requestedMissingId,
  relatedWorks,
  locale,
  savedItem,
  onOpenBoardPicker,
  onSelectArtwork,
  onClose,
}: {
  open: boolean;
  artwork: SikhInterestArtwork | null;
  requestedMissingId: string | null;
  relatedWorks: RelatedArtworkMatch[];
  locale: "en" | "pa";
  savedItem: SavedWorkspaceItem | undefined;
  onOpenBoardPicker: (item: SikhInterestArtwork) => void;
  onSelectArtwork: (item: SikhInterestArtwork) => void;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const mainImgRef = useRef<HTMLImageElement>(null);
  const [imageUnavailable, setImageUnavailable] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [shareState, setShareState] = useState<"idle" | "copied" | "error">("idle");
  const gurmukhiClass = locale === "pa" ? "font-gurmukhi" : "";

  useEffect(() => {
    setImageUnavailable(false);
    setZoomed(false);
    setShareState("idle");
    if (mainImgRef.current?.complete && mainImgRef.current.naturalWidth > 0) {
      setImageLoaded(true);
    } else {
      setImageLoaded(false);
    }
  }, [artwork?.id]);

  if (!open) return null;

  const currentBoard = savedItem ? normalizeBoardName(savedItem.folder) : null;
  const downloadUrl = artwork ? getPermittedDownloadUrl(artwork) : null;

  const handleShareLink = async () => {
    if (!artwork || typeof window === "undefined") return;
    const shareUrl = `${window.location.origin}/sikhinterest?art=${encodeURIComponent(
      artwork.id
    )}`;
    const ok = await copyShareUrl(shareUrl);
    setShareState(ok ? "copied" : "error");
    window.setTimeout(() => {
      setShareState("idle");
    }, 2600);
  };

  return (
    <DiscoveryDialogPortal
      open={open}
      panelRef={panelRef}
      initialFocusRef={closeBtnRef}
      onClose={onClose}
      ariaLabelledBy="sikhinterest-detail-title"
      backdropClassName="fixed inset-0 z-50 flex items-center justify-center bg-black/62 p-2.5 sm:p-5 backdrop-blur-xs overscroll-contain"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        style={{
          backgroundColor: "var(--dp-panel-surface)",
          color: "var(--dp-ink)",
          borderColor: "var(--dp-border-strong)",
        }}
        className="discover-preview-root sikhinterest-scope relative max-h-[93vh] w-full max-w-5xl overflow-y-auto overscroll-contain rounded-3xl border p-4 sm:p-7 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          ref={closeBtnRef}
          type="button"
          onClick={onClose}
          aria-label={locale === "pa" ? "ਕਲਾਕ੍ਰਿਤੀ ਦ੍ਰਿਸ਼ ਬੰਦ ਕਰੋ" : "Close artwork view"}
          style={{
            backgroundColor: "var(--dp-surface-subtle)",
            color: "var(--dp-ink)",
          }}
          className="discover-focus-ring absolute right-3.5 top-3.5 z-20 inline-flex h-10 w-10 items-center justify-center rounded-full shadow-xs"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        {!artwork ? (
          <div className="py-10 px-4 text-center max-w-md mx-auto">
            <h2
              id="sikhinterest-detail-title"
              className={`font-serif text-2xl font-bold ${gurmukhiClass}`}
            >
              {locale === "pa" ? "ਇਹ ਕਲਾਕ੍ਰਿਤੀ ਉਪਲਬਧ ਨਹੀਂ ਹੈ" : "Artwork unavailable"}
            </h2>
            <p
              style={{ color: "var(--dp-ink-muted)" }}
              className={`mt-2 text-sm leading-relaxed ${gurmukhiClass}`}
            >
              {locale === "pa"
                ? "ਬੇਨਤੀ ਕੀਤੀ ਕਲਾਕ੍ਰਿਤੀ ਮੌਜੂਦ ਨਹੀਂ ਹੈ ਜਾਂ ਹਟਾ ਦਿੱਤੀ ਗਈ ਹੈ।"
                : `The requested work (${requestedMissingId || "unknown"}) could not be found in this catalogue.`}
            </p>
            <button
              type="button"
              onClick={onClose}
              style={{ backgroundColor: "var(--dp-link)", color: "var(--dp-on-link, #ffffff)" }}
              className={`discover-focus-ring mt-5 inline-flex min-h-[42px] items-center rounded-full px-5 py-2 text-sm font-semibold ${gurmukhiClass}`}
            >
              {locale === "pa" ? "SikhInterest ਤੇ ਵਾਪਸ ਜਾਓ" : "Return to SikhInterest"}
            </button>
          </div>
        ) : (
          <div>
            <div
              className={
                zoomed
                  ? "grid grid-cols-1 gap-5"
                  : "grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.32fr)_minmax(0,1fr)] items-start"
              }
            >
              {/* Left: Immersive gallery artwork preview preserving natural proportions */}
              <div
                style={
                  artwork.imageUrl && !imageUnavailable
                    ? undefined
                    : {
                        backgroundColor: "var(--si-sage-bg)",
                        borderColor: "var(--si-sage-border)",
                      }
                }
                className={`relative overflow-hidden rounded-2xl min-h-[240px] flex items-center justify-center ${
                  artwork.imageUrl && !imageUnavailable
                    ? `si-detail-mat ${!imageLoaded ? "si-media-loading" : ""}`
                    : "border"
                }`}
              >
                {artwork.imageUrl && !imageUnavailable ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setZoomed((v) => !v)}
                      aria-pressed={zoomed}
                      aria-label={
                        zoomed
                          ? locale === "pa"
                            ? "ਕਲਾਕ੍ਰਿਤੀ ਛੋਟੀ ਕਰੋ"
                            : "Reset artwork view"
                          : locale === "pa"
                            ? "ਕਲਾਕ੍ਰਿਤੀ ਵੱਡੀ ਕਰਕੇ ਵੇਖੋ"
                            : "Expand artwork preview"
                      }
                      style={{
                        backgroundColor: "var(--si-save-glass)",
                        color: "var(--si-save-glass-fg)",
                        borderColor: "var(--si-save-glass-border)",
                      }}
                      className="discover-focus-ring absolute left-3 top-3 z-10 inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold shadow-sm backdrop-blur-sm transition hover:scale-[1.03]"
                    >
                      {zoomed ? (
                        <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {zoomed
                          ? locale === "pa"
                            ? "ਸਧਾਰਨ ਆਕਾਰ"
                            : "Fit view"
                          : locale === "pa"
                            ? "ਵੱਡਾ ਵੇਖੋ"
                            : "Inspect larger"}
                      </span>
                    </button>

                    <img
                      ref={mainImgRef}
                      src={artwork.imageUrl}
                      alt={artwork.title}
                      loading="eager"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      data-loaded={imageLoaded ? "true" : "false"}
                      onLoad={() => setImageLoaded(true)}
                      onError={() => {
                        setImageUnavailable(true);
                        setImageLoaded(true);
                      }}
                      onClick={() => setZoomed((v) => !v)}
                      className={`si-pin-image cursor-zoom-in ${
                        zoomed
                          ? "max-h-[82vh] w-auto max-w-full cursor-zoom-out p-2"
                          : "max-h-[70vh] w-auto max-w-full p-2 sm:p-3"
                      }`}
                    />
                  </>
                ) : (
                  <div className="p-6 sm:p-8 min-h-[220px] flex flex-col justify-center">
                    <p
                      style={{ color: "var(--dp-ink-muted)" }}
                      className="text-xs font-bold uppercase tracking-[0.14em]"
                    >
                      {locale === "pa" ? "ਪਾਠ ਕਾਰਡ" : "Rights-safe text record"}
                    </p>
                    <p className="mt-2 font-serif text-xl font-bold">{artwork.title}</p>
                    <p
                      style={{ color: "var(--dp-ink-muted)" }}
                      className="mt-2 text-sm leading-relaxed"
                    >
                      {artwork.description}
                    </p>
                  </div>
                )}
              </div>

              {/* Right: Primary actions, attribution record, rights & source */}
              <div className="pr-1 lg:pt-1">
                <div className="flex flex-wrap items-center gap-2 pr-10">
                  <button
                    type="button"
                    onClick={() => onOpenBoardPicker(artwork)}
                    style={{
                      backgroundColor: currentBoard
                        ? "var(--dp-pill-active-bg)"
                        : "var(--dp-link)",
                      color: currentBoard
                        ? "var(--dp-pill-active-fg)"
                        : "#ffffff",
                    }}
                    className={`discover-focus-ring inline-flex min-h-[42px] items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition hover:opacity-95 ${gurmukhiClass}`}
                  >
                    <Bookmark
                      className={`h-4 w-4 ${currentBoard ? "fill-current" : ""}`}
                      aria-hidden="true"
                    />
                    <span>
                      {currentBoard
                        ? locale === "pa"
                          ? `${currentBoard} · ਬੋਰਡ ਬਦਲੋ`
                          : `Saved · ${currentBoard}`
                        : locale === "pa"
                          ? "ਬੋਰਡ ਵਿੱਚ ਸੰਭਾਲੋ"
                          : "Save to board"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleShareLink()}
                    style={{
                      backgroundColor:
                        shareState === "copied"
                          ? "var(--si-sage-bg)"
                          : "var(--dp-surface-subtle)",
                      borderColor:
                        shareState === "copied"
                          ? "var(--si-sage-border)"
                          : "var(--dp-border-strong)",
                      color:
                        shareState === "copied"
                          ? "var(--si-sage-fg)"
                          : "var(--dp-ink)",
                    }}
                    className={`discover-focus-ring inline-flex min-h-[42px] items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs sm:text-sm font-semibold transition ${gurmukhiClass}`}
                  >
                    {shareState === "copied" ? (
                      <Check className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Share2 className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>
                      {shareState === "copied"
                        ? locale === "pa"
                          ? "ਲਿੰਕ ਕਾਪੀ ਹੋ ਗਿਆ"
                          : "Link copied"
                        : shareState === "error"
                          ? locale === "pa"
                            ? "ਕਾਪੀ ਨਹੀਂ ਹੋਇਆ"
                            : "Copy failed"
                          : locale === "pa"
                            ? "ਲਿੰਕ ਸਾਂਝਾ ਕਰੋ"
                            : "Share link"}
                    </span>
                  </button>

                  {downloadUrl && (
                    <a
                      href={downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      download
                      aria-label={
                        locale === "pa"
                          ? `ਜਨਤਕ ਡੋਮੇਨ ਕਲਾਕ੍ਰਿਤੀ ਡਾਊਨਲੋਡ ਕਰੋ — ${artwork.title}`
                          : `Open public-domain artwork for download — ${artwork.title}`
                      }
                      style={{
                        backgroundColor: "var(--si-warm-tint)",
                        borderColor: "var(--si-warm-border)",
                        color: "var(--dp-ink)",
                      }}
                      className={`discover-focus-ring inline-flex min-h-[42px] items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs sm:text-sm font-semibold transition hover:opacity-95 ${gurmukhiClass}`}
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {locale === "pa" ? "ਡਾਊਨਲੋਡ" : "Download"}
                      </span>
                    </a>
                  )}
                </div>

                <div role="status" aria-live="polite" className="sr-only">
                  {shareState === "copied"
                    ? "Direct artwork link copied to clipboard."
                    : ""}
                </div>

                <h2
                  id="sikhinterest-detail-title"
                  lang={artwork.id.startsWith("exhibit-") ? "en" : undefined}
                  className="mt-4 font-serif text-2xl sm:text-3xl font-bold leading-tight"
                >
                  {artwork.title}
                </h2>

                {artwork.gurmukhiCalligraphy && (
                  <p
                    lang="pa"
                    style={{ color: "var(--dp-ink-muted)" }}
                    className="mt-2 font-gurmukhi text-sm leading-relaxed"
                  >
                    {artwork.gurmukhiCalligraphy}
                  </p>
                )}

                <p
                  style={{ color: "var(--dp-ink-muted)" }}
                  className="mt-3 text-sm leading-relaxed"
                  lang={artwork.id.startsWith("exhibit-") ? "en" : undefined}
                >
                  {artwork.description}
                </p>

                <dl
                  style={{ borderColor: "var(--dp-border)" }}
                  className="mt-4 space-y-2 border-t pt-4 text-xs sm:text-sm"
                >
                  <div>
                    <dt className="font-semibold inline">
                      {locale === "pa" ? "ਰਚਨਾਕਾਰ" : "Creator"}{" "}
                    </dt>
                    <dd className="inline" style={{ color: "var(--dp-ink-muted)" }}>
                      {artwork.creator}
                    </dd>
                  </div>
                  {artwork.dateLabel && (
                    <div>
                      <dt className="font-semibold inline">
                        {locale === "pa" ? "ਮਿਤੀ ਜਾਂ ਸਮਾਂ" : "Date / era"}{" "}
                      </dt>
                      <dd className="inline" style={{ color: "var(--dp-ink-muted)" }}>
                        {artwork.dateLabel}
                      </dd>
                    </div>
                  )}
                  {artwork.provenancePlace && (
                    <div>
                      <dt className="font-semibold inline">
                        {locale === "pa" ? "ਮੂਲ ਅਤੇ ਇਤਿਹਾਸ" : "Provenance"}{" "}
                      </dt>
                      <dd className="inline" style={{ color: "var(--dp-ink-muted)" }}>
                        {artwork.provenancePlace}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="font-semibold inline">
                      {locale === "pa" ? "ਕ੍ਰੈਡਿਟ" : "Credit"}{" "}
                    </dt>
                    <dd className="inline" style={{ color: "var(--dp-ink-muted)" }}>
                      {artwork.sourceCredit}
                    </dd>
                  </div>
                  {artwork.licence && (
                    <div>
                      <dt className="font-semibold inline">
                        {locale === "pa" ? "ਲਾਇਸੈਂਸ" : "Licence"}{" "}
                      </dt>
                      <dd className="inline" style={{ color: "var(--dp-ink-muted)" }}>
                        {artwork.licence}
                      </dd>
                    </div>
                  )}
                  {artwork.modificationNote && (
                    <div>
                      <dt className="font-semibold inline">
                        {locale === "pa" ? "ਤਬਦੀਲੀਆਂ" : "Modifications"}{" "}
                      </dt>
                      <dd className="inline" style={{ color: "var(--dp-ink-muted)" }}>
                        {artwork.modificationNote}
                      </dd>
                    </div>
                  )}
                  {artwork.captionReviewHeld && (
                    <div
                      style={{
                        backgroundColor: "var(--si-marigold-bg)",
                        borderColor: "var(--si-marigold-border)",
                        color: "var(--si-marigold-fg)",
                      }}
                      className="rounded-xl border px-3 py-2 text-xs font-medium"
                    >
                      <dt className="font-semibold inline">
                        {locale === "pa" ? "ਵੇਰਵੇ ਦੀ ਸਥਿਤੀ:" : "Caption status:"}{" "}
                      </dt>
                      <dd className="inline">
                        {locale === "pa"
                          ? "ਇਤਿਹਾਸਕ ਵੇਰਵਿਆਂ ਦੀ ਸਮੀਖਿਆ ਹਾਲੇ ਬਾਕੀ ਹੈ।"
                          : "Some historical details are awaiting human review."}
                      </dd>
                    </div>
                  )}
                  {artwork.transcriptionNote && (
                    <div>
                      <dt className="font-semibold inline">
                        {locale === "pa" ? "ਸੰਪਾਦਕੀ ਟਿੱਪਣੀ" : "Curatorial note"}{" "}
                      </dt>
                      <dd className="inline" style={{ color: "var(--dp-ink-muted)" }}>
                        {artwork.transcriptionNote}
                      </dd>
                    </div>
                  )}
                </dl>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {artwork.sourceUrl && (
                    <a
                      href={artwork.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        borderColor: "var(--dp-border-strong)",
                        color: "var(--dp-ink)",
                      }}
                      className="discover-focus-ring inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs sm:text-sm font-semibold"
                    >
                      <span>
                        {locale === "pa" ? "ਅਸਲ ਸਰੋਤ ਵੇਖੋ" : "View source record"}
                      </span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                  {downloadUrl && (
                    <span
                      style={{ color: "var(--dp-ink-muted)" }}
                      className={`text-[11px] ${gurmukhiClass}`}
                    >
                      {locale === "pa"
                        ? "ਸਿੱਧਾ Wikimedia ਜਨਤਕ ਡੋਮੇਨ ਲਿੰਕ"
                        : "Direct Wikimedia public-domain file"}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Related works with eager thumbnails and metadata-derived reasons */}
            {relatedWorks.length > 0 && (
              <section
                aria-label={locale === "pa" ? "ਸਬੰਧਤ ਕਲਾਕ੍ਰਿਤੀਆਂ" : "Related works"}
                style={{ borderColor: "var(--dp-border)" }}
                className="mt-7 border-t pt-5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className={`font-serif text-lg font-bold ${gurmukhiClass}`}>
                    {locale === "pa" ? "ਹੋਰ ਸਬੰਧਤ ਕਲਾਕ੍ਰਿਤੀਆਂ" : "Related works"}
                  </h3>
                  <span
                    style={{ color: "var(--dp-ink-muted)" }}
                    className={`text-xs ${gurmukhiClass}`}
                  >
                    {locale === "pa"
                      ? "ਵਿਸ਼ੇ, ਸਮੇਂ ਅਤੇ ਸਥਾਨ ਅਨੁਸਾਰ"
                      : "Matched from existing subject, era & provenance metadata"}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {relatedWorks.map(({ artwork: rel, reasonEn, reasonPa }) => (
                    <button
                      key={rel.id}
                      type="button"
                      onClick={() => onSelectArtwork(rel)}
                      style={{ color: "var(--dp-ink)" }}
                      className="si-related-card discover-focus-ring group flex flex-col overflow-hidden text-left"
                    >
                      {rel.imageUrl ? (
                        <div
                          style={{ backgroundColor: "var(--si-gallery-mat)" }}
                          className="h-28 w-full overflow-hidden flex items-center justify-center p-1"
                        >
                          <img
                            src={rel.imageUrl}
                            alt={rel.title}
                            loading="eager"
                            decoding="sync"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-contain"
                          />
                        </div>
                      ) : (
                        <div
                          style={{ backgroundColor: "var(--si-sage-bg)" }}
                          className="flex h-28 w-full items-center justify-center px-2 text-xs font-semibold"
                        >
                          {locale === "pa" ? "ਪਾਠ" : "Text work"}
                        </div>
                      )}
                      <div className="p-2.5 flex-1 flex flex-col gap-1">
                        <span
                          style={{
                            backgroundColor: "var(--si-lilac-bg)",
                            borderColor: "var(--si-lilac-border)",
                            color: "var(--si-lilac-fg)",
                          }}
                          className={`self-start rounded-full border px-2 py-0.5 text-[10px] font-semibold ${gurmukhiClass}`}
                        >
                          {locale === "pa" ? reasonPa : reasonEn}
                        </span>
                        <span
                          lang={rel.id.startsWith("exhibit-") ? "en" : undefined}
                          className="text-xs font-semibold leading-snug line-clamp-2 group-hover:underline"
                        >
                          {rel.title}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </DiscoveryDialogPortal>
  );
}
