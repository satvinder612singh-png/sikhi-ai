import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const src = (f: string) => readFileSync(f, "utf8");

describe("Lounge, private messages and friend requests are archived", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("is off unless the build turns it on", async () => {
    vi.stubEnv("NEXT_PUBLIC_SANGAT_CHAT", "");
    expect((await import("@/lib/public-feature-gates")).SANGAT_CHAT_ENABLED).toBe(false);
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_SANGAT_CHAT", "1");
    expect((await import("@/lib/public-feature-gates")).SANGAT_CHAT_ENABLED).toBe(true);
  });

  it("loads no requests or messages, and refuses every request or message action", () => {
    const provider = src("components/social/sangat-social-provider.tsx");
    const stop = provider.indexOf("if (!SANGAT_CHAT_ENABLED) return;\n\n    const reqQuery");
    expect(stop).toBeGreaterThan(0);
    expect(provider.indexOf('collection(db, "friend_requests")')).toBeGreaterThan(stop);
    expect(provider.indexOf('collection(db, "dm_threads")')).toBeGreaterThan(stop);
    expect(provider.match(/^ {6}requireChat\(\);$/gm)).toHaveLength(7);
  });

  it("shows no way into the inbox or the Lounge", () => {
    for (const f of ["components/header.tsx", "components/discover/discover-header.tsx"]) {
      const code = src(f);
      const calls = code.match(/openInbox\(/g)!.length;
      expect(code.match(/\{SANGAT_CHAT_ENABLED && /g), f).toHaveLength(calls);
    }
    expect(src("components/community/community-hub.tsx")).toContain("{SANGAT_CHAT_ENABLED ? <SangatLounge");
  });

  it("keeps the code and the database rules, so nothing is lost", () => {
    expect(src("components/sangat/sangat-lounge.tsx")).toContain("export function SangatLounge");
    expect(src("components/social/sangat-inbox-drawer.tsx")).toContain("export function SangatInboxDrawer");
    for (const c of ["friend_requests", "dm_threads"]) expect(src("firestore.rules")).toContain(`match /${c}/`);
  });
});
