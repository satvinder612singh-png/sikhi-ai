import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import crypto from "node:crypto";
import { getDownloadURL, getStorage } from "firebase-admin/storage";
import {
  getFirebaseAdminApp,
  getVerifiedUserWithRole,
} from "@/lib/firebase/admin";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FOLDER_PREFIX = "site-media";
const ALLOWED_MIME_MAP: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

function sanitizeSegment(raw: string, fallback: string): string {
  const clean = raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return clean || fallback;
}

export async function POST(req: Request) {
  const authRole = await getVerifiedUserWithRole(req);
  const currentUser = authRole.user;
  const isFounderAdmin = authRole.isAdmin;

  if (!currentUser) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required to upload images." },
      { status: 401 }
    );
  }

  // Per-user upload throttle (admins get a higher ceiling for bulk curation).
  const uploadLimit = rateLimit(
    `upload-image:${currentUser.id}`,
    isFounderAdmin ? 60 : 12,
    60_000
  );
  if (!uploadLimit.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many uploads. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(uploadLimit.retryAfter) } }
    );
  }

  if (authRole.isRestricted && !isFounderAdmin) {
    return NextResponse.json(
      { ok: false, error: "Account is currently restricted from uploading media." },
      { status: 403 }
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid multipart form upload." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { ok: false, error: "No image file provided." },
      { status: 400 }
    );
  }

  const EXT_FALLBACK_MAP: Record<string, string> = {
    jpg: "jpg",
    jpeg: "jpg",
    png: "png",
    webp: "webp",
    gif: "gif",
    avif: "avif",
  };
  const nameExt = (file.name || "").split(".").pop()?.toLowerCase() || "";
  const extFromMime =
    ALLOWED_MIME_MAP[file.type.toLowerCase()] ||
    (!file.type && nameExt ? EXT_FALLBACK_MAP[nameExt] : undefined);
  if (!extFromMime) {
    return NextResponse.json(
      {
        ok: false,
        error: `Unsupported image type "${file.type || nameExt || "unknown"}". Please upload JPG, PNG, WebP, GIF, or AVIF.`,
      },
      { status: 400 }
    );
  }

  if (file.size > 10 * 1024 * 1024) {
    return NextResponse.json(
      { ok: false, error: "Image exceeds 10 MB maximum size." },
      { status: 400 }
    );
  }

  const folder = sanitizeSegment(
    String(formData.get("folder") || "uploads"),
    "uploads"
  );
  if (folder === "flyers" && !isFounderAdmin && !authRole.canManageFlyers) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Forbidden: Only verified organizers, page editors, sevadars, or founders can upload Samagam flyers.",
      },
      { status: 403 }
    );
  }
  if (folder === "heritage-frames" && !isFounderAdmin && !authRole.isPageEditor) {
    return NextResponse.json(
      {
        ok: false,
        error: "Forbidden: Admin or Page Editor privileges required.",
      },
      { status: 403 }
    );
  }
  const recordId = sanitizeSegment(
    String(formData.get("recordId") || "media"),
    "media"
  );
  const timestamp = Date.now();
  const storagePath = `${FOLDER_PREFIX}/${folder}/${recordId}-${timestamp}.${extFromMime}`;
  const downloadToken = crypto.randomUUID();

  try {
    const configuredBucket = (
      process.env.FIREBASE_STORAGE_BUCKET ||
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
      ""
    ).trim();
    const bucket =
      configuredBucket && !configuredBucket.startsWith("REPLACE_WITH_")
        ? getStorage(getFirebaseAdminApp()).bucket(configuredBucket)
        : getStorage(getFirebaseAdminApp()).bucket();
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const fileRef = bucket.file(storagePath);
    await fileRef.save(buffer, {
      resumable: false,
      metadata: {
        contentType: file.type,
        cacheControl: "public, max-age=31536000",
        metadata: {
          firebaseStorageDownloadTokens: downloadToken,
          // Recorded so later cleanup can verify the requester owns the object.
          ownerUid: currentUser.id,
        },
      },
    });

    let publicUrl: string;
    try {
      const downloadUrl = await getDownloadURL(fileRef);
      publicUrl = `${downloadUrl}${downloadUrl.includes("?") ? "&" : "?"}v=${timestamp}`;
    } catch {
      const encodedPath = encodeURIComponent(storagePath);
      publicUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodedPath}?alt=media&token=${downloadToken}&v=${timestamp}`;
    }

    try {
      revalidatePath("/", "layout");
      revalidatePath("/articles");
      revalidatePath("/sangat");
      revalidatePath("/foundations");
      revalidatePath("/granths");
      revalidatePath("/matriarchs");
      revalidatePath("/admin");
    } catch {
      // ignore if outside request context
    }

    return NextResponse.json(
      {
        ok: true,
        bucket: bucket.name,
        path: storagePath,
        url: publicUrl,
        publicUrl,
        version: timestamp,
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store, max-age=0" },
      }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unexpected image upload failure.";
    console.error("[/api/upload-image] Firebase Storage upload error:", message);
    return NextResponse.json(
      { ok: false, error: "Image upload failed. Please try again." },
      { status: 500 }
    );
  }
}
