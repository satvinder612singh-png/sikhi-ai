import { createHash } from "node:crypto";
import { synthesizeWorkEditions } from "@/lib/book-reader";
import type { PuratanLibraryWorkRecord } from "@/lib/puratan-library";
import { validateEditionRights } from "@/lib/library-rights";
import type { VerifiedUserWithRole } from "@/lib/firebase/admin";
import { docToLibraryWork } from "@/lib/puratan-library-server";
import { DEFAULT_PURATAN_WORKS } from "@/lib/puratan-library";

export function canReviewEditionRights(auth: VerifiedUserWithRole): boolean {
  if (!auth.user?.emailVerified || auth.isRestricted) return false;
  if (auth.isAdmin) return true;
  return auth.role === "sevadar" && (process.env.LIBRARY_RIGHTS_REVIEWER_UIDS || "")
    .split(",").map(uid => uid.trim()).includes(auth.user.id);
}

export function editionRightsRef(db: FirebaseFirestore.Firestore, workId: string, editionId: string) {
  const key = createHash("sha256").update(JSON.stringify([workId, editionId])).digest("hex");
  return db.collection("library_edition_rights").doc(key);
}

export async function projectEditionRights(db: FirebaseFirestore.Firestore | null, work: PuratanLibraryWorkRecord) {
  const editions = synthesizeWorkEditions(work);
  if (!db || work.status !== "approved" || !editions.length) {
    return { ...work, editions, transcription_permitted: false };
  }
  const snapshots = await db.getAll(...editions.map(edition => editionRightsRef(db, work.id, edition.id)));
  const projected = editions.map((edition, index) => {
    const snap = snapshots[index];
    const raw = snap.data();
    const rights = validateEditionRights(raw, edition.source_url);
    if (snap.exists && (!rights || raw?.revoked === true || raw?.embed_url !== (edition.embed_url || null))) {
      return {
        ...edition,
        licensing_status: "external_reference_only" as const,
        embed_url: null,
        rights_restricted: true,
      };
    }
    if (!rights) return edition;
    return { ...edition, rights: { ...rights, reviewed_by_uid: "catalogue-review" } };
  });
  return { ...work, editions: projected, transcription_permitted: projected.some(edition => edition.rights?.permissions.transcribe) };
}

export async function readApprovedFolio(db: FirebaseFirestore.Firestore, workId: string, editionId: string) {
  const [workSnapshot, rightsSnapshot] = await db.getAll(
    db.collection("puratan_library").doc(workId), editionRightsRef(db, workId, editionId)
  );
  const work = workSnapshot.exists
    ? docToLibraryWork(workSnapshot.id, workSnapshot.data() || {})
    : DEFAULT_PURATAN_WORKS.find(item => item.id === workId);
  if (work?.status !== "approved") return null;
  const edition = synthesizeWorkEditions(work).find(item => item.id === editionId);
  if (!edition) return null;
  const raw = rightsSnapshot.data();
  if (raw?.embed_url !== (edition.embed_url || null)) return null;
  const rights = validateEditionRights(raw, edition.source_url);
  return rights?.folio_url && rights.permissions.render ? rights : null;
}
