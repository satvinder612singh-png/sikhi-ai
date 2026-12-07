import { sanitizeSafeExternalUrl } from "@/lib/citations";

export const STUDY_CIRCLES_COL = "study_circles";
export const MAX_CIRCLES_PER_HOST = 10;
export const MAX_CIRCLE_MEMBERS = 100;
export const MAX_THREADS = 50;
export const MAX_READING_ITEMS = 40;
export const MAX_SESSIONS = 20;
export const MAX_ANNOUNCEMENTS = 15;
export const MAX_CIRCLE_DOC_BYTES = 250_000;

export type StudyCircleCategory =
  | "gurbani_nitnem"
  | "sikh_history"
  | "gurmukhi"
  | "historical_granths"
  | "academic_research"
  | "university_society"
  | "raag_kirtan";

export const STUDY_CIRCLE_CATEGORIES: {
  id: StudyCircleCategory;
  labelEn: string;
  labelPa: string;
}[] = [
  { id: "gurbani_nitnem", labelEn: "Gurbani & Nitnem", labelPa: "ਗੁਰਬਾਣੀ ਤੇ ਨਿਤਨੇਮ" },
  { id: "sikh_history", labelEn: "Sikh History", labelPa: "ਸਿੱਖ ਇਤਿਹਾਸ" },
  { id: "gurmukhi", labelEn: "Gurmukhi Learning", labelPa: "ਗੁਰਮੁਖੀ ਸਿਖਲਾਈ" },
  { id: "historical_granths", labelEn: "Historical Granths", labelPa: "ਇਤਿਹਾਸਕ ਗ੍ਰੰਥ" },
  { id: "academic_research", labelEn: "Academic Research", labelPa: "ਅਕਾਦਮਿਕ ਖੋਜ" },
  { id: "university_society", labelEn: "University Sikh Societies", labelPa: "ਯੂਨੀਵਰਸਿਟੀ ਸਿੱਖ ਸੁਸਾਇਟੀਆਂ" },
  { id: "raag_kirtan", labelEn: "Raag Kirtan", labelPa: "ਰਾਗ ਕੀਰਤਨ" },
];

export const VALID_STUDY_CIRCLE_CATEGORIES = new Set<StudyCircleCategory>(
  STUDY_CIRCLE_CATEGORIES.map((c) => c.id)
);

export interface StudyCircleMemberRef {
  uid: string;
  display_name: string;
  role: string;
  joined_at: string;
}

export interface StudyCircleThreadMessage {
  id: string;
  author_uid: string;
  author_name: string;
  author_badge?: string;
  title?: string;
  body: string;
  created_at: string;
}

export interface StudyCircleReadingItem {
  id: string;
  title: string;
  citation?: string;
  href?: string;
  added_by_uid: string;
  added_by_name: string;
  added_by_badge?: string;
  added_at: string;
}

export interface StudyCircleSession {
  id: string;
  title: string;
  scheduled_for: string;
  format: "online" | "in_person" | "hybrid";
  notes?: string;
  created_by_uid: string;
}

export interface StudyCircleAnnouncement {
  id: string;
  title: string;
  body: string;
  posted_by_uid: string;
  posted_by_name: string;
  created_at: string;
}

export interface SocietyCommitteeRole {
  role: string;
  holder_name: string;
}

export interface SocietyProfile {
  institution: string;
  campus_city: string;
  website_url: string;
  verified_society: boolean;
  committee_roles: SocietyCommitteeRole[];
  partner_circle_ids: string[];
}

export interface StudyCircleRecord {
  id: string;
  title: string;
  category: StudyCircleCategory;
  description: string;
  visibility: "public" | "private";
  approval_required: boolean;
  host_uid: string;
  host_name: string;
  host_badge?: string;
  member_uids: string[];
  members: StudyCircleMemberRef[];
  pending_uids: string[];
  pending_members: StudyCircleMemberRef[];
  threads: StudyCircleThreadMessage[];
  reading_list: StudyCircleReadingItem[];
  sessions: StudyCircleSession[];
  announcements: StudyCircleAnnouncement[];
  tags: string[];
  society_profile?: SocietyProfile;
  created_at: string;
  updated_at: string;
}

export interface StudyCircleDirectorySummary {
  id: string;
  title: string;
  category: StudyCircleCategory;
  description: string;
  visibility: "public" | "private";
  approval_required: boolean;
  host_uid: string;
  host_name: string;
  host_badge?: string;
  member_count: number;
  threads_count: number;
  reading_count: number;
  sessions_count: number;
  is_member: boolean;
  is_pending: boolean;
  is_host: boolean;
  tags: string[];
  society_profile?: SocietyProfile;
  updated_at: string;
}

export function cleanCircleText(val: unknown, maxLen: number): string {
  if (typeof val !== "string") return "";
  return val.replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, maxLen);
}

export function sanitizeCircleHref(val: unknown): string {
  if (typeof val !== "string") return "";
  const trimmed = val.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/")) {
    return /^\/(?![\/\\])[^\\\u0000-\u001F\u007F]*$/.test(trimmed) || trimmed === "/"
      ? trimmed.slice(0, 300)
      : "";
  }
  return sanitizeSafeExternalUrl(trimmed) || "";
}

export function sanitizeCircleTags(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of val) {
    const t = cleanCircleText(raw, 40);
    if (!t) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= 10) break;
  }
  return out;
}

export function sanitizeSocietyProfile(
  val: unknown,
  allowVerifiedFlag: boolean,
  preservedVerified = false
): SocietyProfile | undefined {
  if (!val || typeof val !== "object") return undefined;
  const raw = val as Record<string, unknown>;
  const institution = cleanCircleText(raw.institution, 120);
  const campus_city = cleanCircleText(raw.campus_city, 100);
  const website_url =
    typeof raw.website_url === "string"
      ? sanitizeSafeExternalUrl(raw.website_url.trim()) || ""
      : "";

  const committee_roles: SocietyCommitteeRole[] = [];
  if (Array.isArray(raw.committee_roles)) {
    for (const item of raw.committee_roles) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      const role = cleanCircleText(obj.role, 60);
      const holder_name = cleanCircleText(obj.holder_name, 80);
      if (role && holder_name) {
        committee_roles.push({ role, holder_name });
      }
      if (committee_roles.length >= 8) break;
    }
  }

  const partner_circle_ids: string[] = [];
  if (Array.isArray(raw.partner_circle_ids)) {
    const seen = new Set<string>();
    for (const pid of raw.partner_circle_ids) {
      const cleaned = cleanCircleText(pid, 60);
      if (!cleaned || seen.has(cleaned)) continue;
      seen.add(cleaned);
      partner_circle_ids.push(cleaned);
      if (partner_circle_ids.length >= 8) break;
    }
  }

  if (
    !institution &&
    !campus_city &&
    !website_url &&
    committee_roles.length === 0 &&
    partner_circle_ids.length === 0
  ) {
    return undefined;
  }

  return {
    institution,
    campus_city,
    website_url,
    verified_society: allowVerifiedFlag
      ? Boolean(raw.verified_society)
      : preservedVerified,
    committee_roles,
    partner_circle_ids,
  };
}

export function toStudyCircleSummary(
  circle: StudyCircleRecord,
  viewerUid?: string | null
): StudyCircleDirectorySummary {
  const isHost = Boolean(viewerUid && circle.host_uid === viewerUid);
  const isMember = Boolean(
    viewerUid && (isHost || circle.member_uids.includes(uidForCheck(viewerUid)))
  );
  const isPending = Boolean(viewerUid && circle.pending_uids.includes(viewerUid));

  return {
    id: circle.id,
    title: circle.title,
    category: circle.category,
    description: circle.description,
    visibility: circle.visibility,
    approval_required: circle.approval_required,
    host_uid: circle.host_uid,
    host_name: circle.host_name,
    host_badge: circle.host_badge,
    member_count: circle.member_uids.length,
    threads_count: circle.threads.length,
    reading_count: circle.reading_list.length,
    sessions_count: circle.sessions.length,
    is_member: isMember,
    is_pending: isPending,
    is_host: isHost,
    tags: circle.tags,
    ...(circle.society_profile ? { society_profile: circle.society_profile } : {}),
    updated_at: circle.updated_at,
  };
}

function uidForCheck(uid: string): string {
  return uid;
}
