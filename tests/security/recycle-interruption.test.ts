import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, resetState, signInAs, state } from "./helpers/mock-admin";
import { FakeDocRef } from "./helpers/fake-firestore";
import { _resetRateLimitBucketsForTests } from "@/lib/rate-limit";

vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("./helpers/mock-admin")).publicContentCacheFactory());

import { GET, POST } from "@/app/api/recycle/route";
import * as articles from "@/app/api/articles/[slug]/route";

const origin = "https://local.test/api/recycle";
const image = "site-media/qa/synthetic.jpg";
const url = () => "https://firebasestorage.googleapis.com/v0/b/" + state.bucket.name + "/o/" + encodeURIComponent(image) + "?alt=media";
const post = (operation: object) => POST(new Request(origin, { method: "POST", body: JSON.stringify(operation) }));
const list = async () => (await (await GET(new Request(origin))).json()).items;

beforeEach(() => {
  resetState();
  _resetRateLimitBucketsForTests();
  signInAs({ uid: "local-founder", email: FOUNDER_EMAIL });
  state.bucket.addObject(image);
});

afterEach(() => { vi.restoreAllMocks(); });

describe("Image recycling recovery and shared cover safety", () => {
  it("keeps the original when the durable intent cannot be written", async () => {
    vi.spyOn(FakeDocRef.prototype, "set").mockRejectedValueOnce(new Error("Synthetic intent write failure"));
    expect((await post({ action: "recycle_image", url: url() })).ok).toBe(false);
    expect(state.bucket.objects.has(image)).toBe(true);
    expect(await list()).toEqual([]);
  });

  it("recovers a move when the final index write fails", async () => {
    const original = FakeDocRef.prototype.set;
    vi.spyOn(FakeDocRef.prototype, "set").mockImplementationOnce(original)
      .mockRejectedValueOnce(new Error("Synthetic final index write failure"));
    expect((await post({ action: "recycle_image", url: url() })).ok).toBe(false);
    expect(state.bucket.objects.has(image)).toBe(false);
    expect([...state.db.docs.values()].some(doc => doc.state === "pending")).toBe(true);
    const entries = await list();
    expect(entries).toHaveLength(1);
    expect(entries[0].state).toBe("recycled");
    expect(state.bucket.objects.has(entries[0].recycledPath)).toBe(true);
  });

  it("reconciles a restore interrupted after the object moved", async () => {
    const { id } = await (await post({ action: "recycle_image", url: url() })).json();
    vi.spyOn(FakeDocRef.prototype, "delete").mockRejectedValueOnce(new Error("Synthetic index deletion failure"));
    expect((await post({ action: "restore", id })).status).toBe(500);
    expect(state.bucket.objects.has(image)).toBe(true);
    expect(await list()).toEqual([]);
  });

  it("preserves a shared image when another published article uses a different URL for the same object", async () => {
    state.db.seed("articles/qa-a", { id: "qa-a", slug: "qa-one", title: "QA one", author_id: "writer", status: "published", cover_image_url: url() });
    state.db.seed("article_slugs/qa-one", { slug: "qa-one", article_id: "qa-a" });
    state.db.seed("articles/qa-b", { id: "qa-b", slug: "qa-two", title: "QA two", author_id: "writer", status: "published", cover_image_url: url() + "&token=synthetic-rotated-token" });
    signInAs({ uid: "writer", email: "writer@example.test" });
    const request = new Request("https://local.test/api/articles/qa-one", { method: "DELETE" });
    expect((await articles.DELETE(request, { params: Promise.resolve({ slug: "qa-one" }) })).status).toBe(200);
    signInAs({ uid: "local-founder", email: FOUNDER_EMAIL });
    const [entry] = await list();
    expect((await post({ action: "purge", id: entry.id, confirm: "DELETE-FOREVER" })).status).toBe(200);
    expect(state.bucket.objects.has(image)).toBe(true);
  });
});
