"use client";

import React from "react";
import { Pencil } from "lucide-react";
import { useVisualCms } from "@/components/cms/visual-cms-provider";

export type CmsPanelTarget = { mode: "content" | "design" | "management"; tab: "element" | "navigation" | "design" | "pages" };
export const CMS_OPEN_PANEL_EVENT = "cms:open-panel";

/**
 * A small "Edit …" pill that appears on an area (menu, footer, banner) while a Founder is editing,
 * and opens the matching panel. Visitors never see it.
 */
export function CmsEditPill({ label, target, className = "" }: { label: string; target: CmsPanelTarget; className?: string }) {
  const { editMode, canEdit } = useVisualCms();
  if (!editMode || !canEdit) return null;
  return (
    <button
      type="button"
      data-cms-edit-pill
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); window.dispatchEvent(new CustomEvent(CMS_OPEN_PANEL_EVENT, { detail: target })); }}
      className={`inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-black shadow-lg hover:bg-amber-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${className}`}
    >
      <Pencil className="h-3 w-3" /> {label}
    </button>
  );
}
