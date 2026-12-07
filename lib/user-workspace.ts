/**
 * Personal User Workspace types, widget definitions, bounds, and sanitizers.
 * All personal workspace data is stored privately under `user_workspaces/{uid}`
 * and is never indexed into public search results.
 */

export type WorkspaceWidgetId =
  | "continue_reading"
  | "recently_saved"
  | "favourite_kirtan"
  | "learning_progress"
  | "upcoming_events"
  | "followed_researchers"
  | "daily_gurbani"
  | "personal_notes";

export interface WorkspaceWidgetMeta {
  id: WorkspaceWidgetId;
  title: string;
  description: string;
  defaultSpan: "wide" | "standard";
}

export const DASHBOARD_WIDGET_META: WorkspaceWidgetMeta[] = [
  {
    id: "continue_reading",
    title: "Continue Reading",
    description: "Resume recent Angs, articles, Granths, and Q&A discussions.",
    defaultSpan: "wide",
  },
  {
    id: "recently_saved",
    title: "Recently Saved",
    description: "Bookmarked articles, historical sources, and reference pages.",
    defaultSpan: "standard",
  },
  {
    id: "favourite_kirtan",
    title: "Favourite Kirtan & Playlists",
    description: "Quick access to pinned recordings and curated Kirtan playlists.",
    defaultSpan: "standard",
  },
  {
    id: "learning_progress",
    title: "Learning Progress",
    description: "Track Foundations topics, Ang milestones, and study goals.",
    defaultSpan: "standard",
  },
  {
    id: "upcoming_events",
    title: "Saved Samagams & Events",
    description: "Bookmarked Diwans, Smagams, lectures, and community gatherings.",
    defaultSpan: "standard",
  },
  {
    id: "followed_researchers",
    title: "Followed Researchers",
    description: "Scholars and contributors you follow across Learn Sikhi.",
    defaultSpan: "standard",
  },
  {
    id: "daily_gurbani",
    title: "Daily Gurbani Bookmarks",
    description: "Your saved Sri Guru Granth Sahib Ji Ang bookmarks with quick jumps.",
    defaultSpan: "standard",
  },
  {
    id: "personal_notes",
    title: "Private Personal Notes",
    description: "Private-by-default study notes organised by folder and tags.",
    defaultSpan: "wide",
  },
];

export const DEFAULT_WIDGET_ORDER: WorkspaceWidgetId[] = DASHBOARD_WIDGET_META.map(
  (w) => w.id
);

export const VALID_WIDGET_IDS = new Set<WorkspaceWidgetId>(DEFAULT_WIDGET_ORDER);

export type HomeWidgetId =
  | "continue_activity"
  | "daily_gurbani"
  | "daily_kirtan"
  | "daily_history"
  | "interest_picks";

export const DEFAULT_HOME_WIDGET_ORDER: HomeWidgetId[] = [
  "continue_activity",
  "daily_gurbani",
  "daily_kirtan",
  "daily_history",
  "interest_picks",
];

export const HOME_WIDGET_LABELS: Record<HomeWidgetId, string> = {
  continue_activity: "Continue Reading, Learning & Listening",
  daily_gurbani: "Today's Gurbani",
  daily_kirtan: "Kirtan of the Day",
  daily_history: "In Sikh History",
  interest_picks: "Recommended For Your Interests",
};

export const VALID_HOME_WIDGET_IDS = new Set<HomeWidgetId>(
  DEFAULT_HOME_WIDGET_ORDER
);

export type EducationalInterestId =
  | "gurbani"
  | "history"
  | "gurmukhi"
  | "kirtan"
  | "matriarchs"
  | "foundations";

export const EDUCATIONAL_INTEREST_OPTIONS: {
  id: EducationalInterestId;
  label: string;
  description: string;
  href: string;
}[] = [
  {
    id: "gurbani",
    label: "Gurbani & Scriptural Study",
    description: "Sri Guru Granth Sahib Ji Angs, translations & Santhiya.",
    href: "/granths",
  },
  {
    id: "history",
    label: "Sikh History Timeline",
    description: "Chronological Panthic eras, primary sources & manuscripts.",
    href: "/history",
  },
  {
    id: "gurmukhi",
    label: "Gurmukhi Script Academy",
    description: "Painti Akhar canvas tracing, Matras & vocabulary.",
    href: "/gurmukhi",
  },
  {
    id: "kirtan",
    label: "Classical Raag Kirtan",
    description: "8-Pehar Gurmat Sangeet & verified ragi recordings.",
    href: "/granths?tab=kirtan",
  },
  {
    id: "matriarchs",
    label: "Matriarchs & Kaur Heritage",
    description: "Historical Bibi & Kaur leaders across Sikh generations.",
    href: "/matriarchs",
  },
  {
    id: "foundations",
    label: "Foundations & Pathways",
    description: "Structured introductory Sikhi lessons & terminology.",
    href: "/foundations#pathways",
  },
];

export const DEFAULT_EDUCATIONAL_INTERESTS: EducationalInterestId[] = [
  "gurbani",
  "history",
  "gurmukhi",
];

const VALID_EDUCATIONAL_INTEREST_IDS = new Set<EducationalInterestId>(
  EDUCATIONAL_INTEREST_OPTIONS.map((o) => o.id)
);

export interface GurbaniBookmarkItem {
  id: string;
  ang: number;
  label: string;
  shabad_line?: string;
  note?: string;
  folder: string;
  tags: string[];
  created_at: string;
}

export type SavedItemKind =
  | "article"
  | "resource"
  | "qna"
  | "event"
  | "granth"
  | "history"
  | "other";

export interface SavedWorkspaceItem {
  id: string;
  kind: SavedItemKind;
  title: string;
  href: string;
  subtitle?: string;
  folder: string;
  tags: string[];
  saved_at: string;
}

export interface KirtanPlaylistItem {
  id: string;
  title: string;
  description: string;
  track_ids: string[];
  updated_at: string;
}

export interface FollowedResearcherItem {
  uid: string;
  name: string;
  handle?: string;
  role?: string;
  tagline?: string;
  followed_at: string;
}

export interface PersonalNoteItem {
  id: string;
  title: string;
  body: string;
  target_href?: string;
  target_label?: string;
  folder: string;
  tags: string[];
  is_private: true;
  updated_at: string;
}

export interface ReadingHistoryItem {
  id: string;
  title: string;
  href: string;
  kind: string;
  viewed_at: string;
}

export interface WorkspaceLearningProgress {
  completed_topics: string[];
  last_ang_read?: number;
  articles_read_count: number;
  streak_days: number;
  goals_note: string;
}

export interface WorkspaceDashboardLayout {
  widget_order: WorkspaceWidgetId[];
  hidden_widgets: WorkspaceWidgetId[];
  compact_mode: boolean;
  home_widget_order?: HomeWidgetId[];
  home_hidden_widgets?: HomeWidgetId[];
  educational_interests?: EducationalInterestId[];
}

export interface NitnemCustomCollection {
  id: string;
  name: string;
  bani_ids: number[];
}

export interface NitnemReadingControls {
  script_mode: "pad_chhed" | "larivaar";
  font_size: "sm" | "md" | "lg" | "xl";
  line_spacing: "normal" | "relaxed" | "spacious";
  reading_width: "narrow" | "comfortable" | "wide";
  show_transliteration: boolean;
  show_english: boolean;
  show_punjabi_viakhia: boolean;
}

export interface NitnemHistoryEntry {
  bani_id: number;
  bani_title: string;
  section_index: number;
  visited_at: string;
}

export interface WorkspaceNitnemPrefs {
  tradition: "complete" | "comparative";
  custom_collections: NitnemCustomCollection[];
  last_position?: {
    bani_id: number;
    section_index: number;
    bani_title: string;
    updated_at: string;
  };
  reading_controls?: NitnemReadingControls;
  reading_history?: NitnemHistoryEntry[];
  reminder_enabled: boolean;
  reminder_time: string;
}

export interface SavedVocabularyItem {
  id: string;
  gurmukhi: string;
  transliteration?: string;
  meaning: string;
  source_ref?: string;
  ang?: number;
  saved_at: string;
}

export interface WorkspacePrivacySettings {
  record_reading_history: boolean;
  record_search_history: boolean;
  show_recent_searches: boolean;
}

export interface UserWorkspaceRecord {
  uid: string;
  gurbani_bookmarks: GurbaniBookmarkItem[];
  saved_items: SavedWorkspaceItem[];
  kirtan_playlists: KirtanPlaylistItem[];
  favourite_kirtan_ids: string[];
  followed_researchers: FollowedResearcherItem[];
  personal_notes: PersonalNoteItem[];
  reading_history: ReadingHistoryItem[];
  learning_progress: WorkspaceLearningProgress;
  dashboard_layout: WorkspaceDashboardLayout;
  privacy: WorkspacePrivacySettings;
  nitnem_prefs?: WorkspaceNitnemPrefs;
  saved_vocabulary?: SavedVocabularyItem[];
  updated_at: string;
}

export const MAX_WORKSPACE_BYTES = 400_000;
export const MAX_BOOKMARKS = 100;
export const MAX_SAVED_ITEMS = 100;
export const MAX_PLAYLISTS = 25;
export const MAX_FAV_KIRTAN = 100;
export const MAX_FOLLOWED_RESEARCHERS = 100;
export const MAX_PERSONAL_NOTES = 100;
export const MAX_READING_HISTORY = 100;
export const MAX_COMPLETED_TOPICS = 100;
export const MAX_VOCABULARY_ITEMS = 120;
export const MAX_NITNEM_COLLECTIONS = 15;

export function createDefaultUserWorkspace(uid = ""): UserWorkspaceRecord {
  return {
    uid,
    gurbani_bookmarks: [],
    saved_items: [],
    kirtan_playlists: [],
    favourite_kirtan_ids: [],
    followed_researchers: [],
    personal_notes: [],
    reading_history: [],
    learning_progress: {
      completed_topics: [],
      articles_read_count: 0,
      streak_days: 0,
      goals_note: "",
    },
    dashboard_layout: {
      widget_order: [...DEFAULT_WIDGET_ORDER],
      hidden_widgets: [],
      compact_mode: false,
      home_widget_order: [...DEFAULT_HOME_WIDGET_ORDER],
      home_hidden_widgets: [],
      educational_interests: [...DEFAULT_EDUCATIONAL_INTERESTS],
    },
    privacy: {
      record_reading_history: true,
      record_search_history: true,
      show_recent_searches: true,
    },
    nitnem_prefs: {
      tradition: "complete",
      custom_collections: [],
      reading_history: [],
      reminder_enabled: false,
      reminder_time: "05:30",
    },
    saved_vocabulary: [],
    updated_at: new Date().toISOString(),
  };
}

function cleanStr(val: unknown, maxLen: number, fallback = ""): string {
  if (typeof val !== "string") return fallback;
  return val.trim().slice(0, maxLen);
}

function cleanId(val: unknown, maxLen = 80): string {
  const s = cleanStr(val, maxLen);
  return s.replace(/[^\w\-:.]/g, "");
}

function cleanSafeHref(val: unknown): string {
  const raw = cleanStr(val, 400);
  if (!raw) return "/";
  const lower = raw.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("data:") ||
    lower.startsWith("vbscript:")
  ) {
    return "/";
  }
  if (raw.startsWith("/") || raw.startsWith("https://") || raw.startsWith("http://")) {
    return raw;
  }
  return "/";
}

function cleanTags(val: unknown, maxCount = 8): string[] {
  if (!Array.isArray(val)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of val) {
    const tag = cleanStr(item, 40);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= maxCount) break;
  }
  return out;
}

function cleanIso(val: unknown): string {
  if (typeof val === "string" && !Number.isNaN(Date.parse(val))) {
    return new Date(val).toISOString();
  }
  return new Date().toISOString();
}

export function sanitizeWidgetOrder(val: unknown): WorkspaceWidgetId[] {
  const raw = Array.isArray(val) ? val : [];
  const seen = new Set<WorkspaceWidgetId>();
  const ordered: WorkspaceWidgetId[] = [];
  for (const entry of raw) {
    if (typeof entry === "string" && VALID_WIDGET_IDS.has(entry as WorkspaceWidgetId)) {
      const id = entry as WorkspaceWidgetId;
      if (!seen.has(id)) {
        seen.add(id);
        ordered.push(id);
      }
    }
  }
  for (const def of DEFAULT_WIDGET_ORDER) {
    if (!seen.has(def)) ordered.push(def);
  }
  return ordered;
}

export function sanitizeHiddenWidgets(val: unknown): WorkspaceWidgetId[] {
  if (!Array.isArray(val)) return [];
  const out: WorkspaceWidgetId[] = [];
  const seen = new Set<WorkspaceWidgetId>();
  for (const entry of val) {
    if (typeof entry === "string" && VALID_WIDGET_IDS.has(entry as WorkspaceWidgetId)) {
      const id = entry as WorkspaceWidgetId;
      if (!seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  }
  return out;
}

export function sanitizeHomeWidgetOrder(val: unknown): HomeWidgetId[] {
  const raw = Array.isArray(val) ? val : [];
  const seen = new Set<HomeWidgetId>();
  const ordered: HomeWidgetId[] = [];
  for (const entry of raw) {
    if (
      typeof entry === "string" &&
      VALID_HOME_WIDGET_IDS.has(entry as HomeWidgetId)
    ) {
      const id = entry as HomeWidgetId;
      if (!seen.has(id)) {
        seen.add(id);
        ordered.push(id);
      }
    }
  }
  for (const def of DEFAULT_HOME_WIDGET_ORDER) {
    if (!seen.has(def)) ordered.push(def);
  }
  return ordered;
}

export function sanitizeHomeHiddenWidgets(val: unknown): HomeWidgetId[] {
  if (!Array.isArray(val)) return [];
  const out: HomeWidgetId[] = [];
  const seen = new Set<HomeWidgetId>();
  for (const entry of val) {
    if (
      typeof entry === "string" &&
      VALID_HOME_WIDGET_IDS.has(entry as HomeWidgetId)
    ) {
      const id = entry as HomeWidgetId;
      if (!seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  }
  return out;
}

export function sanitizeEducationalInterests(
  val: unknown
): EducationalInterestId[] {
  if (!Array.isArray(val)) return [...DEFAULT_EDUCATIONAL_INTERESTS];
  const out: EducationalInterestId[] = [];
  const seen = new Set<EducationalInterestId>();
  for (const entry of val) {
    if (
      typeof entry === "string" &&
      VALID_EDUCATIONAL_INTEREST_IDS.has(entry as EducationalInterestId)
    ) {
      const id = entry as EducationalInterestId;
      if (!seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  }
  return out;
}

const VALID_NITNEM_TRADITIONS = new Set<WorkspaceNitnemPrefs["tradition"]>([
  "complete",
  "comparative",
]);

export function sanitizeNitnemPrefs(
  val: unknown,
  fallback: WorkspaceNitnemPrefs = {
    tradition: "complete",
    custom_collections: [],
    reading_history: [],
    reminder_enabled: false,
    reminder_time: "05:30",
  }
): WorkspaceNitnemPrefs {
  if (!val || typeof val !== "object") return fallback;
  const obj = val as Record<string, unknown>;
  const rawTradition = typeof obj.tradition === "string" ? obj.tradition : "";
  const tradition: WorkspaceNitnemPrefs["tradition"] =
    VALID_NITNEM_TRADITIONS.has(rawTradition as WorkspaceNitnemPrefs["tradition"])
      ? (rawTradition as WorkspaceNitnemPrefs["tradition"])
      : fallback.tradition;

  const custom_collections: NitnemCustomCollection[] = [];
  const seenCols = new Set<string>();
  if (Array.isArray(obj.custom_collections)) {
    for (const rawCol of obj.custom_collections) {
      if (!rawCol || typeof rawCol !== "object") continue;
      const c = rawCol as Record<string, unknown>;
      const id = cleanId(c.id, 60) || `ncol-${custom_collections.length + 1}`;
      const name = cleanStr(c.name, 80);
      if (!name || seenCols.has(id)) continue;
      seenCols.add(id);
      const bani_ids = Array.isArray(c.bani_ids)
        ? Array.from(
            new Set(
              c.bani_ids
                .map((x) => Number(x))
                .filter((n) => Number.isInteger(n) && n > 0 && n <= 500)
            )
          ).slice(0, 30)
        : [];
      custom_collections.push({ id, name, bani_ids });
      if (custom_collections.length >= MAX_NITNEM_COLLECTIONS) break;
    }
  }

  let last_position = fallback.last_position;
  if (obj.last_position && typeof obj.last_position === "object") {
    const lp = obj.last_position as Record<string, unknown>;
    const baniId = Number(lp.bani_id);
    const secIdx = Number(lp.section_index);
    const baniTitle = cleanStr(lp.bani_title, 120);
    if (
      Number.isInteger(baniId) &&
      baniId > 0 &&
      Number.isInteger(secIdx) &&
      secIdx >= 1
    ) {
      last_position = {
        bani_id: baniId,
        section_index: secIdx,
        bani_title: baniTitle || `Bani #${baniId}`,
        updated_at: cleanIso(lp.updated_at),
      };
    }
  }

  const reminderTimeRaw = cleanStr(obj.reminder_time, 10);
  const reminder_time = /^\d{2}:\d{2}$/.test(reminderTimeRaw)
    ? reminderTimeRaw
    : fallback.reminder_time;

  let reading_controls = fallback.reading_controls;
  if (obj.reading_controls && typeof obj.reading_controls === "object") {
    const rc = obj.reading_controls as Record<string, unknown>;
    reading_controls = {
      script_mode: rc.script_mode === "larivaar" ? "larivaar" : "pad_chhed",
      font_size:
        rc.font_size === "sm" || rc.font_size === "md" || rc.font_size === "lg" || rc.font_size === "xl"
          ? rc.font_size
          : "lg",
      line_spacing:
        rc.line_spacing === "normal" || rc.line_spacing === "relaxed" || rc.line_spacing === "spacious"
          ? rc.line_spacing
          : "relaxed",
      reading_width:
        rc.reading_width === "narrow" || rc.reading_width === "comfortable" || rc.reading_width === "wide"
          ? rc.reading_width
          : "comfortable",
      show_transliteration:
        typeof rc.show_transliteration === "boolean" ? rc.show_transliteration : true,
      show_english:
        typeof rc.show_english === "boolean" ? rc.show_english : true,
      show_punjabi_viakhia:
        typeof rc.show_punjabi_viakhia === "boolean" ? rc.show_punjabi_viakhia : false,
    };
  }

  const reading_history: NitnemHistoryEntry[] = [];
  if (Array.isArray(obj.reading_history)) {
    for (const rawH of obj.reading_history) {
      if (!rawH || typeof rawH !== "object") continue;
      const h = rawH as Record<string, unknown>;
      const bid = Number(h.bani_id);
      const sec = Number(h.section_index);
      const title = cleanStr(h.bani_title, 120);
      if (Number.isInteger(bid) && bid > 0 && Number.isInteger(sec) && sec >= 1 && title) {
        reading_history.push({
          bani_id: bid,
          bani_title: title,
          section_index: sec,
          visited_at: cleanIso(h.visited_at),
        });
        if (reading_history.length >= 12) break;
      }
    }
  } else if (fallback.reading_history) {
    reading_history.push(...fallback.reading_history.slice(0, 12));
  }

  return {
    tradition,
    custom_collections,
    ...(last_position ? { last_position } : {}),
    ...(reading_controls ? { reading_controls } : {}),
    reading_history,
    reminder_enabled:
      typeof obj.reminder_enabled === "boolean"
        ? obj.reminder_enabled
        : fallback.reminder_enabled,
    reminder_time,
  };
}

export function sanitizeSavedVocabulary(val: unknown): SavedVocabularyItem[] {
  if (!Array.isArray(val)) return [];
  const out: SavedVocabularyItem[] = [];
  const seen = new Set<string>();
  for (const raw of val) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const gurmukhi = cleanStr(item.gurmukhi, 80);
    const meaning = cleanStr(item.meaning, 260);
    if (!gurmukhi) continue;
    const id = cleanId(item.id, 80) || `voc-${out.length + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const transliteration = cleanStr(item.transliteration, 80);
    const source_ref = cleanStr(item.source_ref, 140);
    const angRaw = Number(item.ang);
    out.push({
      id,
      gurmukhi,
      ...(transliteration ? { transliteration } : {}),
      meaning: meaning || "Saved Gurbani term",
      ...(source_ref ? { source_ref } : {}),
      ...(Number.isInteger(angRaw) && angRaw >= 1 && angRaw <= 1430
        ? { ang: angRaw }
        : {}),
      saved_at: cleanIso(item.saved_at),
    });
    if (out.length >= MAX_VOCABULARY_ITEMS) break;
  }
  return out;
}

export function sanitizeGurbaniBookmarks(val: unknown): GurbaniBookmarkItem[] {
  if (!Array.isArray(val)) return [];
  const out: GurbaniBookmarkItem[] = [];
  const seen = new Set<string>();
  for (const raw of val) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const angRaw = Number(item.ang);
    if (!Number.isInteger(angRaw) || angRaw < 1 || angRaw > 1430) continue;
    const id = cleanId(item.id) || `ang-${angRaw}-${out.length + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const label = cleanStr(item.label, 140) || `Ang ${angRaw}`;
    const shabad_line = cleanStr(item.shabad_line, 240);
    const note = cleanStr(item.note, 500);
    const folder = cleanStr(item.folder, 50) || "General";
    out.push({
      id,
      ang: angRaw,
      label,
      ...(shabad_line ? { shabad_line } : {}),
      ...(note ? { note } : {}),
      folder,
      tags: cleanTags(item.tags),
      created_at: cleanIso(item.created_at),
    });
    if (out.length >= MAX_BOOKMARKS) break;
  }
  return out;
}

const VALID_SAVED_KINDS = new Set<SavedItemKind>([
  "article",
  "resource",
  "qna",
  "event",
  "granth",
  "history",
  "other",
]);

export function sanitizeSavedItems(val: unknown): SavedWorkspaceItem[] {
  if (!Array.isArray(val)) return [];
  const out: SavedWorkspaceItem[] = [];
  const seen = new Set<string>();
  for (const raw of val) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const title = cleanStr(item.title, 180);
    if (!title) continue;
    const href = cleanSafeHref(item.href);
    const id = cleanId(item.id) || `saved-${out.length + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const kindRaw = cleanStr(item.kind, 24) as SavedItemKind;
    const kind: SavedItemKind = VALID_SAVED_KINDS.has(kindRaw) ? kindRaw : "other";
    const subtitle = cleanStr(item.subtitle, 240);
    out.push({
      id,
      kind,
      title,
      href,
      ...(subtitle ? { subtitle } : {}),
      folder: cleanStr(item.folder, 50) || "Reading List",
      tags: cleanTags(item.tags),
      saved_at: cleanIso(item.saved_at),
    });
    if (out.length >= MAX_SAVED_ITEMS) break;
  }
  return out;
}

export function sanitizeKirtanPlaylists(val: unknown): KirtanPlaylistItem[] {
  if (!Array.isArray(val)) return [];
  const out: KirtanPlaylistItem[] = [];
  const seen = new Set<string>();
  for (const raw of val) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const title = cleanStr(item.title, 120);
    if (!title) continue;
    const id = cleanId(item.id) || `playlist-${out.length + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const trackIdsRaw = Array.isArray(item.track_ids) ? item.track_ids : [];
    const trackIds: string[] = [];
    const trackSeen = new Set<string>();
    for (const t of trackIdsRaw) {
      const cleanT = cleanStr(t, 120);
      if (!cleanT || trackSeen.has(cleanT)) continue;
      trackSeen.add(cleanT);
      trackIds.push(cleanT);
      if (trackIds.length >= 100) break;
    }
    out.push({
      id,
      title,
      description: cleanStr(item.description, 320),
      track_ids: trackIds,
      updated_at: cleanIso(item.updated_at),
    });
    if (out.length >= MAX_PLAYLISTS) break;
  }
  return out;
}

export function sanitizeFavKirtanIds(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of val) {
    const clean = cleanStr(item, 120);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= MAX_FAV_KIRTAN) break;
  }
  return out;
}

export function sanitizeFollowedResearchers(val: unknown): FollowedResearcherItem[] {
  if (!Array.isArray(val)) return [];
  const out: FollowedResearcherItem[] = [];
  const seen = new Set<string>();
  for (const raw of val) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const uid = cleanId(item.uid, 128);
    const name = cleanStr(item.name, 120);
    if (!uid || !name || seen.has(uid)) continue;
    seen.add(uid);
    const handle = cleanStr(item.handle, 60);
    const role = cleanStr(item.role, 40);
    const tagline = cleanStr(item.tagline, 180);
    out.push({
      uid,
      name,
      ...(handle ? { handle } : {}),
      ...(role ? { role } : {}),
      ...(tagline ? { tagline } : {}),
      followed_at: cleanIso(item.followed_at),
    });
    if (out.length >= MAX_FOLLOWED_RESEARCHERS) break;
  }
  return out;
}

export function sanitizePersonalNotes(val: unknown): PersonalNoteItem[] {
  if (!Array.isArray(val)) return [];
  const out: PersonalNoteItem[] = [];
  const seen = new Set<string>();
  for (const raw of val) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const title = cleanStr(item.title, 160);
    const body = cleanStr(item.body, 3000);
    if (!title && !body) continue;
    const id = cleanId(item.id) || `note-${out.length + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const target_href = item.target_href ? cleanSafeHref(item.target_href) : "";
    const target_label = cleanStr(item.target_label, 120);
    out.push({
      id,
      title: title || "Untitled Note",
      body,
      ...(target_href ? { target_href } : {}),
      ...(target_label ? { target_label } : {}),
      folder: cleanStr(item.folder, 50) || "Personal Study",
      tags: cleanTags(item.tags),
      is_private: true,
      updated_at: cleanIso(item.updated_at),
    });
    if (out.length >= MAX_PERSONAL_NOTES) break;
  }
  return out;
}

export function sanitizeReadingHistory(val: unknown): ReadingHistoryItem[] {
  if (!Array.isArray(val)) return [];
  const out: ReadingHistoryItem[] = [];
  const seen = new Set<string>();
  for (const raw of val) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const title = cleanStr(item.title, 180);
    if (!title) continue;
    const href = cleanSafeHref(item.href);
    const id = cleanId(item.id) || `hist-${out.length + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      title,
      href,
      kind: cleanStr(item.kind, 40) || "page",
      viewed_at: cleanIso(item.viewed_at),
    });
    if (out.length >= MAX_READING_HISTORY) break;
  }
  return out;
}

export function sanitizeLearningProgress(
  val: unknown,
  existing: WorkspaceLearningProgress
): WorkspaceLearningProgress {
  if (!val || typeof val !== "object") return existing;
  const obj = val as Record<string, unknown>;
  const completed_topics = Array.isArray(obj.completed_topics)
    ? cleanTags(obj.completed_topics, MAX_COMPLETED_TOPICS)
    : existing.completed_topics;
  let last_ang_read = existing.last_ang_read;
  if (obj.last_ang_read !== undefined) {
    const n = Number(obj.last_ang_read);
    if (Number.isInteger(n) && n >= 1 && n <= 1430) {
      last_ang_read = n;
    } else if (obj.last_ang_read === null) {
      last_ang_read = undefined;
    }
  }
  const articles_read_count =
    typeof obj.articles_read_count === "number" &&
    Number.isFinite(obj.articles_read_count) &&
    obj.articles_read_count >= 0
      ? Math.min(100_000, Math.floor(obj.articles_read_count))
      : existing.articles_read_count;
  const streak_days =
    typeof obj.streak_days === "number" &&
    Number.isFinite(obj.streak_days) &&
    obj.streak_days >= 0
      ? Math.min(10_000, Math.floor(obj.streak_days))
      : existing.streak_days;
  const goals_note =
    obj.goals_note !== undefined
      ? cleanStr(obj.goals_note, 600)
      : existing.goals_note;

  return {
    completed_topics,
    ...(last_ang_read ? { last_ang_read } : {}),
    articles_read_count,
    streak_days,
    goals_note,
  };
}

export function normalizeWorkspaceDoc(
  uid: string,
  raw: Record<string, unknown> | null | undefined,
  updatedAtIso?: string
): UserWorkspaceRecord {
  const base = createDefaultUserWorkspace(uid);
  if (!raw || typeof raw !== "object") {
    return {
      ...base,
      updated_at: updatedAtIso || base.updated_at,
    };
  }
  const layoutRaw =
    raw.dashboard_layout && typeof raw.dashboard_layout === "object"
      ? (raw.dashboard_layout as Record<string, unknown>)
      : {};
  const privacyRaw =
    raw.privacy && typeof raw.privacy === "object"
      ? (raw.privacy as Record<string, unknown>)
      : {};

  return {
    uid,
    gurbani_bookmarks: sanitizeGurbaniBookmarks(raw.gurbani_bookmarks),
    saved_items: sanitizeSavedItems(raw.saved_items),
    kirtan_playlists: sanitizeKirtanPlaylists(raw.kirtan_playlists),
    favourite_kirtan_ids: sanitizeFavKirtanIds(raw.favourite_kirtan_ids),
    followed_researchers: sanitizeFollowedResearchers(raw.followed_researchers),
    personal_notes: sanitizePersonalNotes(raw.personal_notes),
    reading_history: sanitizeReadingHistory(raw.reading_history),
    learning_progress: sanitizeLearningProgress(
      raw.learning_progress,
      base.learning_progress
    ),
    dashboard_layout: {
      widget_order: sanitizeWidgetOrder(layoutRaw.widget_order),
      hidden_widgets: sanitizeHiddenWidgets(layoutRaw.hidden_widgets),
      compact_mode: Boolean(layoutRaw.compact_mode),
      home_widget_order:
        layoutRaw.home_widget_order !== undefined
          ? sanitizeHomeWidgetOrder(layoutRaw.home_widget_order)
          : [...DEFAULT_HOME_WIDGET_ORDER],
      home_hidden_widgets:
        layoutRaw.home_hidden_widgets !== undefined
          ? sanitizeHomeHiddenWidgets(layoutRaw.home_hidden_widgets)
          : [],
      educational_interests:
        layoutRaw.educational_interests !== undefined
          ? sanitizeEducationalInterests(layoutRaw.educational_interests)
          : [...DEFAULT_EDUCATIONAL_INTERESTS],
    },
    privacy: {
      record_reading_history:
        typeof privacyRaw.record_reading_history === "boolean"
          ? privacyRaw.record_reading_history
          : true,
      record_search_history:
        typeof privacyRaw.record_search_history === "boolean"
          ? privacyRaw.record_search_history
          : true,
      show_recent_searches:
        typeof privacyRaw.show_recent_searches === "boolean"
          ? privacyRaw.show_recent_searches
          : true,
    },
    nitnem_prefs: sanitizeNitnemPrefs(raw.nitnem_prefs, base.nitnem_prefs),
    saved_vocabulary: sanitizeSavedVocabulary(raw.saved_vocabulary),
    updated_at: updatedAtIso || cleanIso(raw.updated_at),
  };
}
