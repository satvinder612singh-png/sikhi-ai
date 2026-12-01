import dns from "node:dns/promises";
import net from "node:net";

/**
 * SSRF, DNS-rebinding, redirect, and streamed-size hardening helpers for media
 * and audio proxy routes.
 * Enforces HTTPS-only URLs, explicit hostname allowlists, private/metadata IP
 * blocking (both literal and post-DNS resolution), manual redirect validation,
 * request timeouts, and hard streamed byte limits even without Content-Length.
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

  // Block localhost, metadata hosts, and internal TLDs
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

  // Block all IPv6 literals (including ::1, fe80::, fc00::, ::ffff:127.0.0.1)
  if (host.includes(":")) {
    return true;
  }

  // Block all IPv4 literals (including 169.254.169.254, 127.0.0.1, 10/8, 172.16/12, 192.168/16)
  if (IPV4_RE.test(host)) {
    return true;
  }

  // Block integer/hex/octal IP tricks (e.g. 0x7f000001 or 2130706433)
  if (/^(?:0x[0-9a-f]+|\d+)$/i.test(host)) {
    return true;
  }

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

/**
 * Resolves DNS for a validated allowlisted hostname and rejects if ANY resolved
 * address falls into private, loopback, link-local, metadata, or reserved ranges.
 */
export async function verifyResolvedHostIsPublic(
  hostname: string,
  lookupFn: typeof dns.lookup = dns.lookup
): Promise<void> {
  const records = await lookupFn(hostname, { all: true, verbatim: true });
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error("DNS resolution returned no addresses");
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error("Resolved IP address is private or reserved");
    }
  }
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
    await verifyResolvedHostIsPublic(currentUrl.hostname, lookupFn);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetch(currentUrl.toString(), {
        method,
        headers,
        redirect: "manual",
        cache: "no-store",
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    const isRedirect =
      res.status === 301 ||
      res.status === 302 ||
      res.status === 303 ||
      res.status === 307 ||
      res.status === 308;

    if (!isRedirect) {
      return res;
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
