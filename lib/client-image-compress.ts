/**
 * High-readability client-side image compression for Samagam flyers and Sangat Lounge photos.
 *
 * - Preserves text sharpness on posters/flyers (up to 1600px, quality 0.88).
 * - Preserves animated GIFs untouched.
 * - Prefers WebP when supported by the browser (falls back to JPEG).
 * - Never degrades image quality by returning a larger file: if compression does
 *   not reduce size (or fails), the original File is returned unchanged.
 */

export type CompressionPreset = "flyer" | "lounge";

const PRESETS: Record<
  CompressionPreset,
  { maxDimension: number; quality: number; skipBelowBytes: number }
> = {
  // Posters & flyers contain Gurmukhi/English venue text — keep high resolution & crispness
  flyer: { maxDimension: 1600, quality: 0.88, skipBelowBytes: 250 * 1024 },
  // Sangat Lounge photos — crisp viewing with fast mobile loading
  lounge: { maxDimension: 1400, quality: 0.85, skipBelowBytes: 200 * 1024 },
};

function canEncodeWebp(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const c = document.createElement("canvas");
    return c.toDataURL("image/webp").startsWith("data:image/webp");
  } catch {
    return false;
  }
}

export async function compressUploadImage(
  file: File,
  preset: CompressionPreset
): Promise<File> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return file;
  }

  // Never touch animated GIFs or non-image files
  const mime = (file.type || "").toLowerCase();
  if (!mime.startsWith("image/") || mime === "image/gif" || mime === "image/svg+xml") {
    return file;
  }

  const cfg = PRESETS[preset];
  if (file.size <= cfg.skipBelowBytes) {
    return file;
  }

  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Image decode failed"));
        el.src = objectUrl;
      });

      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;
      if (!srcW || !srcH) return file;

      const scale = Math.min(1, cfg.maxDimension / Math.max(srcW, srcH));
      const dstW = Math.max(1, Math.round(srcW * scale));
      const dstH = Math.max(1, Math.round(srcH * scale));

      const canvas = document.createElement("canvas");
      canvas.width = dstW;
      canvas.height = dstH;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, dstW, dstH);

      const targetMime = canEncodeWebp() ? "image/webp" : "image/jpeg";
      const targetExt = targetMime === "image/webp" ? "webp" : "jpg";

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), targetMime, cfg.quality)
      );

      if (!blob || blob.size >= file.size * 0.95) {
        return file;
      }

      const baseName = file.name.replace(/\.[^/.]+$/, "") || "upload";
      return new File([blob], `${baseName}.${targetExt}`, {
        type: targetMime,
        lastModified: Date.now(),
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return file;
  }
}
