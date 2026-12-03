"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  AlignCenter,
  AlignLeft,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  BookOpen,
  Check,
  Compass,
  Eye,
  EyeOff,
  Flame,
  GripVertical,
  HeartHandshake,
  Landmark,
  Loader2,
  Music,
  Pencil,
  Plus,
  RotateCcw,
  Rows3,
  Scale,
  Shield,
  Sparkles,
  Sprout,
  Sun,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { ModalPortal } from "@/components/ui/modal-portal";
import { useVerifiedLiveEdit } from "@/components/inline-cms-editor";
import {
  ADD_ROW_EVENT,
  applyAddCardToRow,
  applyAddCustomCardBeside,
  applyAddCustomRow,
  applyCardOverride,
  applyDeleteCardFromRow,
  applyDeleteCustomCard,
  applyDeleteCustomRow,
  applyHideCard,
  applyNudgeCard,
  applyReorderCards,
  applyRestoreAllHiddenCards,
  applyRestoreHiddenCard,
  applyUpdateRowColumns,
  getColSpanClass,
  resolveOrderedGridItems,
  usePageLayout,
  type CardAccentStyle,
  type CardColumnSpan,
  type CardOverride,
  type CardTextAlign,
  type CustomLayoutCard,
  type CustomLayoutRow,
} from "@/lib/page-layout-store";

export const CARD_ICON_SYMBOLS = [
  "ੴ",
  "☬",
  "🪯",
  "🪷",
  "🪔",
  "📖",
  "⚔️",
  "🤝",
  "🌾",
  "🎵",
  "🌟",
  "🏛️",
] as const;

export const CARD_LUCIDE_ICONS = [
  { id: "lucide:sparkles", label: "Sparkles", Icon: Sparkles },
  { id: "lucide:book-open", label: "Book", Icon: BookOpen },
  { id: "lucide:heart-handshake", label: "Seva", Icon: HeartHandshake },
  { id: "lucide:flame", label: "Flame", Icon: Flame },
  { id: "lucide:compass", label: "Compass", Icon: Compass },
  { id: "lucide:shield", label: "Shield", Icon: Shield },
  { id: "lucide:sun", label: "Light", Icon: Sun },
  { id: "lucide:scale", label: "Justice", Icon: Scale },
  { id: "lucide:music", label: "Kirtan", Icon: Music },
  { id: "lucide:award", label: "Honor", Icon: Award },
  { id: "lucide:landmark", label: "Takht", Icon: Landmark },
  { id: "lucide:sprout", label: "Growth", Icon: Sprout },
] as const;

export function EditableCardIcon({
  icon,
  iconUrl,
  fallback,
  size = 38,
}: {
  icon?: string;
  iconUrl?: string;
  fallback?: React.ReactNode;
  size?: number;
}) {
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    setImgErr(false);
  }, [iconUrl]);

  if (iconUrl && iconUrl.trim() && !imgErr) {
    return (
      <span
        style={{ width: size, height: size, borderColor: "var(--card-border)" }}
        className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-black/15"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={iconUrl.trim()}
          alt=""
          onError={() => setImgErr(true)}
          className="h-full w-full object-cover"
        />
      </span>
    );
  }

  if (icon && icon.startsWith("lucide:")) {
    const matched = CARD_LUCIDE_ICONS.find((entry) => entry.id === icon);
    if (matched) {
      const IconComp = matched.Icon;
      return (
        <span
          style={{
            width: size,
            height: size,
            borderColor: "rgba(197, 155, 39, 0.45)",
            backgroundColor: "rgba(197, 155, 39, 0.14)",
          }}
          className="inline-flex shrink-0 items-center justify-center rounded-xl border text-[#C59B27]"
        >
          <IconComp style={{ width: Math.round(size * 0.54), height: Math.round(size * 0.54) }} />
        </span>
      );
    }
  }

  if (icon && icon.trim()) {
    return (
      <span
        style={{
          width: size,
          height: size,
          borderColor: "rgba(197, 155, 39, 0.45)",
          backgroundColor: "rgba(197, 155, 39, 0.14)",
          fontSize: Math.round(size * 0.52),
        }}
        className="inline-flex shrink-0 items-center justify-center rounded-xl border font-gurmukhi leading-none text-[#C59B27]"
      >
        {icon.trim()}
      </span>
    );
  }

  return <>{fallback ?? null}</>;
}

export interface CardTextDefaults {
  title: string;
  subtitle?: string;
  body?: string;
  gurmukhi?: string;
  translation?: string;
  icon?: string;
  iconUrl?: string;
  enableIconPicker?: boolean;
}

const ACCENT_SURFACE: Record<
  CardAccentStyle,
  { border: string; badgeBg: string; badgeText: string }
> = {
  default: {
    border: "var(--card-border)",
    badgeBg: "var(--bg-tertiary)",
    badgeText: "var(--accent-text)",
  },
  gold: {
    border: "rgba(217, 159, 44, 0.55)",
    badgeBg: "rgba(197, 155, 39, 0.16)",
    badgeText: "#E5C158",
  },
  indigo: {
    border: "rgba(129, 140, 248, 0.45)",
    badgeBg: "rgba(99, 102, 241, 0.16)",
    badgeText: "#A5B4FC",
  },
  emerald: {
    border: "rgba(52, 211, 153, 0.45)",
    badgeBg: "rgba(16, 185, 129, 0.16)",
    badgeText: "#34D399",
  },
  crimson: {
    border: "rgba(251, 113, 133, 0.45)",
    badgeBg: "rgba(244, 63, 94, 0.16)",
    badgeText: "#FB7185",
  },
};

function CustomCardImage({
  src,
  title,
  accent,
}: {
  src?: string;
  title: string;
  accent: CardAccentStyle;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    if (!src) return null;
    return (
      <div
        className="w-full aspect-[16/9] flex flex-col items-center justify-center gap-1.5 px-4 text-center border-b"
        style={{
          background:
            accent === "indigo"
              ? "radial-gradient(circle at 50% 35%, rgba(99,102,241,0.28), rgba(15,21,38,0.92) 80%)"
              : "radial-gradient(circle at 50% 35%, rgba(197,155,39,0.26), rgba(16,18,24,0.92) 80%)",
          borderColor: "var(--card-border)",
        }}
      >
        <span lang="pa" className="font-gurmukhi text-2xl text-[#E5C158]">
          ੴ
        </span>
        <span className="font-serif text-sm font-bold text-[#FAF6EE] line-clamp-2">
          {title}
        </span>
      </div>
    );
  }

  return (
    <div
      className="w-full aspect-[16/9] overflow-hidden border-b"
      style={{
        backgroundColor: "var(--bg-tertiary)",
        borderColor: "var(--card-border)",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={title}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}

export function CustomCardTile({
  card,
  override,
  textAlign,
}: {
  card: CustomLayoutCard;
  override?: CardOverride;
  textAlign: CardTextAlign;
}) {
  const accent = card.accent || "default";
  const palette = ACCENT_SURFACE[accent] || ACCENT_SURFACE.default;
  const displayTitle = override?.title ?? card.title;
  const displaySubtitle = override?.subtitle ?? card.subtitle;
  const displayBody = override?.body ?? card.body;

  return (
    <article
      style={{
        borderColor: palette.border,
      }}
      className={`theme-card theme-card-hover h-full min-w-0 max-w-full rounded-2xl border overflow-hidden flex flex-col justify-between ${
        textAlign === "center" ? "text-center items-center" : "text-left"
      }`}
    >
      <div className="w-full">
        <CustomCardImage src={card.imageUrl} title={displayTitle} accent={accent} />
        <div className="p-5 sm:p-6 space-y-2.5">
          {displaySubtitle && (
            <span
              style={{
                backgroundColor: palette.badgeBg,
                color: palette.badgeText,
                borderColor: palette.border,
              }}
              className="inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider"
            >
              {displaySubtitle}
            </span>
          )}
          <h3 className="font-serif text-xl sm:text-2xl font-bold leading-snug text-[var(--theme-text-primary)]">
            {displayTitle}
          </h3>
          {displayBody && (
            <p className="text-sm leading-relaxed text-[var(--theme-text-muted)] whitespace-pre-line">
              {displayBody}
            </p>
          )}
        </div>
      </div>

      {card.ctaHref && card.ctaLabel && (
        <div
          className={`w-full px-5 sm:px-6 pb-5 pt-2 ${
            textAlign === "center" ? "flex justify-center" : ""
          }`}
        >
          {/^https?:\/\//i.test(card.ctaHref) ? (
            <a
              href={card.ctaHref}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "#14120F" }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C59B27] to-[#D97706] px-4 py-2 text-xs font-semibold shadow-sm hover:brightness-105 transition"
            >
              {card.ctaLabel} →
            </a>
          ) : (
            <Link
              href={card.ctaHref}
              style={{ color: "#14120F" }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C59B27] to-[#D97706] px-4 py-2 text-xs font-semibold shadow-sm hover:brightness-105 transition"
            >
              {card.ctaLabel} →
            </Link>
          )}
        </div>
      )}
    </article>
  );
}

export interface EditableCardWrapperProps {
  cardId: string;
  editActive: boolean;
  isCustom?: boolean;
  isHidden?: boolean;
  index: number;
  totalCount: number;
  colSpan?: CardColumnSpan;
  textAlign?: CardTextAlign;
  defaults: CardTextDefaults;
  override?: CardOverride;
  onSaveText: (patch: {
    title: string;
    subtitle?: string;
    body?: string;
    gurmukhi?: string;
    translation?: string;
    icon?: string;
    iconUrl?: string;
  }) => void;
  onNudge: (delta: -1 | 1) => void;
  onChangeColSpan: (span: CardColumnSpan) => void;
  onChangeTextAlign: (align: CardTextAlign) => void;
  onAddBeside: () => void;
  onToggleHide: () => void;
  onDelete: () => void;
  children: React.ReactNode;
}

export function EditableCardWrapper(props: EditableCardWrapperProps) {
  if (!props.editActive) {
    const spanCls = getColSpanClass(props.colSpan ?? 1);
    const alignCls =
      props.textAlign === "center" ? "text-center [&_*]:text-center" : "";
    return (
      <div className={`min-w-0 max-w-full h-full ${spanCls} ${alignCls}`}>
        {props.children}
      </div>
    );
  }
  return <SortableEditableCardWrapper {...props} />;
}

function SortableEditableCardWrapper({
  cardId,
  editActive,
  isCustom = false,
  isHidden = false,
  index,
  totalCount,
  colSpan = 1,
  textAlign = "left",
  defaults,
  override,
  onSaveText,
  onNudge,
  onChangeColSpan,
  onChangeTextAlign,
  onAddBeside,
  onToggleHide,
  onDelete,
  children,
}: EditableCardWrapperProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: cardId, disabled: !editActive });

  const [isEditingText, setIsEditingText] = useState(false);
  const [draftTitle, setDraftTitle] = useState(override?.title ?? defaults.title);
  const [draftSubtitle, setDraftSubtitle] = useState(
    override?.subtitle ?? defaults.subtitle ?? ""
  );
  const [draftBody, setDraftBody] = useState(override?.body ?? defaults.body ?? "");
  const [draftGurmukhi, setDraftGurmukhi] = useState(
    override?.gurmukhi ?? defaults.gurmukhi ?? ""
  );
  const [draftTranslation, setDraftTranslation] = useState(
    override?.translation ?? defaults.translation ?? ""
  );
  const [draftIcon, setDraftIcon] = useState(override?.icon ?? defaults.icon ?? "");
  const [draftIconUrl, setDraftIconUrl] = useState(
    override?.iconUrl ?? defaults.iconUrl ?? ""
  );
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [iconUploadError, setIconUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isEditingText) {
      setDraftTitle(override?.title ?? defaults.title);
      setDraftSubtitle(override?.subtitle ?? defaults.subtitle ?? "");
      setDraftBody(override?.body ?? defaults.body ?? "");
      setDraftGurmukhi(override?.gurmukhi ?? defaults.gurmukhi ?? "");
      setDraftTranslation(override?.translation ?? defaults.translation ?? "");
      setDraftIcon(override?.icon ?? defaults.icon ?? "");
      setDraftIconUrl(override?.iconUrl ?? defaults.iconUrl ?? "");
      setIconUploadError(null);
    }
  }, [
    isEditingText,
    override?.title,
    override?.subtitle,
    override?.body,
    override?.gurmukhi,
    override?.translation,
    override?.icon,
    override?.iconUrl,
    defaults.title,
    defaults.subtitle,
    defaults.body,
    defaults.gurmukhi,
    defaults.translation,
    defaults.icon,
    defaults.iconUrl,
  ]);

  const showIconPicker = Boolean(
    defaults.enableIconPicker ||
      defaults.icon !== undefined ||
      defaults.iconUrl !== undefined ||
      override?.icon ||
      override?.iconUrl
  );

  const handleUploadCardIcon = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setIconUploadError("Logo image must be 5 MB or smaller.");
      return;
    }
    const auth = getFirebaseAuth();
    const fbUser = auth?.currentUser;
    if (!fbUser) {
      setIconUploadError("Sign in to upload a custom logo.");
      return;
    }
    setUploadingIcon(true);
    setIconUploadError(null);
    try {
      const token = await fbUser.getIdToken();
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "card-icons");
      fd.append("recordId", cardId);
      const res = await fetch("/api/upload-image", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        url?: string;
        error?: string;
      } | null;
      if (!res.ok || !json?.ok || !json.url) {
        throw new Error(json?.error || "Logo upload failed.");
      }
      setDraftIconUrl(json.url);
    } catch (err) {
      setIconUploadError(
        err instanceof Error ? err.message : "Could not upload logo."
      );
    } finally {
      setUploadingIcon(false);
    }
  };

  const spanCls = getColSpanClass(colSpan);
  const alignCls = textAlign === "center" ? "text-center [&_*]:text-center" : "";

  const sortableStyle: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition: isDragging ? undefined : transition,
    zIndex: isDragging ? 45 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={sortableStyle}
      className={`group/edit relative min-w-0 max-w-full h-full rounded-2xl ${spanCls} ${alignCls} ${
        isDragging ? "opacity-85 scale-[1.01]" : ""
      } ${isHidden ? "opacity-50 ring-2 ring-amber-400/75" : "ring-1 ring-[#C59B27]/65"}`}
    >
      {/* Floating Card Action Toolbar */}
      <div
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className="mb-2 flex flex-wrap items-center justify-between gap-1 rounded-xl border border-amber-400/50 bg-[#090D16]/95 px-2 py-1.5 text-[11px] text-[#F8FAFC] shadow-lg backdrop-blur-md"
      >
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label="Drag to reorder card"
            title="Drag to reorder"
            className="inline-flex h-6 w-6 cursor-grab active:cursor-grabbing items-center justify-center rounded-md border border-white/15 bg-white/5 text-amber-300 hover:border-amber-400"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={index === 0}
            onClick={() => onNudge(-1)}
            title="Move Left / Up"
            aria-label="Move card earlier"
            className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/15 bg-white/5 hover:border-amber-400 disabled:opacity-30"
          >
            <ArrowLeft className="h-3 w-3 hidden sm:inline" />
            <ArrowUp className="h-3 w-3 sm:hidden" />
          </button>
          <button
            type="button"
            disabled={index >= totalCount - 1}
            onClick={() => onNudge(1)}
            title="Move Right / Down"
            aria-label="Move card later"
            className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/15 bg-white/5 hover:border-amber-400 disabled:opacity-30"
          >
            <ArrowRight className="h-3 w-3 hidden sm:inline" />
            <ArrowDown className="h-3 w-3 sm:hidden" />
          </button>

          <button
            type="button"
            onClick={() => setIsEditingText((v) => !v)}
            title="Inline edit title, subtitle & body"
            className={`inline-flex h-6 items-center gap-1 rounded-md border px-2 font-bold transition ${
              isEditingText
                ? "border-amber-400 bg-amber-400 text-[#14120F]"
                : "border-white/15 bg-white/5 text-amber-200 hover:border-amber-400"
            }`}
          >
            <Pencil className="h-3 w-3" />
            <span>Edit</span>
          </button>

          {/* Column Span Selector */}
          <div className="inline-flex items-center rounded-md border border-white/15 bg-white/5 p-0.5">
            {(
              [
                { val: 1, label: "1-Col" },
                { val: 2, label: "2-Col" },
                { val: "full", label: "Full" },
              ] as const
            ).map((opt) => (
              <button
                key={String(opt.val)}
                type="button"
                onClick={() => onChangeColSpan(opt.val)}
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold transition ${
                  colSpan === opt.val
                    ? "bg-amber-400 text-[#14120F]"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Text Alignment Toggle */}
          <div className="inline-flex items-center rounded-md border border-white/15 bg-white/5 p-0.5">
            <button
              type="button"
              onClick={() => onChangeTextAlign("left")}
              title="Align text Left"
              aria-label="Align Left"
              className={`rounded p-1 transition ${
                textAlign === "left"
                  ? "bg-amber-400 text-[#14120F]"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <AlignLeft className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onChangeTextAlign("center")}
              title="Align text Center"
              aria-label="Align Center"
              className={`rounded p-1 transition ${
                textAlign === "center"
                  ? "bg-amber-400 text-[#14120F]"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <AlignCenter className="h-3 w-3" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onAddBeside}
            title="Insert new card next to this one"
            className="inline-flex h-6 items-center gap-1 rounded-md border border-emerald-400/50 bg-emerald-500/20 px-2 font-bold text-emerald-200 hover:bg-emerald-500/35"
          >
            <Plus className="h-3 w-3" />
            <span>Card</span>
          </button>

          <button
            type="button"
            onClick={onToggleHide}
            title={isHidden ? "Unhide card" : "Hide card from visitors"}
            aria-label={isHidden ? "Unhide card" : "Hide card"}
            className="inline-flex h-6 items-center gap-1 rounded-md border border-white/15 bg-white/5 px-1.5 font-semibold text-slate-200 hover:border-amber-400"
          >
            {isHidden ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
          </button>

          <button
            type="button"
            onClick={onDelete}
            title={isCustom ? "Delete custom card permanently" : "Hide card"}
            aria-label={isCustom ? "Delete card" : "Hide card"}
            className="inline-flex h-6 items-center justify-center rounded-md border border-red-400/45 bg-red-500/15 px-1.5 text-red-300 hover:bg-red-500/30"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Inline Text Editor Drawer */}
      {isEditingText && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mb-2.5 rounded-xl border border-amber-400/60 bg-[#0B101B]/95 p-3 space-y-2.5 text-left text-xs text-slate-100 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
              Inline Edit Card Copy
            </span>
            <button
              type="button"
              onClick={() => setIsEditingText(false)}
              className="text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-slate-300 mb-0.5">
              Title
            </label>
            <input
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              className="w-full rounded-lg border border-white/20 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
            />
          </div>
          {(defaults.subtitle !== undefined || draftSubtitle) && (
            <div>
              <label className="block text-[10px] font-semibold text-slate-300 mb-0.5">
                Subtitle / Badge
              </label>
              <input
                type="text"
                value={draftSubtitle}
                onChange={(e) => setDraftSubtitle(e.target.value)}
                className="w-full rounded-lg border border-white/20 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
              />
            </div>
          )}
          {(defaults.gurmukhi !== undefined || draftGurmukhi) && (
            <div>
              <label className="block text-[10px] font-semibold text-slate-300 mb-0.5">
                Gurmukhi Quote / Label
              </label>
              <input
                type="text"
                lang="pa"
                value={draftGurmukhi}
                onChange={(e) => setDraftGurmukhi(e.target.value)}
                className="w-full rounded-lg border border-white/20 bg-slate-900 px-2.5 py-1.5 font-gurmukhi text-xs text-white"
              />
            </div>
          )}
          {(defaults.translation !== undefined || draftTranslation) && (
            <div>
              <label className="block text-[10px] font-semibold text-slate-300 mb-0.5">
                Translation / Quote Meaning
              </label>
              <input
                type="text"
                value={draftTranslation}
                onChange={(e) => setDraftTranslation(e.target.value)}
                className="w-full rounded-lg border border-white/20 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
              />
            </div>
          )}
          <div>
            <label className="block text-[10px] font-semibold text-slate-300 mb-0.5">
              Body / Summary
            </label>
            <textarea
              rows={3}
              value={draftBody}
              onChange={(e) => setDraftBody(e.target.value)}
              className="w-full rounded-lg border border-white/20 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
            />
          </div>

          {showIconPicker && (
            <div className="space-y-2 rounded-xl border border-amber-400/35 bg-slate-900/90 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  Icon / Logo Picker
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDraftIcon(defaults.icon ?? "");
                    setDraftIconUrl("");
                  }}
                  className="text-[10px] font-semibold text-slate-300 hover:text-amber-300"
                >
                  Reset Default
                </button>
              </div>

              <div className="grid grid-cols-6 gap-1">
                {CARD_ICON_SYMBOLS.map((sym) => {
                  const active = !draftIconUrl && draftIcon === sym;
                  return (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => {
                        setDraftIcon(sym);
                        setDraftIconUrl("");
                      }}
                      className={`h-8 rounded-lg border font-gurmukhi text-base flex items-center justify-center transition ${
                        active
                          ? "border-amber-400 bg-amber-400/20 text-amber-200"
                          : "border-white/10 bg-white/5 text-white hover:border-amber-400/60"
                      }`}
                    >
                      {sym}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-6 gap-1">
                {CARD_LUCIDE_ICONS.map(({ id, label, Icon }) => {
                  const active = !draftIconUrl && draftIcon === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      title={label}
                      aria-label={label}
                      onClick={() => {
                        setDraftIcon(id);
                        setDraftIconUrl("");
                      }}
                      className={`h-8 rounded-lg border flex items-center justify-center transition ${
                        active
                          ? "border-amber-400 bg-amber-400/20 text-amber-300"
                          : "border-white/10 bg-white/5 text-slate-200 hover:border-amber-400/60"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="url"
                  value={draftIconUrl}
                  onChange={(e) => setDraftIconUrl(e.target.value)}
                  placeholder="Custom logo image URL (https://...)"
                  className="flex-1 min-w-[140px] rounded-lg border border-white/20 bg-slate-950 px-2.5 py-1 text-[11px] text-white"
                />
                <label className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-amber-400/45 bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-400/25">
                  {uploadingIcon ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Upload className="h-3 w-3" />
                  )}
                  <span>{uploadingIcon ? "Uploading…" : "Upload"}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    disabled={uploadingIcon}
                    onChange={(e) => void handleUploadCardIcon(e)}
                    className="hidden"
                  />
                </label>
              </div>
              {iconUploadError && (
                <p className="text-[10px] font-semibold text-red-400">
                  {iconUploadError}
                </p>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsEditingText(false)}
              className="rounded-lg border border-white/20 px-3 py-1 text-xs font-semibold text-slate-300 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                const patch: {
                  title: string;
                  subtitle?: string;
                  body?: string;
                  gurmukhi?: string;
                  translation?: string;
                  icon?: string;
                  iconUrl?: string;
                } = {
                  title: draftTitle.trim() || defaults.title,
                  subtitle: draftSubtitle.trim(),
                  body: draftBody.trim(),
                };
                if (defaults.gurmukhi !== undefined || draftGurmukhi.trim()) {
                  patch.gurmukhi = draftGurmukhi.trim();
                }
                if (
                  defaults.translation !== undefined ||
                  draftTranslation.trim()
                ) {
                  patch.translation = draftTranslation.trim();
                }
                if (showIconPicker) {
                  patch.icon = draftIcon.trim();
                  patch.iconUrl = draftIconUrl.trim();
                }
                onSaveText(patch);
                setIsEditingText(false);
              }}
              style={{ color: "#14120F" }}
              className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-[#C59B27] to-[#D97706] px-3 py-1 text-xs font-semibold"
            >
              <Check className="h-3.5 w-3.5" />
              Save Live
            </button>
          </div>
        </div>
      )}

      {children}
    </div>
  );
}

function getRowGridClass(columns: 1 | 2 | 3 | 4): string {
  if (columns === 1) return "grid grid-cols-1 gap-4";
  if (columns === 2) return "grid grid-cols-1 md:grid-cols-2 gap-4";
  if (columns === 4) return "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4";
  return "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4";
}

export function EditableCardGrid<T>({
  pageSlug,
  items,
  getId,
  getDefaults,
  renderItem,
  defaultGridClassName = "grid grid-cols-1 md:grid-cols-2 gap-4",
  showToolbar = true,
  showCustomRows = true,
  includeCustomInMainGrid = true,
}: {
  pageSlug: string;
  items: T[];
  getId: (item: T) => string;
  getDefaults: (item: T) => CardTextDefaults;
  renderItem: (
    item: T,
    override: CardOverride,
    textAlign: CardTextAlign
  ) => React.ReactNode;
  defaultGridClassName?: string;
  showToolbar?: boolean;
  showCustomRows?: boolean;
  includeCustomInMainGrid?: boolean;
}) {
  const dndId = useId();
  const editActive = useVerifiedLiveEdit();
  const {
    layout,
    hasDraft,
    publishState,
    saving,
    saveError,
    canUndo,
    canRedo,
    mutateLayout,
    publishDraft,
    discardDraft,
    undoLayout,
    redoLayout,
  } = usePageLayout(pageSlug);

  const [addCardTarget, setAddCardTarget] = useState<{
    mode: "beside" | "row";
    afterCardId?: string | null;
    rowId?: string;
  } | null>(null);
  const [newCardTitle, setNewCardTitle] = useState("");
  const [newCardSubtitle, setNewCardSubtitle] = useState("");
  const [newCardBody, setNewCardBody] = useState("");
  const [newCardImageUrl, setNewCardImageUrl] = useState("");
  const [newCardCtaLabel, setNewCardCtaLabel] = useState("");
  const [newCardCtaHref, setNewCardCtaHref] = useState("");
  const [newCardAccent, setNewCardAccent] = useState<CardAccentStyle>("gold");

  const [isAddRowOpen, setIsAddRowOpen] = useState(false);
  const [newRowTitle, setNewRowTitle] = useState("");
  const [newRowCols, setNewRowCols] = useState<1 | 2 | 3 | 4>(3);

  useEffect(() => {
    if (!showCustomRows) return;
    const onOpenRow = (e: Event) => {
      const detail = (e as CustomEvent<{ pageSlug?: string }>).detail;
      if (!detail?.pageSlug || detail.pageSlug === pageSlug) {
        setIsAddRowOpen(true);
      }
    };
    window.addEventListener(ADD_ROW_EVENT, onOpenRow);
    return () => window.removeEventListener(ADD_ROW_EVENT, onOpenRow);
  }, [pageSlug, showCustomRows]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const getIdRef = useRef(getId);
  getIdRef.current = getId;

  const orderedEntries = useMemo(() => {
    const all = resolveOrderedGridItems(
      items,
      (item) => getIdRef.current(item),
      layout,
      editActive
    );
    return includeCustomInMainGrid
      ? all
      : all.filter((e) => e.kind === "builtin");
  }, [items, layout, editActive, includeCustomInMainGrid]);

  const entryIds = useMemo(
    () => orderedEntries.map((e) => e.id),
    [orderedEntries]
  );

  const hiddenEntries = useMemo(() => {
    return Object.entries(layout.cardOverrides)
      .filter(([, ov]) => ov?.hidden === true)
      .map(([id, ov]) => ({ id, title: ov.title || id }));
  }, [layout.cardOverrides]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = entryIds.indexOf(String(active.id));
    const newIdx = entryIds.indexOf(String(over.id));
    if (oldIdx < 0 || newIdx < 0) return;
    const reorderedVisible = arrayMove(entryIds, oldIdx, newIdx);
    const tail = layout.cardOrder.filter((id) => !reorderedVisible.includes(id));
    void mutateLayout((curr) =>
      applyReorderCards(curr, [...reorderedVisible, ...tail])
    );
  };

  const resetAddCardForm = () => {
    setNewCardTitle("");
    setNewCardSubtitle("");
    setNewCardBody("");
    setNewCardImageUrl("");
    setNewCardCtaLabel("");
    setNewCardCtaHref("");
    setNewCardAccent("gold");
    setAddCardTarget(null);
  };

  const handleSubmitNewCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addCardTarget || !newCardTitle.trim()) return;
    const payload = {
      title: newCardTitle.trim(),
      subtitle: newCardSubtitle.trim() || undefined,
      body: newCardBody.trim(),
      imageUrl: newCardImageUrl.trim() || undefined,
      ctaLabel: newCardCtaLabel.trim() || undefined,
      ctaHref: newCardCtaHref.trim() || undefined,
      accent: newCardAccent,
      colSpan: 1 as CardColumnSpan,
      textAlign: "left" as CardTextAlign,
    };

    if (addCardTarget.mode === "beside") {
      void mutateLayout((curr) =>
        applyAddCustomCardBeside(
          curr,
          entryIds,
          addCardTarget.afterCardId ?? null,
          payload
        )
      );
    } else if (addCardTarget.mode === "row" && addCardTarget.rowId) {
      const targetRowId = addCardTarget.rowId;
      void mutateLayout((curr) =>
        applyAddCardToRow(curr, targetRowId, payload)
      );
    }
    resetAddCardForm();
  };

  const handleCreateRow = (e: React.FormEvent) => {
    e.preventDefault();
    void mutateLayout((curr) =>
      applyAddCustomRow(curr, { title: newRowTitle.trim(), columns: newRowCols })
    );
    setNewRowTitle("");
    setNewRowCols(3);
    setIsAddRowOpen(false);
  };

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      {editActive && showToolbar && (
        <div className="rounded-2xl border border-amber-400/50 bg-[#090D16]/90 px-4 py-2.5 text-xs text-slate-100 flex flex-wrap items-center justify-between gap-2 shadow-md">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-amber-300">
              <Pencil className="h-3.5 w-3.5" />
              Visual Layout Editor Active ({pageSlug})
            </span>
            {publishState === "saving" || saving ? (
              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                Saving…
              </span>
            ) : publishState === "failed" || saveError ? (
              <span className="rounded-full bg-red-500/20 px-2 py-0.5 text-[11px] font-semibold text-red-200">
                Save Failed: {saveError || "Check permissions"}
              </span>
            ) : hasDraft ? (
              <span className="rounded-full bg-amber-400/25 border border-amber-400/60 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-200">
                Draft (Unsaved — Visitors See Published)
              </span>
            ) : (
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-200">
                Published (v{layout.version ?? 0})
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(canUndo || canRedo) && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={!canUndo || saving}
                  onClick={() => void undoLayout()}
                  style={{ color: "#F8FAFC" }}
                  className="rounded-lg border border-white/25 bg-white/10 px-2 py-1 text-[11px] font-bold disabled:opacity-35"
                >
                  ↶ Undo
                </button>
                <button
                  type="button"
                  disabled={!canRedo || saving}
                  onClick={() => void redoLayout()}
                  style={{ color: "#F8FAFC" }}
                  className="rounded-lg border border-white/25 bg-white/10 px-2 py-1 text-[11px] font-bold disabled:opacity-35"
                >
                  ↷ Redo
                </button>
              </div>
            )}
            {hasDraft && (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => discardDraft()}
                  style={{ color: "#F8FAFC" }}
                  className="rounded-lg border border-white/30 bg-white/10 px-2.5 py-1 text-[11px] font-bold hover:bg-white/20 disabled:opacity-40"
                >
                  Discard Draft
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void publishDraft()}
                  style={{ color: "#090d16" }}
                  className="rounded-lg bg-emerald-400 px-3 py-1 text-[11px] font-extrabold shadow-sm hover:brightness-105 disabled:opacity-40"
                >
                  {saving ? "Publishing…" : "Publish Draft"}
                </button>
              </>
            )}
            {hiddenEntries.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  void mutateLayout((curr) => applyRestoreAllHiddenCards(curr))
                }
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400/45 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
              >
                <RotateCcw className="h-3 w-3" />
                Restore {hiddenEntries.length} Hidden
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                setAddCardTarget({
                  mode: "beside",
                  afterCardId: entryIds[entryIds.length - 1] ?? null,
                })
              }
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/45 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/35"
            >
              <Plus className="h-3 w-3" />
              Add Card
            </button>
            {showCustomRows && (
              <button
                type="button"
                onClick={() => setIsAddRowOpen(true)}
                style={{ color: "#14120F" }}
                className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-[#C59B27] to-[#D97706] px-2.5 py-1 text-[11px] font-semibold shadow-sm hover:brightness-105"
              >
                <Rows3 className="h-3 w-3" />
                + Add Row
              </button>
            )}
          </div>
        </div>
      )}

      {orderedEntries.length > 0 &&
        (() => {
          const gridContent = (
            <div className={`${defaultGridClassName} min-w-0 max-w-full`}>
              {orderedEntries.map((entry, idx) => {
                if (entry.kind === "custom") {
                  const ov = entry.override;
                  const span = ov.colSpan ?? entry.card.colSpan ?? 1;
                  const align = ov.textAlign ?? entry.card.textAlign ?? "left";
                  return (
                    <EditableCardWrapper
                      key={entry.id}
                      cardId={entry.id}
                      editActive={editActive}
                      isCustom={true}
                      isHidden={Boolean(ov.hidden)}
                      index={idx}
                      totalCount={orderedEntries.length}
                      colSpan={span}
                      textAlign={align}
                      defaults={{
                        title: entry.card.title,
                        subtitle: entry.card.subtitle,
                        body: entry.card.body,
                      }}
                      override={ov}
                      onSaveText={(patch) =>
                        void mutateLayout((curr) =>
                          applyCardOverride(curr, entry.id, patch)
                        )
                      }
                      onNudge={(delta) =>
                        void mutateLayout((curr) =>
                          applyNudgeCard(curr, entryIds, entry.id, delta)
                        )
                      }
                      onChangeColSpan={(nextSpan) =>
                        void mutateLayout((curr) =>
                          applyCardOverride(curr, entry.id, { colSpan: nextSpan })
                        )
                      }
                      onChangeTextAlign={(nextAlign) =>
                        void mutateLayout((curr) =>
                          applyCardOverride(curr, entry.id, { textAlign: nextAlign })
                        )
                      }
                      onAddBeside={() =>
                        setAddCardTarget({ mode: "beside", afterCardId: entry.id })
                      }
                      onToggleHide={() =>
                        void mutateLayout((curr) =>
                          ov.hidden
                            ? applyRestoreHiddenCard(curr, entry.id)
                            : applyHideCard(curr, entry.id, true)
                        )
                      }
                      onDelete={() =>
                        void mutateLayout((curr) =>
                          applyDeleteCustomCard(curr, entry.id)
                        )
                      }
                    >
                      <CustomCardTile
                        card={entry.card}
                        override={ov}
                        textAlign={align}
                      />
                    </EditableCardWrapper>
                  );
                }

                const ov = entry.override;
                const defaults = getDefaults(entry.item);
                const span = ov.colSpan ?? 1;
                const align = ov.textAlign ?? "left";

                return (
                  <EditableCardWrapper
                    key={entry.id}
                    cardId={entry.id}
                    editActive={editActive}
                    isCustom={false}
                    isHidden={Boolean(ov.hidden)}
                    index={idx}
                    totalCount={orderedEntries.length}
                    colSpan={span}
                    textAlign={align}
                    defaults={defaults}
                    override={ov}
                    onSaveText={(patch) =>
                      void mutateLayout((curr) =>
                        applyCardOverride(curr, entry.id, patch)
                      )
                    }
                    onNudge={(delta) =>
                      void mutateLayout((curr) =>
                        applyNudgeCard(curr, entryIds, entry.id, delta)
                      )
                    }
                    onChangeColSpan={(nextSpan) =>
                      void mutateLayout((curr) =>
                        applyCardOverride(curr, entry.id, { colSpan: nextSpan })
                      )
                    }
                    onChangeTextAlign={(nextAlign) =>
                      void mutateLayout((curr) =>
                        applyCardOverride(curr, entry.id, { textAlign: nextAlign })
                      )
                    }
                    onAddBeside={() =>
                      setAddCardTarget({ mode: "beside", afterCardId: entry.id })
                    }
                    onToggleHide={() =>
                      void mutateLayout((curr) =>
                        ov.hidden
                          ? applyRestoreHiddenCard(curr, entry.id)
                          : applyHideCard(curr, entry.id, true)
                      )
                    }
                    onDelete={() =>
                      void mutateLayout((curr) =>
                        applyHideCard(curr, entry.id, true)
                      )
                    }
                  >
                    {renderItem(entry.item, ov, align)}
                  </EditableCardWrapper>
                );
              })}
            </div>
          );
          if (!editActive) return gridContent;
          return (
            <DndContext
              id={`editable-grid-${pageSlug}-${dndId}`}
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext items={entryIds} strategy={rectSortingStrategy}>
                {gridContent}
              </SortableContext>
            </DndContext>
          );
        })()}

      {/* Custom Multi-Column Grid Rows */}
      {showCustomRows && layout.customRows.length > 0 && (
        <div className="space-y-6">
          {layout.customRows.map((row: CustomLayoutRow) => (
            <section
              key={row.id}
              className={`space-y-3 min-w-0 max-w-full ${
                editActive
                  ? "rounded-2xl border border-dashed border-amber-400/50 p-3.5"
                  : ""
              }`}
            >
              {(row.title || editActive) && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {row.title ? (
                    <h3 className="font-serif text-xl sm:text-2xl font-bold text-[var(--theme-text-primary)]">
                      {row.title}
                    </h3>
                  ) : (
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                      Custom Row ({row.columns}-Col)
                    </span>
                  )}

                  {editActive && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <div className="inline-flex items-center rounded-lg border border-white/15 bg-[#090D16] p-0.5 text-white">
                        {([1, 2, 3, 4] as const).map((cols) => (
                          <button
                            key={cols}
                            type="button"
                            onClick={() =>
                              void mutateLayout((curr) =>
                                applyUpdateRowColumns(curr, row.id, cols)
                              )
                            }
                            className={`rounded px-2 py-0.5 font-bold transition ${
                              row.columns === cols
                                ? "bg-amber-400 text-[#14120F]"
                                : "text-slate-300 hover:text-white"
                            }`}
                          >
                            {cols}-Col
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setAddCardTarget({ mode: "row", rowId: row.id })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/45 bg-emerald-500/20 px-2.5 py-1 font-bold text-emerald-200 hover:bg-emerald-500/35"
                      >
                        <Plus className="h-3 w-3" />
                        Add Card to Row
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void mutateLayout((curr) =>
                            applyDeleteCustomRow(curr, row.id)
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-red-400/45 bg-red-500/15 px-2.5 py-1 font-bold text-red-200 hover:bg-red-500/30"
                      >
                        <Trash2 className="h-3 w-3" />
                        Delete Row
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className={getRowGridClass(row.columns)}>
                {row.cards.map((c) => {
                  const ov = layout.cardOverrides[c.id] || {};
                  if (!editActive && ov.hidden) return null;
                  const align = ov.textAlign ?? c.textAlign ?? "left";
                  return (
                    <div
                      key={c.id}
                      className={`min-w-0 max-w-full ${getColSpanClass(
                        ov.colSpan ?? c.colSpan ?? 1
                      )}`}
                    >
                      {editActive && (
                        <div className="mb-1.5 flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              void mutateLayout((curr) =>
                                applyDeleteCardFromRow(curr, row.id, c.id)
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-red-400/45 bg-red-500/15 px-2 py-0.5 text-[10px] font-bold text-red-200 hover:bg-red-500/30"
                          >
                            <Trash2 className="h-3 w-3" />
                            Remove
                          </button>
                        </div>
                      )}
                      <CustomCardTile
                        card={c}
                        override={ov}
                        textAlign={align}
                      />
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Add Card Modal */}
      {addCardTarget && (
        <ModalPortal>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add Custom Card"
            onClick={() => resetAddCardForm()}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-hidden"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                borderColor: "var(--modal-border)",
                color: "var(--theme-text-primary)",
              }}
              className="glass-modal w-full max-w-lg max-h-[88dvh] flex flex-col rounded-2xl border overflow-hidden"
            >
              <div
                style={{ borderColor: "var(--card-border)" }}
                className="shrink-0 px-5 py-4 border-b flex items-center justify-between"
              >
                <h3 className="font-serif text-lg font-bold">
                  {addCardTarget.mode === "row"
                    ? "Add Card to Custom Row"
                    : "Insert New Card Beside Selected"}
                </h3>
                <button
                  type="button"
                  onClick={() => resetAddCardForm()}
                  className="rounded-lg border border-[var(--card-border)] bg-[var(--bg-tertiary)] px-2.5 py-1 text-xs font-bold"
                >
                  ✕ Close
                </button>
              </div>

              <form
                onSubmit={handleSubmitNewCard}
                className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3 text-xs"
              >
                <div>
                  <label className="block font-bold mb-1">Card Title *</label>
                  <input
                    type="text"
                    required
                    value={newCardTitle}
                    onChange={(e) => setNewCardTitle(e.target.value)}
                    placeholder="e.g. Puratan Nitnem Santhiya Circle"
                    className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Subtitle / Category Badge</label>
                  <input
                    type="text"
                    value={newCardSubtitle}
                    onChange={(e) => setNewCardSubtitle(e.target.value)}
                    placeholder="Optional e.g. Featured Resource"
                    className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Body Copy</label>
                  <textarea
                    rows={3}
                    value={newCardBody}
                    onChange={(e) => setNewCardBody(e.target.value)}
                    placeholder="Write clear, helpful context for visitors..."
                    className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Optional Cover Image URL</label>
                  <input
                    type="url"
                    value={newCardImageUrl}
                    onChange={(e) => setNewCardImageUrl(e.target.value)}
                    placeholder="https://commons.wikimedia.org/..."
                    className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] px-3 py-2"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold mb-1">Link / CTA Label</label>
                    <input
                      type="text"
                      value={newCardCtaLabel}
                      onChange={(e) => setNewCardCtaLabel(e.target.value)}
                      placeholder="e.g. Open Study"
                      className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">Link / CTA URL</label>
                    <input
                      type="text"
                      value={newCardCtaHref}
                      onChange={(e) => setNewCardCtaHref(e.target.value)}
                      placeholder="/granths or https://..."
                      className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] px-3 py-2"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold mb-1.5">Accent Style</label>
                  <div className="flex flex-wrap gap-1.5">
                    {(["default", "gold", "indigo", "emerald", "crimson"] as const).map(
                      (acc) => (
                        <button
                          key={acc}
                          type="button"
                          onClick={() => setNewCardAccent(acc)}
                          className={`rounded-lg border px-3 py-1 font-bold capitalize transition ${
                            newCardAccent === acc
                              ? "border-amber-400 bg-amber-400 text-[#14120F]"
                              : "border-[var(--card-border)] bg-[var(--bg-tertiary)]"
                          }`}
                        >
                          {acc}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div
                  style={{ borderColor: "var(--card-border)" }}
                  className="pt-3 border-t flex justify-end gap-2"
                >
                  <button
                    type="button"
                    onClick={() => resetAddCardForm()}
                    className="rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] px-4 py-2 font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    style={{ color: "#14120F" }}
                    className="rounded-xl bg-gradient-to-r from-[#C59B27] to-[#D97706] px-5 py-2 font-semibold shadow-sm"
                  >
                    Add Card Live
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Add Custom Row Modal */}
      {isAddRowOpen && (
        <ModalPortal>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add Custom Row Section"
            onClick={() => setIsAddRowOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-hidden"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                borderColor: "var(--modal-border)",
                color: "var(--theme-text-primary)",
              }}
              className="glass-modal w-full max-w-md rounded-2xl border overflow-hidden"
            >
              <div
                style={{ borderColor: "var(--card-border)" }}
                className="px-5 py-4 border-b flex items-center justify-between"
              >
                <h3 className="font-serif text-lg font-bold">Add Custom Grid Row</h3>
                <button
                  type="button"
                  onClick={() => setIsAddRowOpen(false)}
                  className="rounded-lg border border-[var(--card-border)] bg-[var(--bg-tertiary)] px-2.5 py-1 text-xs font-bold"
                >
                  ✕ Close
                </button>
              </div>
              <form onSubmit={handleCreateRow} className="p-5 space-y-4 text-xs">
                <div>
                  <label className="block font-bold mb-1">
                    Section Heading (optional)
                  </label>
                  <input
                    type="text"
                    value={newRowTitle}
                    onChange={(e) => setNewRowTitle(e.target.value)}
                    placeholder="e.g. Featured Sangat Resources"
                    className="w-full rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1.5">Columns per Row</label>
                  <div className="grid grid-cols-4 gap-2">
                    {([1, 2, 3, 4] as const).map((cols) => (
                      <button
                        key={cols}
                        type="button"
                        onClick={() => setNewRowCols(cols)}
                        className={`rounded-xl border py-2 font-bold transition ${
                          newRowCols === cols
                            ? "border-amber-400 bg-amber-400 text-[#14120F]"
                            : "border-[var(--card-border)] bg-[var(--bg-tertiary)]"
                        }`}
                      >
                        {cols} Col{cols > 1 ? "s" : ""}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsAddRowOpen(false)}
                    className="rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] px-4 py-2 font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    style={{ color: "#14120F" }}
                    className="rounded-xl bg-gradient-to-r from-[#C59B27] to-[#D97706] px-5 py-2 font-semibold"
                  >
                    Create Row
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
