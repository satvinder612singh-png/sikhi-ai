"use client";

import React, { useEffect, useRef, useState } from "react";
import { useVisualCms } from "@/components/cms/visual-cms-provider";
import { useLocale } from "@/components/locale-provider";

type TextTag = "h1" | "h2" | "h3" | "h4" | "p" | "span" | "div";

export interface CmsTextProps {
  slotKey: string;
  defaultText: string;
  defaultTextPa?: string;
  label?: string;
  as?: TextTag;
  className?: string;
  style?: React.CSSProperties;
  lang?: string;
  lockedCanonical?: boolean;
}

/**
 * Reusable centrally managed text element with safe built-in defaults.
 * Completely transparent to ordinary visitors; provides click-to-select &
 * double-click inline editing when an authorised editor activates Visual Edit Mode.
 */
export function CmsText({
  slotKey,
  defaultText,
  defaultTextPa,
  label,
  as: Tag = "span",
  className = "",
  style,
  lang,
  lockedCanonical = false,
}: CmsTextProps) {
  const { locale } = useLocale();
  const {
    editMode,
    activeSlots,
    selectedSlotKey,
    setSelectedSlotKey,
    registerSlotMeta,
    updateSlot,
  } = useVisualCms();

  const normalizedKey = slotKey.trim().toLowerCase();
  const [inlineEditing, setInlineEditing] = useState(false);
  const [draftValue, setDraftValue] = useState(defaultText);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!editMode) return;
    registerSlotMeta({
      slotKey: normalizedKey,
      label: label || normalizedKey,
      defaultText,
      defaultTextPa,
      lockedCanonical,
    });
  }, [
    editMode,
    normalizedKey,
    label,
    defaultText,
    defaultTextPa,
    lockedCanonical,
    registerSlotMeta,
  ]);

  const slot = activeSlots[normalizedKey];
  const isHidden = Boolean(slot?.hidden && !lockedCanonical);
  const usePunjabi = !lockedCanonical && locale === "pa";
  const resolvedEnglish =
    !lockedCanonical && typeof slot?.text === "string" && slot.text.length > 0
      ? slot.text
      : defaultText;
  const resolvedText = usePunjabi
    ? (typeof slot?.textPa === "string" && slot.textPa.length > 0
        ? slot.textPa
        : defaultTextPa || resolvedEnglish)
    : resolvedEnglish;
  const effectiveLang = lang || (usePunjabi ? "pa" : undefined);
  const effectiveClass = usePunjabi
    ? `${className} font-gurmukhi`.trim()
    : className;

  useEffect(() => {
    setDraftValue(resolvedText);
  }, [resolvedText]);

  useEffect(() => {
    if (inlineEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [inlineEditing]);

  if (isHidden && !editMode) {
    return null;
  }

  if (!editMode) {
    return (
      <Tag className={effectiveClass} style={style} lang={effectiveLang}>
        {resolvedText}
      </Tag>
    );
  }

  const isSelected = selectedSlotKey === normalizedKey;

  const commitInline = () => {
    setInlineEditing(false);
    const trimmed = draftValue.trim();
    if (trimmed && trimmed !== resolvedText) {
      updateSlot(normalizedKey, usePunjabi ? { textPa: trimmed } : { text: trimmed });
    } else {
      setDraftValue(resolvedText);
    }
  };

  if (inlineEditing && !lockedCanonical) {
    return (
      <textarea
        ref={inputRef}
        value={draftValue}
        rows={Math.min(5, Math.max(1, Math.ceil(draftValue.length / 60)))}
        onChange={(e) => setDraftValue(e.target.value)}
        onBlur={commitInline}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            setDraftValue(resolvedText);
            setInlineEditing(false);
          } else if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            commitInline();
          }
        }}
        style={{
          ...style,
          backgroundColor: "var(--bg-surface)",
          color: "var(--text-primary)",
        }}
        className={`${className} w-full rounded-lg border-2 border-amber-400 px-2 py-1 text-inherit font-inherit outline-none resize-y`}
      />
    );
  }

  return (
    <Tag
      lang={lang}
      style={style}
      title={
        lockedCanonical
          ? "Protected canonical text / verified citation (read-only)"
          : `Click to inspect "${label || normalizedKey}" · Double-click to edit`
      }
      onClick={(e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setSelectedSlotKey(normalizedKey);
      }}
      onDoubleClick={(e: React.MouseEvent) => {
        if (lockedCanonical) return;
        e.preventDefault();
        e.stopPropagation();
        setSelectedSlotKey(normalizedKey);
        setInlineEditing(true);
      }}
      className={`${className} cms-editable-slot ${
        lockedCanonical
          ? "outline-1 outline-dashed outline-sky-400/50 rounded-sm cursor-not-allowed"
          : isSelected
            ? "outline-2 outline-solid outline-amber-400 bg-amber-400/10 rounded-sm cursor-text"
            : "outline-1 outline-dashed outline-amber-400/50 hover:outline-amber-400 rounded-sm cursor-pointer"
      } ${isHidden ? "opacity-45 line-through" : ""}`}
    >
      {resolvedText}
    </Tag>
  );
}

/**
 * Controlled magnetic/glass card wrapper honoring global Visual CMS design tokens
 * and `prefers-reduced-motion: reduce`.
 */
export function CmsMagneticCard({
  children,
  className = "",
  style,
  as: Tag = "div",
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  as?: "div" | "article" | "section";
  onClick?: () => void;
}) {
  const { visualTokens } = useVisualCms();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const magneticActive =
    (visualTokens.magneticCards || visualTokens.hoverAnimation === "magnetic") &&
    visualTokens.hoverAnimation !== "none";
  const maxTilt =
    visualTokens.magneticIntensity === "strong"
      ? 7
      : visualTokens.magneticIntensity === "medium"
        ? 4.5
        : 2.5;

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!magneticActive || !cardRef.current) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const rect = cardRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const relX = (e.clientX - rect.left) / rect.width - 0.5;
    const relY = (e.clientY - rect.top) / rect.height - 0.5;
    cardRef.current.style.setProperty("--cms-rx", `${(-relY * maxTilt).toFixed(2)}deg`);
    cardRef.current.style.setProperty("--cms-ry", `${(relX * maxTilt).toFixed(2)}deg`);
    cardRef.current.style.setProperty("--cms-mx", `${((relX + 0.5) * 100).toFixed(1)}%`);
    cardRef.current.style.setProperty("--cms-my", `${((relY + 0.5) * 100).toFixed(1)}%`);
  };

  const handlePointerLeave = () => {
    if (!cardRef.current) return;
    cardRef.current.style.removeProperty("--cms-rx");
    cardRef.current.style.removeProperty("--cms-ry");
    cardRef.current.style.removeProperty("--cms-mx");
    cardRef.current.style.removeProperty("--cms-my");
  };

  return (
    <Tag
      ref={cardRef as React.RefObject<HTMLDivElement>}
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={style}
      className={`cms-controlled-card ${magneticActive ? "cms-magnetic-enabled" : ""} ${className}`}
    >
      {children}
    </Tag>
  );
}

/**
 * Centrally managed image slot supporting URL replacement & posX/posY/zoom focal framing.
 */
export function CmsImage({
  slotKey,
  defaultSrc,
  alt,
  label,
  className = "",
  style,
}: {
  slotKey: string;
  defaultSrc: string;
  alt: string;
  label?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const {
    editMode,
    activeSlots,
    selectedSlotKey,
    setSelectedSlotKey,
    registerSlotMeta,
  } = useVisualCms();
  const normalizedKey = slotKey.trim().toLowerCase();

  useEffect(() => {
    if (!editMode) return;
    registerSlotMeta({
      slotKey: normalizedKey,
      label: label || normalizedKey,
      defaultText: alt,
      allowsImage: true,
      defaultImageUrl: defaultSrc,
    });
  }, [editMode, normalizedKey, label, alt, defaultSrc, registerSlotMeta]);

  const slot = activeSlots[normalizedKey];
  if (slot?.hidden && !editMode) return null;

  const src = slot?.imageUrl || defaultSrc;
  const posX = typeof slot?.posX === "number" ? slot.posX : 50;
  const posY = typeof slot?.posY === "number" ? slot.posY : 50;
  const zoom = typeof slot?.zoom === "number" ? slot.zoom : 100;
  const aspectRatio = slot?.aspectRatio || "auto";
  const aspectCls =
    aspectRatio === "16/9"
      ? "aspect-video object-cover w-full"
      : aspectRatio === "4/3"
        ? "aspect-[4/3] object-cover w-full"
        : aspectRatio === "1/1"
          ? "aspect-square object-cover w-full"
          : aspectRatio === "3/4"
            ? "aspect-[3/4] object-cover w-full"
            : "";
  const isSelected = editMode && selectedSlotKey === normalizedKey;

  if (!src) return null;

  return (
    <img
      src={src}
      alt={slot?.text || alt}
      onClick={
        editMode
          ? (e) => {
              e.preventDefault();
              e.stopPropagation();
              setSelectedSlotKey(normalizedKey);
            }
          : undefined
      }
      style={{
        ...style,
        objectPosition: `${posX}% ${posY}%`,
        transform: zoom !== 100 ? `scale(${(zoom / 100).toFixed(2)})` : undefined,
      }}
      className={`${aspectCls} ${className} ${
        editMode
          ? isSelected
            ? "outline-2 outline-solid outline-amber-400 cursor-pointer"
            : "outline-1 outline-dashed outline-amber-400/60 hover:outline-amber-400 cursor-pointer"
          : ""
      } ${slot?.hidden ? "opacity-45" : ""}`}
    />
  );
}

/**
 * Centrally managed section wrapper supporting visibility and CSS flex/grid order.
 */
export function CmsSection({
  sectionKey,
  label,
  defaultOrder = 0,
  children,
  className = "",
  style,
}: {
  sectionKey: string;
  label: string;
  defaultOrder?: number;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const { editMode, sections, registerSectionMeta } = useVisualCms();
  const cleanKey = sectionKey.trim().toLowerCase();

  useEffect(() => {
    if (!editMode) return;
    registerSectionMeta({ sectionKey: cleanKey, label, defaultOrder });
  }, [editMode, cleanKey, label, defaultOrder, registerSectionMeta]);

  const cfg = sections[cleanKey];
  if (cfg?.hidden && !editMode) return null;

  const spacingCls =
    cfg?.spacing === "compact"
      ? "py-1"
      : cfg?.spacing === "airy"
        ? "py-5"
        : "";
  const alignCls =
    cfg?.alignment === "center"
      ? "text-center"
      : cfg?.alignment === "right"
        ? "text-right"
        : "";

  return (
    <div
      data-cms-section={cleanKey}
      data-cms-section-spacing={cfg?.spacing || "standard"}
      data-cms-section-align={cfg?.alignment || "left"}
      style={{
        ...style,
        order: typeof cfg?.order === "number" ? cfg.order : defaultOrder,
      }}
      className={`${spacingCls} ${alignCls} ${className} ${cfg?.hidden && editMode ? "opacity-45 outline-1 outline-dashed outline-rose-400" : ""}`}
    >
      {children}
    </div>
  );
}
