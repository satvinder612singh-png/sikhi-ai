/**
 * Bulk import for educational content (JSON and CSV) plus learning pathways.
 * Import is always a dry-run first. Whatever an import file claims, every
 * imported item is forced to "unverified" and unpublished: only a named
 * reviewer in the dashboard can approve content. No AI is involved.
 */
import {
  findDuplicates,
  validateLearningItem,
  type LearningItem,
} from "@/lib/learning-content";

export const MAX_IMPORT_ITEMS = 500;
export const MAX_IMPORT_BYTES = 2_000_000;

export interface ImportRowResult {
  row: number; // 1-based position in the file
  id: string;
  ok: boolean;
  errors: string[];
}

export interface ImportPathway {
  id: string;
  title: string;
  description: string;
  language: "en" | "pa";
  difficulty: "beginner" | "intermediate" | "advanced";
  /** Ordered ids of learning items. */
  steps: string[];
  published: boolean;
}

export interface ImportReport {
  items: LearningItem[];
  pathways: ImportPathway[];
  rows: ImportRowResult[];
  duplicates: Array<{ a: string; b: string; reason: string; score: number }>;
  /** ids that already exist in the library (importing would replace nothing; they are skipped). */
  existing: string[];
  /**
   * Valid pathways whose id already exists. They are NEVER changed by an
   * ordinary import; the Founder must name them in `updatePathways` to replace them.
   */
  existingPathways: ImportPathway[];
  /** Pathways in the file that will NOT be imported, with the reason. */
  skippedPathways: Array<{ id: string; reason: string }>;
  /** Pathway entries in the file (valid or not). */
  pathwaysInFile: number;
  errors: string[];
}

/** RFC 4180-style CSV parser (quoted fields, doubled quotes, CRLF, embedded newlines). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += c;
    } else if (c === '"' && field === "") inQuotes = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((f) => f.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== "")) rows.push(row);
  return rows;
}

const clean = (v: string | undefined) => (v ?? "").trim();

/**
 * CSV columns (header row required, any order, unknown columns ignored):
 * id, kind, category, difficulty, language, question, option1..option6,
 * correctIndex (0-based), front, back, title, body, explanation,
 * source1_title/url/accessed/supports (and source2_*, source3_*),
 * quote_text, quote_reference, quote_ang, quote_source_title, quote_source_url,
 * quote_licence, publishAt, notes
 */
export function csvToRawItems(text: string): { items: Record<string, unknown>[]; errors: string[] } {
  const table = parseCsv(text);
  if (table.length < 2) return { items: [], errors: ["CSV needs a header row and at least one data row."] };
  const header = table[0]!.map((h) => clean(h));
  const items = table.slice(1).map((cells) => {
    const get = (name: string) => clean(cells[header.indexOf(name)]);
    const raw: Record<string, unknown> = {
      id: get("id"),
      kind: get("kind"),
      category: get("category"),
      difficulty: get("difficulty"),
      language: get("language"),
    };
    for (const k of ["question", "front", "back", "title", "body", "explanation", "publishAt"]) {
      if (get(k)) raw[k] = get(k);
    }
    const options = [1, 2, 3, 4, 5, 6].map((n) => get(`option${n}`)).filter(Boolean);
    if (options.length) raw.options = options;
    if (get("correctIndex") !== "") raw.correctIndex = Number(get("correctIndex"));
    const sources = [1, 2, 3]
      .map((n) => ({
        title: get(`source${n}_title`),
        url: get(`source${n}_url`),
        accessed: get(`source${n}_accessed`),
        supports: get(`source${n}_supports`),
      }))
      .filter((s) => s.title || s.url);
    raw.sources = sources;
    if (get("quote_text")) {
      raw.gurbaniQuotes = [{
        text: get("quote_text"),
        reference: get("quote_reference"),
        ang: get("quote_ang") ? Number(get("quote_ang")) : undefined,
        sourceTitle: get("quote_source_title"),
        sourceUrl: get("quote_source_url"),
        licence: get("quote_licence"),
      }];
    }
    raw.verification = { status: "unverified", notes: get("notes") || undefined };
    raw.published = false;
    return raw;
  });
  return { items, errors: [] };
}

const PATHWAY_ID = /^[a-z][a-z0-9-]{3,63}$/;

export function validatePathway(raw: unknown, errors: string[]): ImportPathway | null {
  if (!raw || typeof raw !== "object") { errors.push("Pathway must be an object."); return null; }
  const r = raw as Record<string, unknown>;
  const s = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const id = s(r.id, 64);
  const before = errors.length;
  if (!PATHWAY_ID.test(id)) errors.push(`pathway ${id || "(no id)"}: id must be 4-64 chars: lowercase letters, digits, dashes.`);
  if (!s(r.title, 120)) errors.push(`pathway ${id}: title is required.`);
  if (!["en", "pa"].includes(r.language as string)) errors.push(`pathway ${id}: language must be en or pa.`);
  if (!["beginner", "intermediate", "advanced"].includes(r.difficulty as string)) errors.push(`pathway ${id}: difficulty is invalid.`);
  const steps = Array.isArray(r.steps) ? r.steps.filter((x): x is string => typeof x === "string").map((x) => x.trim()) : [];
  if (steps.length < 1 || steps.length > 50) errors.push(`pathway ${id}: 1-50 steps required.`);
  if (new Set(steps).size !== steps.length) errors.push(`pathway ${id}: steps must be distinct.`);
  if (errors.length > before) return null;
  return {
    id,
    title: s(r.title, 120),
    description: s(r.description, 500),
    language: r.language as "en" | "pa",
    difficulty: r.difficulty as ImportPathway["difficulty"],
    steps,
    published: false, // pathways are published by the Founder, never by import
  };
}

/** Parse + validate a batch without writing anything. */
export function buildImportReport(
  input: { format: "json" | "csv"; content: string },
  existingIds: Set<string>,
  existingPathwayIds: Set<string> = new Set()
): ImportReport {
  const report: ImportReport = { items: [], pathways: [], rows: [], duplicates: [], existing: [], existingPathways: [], skippedPathways: [], pathwaysInFile: 0, errors: [] };
  if (typeof input.content !== "string" || input.content.length > MAX_IMPORT_BYTES) {
    report.errors.push("Import file is missing or too large.");
    return report;
  }
  let rawItems: unknown[] = [];
  let rawPathways: unknown[] = [];
  if (input.format === "csv") {
    const parsed = csvToRawItems(input.content);
    report.errors.push(...parsed.errors);
    rawItems = parsed.items;
  } else {
    try {
      const data = JSON.parse(input.content) as unknown;
      if (Array.isArray(data)) rawItems = data;
      else if (data && typeof data === "object") {
        const d = data as Record<string, unknown>;
        if (Array.isArray(d.items)) rawItems = d.items;
        if (Array.isArray(d.pathways)) rawPathways = d.pathways;
        if (!Array.isArray(d.items) && !Array.isArray(d.pathways)) report.errors.push('JSON must be an array or an object with "items" and/or "pathways".');
      } else report.errors.push("JSON must be an array or an object.");
    } catch {
      report.errors.push("File is not valid JSON.");
    }
  }
  if (rawItems.length > MAX_IMPORT_ITEMS || rawPathways.length > MAX_IMPORT_ITEMS) {
    report.errors.push(`At most ${MAX_IMPORT_ITEMS} items per import.`);
    return report;
  }

  rawItems.forEach((raw, idx) => {
    // Imports can never carry approval: force the safe state before validating.
    const forced = raw && typeof raw === "object" && !Array.isArray(raw)
      ? {
          ...(raw as Record<string, unknown>),
          published: false,
          deletedAt: undefined,
          deletedBy: undefined,
          verification: { status: "unverified", notes: typeof (raw as any).verification?.notes === "string" ? (raw as any).verification.notes : undefined },
          gurbaniQuotes: Array.isArray((raw as any).gurbaniQuotes)
            ? (raw as any).gurbaniQuotes.map((q: any) => ({ ...q, verifiedBy: undefined, verifiedAt: undefined }))
            : undefined,
        }
      : raw;
    const res = validateLearningItem(forced);
    const id = typeof (forced as any)?.id === "string" ? (forced as any).id : "";
    if (!res.ok) { report.rows.push({ row: idx + 1, id, ok: false, errors: res.errors }); return; }
    if (existingIds.has(res.item.id)) {
      report.existing.push(res.item.id);
      report.rows.push({ row: idx + 1, id: res.item.id, ok: false, errors: ["An item with this id already exists; it was skipped."] });
      return;
    }
    report.rows.push({ row: idx + 1, id: res.item.id, ok: true, errors: [] });
    report.items.push(res.item);
  });

  report.duplicates = findDuplicates(report.items);
  // Same id twice inside one file: keep the first, flag the rest.
  const seen = new Set<string>();
  report.items = report.items.filter((it) => {
    if (seen.has(it.id)) {
      const row = report.rows.find((r) => r.id === it.id && r.ok);
      if (row) { row.ok = false; row.errors = ["Duplicate id inside this file."]; }
      return false;
    }
    seen.add(it.id);
    return true;
  });

  const pathErrors: string[] = [];
  const knownIds = new Set([...existingIds, ...report.items.map((i) => i.id)]);
  report.pathwaysInFile = rawPathways.length;
  for (const rp of rawPathways) {
    const before = pathErrors.length;
    const p = validatePathway(rp, pathErrors);
    if (!p) {
      const rid = rp && typeof rp === "object" && typeof (rp as any).id === "string" ? (rp as any).id : "(no id)";
      report.skippedPathways.push({ id: rid, reason: pathErrors.slice(before).join(" ") });
      continue;
    }
    const missing = p.steps.filter((s) => !knownIds.has(s));
    if (missing.length) {
      const msg = `pathway ${p.id}: unknown item ids: ${missing.slice(0, 5).join(", ")}.`;
      pathErrors.push(msg);
      report.skippedPathways.push({ id: p.id, reason: `Depends on ${missing.length} row(s) that are not being imported: ${missing.slice(0, 5).join(", ")}.` });
      continue;
    }
    if (existingPathwayIds.has(p.id)) report.existingPathways.push(p);
    else report.pathways.push(p);
  }
  report.errors.push(...pathErrors);
  return report;
}

/** A pathway is only learner-visible when published AND every step is public. */
export function visiblePathways(
  pathways: ImportPathway[],
  publicItems: LearningItem[]
): ImportPathway[] {
  const ok = new Set(publicItems.map((i) => i.id));
  return pathways.filter((p) => p.published && p.steps.every((s) => ok.has(s)));
}
