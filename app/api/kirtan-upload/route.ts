import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { getDownloadURL, getStorage } from "firebase-admin/storage";
import {
  getFirebaseAdminApp,
  getVerifiedSessionUser,
  verifyFounderAdminHeader,
} from "@/lib/firebase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const FOLDER_PREFIX = "kirtan-audio";
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB

function sanitizeSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/\.[^/.]+$/, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64) || "kirtan-shabad"
  );
}

export async function POST(req: Request) {
  const isHeaderAdmin = verifyFounderAdminHeader(req);
  const { isAdmin: isSessionAdmin } = await getVerifiedSessionUser(req);
  if (!isHeaderAdmin && !isSessionAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart/form-data payload" },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  const rawTitle = String(formData.get("title") || "").trim();
  const rawGurmukhi = String(formData.get("gurmukhi") || "").trim();
  const rawRagi =
    String(formData.get("ragi") || "").trim() || "Hazoori Ragi Jatha";
  const rawRaag = String(formData.get("raag") || "").trim() || "Raag Asa";
  const rawPehar = String(formData.get("pehar") || "").trim() || "All Pehars";
  const rawDuration =
    String(formData.get("duration") || "").trim() || "Custom Kirtan";
  const directUrl = String(formData.get("sourceUrl") || "").trim();

  if (!rawTitle && !(file instanceof File)) {
    return NextResponse.json(
      { error: "Please attach an audio file or provide a Shabad title and URL." },
      { status: 400 }
    );
  }

  let publicUrl = directUrl;
  let storagePath: string | null = null;
  let bucketName = FOLDER_PREFIX;

  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Audio file exceeds the 50 MB limit." },
        { status: 413 }
      );
    }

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
      bucketName = bucket.name;
      const extMatch = file.name.match(/\.([a-z0-9]+)$/i);
      const ext = extMatch ? extMatch[1].toLowerCase() : "mp3";
      const slug = sanitizeSlug(rawTitle || file.name);
      storagePath = `${FOLDER_PREFIX}/tracks/${Date.now()}-${slug}.${ext}`;
      const downloadToken = crypto.randomUUID();

      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      const fileRef = bucket.file(storagePath);
      await fileRef.save(buffer, {
        resumable: false,
        metadata: {
          contentType:
            file.type || (ext === "m4a" ? "audio/mp4" : "audio/mpeg"),
          cacheControl: "public, max-age=31536000",
          metadata: {
            firebaseStorageDownloadTokens: downloadToken,
          },
        },
      });

      try {
        publicUrl = await getDownloadURL(fileRef);
      } catch {
        const encodedPath = encodeURIComponent(storagePath);
        publicUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodedPath}?alt=media&token=${downloadToken}`;
      }
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? `Storage error: ${err.message}`
              : "Failed to upload audio to Firebase Cloud Storage.",
        },
        { status: 500 }
      );
    }
  }

  if (!publicUrl) {
    return NextResponse.json(
      {
        error: "Please select an MP3/M4A file or paste a streaming audio URL.",
      },
      { status: 400 }
    );
  }

  const finalTitle =
    rawTitle ||
    (file instanceof File
      ? file.name.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ").trim()
      : "Sacred Shabad Kirtan");

  const track = {
    id: `kirtan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: finalTitle,
    gurmukhi: rawGurmukhi || "ਗੁਰਬਾਣੀ ਕੀਰਤਨ",
    ragi: rawRagi,
    raag: rawRaag.includes("•")
      ? rawRaag
      : `${rawRaag}${rawPehar && rawPehar !== "All Pehars" ? ` • ${rawPehar}` : ""}`,
    pehar: rawPehar,
    sourceUrl: publicUrl,
    duration: rawDuration,
    storagePath,
    createdAt: new Date().toISOString(),
  };

  return NextResponse.json({
    ok: true,
    bucket: bucketName,
    url: publicUrl,
    publicUrl,
    track,
  });
}
