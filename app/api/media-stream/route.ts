import { NextRequest } from "next/server";
import { getSafeAdminDb, getVerifiedUserWithRole } from "@/lib/firebase/admin";
import { readApprovedFolio } from "@/lib/library-rights-server";
import { LIBRARY_IMAGE_CAP, reserveLibraryMedia } from "@/lib/library-media-budget";
import {
  createByteLimitedStream, isExcessiveContentLength, MEDIA_STREAM_ALLOWED_HOSTS,
  safeFetchWithRedirectValidation, validateProxyUrl,
} from "@/lib/proxy-security";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const safeId = /^[a-zA-Z0-9_:-]{1,160}$/;
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"]);

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const work = params.get("work") || "";
  const edition = params.get("edition") || "";
  if (!safeId.test(work) || !safeId.test(edition) || params.has("url") || params.has("driveId")) {
    return new Response("An approved catalogue edition is required.", { status: 400 });
  }
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user?.emailVerified || auth.isRestricted) {
    return new Response("A verified, unrestricted account is required.", { status: 403 });
  }
  const burst = rateLimit("folio-request:" + auth.user.id, 12, 60_000);
  if (!burst.ok) {
    return new Response("Too many folio requests.", { status: 429, headers: { "Retry-After": String(burst.retryAfter) } });
  }
  const { db } = getSafeAdminDb();
  if (!db) return new Response("Folio service unavailable.", { status: 503 });

  try {
    const rights = await readApprovedFolio(db, work, edition);
    const source = rights?.folio_url && validateProxyUrl(rights.folio_url, MEDIA_STREAM_ALLOWED_HOSTS);
    if (!rights || !source) return new Response("Approved folio unavailable.", { status: 404 });
    if (!await reserveLibraryMedia(db, auth.user.id)) {
      return new Response("Folio bandwidth allowance reached.", { status: 429, headers: { "Retry-After": "60" } });
    }

    const upstream = await safeFetchWithRedirectValidation(source.href, {
      allowedHosts: MEDIA_STREAM_ALLOWED_HOSTS,
      headers: { Accept: "image/jpeg,image/png,image/webp,image/avif,image/gif" },
      timeoutMs: 15_000,
      maxRedirects: 3,
    });
    const type = upstream.headers.get("content-type")?.split(";")[0].toLowerCase() || "";
    const oversized = isExcessiveContentLength(upstream, LIBRARY_IMAGE_CAP);
    if (upstream.status !== 200 || !imageTypes.has(type) || oversized) {
      await upstream.body?.cancel().catch(() => {});
      return new Response("Approved image unavailable or too large.", { status: oversized ? 413 : 502 });
    }
    const expires = Math.max(0, Math.min(60, Math.floor((Date.parse(rights.expires_at) - Date.now()) / 1000)));
    return new Response(createByteLimitedStream(upstream.body, LIBRARY_IMAGE_CAP), {
      headers: {
        "Content-Type": type,
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=" + expires,
        Vary: "Cookie, Authorization",
      },
    });
  } catch {
    return new Response("Unable to verify or serve the folio.", { status: 503 });
  }
}
