/**
 * Gurbani reading-comfort preferences (text size, reading surface, layers).
 * Stored only in this browser; contains no personal data. Pure + testable.
 * Scripture text itself is never altered here: only how it is displayed.
 */
export type ReaderTextSize = "md" | "lg" | "xl" | "2xl";
export type ReaderSurface = "theme" | "light" | "sepia" | "dark";

export interface GurbaniReadingPrefs {
  textSize: ReaderTextSize;
  surface: ReaderSurface;
  lineSpacing: "standard" | "relaxed";
  showTransliteration: boolean;
  showTeeka: boolean;
  showEnglish: boolean;
  /** Distraction-free: Gurmukhi + one translation layer, calm surface, no extras. */
  focus: boolean;
}

export const DEFAULT_GURBANI_READING_PREFS: GurbaniReadingPrefs = {
  textSize: "lg",
  surface: "theme",
  lineSpacing: "relaxed",
  showTransliteration: true,
  showTeeka: true,
  showEnglish: true,
  focus: false,
};

const SIZES: ReaderTextSize[] = ["md", "lg", "xl", "2xl"];
const SURFACES: ReaderSurface[] = ["theme", "light", "sepia", "dark"];
export const READING_PREFS_STORAGE_KEY = "learnsikhi_gurbani_reading_prefs_v1";

export function sanitizeReadingPrefs(raw: unknown): GurbaniReadingPrefs {
  const d = DEFAULT_GURBANI_READING_PREFS;
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const bool = (v: unknown, fb: boolean) => (typeof v === "boolean" ? v : fb);
  return {
    textSize: SIZES.includes(r.textSize as ReaderTextSize) ? (r.textSize as ReaderTextSize) : d.textSize,
    surface: SURFACES.includes(r.surface as ReaderSurface) ? (r.surface as ReaderSurface) : d.surface,
    lineSpacing: r.lineSpacing === "standard" || r.lineSpacing === "relaxed" ? r.lineSpacing : d.lineSpacing,
    showTransliteration: bool(r.showTransliteration, d.showTransliteration),
    showTeeka: bool(r.showTeeka, d.showTeeka),
    showEnglish: bool(r.showEnglish, d.showEnglish),
    focus: bool(r.focus, d.focus),
  };
}

export function loadReadingPrefs(): GurbaniReadingPrefs {
  try {
    const raw = window.localStorage.getItem(READING_PREFS_STORAGE_KEY);
    return sanitizeReadingPrefs(raw ? JSON.parse(raw) : null);
  } catch {
    return DEFAULT_GURBANI_READING_PREFS;
  }
}

export function saveReadingPrefs(prefs: GurbaniReadingPrefs): void {
  try {
    window.localStorage.setItem(READING_PREFS_STORAGE_KEY, JSON.stringify(sanitizeReadingPrefs(prefs)));
  } catch {
    /* storage unavailable: preferences simply do not persist */
  }
}

/** Effective layers: focus mode keeps Gurmukhi plus English only (unless English is off, then Teeka). */
export function effectiveLayers(p: GurbaniReadingPrefs) {
  if (!p.focus) return { transliteration: p.showTransliteration, teeka: p.showTeeka, english: p.showEnglish };
  return { transliteration: false, teeka: !p.showEnglish && p.showTeeka, english: p.showEnglish };
}

/** Gurmukhi size classes (Tailwind) per setting. */
export const GURMUKHI_SIZE_CLASS: Record<ReaderTextSize, string> = {
  md: "text-xl sm:text-2xl",
  lg: "text-2xl sm:text-3xl",
  xl: "text-3xl sm:text-4xl",
  "2xl": "text-4xl sm:text-5xl",
};

/**
 * Reading surfaces. Each pair is verified >= 7:1 (AAA) in tests, so every
 * surface is comfortable for long reading. "theme" uses the site theme.
 */
export const READING_SURFACES: Record<Exclude<ReaderSurface, "theme">, { bg: string; text: string; muted: string; accent: string; border: string }> = {
  light: { bg: "#ffffff", text: "#1a1a18", muted: "#4a4843", accent: "#8a3f06", border: "#d9d4c8" },
  sepia: { bg: "#f4ecd8", text: "#3b2f1e", muted: "#5a4a33", accent: "#7a3a05", border: "#d8c9a6" },
  dark: { bg: "#14120f", text: "#efe9dc", muted: "#c9c1b0", accent: "#e0b24a", border: "#3a352c" },
};
