import "server-only";

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { privateCorpusDir } from "@/lib/knowledge/editorial-state";
import { buildCorpus, writeCorpus, type BuiltCorpus } from "@/lib/knowledge/import/core.mjs";
import type { HistoricalClaim, KnowledgeRelation, ResearchDocumentRecord } from "@/lib/knowledge/schema";

/**
 * Adds research in two steps. `stageImport` copies the private folder, puts the new files in the copy, builds it and
 * reports what would change. `commitImport` then keeps a checkpoint and makes that change. Editorial decisions are in
 * their own file and are never part of an import.
 */

const MAX_FILES = 200, MAX_BYTES = 40 * 1024 * 1024;

export interface IncomingFile { name: string; data: Buffer }
export interface ImportPreview {
  stagingId: string;
  newDocuments: { filename: string; title: string; words: number; folder: string }[];
  updatedDocuments: { filename: string; title: string; wordsBefore: number; wordsAfter: number }[];
  duplicateDocuments: { filename: string; sameAs: string }[];
  newEntities: { label: string; kind: string; guessed: boolean }[];
  newRelationships: number;
  newClaims: number;
  newSources: number;
  newCorrections: string[];
  changedCorrections: string[];
  missingCitations: string[];
  unresolvedReferences: string[];
  storedOnly: string[];
  errors: string[];
}

/** Reads a ZIP held in memory. Only stored and deflated entries exist in ordinary archives. */
export function readZip(zip: Buffer): IncomingFile[] {
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error("This ZIP file could not be read.");
  const count = zip.readUInt16LE(end + 10), out: IncomingFile[] = [];
  let at = zip.readUInt32LE(end + 16), total = 0;
  for (let i = 0; i < count; i += 1) {
    if (zip.readUInt32LE(at) !== 0x02014b50) throw new Error("This ZIP file is damaged.");
    const method = zip.readUInt16LE(at + 10), packed = zip.readUInt32LE(at + 20), size = zip.readUInt32LE(at + 24);
    const nameLength = zip.readUInt16LE(at + 28), extra = zip.readUInt16LE(at + 30), comment = zip.readUInt16LE(at + 32), local = zip.readUInt32LE(at + 42);
    const name = zip.toString("utf8", at + 46, at + 46 + nameLength);
    at += 46 + nameLength + extra + comment;
    if (name.endsWith("/") || /(^|\/)(__MACOSX|\.)/.test(name)) continue;
    total += size;
    if (out.length >= MAX_FILES || total > MAX_BYTES) throw new Error("This ZIP file holds too much for one import.");
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28), body = zip.subarray(start, start + packed);
    if (method !== 0 && method !== 8) throw new Error(`${name} uses a compression this importer cannot read.`);
    out.push({ name, data: method === 0 ? Buffer.from(body) : zlib.inflateRawSync(body, { maxOutputLength: MAX_BYTES }) });
  }
  return out;
}

const safeName = (name: string) => path.basename(name.replace(/\\/g, "/")).replace(/[^\w.\- ()]/g, "_");
const sha = (b: Buffer) => crypto.createHash("sha256").update(b).digest("hex");

/** Where a file belongs. The research files name their batch, and audits and registers name themselves. */
export function folderFor(name: string): string | null {
  const n = safeName(name).toLowerCase();
  if (!n.endsWith(".md") || /^khoji_/.test(n)) return null;
  if (/audit|correction_register|evidence_register/.test(n)) return /himalayan|_03b_05/.test(n) ? "Himalayan_Audits" : "Batch_03_Audits";
  const m = n.match(/^batch_(\d{2}[a-z]?)/);
  return m ? `Batch_${m[1].toUpperCase()}` : "Batch_New";
}

const stagingRoot = () => path.join(privateCorpusDir(), ".staging");
const stagingPath = (id: string) => {
  if (!/^[a-f0-9]{16}$/.test(id)) throw new Error("That import was not found.");
  return path.join(stagingRoot(), id);
};
type Payload = {
  documents: ResearchDocumentRecord[]; claims: HistoricalClaim[]; corrections?: { id: string; originalPassage: string | null; problem: string | null; proposedReplacement: string | null; claimRefs: string[]; claimIds: string[]; documentSlug: string | null }[];
  recovered?: { entities: { id: string; label: string; kind: string; tags: string[] }[]; relations: KnowledgeRelation[]; sources: { id: string; title: string; url: string | null }[] };
  skippedDuplicates?: { filename: string; sameAs: string }[];
};
const current = (): Payload | null => {
  const file = path.join(privateCorpusDir(), "imported-corpus.json");
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as Payload) : null;
};

/** A dataset stays beside the chapters of its batch, where the importer checks and reads it. */
function keepDataset(raw: string, batch: string, name: string, data: Buffer) {
  const dir = path.join(raw, `Batch_${batch}`, "datasets");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), data);
}

export function stageImport(files: IncomingFile[]): ImportPreview {
  const dir = privateCorpusDir();
  if (!fs.existsSync(path.join(dir, "raw"))) throw new Error("The private research folder was not found.");
  if (!files.length || files.length > MAX_FILES) throw new Error("Choose at least one file.");
  if (files.reduce((n, f) => n + f.data.length, 0) > MAX_BYTES) throw new Error("These files are too large for one import.");

  fs.rmSync(stagingRoot(), { recursive: true, force: true }); // one import at a time; an older preview is out of date
  const id = crypto.randomBytes(8).toString("hex"), stage = stagingPath(id), raw = path.join(stage, "raw");
  fs.mkdirSync(stage, { recursive: true });
  fs.cpSync(path.join(dir, "raw"), raw, { recursive: true });

  const errors: string[] = [], storedOnly: string[] = [], duplicates: ImportPreview["duplicateDocuments"] = [];
  const expanded = files.flatMap((f) => {
    if (!/\.zip$/i.test(f.name)) return [f];
    try { return readZip(f.data); } catch (e) { errors.push(`${safeName(f.name)}: ${e instanceof Error ? e.message : "could not be read"}`); return []; }
  });
  const held = new Map<string, string>();
  const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else held.set(sha(fs.readFileSync(p)), path.relative(raw, p).split(path.sep).join("/")); } };
  walk(raw);

  for (const f of expanded) {
    const name = safeName(f.name), same = held.get(sha(f.data));
    if (same) { duplicates.push({ filename: name, sameAs: same }); continue; }
    if (/\.md$/i.test(name)) {
      const text = f.data.toString("utf8");
      if (text.includes("\uFFFD")) { errors.push(`${name}: this is not readable UTF-8 text.`); continue; }
      if (text.trim().length < 200) { errors.push(`${name}: almost empty.`); continue; }
      const folder = folderFor(name);
      const target = path.join(raw, folder ?? "Progress_And_Backups");
      if (!folder) storedOnly.push(`${name} (tracker or checkpoint)`);
      fs.mkdirSync(target, { recursive: true });
      fs.writeFileSync(path.join(target, name), f.data);
    } else if (/\.json$/i.test(name)) {
      let json: { models?: unknown };
      try { json = JSON.parse(f.data.toString("utf8")); } catch { errors.push(`${name}: not valid JSON.`); continue; }
      const register = name.match(/^batch_(\d{2}[a-z]?)_(graph|timeline|locations|world|sources|images|unresolved)\.json$/i);
      const batch = name.match(/^batch_(\d{2})/i)?.[1];
      if (batch && Array.isArray(json?.models)) { keepDataset(raw, batch, name, f.data); held.set(sha(f.data), name); continue; }
      const target = register ? path.join(raw, `Batch_${register[1].toUpperCase()}`, "registers") : path.join(raw, "Integration", "research_metadata");
      fs.mkdirSync(target, { recursive: true });
      fs.writeFileSync(path.join(target, register ? `${register[2].toLowerCase()}.json` : name), f.data);
      if (!register) storedOnly.push(`${name} (kept beside the research)`);
    } else if (/^batch_\d{2}[a-z]?_.*\.csv$/i.test(name)) keepDataset(raw, name.slice(6, 8), name, f.data);
    else storedOnly.push(`${name} (this type is not imported)`);
    held.set(sha(f.data), name);
  }

  const before = current();
  if (fs.existsSync(path.join(dir, "imported-corpus.json"))) fs.copyFileSync(path.join(dir, "imported-corpus.json"), path.join(stage, "imported-corpus.json"));
  let after: Payload | null = null;
  try { const built = buildCorpus(stage); writeCorpus(stage, built); after = built.payload as unknown as Payload; } catch (e) { errors.push(`The research could not be built: ${e instanceof Error ? e.message : "unknown error"}`); }

  const preview: ImportPreview = { stagingId: id, newDocuments: [], updatedDocuments: [], duplicateDocuments: duplicates, newEntities: [], newRelationships: 0, newClaims: 0, newSources: 0, newCorrections: [], changedCorrections: [], missingCitations: [], unresolvedReferences: [], storedOnly, errors };
  if (after) {
    const old = new Map((before?.documents ?? []).map((d) => [d.filename, d])), touched = new Set<string>();
    for (const d of after.documents) {
      const was = old.get(d.filename);
      if (!was) { preview.newDocuments.push({ filename: d.filename, title: d.title, words: d.wordCount, folder: d.batch }); touched.add(d.slug); }
      else if (was.sha256 !== d.sha256) { preview.updatedDocuments.push({ filename: d.filename, title: d.title, wordsBefore: was.wordCount, wordsAfter: d.wordCount }); touched.add(d.slug); }
    }
    for (const d of before?.documents ?? []) if (!after.documents.some((x) => x.filename === d.filename)) errors.push(`${d.filename} would be lost.`);
    for (const d of after.skippedDuplicates ?? []) duplicates.push(d);
    const ids = <T extends { id: string }>(list: T[] | undefined) => new Set((list ?? []).map((x) => x.id));
    const had = { e: ids(before?.recovered?.entities), r: ids(before?.recovered?.relations), s: ids(before?.recovered?.sources), c: ids(before?.claims) };
    preview.newEntities = (after.recovered?.entities ?? []).filter((e) => !had.e.has(e.id)).map((e) => ({ label: e.label, kind: e.kind, guessed: e.tags.includes("kind-guessed") }));
    preview.newRelationships = (after.recovered?.relations ?? []).filter((r) => !had.r.has(r.id)).length;
    preview.newSources = (after.recovered?.sources ?? []).filter((s) => !had.s.has(s.id)).length;
    preview.newClaims = after.claims.filter((c) => !had.c.has(c.id)).length;
    const oldCorrections = new Map((before?.corrections ?? []).map((c) => [c.id, JSON.stringify([c.originalPassage, c.problem, c.proposedReplacement])]));
    for (const c of after.corrections ?? []) {
      const was = oldCorrections.get(c.id);
      if (!was) preview.newCorrections.push(c.id);
      else if (was !== JSON.stringify([c.originalPassage, c.problem, c.proposedReplacement])) preview.changedCorrections.push(c.id);
      if (!was && c.claimRefs.length > c.claimIds.length) preview.unresolvedReferences.push(`${c.id} names a claim that was not found: ${c.claimRefs.join(", ")}`);
    }
    for (const d of after.documents.filter((x) => touched.has(x.slug) && !x.isAudit)) {
      if (!d.sourceIds.length) preview.missingCitations.push(`${d.filename} has no source register.`);
      for (const c of after.claims.filter((x) => x.sourceDocumentSlug === d.slug && !x.supportingSourceIds.length)) preview.missingCitations.push(`${c.sourceClaimRef ?? c.id} in ${d.filename} names no source.`);
      // A register in a new layout must not vanish quietly.
      if (/^\|\s*\**Claim ID/im.test(d.fullMarkdown) && !after.claims.some((c) => c.sourceDocumentSlug === d.slug)) errors.push(`${d.filename} has a claim register that could not be read.`);
      if (/^\|\s*\**Source ID/im.test(d.fullMarkdown) && !d.sourceIds.length) errors.push(`${d.filename} has a source register that could not be read.`);
      if (!d.levels.length) errors.push(`${d.filename}: no reading levels were found, so it will open as one long text.`);
    }
    for (const e of preview.newEntities.filter((x) => x.guessed)) preview.unresolvedReferences.push(`“${e.label}” is a new name. It was filed as ${e.kind}; check that it is not a record you already have.`);
  }
  fs.writeFileSync(path.join(stage, "preview.json"), JSON.stringify(preview, null, 1));
  return preview;
}

/** Makes a staged import real. The state before it is kept as a checkpoint. */
export function commitImport(id: string): { checkpoint: string; documents: number } {
  const dir = privateCorpusDir(), stage = stagingPath(id), file = path.join(stage, "preview.json");
  if (!fs.existsSync(file)) throw new Error("That import was not found. Choose the files again.");
  const preview = JSON.parse(fs.readFileSync(file, "utf8")) as ImportPreview;
  const lost = preview.errors.find((e) => /would be lost|could not be built/.test(e));
  if (lost) throw new Error(lost);
  const checkpoint = `checkpoint-${new Date().toISOString().replace(/[:.]/g, "-")}`, keep = path.join(dir, "checkpoints", checkpoint);
  fs.mkdirSync(keep, { recursive: true });
  for (const name of ["imported-corpus.json", "editorial-notes.json", "editorial-state.json"]) if (fs.existsSync(path.join(dir, name))) fs.copyFileSync(path.join(dir, name), path.join(keep, name));
  fs.cpSync(path.join(dir, "raw"), path.join(keep, "raw"), { recursive: true });
  // The build is repeated on the live folder, so a decision or file saved since the preview is not overwritten.
  copyChanged(path.join(stage, "raw"), path.join(dir, "raw"));
  const built = buildCorpus(dir);
  writeCorpus(dir, built);
  fs.rmSync(stagingRoot(), { recursive: true, force: true });
  return { checkpoint, documents: built.payload.documents.length };
}

/** Copies only what is new or different, so an original marked read-only is never touched. */
function copyChanged(from: string, to: string) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (e.isDirectory()) copyChanged(a, b);
    else if (!fs.existsSync(b) || !fs.readFileSync(a).equals(fs.readFileSync(b))) fs.copyFileSync(a, b);
  }
}

export function cancelImport(id: string): void {
  fs.rmSync(stagingPath(id), { recursive: true, force: true });
}
