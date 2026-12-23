/**
 * Checks for the private research package and the rules for publishing anything from it. Pure functions so that the
 * rules can be tested without a database. The package itself is never stored in this repository.
 */
import type {
  KhojiCorrection, KhojiDocument, KhojiEvidence, KhojiKind, KhojiLevels, KhojiLinkClass, KhojiStatus,
} from "./types";

export const PACKAGE_FORMAT = "learnsikhi-khoji-research";
export const ITEM_TYPES = ["record", "link", "source", "claim", "correction", "visual", "gap", "document"] as const;
export type KhojiItemType = (typeof ITEM_TYPES)[number];
/** Only these can ever be shown to visitors. Claims, corrections, image notes and gaps always stay in the research desk. */
export const PUBLISHABLE_TYPES = new Set<KhojiItemType>(["record", "link", "document"]);
export type KhojiItem = { type: KhojiItemType; id: string; status: string; data: Record<string, unknown>; text?: string };

const LISTS: Record<KhojiItemType, string> = {
  record: "records", link: "links", source: "sources", claim: "claims", correction: "corrections", visual: "visuals", gap: "gaps", document: "documents",
};
const KINDS: KhojiKind[] = ["person", "place", "site", "event", "journey", "bani", "manuscript", "idea", "tradition", "world"];
const EVIDENCE: KhojiEvidence[] = ["documented", "literary", "tradition", "disputed", "commemorative", "symbolic", "context"];
const LINK_CLASSES: KhojiLinkClass[] = [...EVIDENCE, "coincidence", "thematic"];
/** An import can never arrive approved or published: those are decisions a person makes in the research desk. */
const IMPORT_STATUS: KhojiStatus[] = ["draft", "pending", "review", "held"];
const EDITORIAL: KhojiStatus[] = ["draft", "pending", "review", "approved", "held", "published"];
const MAX_ITEMS = 3000, MAX_TEXT = 900_000, MAX_FIELD = 12_000;

const isId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(v);
const isObject = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
export const isHttpUrl = (v: unknown): v is string => {
  if (typeof v !== "string") return false;
  try { return ["https:", "http:"].includes(new URL(v).protocol); } catch { return false; }
};

const FIELDS: Record<KhojiItemType, string[]> = {
  record: ["id", "kind", "title", "titlePa", "aka", "period", "yearStart", "yearEnd", "dateNote", "region", "summary", "evidence", "lat", "lon", "coordNote", "modern", "relation", "sourceIds", "note", "why", "docId", "sameAs", "blockers", "ang", "zone", "docRole"],
  link: ["id", "from", "to", "label", "cls", "cite", "note"],
  source: ["id", "title", "creator", "locator", "url", "establishes", "limits", "inspection", "docId"],
  claim: ["id", "docId", "claim", "basis", "classification", "assessment"],
  correction: ["id", "docId", "where", "original", "severity", "finding", "correction", "check", "applied"],
  visual: ["id", "docId", "title", "rights", "subject", "creator", "page", "licence", "notes", "credit"],
  gap: ["id", "kind", "title", "detail"],
  document: ["id", "title", "batch", "file", "bytes", "sha256", "words", "corrected"],
};
const STRING_LISTS = new Set(["aka", "relation", "sourceIds", "blockers"]);
const NUMBERS = new Set(["yearStart", "yearEnd", "lat", "lon", "bytes", "words", "ang"]);

export type PackageCheck = { ok: true; items: KhojiItem[]; counts: Record<string, number> } | { ok: false; errors: string[] };

export function checkResearchPackage(input: unknown): PackageCheck {
  const errors: string[] = [];
  const fail = (m: string) => { if (errors.length < 20) errors.push(m); };
  if (!isObject(input) || input.format !== PACKAGE_FORMAT || input.version !== 1) return { ok: false, errors: ["This is not a Khoji research package."] };
  const items: KhojiItem[] = [], counts: Record<string, number> = {}, ids = new Map<KhojiItemType, Set<string>>();
  for (const type of ITEM_TYPES) {
    const list = input[LISTS[type]];
    if (!Array.isArray(list)) { fail(`“${LISTS[type]}” is missing.`); continue; }
    const seen = new Set<string>();
    ids.set(type, seen);
    counts[type] = list.length;
    for (const raw of list) {
      if (!isObject(raw) || !isId(raw.id)) { fail(`A ${type} has no valid id.`); continue; }
      const at = `${type} ${raw.id}`;
      if (seen.has(raw.id)) { fail(`${at} appears twice.`); continue; }
      seen.add(raw.id);
      const data: Record<string, unknown> = {};
      for (const key of FIELDS[type]) {
        const v = raw[key];
        if (v === undefined || v === null || v === "") continue;
        if (STRING_LISTS.has(key)) {
          if (!Array.isArray(v) || v.length > 60 || v.some((x) => typeof x !== "string" || x.length > 300)) { fail(`${at}: “${key}” must be a list of words.`); continue; }
        } else if (NUMBERS.has(key)) {
          if (typeof v !== "number" || !Number.isFinite(v)) { fail(`${at}: “${key}” must be a number.`); continue; }
        } else if (typeof v === "boolean" ? !["applied", "corrected"].includes(key) : typeof v !== "string" || v.length > MAX_FIELD) { fail(`${at}: “${key}” is not valid text.`); continue; }
        data[key] = v;
      }
      if (type === "record") {
        if (!KINDS.includes(raw.kind as KhojiKind)) fail(`${at}: unknown kind.`);
        if (!EVIDENCE.includes(raw.evidence as KhojiEvidence)) fail(`${at}: unknown evidence label.`);
        if (!raw.title || !raw.summary) fail(`${at}: a title and a summary are required.`);
        const lat = raw.lat ?? null, lon = raw.lon ?? null;
        if ((lat === null) !== (lon === null) || (typeof lat === "number" && Math.abs(lat) > 90) || (typeof lon === "number" && Math.abs(lon) > 180)) fail(`${at}: the map position is not valid.`);
        if (raw.evidence === "symbolic" && lat !== null) fail(`${at}: a symbolic place cannot have a map position.`);
      }
      if (type === "link" && !LINK_CLASSES.includes(raw.cls as KhojiLinkClass)) fail(`${at}: unknown link type.`);
      if (type === "correction" && !["critical", "high", "medium", "low"].includes(String(raw.severity))) fail(`${at}: unknown severity.`);
      for (const key of ["url", "page"]) if (data[key] !== undefined && !isHttpUrl(data[key])) fail(`${at}: “${key}” is not a web address.`);
      let status = "reference";
      if (type === "record" || type === "link" || type === "visual" || type === "document") {
        status = String(raw.status);
        if (!IMPORT_STATUS.includes(status as KhojiStatus)) fail(`${at}: an import cannot set the status “${status}”.`);
      } else if (type === "correction" || type === "gap") status = "open";
      const item: KhojiItem = { type, id: raw.id, status, data };
      if (type === "document" && raw.markdown != null) {
        if (typeof raw.markdown !== "string" || new TextEncoder().encode(raw.markdown).length > MAX_TEXT) fail(`${at}: the text is too long.`);
        else item.text = raw.markdown;
      }
      items.push(item);
    }
  }
  if (items.length > MAX_ITEMS) fail(`The package holds more than ${MAX_ITEMS} entries.`);
  const records = ids.get("record"), corrections = ids.get("correction"), sources = ids.get("source"), documents = ids.get("document");
  for (const { type, id, data } of items) {
    if (type === "link" && records && !(records.has(String(data.from)) && records.has(String(data.to)))) fail(`link ${id} points to a missing record.`);
    if (type === "record") {
      for (const s of (data.sourceIds as string[] | undefined) ?? []) if (!sources?.has(s)) fail(`record ${id} names a missing source (${s}).`);
      for (const c of (data.blockers as string[] | undefined) ?? []) if (!corrections?.has(c)) fail(`record ${id} names a missing correction (${c}).`);
      if (data.docId && !documents?.has(String(data.docId))) fail(`record ${id} names a missing document.`);
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true, items, counts };
}

export type PublishContext = {
  corrections: Pick<KhojiCorrection, "id" | "docId" | "severity" | "status">[];
  sources: { id: string; docId?: string | null }[];
  /** Status of every record, so a link is never shown to a visitor with one hidden end. */
  recordStatus: Map<string, string>;
};

/** Why an entry cannot move to a status, or null when it can. The server applies this to every change. */
export function statusProblem(item: Pick<KhojiItem, "type" | "id" | "status" | "data"> & { hasLevels?: boolean }, next: string, ctx: PublishContext): string | null {
  if (item.type === "correction" || item.type === "gap") return ["open", "resolved"].includes(next) ? null : "Choose open or resolved.";
  if (!["record", "link", "visual", "document"].includes(item.type) || !EDITORIAL.includes(next as KhojiStatus)) return "This entry has no publishing status.";
  if (next !== "approved" && next !== "published") return null;
  if (item.type === "record") {
    const open = ((item.data.blockers as string[] | undefined) ?? []).filter((id) => ctx.corrections.find((c) => c.id === id)?.status !== "resolved");
    if (open.length) return `Resolve ${open.join(", ")} first.`;
    const own = (item.data.sourceIds as string[] | undefined) ?? [];
    if (!own.length && !ctx.sources.some((s) => s.docId && s.docId === item.data.docId)) return "It has no source.";
  }
  if (item.type === "document") {
    const open = ctx.corrections.filter((c) => c.docId === item.id && c.status !== "resolved" && (c.severity === "critical" || c.severity === "high"));
    if (open.length) return `Resolve ${open.map((c) => c.id).join(", ")} first.`;
    if (!item.hasLevels) return "It has no reading levels, so it stays in the research desk.";
  }
  if (next === "published") {
    if (!PUBLISHABLE_TYPES.has(item.type)) return "This stays in the research desk.";
    if (item.status !== "approved" && item.status !== "published") return "Approve it before publishing.";
    if (item.type === "link" && ["from", "to"].some((k) => ctx.recordStatus.get(String(item.data[k])) !== "published")) return "Publish both of its records first.";
  }
  return null;
}

/**
 * The five reading levels in a location file. Anything outside them (registers, audit notes, archive details) is left
 * out, so it can never reach a visitor even when the file is published.
 */
export function extractLevels(markdown: string): KhojiLevels {
  const levels: KhojiLevels = {};
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let current: 1 | 2 | 3 | 4 | 5 | null = null, depth = 0, buffer: string[] = [];
  const close = () => {
    if (current) { const text = buffer.join("\n").replace(/\n\s*-{3,}\s*$/g, "").trim(); if (text && !levels[current]) levels[current] = text; }
    current = null; buffer = [];
  };
  for (const line of lines) {
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      const found = /\bLEVEL\s+([1-5])\b/i.exec(heading[2]);
      if (found) { close(); current = Number(found[1]) as 1 | 2 | 3 | 4 | 5; depth = heading[1].length; continue; }
      if (current && heading[1].length <= depth) close();
    }
    if (current) buffer.push(line);
  }
  close();
  return levels;
}

/** A visitor's copy of a level drops the internal reference codes and the register tables. */
export function publicLevels(levels: KhojiLevels): KhojiLevels {
  const out: KhojiLevels = {};
  for (const key of [1, 2, 3, 5] as const) {
    const text = levels[key];
    if (text) out[key] = text.replace(/\s*[[(]?`?(?:H\d{2}[A-Z]-[A-Z]\d{3}|[A-Z]+-S\d{3})`?(?:\s*,\s*`?(?:H\d{2}[A-Z]-[A-Z]\d{3}|[A-Z]+-S\d{3})`?)*[\])]?/g, "").trim();
  }
  return out;
}
export type { KhojiDocument };
