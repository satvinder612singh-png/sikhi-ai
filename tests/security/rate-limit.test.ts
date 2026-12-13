import { afterEach, describe, expect, it } from "vitest";
import { _resetRateLimitBucketsForTests, getClientIp, rateLimit } from "@/lib/rate-limit";

const req = (xff: string) => new Request("https://x.test/", { headers: { "x-forwarded-for": xff } });

afterEach(() => {
  delete process.env.TRUSTED_PROXY_HOPS;
  _resetRateLimitBucketsForTests();
});

describe("S10 — client IP resolution", () => {
  it("legacy behaviour (hops unset): left-most entry", () => {
    expect(getClientIp(req("1.1.1.1, 2.2.2.2"))).toBe("1.1.1.1");
  });

  it("with TRUSTED_PROXY_HOPS the attacker-supplied left entries are ignored", () => {
    process.env.TRUSTED_PROXY_HOPS = "1";
    // attacker forges the first entries; the proxy appended the real client last
    expect(getClientIp(req("6.6.6.6, 7.7.7.7, 203.0.113.9"))).toBe("203.0.113.9");
    expect(getClientIp(req("8.8.8.8, 203.0.113.9"))).toBe("203.0.113.9");
  });

  it("two hops picks the entry two from the right and never goes out of range", () => {
    process.env.TRUSTED_PROXY_HOPS = "2";
    expect(getClientIp(req("6.6.6.6, 203.0.113.9, 10.0.0.1"))).toBe("203.0.113.9");
    expect(getClientIp(req("203.0.113.9"))).toBe("203.0.113.9");
  });

  it("falls back to x-real-ip then 'unknown'", () => {
    expect(getClientIp(new Request("https://x.test/", { headers: { "x-real-ip": "9.9.9.9" } }))).toBe("9.9.9.9");
    expect(getClientIp(new Request("https://x.test/"))).toBe("unknown");
  });
});

describe("rateLimit", () => {
  it("blocks after the limit and reports Retry-After", () => {
    expect(rateLimit("k", 2, 60_000).ok).toBe(true);
    expect(rateLimit("k", 2, 60_000).ok).toBe(true);
    const third = rateLimit("k", 2, 60_000);
    expect(third.ok).toBe(false);
    expect(third.retryAfter).toBeGreaterThan(0);
  });
});
