import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, resetState, signInAs, state } from "./helpers/mock-admin";
import { _resetRateLimitBucketsForTests } from "@/lib/rate-limit";

vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("./helpers/mock-admin")).publicContentCacheFactory());

import * as recycle from "@/app/api/recycle/route";
import * as articleRoute from "@/app/api/articles/[slug]/route";

const BASE = "https://site.test/api/recycle";
const post = (body: unknown) =>
  recycle.POST(new Request(BASE, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
const list = () => recycle.GET(new Request(BASE));
const bucketUrl = (p: string) => `https://firebasestorage.googleapis.com/v0/b/${state.bucket.name}/o/${encodeURIComponent(p)}?alt=media`;
const delSlug = (slug: string) =>
  articleRoute.DELETE(new Request(`https://site.test/api/articles/${slug}`, { method: "DELETE" }), { params: Promise.resolve({ slug }) });

function seedArticle() {
  state.db.seed("articles/a1", { id: "a1", slug: "hello", title: "Hello", author_id: "w1", status: "published", cover_image_url: bucketUrl("site-media/articles/c.jpg") });
  state.db.seed("article_slugs/hello", { slug: "hello", article_id: "a1" });
  state.bucket.addObject("site-media/articles/c.jpg", "w1");
}
const founder = () => signInAs({ uid: "f1", email: FOUNDER_EMAIL });
const bin = async (): Promise<any[]> => (await (await list()).json()).items;

beforeEach(() => {
  resetState();
  _resetRateLimitBucketsForTests();
});

describe("recycle bin access", () => {
  it("only the Founder can list, restore, purge or recycle", async () => {
    expect((await list()).status).toBe(401);
    signInAs({ uid: "s", email: "s@example.test", role: "sevadar" });
    expect((await list()).status).toBe(403);
    expect((await post({ action: "restore", id: "x" })).status).toBe(403);
    expect((await post({ action: "purge", id: "x", confirm: "DELETE-FOREVER" })).status).toBe(403);
    expect((await post({ action: "recycle_image", url: "x" })).status).toBe(403);
  });
});

describe("articles", () => {
  it("deleting an article snapshots it, keeps the cover image, and restore brings it back", async () => {
    seedArticle();
    signInAs({ uid: "w1", email: "w@example.test" });
    expect((await delSlug("hello")).status).toBe(200);
    expect(state.db.read("articles/a1")).toBeUndefined();
    expect(state.bucket.objects.has("site-media/articles/c.jpg")).toBe(true);

    founder();
    const items = await bin();
    expect(items).toHaveLength(1);
    expect(items[0]!).toMatchObject({ kind: "article", title: "Hello", deletedBy: "w1" });
    expect(items[0]!).not.toHaveProperty("snapshot");

    expect((await post({ action: "restore", id: items[0]!.id })).status).toBe(200);
    expect((state.db.read("articles/a1") as any).title).toBe("Hello");
    expect(state.db.read("article_slugs/hello")).toBeDefined();
    expect(await bin()).toHaveLength(0);
  });

  it("restore is refused (409) when the slug has since been taken", async () => {
    seedArticle();
    signInAs({ uid: "w1", email: "w@example.test" });
    await delSlug("hello");
    state.db.seed("article_slugs/hello", { slug: "hello", article_id: "other" });
    founder();
    const item = (await bin())[0]!;
    expect((await post({ action: "restore", id: item.id })).status).toBe(409);
    expect(await bin()).toHaveLength(1);
  });

  it("purge needs the typed confirmation, then removes the entry and its managed cover", async () => {
    seedArticle();
    signInAs({ uid: "w1", email: "w@example.test" });
    await delSlug("hello");
    founder();
    const item = (await bin())[0]!;
    expect((await post({ action: "purge", id: item.id })).status).toBe(400);
    expect(await bin()).toHaveLength(1);
    expect((await post({ action: "purge", id: item.id, confirm: "DELETE-FOREVER" })).status).toBe(200);
    expect(await bin()).toHaveLength(0);
    expect(state.bucket.objects.has("site-media/articles/c.jpg")).toBe(false);
  });
});

describe("images", () => {
  it("moves a managed image out of public paths and restores it", async () => {
    state.bucket.addObject("site-media/pics/a.jpg", "u1");
    founder();
    const r = await (await post({ action: "recycle_image", url: bucketUrl("site-media/pics/a.jpg") })).json();
    expect(r.ok).toBe(true);
    expect(state.bucket.objects.has("site-media/pics/a.jpg")).toBe(false);
    const item = (await bin())[0]!;
    expect(item.recycledPath.startsWith("recycle-bin/")).toBe(true);
    expect((await post({ action: "restore", id: item.id })).status).toBe(200);
    expect(state.bucket.objects.has("site-media/pics/a.jpg")).toBe(true);
  });

  it("refuses system paths such as private Kirtan audio", async () => {
    state.bucket.addObject("kirtan-hidden/s.mp3", "u1");
    founder();
    expect((await post({ action: "recycle_image", url: bucketUrl("kirtan-hidden/s.mp3") })).status).toBe(400);
    expect(state.bucket.objects.has("kirtan-hidden/s.mp3")).toBe(true);
  });

  it("rejects malformed ids", async () => {
    founder();
    expect((await post({ action: "restore", id: "../x" })).status).toBe(400);
  });
});

describe("interrupted image operations are recoverable", () => {
  const u = () => bucketUrl("site-media/pics/b.jpg");
  const docs = () => [...(state.db as any).docs.keys()].filter((k: string) => k.startsWith("recycle_bin/"));

  it("a storage failure mid-recycle leaves a pending record, nothing is lost, and retry completes it", async () => {
    state.bucket.addObject("site-media/pics/b.jpg", "u1");
    founder();
    state.bucket.failNext.add("move");
    const first = await (await post({ action: "recycle_image", url: u() })).json();
    expect(first.ok).toBe(false);
    expect(state.bucket.objects.has("site-media/pics/b.jpg")).toBe(true); // still safe
    expect(docs()).toHaveLength(1); // durable intent recorded
    // Opening the bin reconciles automatically.
    const items = await bin();
    expect(items).toHaveLength(1);
    expect(items[0]!.state).toBe("recycled");
    expect(state.bucket.objects.has("site-media/pics/b.jpg")).toBe(false);
    expect([...state.bucket.objects.keys()].some((k) => k.startsWith("recycle-bin/"))).toBe(true);
  });

  it("recycling the same image twice is idempotent (one record, no duplicate objects)", async () => {
    state.bucket.addObject("site-media/pics/b.jpg", "u1");
    founder();
    await post({ action: "recycle_image", url: u() });
    const second = await (await post({ action: "recycle_image", url: u() })).json();
    expect(second.ok).toBe(true);
    expect(docs()).toHaveLength(1);
  });

  it("a crash after the object moved but before the record was finalised is completed, not duplicated", async () => {
    state.bucket.addObject("site-media/pics/b.jpg", "u1");
    founder();
    await post({ action: "recycle_image", url: u() });
    const id = docs()[0]!.split("/")[1]!;
    const rec = state.db.read(`recycle_bin/${id}`) as any;
    state.db.seed(`recycle_bin/${id}`, { ...rec, state: "pending" }); // simulate lost finalise write
    const items = await bin();
    expect(items[0]!.state).toBe("recycled");
    expect(items).toHaveLength(1);
  });

  it("a failed restore keeps the image in the bin and a later reconcile finishes it", async () => {
    state.bucket.addObject("site-media/pics/b.jpg", "u1");
    founder();
    await post({ action: "recycle_image", url: u() });
    const item = (await bin())[0]!;
    state.bucket.failNext.add("move");
    expect((await post({ action: "restore", id: item.id })).status).toBe(500);
    // Image is still in the bin copy; nothing lost.
    expect([...state.bucket.objects.keys()].some((k) => k.startsWith("recycle-bin/"))).toBe(true);
    await post({ action: "recover" });
    expect(state.bucket.objects.has("site-media/pics/b.jpg")).toBe(true);
    expect(docs()).toHaveLength(0);
  });

  it("a failed purge is finished by reconcile and the object is really gone", async () => {
    state.bucket.addObject("site-media/pics/b.jpg", "u1");
    founder();
    await post({ action: "recycle_image", url: u() });
    const item = (await bin())[0]!;
    state.bucket.failNext.add("delete");
    expect((await post({ action: "purge", id: item.id, confirm: "DELETE-FOREVER" })).status).toBe(500);
    await post({ action: "recover" });
    expect([...state.bucket.objects.keys()].some((k) => k.startsWith("recycle-bin/"))).toBe(false);
    expect(docs()).toHaveLength(0);
  });

  it("restore never overwrites an object that has taken the original path", async () => {
    state.bucket.addObject("site-media/pics/b.jpg", "u1");
    founder();
    await post({ action: "recycle_image", url: u() });
    state.bucket.addObject("site-media/pics/b.jpg", "someone-else");
    const item = (await bin())[0]!;
    expect((await post({ action: "restore", id: item.id })).status).toBe(409);
    expect(await bin()).toHaveLength(1);
  });
});

describe("shared cover images", () => {
  it("purging one article keeps the image while another live or recycled article still uses it", async () => {
    const url = bucketUrl("site-media/articles/shared.jpg");
    state.bucket.addObject("site-media/articles/shared.jpg", "w1");
    state.db.seed("articles/a1", { id: "a1", slug: "one", title: "One", author_id: "w1", cover_image_url: url });
    state.db.seed("article_slugs/one", { slug: "one", article_id: "a1" });
    state.db.seed("articles/a2", { id: "a2", slug: "two", title: "Two", author_id: "w1", cover_image_url: url });
    state.db.seed("article_slugs/two", { slug: "two", article_id: "a2" });
    signInAs({ uid: "w1", email: "w@example.test" });
    await delSlug("one");
    founder();
    const [one] = await bin();
    expect((await post({ action: "purge", id: one!.id, confirm: "DELETE-FOREVER" })).status).toBe(200);
    expect(state.bucket.objects.has("site-media/articles/shared.jpg")).toBe(true); // a2 still uses it
    signInAs({ uid: "w1", email: "w@example.test" });
    await delSlug("two");
    founder();
    const [two] = await bin();
    expect((await post({ action: "purge", id: two!.id, confirm: "DELETE-FOREVER" })).status).toBe(200);
    expect(state.bucket.objects.has("site-media/articles/shared.jpg")).toBe(false); // last user gone
  });
  it("an image used as a live article cover cannot be recycled directly", async () => {
    const url = bucketUrl("site-media/articles/inuse.jpg");
    state.bucket.addObject("site-media/articles/inuse.jpg", "w1");
    state.db.seed("articles/a9", { id: "a9", slug: "nine", title: "Nine", cover_image_url: url });
    founder();
    const r = await post({ action: "recycle_image", url });
    expect(r.status).toBe(400);
    expect(state.bucket.objects.has("site-media/articles/inuse.jpg")).toBe(true);
  });
});

describe("shared image protection compares Storage objects, not URL text", () => {
  const path = "site-media/articles/canon.jpg";
  const variants = () => {
    const b = state.bucket.name;
    return [
      `https://firebasestorage.googleapis.com/v0/b/${b}/o/${encodeURIComponent(path)}?alt=media&token=abc`,
      `https://firebasestorage.googleapis.com/v0/b/${b}/o/${path}?alt=media`,
      `https://storage.googleapis.com/${b}/${path}`,
      `https://${b}.storage.googleapis.com/${path}`,
    ];
  };
  it("a different URL for the same object keeps it from being purged or recycled", async () => {
    const [v0, v1, v2, v3] = variants() as [string, string, string, string];
    state.bucket.addObject(path, "w1");
    state.db.seed("articles/a1", { id: "a1", slug: "one", title: "One", author_id: "w1", cover_image_url: v0 });
    state.db.seed("article_slugs/one", { slug: "one", article_id: "a1" });
    state.db.seed("articles/a2", { id: "a2", slug: "two", title: "Two", author_id: "w1", cover_image_url: v1 });
    state.db.seed("article_slugs/two", { slug: "two", article_id: "a2" });
    state.db.seed("articles/a3", { id: "a3", slug: "three", title: "Three", author_id: "w1", cover_image_url: v2 });
    state.db.seed("article_slugs/three", { slug: "three", article_id: "a3" });
    founder();
    // direct recycle by yet another spelling of the URL is refused while articles use the object
    expect((await post({ action: "recycle_image", url: v3 })).status).toBe(400);
    signInAs({ uid: "w1", email: "w@example.test" });
    await delSlug("one");
    await delSlug("two");
    founder();
    for (const e of await bin()) {
      expect((await post({ action: "purge", id: e.id, confirm: "DELETE-FOREVER" })).status).toBe(200);
      expect(state.bucket.objects.has(path)).toBe(true); // a3 (a different URL form) still uses it
    }
    signInAs({ uid: "w1", email: "w@example.test" });
    await delSlug("three");
    founder();
    const [last] = await bin();
    await post({ action: "purge", id: last!.id, confirm: "DELETE-FOREVER" });
    expect(state.bucket.objects.has(path)).toBe(false);
  });
});
