import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BoundedTtlCache } from "@/lib/bounded-cache";

describe("BoundedTtlCache", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-01-01T00:00:00Z")); });
  afterEach(() => vi.useRealTimers());

  it("never exceeds maxEntries and evicts least recently used first", () => {
    const cache = new BoundedTtlCache<number>({ maxEntries: 2, defaultTtlMs: 60_000 });
    cache.set("a", 1); cache.set("b", 2);
    expect(cache.get("a")).toBe(1); // a is now most recent
    cache.set("c", 3);
    expect(cache.size).toBe(2);
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")).toBe(1);
    expect(cache.get("c")).toBe(3);
  });
  it("expires entries after their TTL", () => {
    const cache = new BoundedTtlCache<string>({ maxEntries: 5, defaultTtlMs: 5_000 });
    cache.set("k", "v");
    vi.advanceTimersByTime(4_999);
    expect(cache.get("k")).toBe("v");
    vi.advanceTimersByTime(2);
    expect(cache.get("k")).toBeUndefined();
    expect(cache.size).toBe(0);
  });
  it("honours a per-entry TTL and enforces a one-second floor", () => {
    const cache = new BoundedTtlCache<string>({ maxEntries: 5, defaultTtlMs: 60_000 });
    cache.set("short", "x", 1);
    vi.advanceTimersByTime(900);
    expect(cache.get("short")).toBe("x");
    vi.advanceTimersByTime(200);
    expect(cache.get("short")).toBeUndefined();
  });
  it("prefers evicting expired entries over live ones when full", () => {
    const cache = new BoundedTtlCache<number>({ maxEntries: 2, defaultTtlMs: 60_000 });
    cache.set("old", 1, 1_000); cache.set("live", 2);
    vi.advanceTimersByTime(2_000);
    cache.set("new", 3);
    expect(cache.get("live")).toBe(2);
    expect(cache.get("new")).toBe(3);
    expect(cache.get("old")).toBeUndefined();
  });
  it("re-setting a key does not grow the cache; delete/prefix/clear work", () => {
    const cache = new BoundedTtlCache<number>({ maxEntries: 10, defaultTtlMs: 60_000 });
    cache.set("user:1", 1); cache.set("user:1", 2); cache.set("user:2", 3); cache.set("post:1", 4);
    expect(cache.size).toBe(3);
    expect(cache.get("user:1")).toBe(2);
    expect(cache.deleteByPrefix("user:")).toBe(2);
    expect(cache.delete("post:1")).toBe(true);
    expect(cache.delete("post:1")).toBe(false);
    cache.set("x", 1); cache.clear();
    expect(cache.size).toBe(0);
  });
  it("clamps nonsensical options and reports hit/miss stats", () => {
    const cache = new BoundedTtlCache<number>({ maxEntries: 0, defaultTtlMs: 0 });
    cache.set("a", 1); cache.set("b", 2);
    expect(cache.size).toBe(1);
    cache.get("b"); cache.get("a");
    expect(cache.stats()).toEqual({ size: 1, maxEntries: 1, hits: 1, misses: 1 });
  });
});
