import { describe, expect, it, vi } from "vitest";

// storage-safety imports the Admin SDK helper; only the pure functions are used here.
vi.mock("@/lib/firebase/admin", () => ({ getAdminStorage: () => ({}) }));

import {
  mayActorDeleteObject,
  resolveManagedStoragePath,
  sanitizeImageUrl,
} from "@/lib/storage-safety";

const BUCKET = "demo-learnsikhi.appspot.com";
const fb = (objectPath: string, bucket = BUCKET) =>
  `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(objectPath)}?alt=media&token=t`;

describe("S3 — arbitrary Storage object deletion (resolveManagedStoragePath)", () => {
  it("accepts this project's own user-upload objects", () => {
    expect(resolveManagedStoragePath(fb("site-media/articles/a-1.jpg"), BUCKET)).toBe(
      "site-media/articles/a-1.jpg"
    );
    expect(
      resolveManagedStoragePath(
        `https://storage.googleapis.com/${BUCKET}/sikhstacks/uid1/pic.png`,
        BUCKET
      )
    ).toBe("sikhstacks/uid1/pic.png");
  });

  // Exact attack URLs verified against the vulnerable regex during the audit.
  it.each([
    ["foreign host pretending to be firebase storage", "https://attacker.example/o/kirtan-hidden%2Fsome-track.mp3"],
    ["foreign bucket via storage.googleapis.com", "https://storage.googleapis.com/OTHER-BUCKET/library/scan.png"],
    ["foreign bucket via firebasestorage", fb("site-media/x.jpg", "someone-elses-bucket")],
    ["private Kirtan vault in OUR bucket", fb("kirtan-hidden/track.mp3")],
    ["published Kirtan audio in OUR bucket", fb("kirtan-audio/track.mp3")],
    ["Kirtan staging in OUR bucket", fb("kirtan-staging/uid/track.mp3")],
    ["library scans in OUR bucket", fb("library/scan.png")],
    ["another user's avatar in OUR bucket", fb("avatars/uid2/profile")],
    ["path traversal out of site-media", fb("site-media/../kirtan-hidden/t.mp3")],
    ["encoded traversal", `https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o/site-media%2F..%2Fkirtan-audio%2Ft.mp3`],
    ["backslash", fb("site-media\\..\\x")],
    ["http (not https)", `http://storage.googleapis.com/${BUCKET}/site-media/x.png`],
    ["credentials in URL", `https://user:pw@storage.googleapis.com/${BUCKET}/site-media/x.png`],
    ["prefix-only (no file)", fb("site-media/")],
    ["not a url", "site-media/x.png"],
  ])("refuses %s", (_label, url) => {
    expect(resolveManagedStoragePath(url, BUCKET)).toBeNull();
  });

  it("refuses non-strings and empty bucket", () => {
    expect(resolveManagedStoragePath(undefined, BUCKET)).toBeNull();
    expect(resolveManagedStoragePath(fb("site-media/x.jpg"), "")).toBeNull();
  });
});

describe("S3 — ownership rules (mayActorDeleteObject)", () => {
  it("lets an uploader delete their own site-media object", () => {
    expect(mayActorDeleteObject("site-media/a/x.jpg", "u1", { uid: "u1", privileged: false })).toBe(true);
  });
  it("blocks another user from deleting it", () => {
    expect(mayActorDeleteObject("site-media/a/x.jpg", "u1", { uid: "u2", privileged: false })).toBe(false);
  });
  it("blocks deletion of legacy objects with no recorded owner (fail safe)", () => {
    expect(mayActorDeleteObject("site-media/a/x.jpg", null, { uid: "u2", privileged: false })).toBe(false);
  });
  it("uses the uid encoded in sikhstacks/<uid>/ paths", () => {
    expect(mayActorDeleteObject("sikhstacks/u1/p.png", null, { uid: "u1", privileged: false })).toBe(true);
    expect(mayActorDeleteObject("sikhstacks/u1/p.png", null, { uid: "u2", privileged: false })).toBe(false);
  });
  it("lets a moderator/Founder clean up (still limited to managed prefixes upstream)", () => {
    expect(mayActorDeleteObject("site-media/a/x.jpg", "u1", { uid: "mod", privileged: true })).toBe(true);
  });
  it("denies anonymous actors", () => {
    expect(mayActorDeleteObject("site-media/a/x.jpg", "u1", { uid: null, privileged: false })).toBe(false);
  });
});

describe("S11 — image URL validation (sanitizeImageUrl)", () => {
  it("accepts http(s) and root-relative paths", () => {
    expect(sanitizeImageUrl("https://example.org/a.jpg")).toBe("https://example.org/a.jpg");
    expect(sanitizeImageUrl("/images/a.jpg")).toBe("/images/a.jpg");
  });
  it.each([
    "javascript:alert(1)",
    "data:image/svg+xml;base64,PHN2Zz4=",
    "file:///etc/passwd",
    "//evil.example/x.png",
    "/../secret",
    "https://user:pw@example.org/x.png",
    "https://example.org/\u0000x",
    "",
    "   ",
  ])("rejects %j", (bad) => {
    expect(sanitizeImageUrl(bad)).toBeNull();
  });
  it("rejects non-strings and oversized values", () => {
    expect(sanitizeImageUrl(42)).toBeNull();
    expect(sanitizeImageUrl("https://example.org/" + "a".repeat(1100))).toBeNull();
  });
});
