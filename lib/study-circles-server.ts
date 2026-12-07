import { serializeTimestamp } from "@/lib/firebase/admin";
import {
  VALID_STUDY_CIRCLE_CATEGORIES,
  cleanCircleText,
  sanitizeCircleTags,
  sanitizeSocietyProfile,
  type StudyCircleCategory,
  type StudyCircleRecord,
} from "@/lib/study-circles";

export async function resolveActorDisplayName(
  db: FirebaseFirestore.Firestore,
  uid: string,
  email?: string | null
): Promise<string> {
  try {
    const profSnap = await db.collection("profiles").doc(uid).get();
    const d = profSnap.data() as Record<string, unknown> | undefined;
    const raw =
      cleanCircleText(d?.display_name, 80) ||
      cleanCircleText(
        (d?.sangat_profile as Record<string, unknown> | undefined)?.display_name,
        80
      );
    if (raw) return raw;
  } catch {
    // non-fatal fallback
  }
  const handle = (email || "").split("@")[0]?.trim();
  return cleanCircleText(handle, 60) || "Sangat Member";
}

export function docToStudyCircle(
  id: string,
  data: Record<string, unknown>
): StudyCircleRecord {
  const categoryRaw = String(
    data.category || "gurbani_nitnem"
  ) as StudyCircleCategory;
  const category = VALID_STUDY_CIRCLE_CATEGORIES.has(categoryRaw)
    ? categoryRaw
    : "gurbani_nitnem";
  const visibility: "public" | "private" =
    data.visibility === "private" ? "private" : "public";
  const hostUid = String(data.host_uid || "");
  const rawMemberUids = Array.isArray(data.member_uids)
    ? data.member_uids.map(String)
    : [];
  const memberUids = Array.from(
    new Set([hostUid, ...rawMemberUids].filter(Boolean))
  );

  const societyProfile =
    category === "university_society"
      ? sanitizeSocietyProfile(data.society_profile, true)
      : undefined;

  return {
    id: String(data.id || id),
    title: cleanCircleText(data.title, 120) || "Untitled Study Circle",
    category,
    description: cleanCircleText(data.description, 1000),
    visibility,
    approval_required: Boolean(data.approval_required),
    host_uid: hostUid,
    host_name: cleanCircleText(data.host_name, 80) || "Sangat Host",
    host_badge:
      typeof data.host_badge === "string" ? data.host_badge : undefined,
    member_uids: memberUids,
    members: Array.isArray(data.members)
      ? (data.members as StudyCircleRecord["members"])
      : [],
    pending_uids: Array.isArray(data.pending_uids)
      ? data.pending_uids.map(String)
      : [],
    pending_members: Array.isArray(data.pending_members)
      ? (data.pending_members as StudyCircleRecord["pending_members"])
      : [],
    threads: Array.isArray(data.threads)
      ? (data.threads as StudyCircleRecord["threads"])
      : [],
    reading_list: Array.isArray(data.reading_list)
      ? (data.reading_list as StudyCircleRecord["reading_list"])
      : [],
    sessions: Array.isArray(data.sessions)
      ? (data.sessions as StudyCircleRecord["sessions"])
      : [],
    announcements: Array.isArray(data.announcements)
      ? (data.announcements as StudyCircleRecord["announcements"])
      : [],
    tags: sanitizeCircleTags(data.tags),
    ...(societyProfile ? { society_profile: societyProfile } : {}),
    created_at: serializeTimestamp(data.created_at),
    updated_at: serializeTimestamp(data.updated_at || data.created_at),
  };
}
