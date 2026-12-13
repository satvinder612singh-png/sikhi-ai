"use client";

import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { getFirebaseStorage } from "@/lib/firebase/client-storage";

export const MAX_SIKHSTACKS_COVER_BYTES = 3 * 1024 * 1024; // 3 MB
export const ALLOWED_COVER_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export interface CompressedCoverResult {
  blob: Blob;
  previewUrl: string;
  contentType: "image/jpeg" | "image/png" | "image/webp";
  safeName: string;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error("Could not read the selected cover image."));
    img.src = src;
  });
}

function sanitizeFilename(name: string, ext: string): string {
  const base = name
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${base || "cover"}.${ext}`;
}

/**
 * Validates (JPG/PNG/WebP, max 3MB) and compresses cover images client-side
 * up to 1600px wide while generating an instant preview ObjectURL.
 */
export async function compressSikhStacksCover(
  file: File
): Promise<CompressedCoverResult> {
  if (!ALLOWED_COVER_TYPES.has(file.type)) {
    throw new Error("Please select a JPG, PNG, or WebP cover image.");
  }
  if (file.size > MAX_SIKHSTACKS_COVER_BYTES) {
    throw new Error("Cover image must be 3 MB or smaller.");
  }

  const sourceUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(sourceUrl);
    const origW = img.naturalWidth || img.width || 1200;
    const origH = img.naturalHeight || img.height || 800;

    const maxW = 1600;
    const scale = origW > maxW ? maxW / origW : 1;
    const targetW = Math.max(1, Math.round(origW * scale));
    const targetH = Math.max(1, Math.round(origH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas image processing is unavailable.");
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const encode = (mime: string, quality: number) =>
      new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), mime, quality)
      );

    let finalType: "image/jpeg" | "image/png" | "image/webp" =
      file.type === "image/png" ? "image/png" : "image/webp";
    let blob = await encode(finalType, 0.86);

    if (!blob || (finalType === "image/webp" && blob.type !== "image/webp")) {
      finalType = "image/jpeg";
      blob = await encode(finalType, 0.86);
    }

    if (blob && blob.size > MAX_SIKHSTACKS_COVER_BYTES) {
      finalType = "image/jpeg";
      blob = await encode("image/jpeg", 0.72);
    }

    if (!blob || blob.size > MAX_SIKHSTACKS_COVER_BYTES) {
      throw new Error("Compressed cover still exceeds 3 MB. Try another file.");
    }

    const ext =
      finalType === "image/png"
        ? "png"
        : finalType === "image/webp"
          ? "webp"
          : "jpg";
    const previewUrl = URL.createObjectURL(blob);

    return {
      blob,
      previewUrl,
      contentType: finalType,
      safeName: sanitizeFilename(file.name, ext),
    };
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

/**
 * Compresses and uploads cover art to Firebase Storage at `sikhstacks/{uid}/{timestamp}_{filename}`.
 */
export async function uploadSikhStacksCoverImage(
  uid: string,
  file: File
): Promise<{ url: string; storagePath: string }> {
  const storage = getFirebaseStorage();
  if (!storage) {
    throw new Error("Firebase Storage is not configured.");
  }

  const { blob, previewUrl, contentType, safeName } =
    await compressSikhStacksCover(file);
  URL.revokeObjectURL(previewUrl);

  const storagePath = `sikhstacks/${uid}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  await uploadBytes(storageRef, blob, {
    contentType,
    cacheControl: "public,max-age=86400",
  });

  const url = await getDownloadURL(storageRef);
  return { url, storagePath };
}
