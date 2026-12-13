import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, jsonRequest, resetState, signInAs, state } from "./helpers/mock-admin";
import { _resetRateLimitBucketsForTests } from "@/lib/rate-limit";

vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("./helpers/mock-admin")).publicContentCacheFactory());
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("firebase-admin/storage", async () => {
  const h = await import("./helpers/mock-admin");
  return {
    getStorage: () => ({ bucket: () => h.state.bucket }),
    getDownloadURL: async () => {
      throw new Error("use fallback url");
    },
  };
});

import * as uploadRoute from "@/app/api/upload-image/route";
import * as postRoute from "@/app/api/posts/[id]/route";
import * as profilesRoute from "@/app/api/profiles/route";
import * as sikhinterestRoute from "@/app/api/sikhinterest/route";

const bucketUrl = (p: string) => `https://firebasestorage.googleapis.com/v0/b/${state.bucket.name}/o/${encodeURIComponent(p)}?alt=media&token=t`;

beforeEach(() => {
  resetState();
  _resetRateLimitBucketsForTests();
});

/* ---------------------------------------------------------------- upload */
function uploadReq(headers: Record<string, string> = {}, folder = "articles") {
  const fd = new FormData();
  fd.set("file", new File([new Uint8Array([1, 2, 3])], "pic.png", { type: "image/png" }));
  fd.set("folder", folder);
  fd.set("recordId", "rec1");
  return new Request("https://site.test/api/upload-image", { method: "POST", headers, body: fd });
}

describe("upload-image", () => {
  it("guests (and a bare x-admin-token header) are rejected", async () => {
    expect((await uploadRoute.POST(uploadReq())).status).toBe(401);
    expect((await uploadRoute.POST(uploadReq({ "x-admin-token": "payload.sig" }))).status).toBe(401);
    expect(state.bucket.objects.size).toBe(0);
  });

  it("a signed-in member can upload and the uploader uid is recorded for later ownership checks", async () => {
    signInAs({ uid: "writer", email: "writer@example.test" });
    const res = await uploadRoute.POST(uploadReq());
    expect(res.status).toBe(200);
    const { path } = await res.json();
    expect(path.startsWith("site-media/articles/")).toBe(true);
    expect(state.bucket.objects.get(path)?.metadata.ownerUid).toBe("writer");
  });

  it("restricted accounts are blocked, Founder is not", async () => {
    signInAs({ uid: "w", email: "w@example.test", restricted: true });
    expect((await uploadRoute.POST(uploadReq())).status).toBe(403);
    signInAs({ uid: "f", email: FOUNDER_EMAIL });
    expect((await uploadRoute.POST(uploadReq())).status).toBe(200);
  });

  it("role-gated folders still require the role", async () => {
    signInAs({ uid: "m", email: "m@example.test" });
    expect((await uploadRoute.POST(uploadReq({}, "flyers"))).status).toBe(403);
    expect((await uploadRoute.POST(uploadReq({}, "heritage-frames"))).status).toBe(403);
    signInAs({ uid: "pe", email: "pe@example.test", role: "page_editor" });
    expect((await uploadRoute.POST(uploadReq({}, "heritage-frames"))).status).toBe(200);
  });

  it("per-user upload throttle (cost / abuse control)", async () => {
    signInAs({ uid: "spammer", email: "s@example.test" });
    const codes: number[] = [];
    for (let i = 0; i < 14; i += 1) codes.push((await uploadRoute.POST(uploadReq())).status);
    expect(codes.slice(0, 12).every((c) => c === 200)).toBe(true);
    expect(codes.slice(12)).toEqual([429, 429]);
  });

  it("storage failures return a generic message", async () => {
    signInAs({ uid: "w", email: "w@example.test" });
    const original = state.bucket.file.bind(state.bucket);
    state.bucket.file = ((p: string) => ({ ...original(p), save: async () => { throw new Error("gs://prod-bucket-internal quota exceeded"); } })) as never;
    const res = await uploadRoute.POST(uploadReq());
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("prod-bucket-internal");
  });
});

/* ----------------------------------------------------------------- posts */
describe("S3 — community post deletion", () => {
  const del = (id: string) => postRoute.DELETE(new Request(`https://site.test/api/posts/${id}`, { method: "DELETE" }), { params: Promise.resolve({ id }) });

  it("hostile image_url (private Kirtan vault / other bucket) deletes the post but never the object", async () => {
    state.bucket.addObject("kirtan-hidden/s.mp3", "x");
    state.bucket.addObject("library/scan.png", "x");
    state.db.seed("sikhinterest_posts/p1", { author_id: "writer", image_url: bucketUrl("kirtan-hidden/s.mp3") });
    state.db.seed("sikhinterest_posts/p2", { author_id: "writer", image_url: "https://storage.googleapis.com/OTHER/library/scan.png" });
    signInAs({ uid: "writer", email: "w@example.test" });
    expect((await del("p1")).status).toBe(200);
    expect((await del("p2")).status).toBe(200);
    expect(state.db.docs.has("sikhinterest_posts/p1")).toBe(false);
    expect(state.bucket.deleted).toEqual([]);
  });

  it("the author's own uploaded image is still removed with the post", async () => {
    state.bucket.addObject("sikhstacks/writer/art.png");
    state.db.seed("sikhinterest_posts/p3", { author_id: "writer", image_url: bucketUrl("sikhstacks/writer/art.png") });
    signInAs({ uid: "writer", email: "w@example.test" });
    expect((await del("p3")).status).toBe(200);
    expect(state.bucket.deleted).toEqual(["sikhstacks/writer/art.png"]);
  });

  it("another member's image cannot be removed by attaching it to your own post", async () => {
    state.bucket.addObject("sikhstacks/victim/art.png");
    state.db.seed("sikhinterest_posts/p4", { author_id: "writer", image_url: bucketUrl("sikhstacks/victim/art.png") });
    signInAs({ uid: "writer", email: "w@example.test" });
    await del("p4");
    expect(state.bucket.deleted).toEqual([]);
  });

  it("only the author or the Founder may delete; guests and x-admin-token cannot", async () => {
    state.db.seed("sikhinterest_posts/p5", { author_id: "writer" });
    expect((await postRoute.DELETE(new Request("https://site.test/api/posts/p5", { method: "DELETE", headers: { "x-admin-token": "a.b" } }), { params: Promise.resolve({ id: "p5" }) })).status).toBe(401);
    signInAs({ uid: "other", email: "o@example.test" });
    expect((await del("p5")).status).toBe(403);
    expect(state.db.docs.has("sikhinterest_posts/p5")).toBe(true);
    signInAs({ uid: "f", email: FOUNDER_EMAIL });
    expect((await del("p5")).status).toBe(200);
    expect(state.moderationLogs).toEqual([expect.objectContaining({ action: "delete_post", targetId: "p5" })]);
  });

  it("sikhinterest create rejects hostile image URLs", async () => {
    signInAs({ uid: "w", email: "w@example.test" });
    const res = await sikhinterestRoute.POST(jsonRequest("https://site.test/api/sikhinterest", { body: { title: "Art", description: "Desc", image_url: "javascript:alert(1)" } }) as never);
    expect(res.status).toBe(400);
  });
});

/* -------------------------------------------------------------- profiles */
describe("S6 — username takeover", () => {
  const save = (body: Record<string, unknown>) => profilesRoute.POST(jsonRequest("https://site.test/api/profiles", { body }) as never);
  beforeEach(() => {
    state.db.seed("usernames/khalsa", { username: "khalsa", user_id: "owner" });
    state.db.seed("profiles/owner", { id: "owner", username: "khalsa", role: "member" });
  });

  it("an attacker cannot claim an existing username (409) and the claim still belongs to the owner", async () => {
    signInAs({ uid: "attacker", email: "attacker@example.test" });
    const res = await save({ username: "khalsa", display_name: "Imposter" });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("username_taken");
    expect(state.db.read("usernames/khalsa")).toMatchObject({ user_id: "owner" });
    expect(state.db.read("profiles/attacker")).toBeUndefined();
  });

  it("case / @ variants of a taken name are also refused", async () => {
    signInAs({ uid: "attacker", email: "attacker@example.test" });
    for (const u of ["KHALSA", "@khalsa", " khalsa "]) expect((await save({ username: u })).status).toBe(409);
    expect(state.db.read("usernames/khalsa")).toMatchObject({ user_id: "owner" });
  });

  it("the owner keeps their own name when re-saving the profile", async () => {
    signInAs({ uid: "owner", email: "owner@example.test" });
    const res = await save({ username: "khalsa", display_name: "Owner" });
    expect(res.status).toBe(200);
    expect(state.db.read("usernames/khalsa")).toMatchObject({ user_id: "owner" });
  });

  it("a user whose e-mail prefix collides gets a disambiguated default instead of taking over", async () => {
    signInAs({ uid: "newuser123", email: "khalsa@other.test" });
    const res = await save({ display_name: "New" }); // no explicit username → derived from e-mail
    expect(res.status).toBe(200);
    const { profile } = await res.json();
    expect(profile.username).not.toBe("khalsa");
    expect(state.db.read("usernames/khalsa")).toMatchObject({ user_id: "owner" });
    expect(state.db.read(`usernames/${profile.username}`)).toMatchObject({ user_id: "newuser123" });
  });

  it("renaming releases the old name only if the caller owned it, and claims the new one", async () => {
    signInAs({ uid: "owner", email: "owner@example.test" });
    expect((await save({ username: "khalsa2" })).status).toBe(200);
    expect(state.db.read("usernames/khalsa2")).toMatchObject({ user_id: "owner" });
    expect(state.db.read("usernames/khalsa")).toBeUndefined();
  });

  it("a stale prevUsername pointing at another account's claim is never deleted", async () => {
    state.db.seed("profiles/drifter", { id: "drifter", username: "khalsa" }); // data drift: profile says khalsa
    signInAs({ uid: "drifter", email: "d@example.test" });
    expect((await save({ username: "freshname" })).status).toBe(200);
    expect(state.db.read("usernames/khalsa")).toMatchObject({ user_id: "owner" });
  });

  it("guests cannot save profiles", async () => {
    expect((await save({ username: "x" })).status).toBe(401);
  });

  it("role cannot be set through this endpoint", async () => {
    signInAs({ uid: "owner", email: "owner@example.test" });
    await save({ username: "khalsa", role: "founder" });
    expect(state.db.read("profiles/owner")?.role).toBe("member");
  });
});

describe("Sangat directory is opt-in", () => {
  const get = (q: string) => profilesRoute.GET({ nextUrl: new URL(`https://site.test/api/profiles?${q}`), headers: new Headers() } as never);
  const save = (body: Record<string, unknown>) => profilesRoute.POST(jsonRequest("https://site.test/api/profiles", { body }) as never);
  beforeEach(() => {
    state.db.seed("profiles/listed", { id: "listed", username: "listed_one", display_name: "Listed", directory_listed: true, role: "member" });
    state.db.seed("profiles/quiet", { id: "quiet", username: "quiet_one", display_name: "Quiet", role: "member" });
    state.db.seed("usernames/quiet_one", { username: "quiet_one", user_id: "quiet" });
  });

  it("the directory lists only members who opted in", async () => {
    const body = await (await get("directory=true")).json();
    expect(body.members.map((m: { uid: string }) => m.uid)).toEqual(["listed"]);
  });

  it("an unlisted profile is private to others, by id or by username", async () => {
    expect((await get("id=quiet")).status).toBe(404);
    expect((await get("id=quiet_one")).status).toBe(404);
    signInAs({ uid: "someone", email: "someone@example.test" });
    expect((await get("id=quiet")).status).toBe(404);
    expect((await get("id=listed")).status).toBe(200);
  });

  it("the owner and the Founder can still see an unlisted profile", async () => {
    signInAs({ uid: "quiet", email: "quiet@example.test" });
    expect((await get("id=quiet")).status).toBe(200);
    signInAs({ uid: "f1", email: FOUNDER_EMAIL });
    expect((await get("id=quiet")).status).toBe(200);
  });

  it("new profiles start unlisted; the owner can opt in and out; saving without the field keeps the choice", async () => {
    signInAs({ uid: "fresh", email: "fresh@example.test" });
    expect((await save({ display_name: "Fresh" })).status).toBe(200);
    expect(state.db.read("profiles/fresh")?.directory_listed).toBe(false);
    await save({ display_name: "Fresh", directory_listed: true });
    expect(state.db.read("profiles/fresh")?.directory_listed).toBe(true);
    await save({ display_name: "Fresh again" });
    expect(state.db.read("profiles/fresh")?.directory_listed).toBe(true);
    await save({ display_name: "Fresh", directory_listed: false });
    expect(state.db.read("profiles/fresh")?.directory_listed).toBe(false);
  });
});
