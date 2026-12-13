import { connectStorageEmulator, getStorage, type FirebaseStorage } from "firebase/storage";
import { getFirebaseApp, shouldUseLocalEmulators } from "@/lib/firebase/client";

/** Firebase file storage for the browser. Kept separate so only pages that upload files load it. */
let cachedStorage: FirebaseStorage | null = null;
let storageEmulatorConnected = false;

export function getFirebaseStorage(): FirebaseStorage | null {
  const appInstance = getFirebaseApp();
  if (!appInstance) return null;
  if (!cachedStorage) {
    cachedStorage = getStorage(appInstance);
  }
  if (shouldUseLocalEmulators() && !storageEmulatorConnected) {
    try {
      connectStorageEmulator(cachedStorage, "127.0.0.1", 9199);
      storageEmulatorConnected = true;
    } catch {
      // already connected
    }
  }
  return cachedStorage;
}

