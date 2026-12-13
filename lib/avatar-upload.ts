"use client";

import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytes,
} from "firebase/storage";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase/client-db";
import { getFirebaseStorage } from "@/lib/firebase/client-storage";

export const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB
export const ALLOWED_AVATAR_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export interface ResizedAvatarResult {
  blob: Blob;
  previewUrl: string;
  contentType: "image/jpeg" | "image/png" | "image/webp";
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode the selected image."));
    img.src = src;
  });
}

/**
 * Validates (JPG/PNG/WebP, <= 2MB) and center-crops/resizes to max 512x512 on a client canvas.
 */
export async function resizeAvatarFile(
  file: File,
  maxDimension = 512
): Promise<ResizedAvatarResult> {
  if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
    throw new Error("Please choose a JPG, PNG, or WebP image.");
  }
  if (file.size > MAX_AVATAR_BYTES) {
    throw new Error("Profile photo must be 2 MB or smaller.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const width = img.naturalWidth || img.width || maxDimension;
    const height = img.naturalHeight || img.height || maxDimension;

    const side = Math.min(width, height);
    const sx = Math.max(0, Math.floor((width - side) / 2));
    const sy = Math.max(0, Math.floor((height - side) / 2));
    const targetSize = Math.min(maxDimension, side);

    const canvas = document.createElement("canvas");
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Browser image processing is unavailable.");
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);

    const targetMime: "image/webp" | "image/jpeg" | "image/png" =
      file.type === "image/png" ? "image/png" : "image/webp";

    const encode = (mime: string, quality: number) =>
      new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), mime, quality)
      );

    let blob = await encode(targetMime, 0.88);
    let finalType: "image/jpeg" | "image/png" | "image/webp" = targetMime;

    if (!blob || (finalType === "image/webp" && blob.type !== "image/webp")) {
      blob = await encode("image/jpeg", 0.88);
      finalType = "image/jpeg";
    }

    if (!blob) {
      throw new Error("Failed to compress profile photo.");
    }

    if (blob.size > MAX_AVATAR_BYTES) {
      const smaller = await encode("image/jpeg", 0.72);
      if (smaller && smaller.size <= MAX_AVATAR_BYTES) {
        blob = smaller;
        finalType = "image/jpeg";
      } else {
        throw new Error("Processed image still exceeds 2 MB. Try a smaller photo.");
      }
    }

    const previewUrl = URL.createObjectURL(blob);
    return { blob, previewUrl, contentType: finalType };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Resizes, uploads to Firebase Storage at `avatars/{uid}/profile`, and persists
 * `avatar_url` (+ synced `sangat_profile.custom_avatar_data_url`) on `profiles/{uid}`.
 */
export async function uploadProfileAvatar({
  uid,
  file,
  displayName,
  bio,
}: {
  uid: string;
  file: File;
  displayName?: string;
  bio?: string;
}): Promise<string> {
  const storage = getFirebaseStorage();
  if (!storage) {
    throw new Error("Firebase Storage is not configured.");
  }

  const { blob, previewUrl, contentType } = await resizeAvatarFile(file);
  URL.revokeObjectURL(previewUrl);

  const storageRef = ref(storage, `avatars/${uid}/profile`);
  await uploadBytes(storageRef, blob, {
    contentType,
    cacheControl: "public,max-age=3600",
  });
  const baseUrl = await getDownloadURL(storageRef);
  const versionedUrl = `${baseUrl}${baseUrl.includes("?") ? "&" : "?"}v=${Date.now()}`;

  const db = getFirebaseDb();
  if (db) {
    await setDoc(
      doc(db, "profiles", uid),
      {
        id: uid,
        display_name: (displayName || "Sangat Member").slice(0, 100),
        bio: (bio || "").slice(0, 1000),
        avatar_url: versionedUrl,
        sangat_profile: {
          custom_avatar_data_url: versionedUrl,
          updated_at: serverTimestamp(),
        },
        updated_at: serverTimestamp(),
      },
      { merge: true }
    );
  }

  return versionedUrl;
}

/**
 * Clears the custom uploaded photo from Firebase Storage & `profiles/{uid}`.
 */
export async function clearProfileAvatar({
  uid,
  displayName,
  bio,
}: {
  uid: string;
  displayName?: string;
  bio?: string;
}): Promise<void> {
  const storage = getFirebaseStorage();
  if (storage) {
    try {
      await deleteObject(ref(storage, `avatars/${uid}/profile`));
    } catch {
      // Ignore if no object exists yet
    }
  }

  const db = getFirebaseDb();
  if (db) {
    await setDoc(
      doc(db, "profiles", uid),
      {
        id: uid,
        display_name: (displayName || "Sangat Member").slice(0, 100),
        bio: (bio || "").slice(0, 1000),
        avatar_url: null,
        sangat_profile: {
          custom_avatar_data_url: null,
          updated_at: serverTimestamp(),
        },
        updated_at: serverTimestamp(),
      },
      { merge: true }
    );
  }
}
