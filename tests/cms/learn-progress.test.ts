import { beforeEach, describe, expect, it } from "vitest";
import {
  GUEST, dismissGuestProgress, loadProgress, migratableGuestSteps, migrateGuestProgress, saveProgress,
} from "@/lib/learn-progress";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as any).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  };
});

describe("learning progress is isolated per identity", () => {
  it("guest progress never appears in a signed-in account", () => {
    saveProgress(GUEST, { "p:step-a": true });
    expect(loadProgress("user-1")).toEqual({});
  });
  it("two accounts on one browser never see each other's progress", () => {
    saveProgress("user-1", { "p:step-a": true });
    saveProgress("user-2", { "p:step-b": true });
    expect(loadProgress("user-1")).toEqual({ "p:step-a": true });
    expect(loadProgress("user-2")).toEqual({ "p:step-b": true });
    expect(loadProgress(GUEST)).toEqual({});
  });
  it("signing out returns to (empty) guest progress, not the account's", () => {
    saveProgress("user-1", { "p:step-a": true });
    expect(loadProgress(GUEST)).toEqual({});
  });
  it("guest progress moves into an account only when explicitly migrated", () => {
    saveProgress(GUEST, { "p:step-a": true });
    expect(migratableGuestSteps("user-1")).toEqual(["p:step-a"]);
    expect(loadProgress("user-1")).toEqual({});
    migrateGuestProgress("user-1", true);
    expect(loadProgress("user-1")).toEqual({ "p:step-a": true });
    expect(loadProgress(GUEST)).toEqual({}); // cleared so it cannot go to a second account
    expect(migratableGuestSteps("user-2")).toEqual([]);
  });
  it("declining discards guest progress and never migrates it", () => {
    saveProgress(GUEST, { "p:step-a": true });
    dismissGuestProgress();
    expect(migratableGuestSteps("user-1")).toEqual([]);
    expect(loadProgress("user-1")).toEqual({});
  });
  it("the old shared key is treated as guest progress only", () => {
    store.set("learn-done", JSON.stringify({ "p:old": true }));
    expect(loadProgress("user-1")).toEqual({});
    expect(loadProgress(GUEST)).toEqual({ "p:old": true });
    expect(store.has("learn-done")).toBe(false);
  });
  it("ignores corrupted or hostile stored values", () => {
    store.set("learn-progress:v2:user-1", "{not json");
    expect(loadProgress("user-1")).toEqual({});
    store.set("learn-progress:v2:user-1", JSON.stringify({ a: "yes", b: true, c: { x: 1 } }));
    expect(loadProgress("user-1")).toEqual({ b: true });
  });
});
