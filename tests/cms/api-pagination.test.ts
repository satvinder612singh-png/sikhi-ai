import { describe, expect, it } from "vitest";
import { paginate, parsePageParams } from "@/lib/api-pagination";

const sp = (q: string) => new URLSearchParams(q);
const docs = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `d${i + 1}` }));

describe("parsePageParams", () => {
  it("uses defaults and clamps to max", () => {
    expect(parsePageParams(sp(""), 100, 200)).toEqual({ pageSize: 100, cursor: null });
    expect(parsePageParams(sp("limit=9999"), 100, 200).pageSize).toBe(200);
    expect(parsePageParams(sp("limit=0"), 100, 200).pageSize).toBe(100);
    expect(parsePageParams(sp("limit=abc"), 100, 200).pageSize).toBe(100);
    expect(parsePageParams(sp("limit=-5"), 100, 200).pageSize).toBe(100);
  });
  it("accepts document-id cursors only", () => {
    expect(parsePageParams(sp("cursor=abc_123-X"), 10, 20).cursor).toBe("abc_123-X");
    expect(parsePageParams(sp("cursor=a/b"), 10, 20).cursor).toBeNull();
    expect(parsePageParams(sp("cursor=.."), 10, 20).cursor).toBeNull();
    expect(parsePageParams(sp("cursor=" + "a".repeat(201)), 10, 20).cursor).toBeNull();
  });
});

describe("paginate", () => {
  it("returns no cursor when everything fits", () => {
    expect(paginate(docs(3), 5)).toEqual({ items: docs(3), nextCursor: null });
    expect(paginate(docs(5), 5).nextCursor).toBeNull();
  });
  it("returns the last item id when one extra row was fetched", () => {
    const r = paginate(docs(6), 5);
    expect(r.items).toHaveLength(5);
    expect(r.nextCursor).toBe("d5");
  });
  it("walking pages visits every item exactly once", () => {
    const all = docs(23);
    const seen: string[] = [];
    let cursor: string | null = null;
    for (let guard = 0; guard < 20; guard++) {
      const start: number = cursor ? all.findIndex((d) => d.id === cursor) + 1 : 0;
      const page: { items: { id: string }[]; nextCursor: string | null } = paginate(all.slice(start, start + 11), 10);
      seen.push(...page.items.map((d) => d.id));
      cursor = page.nextCursor;
      if (!cursor) break;
    }
    expect(seen).toEqual(all.map((d) => d.id));
  });
});
