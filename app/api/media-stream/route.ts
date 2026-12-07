import { NextRequest } from "next/server";
import {
  createByteLimitedStream,
  isExcessiveContentLength,
  MAX_PROXY_MEDIA_BYTES,
  MEDIA_STREAM_ALLOWED_HOSTS,
  safeFetchWithRedirectValidation,
  validateProxyUrl,
} from "@/lib/proxy-security";
import { getClientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_DRIVE_ID_RE = /^[a-zA-Z0-9_-]{8,128}$/;

function extractGoogleDriveFileId(input: string): string | null {
  const trimmed = (input || "").trim();
  if (!trimmed) return null;

  // Bare Drive ID
  if (/^[a-zA-Z0-9_-]{20,128}$/.test(trimmed) && !trimmed.includes("http")) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host !== "drive.google.com" &&
      host !== "docs.google.com" &&
      host !== "drive.usercontent.google.com"
    ) {
      return null;
    }
    const idParam = parsed.searchParams.get("id");
    if (idParam && VALID_DRIVE_ID_RE.test(idParam)) return idParam;

    const match = parsed.pathname.match(/\/(?:file\/d|d|open)\/([a-zA-Z0-9_-]{8,128})/);
    if (match?.[1]) return match[1];
  } catch {
    return null;
  }

  return null;
}

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = rateLimit(`media-stream:${ip}`, 40, 60_000);
  if (!rl.ok) {
    return new Response("Too many media requests. Please slow down.", {
      status: 429,
      headers: { "Retry-After": String(rl.retryAfter) },
    });
  }

  const rawUrl = (req.nextUrl.searchParams.get("url") || "").trim();
  const driveIdParam = (req.nextUrl.searchParams.get("driveId") || "").trim();

  if (driveIdParam && !VALID_DRIVE_ID_RE.test(driveIdParam)) {
    return new Response("Invalid Google Drive file ID", { status: 400 });
  }

  const fileId = driveIdParam || extractGoogleDriveFileId(rawUrl);

  let targetUrl = "";
  if (fileId) {
    targetUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
  } else if (rawUrl) {
    const validated = validateProxyUrl(rawUrl, MEDIA_STREAM_ALLOWED_HOSTS);
    if (!validated) {
      return new Response("Disallowed or non-HTTPS media URL", { status: 400 });
    }
    targetUrl = validated.toString();
  }

  if (!targetUrl) {
    return new Response("Missing url or driveId parameter", { status: 400 });
  }

  const rangeHeader = req.headers.get("range");
  const upstreamHeaders: Record<string, string> = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) LearnSikhiMediaProxy/2.0",
    Accept: "image/*,audio/*,application/pdf,*/*;q=0.8",
  };
  if (rangeHeader && /^bytes=\d*-\d*(,\s*\d*-\d*)*$/i.test(rangeHeader.trim())) {
    upstreamHeaders["Range"] = rangeHeader.trim();
  }

  try {
    let upstreamRes = await safeFetchWithRedirectValidation(targetUrl, {
      allowedHosts: MEDIA_STREAM_ALLOWED_HOSTS,
      headers: upstreamHeaders,
      timeoutMs: 15_000,
      maxRedirects: 3,
    });

    const contentType = upstreamRes.headers.get("content-type") || "";
    if (fileId && contentType.toLowerCase().includes("text/html")) {
      const directContentUrl = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fileId)}&export=download&confirm=t`;
      upstreamRes = await safeFetchWithRedirectValidation(directContentUrl, {
        allowedHosts: MEDIA_STREAM_ALLOWED_HOSTS,
        headers: upstreamHeaders,
        timeoutMs: 15_000,
        maxRedirects: 3,
      });
    }

    if (isExcessiveContentLength(upstreamRes, MAX_PROXY_MEDIA_BYTES)) {
      return new Response("Upstream media exceeds maximum allowed size", {
        status: 413,
      });
    }

    if (!upstreamRes.ok && upstreamRes.status !== 206) {
      return new Response("Upstream media stream unavailable", {
        status:
          upstreamRes.status >= 400 && upstreamRes.status < 600
            ? upstreamRes.status
            : 502,
      });
    }

    const headers = new Headers();
    const resType = upstreamRes.headers.get("content-type");
    headers.set(
      "Content-Type",
      resType && !resType.includes("text/html") ? resType : "audio/mpeg"
    );
    headers.set("Accept-Ranges", "bytes");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set(
      "Cache-Control",
      "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400"
    );

    const contentRange = upstreamRes.headers.get("content-range");
    if (contentRange) headers.set("Content-Range", contentRange);

    const contentLength = upstreamRes.headers.get("content-length");
    if (contentLength) headers.set("Content-Length", contentLength);

    const status =
      rangeHeader && upstreamRes.status === 206
        ? 206
        : upstreamRes.status === 206
          ? 206
          : 200;

    const safeBody = createByteLimitedStream(
      upstreamRes.body,
      MAX_PROXY_MEDIA_BYTES
    );

    return new Response(safeBody, {
      status,
      headers,
    });
  } catch {
    return new Response("Failed to stream remote media", { status: 502 });
  }
}
