import { NextRequest } from "next/server";
import { getSafeAdminDb } from "@/lib/firebase/admin";
import {
  VALID_DRIVE_ID_RE,
  decideStream,
  driveIdFromRecordUrl,
  sanitizeRangeHeader,
  type DriveFileMeta,
} from "@/lib/kirtan-stream-policy";
import { getClientIp, rateLimit } from "@/lib/rate-limit";
import { isPublicKirtanEnabled } from "@/lib/public-feature-gates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SITE_STATE_KEY = "learnsikhi_global_site_frames_v1";
const META_TTL_MS = 10 * 60_000;
const REGISTERED_TTL_MS = 5 * 60_000;
const MAX_META_CACHE = 500;

const metaCache = new Map<string, { at: number; meta: DriveFileMeta | null }>();
let registeredCache: { at: number; ids: Set<string> } | null = null;

function stripQuotes(raw: string): string {
  return raw.trim().replace(/^["']|["']$/g, "").trim();
}

function configuredFolderId(): string {
  const cleaned = stripQuotes(
    process.env.KIRTAN_DRIVE_FOLDER_ID ||
      process.env.NEXT_PUBLIC_KIRTAN_DRIVE_FOLDER_ID ||
      process.env.GOOGLE_DRIVE_FOLDER_ID ||
      ""
  );
  const m =
    cleaned.match(/\/folders\/([a-zA-Z0-9_-]{8,128})/) ||
    cleaned.match(/[?&]id=([a-zA-Z0-9_-]{8,128})/);
  return m?.[1] || cleaned;
}

function driveApiKey(): string {
  return stripQuotes(
    process.env.KIRTAN_DRIVE_API_KEY ||
      process.env.GOOGLE_DRIVE_API_KEY ||
      process.env.NEXT_PUBLIC_GOOGLE_DRIVE_API_KEY ||
      ""
  );
}

/** Drive ids of recordings the Founder/Sevadars registered (cached, ~2 reads / 5 min). */
async function loadRegisteredDriveIds(): Promise<Set<string>> {
  if (registeredCache && Date.now() - registeredCache.at < REGISTERED_TTL_MS) {
    return registeredCache.ids;
  }
  const ids = new Set<string>();
  const { db } = getSafeAdminDb();
  if (db) {
    try {
      const snap = await db
        .collection("kirtan_tracks")
        .where("status", "==", "published")
        .where("source_kind", "==", "google_drive")
        .limit(250)
        .get();
      snap.docs.forEach((d) => {
        const id = driveIdFromRecordUrl(d.data()?.audio_url);
        if (id) ids.add(id);
      });
    } catch {
      // fail closed: unregistered files simply stay blocked
    }
    try {
      const state = await db.collection("site_state").doc(SITE_STATE_KEY).get();
      const tracks = state.data()?.value?.kirtanTracks;
      if (Array.isArray(tracks)) {
        for (const t of tracks.slice(0, 500)) {
          const id = driveIdFromRecordUrl((t as { sourceUrl?: unknown })?.sourceUrl);
          if (id) ids.add(id);
        }
      }
    } catch {
      // ignore
    }
  }
  registeredCache = { at: Date.now(), ids };
  return ids;
}

async function loadDriveMeta(fileId: string, apiKey: string): Promise<DriveFileMeta | null> {
  const hit = metaCache.get(fileId);
  if (hit && Date.now() - hit.at < META_TTL_MS) return hit.meta;

  let meta: DriveFileMeta | null = null;
  try {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        fileId
      )}?fields=id,name,mimeType,size,parents&supportsAllDrives=true&key=${encodeURIComponent(
        apiKey
      )}`,
      { cache: "no-store" }
    );
    if (res.ok) meta = (await res.json()) as DriveFileMeta;
  } catch {
    meta = null;
  }
  if (metaCache.size >= MAX_META_CACHE) metaCache.clear();
  metaCache.set(fileId, { at: Date.now(), meta });
  return meta;
}

async function proxyDriveAudio(
  req: NextRequest,
  context: { params: Promise<{ fileId: string }> },
  isHead: boolean
): Promise<Response> {
  if (!isPublicKirtanEnabled()) {
    return new Response("Audio not available", {
      status: 404,
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  }
  const { fileId } = await context.params;
  const cleanId = (fileId || "").trim();

  if (!VALID_DRIVE_ID_RE.test(cleanId)) {
    return new Response("Invalid audio file id", { status: 400 });
  }

  // Players issue many Range requests per track, so the ceiling is generous but
  // still bounds scripted bulk downloading from a single address.
  const limit = rateLimit(`kirtan-stream:${getClientIp(req)}`, 120, 60_000);
  if (!limit.ok) {
    return new Response("Too many requests", {
      status: 429,
      headers: { "Retry-After": String(limit.retryAfter) },
    });
  }

  const apiKey = driveApiKey();
  if (!apiKey) {
    return new Response("Audio streaming is not available right now", {
      status: 503,
    });
  }

  const meta = await loadDriveMeta(cleanId, apiKey);
  const registeredIds = await loadRegisteredDriveIds();
  const decision = decideStream(meta, {
    allowedFolderId: configuredFolderId(),
    registeredIds,
    fileId: cleanId,
  });
  if (!decision.ok) {
    // Deliberately identical wording for every refusal: do not reveal whether an
    // arbitrary Drive id exists or what kind of file it is.
    return new Response("Audio not available", { status: decision.status === 413 ? 413 : 404 });
  }

  const driveUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
    cleanId
  )}?alt=media&supportsAllDrives=true&key=${encodeURIComponent(apiKey)}`;

  const upstreamHeaders = new Headers();
  const range = sanitizeRangeHeader(req.headers.get("range"));
  if (range) upstreamHeaders.set("Range", range);

  let upstream: Response;
  try {
    upstream = await fetch(driveUrl, {
      method: isHead ? "HEAD" : "GET",
      headers: upstreamHeaders,
      redirect: "follow",
      cache: "no-store",
    });
  } catch {
    return new Response("Audio not available", { status: 502 });
  }

  if (!upstream.ok && upstream.status !== 206) {
    return new Response("Audio not available", {
      status: upstream.status === 416 ? 416 : 502,
    });
  }

  const responseHeaders = new Headers();
  // Content-Type comes from VERIFIED metadata, never from the upstream response.
  responseHeaders.set("Content-Type", decision.contentType);
  responseHeaders.set("X-Content-Type-Options", "nosniff");
  responseHeaders.set("Content-Security-Policy", "sandbox; default-src 'none'");
  responseHeaders.set(
    "Accept-Ranges",
    upstream.headers.get("accept-ranges") || "bytes"
  );

  const contentLength = upstream.headers.get("content-length");
  if (contentLength) responseHeaders.set("Content-Length", contentLength);
  const contentRange = upstream.headers.get("content-range");
  if (contentRange) responseHeaders.set("Content-Range", contentRange);

  responseHeaders.set("Cache-Control", "public, max-age=3600");

  return new Response(isHead ? null : upstream.body, {
    status: upstream.status === 206 ? 206 : 200,
    headers: responseHeaders,
  });
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ fileId: string }> }
) {
  return proxyDriveAudio(req, context, false);
}

export async function HEAD(
  req: NextRequest,
  context: { params: Promise<{ fileId: string }> }
) {
  return proxyDriveAudio(req, context, true);
}
