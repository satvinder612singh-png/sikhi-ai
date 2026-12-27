import { existsSync, readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

import { readPublicKhoji } from "@/lib/knowledge/public-khoji";
import { getPreviewKnowledgeDataset } from "@/lib/knowledge/server-repository";
import { readChapter } from "@/lib/papers/build";
import type { ChecksPackage } from "@/lib/papers/make-checks";
import { assess, NO_DECISIONS } from "@/lib/papers/rules";

// Checks the Founder's private list against the private research and the published chapters:
// PAPER_CHECKS=/a/private/folder/LearnSikhi-paper-checks.json KHOJI_PRIVATE_CORPUS_DIR=… npx vitest run tests/cms/research-paper-checks.test.ts
const file = process.env.PAPER_CHECKS ?? "";
it.runIf(process.env.KHOJI_PRIVATE_CORPUS_DIR && file && existsSync(file))("every correction and claim of the research is in the private list once, and each open one holds something", () => {
  const data = getPreviewKnowledgeDataset(), list = JSON.parse(readFileSync(file, "utf8")) as ChecksPackage, shown = readPublicKhoji().data;
  expect(list.chapters).toHaveLength(shown.documents.length);
  expect([...list.chapters.flatMap((c) => c.corrections), ...list.general].map((c) => c.id).sort()).toEqual((data.corrections ?? []).map((c) => c.id).sort());
  expect([...list.chapters.flatMap((c) => c.claims), ...list.claims].map((c) => c.id).sort()).toEqual(data.claims.map((c) => c.id).sort());
  // The points of a chapter that is not public are kept in the general part of the list.
  expect([...list.chapters.flatMap((c) => c.corrections.filter((x) => x.critical)), ...list.general].filter((c) => ["AUD06C-001", "H08A-M001", "H08A-M002"].includes(c.id)).map((c) => [c.id, c.gurbani]).sort()).toEqual([["AUD06C-001", true], ["H08A-M001", true], ["H08A-M002", true]]);
  const withheld = Object.fromEntries(list.chapters.map((c) => [c.slug, c.withheld]));
  for (const c of list.chapters) {
    const chapter = readChapter(c.slug, withheld)!; expect(c.text).toBe(chapter.texts[c.slug]);
    const a = assess(chapter, c, NO_DECISIONS), held = new Set([...a.sections.flatMap((s) => s.holds.map((h) => h.id)), ...a.references.holds.map((h) => h.id), ...a.whole.map((x) => x.id), ...a.loose.map((x) => x.id)]);
    for (const x of [...c.corrections, ...c.claims.filter((k) => !k.settled)]) expect(held.has(x.id), `${c.slug}: ${x.id}`).toBe(true);
    expect(a.sections.every((s) => s.state !== "ready")).toBe(true);
    expect(chapter.sections.some((s) => s.markdown.includes("left out here until")), c.slug).toBe(false);
  }
  const text = JSON.stringify(shown);
  for (const c of data.claims) if (c.editorialApproval !== "approved" && c.assertion.length > 25) expect(text.includes(c.assertion), c.id).toBe(false);
});
