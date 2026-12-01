/**
 * SSRF & redirect-hardening helpers for media and audio proxy routes.
 * Enforces HTTPS-only URLs, explicit hostname allowlists, private/metadata IP
 * blocking, manual redirect validation, request timeouts, and size caps.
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

export function isExcessiveContentLength(
  res: Response,
  maxBytes = MAX_PROXY_MEDIA_BYTES
): boolean {
  const raw = res.headers.get("content-length");
  if (!raw) return false;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > maxBytes;
}

export async function safeFetchWithRedirectValidation(
  initialUrl: string,
  options: {
    allowedHosts: readonly string[];
    headers?: Record<string, string>;
    method?: "GET" | "HEAD";
    timeoutMs?: number;
    maxRedirects?: number;
  }
): Promise<Response> {
  const {
    allowedHosts,
    headers = {},
    method = "GET",
    timeoutMs = 15_000,
    maxRedirects = 3,
  } = options;

  let currentUrl = validateProxyUrl(initialUrl, allowedHosts);
  if (!currentUrl) {
    throw new Error("Disallowed proxy URL");
  }

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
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
