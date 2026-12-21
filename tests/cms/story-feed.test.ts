import { afterEach, describe, expect, it, vi } from "vitest";
import type { ArticleRecord } from "@/lib/articles-store";
import type { SavedWorkspaceItem } from "@/lib/user-workspace";
import { articleSaves, bookmark, conversations, discover, latest, loginPath, savedPage, story, writer } from "@/lib/story-feed";
import { safeNextPath } from "@/lib/safe-redirect";

const signal = new AbortController().signal;
const fixture = {
  id: "test", title: "Test", status: "published", content_markdown: "ਪੜ੍ਹੋ",
  author_id: "author", author_name: "Preview writer", slug: "test-story",
} as ArticleRecord;

function respond(body: object, status = 200) {
  return vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ok: true, ...body }, { status })));
}

afterEach(() => { vi.unstubAllGlobals(); });

describe("SikhStacks preview", () => {
  it("requests only public writing by the right author and honors pagination", async () => {
    respond({ articles: [fixture, { ...fixture, status: "hidden" }, { ...fixture, author_id: "other" }], nextCursor: "2" });
    expect(await latest("author", "1", signal)).toEqual({ articles: [fixture], next: "2", unavailable: 0 });
    expect(fetch).toHaveBeenCalledWith("/api/articles?status=published&limit=15&authorId=author&cursor=1",
      expect.objectContaining({ credentials: "omit" }));
  });

  it("distinguishes a real empty page from malformed responses and HTTP errors", async () => {
    respond({ articles: [] });
    expect((await latest("", "", signal)).articles).toEqual([]);
    respond({});
    await expect(latest("", "", signal)).rejects.toThrow();
    respond({}, 500);
    await expect(latest("", "", signal)).rejects.toThrow();
  });

  it("hides drafts, mismatched slugs and missing articles", async () => {
    respond({ article: { ...fixture, status: "draft" } });
    expect(await story(fixture.slug, signal)).toBeNull();
    respond({ article: fixture });
    expect(await story("other", signal)).toBeNull();
    respond({}, 404);
    expect(await story(fixture.slug, signal)).toBeNull();
  });

  it("keeps private, mismatched and fallback profiles out of the author page", async () => {
    const profile = { id: "author", display_name: "Test", directory_listed: true };
    respond({ profile });
    expect(await writer("author", signal)).toMatchObject({ display_name: "Test" });
    expect(await writer("wrong", signal)).toBeNull();
    respond({ profile, isDefaultShell: true });
    expect(await writer("author", signal)).toBeNull();
    respond({ profile: { ...profile, directory_listed: false } });
    expect(await writer("author", signal)).toBeNull();
    respond({}, 404);
    expect(await writer("author", signal)).toBeNull();
  });

  it("uses Discover IDs and canonical hrefs and never substitutes another post", async () => {
    const item = bookmark(fixture) as unknown as SavedWorkspaceItem;
    expect(item).toMatchObject({ id: "story-test", kind: "article", href: "/articles/test-story" });
    const items = articleSaves([item, { ...item, id: "story-old" }, { ...item, id: "other" }]);
    expect(items).toHaveLength(2);
    respond({ article: fixture });
    expect(await savedPage(items, "", signal)).toEqual({ articles: [fixture], unavailable: 1, next: null });
  });

  it("does not fetch arbitrary or malformed bookmark URLs", async () => {
    respond({});
    const items = ["https://example.org/", "/articles/..", "/articles/%2Fother", "/articles/%"]
      .map(href => ({ href } as SavedWorkspaceItem));
    expect((await savedPage(items, "", signal)).unavailable).toBe(4);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("returns from login to the same discussion", () => {
    const url = new URL(loginPath("one"), "http://localhost");
    expect(safeNextPath(url.searchParams.get("next"))).toBe("/sikhstacks/one#discussion");
  });

  it("matches tags and categories and limits the writer list to the selected topic", () => {
    const rows = [
      { ...fixture, category: "  Reading Notes ", tags: ["Gurmukhi","gurmukhi", ""] },
      { ...fixture, id: "other", author_id: "other", category: "Reading notes", tags: ["History"] },
      { ...fixture, id: "draft", status: "draft" as const, category: "Private draft" },
    ];
    const selected = discover(rows, " GURMUKHI ");
    expect([...selected.topics.keys()]).toEqual(["reading notes", "gurmukhi", "history"]);
    expect(selected.matches.map(a => a.id)).toEqual(["test"]);
    expect([...selected.authors.keys()]).toEqual(["author"]);
    expect(discover(rows, "reading   notes").matches).toHaveLength(2);
    expect(discover(rows, "missing").matches).toEqual([]);
  });

  it("uses positive reply counts only for published stories", async () => {
    const articles = [fixture, { ...fixture, id: "zero" }, { ...fixture, id: "draft", status: "draft" }];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => Response.json(url.includes("counts")
      ? { ok: true, counts: { test: 2, zero: 0, draft: 4, gallery: 7 } }
      : { ok: true, articles })));
    const page = await conversations(signal);
    expect(page.articles).toEqual([fixture]);
    expect([...page.comments!]).toEqual([["test", 2]]);
  });

  it("does not turn warnings or missing activity into a false empty state", async () => {
    respond({ articles: [], warning: "unavailable" });
    await expect(latest("", "", signal)).rejects.toThrow();
    respond({ articles: [] });
    await expect(conversations(signal)).rejects.toThrow();
  });
});
