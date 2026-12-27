import { Timestamp, type Firestore } from "firebase-admin/firestore";
import { writeServerModerationLog } from "@/lib/firebase/admin";
import { cleanHidden, HIDEABLE_PAGES } from "@/lib/page-visibility";
import { VISIBILITY_DOC } from "@/lib/page-visibility-server";
import { addCacheEpochBumpToBatch, clearLocalPublicContentCache } from "@/lib/public-content-cache";
import { Refused, type Founder } from "./access";

const ref = (db: Firestore) => db.collection("site_settings").doc(VISIBILITY_DOC);
export const hiddenPages = async (db: Firestore) => { const snap = await ref(db).get(); return cleanHidden(snap.exists ? snap.data()?.hidden : undefined); };

export async function setPageHidden({ db, uid }: Founder, page: unknown, hide: unknown): Promise<string[]> {
  if (typeof page !== "string" || !HIDEABLE_PAGES.includes(page)) throw new Refused("That page cannot be hidden.");
  if (typeof hide !== "boolean") throw new Refused("Say whether to hide or show the page.");
  const before = await hiddenPages(db), hidden = HIDEABLE_PAGES.filter((p) => (p === page ? hide : before.includes(p)));
  const batch = db.batch();
  batch.set(ref(db), { hidden, updated_at: Timestamp.now(), updated_by: uid });
  addCacheEpochBumpToBatch(db, batch, "visual_cms");
  await batch.commit();
  clearLocalPublicContentCache("visual_cms");
  await writeServerModerationLog({ action: hide ? "founder_hide_page" : "founder_show_page", targetType: "page", targetId: page.slice(1), reason: hide ? `Hid the page ${page}` : `Showed the page ${page}`, moderatorUid: uid, moderatorName: "Founder", moderatorRole: "founder", reversible: true });
  return hidden;
}
