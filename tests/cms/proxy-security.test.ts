import { describe, expect, it } from "vitest";
import {
  AUDIO_PROXY_ALLOWED_HOSTS,
  MEDIA_STREAM_ALLOWED_HOSTS,
  createByteLimitedStream,
  isBlockedHostOrIp,
  isExcessiveContentLength,
  isHostInAllowlist,
  isPrivateOrReservedIp,
  safeFetchWithRedirectValidation,
  validateProxyUrl,
  verifyResolvedHostIsPublic,
} from "../../lib/proxy-security";

type LookupFn = Parameters<typeof verifyResolvedHostIsPublic>[1];
const fakeLookup = (records: Array<{ address: string; family: number }>) =>
  (async () => records) as unknown as LookupFn;

async function drain(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return total;
    total += value?.byteLength ?? 0;
  }
}

function streamOf(chunks: number[]) {
  return new ReadableStream<Uint8Array>({
    start(c) {
      for (const n of chunks) c.enqueue(new Uint8Array(n));
      c.close();
    },
  });
}

describe("isPrivateOrReservedIp", () => {
  it.each([
    "0.0.0.0", "10.1.2.3", "100.64.0.1", "100.127.255.255", "127.0.0.1",
    "169.254.169.254", "172.16.0.1", "172.31.255.255", "192.0.0.5",
    "192.168.1.1", "198.18.0.1", "198.19.255.255", "224.0.0.1", "255.255.255.255",
    "::", "::1", "fc00::1", "fd12::1", "fe80::1", "febf::1", "ff02::1",
    "[::1]", "::ffff:127.0.0.1", "::ffff:169.254.169.254", "::ffff:7f00:1",
    "", "   ", "not-an-ip", "999.1.1.1", "1.2.3",
  ])("treats %j as private/reserved", (ip) => {
    expect(isPrivateOrReservedIp(ip)).toBe(true);
  });

  it.each([
    "8.8.8.8", "1.1.1.1", "100.63.255.255", "100.128.0.1", "172.15.0.1",
    "172.32.0.1", "198.17.0.1", "198.20.0.1", "223.255.255.255",
    "2606:4700:4700::1111", "::ffff:8.8.8.8",
  ])("treats %j as public", (ip) => {
    expect(isPrivateOrReservedIp(ip)).toBe(false);
  });
});

describe("isBlockedHostOrIp", () => {
  it.each([
    "", "localhost", "LOCALHOST", "a.localhost", "printer.local", "db.internal",
    "metadata.google.internal", "metadata", "127.0.0.1", "8.8.8.8", "[::1]",
    "::1", "2130706433", "0x7f000001", "host:80",
  ])("blocks %j", (h) => {
    expect(isBlockedHostOrIp(h)).toBe(true);
  });

  it.each(["drive.google.com", "archive.org", "sub.example.org"])("allows %j", (h) => {
    expect(isBlockedHostOrIp(h)).toBe(false);
  });
});

describe("isHostInAllowlist", () => {
  it("matches exact hosts and true subdomains only", () => {
    expect(isHostInAllowlist("archive.org", AUDIO_PROXY_ALLOWED_HOSTS)).toBe(true);
    expect(isHostInAllowlist("ia800.us.archive.org", AUDIO_PROXY_ALLOWED_HOSTS)).toBe(true);
    expect(isHostInAllowlist("ARCHIVE.ORG", AUDIO_PROXY_ALLOWED_HOSTS)).toBe(true);
  });
  it("rejects look-alike suffixes and unrelated hosts", () => {
    expect(isHostInAllowlist("evilarchive.org", AUDIO_PROXY_ALLOWED_HOSTS)).toBe(false);
    expect(isHostInAllowlist("archive.org.evil.example", AUDIO_PROXY_ALLOWED_HOSTS)).toBe(false);
    expect(isHostInAllowlist("example.org", AUDIO_PROXY_ALLOWED_HOSTS)).toBe(false);
    expect(isHostInAllowlist("", AUDIO_PROXY_ALLOWED_HOSTS)).toBe(false);
  });
  it("never allows IPs or localhost even if listed", () => {
    expect(isHostInAllowlist("127.0.0.1", ["127.0.0.1"])).toBe(false);
    expect(isHostInAllowlist("localhost", ["localhost"])).toBe(false);
  });
});

describe("validateProxyUrl", () => {
  const hosts = MEDIA_STREAM_ALLOWED_HOSTS;
  it("accepts a plain https allowlisted URL (and explicit 443)", () => {
    expect(validateProxyUrl("https://archive.org/download/x.mp3", hosts)?.hostname).toBe("archive.org");
    expect(validateProxyUrl("https://archive.org:443/x", hosts)).not.toBeNull();
  });
  it.each([
    "http://archive.org/x",
    "ftp://archive.org/x",
    "javascript:alert(1)",
    "https://user:pw@archive.org/x",
    "https://archive.org:8443/x",
    "https://archive.org.evil.example/x",
    "https://127.0.0.1/x",
    "https://[::1]/x",
    "https://example.org/x",
    "not a url",
    "",
    "https://archive.org/" + "a".repeat(2100),
  ])("rejects %#", (u) => {
    expect(validateProxyUrl(u, hosts)).toBeNull();
  });
  it("tolerates null-ish input without throwing", () => {
    expect(validateProxyUrl(undefined as unknown as string, hosts)).toBeNull();
  });
});

describe("verifyResolvedHostIsPublic", () => {
  it("pins the first public IPv4 record", async () => {
    const r = await verifyResolvedHostIsPublic("archive.org", fakeLookup([
      { address: "2606:4700::1", family: 6 }, { address: "8.8.8.8", family: 4 },
    ]));
    expect(r).toEqual({ address: "8.8.8.8", family: 4 });
  });
  it("falls back to the first record when there is no IPv4", async () => {
    const r = await verifyResolvedHostIsPublic("archive.org", fakeLookup([
      { address: "2606:4700:4700::1111", family: 6 },
    ]));
    expect(r.family).toBe(6);
  });
  it("rejects if ANY record is private (rebinding mix)", async () => {
    await expect(verifyResolvedHostIsPublic("archive.org", fakeLookup([
      { address: "8.8.8.8", family: 4 }, { address: "169.254.169.254", family: 4 },
    ]))).rejects.toThrow(/private or reserved/);
  });
  it("rejects empty resolution", async () => {
    await expect(verifyResolvedHostIsPublic("archive.org", fakeLookup([]))).rejects.toThrow(/no addresses/);
  });
});

describe("isExcessiveContentLength", () => {
  const res = (len?: string) => new Response("", { headers: len === undefined ? {} : { "content-length": len } });
  it("flags only declared sizes above the cap", () => {
    expect(isExcessiveContentLength(res("101"), 100)).toBe(true);
    expect(isExcessiveContentLength(res("100"), 100)).toBe(false);
    expect(isExcessiveContentLength(res(), 100)).toBe(false);
    expect(isExcessiveContentLength(res("abc"), 100)).toBe(false);
  });
});

describe("createByteLimitedStream", () => {
  it("returns null for a null body", () => {
    expect(createByteLimitedStream(null)).toBeNull();
  });
  it("passes through a stream at or under the cap", async () => {
    const s = createByteLimitedStream(streamOf([40, 60]), 100)!;
    expect(await drain(s)).toBe(100);
  });
  it("errors once streamed bytes exceed the cap without Content-Length", async () => {
    const s = createByteLimitedStream(streamOf([60, 60]), 100)!;
    await expect(drain(s)).rejects.toThrow(/exceeded maximum/);
  });
});

describe("safeFetchWithRedirectValidation (no network)", () => {
  it("rejects disallowed URLs before any lookup", async () => {
    let called = false;
    const lookupFn = (async () => { called = true; return []; }) as unknown as LookupFn;
    await expect(
      safeFetchWithRedirectValidation("https://example.org/x", { allowedHosts: AUDIO_PROXY_ALLOWED_HOSTS, lookupFn })
    ).rejects.toThrow(/Disallowed proxy URL/);
    expect(called).toBe(false);
  });
  it("rejects when DNS resolves to a private address, before connecting", async () => {
    await expect(
      safeFetchWithRedirectValidation("https://archive.org/x", {
        allowedHosts: AUDIO_PROXY_ALLOWED_HOSTS,
        lookupFn: fakeLookup([{ address: "10.0.0.5", family: 4 }]),
      })
    ).rejects.toThrow(/private or reserved/);
  });
});
