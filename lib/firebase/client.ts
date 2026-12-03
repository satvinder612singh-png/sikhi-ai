import {
  getApp,
  getApps,
  initializeApp,
  type FirebaseApp,
  type FirebaseOptions,
} from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import {
  connectFirestoreEmulator,
  getFirestore,
  type Firestore,
} from "firebase/firestore";
import {
  connectStorageEmulator,
  getStorage,
  type FirebaseStorage,
} from "firebase/storage";

const firebaseConfig: FirebaseOptions = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() || undefined,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() || undefined,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || undefined,
  storageBucket:
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() || undefined,
  messagingSenderId:
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() || undefined,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() || undefined,
};

function isConfiguredValue(val?: string): boolean {
  return Boolean(val && !val.startsWith("REPLACE_WITH_"));
}

export const isFirebaseConfigured = Boolean(
  isConfiguredValue(firebaseConfig.apiKey) &&
    isConfiguredValue(firebaseConfig.projectId) &&
    isConfiguredValue(firebaseConfig.appId)
);

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;
let cachedStorage: FirebaseStorage | null = null;

/**
 * Returns the singleton client FirebaseApp, or null when NEXT_PUBLIC_FIREBASE_*
 * environment variables are not configured.
 */
export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured) return null;
  if (!cachedApp) {
    cachedApp =
      getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  return cachedApp;
}

let authEmulatorConnected = false;
let firestoreEmulatorConnected = false;
let storageEmulatorConnected = false;

function shouldUseLocalEmulators(): boolean {
  if (typeof window === "undefined") return false;
  if (process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== "1") return false;
  return (
    window.location.hostname === "127.0.0.1" ||
    window.location.hostname === "localhost"
  );
}

export function getFirebaseAuth(): Auth | null {
  const appInstance = getFirebaseApp();
  if (!appInstance) return null;
  if (!cachedAuth) {
    cachedAuth = getAuth(appInstance);
  }
  if (shouldUseLocalEmulators() && !authEmulatorConnected) {
    try {
      connectAuthEmulator(cachedAuth, "http://127.0.0.1:9099", {
        disableWarnings: true,
      });
      authEmulatorConnected = true;
    } catch {
      // already connected
    }
  }
  return cachedAuth;
}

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

export const firebaseApp: FirebaseApp | null = getFirebaseApp();
export const firebaseAuth: Auth | null = getFirebaseAuth();
export const firebaseDb: Firestore | null = getFirebaseDb();
export const firebaseStorage: FirebaseStorage | null = getFirebaseStorage();
