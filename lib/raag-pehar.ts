export type PeharId = "N4" | "D1" | "D2" | "D3" | "D4" | "N1" | "N2" | "N3";

export interface PeharTheme {
  accentHex: string;
  secondaryHex: string;
  surfaceGradient: string;
  miniPlayerGradient: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  glowRgba: string;
  barGradient: string;
}

export interface PeharDefinition {
  id: PeharId;
  code: string;
  label: string;
  shortLabel: string;
  timeWindow: string;
  startHour: number;
  endHour: number;
  atmosphere: string;
  raags: string[];
  theme: PeharTheme;
}

export interface RaagPeharEntry {
  name: string;
  gurmukhi: string;
  peharId: PeharId;
  patterns: RegExp[];
}

export interface DetectedRaagInfo {
  raagName: string;
  raagGurmukhi: string;
  peharId: PeharId;
  peharLabel: string;
  peharShortLabel: string;
  peharTimeWindow: string;
}

/**
 * 8 Traditional 3-hour Gurmat Sangeet Pehars arranged around the 24-hour cycle.
 */
export const PEHAR_SCHEDULE: PeharDefinition[] = [
  {
    id: "N4",
    code: "N4 · Amritvela",
    label: "Amritvela (Dawn Awakening)",
    shortLabel: "Amritvela",
    timeWindow: "03:00–06:00",
    startHour: 3,
    endHour: 6,
    atmosphere: "Luminous Amber & Saffron Dawn",
    raags: ["Asa", "Ramkali", "Prabhati"],
    theme: {
      accentHex: "#F59E0B",
      secondaryHex: "#FDE68A",
      surfaceGradient:
        "linear-gradient(135deg, rgba(24, 17, 7, 0.96) 0%, rgba(18, 14, 10, 0.97) 55%, rgba(12, 15, 22, 0.98) 100%)",
      miniPlayerGradient:
        "linear-gradient(90deg, rgba(26, 18, 8, 0.97) 0%, rgba(18, 15, 11, 0.97) 55%, rgba(13, 16, 23, 0.98) 100%)",
      badgeBg: "rgba(245, 158, 11, 0.16)",
      badgeBorder: "rgba(251, 191, 36, 0.45)",
      badgeText: "#FDE68A",
      glowRgba: "rgba(245, 158, 11, 0.24)",
      barGradient: "linear-gradient(90deg, #D97706, #FBBF24, #FDE68A)",
    },
  },
  {
    id: "D1",
    code: "D1 · First Day Pehar",
    label: "Early Morning (Sunrise)",
    shortLabel: "Sunrise",
    timeWindow: "06:00–09:00",
    startHour: 6,
    endHour: 9,
    atmosphere: "Warm Rose Copper & First Light",
    raags: ["Bairari", "Devgandhari"],
    theme: {
      accentHex: "#FB923C",
      secondaryHex: "#FED7AA",
      surfaceGradient:
        "linear-gradient(135deg, rgba(28, 15, 11, 0.96) 0%, rgba(20, 14, 14, 0.97) 55%, rgba(13, 16, 22, 0.98) 100%)",
      miniPlayerGradient:
        "linear-gradient(90deg, rgba(28, 16, 12, 0.97) 0%, rgba(20, 14, 15, 0.97) 55%, rgba(12, 15, 22, 0.98) 100%)",
      badgeBg: "rgba(251, 146, 60, 0.16)",
      badgeBorder: "rgba(253, 186, 116, 0.45)",
      badgeText: "#FED7AA",
      glowRgba: "rgba(251, 146, 60, 0.22)",
      barGradient: "linear-gradient(90deg, #EA580C, #FB923C, #FED7AA)",
    },
  },
  {
    id: "D2",
    code: "D2 · Second Day Pehar",
    label: "Late Morning (Radiance)",
    shortLabel: "Morning",
    timeWindow: "09:00–12:00",
    startHour: 9,
    endHour: 12,
    atmosphere: "Emerald Sanctuary & Sunlit Gold",
    raags: ["Sarang", "Suhi", "Bilawal", "Gujri", "Gond", "Todi"],
    theme: {
      accentHex: "#34D399",
      secondaryHex: "#FCD34D",
      surfaceGradient:
        "linear-gradient(135deg, rgba(11, 26, 21, 0.96) 0%, rgba(13, 21, 18, 0.97) 55%, rgba(12, 17, 21, 0.98) 100%)",
      miniPlayerGradient:
        "linear-gradient(90deg, rgba(12, 26, 21, 0.97) 0%, rgba(14, 21, 18, 0.97) 55%, rgba(12, 17, 22, 0.98) 100%)",
      badgeBg: "rgba(16, 185, 129, 0.16)",
      badgeBorder: "rgba(52, 211, 153, 0.45)",
      badgeText: "#A7F3D0",
      glowRgba: "rgba(16, 185, 129, 0.22)",
      barGradient: "linear-gradient(90deg, #059669, #34D399, #FCD34D)",
    },
  },
  {
    id: "D3",
    code: "D3 · Third Day Pehar",
    label: "Early Afternoon (Zenith)",
    shortLabel: "Midday",
    timeWindow: "12:00–15:00",
    startHour: 12,
    endHour: 15,
    atmosphere: "Burnished Ochre & Warm Bronze",
    raags: ["Vadhans", "Maru", "Dhanasari", "Tilang"],
    theme: {
      accentHex: "#FBBF24",
      secondaryHex: "#FDE68A",
      surfaceGradient:
        "linear-gradient(135deg, rgba(26, 20, 10, 0.96) 0%, rgba(19, 17, 13, 0.97) 55%, rgba(12, 15, 20, 0.98) 100%)",
      miniPlayerGradient:
        "linear-gradient(90deg, rgba(26, 20, 10, 0.97) 0%, rgba(18, 16, 13, 0.97) 55%, rgba(12, 15, 20, 0.98) 100%)",
      badgeBg: "rgba(217, 119, 6, 0.18)",
      badgeBorder: "rgba(251, 191, 36, 0.45)",
      badgeText: "#FDE68A",
      glowRgba: "rgba(217, 119, 6, 0.24)",
      barGradient: "linear-gradient(90deg, #B45309, #F59E0B, #FDE68A)",
    },
  },
  {
    id: "D4",
    code: "D4 · Fourth Day Pehar",
    label: "Late Afternoon (Golden Hour)",
    shortLabel: "Afternoon",
    timeWindow: "15:00–18:00",
    startHour: 15,
    endHour: 18,
    atmosphere: "Sunset Saffron & Deep Umber",
    raags: ["Majh", "Gauri", "Tukhari"],
    theme: {
      accentHex: "#F97316",
      secondaryHex: "#FDBA74",
      surfaceGradient:
        "linear-gradient(135deg, rgba(28, 15, 9, 0.96) 0%, rgba(20, 15, 13, 0.97) 55%, rgba(13, 14, 21, 0.98) 100%)",
      miniPlayerGradient:
        "linear-gradient(90deg, rgba(28, 15, 9, 0.97) 0%, rgba(20, 14, 13, 0.97) 55%, rgba(13, 14, 21, 0.98) 100%)",
      badgeBg: "rgba(234, 88, 12, 0.18)",
      badgeBorder: "rgba(251, 146, 60, 0.48)",
      badgeText: "#FED7AA",
      glowRgba: "rgba(234, 88, 12, 0.24)",
      barGradient: "linear-gradient(90deg, #C2410C, #F97316, #FDBA74)",
    },
  },
  {
    id: "N1",
    code: "N1 · First Night Pehar",
    label: "Evening (Sandhya & Rehras)",
    shortLabel: "Evening",
    timeWindow: "18:00–21:00",
    startHour: 18,
    endHour: 21,
    atmosphere: "Royal Indigo & Darbar Gold",
    raags: ["Sri Raag", "Basant", "Mali-Gaura", "Jaitsri", "Kedara", "Kalyan"],
    theme: {
      accentHex: "#E5A93C",
      secondaryHex: "#A5B4FC",
      surfaceGradient:
        "linear-gradient(135deg, rgba(16, 19, 36, 0.97) 0%, rgba(18, 20, 31, 0.97) 55%, rgba(22, 18, 14, 0.98) 100%)",
      miniPlayerGradient:
        "linear-gradient(90deg, rgba(15, 18, 35, 0.98) 0%, rgba(19, 20, 30, 0.98) 55%, rgba(24, 19, 13, 0.98) 100%)",
      badgeBg: "rgba(129, 140, 248, 0.16)",
      badgeBorder: "rgba(229, 169, 60, 0.48)",
      badgeText: "#FDE68A",
      glowRgba: "rgba(99, 102, 241, 0.24)",
      barGradient: "linear-gradient(90deg, #6366F1, #E5A93C, #FDE68A)",
    },
  },
  {
    id: "N2",
    code: "N2 · Second Night Pehar",
    label: "Night (Serene Contemplation)",
    shortLabel: "Night",
    timeWindow: "21:00–00:00",
    startHour: 21,
    endHour: 24,
    atmosphere: "Deep Sapphire & Moonlight Silver",
    raags: ["Bihagara", "Nat-Narayan", "Sorath", "Malar", "Kanra"],
    theme: {
      accentHex: "#38BDF8",
      secondaryHex: "#E2E8F0",
      surfaceGradient:
        "linear-gradient(135deg, rgba(10, 20, 36, 0.97) 0%, rgba(12, 18, 30, 0.98) 55%, rgba(11, 14, 22, 0.98) 100%)",
      miniPlayerGradient:
        "linear-gradient(90deg, rgba(10, 20, 36, 0.98) 0%, rgba(12, 18, 30, 0.98) 55%, rgba(11, 14, 22, 0.98) 100%)",
      badgeBg: "rgba(56, 189, 248, 0.15)",
      badgeBorder: "rgba(125, 211, 252, 0.42)",
      badgeText: "#BAE6FD",
      glowRgba: "rgba(56, 189, 248, 0.22)",
      barGradient: "linear-gradient(90deg, #0284C7, #38BDF8, #E2E8F0)",
    },
  },
  {
    id: "N3",
    code: "N3 · Third Night Pehar",
    label: "Midnight (Stillness & Simran)",
    shortLabel: "Midnight",
    timeWindow: "00:00–03:00",
    startHour: 0,
    endHour: 3,
    atmosphere: "Celestial Twilight Violet & Silver",
    raags: ["Jaijawanti", "Bhairav"],
    theme: {
      accentHex: "#A78BFA",
      secondaryHex: "#E2E8F0",
      surfaceGradient:
        "linear-gradient(135deg, rgba(17, 13, 33, 0.97) 0%, rgba(14, 13, 25, 0.98) 55%, rgba(10, 12, 18, 0.99) 100%)",
      miniPlayerGradient:
        "linear-gradient(90deg, rgba(17, 13, 33, 0.98) 0%, rgba(14, 13, 25, 0.98) 55%, rgba(10, 12, 18, 0.99) 100%)",
      badgeBg: "rgba(167, 139, 250, 0.16)",
      badgeBorder: "rgba(196, 181, 253, 0.42)",
      badgeText: "#DDD6FE",
      glowRgba: "rgba(167, 139, 250, 0.22)",
      barGradient: "linear-gradient(90deg, #7C3AED, #A78BFA, #E2E8F0)",
    },
  },
];

const PEHAR_BY_ID: Record<PeharId, PeharDefinition> = PEHAR_SCHEDULE.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<PeharId, PeharDefinition>
);

/**
 * All 31 Classical Raags of Sri Guru Granth Sahib Ji with spelling variants.
 * Ordered with multi-word / compound Raags first so specific names win over prefixes.
 */
export const RAAG_PEHAR_ENTRIES: RaagPeharEntry[] = [
  // Multi-word & compound Raags first
  {
    name: "Sri Raag",
    gurmukhi: "ਸਿਰੀ ਰਾਗੁ",
    peharId: "N1",
    patterns: [
      /\b(sri|siri)\s*ra?a?g\b/i,
      /\bra?ag\s*(sri|siri)\b/i,
      /ਸਿਰੀ\s*ਰਾਗੁ/i,
    ],
  },
  {
    name: "Mali-Gaura",
    gurmukhi: "ਮਾਲੀ ਗਉੜਾ",
    peharId: "N1",
    patterns: [
      /\bmaal?[ie]\s*gaur[ao]?\b/i,
      /\bmaligaura?\b/i,
      /ਮਾਲੀ\s*ਗਉੜਾ/i,
    ],
  },
  {
    name: "Nat-Narayan",
    gurmukhi: "ਨਟ ਨਾਰਾਇਣ",
    peharId: "N2",
    patterns: [
      /\bnat\s*narai?n[a]?\b/i,
      /\bnat\s*naray[ae]n\b/i,
      /\bnatnarayan\b/i,
      /ਨਟ\s*ਨਾਰਾਇਣ/i,
    ],
  },
  {
    name: "Devgandhari",
    gurmukhi: "ਦੇਵਗੰਧਾਰੀ",
    peharId: "D1",
    patterns: [/\bdev\s*gandhari\b/i, /\bdevgandhari\b/i, /ਦੇਵਗੰਧਾਰੀ/i],
  },
  // Specific phonetic Raags before shorter ones
  {
    name: "Bairari",
    gurmukhi: "ਬੈਰਾੜੀ",
    peharId: "D1",
    patterns: [/\bbh?air[ao]?ri\b/i, /\bbairaa?ri\b/i, /ਬੈਰਾੜੀ/i],
  },
  {
    name: "Jaijawanti",
    gurmukhi: "ਜੈਜਾਵੰਤੀ",
    peharId: "N3",
    patterns: [/\bjaija[vw]aa?nti\b/i, /ਜੈਜਾਵੰਤੀ/i],
  },
  {
    name: "Bhairav",
    gurmukhi: "ਭੈਰਉ",
    peharId: "N3",
    patterns: [/\bbhairaa?[uvo]?\b/i, /\bbhhero\b/i, /\bbhero\b/i, /ਭੈਰਉ/i],
  },
  {
    name: "Dhanasari",
    gurmukhi: "ਧਨਾਸਰੀ",
    peharId: "D3",
    patterns: [/\bdhanaa?s[ae]?ri\b/i, /ਧਨਾਸਰੀ/i],
  },
  {
    name: "Bihagara",
    gurmukhi: "ਬਿਹਾਗੜਾ",
    peharId: "N2",
    patterns: [/\bbihaa?g[ae]?r[ao]?\b/i, /\bbihagra\b/i, /ਬਿਹਾਗੜਾ/i],
  },
  {
    name: "Prabhati",
    gurmukhi: "ਪ੍ਰਭਾਤੀ",
    peharId: "N4",
    patterns: [/\bp[ae]rbhaa?t[ei]?\b/i, /\bprabhaa?t[ei]?\b/i, /ਪ੍ਰਭਾਤੀ/i],
  },
  {
    name: "Ramkali",
    gurmukhi: "ਰਾਮਕਲੀ",
    peharId: "N4",
    patterns: [/\bram\s*kal[ei]e?\b/i, /\braamkal[ei]\b/i, /ਰਾਮਕਲੀ/i],
  },
  {
    name: "Vadhans",
    gurmukhi: "ਵਡਹੰਸੁ",
    peharId: "D3",
    patterns: [/\b[vw]ad[ae]?hans[u]?\b/i, /ਵਡਹੰਸੁ/i],
  },
  {
    name: "Bilawal",
    gurmukhi: "ਬਿਲਾਵਲੁ",
    peharId: "D2",
    patterns: [/\bbilaa?[vw]a?l[u]?\b/i, /ਬਿਲਾਵਲੁ/i],
  },
  {
    name: "Jaitsri",
    gurmukhi: "ਜੈਤਸਰੀ",
    peharId: "N1",
    patterns: [
      /\bjait\s*(sri|siri|asari|sari|asri)\b/i,
      /\bjaits[ae]?ri\b/i,
      /ਜੈਤਸਰੀ/i,
    ],
  },
  {
    name: "Tukhari",
    gurmukhi: "ਤੁਖਾਰੀ",
    peharId: "D4",
    patterns: [/\btukhaa?ri\b/i, /ਤੁਖਾਰੀ/i],
  },
  {
    name: "Basant",
    gurmukhi: "ਬਸੰਤੁ",
    peharId: "N1",
    patterns: [/\bbasant[u]?\b/i, /\bvasant[u]?\b/i, /ਬਸੰਤੁ/i],
  },
  {
    name: "Sarang",
    gurmukhi: "ਸਾਰੰਗ",
    peharId: "D2",
    patterns: [/\bsaa?rang\b/i, /ਸਾਰੰਗ/i],
  },
  {
    name: "Sorath",
    gurmukhi: "ਸੋਰਠਿ",
    peharId: "N2",
    patterns: [/\bsorath[ei]?\b/i, /ਸੋਰਠਿ/i],
  },
  {
    name: "Tilang",
    gurmukhi: "ਤਿਲੰਗ",
    peharId: "D3",
    patterns: [/\btilang\b/i, /ਤਿਲੰਗ/i],
  },
  {
    name: "Kedara",
    gurmukhi: "ਕੇਦਾਰਾ",
    peharId: "N1",
    patterns: [/\bkedaa?ra?\b/i, /ਕੇਦਾਰਾ/i],
  },
  {
    name: "Kalyan",
    gurmukhi: "ਕਲਿਆਣ",
    peharId: "N1",
    patterns: [/\bkalyaa?n\b/i, /ਕਲਿਆਣ/i],
  },
  {
    name: "Malar",
    gurmukhi: "ਮਲਾਰ",
    peharId: "N2",
    patterns: [/\bmalh?aa?r\b/i, /ਮਲਾਰ/i],
  },
  {
    name: "Kanra",
    gurmukhi: "ਕਾਨੜਾ",
    peharId: "N2",
    patterns: [/\bkaa?na?r[ao]?\b/i, /\bkaanra\b/i, /ਕਾਨੜਾ/i],
  },
  {
    name: "Gujri",
    gurmukhi: "ਗੂਜਰੀ",
    peharId: "D2",
    patterns: [/\bgoo?j[ae]?ri\b/i, /ਗੂਜਰੀ/i],
  },
  {
    name: "Gauri",
    gurmukhi: "ਗਉੜੀ",
    peharId: "D4",
    patterns: [/\bgaur[ei]\b/i, /ਗਉੜੀ/i],
  },
  {
    name: "Gond",
    gurmukhi: "ਗੋਂਡ",
    peharId: "D2",
    patterns: [/\bgaund\b/i, /\bgond\b/i, /ਗੋਂਡ/i],
  },
  {
    name: "Suhi",
    gurmukhi: "ਸੂਹੀ",
    peharId: "D2",
    patterns: [/\bsoo?h[ei]\b/i, /ਸੂਹੀ/i],
  },
  {
    name: "Todi",
    gurmukhi: "ਟੋਡੀ",
    peharId: "D2",
    patterns: [/\btod[ei]\b/i, /ਟੋਡੀ/i],
  },
  {
    name: "Maru",
    gurmukhi: "ਮਾਰੂ",
    peharId: "D3",
    patterns: [/\bmaa?ru\b/i, /ਮਾਰੂ/i],
  },
  {
    name: "Majh",
    gurmukhi: "ਮਾਝ",
    peharId: "D4",
    patterns: [/\bmaa?jh\b/i, /ਮਾਝ/i],
  },
  {
    name: "Asa",
    gurmukhi: "ਆਸਾ",
    peharId: "N4",
    patterns: [/\baa?sa\b/i, /ਆਸਾ/i],
  },
];

function normalizeTrackSearchText(raw: string): string {
  return (raw || "")
    .replace(/\.(mp3|m4a|wav|ogg|aac|flac|webm)$/i, "")
    .replace(/[_./|–—-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function getPeharById(id: PeharId): PeharDefinition {
  return PEHAR_BY_ID[id] || PEHAR_SCHEDULE[0];
}

export function getPeharForHour(hour24: number): PeharDefinition {
  const h = ((Math.floor(hour24) % 24) + 24) % 24;
  for (const p of PEHAR_SCHEDULE) {
    if (h >= p.startHour && h < p.endHour) return p;
  }
  return PEHAR_BY_ID.N4;
}

export function detectRaagFromTrackName(
  titleOrFileName: string,
  ragi?: string
): DetectedRaagInfo | null {
  const normalizedPrimary = normalizeTrackSearchText(titleOrFileName);
  const normalizedCombined = normalizeTrackSearchText(
    `${titleOrFileName} ${ragi || ""}`
  );

  for (const text of [normalizedPrimary, normalizedCombined]) {
    if (!text) continue;
    for (const entry of RAAG_PEHAR_ENTRIES) {
      if (entry.patterns.some((re) => re.test(text))) {
        const pehar = getPeharById(entry.peharId);
        return {
          raagName: entry.name,
          raagGurmukhi: entry.gurmukhi,
          peharId: entry.peharId,
          peharLabel: pehar.label,
          peharShortLabel: pehar.shortLabel,
          peharTimeWindow: pehar.timeWindow,
        };
      }
    }
  }

  return null;
}

export function getPeharDistance(fromId: PeharId, toId: PeharId): number {
  const idxA = PEHAR_SCHEDULE.findIndex((p) => p.id === fromId);
  const idxB = PEHAR_SCHEDULE.findIndex((p) => p.id === toId);
  if (idxA === -1 || idxB === -1) return 4;
  const diff = Math.abs(idxA - idxB);
  return Math.min(diff, PEHAR_SCHEDULE.length - diff);
}

export function getRecommendedTracksForPehar<T>(
  tracks: T[],
  peharId: PeharId,
  getTrackPeharId: (t: T) => PeharId | null
): {
  exactMatches: T[];
  nearestMatches: T[];
  nearestPehar: PeharDefinition | null;
} {
  const exactMatches: T[] = [];
  const taggedOthers: { track: T; peharId: PeharId; dist: number }[] = [];

  for (const track of tracks) {
    const tPehar = getTrackPeharId(track);
    if (!tPehar) continue;
    if (tPehar === peharId) {
      exactMatches.push(track);
    } else {
      taggedOthers.push({
        track,
        peharId: tPehar,
        dist: getPeharDistance(peharId, tPehar),
      });
    }
  }

  if (exactMatches.length > 0) {
    return {
      exactMatches,
      nearestMatches: [],
      nearestPehar: getPeharById(peharId),
    };
  }

  if (taggedOthers.length > 0) {
    taggedOthers.sort((a, b) => a.dist - b.dist);
    const minDist = taggedOthers[0].dist;
    const nearestPeharId = taggedOthers[0].peharId;
    const nearestMatches = taggedOthers
      .filter((x) => x.dist === minDist)
      .map((x) => x.track);
    return {
      exactMatches: [],
      nearestMatches,
      nearestPehar: getPeharById(nearestPeharId),
    };
  }

  // Fallback if uploaded files don't specify any Raag name yet
  return {
    exactMatches: [],
    nearestMatches: tracks.slice(0, 6),
    nearestPehar: null,
  };
}

function hexToRgbTriplet(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [180, 83, 9];
}

/**
 * The Pehar palettes are written for a dark "listening room". On a light site
 * theme (Ivory, Parchment...) this returns the same Pehar colours on a light
 * surface, with badge text darkened to stay readable (>= 4.5:1).
 */
export function adaptPeharThemeForLightSurface(t: PeharTheme): PeharTheme {
  const [r, g, b] = hexToRgbTriplet(t.accentHex);
  const dark = `rgb(${Math.round(r * 0.38)}, ${Math.round(g * 0.38)}, ${Math.round(b * 0.38)})`;
  return {
    ...t,
    surfaceGradient: `linear-gradient(135deg, rgba(${r}, ${g}, ${b}, 0.10) 0%, rgba(255, 252, 245, 0.96) 48%, rgba(250, 246, 238, 0.98) 100%)`,
    badgeBg: `rgba(${r}, ${g}, ${b}, 0.14)`,
    badgeBorder: `rgba(${r}, ${g}, ${b}, 0.5)`,
    badgeText: dark,
    glowRgba: `rgba(${r}, ${g}, ${b}, 0.16)`,
  };
}
