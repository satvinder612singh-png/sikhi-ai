import { makeChecks } from "@/lib/papers/make-checks";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { readEconomicsPlan, readPopulation } from "@/lib/knowledge/private-studies";
import { INTERNAL, linkKey, publicEdition, publicText, withoutNotes, withoutRegisters, WRONG_GURBANI, type PublicKhoji, plainAddresses } from "@/lib/knowledge/public-export";
import { LEFT_OUT, type EditionNotes } from "@/lib/knowledge/public-findings";
import { searchChapters } from "@/lib/knowledge/search";
import { getPreviewKnowledgeDataset } from "@/lib/knowledge/server-repository";

const FILE = path.join(process.cwd(), "data", "khoji-public", "dataset.json");

// Publishing is a decision, so it is never part of a normal test run. With the private research on this machine:
// The Founder's private list is made with it, because the two belong together. It must be written outside the website's files.
// KHOJI_PUBLISH_ONLY names an earlier edition. Then no record is made public that was not in it, because new records need
// their own decision.
// KHOJI_PUBLISH=2026-12-27 PAPER_CHECKS_OUT=/a/private/folder/LearnSikhi-paper-checks.json KHOJI_PRIVATE_CORPUS_DIR=… npx vitest run tests/cms/khoji-public-edition.test.ts
it.runIf(process.env.KHOJI_PUBLISH && process.env.KHOJI_PRIVATE_CORPUS_DIR)("writes the public edition", () => {
  const out = path.resolve(process.env.PAPER_CHECKS_OUT ?? "");
  if (!process.env.PAPER_CHECKS_OUT || out.startsWith(process.cwd() + path.sep)) throw new Error("Give a place outside the website’s files for the private list.");
  const dir = process.env.KHOJI_PRIVATE_CORPUS_DIR!, notes = JSON.parse(readFileSync(path.join(dir, "public-edition-notes.json"), "utf8")) as EditionNotes, base = process.env.KHOJI_PUBLISH_ONLY && (JSON.parse(readFileSync(process.env.KHOJI_PUBLISH_ONLY, "utf8")) as PublicKhoji).data, withheld: Record<string, string[]> = {}, private_ = getPreviewKnowledgeDataset();
  // Two places were recorded twice; the older record stands for both.
  const same: Record<string, string> = { "place-kartarpur": "loc-kartarpur-ravi", "place-goindwal-sahib": "loc-goindwal" }, id = (x: string) => same[x] ?? x, addresses = plainAddresses(private_.documents.filter((d) => !d.isAudit && !d.registerOnly).map((d) => d.slug)), old = new Map([...addresses].map(([a, b]) => [`doc-${b}`, `doc-${a}`])), back = (x: string) => old.get(x) ?? id(x);
  if (base) notes.already = { records: base.entities.map((e) => back(e.id)), links: base.relations.map((r) => linkKey({ ...r, sourceId: back(r.sourceId), targetId: back(r.targetId) })), sources: base.sources.map((s) => s.id), events: base.parallelWorldHistory.map((w) => w.id) };
  const edition = publicEdition(private_, { population: readPopulation(), economics: readEconomicsPlan() }, process.env.KHOJI_PUBLISH!, notes, withheld);
  writeFileSync(out, JSON.stringify(makeChecks(private_, edition, notes, withheld, existsSync(path.join(dir, "prepared-papers.json")) ? JSON.parse(readFileSync(path.join(dir, "prepared-papers.json"), "utf8")) : [])));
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

it("takes out a register with everything under it, and nothing after it", () => {
  expect(withoutRegisters("## A\nkept\n### Claim Register\nC1\n#### More\nC2\n### B\nalso kept")).toBe("## A\nkept\n### B\nalso kept");
});

describe.runIf(existsSync(FILE))("the published edition", () => {
  const raw = existsSync(FILE) ? readFileSync(FILE, "utf8") : "{}", edition = JSON.parse(raw) as PublicKhoji, { data } = edition;
  it("holds chapters only, all of them drafts", () => {
    expect(data.documents).toHaveLength(50);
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
  it("holds no claim that nobody approved, and no register of them", () => {
    expect(data.claims.every((c) => c.editorialApproval === "approved")).toBe(true);
    expect(Object.keys(data.timeline?.claims ?? {})).toEqual([]);
    expect(raw).not.toMatch(/[A-Z][A-Z0-9]{2,}-C\d{2,3}\b/);
    for (const d of data.documents) { expect(d.levels.map((l) => l.level), d.slug).not.toContain(4); expect(d.fullMarkdown, d.slug).not.toMatch(/^#+ .*(claim register|unresolved)/im); }
    for (const x of [...data.entities, ...data.relations]) if (x.editorialApproval === "held") expect("summary" in x ? x.summary : "").toBe("");
  });
  it("leaves out Gurbani with a known mistake, says so, and does not give the correction away", () => {
    expect(raw).not.toContain(WRONG_GURBANI); expect(raw).toContain(LEFT_OUT);
    expect(Object.values(edition.notes).flatMap((n) => n.found).join(" ")).not.toMatch(/Gurbani|Ang|Raag|Salok|Shabad/);
    expect(raw).not.toMatch(/Ang 75[67]|Ang 899|erratum pending/);
  });
  it("marks other known mistakes where they stand and lists them for the reader", () => {
    const world = data.documents.find((d) => d.slug === "parallel-world-history-1469-1539")!;
    expect(edition.notes[world.slug].found.length).toBeGreaterThan(1); expect(edition.notes[world.slug].open).toBeGreaterThan(0);
  });
  it("shows no working notes, evidence codes, error messages or \"checked by us\" labels", () => {
    const working = /PERMISSION|INACCESSIBLE|guardrail|\bR&D\b|dossier|An editor decides|GIS check|Section 1H|Chapters? \**0\d|cross-batch|cross-link|verbatim-verified|directly (?:verified|inspected)|verified (?:on|via)|\(`?[EL][1-7]`?\)|`Class [A-F]`/i;
    const left: string[] = [], look = (o: unknown, at: string): void => { if (typeof o === "string") { if (working.test(o)) left.push(`${at}: ${o.match(working)![0]}`); } else if (Array.isArray(o)) o.forEach((x, i) => look(x, `${at}[${i}]`)); else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) if (!/^(id|sourceIds?|targetId)$/.test(k)) look(v, `${at}.${k}`); };
    look(data, "data");
    expect(left).toEqual([]);
  });
  it("tells the reader once when passages are missing", () => {
    for (const d of data.documents) { const inside = d.fullMarkdown.split(LEFT_OUT).length - 1; expect(inside + (edition.notes[d.slug]?.left ? 1 : 0), d.slug).toBeLessThanOrEqual(1); }
    expect(Object.values(edition.notes).filter((n) => n.left).length).toBeGreaterThan(0);
  });
  it("keeps no trace of a chapter that is not published", () => {
    const slugs = new Set(data.documents.map((d) => d.slug)), sources = new Set(data.sources.map((s) => s.id)), entities = new Set(data.entities.map((e) => e.id));
    for (const s of data.sources) for (const c of s.citations ?? []) expect(slugs.has(c.documentSlug), s.id).toBe(true);
    for (const e of data.entities) for (const s of e.documentSlugs) expect(slugs.has(s), e.id).toBe(true);
    for (const r of data.relations) expect(entities.has(r.sourceId) && entities.has(r.targetId), r.id).toBe(true);
    for (const d of data.documents) for (const s of d.sourceIds) expect(sources.has(s), d.slug).toBe(true);
    for (const s of Object.keys(edition.notes)) expect(slugs.has(s), s).toBe(true);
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
