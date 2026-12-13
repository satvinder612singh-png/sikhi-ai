"use client";

import { StructureUpdatePanel } from "@/components/cms/structure-update-panel";
import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  History,
  Layers,
  Lock,
  Monitor,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  RotateCcw,
  Save,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Undo2,
  UploadCloud,
  X,
} from "lucide-react";
import { useVisualCms } from "@/components/cms/visual-cms-provider";
import { CmsPagesPanel, CmsToolsPanel } from "@/components/cms/cms-management-panels";
import type { CmsMode } from "@/lib/cms-modes";
import { DEFAULT_CMS_VISUAL_TOKENS, sanitizeVisualTokens, type CmsNavItem, type CmsSectionConfig, type CmsSlotValue, type CmsVisualTokens } from "@/lib/visual-cms";
import { contrastWarnings, normalizeHex, type CmsColorOverrides } from "@/lib/design-tokens";

type StudioTab = "element" | "navigation" | "design" | "pages" | "tools" | "revisions" | "permissions";

const MODE_TABS: Record<CmsMode, StudioTab[]> = {
  content: ["element", "pages"],
  design: ["design"],
  management: ["navigation", "pages", "tools", "revisions", "permissions"],
};
const MODE_LABEL: Record<CmsMode, string> = { content: "Content", design: "Design", management: "Management" };
const MODE_HINT: Record<CmsMode, string> = {
  content: "Words, images, links and page text.",
  design: "Layout, spacing, colours and animation.",
  management: "Menus, pages, backups, history and permissions.",
};

export function VisualCmsStudio() {
  const {
    published,
    draft,
    revisions,
    capabilities,
    setEditMode,
    previewDraft,
    setPreviewDraft,
    viewportPreview,
    setViewportPreview,
    selectedSlotKey,
    setSelectedSlotKey,
    activeSlots,
    navigation,
    sections,
    announcement,
    visualTokens,
    slotRegistry,
    sectionRegistry,
    updateSlot,
    resetSlot,
    updateNavigation,
    updateSection,
    resetSection,
    updateAnnouncement,
    updateVisualTokens,
    canUndo,
    canRedo,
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
    rollback,
    updatePermissions,
    mode,
    setMode,
  } = useVisualCms();

  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true
  );
  const [activeTab, setActiveTab] = useState<StudioTab>("element");
  const switchMode = (next: CmsMode) => {
    setMode(next);
    setActiveTab(MODE_TABS[next][0]);
  };
  useEffect(() => {
    const open = (e: Event) => {
      const t = (e as CustomEvent<{ mode: CmsMode; tab: StudioTab }>).detail;
      if (!t) return;
      setMode(t.mode);
      setActiveTab(t.tab);
      setSidebarOpen(true);
    };
    window.addEventListener("cms:open-panel", open);
    return () => window.removeEventListener("cms:open-panel", open);
  }, [setMode]);
  useEffect(() => {
    document.documentElement.setAttribute("data-cms-sidebar", sidebarOpen ? "open" : "closed");
    return () => document.documentElement.removeAttribute("data-cms-sidebar");
  }, [sidebarOpen]);
  const [noteInput, setNoteInput] = useState("");
  const [slotFilter, setSlotFilter] = useState("");

  const selectedMeta = selectedSlotKey ? slotRegistry[selectedSlotKey] : null;
  const selectedSlot = selectedSlotKey ? activeSlots[selectedSlotKey] : undefined;

  const registeredList = useMemo(() => {
    const q = slotFilter.trim().toLowerCase();
    return Object.values(slotRegistry).filter((item) => {
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.slotKey.toLowerCase().includes(q) ||
        item.defaultText.toLowerCase().includes(q)
      );
    });
  }, [slotRegistry, slotFilter]);

  const canPublish = Boolean(capabilities?.canPublish);
  const canEditNav = Boolean(capabilities?.canEditNavigation);
  const canEditDesign = Boolean(capabilities?.canEditDesignTokens);
  const canManagePerms = Boolean(capabilities?.canManagePermissions);

  const moveNavItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= navigation.length) return;
    const copy = navigation.map((item) => ({ ...item }));
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed);
    updateNavigation(copy);
  };

  const patchNavItem = (index: number, patch: Partial<CmsNavItem>) => {
    const copy = navigation.map((item, idx) =>
      idx === index ? { ...item, ...patch } : item
    );
    updateNavigation(copy);
  };

  return (
    <>
      {/* Bottom Floating Studio Control Bar */}
      <div
        role="region"
        aria-label="Universal Visual CMS Toolbar"
        style={{
          backgroundColor: "var(--modal-bg)",
          borderColor: "var(--modal-border)",
          color: "var(--text-primary)",
          backdropFilter: "blur(16px)",
        }}
        className={`fixed bottom-2 sm:bottom-3 z-[120] rounded-2xl border px-2 sm:px-3 py-1.5 sm:py-2 shadow-2xl flex flex-wrap items-center justify-center gap-1 sm:gap-1.5 text-xs transition-all duration-200 overflow-x-hidden ${
          sidebarOpen
            ? "left-2 right-2 lg:left-4 lg:right-[376px] mx-auto w-fit max-w-[calc(100vw-1rem)] lg:max-w-[calc(100vw-392px)]"
            : "left-1/2 -translate-x-1/2 w-max max-w-[calc(100vw-1rem)]"
        }`}
      >
        <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400/15 border border-amber-400/40 px-2.5 py-1 font-bold text-amber-500">
          <Sparkles className="w-3.5 h-3.5" />
          Visual CMS
          {hasUnsavedChanges && (
            <span className="h-2 w-2 rounded-full bg-amber-400" title="Unsaved changes" />
          )}
        </span>

        {/* Responsive Preview Switcher */}
        <div className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] p-0.5">
          {(
            [
              { id: "desktop", icon: Monitor, label: "Desktop preview" },
              { id: "tablet", icon: Tablet, label: "Tablet preview" },
              { id: "mobile", icon: Smartphone, label: "Mobile preview" },
            ] as const
          ).map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewportPreview(id)}
              aria-label={label}
              title={label}
              className={`rounded-lg p-1.5 transition ${
                viewportPreview === id
                  ? "bg-amber-400 text-[#14120F]"
                  : "opacity-75 hover:opacity-100"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          ))}
        </div>

        {/* Preview Draft vs Live */}
        <button
          type="button"
          onClick={() => setPreviewDraft(!previewDraft)}
          aria-pressed={previewDraft}
          className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-2.5 py-1 font-semibold hover:border-amber-400/60"
          title={previewDraft ? "The page shows your changes. Press to see the live site instead." : "The page shows the live site. Press to see your changes."}
        >
          {previewDraft ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span>{previewDraft ? "Preview changes" : "Showing live site"}</span>
        </button>

        {/* Undo / Redo */}
        <button
          type="button"
          onClick={undo}
          disabled={!canUndo || saving}
          title="Undo"
          aria-label="Undo"
          className="rounded-xl border border-[var(--border-subtle)] p-1.5 disabled:opacity-35 hover:border-amber-400/60"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={!canRedo || saving}
          title="Redo"
          aria-label="Redo"
          className="rounded-xl border border-[var(--border-subtle)] p-1.5 disabled:opacity-35 hover:border-amber-400/60"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        {/* Save Draft */}
        <button
          type="button"
          onClick={() => void saveDraft(noteInput.trim() || undefined)}
          disabled={saving || Boolean(conflict)}
          title={conflict ? "Resolve the “Changed somewhere else” notice first" : undefined}
          className="inline-flex items-center gap-1 rounded-xl border border-amber-400/50 bg-amber-400/15 px-2.5 py-1 font-semibold hover:bg-amber-400/25 disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? "Saving…" : "Save Draft"}</span>
        </button>

        {/* Publish */}
        <button
          type="button"
          onClick={() => void publish(noteInput.trim() || undefined)}
          disabled={saving || !canPublish || Boolean(conflict)}
          title={
            conflict
              ? "Resolve the “Changed somewhere else” notice first"
              : canPublish
                ? "Publish changes live and record revision"
                : "Publishing requires Founder permission"
          }
          className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-gold to-saffron text-on-gold px-3 py-1 font-bold disabled:opacity-40"
        >
          <UploadCloud className="w-3.5 h-3.5" />
          <span>{canPublish ? "Publish" : "Founder Publish"}</span>
        </button>

        {/* Discard Draft */}
        {(draft || hasUnsavedChanges) && (
          <button
            type="button"
            onClick={() => void discardDraft()}
            disabled={saving}
            title="Discard draft and revert to published state"
            className="inline-flex items-center gap-1 rounded-xl border border-rose-400/40 px-2 py-1 text-rose-400 hover:bg-rose-500/10"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Discard</span>
          </button>
        )}

        {/* Toggle Properties Sidebar */}
        <button
          type="button"
          onClick={() => setSidebarOpen((s) => !s)}
          className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-2 py-1 font-semibold hover:border-amber-400/60"
          aria-expanded={sidebarOpen}
          title="Show or hide the settings panel"
        >
          {sidebarOpen ? (
            <PanelRightClose className="w-3.5 h-3.5" />
          ) : (
            <PanelRightOpen className="w-3.5 h-3.5" />
          )}
          <span className="sm:inline">Edit settings</span>
        </button>

        {/* Exit Edit Mode */}
        <button
          type="button"
          onClick={() => setEditMode(false)}
          aria-label="Exit Visual Edit Mode"
          className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-2 py-1 font-semibold hover:bg-black/10"
        >
          <X className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Exit</span>
        </button>
      </div>

      {/* Mobile Inspector Backdrop */}
      {sidebarOpen && (
        <div
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
          className="sm:hidden fixed inset-0 z-[122] bg-black/45"
        />
      )}

      {/* Right-Hand Element Properties Sidebar (Bottom sheet on <640px) */}
      {sidebarOpen && (
        <aside
          aria-label="Visual CMS Element Properties Sidebar"
          style={{
            backgroundColor: "var(--modal-bg)",
            borderColor: "var(--modal-border)",
            color: "var(--text-primary)",
            backdropFilter: "blur(18px)",
          }}
          className="fixed inset-x-0 bottom-0 sm:inset-x-auto sm:top-0 sm:right-0 sm:bottom-0 z-[125] h-[82dvh] sm:h-[100dvh] w-full sm:w-[min(360px,92vw)] max-w-[100vw] rounded-t-2xl sm:rounded-none border-t sm:border-t-0 sm:border-l shadow-2xl flex flex-col overflow-hidden overflow-x-hidden"
        >
          {/* Sidebar Header */}
          <div className="shrink-0 border-b border-[var(--border-subtle)] px-3.5 sm:px-4 py-3 flex items-center justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gold truncate">
                Universal Visual CMS · v{published.version}
              </p>
              <p className="text-xs opacity-75 truncate">
                Role: {capabilities?.isFounder ? "Founder" : "Page & Content Editor"}
                {draft ? ` · Draft v${draft.draftVersion}` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close settings"
              className="shrink-0 rounded-lg border border-[var(--border-subtle)] p-1.5 hover:border-amber-400/60"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Mobile Quick Controls inside Drawer Header */}
          <div className="sm:hidden shrink-0 border-b border-[var(--border-subtle)] px-3 py-2 flex flex-wrap items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={undo}
              disabled={!canUndo || saving}
              aria-label="Drawer Undo"
              className="rounded-lg border border-[var(--border-subtle)] p-1.5 disabled:opacity-35"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo || saving}
              aria-label="Drawer Redo"
              className="rounded-lg border border-[var(--border-subtle)] p-1.5 disabled:opacity-35"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void saveDraft(noteInput.trim() || undefined)}
              disabled={saving || Boolean(conflict)}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-400/15 px-2.5 py-1 font-semibold disabled:opacity-50"
            >
              <Save className="w-3 h-3" />
              <span>{saving ? "Saving…" : "Save Draft"}</span>
            </button>
            <button
              type="button"
              onClick={() => void publish(noteInput.trim() || undefined)}
              disabled={saving || !canPublish || Boolean(conflict)}
              className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-gold to-saffron text-on-gold px-2.5 py-1 font-bold disabled:opacity-40"
            >
              <UploadCloud className="w-3 h-3" />
              <span>{canPublish ? "Publish" : "Founder"}</span>
            </button>
            <button
              type="button"
              onClick={() => setEditMode(false)}
              aria-label="Drawer Exit Visual Edit Mode"
              className="ml-auto inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-1 font-semibold"
            >
              <X className="w-3 h-3" />
              <span>Exit</span>
            </button>
          </div>

          {/* Changed elsewhere: nothing is saved until the person chooses. Their unsaved changes stay on the page. */}
          {conflict && (
            <section
              role="alert"
              aria-labelledby="cms-conflict-title"
              className="shrink-0 mx-3 mt-2 space-y-2 rounded-xl border border-amber-400/70 bg-amber-400/10 px-3 py-2 text-xs"
            >
              <p id="cms-conflict-title" className="font-bold">Changed somewhere else</p>
              <p>{conflict.message}</p>
              <p className="opacity-80">Your unsaved changes are still here. Choose what to do:</p>
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={rebaseOntoLatest}
                  disabled={!conflict.mergeBase}
                  aria-describedby={!conflict.mergeBase ? "cms-conflict-why" : undefined}
                  className="rounded-lg bg-amber-500 px-2.5 py-1.5 text-left font-bold text-[#14120F] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Put my changes on top of the latest version
                </button>
                {!conflict.mergeBase && (
                  <p id="cms-conflict-why" className="opacity-80">
                    This is not available because it is not known what your changes were made on. Download them, then load the latest.
                  </p>
                )}
                <button type="button" onClick={downloadMyEdits} className="rounded-lg border border-current px-2.5 py-1.5 text-left">
                  Download my changes (a copy for safekeeping)
                </button>
                <button type="button" onClick={() => void loadLatestAfterConflict()} className="rounded-lg border border-current px-2.5 py-1.5 text-left">
                  Load the latest version (my unsaved changes are dropped)
                </button>
              </div>
            </section>
          )}

          {/* Feedback Banner */}
          {(statusMessage || errorMessage) && (
            <div
              className={`shrink-0 mx-3 mt-2 rounded-xl border px-3 py-2 text-xs flex items-start justify-between gap-2 ${
                errorMessage
                  ? "border-rose-400/50 bg-rose-500/10 text-rose-400"
                  : "border-emerald-400/50 bg-emerald-500/10 text-emerald-400"
              }`}
            >
              <span role={errorMessage ? "alert" : "status"}>
                {errorMessage || statusMessage}
                {editConflict && !conflict && (
                  <span className="mt-2 flex flex-wrap gap-2">
                    <button type="button" onClick={downloadMyEdits} className="rounded-lg border border-current px-2 py-1">Download my edits</button>
                    <button type="button" onClick={() => void loadLatestAfterConflict()} className="rounded-lg border border-current px-2 py-1">Load latest (discard my edits)</button>
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={clearMessages}
                aria-label="Dismiss notice"
                className="opacity-70 hover:opacity-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Mode switch: the server decides what each mode may change. */}
          <div className="shrink-0 border-b border-[var(--border-subtle)] p-2">
            <div role="tablist" aria-label="Editing mode" className="grid grid-cols-3 gap-1 text-[11px] font-semibold">
              {(Object.keys(MODE_LABEL) as CmsMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => switchMode(m)}
                  className={`rounded-lg py-1.5 transition ${mode === m ? "bg-amber-400/20 text-gold border border-amber-400/40" : "opacity-70 hover:opacity-100 border border-transparent"}`}
                >
                  {MODE_LABEL[m]}
                </button>
              ))}
            </div>
            <p className="mt-1 px-1 text-[10px] opacity-65">{MODE_HINT[mode]}</p>
          </div>

          {/* Tab Strip */}
          <div className="shrink-0 flex flex-wrap gap-1 border-b border-[var(--border-subtle)] p-2 text-[11px] font-semibold">
            {(
              [
                { id: "element", label: "Element", icon: Layers },
                { id: "navigation", label: "Nav", icon: Sparkles },
                { id: "design", label: "Design", icon: Palette },
                { id: "pages", label: "Pages", icon: Layers },
                { id: "tools", label: "Backup & bin", icon: UploadCloud },
                { id: "revisions", label: "History", icon: History },
                { id: "permissions", label: "Perms", icon: ShieldCheck },
              ] as const
            )
              .filter(({ id }) => MODE_TABS[mode].includes(id))
              .map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-1 flex-col items-center gap-0.5 rounded-lg py-1.5 transition ${
                  activeTab === id
                    ? "bg-amber-400/20 text-gold border border-amber-400/40"
                    : "opacity-70 hover:opacity-100"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* Single Scrollable Inspector Body */}
          <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden p-3.5 sm:p-4 pb-20 sm:pb-24 space-y-4 text-xs">
            {/* Revision / Save Note */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold opacity-75">
                Change note (saved in audit & revision history)
              </label>
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="e.g., Updated Foundations subtitle"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                className="w-full rounded-xl border px-3 py-1.5 text-xs"
              />
            </div>

            {activeTab === "pages" && <CmsPagesPanel />}
            {activeTab === "tools" && <CmsToolsPanel />}

            {activeTab === "element" && (
              <div className="space-y-4">
                {selectedSlotKey ? (
                  <div className="space-y-3 rounded-2xl border border-amber-400/40 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-sm">
                          {selectedMeta?.label || selectedSlotKey}
                        </p>
                        <p className="text-[11px] opacity-65 font-mono">
                          {selectedSlotKey}
                        </p>
                      </div>
                      {selectedMeta?.lockedCanonical && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 border border-sky-400/40 px-2 py-0.5 text-[10px] font-bold text-sky-400">
                          <Lock className="w-3 h-3" />
                          Canonical Locked
                        </span>
                      )}
                    </div>

                    {selectedMeta?.lockedCanonical ? (
                      <p className="text-xs opacity-80 leading-relaxed">
                        This element contains canonical Gurbani or verified primary source text and is protected from inline alteration.
                      </p>
                    ) : (
                      <>
                        <div className="space-y-1">
                          <label className="font-semibold opacity-80">
                            {selectedMeta?.allowsImage
                              ? "Alt Text / Caption (English)"
                              : "English Text Content"}
                          </label>
                          <textarea
                            rows={selectedMeta?.allowsImage ? 2 : 3}
                            value={
                              selectedSlot?.text ??
                              selectedMeta?.defaultText ??
                              ""
                            }
                            onChange={(e) =>
                              updateSlot(selectedSlotKey, { text: e.target.value })
                            }
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                            }}
                            className="w-full rounded-xl border px-3 py-2 text-xs leading-relaxed"
                          />
                        </div>

                        {!selectedMeta?.allowsImage && (
                          <div className="space-y-1">
                            <label className="font-semibold opacity-80 flex items-center justify-between gap-2">
                              <span>Punjabi (Gurmukhi) Copy</span>
                              <span className="text-[10px] opacity-70">lang=&quot;pa&quot;</span>
                            </label>
                            <textarea
                              lang="pa"
                              rows={3}
                              placeholder="ਪੰਜਾਬੀ ਅਨੁਵਾਦ (Optional human-reviewed copy)…"
                              value={
                                selectedSlot?.textPa ??
                                selectedMeta?.defaultTextPa ??
                                ""
                              }
                              onChange={(e) =>
                                updateSlot(selectedSlotKey, { textPa: e.target.value })
                              }
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                              }}
                              className="w-full rounded-xl border px-3 py-2 text-xs leading-relaxed font-gurmukhi"
                            />
                          </div>
                        )}

                        {(selectedMeta?.allowsImage || selectedSlot?.imageUrl) && (
                          <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] p-2.5">
                            <label className="font-semibold opacity-80 block">
                              Image URL (https:// or /...)
                            </label>
                            <input
                              type="url"
                              value={
                                selectedSlot?.imageUrl ??
                                selectedMeta?.defaultImageUrl ??
                                ""
                              }
                              onChange={(e) =>
                                updateSlot(selectedSlotKey, { imageUrl: e.target.value })
                              }
                              placeholder="https://..."
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                              }}
                              className="w-full rounded-lg border px-2.5 py-1 text-xs font-mono"
                            />
                            <div className="grid grid-cols-3 gap-2 text-[10px]">
                              <label className="space-y-0.5">
                                <span>X ({selectedSlot?.posX ?? 50}%)</span>
                                <input
                                  type="range"
                                  min={0}
                                  max={100}
                                  value={selectedSlot?.posX ?? 50}
                                  onChange={(e) =>
                                    updateSlot(selectedSlotKey, {
                                      posX: Number(e.target.value),
                                    })
                                  }
                                  className="w-full"
                                />
                              </label>
                              <label className="space-y-0.5">
                                <span>Y ({selectedSlot?.posY ?? 50}%)</span>
                                <input
                                  type="range"
                                  min={0}
                                  max={100}
                                  value={selectedSlot?.posY ?? 50}
                                  onChange={(e) =>
                                    updateSlot(selectedSlotKey, {
                                      posY: Number(e.target.value),
                                    })
                                  }
                                  className="w-full"
                                />
                              </label>
                              <label className="space-y-0.5">
                                <span>Zoom ({selectedSlot?.zoom ?? 100}%)</span>
                                <input
                                  type="range"
                                  min={80}
                                  max={180}
                                  value={selectedSlot?.zoom ?? 100}
                                  onChange={(e) =>
                                    updateSlot(selectedSlotKey, {
                                      zoom: Number(e.target.value),
                                    })
                                  }
                                  className="w-full"
                                />
                              </label>
                            </div>
                            <label className="block space-y-1 text-[10px]">
                              <span className="font-semibold opacity-80">Aspect Ratio</span>
                              <select
                                value={selectedSlot?.aspectRatio ?? "auto"}
                                onChange={(e) =>
                                  updateSlot(selectedSlotKey, {
                                    aspectRatio: e.target.value as NonNullable<
                                      CmsSlotValue["aspectRatio"]
                                    >,
                                  })
                                }
                                style={{
                                  backgroundColor: "var(--bg-surface)",
                                  borderColor: "var(--border-subtle)",
                                }}
                                className="w-full rounded-lg border px-2 py-1 text-xs"
                              >
                                <option value="auto">Original (auto)</option>
                                <option value="16/9">16:9 Widescreen</option>
                                <option value="4/3">4:3 Classic</option>
                                <option value="1/1">1:1 Square</option>
                                <option value="3/4">3:4 Portrait</option>
                              </select>
                            </label>
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedSlot?.hidden)}
                              onChange={(e) =>
                                updateSlot(selectedSlotKey, {
                                  hidden: e.target.checked,
                                })
                              }
                            />
                            <span>Hide element on live site</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => resetSlot(selectedSlotKey)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-1 hover:border-amber-400/60"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <p className="rounded-xl border border-[var(--border-subtle)] p-3 opacity-80">
                    Click any outlined text element on the page (or pick one below) to inspect and edit its properties, or double-click directly inline.
                  </p>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold uppercase tracking-wider text-[11px] opacity-75">
                      Registered Slots on View ({registeredList.length})
                    </span>
                  </div>
                  <input
                    type="search"
                    value={slotFilter}
                    onChange={(e) => setSlotFilter(e.target.value)}
                    placeholder="Filter slots..."
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="w-full rounded-xl border px-3 py-1.5 text-xs"
                  />
                  <div className="space-y-1.5">
                    {registeredList.map((item) => (
                      <button
                        key={item.slotKey}
                        type="button"
                        onClick={() => setSelectedSlotKey(item.slotKey)}
                        className={`w-full text-left rounded-xl border px-3 py-2 transition ${
                          selectedSlotKey === item.slotKey
                            ? "border-amber-400 bg-amber-400/10"
                            : "border-[var(--border-subtle)] hover:border-amber-400/50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold truncate">
                            {item.label}
                          </span>
                          {item.lockedCanonical && (
                            <Lock className="w-3 h-3 shrink-0 text-sky-400" />
                          )}
                        </div>
                        <p className="text-[11px] opacity-65 truncate">
                          {activeSlots[item.slotKey]?.text ?? item.defaultText}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === "navigation" && (
              <div className="space-y-4">
                <StructureUpdatePanel />
                {!canEditNav && (
                  <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-2.5 text-[11px]">
                    Navigation editing is currently restricted to Founders.
                  </div>
                )}

                {/* Site-Wide Announcement Banner */}
                <div className="rounded-xl border border-[var(--border-subtle)] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">Site Announcement Banner</span>
                    <input
                      type="checkbox"
                      checked={announcement.enabled}
                      onChange={(e) =>
                        updateAnnouncement({ enabled: e.target.checked })
                      }
                    />
                  </div>
                  <input
                    type="text"
                    value={announcement.text}
                    onChange={(e) =>
                      updateAnnouncement({ text: e.target.value })
                    }
                    placeholder="Announcement text..."
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="w-full rounded-lg border px-2.5 py-1 text-xs"
                  />
                  <input
                    type="text"
                    value={announcement.href}
                    onChange={(e) =>
                      updateAnnouncement({ href: e.target.value })
                    }
                    placeholder="Link (/news or https://...)"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="w-full rounded-lg border px-2.5 py-1 text-xs font-mono"
                  />
                </div>

                {/* Page Sections Visibility & Order */}
                {Object.values(sectionRegistry).length > 0 && (
                  <div className="rounded-xl border border-[var(--border-subtle)] p-3 space-y-2">
                    <p className="font-bold uppercase tracking-wider text-[11px] opacity-75">
                      Page Sections ({Object.values(sectionRegistry).length})
                    </p>
                    {Object.values(sectionRegistry)
                      .sort(
                        (a, b) =>
                          (sections[a.sectionKey]?.order ?? a.defaultOrder) -
                          (sections[b.sectionKey]?.order ?? b.defaultOrder)
                      )
                      .map((sec) => {
                        const cfg = sections[sec.sectionKey] || {};
                        const ord = cfg.order ?? sec.defaultOrder;
                        return (
                          <div
                            key={sec.sectionKey}
                            className="space-y-2 rounded-lg border border-[var(--border-subtle)] px-2.5 py-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold truncate">{sec.label}</span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSection(sec.sectionKey, {
                                      order: Math.max(0, ord - 1),
                                    })
                                  }
                                  aria-label={`Move ${sec.label} earlier`}
                                  className="rounded border border-[var(--border-subtle)] p-0.5"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSection(sec.sectionKey, {
                                      order: ord + 1,
                                    })
                                  }
                                  aria-label={`Move ${sec.label} later`}
                                  className="rounded border border-[var(--border-subtle)] p-0.5"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                <label className="inline-flex items-center gap-1 text-[10px]">
                                  <input
                                    type="checkbox"
                                    checked={!(cfg.hidden ?? sec.defaultHidden ?? false)}
                                    onChange={(e) =>
                                      updateSection(sec.sectionKey, {
                                        hidden: !e.target.checked,
                                      })
                                    }
                                  />
                                  <span>Show</span>
                                </label>
                                <button
                                  type="button"
                                  onClick={() => resetSection(sec.sectionKey)}
                                  title={`Reset ${sec.label} section to defaults`}
                                  aria-label={`Reset ${sec.label}`}
                                  className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] hover:border-amber-400/60"
                                >
                                  Reset
                                </button>
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                              <select
                                aria-label={`${sec.label} spacing`}
                                value={cfg.spacing ?? "standard"}
                                onChange={(e) =>
                                  updateSection(sec.sectionKey, {
                                    spacing: e.target.value as CmsSectionConfig["spacing"],
                                  })
                                }
                                style={{
                                  backgroundColor: "var(--bg-surface)",
                                  borderColor: "var(--border-subtle)",
                                }}
                                className="rounded border px-1.5 py-1"
                              >
                                <option value="compact">Spacing: Compact</option>
                                <option value="standard">Spacing: Standard</option>
                                <option value="airy">Spacing: Airy</option>
                              </select>
                              <select
                                aria-label={`${sec.label} alignment`}
                                value={cfg.alignment ?? "left"}
                                onChange={(e) =>
                                  updateSection(sec.sectionKey, {
                                    alignment: e.target.value as CmsSectionConfig["alignment"],
                                  })
                                }
                                style={{
                                  backgroundColor: "var(--bg-surface)",
                                  borderColor: "var(--border-subtle)",
                                }}
                                className="rounded border px-1.5 py-1"
                              >
                                <option value="left">Align: Left</option>
                                <option value="center">Align: Center</option>
                                <option value="right">Align: Right</option>
                              </select>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}

                {navigation.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[var(--border-subtle)] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">{item.label}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={!canEditNav || idx === 0}
                          onClick={() => moveNavItem(idx, -1)}
                          aria-label={`Move ${item.label} up`}
                          className="rounded border border-[var(--border-subtle)] p-1 disabled:opacity-35"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={!canEditNav || idx === navigation.length - 1}
                          onClick={() => moveNavItem(idx, 1)}
                          aria-label={`Move ${item.label} down`}
                          className="rounded border border-[var(--border-subtle)] p-1 disabled:opacity-35"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        disabled={!canEditNav}
                        value={item.label}
                        onChange={(e) =>
                          patchNavItem(idx, { label: e.target.value })
                        }
                        aria-label={`${item.id} label`}
                        placeholder="Label"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-lg border px-2 py-1 text-xs"
                      />
                      <input
                        type="text"
                        disabled={!canEditNav}
                        value={item.href}
                        onChange={(e) =>
                          patchNavItem(idx, { href: e.target.value })
                        }
                        aria-label={`${item.id} href`}
                        placeholder="/path"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-lg border px-2 py-1 text-xs font-mono"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <select
                        disabled={!canEditNav}
                        value={item.location}
                        onChange={(e) =>
                          patchNavItem(idx, {
                            location: e.target.value as CmsNavItem["location"],
                          })
                        }
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-lg border px-2 py-1 text-[11px]"
                      >
                        <option value="both">Header & Footer</option>
                        <option value="header">Header Only</option>
                        <option value="footer">Footer Only</option>
                      </select>

                      <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!canEditNav}
                          checked={item.visible}
                          onChange={(e) =>
                            patchNavItem(idx, { visible: e.target.checked })
                          }
                        />
                        <span>Visible</span>
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === "design" && (
              <div className="space-y-3">
                {!canEditDesign && (
                  <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-2.5 text-[11px]">
                    Visual design token controls are currently restricted to Founders.
                  </div>
                )}

                <label className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] p-3 cursor-pointer">
                  <div>
                    <p className="font-bold">Magnetic Cards</p>
                    <p className="text-[11px] opacity-70">
                      Subtle pointer tilt & specular highlight (auto-disabled for reduced motion)
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!canEditDesign}
                    checked={visualTokens.magneticCards}
                    onChange={(e) =>
                      updateVisualTokens({ magneticCards: e.target.checked })
                    }
                  />
                </label>

                <DesignColorControls
                  disabled={!canEditDesign}
                  colors={visualTokens.colors || {}}
                  onChange={(colors) => updateVisualTokens({ colors })}
                />

                {(
                  [
                    {
                      key: "magneticIntensity",
                      label: "Magnetic Card Intensity",
                      options: ["subtle", "medium", "strong"],
                    },
                    {
                      key: "cardDensity",
                      label: "Card Dimensions / Density",
                      options: ["compact", "comfortable", "spacious"],
                    },
                    {
                      key: "cardSurface",
                      label: "Card Surface",
                      options: ["glass", "solid", "subtle-border"],
                    },
                    {
                      key: "cardRadius",
                      label: "Border Radius",
                      options: ["md", "lg", "xl", "2xl"],
                    },
                    {
                      key: "cardShadow",
                      label: "Card Shadow",
                      options: ["none", "soft", "elevated"],
                    },
                    {
                      key: "sectionSpacing",
                      label: "Section Spacing",
                      options: ["compact", "standard", "airy"],
                    },
                    {
                      key: "fontScale",
                      label: "Font Scale",
                      options: ["compact", "standard", "comfortable"],
                    },
                    {
                      key: "accentPreset",
                      label: "Accent Override",
                      options: ["theme", "gold", "indigo", "emerald", "saffron", "crimson"],
                    },
                    { key: "headingFont", label: "Heading Font", options: ["theme", "serif", "sans"] },
                    { key: "bodyFont", label: "Body Font", options: ["theme", "serif", "sans"] },
                    { key: "headingScale", label: "Heading Size", options: ["compact", "standard", "large"] },
                    { key: "lineHeight", label: "Line Spacing", options: ["snug", "standard", "relaxed"] },
                    { key: "contentWidth", label: "Content Width", options: ["narrow", "standard", "wide"] },
                    { key: "backgroundStyle", label: "Background", options: ["theme", "plain", "soft-glow"] },
                    { key: "borderStyle", label: "Borders", options: ["none", "subtle", "defined"] },
                    { key: "motion", label: "Animation", options: ["none", "subtle", "standard"] },
                    {
                      key: "hoverAnimation",
                      label: "Hover Animation",
                      options: ["none", "lift", "glow", "magnetic"],
                    },
                    {
                      key: "gridStyle",
                      label: "Grid Layout",
                      options: ["standard", "bento", "editorial"],
                    },
                  ] as const
                ).map(({ key, label, options }) => (
                  <div key={key} className="space-y-1">
                    <label className="font-semibold opacity-80">{label}</label>
                    <select
                      disabled={!canEditDesign}
                      value={visualTokens[key]}
                      onChange={(e) =>
                        updateVisualTokens({
                          [key]: e.target.value,
                        } as Partial<CmsVisualTokens>)
                      }
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="w-full rounded-xl border px-3 py-1.5 text-xs"
                    >
                      {options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}

                <button
                  type="button"
                  disabled={!canEditDesign}
                  onClick={() => updateVisualTokens(sanitizeVisualTokens(DEFAULT_CMS_VISUAL_TOKENS))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold hover:bg-black/5 disabled:opacity-50"
                >
                  Reset all design settings to defaults (draft)
                </button>
                <p className="text-[11px] opacity-70">
                  Changes stay in your draft until you publish. Published versions can be rolled back from the Revisions tab.
                </p>
              </div>
            )}

            {activeTab === "revisions" && (
              <div className="space-y-2.5">
                {revisions.length === 0 ? (
                  <p className="rounded-xl border border-[var(--border-subtle)] p-3 opacity-75">
                    No prior published revisions yet. Publishing creates an automatic rollback snapshot.
                  </p>
                ) : (
                  revisions.map((rev) => (
                    <div
                      key={rev.version}
                      className="rounded-xl border border-[var(--border-subtle)] p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold">Revision v{rev.version}</span>
                        <span className="text-[10px] opacity-65">
                          {rev.savedAt ? new Date(rev.savedAt).toLocaleString() : ""}
                        </span>
                      </div>
                      <p className="text-[11px] opacity-75">
                        By {rev.savedBy}
                        {rev.note ? ` — ${rev.note}` : ""}
                      </p>
                      {canPublish && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void rollback(rev.version)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 px-2.5 py-1 text-[11px] font-semibold hover:bg-amber-400/15"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Rollback to v{rev.version}</span>
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === "permissions" && (
              <div className="space-y-3">
                {!canManagePerms ? (
                  <p className="rounded-xl border border-[var(--border-subtle)] p-3 opacity-80">
                    Only Founders can configure Page &amp; Content Editor permissions.
                  </p>
                ) : (
                  <>
                    <p className="text-[11px] opacity-75">
                      Configure what authorised Page &amp; Content Editors can modify. Authentication, security rules, roles, and canonical scripture always stay locked.
                    </p>
                    {(
                      [
                        {
                          key: "pageEditorCanPublish",
                          label: "Allow Page Editors to publish live",
                          desc: "When off, Page Editors can only save drafts for Founder review.",
                        },
                        {
                          key: "pageEditorCanEditNavigation",
                          label: "Allow Page Editors to edit navigation",
                          desc: "Header & Footer labels, ordering, and safe destinations.",
                        },
                        {
                          key: "pageEditorCanEditDesignTokens",
                          label: "Allow Page Editors to adjust visual tokens",
                          desc: "Magnetic cards, glass surface, shadows, radius, and spacing.",
                        },
                      ] as const
                    ).map(({ key, label, desc }) => (
                      <label
                        key={key}
                        className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border-subtle)] p-3 cursor-pointer"
                      >
                        <div>
                          <p className="font-semibold flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-gold" />
                            {label}
                          </p>
                          <p className="text-[11px] opacity-70 mt-0.5">{desc}</p>
                        </div>
                        <input
                          type="checkbox"
                          disabled={saving}
                          checked={published.editorPermissions[key]}
                          onChange={(e) =>
                            void updatePermissions({ [key]: e.target.checked })
                          }
                        />
                      </label>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>
        </aside>
      )}
    </>
  );
}


const COLOR_FIELDS: { key: "accent" | "background" | "surface" | "text"; label: string; cssVar: string }[] = [
  { key: "accent", label: "Accent (links, highlights, buttons)", cssVar: "--brand-gold" },
  { key: "background", label: "Page background", cssVar: "--bg-primary" },
  { key: "surface", label: "Card surface", cssVar: "--bg-surface" },
  { key: "text", label: "Text", cssVar: "--text-primary" },
];

function DesignColorControls({
  colors,
  onChange,
  disabled,
}: {
  colors: CmsColorOverrides;
  onChange: (next: CmsColorOverrides) => void;
  disabled: boolean;
}) {
  const themeValue = (cssVar: string) => {
    if (typeof document === "undefined") return "";
    const raw = getComputedStyle(document.documentElement).getPropertyValue(cssVar).trim();
    if (/^rgb\(/i.test(raw)) {
      const m = raw.match(/\d+/g);
      if (m && m.length >= 3) return normalizeHex("#" + m.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, "0")).join(""));
    }
    return normalizeHex(raw);
  };
  const resolved = {
    text: colors.text || themeValue("--text-primary"),
    background: colors.background || themeValue("--bg-primary"),
    accent: colors.accent || themeValue("--brand-gold"),
  };
  const warnings = contrastWarnings(resolved);
  return (
    <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] p-3">
      <div className="flex items-center justify-between">
        <p className="font-bold">Colours</p>
        <button
          type="button"
          disabled={disabled || Object.keys(colors).length === 0}
          onClick={() => onChange({})}
          className="text-[11px] underline disabled:opacity-40"
        >
          Use theme colours
        </button>
      </div>
      <p className="text-[11px] opacity-70">
        Leave a colour on &ldquo;theme&rdquo; to keep each theme&rsquo;s own palette. A custom colour applies to every theme.
      </p>
      {COLOR_FIELDS.map(({ key, label, cssVar }) => (
        <div key={key} className="flex items-center gap-2">
          <input
            type="color"
            aria-label={label}
            disabled={disabled}
            value={colors[key] || themeValue(cssVar) || "#888888"}
            onChange={(e) => onChange({ ...colors, [key]: e.target.value })}
            className="h-8 w-10 shrink-0 cursor-pointer rounded border border-[var(--border-subtle)] bg-transparent"
          />
          <span className="flex-1 text-[11px]">{label}</span>
          <button
            type="button"
            disabled={disabled || !colors[key]}
            onClick={() => {
              const next = { ...colors };
              delete next[key];
              onChange(next);
            }}
            className="text-[11px] underline disabled:opacity-40"
          >
            {colors[key] ? "Reset" : "theme"}
          </button>
        </div>
      ))}
      {warnings.map((w) => (
        <p key={w.id} role="alert" className="rounded-lg border border-amber-400/50 bg-amber-400/10 p-2 text-[11px]">
          {w.message}
        </p>
      ))}
    </div>
  );
}
