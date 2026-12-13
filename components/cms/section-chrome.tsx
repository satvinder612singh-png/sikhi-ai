"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, GripVertical, Lock, Plus, RotateCcw, SlidersHorizontal, Trash2, Undo2 } from "lucide-react";
import { useVisualCms } from "@/components/cms/visual-cms-provider";
import { SECTION_TEMPLATES } from "@/lib/cms-section-templates";

export type SectionAction = "hide" | "remove" | "move";

let draggingKey: string | null = null;

/** The sections that share this element's parent, in the order a visitor sees them. */
function visualSiblings(el: HTMLElement): HTMLElement[] {
  const parent = el.parentElement;
  if (!parent) return [el];
  return Array.from(parent.children)
    .filter((c): c is HTMLElement => c instanceof HTMLElement && c.hasAttribute("data-cms-section"))
    .map((e, i) => ({ e, i, o: Number(getComputedStyle(e).order) || 0 }))
    .sort((a, b) => a.o - b.o || a.i - b.i)
    .map((x) => x.e);
}
const keyOf = (el: HTMLElement) => el.getAttribute("data-cms-section") || "";

const btn = "inline-flex h-7 w-7 items-center justify-center rounded-md text-white/90 hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300 disabled:cursor-not-allowed";

/**
 * Wix-style editing frame around a section: hover to reveal its toolbar, drag the grip to reorder,
 * add a new section below, and see exactly why something is protected. Only rendered in edit mode.
 */
export function SectionFrame({
  sectionKey, label, children, className = "", style, order, hidden, removed, isCustom, protectedReason, locked = [],
}: {
  sectionKey: string; label: string; children: React.ReactNode; className?: string; style?: React.CSSProperties;
  order: number; hidden: boolean; removed: boolean; isCustom: boolean; protectedReason?: string; locked?: SectionAction[];
}) {
  const cms = useVisualCms();
  const ref = useRef<HTMLDivElement | null>(null);
  const [pinned, setPinned] = useState(false);
  const [panel, setPanel] = useState<null | "settings" | "add">(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [drop, setDrop] = useState<null | "before" | "after">(null);
  const cfg = cms.sections[sectionKey];
  const isLocked = (a: SectionAction) => locked.includes(a);

  // `order` only works inside a flex/grid parent. Make sure moving a section really moves it.
  useLayoutEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const d = getComputedStyle(parent).display;
    if (!/flex|grid/.test(d)) { parent.style.display = "flex"; parent.style.flexDirection = "column"; }
  }, []);

  useEffect(() => {
    if (!pinned) return;
    const off = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) { setPinned(false); setPanel(null); } };
    document.addEventListener("pointerdown", off);
    return () => document.removeEventListener("pointerdown", off);
  }, [pinned]);

  const siblingsKeys = useCallback(() => (ref.current ? visualSiblings(ref.current).map(keyOf) : [sectionKey]), [sectionKey]);

  const move = (delta: -1 | 1) => {
    if (isLocked("move")) return setNotice(protectedReason || "This section cannot be moved.");
    const keys = siblingsKeys(); const i = keys.indexOf(sectionKey); const j = i + delta;
    if (i < 0 || j < 0 || j >= keys.length) return setNotice(delta < 0 ? "Already the first section on this page." : "Already the last section on this page.");
    [keys[i], keys[j]] = [keys[j], keys[i]];
    cms.reorderSections(keys);
    requestAnimationFrame(() => ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  };

  const act = (a: SectionAction, run: () => void) => (isLocked(a) ? setNotice(protectedReason || "This section is protected.") : (setNotice(null), run()));

  const onDragOver = (e: React.DragEvent) => {
    if (!draggingKey || draggingKey === sectionKey) return;
    const dragged = ref.current?.parentElement?.querySelector(`[data-cms-section="${CSS.escape(draggingKey)}"]`);
    if (!dragged || dragged.parentElement !== ref.current?.parentElement) return; // only reorder among siblings
    e.preventDefault();
    const r = ref.current!.getBoundingClientRect();
    setDrop(e.clientY < r.top + r.height / 2 ? "before" : "after");
  };
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const from = draggingKey; const where = drop; draggingKey = null; setDrop(null);
    if (!from || !where || !ref.current || from === sectionKey) return;
    const keys = siblingsKeys().filter((k) => k !== from);
    const at = keys.indexOf(sectionKey);
    keys.splice(where === "before" ? at : at + 1, 0, from);
    cms.reorderSections(keys);
  };

  const show = pinned ? "flex" : "hidden group-hover/sec:flex group-focus-within/sec:flex";
  // While editing, every section has a faint outline and a visible "Edit section" tab, so the controls can be found
  // without knowing where to hover (and work on touch screens). Hover, keyboard focus or the tab show the toolbar.
  const frameCls = `group/sec relative ${hidden ? "" : "rounded-xl"} outline-offset-2 transition-[outline-color] ${pinned ? "outline outline-2 outline-amber-400" : "outline outline-1 outline-dashed outline-amber-400/40 hover:outline-2 hover:outline-amber-400/80"}`;

  return (
    <div
      ref={ref}
      data-cms-section={sectionKey}
      data-cms-frame="true"
      style={{ ...style, order }}
      className={`${frameCls} ${hidden ? "" : className}`}
      onPointerDownCapture={() => setPinned(true)}
      onDragOver={onDragOver}
      onDragLeave={() => setDrop(null)}
      onDrop={onDrop}
    >
      {drop && <div aria-hidden className={`pointer-events-none absolute left-0 right-0 z-40 h-1 rounded bg-amber-400 shadow ${drop === "before" ? "-top-1" : "-bottom-1"}`} />}

      {/* Always-visible tab: opens this section's controls */}
      {!pinned && (
        <button
          type="button"
          aria-label={`Edit section: ${label}`}
          onClick={() => setPinned(true)}
          className="absolute -top-3 right-3 z-30 inline-flex items-center gap-1 rounded-full border border-amber-400/70 bg-[#1c1a17] px-2 py-0.5 text-[11px] font-semibold text-amber-200 shadow focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300"
        >
          <SlidersHorizontal aria-hidden className="h-3 w-3" /> Edit section
        </button>
      )}

      {/* Toolbar */}
      <div role="toolbar" aria-label={`${label} section controls`} className={`absolute -top-8 left-3 z-40 ${show} max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-0.5 rounded-lg bg-[#1c1a17] p-0.5 text-xs text-white shadow-lg ring-1 ring-black/30`}>
        <button
          type="button"
          draggable={!isLocked("move")}
          aria-label={`Drag to move ${label}`}
          title={isLocked("move") ? protectedReason : "Drag to move this section (or use the arrows)"}
          onClick={() => isLocked("move") && setNotice(protectedReason || "This section cannot be moved.")}
          onDragStart={(e) => { draggingKey = sectionKey; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", sectionKey); }}
          onDragEnd={() => { draggingKey = null; setDrop(null); }}
          className={`${btn} ${isLocked("move") ? "opacity-40" : "cursor-grab active:cursor-grabbing"}`}
        ><GripVertical className="h-4 w-4" /></button>
        <span className="max-w-[16rem] truncate px-1.5 font-semibold">{label}{isCustom && " · added"}</span>
        <button type="button" aria-label="Move up" title="Move up" onClick={() => move(-1)} className={btn}><ArrowUp className="h-4 w-4" /></button>
        <button type="button" aria-label="Move down" title="Move down" onClick={() => move(1)} className={btn}><ArrowDown className="h-4 w-4" /></button>
        <button type="button" aria-label={hidden ? "Show section" : "Hide section"} title={hidden ? "Show on the live page" : "Hide from visitors (you can show it again)"} onClick={() => act("hide", () => cms.updateSection(sectionKey, { hidden: !hidden }))} className={`${btn} ${isLocked("hide") ? "opacity-40" : ""}`}>{hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}</button>
        <button type="button" aria-label="Duplicate section" title={isCustom ? "Duplicate this section" : "Built-in sections hold live features and cannot be duplicated"} onClick={() => isCustom ? cms.duplicateSection(sectionKey, siblingsKeys()) : setNotice("Built-in sections contain live features, so they can't be duplicated. Use “Add section” to build a new one, then duplicate that.")} className={`${btn} ${isCustom ? "" : "opacity-40"}`}><Copy className="h-4 w-4" /></button>
        <button type="button" aria-label="Section settings" title="Spacing and alignment" aria-expanded={panel === "settings"} onClick={() => setPanel(panel === "settings" ? null : "settings")} className={btn}><SlidersHorizontal className="h-4 w-4" /></button>
        <button type="button" aria-label={isCustom ? "Delete section" : "Remove section"} title={isCustom ? "Delete this added section" : "Remove from the page (restorable)"} onClick={() => act("remove", () => cms.removeSection(sectionKey))} className={`${btn} hover:!bg-rose-500/60 ${isLocked("remove") ? "opacity-40" : ""}`}><Trash2 className="h-4 w-4" /></button>
        {protectedReason && (
          <button type="button" aria-label="Why is this protected?" title={protectedReason} onClick={() => setNotice(protectedReason)} className={`${btn} text-amber-300`}><Lock className="h-4 w-4" /></button>
        )}
      </div>

      {notice && (
        <div role="status" className="absolute left-3 top-1 z-50 max-w-sm rounded-lg border border-amber-400/60 bg-[#1c1a17] p-3 text-xs leading-relaxed text-white shadow-xl">
          <span className="mr-1 inline-flex align-middle text-amber-300"><Lock className="h-3.5 w-3.5" /></span>{notice}
          <button type="button" onClick={() => setNotice(null)} className="ml-2 font-semibold underline">Got it</button>
        </div>
      )}

      {panel === "settings" && (
        <div className="absolute left-3 top-1 z-50 w-64 space-y-3 rounded-lg border border-white/15 bg-[#1c1a17] p-3 text-xs text-white shadow-xl">
          <fieldset>
            <legend className="mb-1 font-semibold">Spacing</legend>
            <div className="flex gap-1">{(["compact", "standard", "airy"] as const).map((v) => (
              <button key={v} type="button" aria-pressed={(cfg?.spacing || "standard") === v} onClick={() => cms.updateSection(sectionKey, { spacing: v })} className={`flex-1 rounded-md border px-2 py-1 capitalize ${(cfg?.spacing || "standard") === v ? "border-amber-400 bg-amber-400/20" : "border-white/20"}`}>{v}</button>
            ))}</div>
          </fieldset>
          <fieldset>
            <legend className="mb-1 font-semibold">Alignment</legend>
            <div className="flex gap-1">{(["left", "center", "right"] as const).map((v) => (
              <button key={v} type="button" aria-pressed={(cfg?.alignment || "left") === v} onClick={() => cms.updateSection(sectionKey, { alignment: v })} className={`flex-1 rounded-md border px-2 py-1 capitalize ${(cfg?.alignment || "left") === v ? "border-amber-400 bg-amber-400/20" : "border-white/20"}`}>{v}</button>
            ))}</div>
          </fieldset>
          {!isCustom && <button type="button" onClick={() => { cms.resetSection(sectionKey); setPanel(null); }} className="inline-flex items-center gap-1 font-semibold underline"><RotateCcw className="h-3.5 w-3.5" /> Reset this section to default</button>}
        </div>
      )}

      {hidden ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-rose-400/70 bg-rose-500/5 px-4 py-3 text-sm">
          <EyeOff className="h-4 w-4 shrink-0 text-rose-400" />
          <span className="font-semibold">{removed ? "Removed" : "Hidden"}: {label}</span>
          <span className="opacity-70">Visitors do not see this section.</span>
          <button type="button" onClick={() => cms.restoreSection(sectionKey)} className="ml-auto inline-flex items-center gap-1 rounded-full border border-current px-3 py-1 font-semibold"><Undo2 className="h-3.5 w-3.5" /> {removed ? "Restore" : "Show again"}</button>
        </div>
      ) : children}

      {/* Add section below */}
      <div className={`absolute -bottom-4 left-1/2 z-40 -translate-x-1/2 ${pinned ? "block" : "hidden group-hover/sec:block group-focus-within/sec:block"}`}>
        <button type="button" aria-expanded={panel === "add"} onClick={() => setPanel(panel === "add" ? null : "add")} className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-3 py-1 text-xs font-bold text-black shadow-lg hover:bg-amber-400"><Plus className="h-3.5 w-3.5" /> Add section</button>
        {panel === "add" && (
          <div role="menu" aria-label="Add a section" className="absolute left-1/2 top-8 z-50 w-72 -translate-x-1/2 rounded-xl border border-white/15 bg-[#1c1a17] p-2 text-white shadow-2xl">
            <p className="px-2 pb-1 pt-0.5 text-[11px] font-semibold uppercase tracking-wide opacity-70">Add after “{label}”</p>
            {SECTION_TEMPLATES.map((t) => (
              <button key={t.id} role="menuitem" type="button" onClick={() => {
                const key = cms.insertSectionAfter(sectionKey, t.id, siblingsKeys());
                setPanel(null);
                requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector(`[data-cms-section="${CSS.escape(key)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" })));
              }} className="block w-full rounded-lg px-2 py-1.5 text-left hover:bg-white/10">
                <span className="block text-sm font-semibold">{t.label}</span><span className="block text-xs opacity-70">{t.hint}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
