import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { readEconomicsPlan, readPopulation } from "@/lib/knowledge/private-studies";
import { INTERNAL, publicEdition, publicText, withoutNotes, WRONG_GURBANI, type PublicKhoji } from "@/lib/knowledge/public-export";
import { HELD_GURBANI } from "@/lib/knowledge/public-findings";
import { searchChapters } from "@/lib/knowledge/search";
import { getPreviewKnowledgeDataset } from "@/lib/knowledge/server-repository";

const FILE = path.join(process.cwd(), "data", "khoji-public", "dataset.json");

// Publishing is a decision, so it is never part of a normal test run. With the private research on this machine:
// KHOJI_PUBLISH=2026-12-26 KHOJI_PRIVATE_CORPUS_DIR=… npx vitest run tests/cms/khoji-public-edition.test.ts
it.runIf(process.env.KHOJI_PUBLISH && process.env.KHOJI_PRIVATE_CORPUS_DIR)("writes the public edition", () => {
  const edition = publicEdition(getPreviewKnowledgeDataset(), { population: readPopulation(), economics: readEconomicsPlan() }, process.env.KHOJI_PUBLISH!);
  mkdirSync(path.dirname(FILE), { recursive: true });
  writeFileSync(FILE, `${JSON.stringify(edition)}\n`);
});

describe("leaving out working notes", () => {
  it("drops the sentence with the note and keeps the others word for word", () => {
    expect(withoutNotes("The gurdwara stands there. This was not opened in this session. It was rebuilt in 1937.")).toBe("The gurdwara stands there. It was rebuilt in 1937.");
    expect(withoutNotes("Kartarpur (Batch 04) stood on the Ravi.")).toBe("Kartarpur stood on the Ravi.");
    const plain = "Nothing here is changed: ਘਾਲਿ ਖਾਇ ਕਿਛੁ ਹਥਹੁ ਦੇਇ ॥ (Ang 1245).";
    expect(withoutNotes(plain)).toBe(plain);
  });
  it("keeps every column of a table", () => {
    expect(publicText("| A | seen in this session | C |").split("|")).toHaveLength(5);
  });
});

describe.runIf(existsSync(FILE))("the published edition", () => {
  const raw = existsSync(FILE) ? readFileSync(FILE, "utf8") : "{}", edition = JSON.parse(raw) as PublicKhoji, { data } = edition;
  it("holds chapters only, all of them drafts", () => {
    expect(data.documents).toHaveLength(43);
    for (const d of data.documents) { expect(d.isAudit || d.registerOnly).toBe(false); expect(d.editorialApproval).toBe("draft"); expect(d.verificationStatus).toBe("unverified"); expect(d.slug).not.toMatch(/batch|audit|register/); }
  });
  it("holds no decisions, reviewers’ notes or working notes", () => {
    for (const k of ["corrections", "visualAssets", "verificationQueue", "missingResearch", "sikhStacksEssays", "regionalEssays"] as const) expect(data[k]).toEqual([]);
    expect(data.claims.some((c) => c.reviewerNotes || c.revisionHistory?.length)).toBe(false);
    expect(raw).not.toMatch(/khoji-preview|master-correction-register|outstanding-evidence-register/);
    const left: string[] = [];
    for (const d of data.documents) for (const l of d.fullMarkdown.split("\n")) if (INTERNAL.test(l)) left.push(`${d.slug}: ${l.slice(0, 80)}`);
    expect(left).toEqual([]);
  });
  it("leaves out Gurbani that is known to be misspelt, and says so", () => {
    expect(raw).not.toContain(HELD_GURBANI.misspelt);
    expect(raw).toContain("Please read Ang 757 in a verified source.");
  });
  it("marks known mistakes where they stand and lists them for the reader", () => {
    const sumer = data.documents.find((d) => d.slug === "sumer-kailash-siddhas")!;
    expect(sumer.fullMarkdown).toContain(WRONG_GURBANI);
    expect(edition.notes[sumer.slug].found.length).toBeGreaterThan(3);
    expect(edition.notes[sumer.slug].gurbani).toBe(true);
    expect(edition.notes["tibet-ladakh-pathar-sahib"].found.join(" ")).toContain("Guru Angad Dev Ji");
  });
  it("links only to chapters that are published", () => {
    const slugs = new Set(data.documents.map((d) => d.slug));
    for (const m of raw.matchAll(/\/khoji\/research\/([a-z0-9-]+)/g)) expect(slugs.has(m[1])).toBe(true);
  });
  it("can be searched in both scripts", () => {
    expect(searchChapters(data.documents, "Kartarpur").length).toBeGreaterThan(5);
    expect(searchChapters(data.documents, "ਹਥਹੁ").length).toBeGreaterThan(0);
    expect(searchChapters(data.documents, "x")).toEqual([]);
  });
});
