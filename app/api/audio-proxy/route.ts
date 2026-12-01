import { NextRequest } from "next/server";
import {
  AUDIO_PROXY_ALLOWED_HOSTS,
  createByteLimitedStream,
  isExcessiveContentLength,
  MAX_PROXY_MEDIA_BYTES,
  safeFetchWithRedirectValidation,
  validateProxyUrl,
} from "@/lib/proxy-security";
import { getClientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VERIFIED_TRACK_URLS: Record<string, string> = {
  // Puratan Kirtan Masters (Archive.org verified masters)
  vol1a: "https://archive.org/download/a-volume-1/A%20-%20volume%201.mp3",
  vol2a: "https://archive.org/download/a-volume-1/A%20-%20volume%202.mp3",
  vol1b: "https://archive.org/download/a-volume-1/B%20-%20volume%201.mp3",
  vol2b: "https://archive.org/download/a-volume-1/B%20-%20volume%202.mp3",
  // Classical Instrumentals & Ambient Reading Mode (Wikimedia / Archive.org public domain)
  sitar_alaap:
    "https://upload.wikimedia.org/wikipedia/commons/c/c8/Sitar_improvisation.ogg",
  tanpura_drone:
    "https://upload.wikimedia.org/wikipedia/commons/4/45/Tanpura_drone_C.ogg",
};

function resolveTargetUrl(req: NextRequest): { url: string; isLive: boolean } | null {
  const { searchParams } = req.nextUrl;
  const trackKey = searchParams.get("track");
  if (trackKey && VERIFIED_TRACK_URLS[trackKey]) {
    return {
      url: VERIFIED_TRACK_URLS[trackKey],
      isLive: false,
    };
  }

  const fileParam = searchParams.get("file");
  if (fileParam) {
    if (fileParam.includes("..") || fileParam.includes("/") || fileParam.includes("\\")) {
      return null;
    }
    return {
      url: `https://archive.org/download/a-volume-1/${encodeURIComponent(fileParam)}`,
      isLive: false,
    };
  }

  const rawUrl = searchParams.get("url");
  if (rawUrl) {
    const validated = validateProxyUrl(rawUrl, AUDIO_PROXY_ALLOWED_HOSTS);
    if (!validated) return null;
    return {
      url: validated.toString(),
      isLive: false,
    };
  }

  return {
    url: VERIFIED_TRACK_URLS.vol1a,
    isLive: false,
  };
}

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = rateLimit(`audio-proxy:${ip}`, 60, 60_000);
  if (!rl.ok) {
    return new Response("Too many audio requests. Please slow down.", {
      status: 429,
      headers: { "Retry-After": String(rl.retryAfter) },
    });
  }

  const resolved = resolveTargetUrl(req);
  if (!resolved) {
    return new Response("Invalid or non-whitelisted audio URL", { status: 400 });
  }

  const { url: targetUrl, isLive } = resolved;
  const rangeHeader = req.headers.get("range");
  const upstreamHeaders: Record<string, string> = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) LearnSikhiAudioProxy/2.1",
    Accept: "audio/*,*/*;q=0.9",
  };
  if (
    rangeHeader &&
    !isLive &&
    /^bytes=\d*-\d*(,\s*\d*-\d*)*$/i.test(rangeHeader.trim())
  ) {
    upstreamHeaders["Range"] = rangeHeader.trim();
  }
  if (isLive) {
    upstreamHeaders["Icy-MetaData"] = "0";
  }

  try {
    const upstreamRes = await safeFetchWithRedirectValidation(targetUrl, {
      allowedHosts: AUDIO_PROXY_ALLOWED_HOSTS,
      headers: upstreamHeaders,
      timeoutMs: 15_000,
      maxRedirects: 3,
    });

    if (isExcessiveContentLength(upstreamRes, MAX_PROXY_MEDIA_BYTES)) {
      return new Response("Upstream audio exceeds maximum allowed size", {
        status: 413,
      });
    }

    if (!upstreamRes.ok && upstreamRes.status !== 206) {
      return new Response("Upstream audio unavailable", {
        status:
          upstreamRes.status >= 400 && upstreamRes.status < 600
            ? upstreamRes.status
            : 502,
      });
    }

    const responseHeaders = new Headers();
    const upstreamType = upstreamRes.headers.get("content-type");
    responseHeaders.set(
      "Content-Type",
      upstreamType && upstreamType.includes("audio")
        ? upstreamType
        : "audio/mpeg"
    );
    responseHeaders.set("X-Content-Type-Options", "nosniff");

    if (isLive) {
      responseHeaders.set("Cache-Control", "no-cache, no-store, must-revalidate");
    } else {
      responseHeaders.set("Accept-Ranges", "bytes");
      responseHeaders.set("Cache-Control", "public, max-age=86400");
      const contentLength = upstreamRes.headers.get("content-length");
      if (contentLength) {
        responseHeaders.set("Content-Length", contentLength);
      }
      const contentRange = upstreamRes.headers.get("content-range");
      if (contentRange) {
        responseHeaders.set("Content-Range", contentRange);
      }
    }

    const safeBody = createByteLimitedStream(
      upstreamRes.body,
      MAX_PROXY_MEDIA_BYTES
    );

    return new Response(safeBody, {
      status: upstreamRes.status === 206 ? 206 : 200,
      headers: responseHeaders,
    });
  } catch {
    return new Response("Failed to stream upstream audio", { status: 502 });
  }
}
