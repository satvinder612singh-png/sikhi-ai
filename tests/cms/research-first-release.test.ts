import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));
import GranthsRemovedPage from "@/app/granths/page";
import GranthReaderRemovedPage from "@/app/granths/read/[id]/page";
import NitnemRemovedPage from "@/app/nitnem/page";
import FoundationsRemovedPage from "@/app/foundations/page";
import NewsRemovedPage from "@/app/news/page";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";
import { GET as kirtanListGet } from "@/app/api/kirtan-list/route";
import { GET as kirtanTracksGet } from "@/app/api/kirtan-tracks/route";
import { GET as kirtanStreamGet, HEAD as kirtanStreamHead } from "@/app/api/kirtan-stream/[fileId]/route";
import { GET as localAudioGet } from "@/app/api/local-audio/route";
import { GET as sikhiNewsGet } from "@/app/api/sikhi-news/route";
import { SITE_GROUPS } from "@/lib/site-structure";
import { DEFAULT_CMS_NAVIGATION } from "@/lib/visual-cms";
import { STATIC_PAGES_INDEX, buildStaticUniversalSearchIndex } from "@/lib/universal-search";
import { buildDiscoverFeed } from "@/lib/discover-feed";
import { isRemovedPublicHref } from "@/lib/public-feature-gates";
import { getPublicKnowledgeDataset } from "@/lib/knowledge/server-repository";
import { KNOWLEDGE_NODES } from "@/lib/sikh-knowledge-graph";
import { SIKH_HISTORY_TIMELINE } from "@/lib/sikh-history-data";
import { VICHAAR_CHANNELS } from "@/lib/sangat-lounge";

const prevKirtanFlag = process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC;
const prevNewsFlag = process.env.LEARNSIKHI_ENABLE_NEWS_PUBLIC;

afterEach(() => {
  if (prevKirtanFlag === undefined) delete process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC;
  else process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC = prevKirtanFlag;
  if (prevNewsFlag === undefined) delete process.env.LEARNSIKHI_ENABLE_NEWS_PUBLIC;
  else process.env.LEARNSIKHI_ENABLE_NEWS_PUBLIC = prevNewsFlag;
});

async function expectNotFound(fn: () => unknown) {
  try {
    await fn();
    throw new Error("Expected notFound() to throw");
  } catch (err) {
    const digest = (err as { digest?: string })?.digest || "";
    expect(digest).toContain("NEXT_HTTP_ERROR_FALLBACK;404");
  }
}

describe("research-first release gates", () => {
  it("returns 404 for removed Granths, Granth reader, Nitnem, Foundations, and archived News pages", async () => {
    await expectNotFound(() => GranthsRemovedPage({ searchParams: Promise.resolve({}) }));
    await expectNotFound(() => GranthReaderRemovedPage({ params: Promise.resolve({ id: "panth-prakash" }), searchParams: Promise.resolve({ ang: "5" }) }));
    await expectNotFound(() => NitnemRemovedPage());
    await expectNotFound(() => FoundationsRemovedPage());
    await expectNotFound(() => NewsRemovedPage());
    expect(isRemovedPublicHref("/news")).toBe(true);
    expect(VICHAAR_CHANNELS.some((c) => (c.id as string) === "kirtan-raags")).toBe(false);
  });

  it("gates public Kirtan and archived News APIs to 404 by default", async () => {
    delete process.env.LEARNSIKHI_ENABLE_KIRTAN_PUBLIC;
    delete process.env.LEARNSIKHI_ENABLE_NEWS_PUBLIC;
    expect((await kirtanListGet()).status).toBe(404);
    expect((await localAudioGet()).status).toBe(404);
    expect((await sikhiNewsGet()).status).toBe(404);
    expect((await kirtanTracksGet(new NextRequest("https://site.test/api/kirtan-tracks"))).status).toBe(404);
    const streamCtx = { params: Promise.resolve({ fileId: "validDriveFileId01" }) };
    expect((await kirtanStreamGet(new NextRequest("https://site.test/api/kirtan-stream/validDriveFileId01"), streamCtx)).status).toBe(404);
    expect((await kirtanStreamHead(new NextRequest("https://site.test/api/kirtan-stream/validDriveFileId01"), streamCtx)).status).toBe(404);
  });

  it("excludes removed and private routes from sitemap.xml and robots.txt", async () => {
    const urls = (await sitemap()).map((entry) => entry.url);
    for (const forbidden of ["/granths", "/nitnem", "/foundations", "/news", "/khoji-preview", "/khoji/research", "/admin", "/workspace", "/studio"]) {
      expect(urls.some((u) => new URL(u).pathname === forbidden || new URL(u).pathname.startsWith(`${forbidden}/`)), forbidden).toBe(false);
    }
    const r = robots();
    const rules = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    expect(rules.disallow).toEqual(expect.arrayContaining(["/khoji-preview", "/khoji/research", "/admin"]));
    // Closed pages stay visitable, so search engines see that they have gone.
    for (const closed of ["/granths", "/nitnem", "/foundations", "/news"]) expect(rules.disallow).not.toContain(closed);
  });

  it("removes /granths, /nitnem, /foundations, and Kirtan links from nav, search, and Discover feed", () => {
    for (const item of SITE_GROUPS.flatMap((g) => g.items)) {
      expect(isRemovedPublicHref(item.href), item.href).toBe(false);
    }
    for (const item of DEFAULT_CMS_NAVIGATION) {
      expect(isRemovedPublicHref(item.href), item.href).toBe(false);
    }
    for (const item of [...STATIC_PAGES_INDEX, ...buildStaticUniversalSearchIndex()]) {
      expect(isRemovedPublicHref(item.href), `${item.id} -> ${item.href}`).toBe(false);
    }
    const feed = buildDiscoverFeed({
      articles: [],
      articlesStatus: "ready",
      questions: [],
      questionsStatus: "ready",
      sikhInterestPosts: [],
      studyCircles: [],
      learningItems: [],
      playableKirtanTracks: [{ id: "k1", title: "Test", ragi: "Test", audioUrl: "https://example.test/a.mp3", sourceKind: "catalog" }],
    });
    expect(feed.some((i) => i.kind === "kirtan" || i.id === "practice-foundations")).toBe(false);
    for (const item of feed) {
      if ("href" in item && typeof item.href === "string") {
        expect(isRemovedPublicHref(item.href), `${item.id} -> ${item.href}`).toBe(false);
      }
    }
    for (const node of KNOWLEDGE_NODES) {
      expect(isRemovedPublicHref(node.href), `kg:${node.id} -> ${node.href}`).toBe(false);
    }
    for (const ev of SIKH_HISTORY_TIMELINE) {
      for (const link of ev.connectedManuscripts ?? []) {
        expect(isRemovedPublicHref(link.href), `hist:${ev.id} -> ${link.href}`).toBe(false);
      }
    }
  });

  it("keeps Khoji public dataset strictly free of unapproved dossiers, blocked essays, and editorial internals", () => {
    const pub = getPublicKnowledgeDataset();
    expect(pub.scope).toBe("public");
    expect(pub.documents).toHaveLength(0);
    expect(pub.claims.every((c) => c.editorialApproval === "approved")).toBe(true);
    expect(pub.verificationQueue ?? []).toHaveLength(0);
    expect(pub.missingResearch ?? []).toHaveLength(0);
    expect(pub.periodCoverage ?? []).toHaveLength(0);
    expect(pub.sikhStacksEssays ?? []).toHaveLength(0);
  });
});
