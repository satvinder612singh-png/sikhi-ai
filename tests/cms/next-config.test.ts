import { describe, expect, it } from "vitest";
import path from "node:path";
// @ts-expect-error plain .mjs config has no type declarations
import config from "../../next.config.mjs";

describe("next.config", () => {
  it("pins file tracing to the project root so ancestor lockfiles cannot nest the standalone server", () => {
    expect(config.output).toBe("standalone");
    expect(config.outputFileTracingRoot).toBe(path.resolve(__dirname, "../.."));
  });
});

import { readFileSync } from "node:fs";

describe("bundled fonts", () => {
  it("do not use CSS generic keywords as @font-face family names", () => {
    const src = readFileSync(path.resolve(__dirname, "../../app/layout.tsx"), "utf8");
    const names = [...src.matchAll(/^const (\w+) = localFont\(/gm)].map((m) => m[1]);
    expect(names.length).toBeGreaterThanOrEqual(3);
    for (const n of names) expect(["serif", "sans", "sans-serif", "monospace", "cursive", "fantasy", "system-ui"]).not.toContain(n);
  });
});
