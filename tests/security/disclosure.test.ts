import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetState, signInAs, state } from "./helpers/mock-admin";
import { _resetRateLimitBucketsForTests } from "@/lib/rate-limit";

vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("./helpers/mock-admin")).publicContentCacheFactory());
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/gemini-client", () => ({
  generateWithSequentialFallback: async () => ({ text: JSON.stringify({ flagged: true, category: "spam", confidence: 0.9, reason: "spam" }) }),
}));
vi.mock("@/lib/ai-quota", () => ({ reserveDailyAiQuota: async () => ({ allowed: true }) }));

import * as moderateRoute from "@/app/api/moderate/route";
import * as askRoute from "@/app/api/ask/route";
import * as appearanceRoute from "@/app/api/admin/appearance/route";
import * as kirtanList from "@/app/api/kirtan-list/route";
import { addApiLog } from "@/lib/deepseek";

beforeEach(() => {
  resetState();
  _resetRateLimitBucketsForTests();
  delete process.env.GEMINI_API_KEY;
  delete process.env.DEEPSEEK_API_KEY;
});
afterEach(() => vi.unstubAllGlobals());

describe("S6 — /api/ask never exposes other people's questions", () => {
  const SECRET_Q = "my private question about my family situation";

  it("GET returns sources but no request logs", async () => {
    addApiLog({ question: SECRET_Q, model: "m", status: 200, durationMs: 5, preview: "private answer preview" });
    const res = await askRoute.GET();
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body).not.toHaveProperty("logs");
    expect(JSON.stringify(body)).not.toContain("family situation");
    expect(JSON.stringify(body)).not.toContain("private answer preview");
  });

  it("error responses carry no logs and no configuration hints", async () => {
    addApiLog({ question: SECRET_Q, model: "m", status: 200, durationMs: 5, preview: "p" });
    const res = await askRoute.POST(
      new Request("https://site.test/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: "What is Naam Simran?" }) }) as never
    );
    const text = JSON.stringify(await res.json());
    expect(res.status).toBe(500);
    expect(text).not.toContain("family situation");
    expect(text).not.toMatch(/logs/);
    expect(text).not.toMatch(/GEMINI_API_KEY|\.env\.local/);
  });

  it("rate-limited responses carry no logs either", async () => {
    addApiLog({ question: SECRET_Q, model: "m", status: 200, durationMs: 5, preview: "p" });
    let last: Response | null = null;
    for (let i = 0; i < 5; i += 1) {
      last = await askRoute.POST(new Request("https://site.test/api/ask", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.9" }, body: JSON.stringify({ question: "What is Naam?" }) }) as never);
    }
    expect(last!.status).toBe(429);
    expect(JSON.stringify(await last!.json())).not.toContain("family situation");
  });
});

describe("S11 — public endpoints do not disclose staff identity, config names or upstream errors", () => {
  it("public appearance settings omit who last edited them (Founder e-mail/name)", async () => {
    state.db.seed("site_settings/appearance", { default_theme: "ivory", version: 3, updated_by: "founder.person" });
    const res = await appearanceRoute.GET(new NextRequest("https://site.test/api/admin/appearance?fresh=1"));
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.settings.updated_by).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain("founder.person");
  });

  it("kirtan-list, when unconfigured, does not name server environment variables", async () => {
    const prev = process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC;
    process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC = "1";
    delete process.env.KIRTAN_DRIVE_FOLDER_ID;
    delete process.env.GOOGLE_DRIVE_FOLDER_ID;
    delete process.env.NEXT_PUBLIC_KIRTAN_DRIVE_FOLDER_ID;
    delete process.env.KIRTAN_DRIVE_API_KEY;
    delete process.env.GOOGLE_DRIVE_API_KEY;
    delete process.env.NEXT_PUBLIC_GOOGLE_DRIVE_API_KEY;
    try {
      const body = await (await kirtanList.GET()).json();
      const text = JSON.stringify(body);
      expect(text).not.toMatch(/DRIVE_API_KEY|DRIVE_FOLDER_ID|environment variable/i);
      expect(body.tracks).toEqual([]);
    } finally {
      if (prev === undefined) delete process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC;
      else process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC = prev;
    }
  });

  it("kirtan-list hides raw Google API errors", async () => {
    const prev = process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC;
    process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC = "1";
    process.env.KIRTAN_DRIVE_FOLDER_ID = "folderIdAAAAAAAA";
    process.env.KIRTAN_DRIVE_API_KEY = "synthetic-key";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: { message: "API key not valid for project 1234567890 (key=synthetic-key)" } }), { status: 403 })));
    try {
      const res = await kirtanList.GET();
      const text = JSON.stringify(await res.json());
      expect(res.status).toBe(502);
      expect(text).not.toMatch(/1234567890|synthetic-key|API key/);
    } finally {
      if (prev === undefined) delete process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC;
      else process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC = prev;
    }
  });
});

describe("S11 — /api/moderate cannot be used to attribute fabricated reports to other people", () => {
  it("a normal member's AI-queued report is bound to their own identity, whatever the body claims", async () => {
    process.env.GEMINI_API_KEY = "synthetic";
    signInAs({ uid: "attacker", email: "attacker@example.test" });
    const res = await moderateRoute.POST(
      new Request("https://site.test/api/moderate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: "buy cheap stuff", targetId: "post-1", autoQueue: true, authorUid: "victim-uid", authorName: "Respected Victim" }),
      })
    );
    expect(res.status).toBe(200);
    const reports = [...state.db.docs.entries()].filter(([k]) => k.startsWith("moderation_reports/"));
    expect(reports).toHaveLength(1);
    expect(reports[0][1]).toMatchObject({ target_author_uid: "attacker", target_author_name: "attacker", reporter_uid: "attacker" });
    expect(JSON.stringify(reports[0][1])).not.toContain("Respected Victim");
    expect(JSON.stringify(reports[0][1])).not.toContain("victim-uid");
  });
});
