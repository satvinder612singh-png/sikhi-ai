/**
 * Text that was saved with the wrong encoding turns Gurmukhi, dashes and emoji
 * into strings such as "à¨¤" or "â€”". The Gurbani check looks for Gurmukhi
 * letters, so it cannot see lines damaged this way. This test can.
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../..");
// Written as escapes so this file does not match itself.
const DAMAGED = /\u00e0[\u00a8\u00a9]|\u00e2\u20ac|\u00e2\u2020|\u00f0\u0178|\ufffd/;

describe("source text encoding", () => {
  it("has no text that was encoded twice", () => {
    const files = execSync("git ls-files app components lib", { cwd: ROOT, encoding: "utf8" })
      .split("\n")
      .filter((f) => /\.(tsx?|css|json)$/.test(f));
    const damaged = files.filter((f) => DAMAGED.test(fs.readFileSync(path.join(ROOT, f), "utf8")));
    expect(damaged).toEqual([]);
  });

  it("recognises damaged Gurmukhi", () => {
    const broken = Buffer.from("ਤਾਤੀ", "utf8").toString("latin1");
    expect(DAMAGED.test(broken)).toBe(true);
    expect(DAMAGED.test("ਤਾਤੀ ਵਾਉ — “ok”")).toBe(false);
  });
});
