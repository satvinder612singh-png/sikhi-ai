import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, jsonRequest, resetState, signInAs, state } from "../security/helpers/mock-admin";

vi.mock("@/lib/firebase/admin", async () => (await import("../security/helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("../security/helpers/mock-admin")).publicContentCacheFactory());

import * as founderArticles from "@/app/api/founder/articles/route";
import * as founderArticleById from "@/app/api/founder/articles/[id]/route";
import * as khojiLibrary from "@/app/api/khoji/library/route";
import { articlesForRecord, chronologicalSequence } from "@/lib/khoji/library";
import { GURU_NANAK_CHRONOLOGY, MISSING_RESEARCH_GAPS, resolveStageMatches } from "@/lib/khoji/nanak-chronology";
import { getPublicKhojiLibrary } from "@/lib/khoji/public-library";
import { clearPublicKhojiCache } from "@/lib/khoji/store";

beforeEach(() => {
  resetState();
  clearPublicKhojiCache();
});

describe("Guru Nanak Dev Ji chronological reading experience", () => {
  it("covers 1469–1539 in order and identifies missing research honestly", () => {
    expect(GURU_NANAK_CHRONOLOGY.length).toBe(8);
    expect(GURU_NANAK_CHRONOLOGY.map((s) => s.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(GURU_NANAK_CHRONOLOGY[0].period).toContain("1469");
    expect(GURU_NANAK_CHRONOLOGY[6].period).toContain("1539");
    expect(MISSING_RESEARCH_GAPS.map((g) => g.batch)).toEqual(["Batch 01", "Batch 02", "Batch 03B.01"]);

    const lib = getPublicKhojiLibrary();
    const talwandi = resolveStageMatches(GURU_NANAK_CHRONOLOGY[0], lib);
    expect(talwandi.records.some((r) => r.id === "hist-1469-prakash")).toBe(true);
    expect(talwandi.stage.missingResearch?.batch).toBe("Batch 01");

    const kartarpur = resolveStageMatches(GURU_NANAK_CHRONOLOGY[5], lib);
    expect(kartarpur.records.some((r) => r.id === "event-kartarpur-1521")).toBe(true);
    expect(chronologicalSequence(lib).length).toBeGreaterThan(5);
  });

  it("removes Quick Discovery from the public Khoji reader and contains no internal codes", () => {
    const reader = readFileSync("components/khoji/khoji-reader.tsx", "utf8");
    const chronology = readFileSync("lib/khoji/nanak-chronology.ts", "utf8");
    expect(reader).not.toMatch(/Quick Discovery|ਝਲਕ/);
    expect(chronology).not.toMatch(/H0\d[A-Z]-[A-Z]\d{3}|batch_03/);
  });

  it("removes public /sources links across navigation, sitemap, search and history", () => {
    const files = [
      "app/sitemap.ts",
      "lib/site-structure.ts",
      "lib/visual-cms.ts",
      "lib/universal-search.ts",
      "lib/sikh-history-data.ts",
      "lib/sikh-knowledge-graph.ts",
      "components/history/interactive-history-explorer.tsx",
      "components/discover/khoj-paths.tsx",
      "components/discover/discover-feed.tsx",
      "components/ask/ask-page.tsx",
    ];
    for (const f of files) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/href[:=]\s*["']\/sources["']|"\/sources"/);
    }
  });
});

describe("Founder article import and Khoji timeline connection", () => {
  const req = (url: string, method = "GET", body?: unknown) => jsonRequest(`https://site.test${url}`, { method, body });

  it("imports a complete Markdown article as a private draft and exposes it in Khoji only after publishing", async () => {
    signInAs({ uid: "founder", email: FOUNDER_EMAIL });
    const markdown = "# Kartarpur Sahib Study\n\n> ਸਤਿਗੁਰੁ ਨਾਨਕੁ ਪ੍ਰਗਟਿਆ\n\nComplete synthetic narrative for testing.\n\n| Year | Place |\n| --- | --- |\n| 1521 | Kartarpur |\n";
    const created = await founderArticles.POST(
      req("/api/founder/articles", "POST", {
        import: { title: "Kartarpur Sahib Study", body: markdown, khoji_ids: ["event-kartarpur-1521"] },
      })
    );
    expect(created.status).toBe(201);
    const { id } = await created.json();

    // Draft must NOT appear in public Khoji library.
    clearPublicKhojiCache();
    const beforePub = await (await khojiLibrary.GET()).json();
    expect(beforePub.articles).toEqual([]);

    // Add summary and publish explicitly.
    const saved = await (
      await founderArticleById.PATCH(
        req(`/api/founder/articles/${id}`, "PATCH", { rev: 1, fields: { summary: "Synthetic full article summary about Kartarpur Sahib." } }),
        { params: Promise.resolve({ id }) }
      )
    ).json();
    expect(saved.ok).toBe(true);

    const published = await founderArticleById.POST(
      req(`/api/founder/articles/${id}`, "POST", {
        action: "publish",
        rev: saved.rev,
        confirmed: true,
        reason: "Published synthetic test article for verification.",
      }),
      { params: Promise.resolve({ id }) }
    );
    expect(published.status).toBe(200);

    // Public Khoji library now connects the published article to event-kartarpur-1521.
    clearPublicKhojiCache();
    const afterPub = await (await khojiLibrary.GET()).json();
    expect(afterPub.articles).toHaveLength(1);
    expect(afterPub.articles[0].khojiIds).toEqual(["event-kartarpur-1521"]);

    const lib = getPublicKhojiLibrary();
    const event = lib.records.find((r) => r.id === "event-kartarpur-1521")!;
    expect(articlesForRecord(event, afterPub.articles).map((a) => a.title)).toEqual(["Kartarpur Sahib Study"]);
  });
});
