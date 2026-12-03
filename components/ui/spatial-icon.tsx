"use client";

import React from "react";
import {
  BookOpen,
  Compass,
  Feather,
  Gamepad2,
  HeartHandshake,
  HelpCircle,
  Layers,
  Library,
  Music2,
  Shield,
  Sparkles,
  Users,
} from "lucide-react";

export type SpatialIconDomain =
  | "gurbani"
  | "kirtan"
  | "puratan_granths"
  | "sikhstacks"
  | "sikhinterest"
  | "sangat"
  | "ask_sangat"
  | "foundations"
  | "sikh_women"
  | "games"
  | "khoj_ai"
  | "administration";

const DOMAIN_CONFIG: Record<
  SpatialIconDomain,
  {
    Icon: React.ComponentType<{ className?: string }>;
    tint: string;
    border: string;
    color: string;
  }
> = {
  gurbani: {
    Icon: BookOpen,
    tint: "from-amber-500/20 via-amber-500/10 to-transparent",
    border: "border-amber-500/35",
    color: "text-[var(--accent-text,var(--accent-primary))]",
  },
  kirtan: {
    Icon: Music2,
    tint: "from-emerald-500/20 via-teal-500/10 to-transparent",
    border: "border-emerald-500/35",
    color: "text-emerald-600 dark:text-emerald-400",
  },
  puratan_granths: {
    Icon: Library,
    tint: "from-amber-600/20 via-orange-500/10 to-transparent",
    border: "border-amber-600/35",
    color: "text-amber-700 dark:text-amber-300",
  },
  sikhstacks: {
    Icon: Feather,
    tint: "from-indigo-500/20 via-blue-500/10 to-transparent",
    border: "border-indigo-500/35",
    color: "text-indigo-700 dark:text-indigo-300",
  },
  sikhinterest: {
    Icon: Layers,
    tint: "from-rose-500/20 via-amber-500/10 to-transparent",
    border: "border-rose-500/35",
    color: "text-rose-700 dark:text-rose-300",
  },
  sangat: {
    Icon: Users,
    tint: "from-sky-500/20 via-blue-500/10 to-transparent",
    border: "border-sky-500/35",
    color: "text-sky-700 dark:text-sky-300",
  },
  ask_sangat: {
    Icon: HelpCircle,
    tint: "from-purple-500/20 via-indigo-500/10 to-transparent",
    border: "border-purple-500/35",
    color: "text-purple-700 dark:text-purple-300",
  },
  foundations: {
    Icon: Compass,
    tint: "from-amber-500/20 via-yellow-500/10 to-transparent",
    border: "border-amber-500/35",
    color: "text-amber-700 dark:text-amber-300",
  },
  sikh_women: {
    Icon: HeartHandshake,
    tint: "from-rose-500/20 via-pink-500/10 to-transparent",
    border: "border-rose-500/35",
    color: "text-rose-700 dark:text-rose-300",
  },
  games: {
    Icon: Gamepad2,
    tint: "from-emerald-500/20 via-amber-500/10 to-transparent",
    border: "border-emerald-500/35",
    color: "text-emerald-700 dark:text-emerald-300",
  },
  khoj_ai: {
    Icon: Sparkles,
    tint: "from-amber-500/25 via-indigo-500/10 to-transparent",
    border: "border-amber-500/40",
    color: "text-[var(--accent-text,var(--accent-primary))]",
  },
  administration: {
    Icon: Shield,
    tint: "from-slate-500/20 via-amber-500/10 to-transparent",
    border: "border-amber-500/35",
    color: "text-[var(--accent-text,var(--accent-primary))]",
  },
};

export function SpatialIcon({
  domain,
  size = "md",
  className = "",
}: {
  domain: SpatialIconDomain;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const { Icon, tint, border, color } = DOMAIN_CONFIG[domain];
  const boxCls =
    size === "sm"
      ? "h-8 w-8 rounded-xl"
      : size === "lg"
        ? "h-12 w-12 rounded-2xl"
        : "h-10 w-10 rounded-xl";
  const iconCls =
    size === "sm" ? "h-4 w-4" : size === "lg" ? "h-6 w-6" : "h-5 w-5";

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center border bg-gradient-to-br shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] ${boxCls} ${tint} ${border} ${color} ${className}`}
    >
      <Icon className={iconCls} />
    </span>
  );
}
