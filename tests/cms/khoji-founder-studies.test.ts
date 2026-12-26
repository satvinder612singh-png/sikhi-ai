import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { boxArea, GROUND_NAMES, lookOf, MAP_LOOKS, ringArea, roundScale, sayArea } from "@/lib/khoji-design/atlas-map";
import { GRAPH_LOOKS } from "@/lib/khoji-design/graph-looks";
import { applyLook, cleanSettings, contrast, DEFAULT_SETTINGS, LOOKS, text, color } from "@/lib/khoji-design/settings";
import { FRONT, placeNodes } from "@/lib/khoji-design/topics";
import { changedStretch, chapterBlocks, quotedGurmukhi } from "@/lib/knowledge/chapter-blocks";
import { decorateCorrections, reviewedCopy } from "@/lib/knowledge/editorial-state";
import { checkGurbani, founderEdits, saveFounderEdit } from "@/lib/knowledge/founder-edits";
import { readEconomicsPlan, readJourneys, readPopulation } from "@/lib/knowledge/private-studies";
import type { CanonicalEntity, KnowledgeRelation, ResearchDocumentRecord } from "@/lib/knowledge/schema";

vi.mock("server-only", () => ({}));

/** Letters in alphabetical order, not scripture: enough to look like a quotation to the code. */
const LINE_A = "ਕਖਗ ਘਙਚ ਛਜਝ ਞਟਠ ਡਢਣ", LINE_B = "ਤਥਦ ਧਨਪ ਫਬਭ ਮਯਰ ਲਵੜ";
const MD = `# Invented chapter\n\n## LEVEL 1\n\nThe invented bridge was built in 1501 by the river.\n\nThe quotation reads ${LINE_A} (Ang 12) in this invented text.\n\n| T-S001 | A. Nobody | https://example.org/a |\n`;
const doc = { slug: "invented", fullMarkdown: MD } as ResearchDocumentRecord;
const block = (has: string) => chapterBlocks(MD).find((b) => b.text.includes(has))!;
const read = async (id: number) => (id === 7 ? ["ੳਅੲ ਸਹਕ", LINE_B, "ਕਕਕ ਖਖਖ"] : null);

let dir = "";
const before = process.env.KHOJI_PRIVATE_CORPUS_DIR;
beforeAll(() => { dir = mkdtempSync(path.join(os.tmpdir(), "khoji-studies-")); process.env.KHOJI_PRIVATE_CORPUS_DIR = dir; });
beforeEach(() => { for (const f of ["editorial-state.json", "studies"]) rmSync(path.join(dir, f), { recursive: true, force: true }); });
afterAll(() => { rmSync(dir, { recursive: true, force: true }); if (before === undefined) delete process.env.KHOJI_PRIVATE_CORPUS_DIR; else process.env.KHOJI_PRIVATE_CORPUS_DIR = before; });
const save = (has: string, change: (t: string) => string, more: object = {}) => { const b = block(has), all = decorateCorrections(founderEdits([doc])); return saveFounderEdit(doc, all, { slug: doc.slug, start: b.start, end: b.end, original: b.text, text: change(b.text), accept: true, ...more }, "founder", read); };
const reviewed = () => reviewedCopy(MD, decorateCorrections(founderEdits([doc])));

describe("the founder’s own edits", () => {
  it("cuts a chapter into passages that stand exactly where they say", () => {
    for (const b of chapterBlocks(MD)) expect(MD.slice(b.start, b.end)).toBe(b.text);
    expect(block("quotation").gurbani).toBe(true); expect(block("T-S001").citation).toBe(true); expect(block("bridge").gurbani).toBe(false);
  });
  it("changes whole words only", () => {
    expect(changedStretch("built in 1501 by", "built in 1510 by")).toEqual({ from: 9, to: 13, text: "1510" });
    expect(changedStretch("same", "same")).toBeNull();
    const a = "one two", d = changedStretch(a, "one new two")!; expect(a.slice(0, d.from) + d.text + a.slice(d.to)).toBe("one new two"); expect(a.slice(d.from, d.to).trim()).not.toBe("");
  });
  it("keeps the original and shows the change in the reviewed copy", async () => {
    const c = await save("bridge", (t) => t.replace("1501", "1510"));
    expect(c).toMatchObject({ id: "F-001", decision: "accepted", originalPassage: "1501", replacement: "1510" });
    expect(reviewed().markdown).toBe(MD.replace("1501", "1510")); expect(doc.fullMarkdown).toBe(MD);
  });
  it("lets a citation be mended, and two edits stand in one chapter", async () => {
    await save("bridge", (t) => t.replace("1501", "1510"));
    const c = await save("T-S001", (t) => t.replace("https://example.org/a", "https://example.org/better"));
    expect(c.id).toBe("F-002"); expect(c.evidenceUrls).toEqual(["https://example.org/better"]);
    expect(reviewed().placed).toEqual(["F-001", "F-002"]);
    await expect(save("bridge", (t) => t.replace("1501", "1499"))).rejects.toThrow(/already changes these words/);
  });
  it("refuses an edit made on an old copy of the chapter", async () => {
    const b = block("bridge");
    await expect(saveFounderEdit(doc, [], { slug: doc.slug, start: b.start + 3, end: b.end, original: b.text, text: "x" }, "founder", read)).rejects.toThrow(/changed since you opened it/);
  });
  it("finds a passage again after an import moved it, and never places it wrongly", async () => {
    await save("bridge", (t) => t.replace("built in 1501", "finished in 1510"));
    const moved = `New first line.\n\n${MD}`, at = { ...doc, fullMarkdown: moved } as ResearchDocumentRecord;
    expect(reviewedCopy(moved, decorateCorrections(founderEdits([at]))).markdown).toContain("finished in 1510 by the river");
    const gone = { ...doc, fullMarkdown: "Another text." } as ResearchDocumentRecord;
    expect(reviewedCopy("Another text.", decorateCorrections(founderEdits([gone])))).toMatchObject({ markdown: "Another text.", byHand: ["F-001"] });
  });
});

describe("Gurbani in an edit", () => {
  it("tells a quotation from a name", () => { expect(quotedGurmukhi(`x ${LINE_A} y`)).toHaveLength(1); expect(quotedGurmukhi("ਕਰਤਾਰਪੁਰ and ਗੁਰੂ ਨਾਨਕ")).toHaveLength(0); });
  it("refuses typed Gurbani", async () => { await expect(save("quotation", (t) => t.replace(LINE_A, LINE_B), { gurbaniChecked: true })).rejects.toThrow(/can't be typed/); });
  it("refuses lines that differ from the picked shabad by one letter", async () => { await expect(save("quotation", (t) => t.replace(LINE_A, LINE_B.replace("ਮਯਰ", "ਮਯਲ")), { shabads: [7], gurbaniChecked: true })).rejects.toThrow(/does not match/); });
  it("saves nothing when the source cannot be reached", async () => { await expect(save("quotation", (t) => t.replace(LINE_A, LINE_B), { shabads: [8], gurbaniChecked: true })).rejects.toThrow(/could not be checked/); expect(founderEdits([doc])).toHaveLength(0); });
  it("asks the founder to confirm, then takes the picked line", async () => {
    await expect(save("quotation", (t) => t.replace(LINE_A, LINE_B), { shabads: [7] })).rejects.toThrow(/Confirm that you checked/);
    await save("quotation", (t) => t.replace(LINE_A, LINE_B).replace("Ang 12", "Ang 15"), { shabads: [7], gurbaniChecked: true });
    expect(reviewed().markdown).toContain(`${LINE_B} (Ang 15)`);
  });
  it("asks again when only the Ang changes", async () => { await expect(save("quotation", (t) => t.replace("Ang 12", "Ang 13"))).rejects.toThrow(/Confirm that you checked/); });
  it("lets words around a quotation change freely", async () => { await expect(checkGurbani(`a ${LINE_A} b`, `new words ${LINE_A} b`, [])).resolves.toBeUndefined(); });
});

describe("private studies", () => {
  const put = (name: string, v: unknown) => { mkdirSync(path.join(dir, "studies"), { recursive: true }); writeFileSync(path.join(dir, "studies", `${name}.json`), typeof v === "string" ? v : JSON.stringify(v)); };
  it("shows empty pages when nothing is there or a file is damaged", () => { expect([readJourneys(), readPopulation(), readEconomicsPlan()]).toEqual([[], [], null]); put("journeys", "{broken"); expect(readJourneys()).toEqual([]); });
  it("leaves out a count without a source that opens", () => {
    put("population", { places: [{ id: "a", name: "A", note: "", points: [{ year: 1901, value: 5, checked: "quoted", sources: [{ title: "s", url: "https://example.org" }] }, { year: 1911, value: 6, checked: "quoted", sources: [] }, { year: 1921, value: 7, checked: "quoted", sources: [{ title: "s", url: "javascript:alert(1)" }] }] }] });
    expect(readPopulation()[0].points.map((p) => p.year)).toEqual([1901]);
  });
  it("needs every journey to say how sure it is", () => { put("journeys", { journeys: [{ id: "a", name: "A", standing: "tradition", stops: [] }, { id: "b", name: "B", standing: "certain", stops: [] }] }); expect(readJourneys().map((j) => j.id)).toEqual(["a"]); });
  it("keeps the research out of the site’s code", () => { for (const f of ["lib/knowledge/private-studies.ts", "lib/knowledge/study-views.ts", "components/khoji/preview/population.tsx", "components/khoji/preview/economics.tsx"]) expect(readFileSync(f, "utf8")).not.toMatch(/K04B|1,?853,?426|batch-0[34]/); });
});

describe("maps", () => {
  it("measures ground area", () => {
    expect(boxArea(-180, -90, 180, 90) / 1e6).toBeCloseTo(510, 0);
    expect(ringArea([[0, 0], [0, 10], [10, 10], [10, 0]]) / boxArea(0, 0, 10, 10)).toBeCloseTo(1, 1);
    expect([sayArea(131_234_567), sayArea(1_840_000), sayArea(568_123)]).toEqual(["131 million km²", "1.8 million km²", "570,000 km²"]); expect([roundScale(130), roundScale(61), roundScale(19)]).toEqual([100, 50, 10]);
  });
  it("offers four kinds of map and has a picture for each drawn one", () => {
    expect(MAP_LOOKS.map((m) => m.id)).toEqual(["green", "old", "night", "dots"]); expect(lookOf("nonsense").id).toBe("green");
    for (const m of MAP_LOOKS.filter((x) => x.side)) for (const f of ["world", "south-asia"]) expect(readFileSync(`public/khoji-map/${m.id}-${f}.webp`).subarray(8, 12).toString()).toBe("WEBP");
    expect(GROUND_NAMES.map((n) => n[0]).join()).not.toMatch(/Pakistan|Bangladesh|India(,|$)/); // names of the ground, never of modern states
  });
  it("keeps every colour choice readable", () => {
    for (const l of GRAPH_LOOKS) { expect(contrast(l.ink, l.bg), l.id).toBeGreaterThan(7); expect(contrast(l.accent, l.bg), l.id).toBeGreaterThan(4.5); }
    for (const l of LOOKS) { const s = applyLook(l); expect(cleanSettings(s)).toEqual(s); for (const side of ["light", "dark"] as const) { expect(contrast(color(s, "ink", side), color(s, "bg", side)), l.id).toBeGreaterThan(7); expect(contrast(color(s, "accent", side), color(s, "bg", side)), l.id).toBeGreaterThan(4.5); } }
    expect(applyLook(LOOKS.find((l) => l.id === "plain")!)).toEqual(DEFAULT_SETTINGS); expect(text(applyLook(LOOKS[0]), "theme")).toBe("dark");
  });
  it("puts a few well-linked records in front of each topic, at a size that can be read", () => {
    const e = (id: string, slug: string) => ({ id, label: id, tags: [], documentSlugs: [slug] }) as unknown as CanonicalEntity;
    const list = [e("guru-nanak", "x"), ...Array.from({ length: 30 }, (_, i) => e(`k${i}`, "batch-04a-x")), ...Array.from({ length: 12 }, (_, i) => e(`l${i}`, "batch-01-01-x"))];
    const links = list.slice(2).map((n, i) => ({ id: `r${i}`, sourceId: n.id.startsWith("k") ? "k0" : "l0", targetId: n.id })) as unknown as KnowledgeRelation[];
    const { nodes, centres } = placeNodes(list, links, 1, 1);
    expect(nodes.filter((n) => n.topic === "kartarpur" && n.rank < FRONT)).toHaveLength(FRONT); expect(nodes.find((n) => n.id === "k0")!.rank).toBe(0);
    for (const n of nodes) { expect(n.r).toBeGreaterThanOrEqual(n.rank < FRONT ? 7.5 : 4); const c = centres.get(n.topic)!; expect(Math.hypot(n.x - c.x, n.y - c.y)).toBeLessThanOrEqual(c.reach + 1); }
    expect(placeNodes([...list].reverse(), links, 1, 1).nodes).toEqual(nodes);
  });
});
