import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Minimal ordered fake Firestore: collection(path) -> orderBy/where/startAfter/limit/get.
type Row = { id: string; data: Record<string, unknown> };
const store = new Map<string, Row[]>();

class Q {
  constructor(private path: string, private rows: Row[], private after: string | null = null, private max = Infinity) {}
  orderBy() { return this; }
  where(field: string, _op: string, value: unknown) {
    return new Q(this.path, this.rows.filter((r) => r.data[field] === value), this.after, this.max);
  }
  startAfter(snap: { id: string }) { return new Q(this.path, this.rows, snap.id, this.max); }
  limit(n: number) { return new Q(this.path, this.rows, this.after, n); }
  async get() {
    let rows = this.rows;
    if (this.after !== null) rows = rows.slice(rows.findIndex((r) => r.id === this.after) + 1);
    const docs = rows.slice(0, this.max).map((r) => ({ id: r.id, data: () => r.data }));
    return { docs, empty: docs.length === 0 };
  }
  doc(id: string) {
    const row = this.rows.find((r) => r.id === id);
    const self = this;
    return {
      id,
      async get() { return { id, exists: Boolean(row), data: () => row?.data }; },
      collection(name: string) { const p = `${self.path}/${id}/${name}`; return new Q(p, store.get(p) ?? []); },
    };
  }
}
const fakeDb = { collection: (p: string) => new Q(p, store.get(p) ?? []) };

vi.mock("@/lib/firebase/admin", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getSafeAdminDb: () => ({ db: fakeDb, error: null }),
  getVerifiedUserWithRole: async () => ({ isModerator: false, isAdmin: false }),
}));

import { GET as getComments } from "@/app/api/post-comments/route";
import { GET as getReshares } from "@/app/api/reshares/route";

const ts = (i: number) => new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString();
const get = (url: string) => new NextRequest(`http://localhost${url}`);

describe("comments pagination (synthetic data)", () => {
  // 7 comments; c3..c5 are hidden (an entire page of hidden comments).
  store.set("articles", [{ id: "post1", data: { status: "published" } }]);
  store.set(
    "articles/post1/comments",
    Array.from({ length: 7 }, (_, i) => ({
      id: `c${i + 1}`,
      data: { body: `body ${i + 1}`, created_at: ts(i), is_hidden: i >= 2 && i <= 4, post_id: "post1" },
    }))
  );

  it("walks every visible comment once, even across an all-hidden page", async () => {
    const seen: string[] = [];
    let cursor: string | null = null;
    for (let guard = 0; guard < 10; guard++) {
      const url: string = `/api/post-comments?postId=post1&limit=2${cursor ? `&cursor=${cursor}` : ""}`;
      const json: { comments: { id: string }[]; nextCursor: string | null } = await (await getComments(get(url))).json();
      seen.push(...json.comments.map((c) => c.id));
      cursor = json.nextCursor;
      if (!cursor) break;
    }
    expect(seen).toEqual(["c1", "c2", "c6", "c7"]);
  });

  it("an unknown (deleted) cursor returns an empty final page, not page 1 again", async () => {
    const json = await (await getComments(get("/api/post-comments?postId=post1&cursor=gone"))).json();
    expect(json.comments).toEqual([]);
    expect(json.nextCursor).toBeNull();
  });
});

describe("reshares pagination (synthetic data)", () => {
  store.set(
    "profiles/u1/reshares",
    Array.from({ length: 5 }, (_, i) => ({
      id: `r${i + 1}`,
      data: { user_id: "u1", target_id: `t${i}`, target_title: `Title ${i}`, target_type: "sikhstacks", created_at: ts(10 - i) },
    }))
  );
  store.set("profiles", [{ id: "u1", data: {} }]);

  it("pages through all reshares for a user without gaps or repeats", async () => {
    const seen: string[] = [];
    let cursor: string | null = null;
    for (let guard = 0; guard < 10; guard++) {
      const url: string = `/api/reshares?userId=u1&limit=2${cursor ? `&cursor=${cursor}` : ""}`;
      const json: { reshares: { id: string }[]; nextCursor: string | null } = await (await getReshares(get(url))).json();
      seen.push(...json.reshares.map((r) => r.id));
      cursor = json.nextCursor;
      if (!cursor) break;
    }
    expect(seen).toEqual(["r1", "r2", "r3", "r4", "r5"]);
  });

  it("unknown cursor yields an empty final page", async () => {
    const json = await (await getReshares(get("/api/reshares?userId=u1&cursor=gone"))).json();
    expect(json.reshares).toEqual([]);
    expect(json.nextCursor).toBeNull();
  });
});
