import { createHash } from "node:crypto";

export const LIBRARY_IMAGE_CAP = 6 * 1024 * 1024;

export async function reserveLibraryMedia(
  db: FirebaseFirestore.Firestore,
  uid: string,
  now = Date.now()
): Promise<boolean> {
  const collection = db.collection("library_media_budget");
  const member = collection.doc("account-" + createHash("sha256").update(uid).digest("hex"));
  const global = collection.doc("global");
  const times = { minute: Math.floor(now / 60_000), quarterHour: Math.floor(now / 900_000), day: Math.floor(now / 86_400_000) };
  const usage = (data: FirebaseFirestore.DocumentData | undefined, key: keyof typeof times) => {
    const value = data?.[key];
    return value?.window === times[key] && Number.isSafeInteger(value.bytes) ? value.bytes : 0;
  };
  return db.runTransaction(async transaction => {
    const [memberState, globalState] = await transaction.getAll(member, global);
    const quarterHour = usage(memberState.data(), "quarterHour") + LIBRARY_IMAGE_CAP;
    const minute = usage(globalState.data(), "minute") + LIBRARY_IMAGE_CAP;
    const day = usage(globalState.data(), "day") + LIBRARY_IMAGE_CAP;
    if (quarterHour > 4 * LIBRARY_IMAGE_CAP || minute > 8 * LIBRARY_IMAGE_CAP || day > 32 * LIBRARY_IMAGE_CAP) return false;
    transaction.set(member, { quarterHour: { window: times.quarterHour, bytes: quarterHour } });
    transaction.set(global, {
      minute: { window: times.minute, bytes: minute },
      day: { window: times.day, bytes: day },
    });
    return true;
  });
}
