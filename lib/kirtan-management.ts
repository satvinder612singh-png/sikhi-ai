import { FieldValue, Timestamp, type WriteBatch } from "firebase-admin/firestore";
import { sanitizeSafeExternalUrl } from "@/lib/citations";
import type { VerifiedUserWithRole } from "@/lib/firebase/admin";

export function canManageKirtan(auth: VerifiedUserWithRole): boolean {
  return Boolean(
    auth.user?.emailVerified &&
      !auth.isRestricted &&
      (auth.isAdmin || auth.role === "sevadar" || auth.isPageEditor)
  );
}

export function canDeleteKirtan(auth: VerifiedUserWithRole): boolean {
  return auth.isAdmin && canManageKirtan(auth);
}

export function addKirtanAudit(
  db: FirebaseFirestore.Firestore,
  batch: WriteBatch,
  auth: VerifiedUserWithRole,
  action: string,
  id: string,
  reason: string,
  reversible = true
) {
  if (!auth.user) throw new Error("Verified audit actor required.");
  const log = db.collection("moderation_logs").doc();
  batch.create(log, {
    id: log.id,
    action: `kirtan_track_${action}`,
    target_type: "kirtan_tracks",
    target_id: id,
    reason: reason.slice(0, 500),
    moderator_uid: auth.user.id,
    moderator_name: (auth.user.email || auth.user.id).slice(0, 100),
    moderator_role: auth.role,
    reversible,
    created_at: Timestamp.now(),
  });
}

export class KirtanActionError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

// A short server-only lease serializes mutations that also move Storage objects.
// A crashed request can be recovered without leaving the track locked forever.
export async function lockKirtanTrack(
  ref: FirebaseFirestore.DocumentReference,
  operationId: string,
  replacementHash?: string
): Promise<FirebaseFirestore.DocumentData> {
  return ref.firestore.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new KirtanActionError("Kirtan track not found.", 404);
    const data = snap.data()!;
    if (data.operation_until?.toMillis?.() > Date.now()) {
      throw new KirtanActionError("Another change is in progress. Please retry shortly.", 409);
    }
    if (replacementHash) {
      if (data.content_sha256 === replacementHash) {
        throw new KirtanActionError("This recording already uses that exact audio.", 409);
      }
      const tracks = ref.parent;
      const [existing, pending] = await Promise.all([
        tx.get(tracks.where("content_sha256", "==", replacementHash).limit(1)),
        tx.get(tracks.where("pending_audio_sha256", "==", replacementHash)),
      ]);
      if (!existing.empty || pending.docs.some((doc) => doc.data().operation_until?.toMillis?.() > Date.now())) {
        throw new KirtanActionError("An identical audio recording already exists or is being saved.", 409);
      }
    }
    tx.update(ref, {
      operation_id: operationId,
      operation_until: Timestamp.fromMillis(Date.now() + 10 * 60_000),
      pending_audio_sha256: replacementHash || null,
    });
    return data;
  });
}

export const clearKirtanLock = () => ({
  operation_id: FieldValue.delete(),
  operation_until: FieldValue.delete(),
  pending_audio_sha256: FieldValue.delete(),
});

export async function releaseKirtanLock(
  ref: FirebaseFirestore.DocumentReference,
  operationId: string
) {
  await ref.firestore.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.data()?.operation_id === operationId) tx.update(ref, clearKirtanLock());
  });
}

export function hasPendingKirtanDuplicate(result: FirebaseFirestore.QuerySnapshot) {
  return result.docs.some((doc) => doc.data().operation_until?.toMillis?.() > Date.now());
}

const approvedAudioHosts =
  /(^|\.)(firebasestorage\.googleapis\.com|storage\.googleapis\.com|drive\.google\.com|archive\.org|gurmatveechar\.com|sikhnet\.com|upload\.wikimedia\.org)$/i;

export function isApprovedKirtanSource(url: string): boolean {
  if (/^\/(api\/kirtan-stream|audio)\/[a-z0-9_.-]+$/i.test(url) && !url.includes("..")) return true;
  const safe = sanitizeSafeExternalUrl(url);
  if (!safe) return false;
  const parsed = new URL(safe);
  if (parsed.protocol !== "https:" || !approvedAudioHosts.test(parsed.hostname)) return false;
  try {
    // An archive link must not bypass the managed recording lifecycle.
    return !/(^|\/)kirtan-(audio|hidden|staging)\//i.test(decodeURIComponent(parsed.pathname));
  } catch {
    return false;
  }
}

export async function reserveKirtanPublication(
  ref: FirebaseFirestore.DocumentReference,
  data: FirebaseFirestore.DocumentData
) {
  await ref.firestore.runTransaction(async (transaction) => {
    const tracks = ref.parent;
    if (data.content_sha256) {
      const [existing, pending] = await Promise.all([
        transaction.get(tracks.where("content_sha256", "==", data.content_sha256)),
        transaction.get(tracks.where("pending_audio_sha256", "==", data.content_sha256)),
      ]);
      if (existing.docs.some((doc) => doc.data().status !== "failed") ||
          hasPendingKirtanDuplicate(pending)) {
        throw new KirtanActionError("An identical audio recording is already in the library.", 409);
      }
    }
    transaction.create(ref, data);
  });
}
