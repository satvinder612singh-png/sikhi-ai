/**
 * Tiny in-memory sliding-window limiter. It is per server instance, so on
 * multi-instance Cloud Run / Firebase App Hosting treat it as a fast first-line
 * guard alongside CDN / Cloud Armor or a shared store if traffic scales.
 */
const hits = new Map<string, number[]>();

/**
 * Resolves the client IP used as a rate-limit key.
 *
 * `X-Forwarded-For` is `<client-supplied...>, <added by each trusted proxy>`.
 * Anything on the LEFT can be forged by the caller (so the left-most entry lets
 * an attacker mint a fresh bucket per request). Set `TRUSTED_PROXY_HOPS` to the
 * number of proxies that append to the header in front of this app (e.g. 1 for a
 * single Google front end) and the address that many entries from the RIGHT is
 * used instead. When unset the legacy left-most behaviour is kept so a wrong
 * guess can never collapse all users into one shared bucket; see
 * docs/security/lane-a-hotfix.md for how to verify and set it.
 */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    const hops = Number.parseInt(process.env.TRUSTED_PROXY_HOPS || "", 10);
    if (parts.length > 0) {
      const picked =
        Number.isInteger(hops) && hops > 0
          ? parts[Math.max(0, parts.length - hops)]
          : parts[0];
      if (picked) return picked.slice(0, 80);
    }
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 80);
  return "unknown";
}

export function rateLimit(key: string, limit = 8, windowMs = 60_000) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);

  if (recent.length >= limit) {
    hits.set(key, recent);
    return {
      ok: false,
      retryAfter: Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000)),
    };
  }

  recent.push(now);
  hits.set(key, recent);

  // Opportunistic cleanup so the map cannot grow without bound.
  if (hits.size > 5000) {
    for (const [k, v] of hits) {
      if (v.every((t) => now - t >= windowMs)) hits.delete(k);
    }
  }
  return { ok: true, retryAfter: 0 };
}

/** Test-only helper to clear in-memory buckets cleanly. */
export function _resetRateLimitBucketsForTests() {
  hits.clear();
}
