import { connectFirestoreEmulator, getFirestore, type Firestore } from "firebase/firestore";
import { getFirebaseApp, shouldUseLocalEmulators } from "@/lib/firebase/client";

/** Firestore for the browser. Kept separate from sign-in so only pages that use the database load it. */
let cachedDb: Firestore | null = null;
let firestoreEmulatorConnected = false;

export function getFirebaseDb(): Firestore | null {
  const appInstance = getFirebaseApp();
  if (!appInstance) return null;
  if (!cachedDb) {
    cachedDb = getFirestore(appInstance);
  }
  if (shouldUseLocalEmulators() && !firestoreEmulatorConnected) {
    try {
      connectFirestoreEmulator(cachedDb, "127.0.0.1", 8080);
      firestoreEmulatorConnected = true;
    } catch {
      // already connected
    }
  }
  return cachedDb;
}

