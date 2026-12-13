/**
 * Every Gurbani line written into the site's code must match a published
 * edition word for word. The reference is lib/gurbani-reference/verified-lines.json,
 * copied from the Shabad OS database (see that file). A misspelt or invented
 * line, or one from a source we cannot check here, fails this test: correct it
 * from the edition, or remove it from the page.
 *
 * It also checks that the old unsourced scripture fallback has not come back.
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import reference from "@/lib/gurbani-reference/verified-lines.json";

const ROOT = path.resolve(__dirname, "../..");
const DOUBLE_DANDA = "॥";

// Files that only handle Gurbani as data or punctuation (tokenisers, editors, validators).
const TOOLING = new Set([
  "lib/manuscript-digitisation.ts",
  "lib/gurbani-dictionary.ts",
  "lib/learning-content.ts",
  "components/interactive/voice-reader-bar.tsx",
  "components/sikhstacks/sikhstacks-hub.tsx",
  "components/articles/substack-studio.tsx", // an authoring template with a placeholder
]);

const norm = (s: string) =>
  s
    .replace(/[;,.|]/g, "")
    .replace(/[੦-੯0-9]+/g, "")
    .replace(/[।॥]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const refText = reference.lines.map((l) => norm(l.text));
const known = (half: string) => refText.some((t) => t.includes(half));

function siteFiles(): string[] {
  return execSync("git ls-files app components lib", { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .filter((f) => /\.(ts|tsx)$/.test(f) && !TOOLING.has(f));
}

/**
 * Gurmukhi verse halves on any source line that carries a double danda. Reading
 * runs of Gurmukhi per line (rather than parsing string literals) cannot be
 * thrown off by apostrophes or template strings elsewhere in a file.
 */
function verseHalves(source: string): string[] {
  const out: string[] = [];
  for (const line of source.split("\n")) {
    if (!line.includes(DOUBLE_DANDA)) continue;
    for (const run of line.match(/[\u0A00-\u0A7F][\u0A00-\u0A7F \u0964;,.]*/g) ?? []) {
      for (const raw of run.split(DOUBLE_DANDA)) {
        const h = norm(raw);
        if (h.split(" ").length >= 2) out.push(h);
      }
    }
  }
  return out;
}

describe("Gurbani shown on the site", () => {
  it("the reference list is primary text only, with a source for every line", () => {
    expect(reference.lines.length).toBeGreaterThan(40);
    for (const l of reference.lines) {
      expect(l.text).toMatch(/[ਅ-ਹ]/);
      expect(l.source).toBeTruthy();
      expect(Object.keys(l).sort()).toEqual(["ang", "id", "source", "text"]);
    }
  });

  it("every Gurbani line in the code matches the edition word for word", () => {
    const problems: string[] = [];
    for (const f of siteFiles()) {
      const src = fs.readFileSync(path.join(ROOT, f), "utf8");
      if (!src.includes(DOUBLE_DANDA)) continue;
      for (const h of verseHalves(src)) if (!known(h)) problems.push(`${f}: ${h}`);
    }
    expect(problems).toEqual([]);
  });

  it("the scripture API has no built-in substitute text", () => {
    const api = fs.readFileSync(path.join(ROOT, "app/api/banidb/route.ts"), "utf8");
    expect(api).not.toMatch(/CURATED_SHABADS|FALLBACK_HUKAMNAMA|curated-archive/);
    expect(verseHalves(api)).toEqual([]);
  });
});
