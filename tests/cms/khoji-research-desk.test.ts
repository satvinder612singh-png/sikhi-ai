import crypto from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanSettings, cleanState, cssVariables, DEFAULT_SETTINGS, SETTINGS } from "@/lib/khoji-design/settings";
import { flowFigure, flowRows } from "@/lib/knowledge/flow-svg";
import { groupChapters } from "@/lib/khoji-design/topics";
import { locatePassage, parsePosition, readClaims, readMasterRows, readSources, readTables, urlsIn } from "@/lib/knowledge/import/registers.mjs";
import type { EditorialCorrection } from "@/lib/knowledge/schema";
import { readingText } from "@/lib/knowledge/views";

vi.mock("server-only", () => ({}));

/** Invented text only: this file is not private, the research is. */
const PASSAGE = "The invented bridge was finished in 1501.", FIXED = "The invented bridge was finished in 1510.";
const chapter = (body = PASSAGE) => `# INVENTED CHAPTER

**Filename:** \`batch_04_01_invented.md\`

## LEVEL 1 — Quick Discovery

A short invented opening paragraph that is long enough to stand as the summary of this chapter for the test.

${body}

## LEVEL 2 — Understand the Story

More invented words follow here so that the chapter has a second level and is not almost empty.
`;
const correction = (more: Partial<EditorialCorrection> = {}): EditorialCorrection => ({
  id: "T-M001", kind: "error", auditIds: ["T-P01-001"], registerSlug: "register", auditSlug: null, documentSlug: "chapter", section: null, originalPassage: PASSAGE,
  passages: [{ text: PASSAGE, ...locatePassage(chapter(), PASSAGE) }], problem: "Wrong year", proposedReplacement: FIXED, replacementIsText: true, evidence: null, evidenceUrls: [], evidenceAvailability: "none-given",
  evidenceBarrier: null, closureAction: null, outstandingId: null, priority: "P1", registerStatus: null, claimIds: [], claimRefs: [], touchesGurbani: false, ...more,
} as EditorialCorrection);

let dir = "";
const realDir = process.env.KHOJI_PRIVATE_CORPUS_DIR;
beforeAll(() => { dir = mkdtempSync(path.join(os.tmpdir(), "khoji-desk-")); process.env.KHOJI_PRIVATE_CORPUS_DIR = dir; });
afterAll(() => { rmSync(dir, { recursive: true, force: true }); if (realDir === undefined) delete process.env.KHOJI_PRIVATE_CORPUS_DIR; else process.env.KHOJI_PRIVATE_CORPUS_DIR = realDir; });

describe("reading registers", () => {
  const md = `## Source Register

| Source ID | Author | Original Work | Locator | Direct URL |
| --- | --- | --- | --- | --- |
| \`T-S001\` | A. Nobody | An Invented Book (https://example.org/a) | p. 4 | https://example.org/a_(b), https://example.org/c. |
`;
  it("reads a source without leaving a broken bracket behind", () => {
    const [s] = readSources(readTables(md));
    expect(s).toMatchObject({ ref: "T-S001", author: "A. Nobody", title: "An Invented Book", locator: "p. 4" });
    expect(s.urls).toEqual(["https://example.org/a_(b)", "https://example.org/c"]);
    expect(urlsIn("(see https://example.org/x)")).toEqual(["https://example.org/x"]);
  });
  it("takes a position only where one is written", () => {
    expect(parsePosition("24.70° N, 85.00° E")).toMatchObject({ lat: 24.7, lon: 85 });
    for (const vague of ["", "Somewhere in the hills", "24–26° N, 84–86° E", "Not recorded"]) expect(parsePosition(vague), vague).toBeNull();
  });
  it("reads a master register by its headings", () => {
    const rows = readMasterRows(readTables("## Errors\n\n| Master ID | Audit ID | Draft | Original Wording | Identified Problem | Proposed Replacement | Priority |\n|---|---|---|---|---|---|---|\n| `T-M001` | `T-P01-001` | 05a | `Old words` | Wrong | `New words` | P1 |\n"));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: "T-M001", kind: "error", priority: "P1" });
    const claim = (head: string) => readClaims(readTables(`## Claims\n\n| Claim ID | Historical Claim | ${head} | Reasoning | Status |\n|---|---|---|---|---|\n| \`T04-C001\` | Invented | \`L2\` / E1 | Why | Verified |\n`));
    for (const head of ["Evidence Class", "Epistemic Layer & Class"]) expect(claim(head), head).toMatchObject([{ ref: "T04-C001", evidence: "contemporary_evidence" }]);
  });
  it("finds a passage by its exact words, whatever its marks", () => {
    expect(locatePassage("One **invented** line.\nOne more.", "One invented line.").count).toBe(1);
    expect(locatePassage("One invented line. One invented line.", "One invented line.").count).toBe(2);
    expect(locatePassage("One invented line.", "One imagined line.").count).toBe(0);
  });
  it("leaves working notes out of the reading text and out of nothing else", () => {
    const text = readingText(chapter());
    expect(text).not.toContain("batch_04_01_invented.md");
    expect(text).toContain(PASSAGE);
  });
});

describe("corrections", () => {
  beforeEach(() => rmSync(path.join(dir, "editorial-state.json"), { force: true }));
  const desk = () => import("@/lib/knowledge/editorial-state");

  it("starts undecided and changes no text", async () => {
    const { decorateCorrections, reviewedCopy } = await desk(), [c] = decorateCorrections([correction()]);
    expect(c.decision).toBe("proposed");
    expect(reviewedCopy(chapter(), [c])).toMatchObject({ markdown: chapter(), placed: [], byHand: [] });
  });
  it("puts an accepted correction in a copy and can bring every earlier version back", async () => {
    const { decorateCorrections, decideCorrection, reviewedCopy } = await desk(), original = chapter();
    let [c] = decorateCorrections([correction()]);
    c = decideCorrection(c, { action: "accept" }, "founder");
    const copy = reviewedCopy(original, [c]);
    expect(copy.placed).toEqual(["T-M001"]);
    expect(copy.markdown).toContain(FIXED);
    expect(copy.markdown.replace(FIXED, PASSAGE)).toBe(original);
    c = decideCorrection(c, { action: "edit", replacement: "The invented bridge has no known date." }, "founder");
    expect(c.decision).toBe("proposed"); // changed words need a new decision
    c = decideCorrection(c, { action: "restore", version: 1 }, "founder");
    expect(c).toMatchObject({ decision: "accepted", replacement: FIXED });
    expect(c.history?.map((h) => h.action)).toEqual(["proposed by the audit", "accept", "edit", "restore"]);
    expect(decorateCorrections([correction()])[0]).toMatchObject({ decision: "accepted", replacement: FIXED, proposalChanged: false });
    expect(decorateCorrections([correction({ proposedReplacement: "Something else" })])[0]).toMatchObject({ decision: "accepted", replacement: FIXED, proposalChanged: true });
  });
  it("never places words that are an instruction, or a passage found twice", async () => {
    const { decorateCorrections, decideCorrection, reviewedCopy } = await desk();
    const told = decideCorrection(decorateCorrections([correction({ id: "T-M002", replacementIsText: false, proposedReplacement: "Delete this line" })])[0], { action: "accept" }, "founder");
    const twice = decideCorrection(decorateCorrections([correction({ id: "T-M003", passages: [{ text: PASSAGE, count: 2, start: 0, end: 5 }] })])[0], { action: "accept" }, "founder");
    expect(reviewedCopy(chapter(), [told, twice])).toEqual({ markdown: chapter(), placed: [], byHand: ["T-M002", "T-M003"] });
  });
  it("accepts nothing about Gurbani until the person says they checked it", async () => {
    const { decorateCorrections, decideCorrection } = await desk(), c = decorateCorrections([correction({ touchesGurbani: true })])[0];
    expect(() => decideCorrection(c, { action: "accept" }, "founder")).toThrow(/checked it/);
    expect(existsSync(path.join(dir, "editorial-state.json"))).toBe(false);
    expect(decideCorrection(c, { action: "accept", gurbaniChecked: true }, "founder").decision).toBe("accepted");
    // Restoring an accepted version is an acceptance too.
    const back = decideCorrection(decideCorrection(decorateCorrections([correction({ touchesGurbani: true })])[0], { action: "reopen" }, "founder"), { action: "await" }, "founder");
    expect(() => decideCorrection(back, { action: "restore", version: 1 }, "founder")).toThrow(/checked it/);
    // Gurmukhi typed into an ordinary correction is looked at in the same way.
    const typed = decideCorrection(decorateCorrections([correction({ id: "T-M009" })])[0], { action: "edit", replacement: "ਪੰਜਾਬੀ" }, "founder");
    expect(() => decideCorrection(typed, { action: "accept" }, "founder")).toThrow(/checked it/);
  });
  it("asks for a reason when one is turned down, and stops at a damaged file", async () => {
    const { decorateCorrections, decideCorrection, readEditorialState } = await desk(), c = decorateCorrections([correction()])[0];
    expect(() => decideCorrection(c, { action: "reject" }, "founder")).toThrow(/note/);
    expect(decideCorrection(c, { action: "reject", note: "Checked the book." }, "founder").decision).toBe("rejected");
    writeFileSync(path.join(dir, "editorial-state.json"), "{ damaged");
    expect(() => readEditorialState()).toThrow();
  });
});

/** A small real ZIP: one stored entry and one deflated entry. */
function zip(files: [string, string, boolean][]) {
  const parts: Buffer[] = [], index: Buffer[] = [];
  let at = 0;
  for (const [name, text, deflate] of files) {
    const n = Buffer.from(name), raw = Buffer.from(text), body = deflate ? zlib.deflateRawSync(raw) : raw, head = Buffer.alloc(30), entry = Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(deflate ? 8 : 0, 8); head.writeUInt32LE(body.length, 18); head.writeUInt32LE(raw.length, 22); head.writeUInt16LE(n.length, 26);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(deflate ? 8 : 0, 10); entry.writeUInt32LE(body.length, 20); entry.writeUInt32LE(raw.length, 24); entry.writeUInt16LE(n.length, 28); entry.writeUInt32LE(at, 42);
    parts.push(head, n, body); index.push(entry, n); at += 30 + n.length + body.length;
  }
  const dirBytes = Buffer.concat(index), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dirBytes.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, dirBytes, end]);
}

describe("adding research", () => {
  const desk = () => import("@/lib/knowledge/import/staging");
  const corpus = () => JSON.parse(readFileSync(path.join(dir, "imported-corpus.json"), "utf8")) as { documents: { filename: string; sha256: string; editorialApproval: string; fullMarkdown: string }[] };
  beforeAll(() => mkdirSync(path.join(dir, "raw"), { recursive: true }));

  it("shows what would change, and changes nothing until it is confirmed", async () => {
    const { stageImport, commitImport } = await desk();
    const p = stageImport([{ name: "research.zip", data: zip([["in/batch_04_01_invented.md", chapter(), true], ["in/KHOJI_Progress_Tracker.md", "An invented tracker. ".repeat(20), false]]) }]);
    expect(p.newDocuments.map((d) => d.filename)).toEqual(["batch_04_01_invented.md"]);
    expect(p.missingCitations.join()).toContain("no source register");
    expect(p.storedOnly.join()).toContain("Tracker");
    expect(existsSync(path.join(dir, "raw/Batch_04"))).toBe(false);
    expect(existsSync(path.join(dir, "imported-corpus.json"))).toBe(false);
    commitImport(p.stagingId);
    expect(corpus().documents[0]).toMatchObject({ filename: "batch_04_01_invented.md", editorialApproval: "draft", fullMarkdown: chapter() });
    expect(readFileSync(path.join(dir, "raw/Batch_04/batch_04_01_invented.md"), "utf8")).toBe(chapter());
    expect(() => commitImport(p.stagingId)).toThrow(/not found/);
  });
  it("knows a file it already has, even under another name", async () => {
    const { stageImport, cancelImport } = await desk(), p = stageImport([{ name: "batch_09_01_other_name.md", data: Buffer.from(chapter()) }]);
    expect(p.newDocuments).toEqual([]);
    expect(p.duplicateDocuments).toHaveLength(1);
    cancelImport(p.stagingId);
    expect(corpus().documents).toHaveLength(1);
  });
  it("reports a new version as an update, keeps a checkpoint and keeps the founder’s decisions", async () => {
    const { stageImport, commitImport } = await desk(), state = path.join(dir, "editorial-state.json");
    const kept = JSON.stringify({ version: 1, claims: {}, documents: { x: { reviewerNotes: "mine" } }, verification: {}, corrections: {} });
    writeFileSync(state, kept);
    const p = stageImport([{ name: "batch_04_01_invented.md", data: Buffer.from(chapter(FIXED)) }]);
    expect(p.updatedDocuments).toHaveLength(1);
    expect(p.newDocuments).toEqual([]);
    const { checkpoint } = commitImport(p.stagingId);
    expect(corpus().documents[0].sha256).toBe(crypto.createHash("sha256").update(chapter(FIXED)).digest("hex"));
    expect(readFileSync(path.join(dir, "checkpoints", checkpoint, "raw/Batch_04/batch_04_01_invented.md"), "utf8")).toBe(chapter());
    expect(readFileSync(state, "utf8")).toBe(kept);
    rmSync(state);
  });
  it("cannot be led out of the private folder and refuses what it cannot read", async () => {
    const { stageImport, cancelImport, commitImport, readZip } = await desk(), before = readdirSync(path.dirname(dir)).filter((f) => f.includes("escaped"));
    const p = stageImport([{ name: "evil.zip", data: zip([["../../escaped_note.json", "{}", false]]) }, { name: "broken.json", data: Buffer.from("{") }, { name: "bad.zip", data: Buffer.from("not a zip at all, only words in a file") }]);
    expect(p.errors.join(" ")).toMatch(/broken\.json: not valid JSON/);
    expect(p.errors.join(" ")).toMatch(/bad\.zip/);
    expect(readdirSync(path.dirname(dir)).filter((f) => f.includes("escaped"))).toEqual(before);
    cancelImport(p.stagingId);
    expect(() => commitImport("../../../etc")).toThrow(/not found/);
    expect(() => readZip(Buffer.from("PK"))).toThrow();
  });
});

describe("the library", () => {
  it("shows every chapter once, even one that fits no topic yet", () => {
    const slugs = ["batch-01-01-a", "batch-03b-08a-b", "batch-03b-10c-c", "batch-04a-d", "batch-17-01-not-planned"].map((slug) => ({ slug })), groups = groupChapters(slugs);
    expect(groups.flatMap((g) => g.list.map((d) => d.slug)).sort()).toEqual(slugs.map((s) => s.slug).sort());
    expect(groups.at(-1)).toMatchObject({ label: "New research", list: [{ slug: "batch-17-01-not-planned" }] });
  });
});

describe("flow datasets", () => {
  const model = (more = {}) => ({ epistemic_layers: { L1: "Invented" }, models: [{ model_id: "T1", name: "Invented flow", numeric_values_present: false, nodes: [{ id: "A", label: "Field <1>", category: "x", evidence_layer: "L1" }, { id: "B", label: "Kitchen", category: "x", evidence_layer: "L1" }, { id: "C", label: "Guests", category: "x", evidence_layer: "L1" }], edges: [{ source: "A", target: "B", relation: "gives_grain", evidence_layer: "L1" }, { source: "B", target: "C", relation: "feeds", evidence_layer: "L1" }, { source: "C", target: "A", relation: "helps", evidence_layer: "L1" }], ...more }] });
  const nodes = "model_id,model_name,node_id,label,category,evidence_layer\nT1,x,A,Field <1>,x,L1\nT1,x,B,Kitchen,x,L1\nT1,x,C,Guests,x,L1\n";
  const text = `# INVENTED FLOW CHAPTER\n\n## LEVEL 1 — Quick Discovery\n\n${"A plain invented sentence for the test. ".repeat(8)}\n\n## LEVEL 2 — Understand the Story\n\n\`\`\`mermaid\nflowchart LR\n\`\`\`\n`;
  const send = async (json: unknown, csv = nodes) => (await import("@/lib/knowledge/import/staging")).stageImport([{ name: "batch_08b_invented_flow.md", data: Buffer.from(text) }, { name: "batch_08b_flow_models.json", data: Buffer.from(JSON.stringify(json)) }, { name: "batch_08b_flow_nodes.csv", data: Buffer.from(csv) }]);

  it("come in beside their chapter and are drawn in place of the drawing code", async () => {
    const { commitImport } = await import("@/lib/knowledge/import/staging"), p = await send(model());
    expect(p.errors).toEqual([]);
    commitImport(p.stagingId);
    const [d] = JSON.parse(readFileSync(path.join(dir, "imported-corpus.json"), "utf8")).diagrams;
    expect(d).toMatchObject({ id: "t1", documentSlug: "batch-08b-invented-flow", nodes: [{ id: "A" }, { id: "B" }, { id: "C" }] });
    expect(flowRows(d)).toEqual([["A"], ["B"], ["C"]]); // the link that runs back up does not push a row down
    const { chapterHtml } = await import("@/lib/knowledge/chapter-html"), html = chapterHtml(text, "x", {}, [flowFigure(d)]).html;
    expect(html).toContain("<svg");
    expect(html).toContain("Field &lt;1&gt;");
    expect(html).not.toContain("flowchart LR");
  });
  it("are refused when a link is broken, an amount is claimed or the copies disagree", async () => {
    expect((await send(model({ edges: [{ source: "A", target: "Z", relation: "x", evidence_layer: "L1" }] }))).errors.join()).toMatch(/not there/);
    expect((await send(model({ numeric_values_present: true }))).errors.join()).toMatch(/amounts/);
    expect((await send(model(), nodes.replace("Kitchen", "Kiln"))).errors.join()).toMatch(/CSV copy differ/);
  });
});

describe("design settings", () => {
  it("keeps only known settings with allowed values", () => {
    const s = cleanSettings({ bg: { light: "#ABCDEF", dark: "url(x)" }, accent: { light: "#112233", dark: "#445566" }, fontSize: 900, headingFont: "Comic; } body { display:none", dotSize: "abc", unknown: "x" });
    expect(s.bg).toEqual(DEFAULT_SETTINGS.bg);
    expect(s.accent).toEqual({ light: "#112233", dark: "#445566" });
    expect(s.fontSize).toBe(21);
    expect(s.headingFont).toBe(DEFAULT_SETTINGS.headingFont);
    expect(s.dotSize).toBe(DEFAULT_SETTINGS.dotSize);
    expect(Object.keys(s).sort()).toEqual(SETTINGS.map((x) => x.key).sort());
    expect(Object.values(cssVariables(s, "dark")).join("")).not.toMatch(/[<>{}]/);
  });
  it("is kept beside the private research and read back the same", async () => {
    const { readDesignState, writeDesignState } = await import("@/lib/khoji-design/store");
    const saved = writeDesignState({ settings: { radius: 3 }, presets: [{ id: "a", name: " Quiet ", settings: { radius: 0 } }, { id: "b", name: "Bold", settings: {} }], activePresetId: "a" });
    expect(readDesignState()).toEqual(saved);
    expect(saved.presets.map((p) => p.name)).toEqual(["Quiet", "Bold"]);
    expect(saved.presets[0].settings.radius).toBe(0);
    expect(existsSync(path.join(dir, "design-state.json"))).toBe(true);
    writeFileSync(path.join(dir, "design-state.json"), "damaged");
    expect(readDesignState()).toEqual(cleanState(null));
  });
});

describe("who may use the private routes", () => {
  const KEY = "a-long-invented-key-1234", saved = { ...process.env };
  beforeAll(() => { delete process.env.FIREBASE_APP_HOSTING; process.env.LEARNSIKHI_KHOJI_PREVIEW_ENABLED = "1"; process.env.LEARNSIKHI_KHOJI_PREVIEW_TOKEN = KEY; });
  afterAll(() => { process.env = { ...saved, KHOJI_PRIVATE_CORPUS_DIR: dir }; });
  const routes = () => Promise.all([import("@/app/api/khoji/corrections/route"), import("@/app/api/khoji/import/route"), import("@/app/api/khoji/design/route"), import("@/app/api/khoji/search/route")]);
  const req = (method: string, headers: Record<string, string> = {}) => new Request("http://localhost/api/khoji/x?q=invented", { method, headers, body: method === "GET" ? undefined : "{}" });

  it("answers nobody without the key, and does not exist where the preview is off", async () => {
    const [c, i, d, s] = await routes();
    const all: [string, (r: Request) => Promise<Response>][] = [["PATCH", c.PATCH], ["POST", i.POST], ["PUT", i.PUT], ["DELETE", i.DELETE], ["GET", d.GET], ["PUT", d.PUT], ["GET", s.GET]];
    for (const [method, run] of all) { const res = await run(req(method)); expect(res.status, method).toBe(401); expect(await res.text()).not.toContain("invented"); }
    process.env.LEARNSIKHI_KHOJI_PREVIEW_ENABLED = "0";
    for (const [method, run] of all) expect((await run(req(method, { "x-khoji-preview-token": KEY }))).status, method).toBe(404);
    process.env.LEARNSIKHI_KHOJI_PREVIEW_ENABLED = "1";
  });
  it("refuses a change sent from another site, even with the key", async () => {
    const [, i, d] = await routes(), head = { "x-khoji-preview-token": KEY, "sec-fetch-site": "cross-site" };
    expect((await d.PUT(req("PUT", head))).status).toBe(403);
    expect((await i.PUT(req("PUT", head))).status).toBe(403);
    expect((await d.GET(req("GET", { "x-khoji-preview-token": KEY }))).status).toBe(200);
    expect((await i.PUT(req("PUT", { "x-khoji-preview-token": KEY }))).status).toBe(422); // nothing is imported without a clear yes
  });
});
