import dns from "node:dns/promises";
import https from "node:https";
import net from "node:net";
import { Readable } from "node:stream";

/**
 * SSRF, DNS-rebinding, redirect, and streamed-size hardening helpers for media
 * and audio proxy routes.
 *
 * Prevents DNS rebinding (TOCTOU) by resolving DNS once, verifying ALL returned
 * IPs are public, and pinning the TCP/TLS socket directly to the validated IP
 * via `node:https` custom `lookup` while preserving TLS SNI (`servername`) and
 * certificate hostname verification.
 */

export const MAX_PROXY_MEDIA_BYTES = 100 * 1024 * 1024; // 100 MB

export const MEDIA_STREAM_ALLOWED_HOSTS = [
  "drive.google.com",
  "docs.google.com",
  "drive.usercontent.google.com",
  "googleusercontent.com",
  "dropbox.com",
  "dl.dropboxusercontent.com",
  "archive.org",
  "commons.wikimedia.org",
  "thumb.wikimedia.org",
  "upload.wikimedia.org",
  "firebasestorage.googleapis.com",
] as const;

export const AUDIO_PROXY_ALLOWED_HOSTS = [
  "gurmatveechar.com",
  "archive.org",
  "upload.wikimedia.org",
  "sikhnet.com",
] as const;

const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!ip) return true;

  // Handle IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1 or ::ffff:169.254.169.254)
  if (ip.startsWith("::ffff:")) {
    const mapped = ip.slice(7);
    if (net.isIPv4(mapped)) {
      return isPrivateOrReservedIp(mapped);
    }
    return true;
  }

  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map((n) => Number(n));
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8 (unspecified)
    if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
    if (a === 127) return true; // 127.0.0.0/8 (loopback)
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
    if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 (benchmark)
    if (a >= 224) return true; // multicast & reserved
    return false;
  }

  if (net.isIPv6(ip)) {
    if (ip === "::" || ip === "::1") return true; // unspecified / loopback
    if (ip.startsWith("fc") || ip.startsWith("fd")) return true; // fc00::/7 (unique local)
    if (
      ip.startsWith("fe8") ||
      ip.startsWith("fe9") ||
      ip.startsWith("fea") ||
      ip.startsWith("feb")
    ) {
      return true; // fe80::/10 (link-local)
    }
    if (ip.startsWith("ff")) return true; // multicast
    return false;
  }

  return true;
}

export function isBlockedHostOrIp(rawHostname: string): boolean {
  const host = rawHostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return true;

  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal" ||
    host === "metadata"
  ) {
    return true;
  }

  if (host.includes(":")) return true;
  if (IPV4_RE.test(host)) return true;
  if (/^(?:0x[0-9a-f]+|\d+)$/i.test(host)) return true;

  return false;
}

export function isHostInAllowlist(
  hostname: string,
  allowedHosts: readonly string[]
): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host || isBlockedHostOrIp(host)) return false;

  return allowedHosts.some((allowed) => {
    const clean = allowed.trim().toLowerCase();
    return host === clean || host.endsWith(`.${clean}`);
  });
}

export function validateProxyUrl(
  rawUrl: string,
  allowedHosts: readonly string[]
): URL | null {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed || trimmed.length > 2048) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;
  if (parsed.port && parsed.port !== "443") return null;
  if (!isHostInAllowlist(parsed.hostname, allowedHosts)) return null;

  return parsed;
}

export interface ValidatedResolvedAddress {
  address: string;
  family: 4 | 6;
}

/**
 * Resolves DNS once for a validated allowlisted hostname, verifies EVERY
 * returned address is public, and returns the pinned IP to connect to directly.
 */
export async function verifyResolvedHostIsPublic(
  hostname: string,
  lookupFn: typeof dns.lookup = dns.lookup
): Promise<ValidatedResolvedAddress> {
  const records = await lookupFn(hostname, { all: true, verbatim: true });
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error("DNS resolution returned no addresses");
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error("Resolved IP address is private or reserved");
    }
  }
  const preferred = records.find((r) => r.family === 4) || records[0];
  return {
    address: preferred.address,
    family: preferred.family === 6 ? 6 : 4,
  };
}

export function isExcessiveContentLength(
  res: Response,
  maxBytes = MAX_PROXY_MEDIA_BYTES
): boolean {
  const raw = res.headers.get("content-length");
  if (!raw) return false;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > maxBytes;
}

/**
 * Wraps a ReadableStream to enforce a strict maximum streamed byte cap even
 * when upstream omits `Content-Length` (e.g. chunked transfer encoding).
 */
export function createByteLimitedStream(
  body: ReadableStream<Uint8Array> | null,
  maxBytes = MAX_PROXY_MEDIA_BYTES
): ReadableStream<Uint8Array> | null {
  if (!body) return null;
  let totalBytes = 0;
  const reader = body.getReader();

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          controller.close();
          return;
        }
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > maxBytes) {
            await reader.cancel("Streamed media exceeded maximum allowed size");
            controller.error(
              new Error("Streamed media exceeded maximum allowed size")
            );
            return;
          }
          controller.enqueue(value);
        }
      } catch (err) {
        controller.error(err);
      }
    },
    async cancel(reason) {
      try {
        await reader.cancel(reason);
      } catch {
        // ignore cancel errors
      }
    },
  });
}

/**
 * Performs a single HTTPS request pinned directly to the already-validated IP
 * address (no second DNS lookup possible), preserving TLS SNI and cert checks.
 */
function pinnedHttpsRequest(
  targetUrl: URL,
  pinned: ValidatedResolvedAddress,
  options: {
    headers: Record<string, string>;
    method: "GET" | "HEAD";
    timeoutMs: number;
  }
): Promise<Response> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const req = https.request(
      {
        protocol: "https:",
        hostname: targetUrl.hostname,
        port: 443,
        path: `${targetUrl.pathname}${targetUrl.search}`,
        method: options.method,
        servername: targetUrl.hostname,
        headers: {
          ...options.headers,
          Host: targetUrl.hostname,
        },
        lookup: (_hostname, lookupOpts, callback) => {
          if (typeof lookupOpts === "object" && lookupOpts && "all" in lookupOpts && lookupOpts.all) {
            (callback as unknown as (err: null, addrs: Array<{ address: string; family: number }>) => void)(
              null,
              [{ address: pinned.address, family: pinned.family }]
            );
          } else {
            callback(null, pinned.address, pinned.family);
          }
        },
      },
      (incoming) => {
        if (settled) {
          incoming.destroy();
          return;
        }
        settled = true;
        clearTimeout(timer);

        const headers = new Headers();
        for (const [k, v] of Object.entries(incoming.headers)) {
          if (v === undefined) continue;
          if (Array.isArray(v)) {
            for (const item of v) headers.append(k, item);
          } else {
            headers.set(k, v);
          }
        }

        const status = incoming.statusCode || 502;
        const isNullBodyStatus =
          status === 204 ||
          status === 205 ||
          status === 304 ||
          options.method === "HEAD";

        if (isNullBodyStatus) {
          incoming.resume();
          resolve(new Response(null, { status, headers }));
          return;
        }

        const webStream = Readable.toWeb(
          incoming
        ) as unknown as ReadableStream<Uint8Array>;
        resolve(new Response(webStream, { status, headers }));
      }
    );

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        req.destroy(new Error("Upstream proxy request timed out"));
        reject(new Error("Upstream proxy request timed out"));
      }
    }, options.timeoutMs);

    req.on("error", (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    });

    req.end();
  });
}

export async function safeFetchWithRedirectValidation(
  initialUrl: string,
  options: {
    allowedHosts: readonly string[];
    headers?: Record<string, string>;
    method?: "GET" | "HEAD";
    timeoutMs?: number;
    maxRedirects?: number;
    lookupFn?: typeof dns.lookup;
  }
): Promise<Response> {
  const {
    allowedHosts,
    headers = {},
    method = "GET",
    timeoutMs = 15_000,
    maxRedirects = 3,
    lookupFn = dns.lookup,
  } = options;

  let currentUrl = validateProxyUrl(initialUrl, allowedHosts);
  if (!currentUrl) {
    throw new Error("Disallowed proxy URL");
  }

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const pinned = await verifyResolvedHostIsPublic(
      currentUrl.hostname,
      lookupFn
    );

    const res = await pinnedHttpsRequest(currentUrl, pinned, {
      headers,
      method,
      timeoutMs,
    });

    const isRedirect =
      res.status === 301 ||
      res.status === 302 ||
      res.status === 303 ||
      res.status === 307 ||
      res.status === 308;

    if (!isRedirect) {
      return res;
    }

    // Drain/cancel redirect body before following next hop
    try {
      await res.body?.cancel();
    } catch {
      // ignore
    }

    if (hop === maxRedirects) {
      throw new Error("Too many upstream redirects");
    }

    const location = res.headers.get("location");
    if (!location) {
      throw new Error("Redirect missing Location header");
    }

    let resolvedRedirect: string;
    try {
      resolvedRedirect = new URL(location, currentUrl).toString();
    } catch {
      throw new Error("Malformed redirect URL");
    }

    const validatedNext = validateProxyUrl(resolvedRedirect, allowedHosts);
    if (!validatedNext) {
      throw new Error("Redirect target is not in allowlist");
    }
    currentUrl = validatedNext;
  }

  throw new Error("Too many upstream redirects");
}
