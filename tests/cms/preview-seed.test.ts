import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { buildImportReport } from "@/lib/learning-import";
import { approveForPublishing, publicLearningItems } from "@/lib/learning-content";
import { sanitizeCmsPages } from "@/lib/cms-pages";
import { sanitizeCmsSections } from "@/lib/visual-cms";
import { existsSync } from "node:fs";

const data = createRequire(import.meta.url)("../../scripts/preview/seed-data.cjs");

describe("local preview seed data (synthetic)", () => {
  const report = buildImportReport({ format: "json", content: JSON.stringify({ items: data.items, pathways: data.pathways }) }, new Set());

  it("every learning item and pathway passes the real importer validation", () => {
    expect(report.errors).toEqual([]);
    expect(report.rows.filter((r) => !r.ok)).toEqual([]);
    expect(report.items).toHaveLength(data.items.length);
    expect(report.pathways).toHaveLength(data.pathways.length);
  });

  it("covers lessons, quizzes and flashcards, and every pathway step exists", () => {
    const kinds = new Set(report.items.map((i) => i.kind));
    expect([...kinds].sort()).toEqual(["flashcard", "lesson", "quiz"]);
    const ids = new Set(report.items.map((i) => i.id));
    for (const p of report.pathways) for (const s of p.steps) expect(ids.has(s)).toBe(true);
  });

  it("after the Founder approves them, sample items are live so pathways can be published", () => {
    const approved = report.items.map((i) => approveForPublishing(i, "founder@preview.example.test", "2026-12-11"));
    expect(publicLearningItems(report.items)).toHaveLength(0); // imports are never live by themselves
    const live = new Set(publicLearningItems(approved).map((i) => i.id));
    for (const p of data.pathways) for (const s of p.steps) expect(live.has(s)).toBe(true);
  });

  it("sample pages survive the real page sanitiser, with the hidden page kept hidden", () => {
    const pages = sanitizeCmsPages(data.pages, "seed");
    expect(Object.keys(pages)).toHaveLength(data.pages.length);
    expect(pages["sample-hidden-draft"].hidden).toBe(true);
    for (const p of Object.values(pages)) expect(p.blocks.length).toBeGreaterThan(0);
  });

  it("added sections and artwork in the seed survive the real sanitisers and the images exist", () => {
    const secs = sanitizeCmsSections(data.sections);
    expect(Object.keys(secs).sort()).toEqual(Object.keys(data.sections).sort());
    for (const sec of Object.values(secs)) expect(sec.custom!.blocks.length).toBeGreaterThan(0);
    const pages = sanitizeCmsPages(data.pages, "seed");
    const urls = new Set<string>();
    const scan = (blocks: { imageUrl?: string; cards?: { imageUrl?: string }[] }[]) => blocks.forEach((b) => { if (b.imageUrl) urls.add(b.imageUrl); b.cards?.forEach((c) => c.imageUrl && urls.add(c.imageUrl)); });
    Object.values(pages).forEach((p) => scan(p.blocks as never));
    Object.values(secs).forEach((x) => scan(x.custom!.blocks as never));
    expect(urls.size).toBeGreaterThanOrEqual(5);
    for (const u of urls) expect(existsSync("public" + u), u).toBe(true);
  });

  it("is clearly synthetic: no scripture-like Gurmukhi and every text item says SAMPLE", () => {
    const text = JSON.stringify([data.items, data.pages]);
    expect(/[਀-੿]/.test(text)).toBe(false);
    for (const i of data.items) expect(JSON.stringify(i)).toContain("SAMPLE");
  });

  it("uses only example.test emails and a demo project guard in the seeder", () => {
    for (const a of [...data.accounts, ...data.sampleMembers]) expect(a.email.endsWith("@preview.example.test")).toBe(true);
    const seeder = require("node:fs").readFileSync("scripts/preview/seed.cjs", "utf8");
    expect(seeder).toContain("Refusing to seed a non-demo project");
  });
});
