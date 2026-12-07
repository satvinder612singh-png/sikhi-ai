"use client";

import dynamic from "next/dynamic";

const ProfilePictureLightbox = dynamic(
  () =>
    import("@/components/profile/profile-picture-lightbox").then(
      (m) => m.ProfilePictureLightbox
    ),
  { ssr: false }
);

export type AvatarPresetId =
  | "khanda-crest"
  | "ik-onkar-medallion"
  | "rabab-scholar"
  | "nihang-shield"
  | "lotus-amritsar"
  | "parchment-quill"
  | "sovereign-baaj"
  | "darbar-lantern";

export type RoleBadgeOption =
  | "Independent Sikh Researcher"
  | "Gurbani Learner"
  | "Visual Artist"
  | "Sangat Member"
  | "Itihaas Archivist"
  | "Raag & Tanti Saaj Student";

export type SangatUserProfile = {
  displayName: string;
  handle: string;
  roleBadge: RoleBadgeOption;
  bio: string;
  avatarPreset: AvatarPresetId;
  customAvatarDataUrl: string | null;
  accentColor?: string;
  interests: string[];
};

export const DEFAULT_SANGAT_PROFILE: SangatUserProfile = {
  displayName: "Sangat Researcher",
  handle: "khalsa_seeker",
  roleBadge: "Independent Sikh Researcher",
  bio: "Exploring Gurbani Viyakaran, classical Sikh manuscripts, Puratan Raag Kirtan, and sovereign Panthic history.",
  avatarPreset: "khanda-crest",
  customAvatarDataUrl: null,
  accentColor: "darbar-gold",
  interests: [
    "Gurbani Research",
    "Sikh History",
    "Puratan Kirtan",
    "Gurmukhi Calligraphy",
  ],
};

export const SIKH_HERITAGE_AVATARS: {
  id: AvatarPresetId;
  name: string;
  gurmukhi: string;
  subtitle: string;
  bgGradient: string;
}[] = [
  {
    id: "khanda-crest",
    name: "Khanda Crest",
    gurmukhi: "ਖੰਡਾ ਸਾਹਿਬ",
    subtitle: "Sovereign Miri-Piri Emblem",
    bgGradient: "from-[#1B2A20] via-[#121C15] to-[#C59B27]/40",
  },
  {
    id: "ik-onkar-medallion",
    name: "Ik Onkar Medallion",
    gurmukhi: "ੴ ਮੋਹਰ",
    subtitle: "Non-Dual Divine Seal",
    bgGradient: "from-[#7C2D12] via-[#451A03] to-[#D97706]/50",
  },
  {
    id: "rabab-scholar",
    name: "Rabab Scholar",
    gurmukhi: "ਰਬਾਬੀ ਵਿਦਵਾਨ",
    subtitle: "Bhai Mardana Ji Lineage",
    bgGradient: "from-[#1E293B] via-[#0F172A] to-[#C59B27]/45",
  },
  {
    id: "nihang-shield",
    name: "Nihang Dhal Shield",
    gurmukhi: "ਨਿਹੰਗ ਢਾਲ",
    subtitle: "Akal SenaChakram & Shield",
    bgGradient: "from-[#1E3A8A] via-[#172554] to-[#E5C158]/40",
  },
  {
    id: "lotus-amritsar",
    name: "Lotus of Amritsar",
    gurmukhi: "ਅੰਮ੍ਰਿਤਸਰ ਕਮਲ",
    subtitle: "Untouched in the World-Ocean",
    bgGradient: "from-[#134E4A] via-[#042F2E] to-[#C59B27]/40",
  },
  {
    id: "parchment-quill",
    name: "Parchment & Kalam",
    gurmukhi: "ਪੁਰਾਤਨ ਕਲਮ",
    subtitle: "Bhai Gurdas Scribal Quill",
    bgGradient: "from-[#422006] via-[#271203] to-[#E5C158]/45",
  },
  {
    id: "sovereign-baaj",
    name: "Sovereign Baaj",
    gurmukhi: "ਚਿੱਟਾ ਬਾਜ਼",
    subtitle: "Tenth Master's White Falcon",
    bgGradient: "from-[#312E81] via-[#1E1B4B] to-[#C59B27]/40",
  },
  {
    id: "darbar-lantern",
    name: "Darbar Dome Lantern",
    gurmukhi: "ਹਰਿਮੰਦਰ ਜੋਤਿ",
    subtitle: "Golden Sanctuary Lamp",
    bgGradient: "from-[#3F2E1E] via-[#1C140D] to-[#F59E0B]/45",
  },
];

export const ROLE_BADGE_OPTIONS: RoleBadgeOption[] = [
  "Independent Sikh Researcher",
  "Gurbani Learner",
  "Visual Artist",
  "Sangat Member",
  "Itihaas Archivist",
  "Raag & Tanti Saaj Student",
];

export const SUGGESTED_INTEREST_TAGS: string[] = [
  "Gurbani Research",
  "Sikh History",
  "Puratan Kirtan",
  "Gurmukhi Calligraphy",
  "Suraj Prakash & Panth Prakash",
  "Matriarchs of the Panth",
  "Sikh Architecture",
  "Larivaar Santhiya",
  "Seva & Ecology",
];

export type PublishedSummaryItem = {
  id: string;
  type: "blog" | "pin" | "dil";
  title: string;
  subtitleOrCategory: string;
  createdAt: string;
  onDelete?: (id: string) => void;
};

/**
 * Renders either the user's custom uploaded avatar image OR one of the 8
 * curated regal Sikh heritage SVG emblems without pulling Firestore/modals.
 */
export function SikhHeritageAvatar({
  preset = "khanda-crest",
  customDataUrl = null,
  size = "md",
  className = "",
  enlargeFor,
}: {
  preset?: AvatarPresetId | string;
  customDataUrl?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
  enlargeFor?: string;
}) {
  const dims =
    size === "sm"
      ? "h-8 w-8 text-xs"
      : size === "md"
      ? "h-11 w-11 text-sm"
      : size === "lg"
      ? "h-16 w-16 text-lg"
      : "h-24 w-24 text-2xl";

  if (customDataUrl) {
    const avatar = (
      <div
        style={{ backgroundColor: "var(--bg-tertiary)" }}
        className={`${dims} rounded-2xl overflow-hidden border-2 border-[#C59B27] shadow-sm shrink-0 ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={customDataUrl}
          alt="User profile avatar"
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
      </div>
    );
    return enlargeFor ? (
      <ProfilePictureLightbox src={customDataUrl} name={enlargeFor}>
        {avatar}
      </ProfilePictureLightbox>
    ) : (
      avatar
    );
  }

  const found =
    SIKH_HERITAGE_AVATARS.find((a) => a.id === preset) ||
    SIKH_HERITAGE_AVATARS[0];

  return (
    <div
      className={`${dims} rounded-2xl border-2 border-[#C59B27] bg-gradient-to-br ${found.bgGradient} flex items-center justify-center shrink-0 shadow-sm text-[#E5C158] select-none ${className}`}
      title={found.name}
    >
      {preset === "ik-onkar-medallion" && (
        <span lang="pa" className="font-gurmukhi font-bold leading-none">
          ੴ
        </span>
      )}
      {preset === "khanda-crest" && (
        <svg viewBox="0 0 36 36" className="w-3/5 h-3/5 fill-current" aria-hidden="true">
          <path d="M18 3l2.2 6.5V27l1.8 3h-8l1.8-3V9.5L18 3zm0 7a7.5 7.5 0 100 15 7.5 7.5 0 000-15zm0 2.5a5 5 0 110 10 5 5 0 010-10zM9.5 9C6 12.2 5 17.5 7.8 22.5l1.9-1.2C7.6 17.2 8.4 13.2 11 10.6L9.5 9zm17 0l-1.5 1.6c2.6 2.6 3.4 6.6 1.3 10.7l1.9 1.2c2.8-5 1.8-10.3-1.7-13.5z" />
        </svg>
      )}
      {preset === "rabab-scholar" && (
        <svg viewBox="0 0 36 36" className="w-3/5 h-3/5 fill-current" aria-hidden="true">
          <path d="M25.5 4l3.5 3.5-2.5 2.5-1.4-1.4-6.8 6.8a6.5 6.5 0 11-2.8-2.8l6.8-6.8-1.3-1.3L25.5 4zM14 19a4 4 0 100 8 4 4 0 000-8z" />
        </svg>
      )}
      {preset === "nihang-shield" && (
        <svg viewBox="0 0 36 36" className="w-3/5 h-3/5 fill-current" aria-hidden="true">
          <path d="M18 4a14 14 0 100 28 14 14 0 000-28zm0 3.5a10.5 10.5 0 110 21 10.5 10.5 0 010-21zm-4 6.5a2 2 0 100 4 2 2 0 000-4zm8 0a2 2 0 100 4 2 2 0 000-4zm-8 8a2 2 0 100 4 2 2 0 000-4zm8 0a2 2 0 100 4 2 2 0 000-4z" />
        </svg>
      )}
      {preset === "lotus-amritsar" && (
        <svg viewBox="0 0 36 36" className="w-3/5 h-3/5 fill-current" aria-hidden="true">
          <path d="M18 6c2.5 4.2 3.8 8.2 3.2 12.2 2.8-2.6 5.8-3.8 8.8-3.2-.8 4.8-3.8 8.2-8.2 10H14.2c-4.4-1.8-7.4-5.2-8.2-10 3-.6 6 .6 8.8 3.2-.6-4 .7-8 3.2-12.2zM8 27h20v2.5H8V27z" />
        </svg>
      )}
      {preset === "parchment-quill" && (
        <svg viewBox="0 0 36 36" className="w-3/5 h-3/5 fill-current" aria-hidden="true">
          <path d="M28 5c-7 1-13 5.5-16.5 13L9 27l2 2 9-2.5C27.5 23 32 17 33 10l-5-5zm-14.2 17.8l-1.6-1.6 8.5-8.5 1.6 1.6-8.5 8.5z" />
        </svg>
      )}
      {preset === "sovereign-baaj" && (
        <svg viewBox="0 0 36 36" className="w-3/5 h-3/5 fill-current" aria-hidden="true">
          <path d="M29 7c-4.5 0-8.2 2.2-10.5 5.6L7 10l4.5 7.5L8 23l8.5-1.5L19 29l4.5-7.5c3.5-2.2 5.5-6.2 5.5-11.5V7z" />
        </svg>
      )}
      {preset === "darbar-lantern" && (
        <svg viewBox="0 0 36 36" className="w-3/5 h-3/5 fill-current" aria-hidden="true">
          <path d="M18 4l4 5h-8l4-5zm-6 7h12l2 4v9l-3 4H13l-3-4v-9l2-4zm3 4v8h6v-8h-6z" />
        </svg>
      )}
    </div>
  );
}
