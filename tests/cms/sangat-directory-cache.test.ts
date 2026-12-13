import { beforeEach, describe, expect, it } from "vitest";
import {
  DIRECTORY_CACHE_MS,
  clearDirectoryCache,
  filterDirectoryProfiles,
  readDirectoryCache,
  writeDirectoryCache,
  type SocialUserSummary,
} from "@/lib/sangat-social";

function person(uid: string, displayName: string, bio = ""): SocialUserSummary {
  return {
    uid,
    displayName,
    handle: displayName.toLowerCase().replace(/\s+/g, ""),
    bio,
    roleBadge: "Member",
    avatarPreset: "default",
    customAvatarUrl: null,
    accentColor: "#000000",
    interests: [],
  };
}

describe("Sangat directory cache (synthetic data)", () => {
  beforeEach(() => clearDirectoryCache());

  const list = [person("u1", "Test One"), person("u2", "Test Two", "likes reading"), person("u3", "Sample Three")];

  it("returns nothing when empty, and the list while fresh", () => {
    expect(readDirectoryCache(1000, "a")).toBeNull();
    writeDirectoryCache(list, 1000, "a");
    expect(readDirectoryCache(1000 + DIRECTORY_CACHE_MS - 1, "a")).toBe(list);
  });

  it("expires after DIRECTORY_CACHE_MS", () => {
    writeDirectoryCache(list, 1000, "a");
    expect(readDirectoryCache(1000 + DIRECTORY_CACHE_MS, "a")).toBeNull();
  });

  it("is isolated per viewer: another account never receives the snapshot", () => {
    writeDirectoryCache(list, 1000, "a");
    expect(readDirectoryCache(1001, "b")).toBeNull();
    expect(readDirectoryCache(1001, "")).toBeNull();
    writeDirectoryCache(list, 1002, "b");
    expect(readDirectoryCache(1003, "a")).toBeNull();
  });

  it("filters by needle across name, handle and bio, case-insensitively", () => {
    expect(filterDirectoryProfiles(list, "  TEST ").map((p) => p.uid)).toEqual(["u1", "u2"]);
    expect(filterDirectoryProfiles(list, "reading").map((p) => p.uid)).toEqual(["u2"]);
    expect(filterDirectoryProfiles(list, "zzz")).toEqual([]);
  });

  it("returns everyone except the excluded uid for an empty search", () => {
    expect(filterDirectoryProfiles(list, "", "u1").map((p) => p.uid)).toEqual(["u2", "u3"]);
  });
});
