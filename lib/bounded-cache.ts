/**
 * Bounded in-memory LRU + TTL cache.
 * Enforces a hard `maxEntries` cap so server memory cannot grow unbounded.
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class BoundedTtlCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();
  private readonly maxEntries: number;
  private readonly defaultTtlMs: number;
  private hitCount = 0;
  private missCount = 0;

  constructor(options: { maxEntries: number; defaultTtlMs: number }) {
    this.maxEntries = Math.max(1, Math.floor(options.maxEntries));
    this.defaultTtlMs = Math.max(1_000, Math.floor(options.defaultTtlMs));
  }

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) {
      this.missCount += 1;
      return undefined;
    }
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      this.missCount += 1;
      return undefined;
    }
    // Refresh recency (LRU)
    this.store.delete(key);
    this.store.set(key, entry);
    this.hitCount += 1;
    return entry.value;
  }

  set(key: string, value: T, ttlMs = this.defaultTtlMs): void {
    const now = Date.now();
    // Refresh key if already present
    if (this.store.has(key)) {
      this.store.delete(key);
    }

    // Evict expired entries first when at capacity
    if (this.store.size >= this.maxEntries) {
      for (const [k, v] of this.store) {
        if (now > v.expiresAt) {
          this.store.delete(k);
        }
        if (this.store.size < this.maxEntries) break;
      }
    }

    // Evict oldest entry (LRU) if still at capacity
    while (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      this.store.delete(oldestKey);
    }

    this.store.set(key, {
      value,
      expiresAt: now + Math.max(1_000, ttlMs),
    });
  }

  delete(key: string): boolean {
    return this.store.delete(key);
  }

  deleteByPrefix(prefix: string): number {
    let removed = 0;
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }

  stats() {
    return {
      size: this.store.size,
      maxEntries: this.maxEntries,
      hits: this.hitCount,
      misses: this.missCount,
    };
  }
}
