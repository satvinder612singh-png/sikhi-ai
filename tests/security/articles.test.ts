import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, jsonRequest, resetState, signInAs, state } from "./helpers/mock-admin";
import { _resetRateLimitBucketsForTests } from "@/lib/rate-limit";

vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("./helpers/mock-admin")).publicContentCacheFactory());
vi.mock("@/lib/firebase/moderation-guard", () => ({ checkUserPostingAllowed: async () => ({ allowed: true }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import * as articlesRoute from "@/app/api/articles/route";
import * as articleRoute from "@/app/api/articles/[slug]/route";
import { upsertArticleRecord, type ArticleRecord } from "@/lib/articles-store";

const BASE = "https://site.test/api/articles";
const bucketUrl = (p: string) => `https://firebasestorage.googleapis.com/v0/b/${state.bucket.name}/o/${encodeURIComponent(p)}?alt=media&token=t`;

function seedArticle(over: Partial<Record<string, unknown>> = {}) {
  const a = { id: "victim1", slug: "victim-article", title: "Victim's article", summary_short: "s", content_markdown: "c".repeat(30), author_id: "victim", author_name: "Victim", status: "published", tags: [], ...over };
  state.db.seed(`articles/${a.id}`, a);
  state.db.seed(`article_slugs/${a.slug}`, { slug: a.slug, article_id: a.id });
  return a;
}

const newArticleBody = (extra: Record<string, unknown> = {}) => ({
  title: "An honest title",
  summary_short: "Short summary here",
  content_markdown: "Body text that is certainly long enough.",
  status: "published",
  ...extra,
});

beforeEach(() => {
  resetState();
  _resetRateLimitBucketsForTests();
});

describe("S7 — article slug takeover", () => {
  it("a different user cannot claim an existing slug (409) and the slug still points to the victim", async () => {
    seedArticle();
    signInAs({ uid: "attacker", email: "attacker@example.test" });
    const res = await articlesRoute.POST(jsonRequest(BASE, { body: newArticleBody({ slug: "victim-article" }) }));
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("slug_taken");
    expect(state.db.read("article_slugs/victim-article")).toMatchObject({ article_id: "victim1" });
    expect([...state.db.docs.keys()].filter((k) => k.startsWith("articles/") && k !== "articles/victim1")).toEqual([]);
  });

  it("store level: upsert for a different article id refuses to re-point an existing slug", async () => {
    seedArticle();
    const rec = { id: "evil1", slug: "victim-article", title: "t", summary_short: "s", content_markdown: "c", cover_image_url: null, author_id: "attacker", author_name: "A", source_name: "x", source_url: null, citations: [], current_revision_number: 1, category: "c", tags: [], status: "published", created_at: new Date().toISOString(), updated_at: new Date().toISOString() } as unknown as ArticleRecord;
    const out = await upsertArticleRecord(rec);
    expect(out).toMatchObject({ ok: false, errorCode: "slug_taken" });
    expect(state.db.read("article_slugs/victim-article")).toMatchObject({ article_id: "victim1" });
  });

  it("concurrent claim of a brand-new slug: the second writer loses atomically", async () => {
    const mk = (id: string) => ({ id, slug: "fresh-slug", title: "t", summary_short: "s", content_markdown: "c", cover_image_url: null, author_id: id, author_name: "A", source_name: "x", source_url: null, citations: [], current_revision_number: 1, category: "c", tags: [], status: "published", created_at: new Date().toISOString(), updated_at: new Date().toISOString() }) as unknown as ArticleRecord;
    const [a, b] = await Promise.all([upsertArticleRecord(mk("a1")), upsertArticleRecord(mk("b1"))]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect([a.errorCode, b.errorCode]).toContain("slug_taken");
  });

  it("a legitimate unique custom slug still works and the AUTHOR is the verified caller (forged author_id ignored)", async () => {
    signInAs({ uid: "writer", email: "writer@example.test" });
    const res = await articlesRoute.POST(jsonRequest(BASE, { body: newArticleBody({ slug: "my-own-slug", author_id: "victim" }) }));
    expect(res.status).toBe(201);
    const { article } = await res.json();
    expect(article.slug).toBe("my-own-slug");
    expect(article.author_id).toBe("writer");
  });

  it("the owner can still edit their own article without 'slug taken' errors", async () => {
    seedArticle({ id: "mine1", slug: "mine", author_id: "writer" });
    signInAs({ uid: "writer", email: "writer@example.test" });
    const res = await articlesRoute.POST(jsonRequest(BASE, { body: newArticleBody({ id: "mine1", title: "Edited title" }) }));
    expect(res.status).toBe(201);
    expect(state.db.read("article_slugs/mine")).toMatchObject({ article_id: "mine1" });
  });

  it("a stale slug that points at a deleted article can be reclaimed", async () => {
    state.db.seed("article_slugs/old-slug", { slug: "old-slug", article_id: "gone" });
    signInAs({ uid: "writer", email: "writer@example.test" });
    const res = await articlesRoute.POST(jsonRequest(BASE, { body: newArticleBody({ slug: "old-slug" }) }));
    expect(res.status).toBe(201);
  });

  it("guests cannot publish (and an x-admin-token header grants nothing)", async () => {
    const res = await articlesRoute.POST(jsonRequest(BASE, { headers: { "x-admin-token": "anything.else" }, body: newArticleBody() }));
    expect(res.status).toBe(401);
  });
});

describe("S11 — cover image URL validation", () => {
  it.each(["javascript:alert(1)", "data:text/html;base64,AAAA", "file:///etc/passwd"])("POST rejects %s", async (cover_image_url) => {
    signInAs({ uid: "writer", email: "writer@example.test" });
    const res = await articlesRoute.POST(jsonRequest(BASE, { body: newArticleBody({ cover_image_url }) }));
    expect(res.status).toBe(400);
  });
  it("PATCH (author) rejects a hostile cover URL", async () => {
    seedArticle({ id: "mine1", slug: "mine", author_id: "writer" });
    signInAs({ uid: "writer", email: "writer@example.test" });
    const res = await articleRoute.PATCH(jsonRequest(`${BASE}/mine`, { method: "PATCH", body: { cover_image_url: "javascript:alert(1)" } }), { params: Promise.resolve({ slug: "mine" }) });
    expect(res.status).toBe(400);
  });
});

describe("S8 — whole-collection wipe is Founder-only, confirmed and audited", () => {
  const wipe = (qs = "wipe=true") => articlesRoute.DELETE(new Request(`${BASE}?${qs}`, { method: "DELETE" }));
  beforeEach(() => {
    seedArticle();
    state.db.seed("sangat_blogs/b1", { x: 1 });
  });
  const intact = () => state.db.docs.has("articles/victim1") && state.db.docs.has("sangat_blogs/b1");

  it("guest → 401, nothing deleted", async () => {
    expect((await wipe("wipe=true&confirm=DELETE-ALL-ARTICLES")).status).toBe(401);
    expect(intact()).toBe(true);
  });
  it("ordinary member → 403", async () => {
    signInAs({ uid: "m", email: "m@example.test" });
    expect((await wipe("wipe=true&confirm=DELETE-ALL-ARTICLES")).status).toBe(403);
    expect(intact()).toBe(true);
  });
  it("Sevadar (moderator, not Founder) → 403", async () => {
    signInAs({ uid: "s", email: "s@example.test", role: "sevadar" });
    expect((await wipe("wipe=true&confirm=DELETE-ALL-ARTICLES")).status).toBe(403);
    expect(intact()).toBe(true);
  });
  it("Founder on a cookie-only session (no fresh bearer token) → 401", async () => {
    signInAs({ uid: "f", email: FOUNDER_EMAIL, viaCookie: true });
    expect((await wipe("wipe=true&confirm=DELETE-ALL-ARTICLES")).status).toBe(401);
    expect(intact()).toBe(true);
  });
  it("Founder without the typed confirmation → 400, nothing deleted", async () => {
    signInAs({ uid: "f", email: FOUNDER_EMAIL });
    expect((await wipe("wipe=true")).status).toBe(400);
    expect((await wipe("wipe=true&confirm=yes")).status).toBe(400);
    expect(intact()).toBe(true);
    expect(state.moderationLogs).toHaveLength(0);
  });
  it("Founder with bearer token + exact confirmation → wipes and writes an audit record", async () => {
    signInAs({ uid: "f", email: FOUNDER_EMAIL });
    const res = await wipe("wipe=true&confirm=DELETE-ALL-ARTICLES");
    expect(res.status).toBe(200);
    expect(state.db.docs.has("articles/victim1")).toBe(false);
    expect(state.db.docs.has("sangat_blogs/b1")).toBe(false);
    expect(state.moderationLogs).toEqual([expect.objectContaining({ action: "wipe_all_articles", moderatorUid: "f", reversible: false })]);
  });
});

describe("destructive single delete: authorization + audit", () => {
  const del = (id: string) => articlesRoute.DELETE(new Request(`${BASE}?id=${id}`, { method: "DELETE" }));
  beforeEach(() => seedArticle());

  it("guest → 401; member → 403; article survives", async () => {
    expect((await del("victim1")).status).toBe(401);
    signInAs({ uid: "m", email: "m@example.test" });
    expect((await del("victim1")).status).toBe(403);
    expect(state.db.docs.has("articles/victim1")).toBe(true);
  });
  it("Sevadar can delete and the action is audit-logged", async () => {
    signInAs({ uid: "s", email: "s@example.test", role: "sevadar" });
    expect((await del("victim1")).status).toBe(200);
    expect(state.db.docs.has("articles/victim1")).toBe(false);
    expect(state.moderationLogs).toEqual([expect.objectContaining({ action: "delete_article", targetId: "victim1", moderatorUid: "s" })]);
  });
  it("failures return a generic message, not internals", async () => {
    signInAs({ uid: "s", email: "s@example.test", role: "sevadar" });
    state.db.batch = (() => { throw new Error("INTERNAL: project my-secret-project quota"); }) as never;
    const res = await del("victim1");
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("my-secret-project");
  });
});

describe("S3 — deleting an article never deletes arbitrary Storage objects", () => {
  const delSlug = (slug: string) => articleRoute.DELETE(new Request(`${BASE}/${slug}`, { method: "DELETE" }), { params: Promise.resolve({ slug }) });

  it("cover pointing at a private Kirtan object / library scan / foreign bucket: article is deleted, objects are untouched", async () => {
    for (const p of ["kirtan-hidden/secret.mp3", "kirtan-audio/pub.mp3", "library/scan.png", "avatars/other/profile"]) state.bucket.addObject(p, "someone");
    for (const [i, cover] of [
      bucketUrl("kirtan-hidden/secret.mp3"),
      bucketUrl("kirtan-audio/pub.mp3"),
      bucketUrl("library/scan.png"),
      bucketUrl("avatars/other/profile"),
      "https://attacker.example/o/kirtan-hidden%2Fsecret.mp3",
      "https://storage.googleapis.com/OTHER-BUCKET/library/scan.png",
    ].entries()) {
      seedArticle({ id: `a${i}`, slug: `a${i}`, author_id: "writer", cover_image_url: cover });
      signInAs({ uid: "writer", email: "writer@example.test" });
      expect((await delSlug(`a${i}`)).status).toBe(200);
      expect(state.db.docs.has(`articles/a${i}`)).toBe(false);
    }
    expect(state.bucket.deleted).toEqual([]);
    expect([...state.bucket.objects.keys()].sort()).toEqual(["avatars/other/profile", "kirtan-audio/pub.mp3", "kirtan-hidden/secret.mp3", "library/scan.png"]);
  });

  it("the author's own cover image is kept (not deleted) while the article sits in the recycle bin", async () => {
    state.bucket.addObject("site-media/articles/mine-1.jpg", "writer");
    seedArticle({ id: "own1", slug: "own1", author_id: "writer", cover_image_url: bucketUrl("site-media/articles/mine-1.jpg") });
    signInAs({ uid: "writer", email: "writer@example.test" });
    expect((await delSlug("own1")).status).toBe(200);
    expect(state.bucket.deleted).toEqual([]);
    expect(state.bucket.objects.has("site-media/articles/mine-1.jpg")).toBe(true);
  });

  it("an author cannot delete ANOTHER user's uploaded image by pointing their cover at it", async () => {
    state.bucket.addObject("site-media/articles/victim-1.jpg", "victim");
    seedArticle({ id: "own2", slug: "own2", author_id: "writer", cover_image_url: bucketUrl("site-media/articles/victim-1.jpg") });
    signInAs({ uid: "writer", email: "writer@example.test" });
    expect((await delSlug("own2")).status).toBe(200);
    expect(state.bucket.deleted).toEqual([]);
  });

  it("legacy uploads with no recorded owner are left alone for ordinary authors", async () => {
    state.bucket.addObject("site-media/articles/legacy.jpg"); // no ownerUid
    seedArticle({ id: "own3", slug: "own3", author_id: "writer", cover_image_url: bucketUrl("site-media/articles/legacy.jpg") });
    signInAs({ uid: "writer", email: "writer@example.test" });
    await delSlug("own3");
    expect(state.bucket.deleted).toEqual([]);
  });

  it("a Sevadar removing someone else's article leaves every storage object untouched", async () => {
    state.bucket.addObject("site-media/articles/x.jpg", "victim");
    state.bucket.addObject("kirtan-hidden/s.mp3", "victim");
    seedArticle({ id: "m1", slug: "m1", author_id: "victim", cover_image_url: bucketUrl("site-media/articles/x.jpg") });
    seedArticle({ id: "m2", slug: "m2", author_id: "victim", cover_image_url: bucketUrl("kirtan-hidden/s.mp3") });
    signInAs({ uid: "s", email: "s@example.test", role: "sevadar" });
    await delSlug("m1");
    await delSlug("m2");
    expect(state.bucket.deleted).toEqual([]);
    expect(state.bucket.objects.has("kirtan-hidden/s.mp3")).toBe(true);
  });
});

describe("S11 — editorial status changes", () => {
  const patch = (slug: string, body: Record<string, unknown>) => articleRoute.PATCH(jsonRequest(`${BASE}/${slug}`, { method: "PATCH", body }), { params: Promise.resolve({ slug }) });

  it("a Scholar cannot publish someone else's draft", async () => {
    seedArticle({ id: "d1", slug: "d1", author_id: "victim", status: "draft" });
    signInAs({ uid: "sch", email: "sch@example.test", role: "scholar" });
    const res = await patch("d1", { status: "published" });
    expect(res.status).toBe(403);
    expect(state.db.read("articles/d1")?.status).toBe("draft");
  });
  it("the author can still publish their own draft", async () => {
    seedArticle({ id: "d2", slug: "d2", author_id: "writer", status: "draft" });
    signInAs({ uid: "writer", email: "writer@example.test" });
    expect((await patch("d2", { status: "published" })).status).toBe(200);
  });
  it("a Sevadar can still hide an article; Scholars can still review without changing status", async () => {
    seedArticle({ id: "d3", slug: "d3", author_id: "victim", status: "published" });
    signInAs({ uid: "sch", email: "sch@example.test", role: "scholar" });
    expect((await patch("d3", { review_note: "Looks careful." })).status).toBe(200);
    signInAs({ uid: "s", email: "s@example.test", role: "sevadar" });
    expect((await patch("d3", { status: "hidden" })).status).toBe(200);
  });
  it("a banned/muted account cannot edit", async () => {
    seedArticle({ id: "d4", slug: "d4", author_id: "writer", status: "draft" });
    signInAs({ uid: "writer", email: "writer@example.test", restricted: true });
    expect((await patch("d4", { title: "New title here" })).status).toBe(403);
  });
});
