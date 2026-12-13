import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { buildImportReport } from "@/lib/learning-import";

/**
 * Runs every prepared batch through the REAL importer (dry run, no database).
 *   LEARNING_BATCH_DIR=/path/to/folder npx vitest run tests/cms/learning-batches.test.ts
 * Folder may hold .json and .csv files. Skipped when the variable is not set,
 * so unpublished content never needs to live in the repository.
 */
const dir = process.env.LEARNING_BATCH_DIR;
const files = dir && existsSync(dir)
  ? readdirSync(dir).filter((f) => /\.(json|csv)$/i.test(f) && statSync(join(dir, f)).isFile())
  : [];

describe.skipIf(!dir)("prepared learning batches pass the real importer", () => {
  it("finds at least one batch file", () => {
    expect(files.length).toBeGreaterThan(0);
  });
  for (const f of files) {
    it(`${f}: every row valid, nothing publishes itself, no duplicate ids`, () => {
      const content = readFileSync(join(dir!, f), "utf8");
      const report = buildImportReport({ format: f.toLowerCase().endsWith(".csv") ? "csv" : "json", content }, new Set());
      const problems = report.rows.filter((r) => !r.ok).map((r) => `row ${r.row} ${r.id}: ${r.errors.join(" ")}`);
      expect(report.errors, report.errors.join("; ")).toEqual([]);
      expect(problems, problems.join("\n")).toEqual([]);
      expect(report.items.length).toBeGreaterThan(0);
      for (const it of report.items) {
        expect(it.published).toBe(false);
        expect(it.verification.status).toBe("unverified");
      }
      expect(new Set(report.items.map((i) => i.id)).size).toBe(report.items.length);
    });
  }
});
