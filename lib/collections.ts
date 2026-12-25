/**
 * The site's collections: lists of entries, such as the timeline, that the Founder edits as records instead of page by
 * page. The entries that ship with the site stay in the code as they are. Edits, additions, hiding, archiving and
 * order are kept beside them, in the same draft, publish and history as every other page edit.
 * Shared by the server, which checks everything saved, and the browser.
 */
import { DEFAULT_CATEGORIES } from "@/lib/founder/article-types";
import { HERITAGE_EXHIBIT_CATEGORIES } from "@/lib/exhibit-categories";
import { HISTORICAL_PERIODS } from "@/lib/history-periods";
import { isLocalPicture } from "@/lib/local-picture";

export type RecordValue = string | number | string[] | Record<string, string>[];
export type CmsRecord = { values?: Record<string, RecordValue>; hidden?: boolean; archived?: boolean; added?: boolean; order?: string[]; updatedAt?: string; updatedBy?: string };
export type CmsRecords = Record<string, CmsRecord>;
type Column = { key: string; label: string; options?: [string, string][] };
export type CollectionField = { key: string; label: string; kind: "line" | "text" | "lines" | "paragraphs" | "number" | "choice" | "image" | "link" | "pairs"; required?: boolean; help?: string; options?: [string, string][]; columns?: Column[] };
export type Collection = { id: string; label: string; one: string; page: string; title: string; fields: CollectionField[]; canAdd: boolean; /** Entries follow this field instead of an order set by hand. */ sortBy?: string; /** The field shown beside the title in lists. */ detail?: string; note?: string; blank?: Record<string, unknown> };

const PERIODS = HISTORICAL_PERIODS.filter((p) => p.id !== "all").map((p): [string, string] => [p.id, p.label]);
const line = (key: string, label: string, more: Partial<CollectionField> = {}): CollectionField => ({ key, label, kind: "line", ...more });
const text = (key: string, label: string, more: Partial<CollectionField> = {}): CollectionField => ({ key, label, kind: "text", ...more });
const GURBANI = "Gurbani shown with an entry is not edited here. It stays exactly as it is.";

export const COLLECTIONS: Collection[] = [
  { id: "timeline", label: "History timeline", one: "event", page: "/history", title: "title", canAdd: true, sortBy: "yearSort", detail: "dateLabel", note: "Events are placed by year. Changes also appear in Khoji and in search.", blank: { personalities: [], connectedManuscripts: [], references: [], region: "", place: "" },
    fields: [line("title", "Title", { required: true }), line("dateLabel", "Date shown", { required: true }), { key: "yearSort", label: "Year, for its place in the timeline", kind: "number", required: true }, { key: "period", label: "Period", kind: "choice", options: PERIODS, required: true }, text("summary", "What happened", { required: true }), line("place", "Place"), line("region", "Region"),
      { key: "personalities", label: "People", kind: "lines", help: "One name on each line." }, text("disputedNote", "What is uncertain, or how accounts differ"),
      { key: "references", label: "Sources", kind: "pairs", columns: [{ key: "citation", label: "Source" }, { key: "kind", label: "Kind", options: [["primary", "Primary"], ["secondary", "Secondary"]] }] }, { key: "connectedManuscripts", label: "Links", kind: "pairs", columns: [{ key: "title", label: "Words" }, { key: "href", label: "Address" }] }] },
  { id: "places", label: "Heritage places", one: "place", page: "/history?view=atlas", title: "nameEn", canAdd: true, detail: "modernRegion", note: "Shown on the heritage atlas and in Khoji.", blank: { namePa: "", categories: [], keyFigures: [], linkedManuscripts: [], citations: [], coordinatesPrecision: "approximate_region", modernRegion: "", yearLabel: "" },
    fields: [line("nameEn", "Name", { required: true }), line("modernRegion", "Present-day region"), line("yearLabel", "Date shown"), { key: "period", label: "Period", kind: "choice", options: PERIODS, required: true }, text("summary", "About this place", { required: true }), { key: "keyFigures", label: "People", kind: "lines", help: "One name on each line." }, text("disputedNote", "What is uncertain, or how accounts differ"),
      { key: "lat", label: "Latitude", kind: "number", required: true }, { key: "lon", label: "Longitude", kind: "number", required: true }, { key: "coordinatesPrecision", label: "Position", kind: "choice", options: [["exact_site", "The present-day site"], ["approximate_region", "Approximate area"]] },
      { key: "citations", label: "Sources", kind: "pairs", columns: [{ key: "title", label: "Title" }, { key: "author", label: "Author" }, { key: "classification", label: "Kind", options: [["primary", "Primary"], ["secondary", "Secondary"]] }] }] },
  { id: "sources", label: "Source guide", one: "source", page: "/sources", title: "title", canAdd: true, detail: "category", note: GURBANI, blank: { gurmukhi: "", detailedNotes: [], keywords: [] },
    fields: [line("title", "Title", { required: true }), { key: "category", label: "Kind", kind: "choice", required: true, options: ["Primary Scripture", "Canonical Exegesis", "Historical Text", "Code of Conduct", "Independent Scholarship"].map((x): [string, string] => [x, x]) }, line("reference", "Reference"), line("period", "Date"), text("excerpt", "In brief", { required: true }), { key: "detailedNotes", label: "More about it", kind: "paragraphs", help: "Leave an empty line between paragraphs." }, { key: "keywords", label: "Search words", kind: "lines", help: "One on each line." }] },
  { id: "archives", label: "Other archives", one: "archive", page: "/sources", title: "name", canAdd: true, detail: "tag", blank: { numeral: "", tag: "", links: [] },
    fields: [line("name", "Name", { required: true }), line("tag", "Subject"), text("description", "What it holds", { required: true }), { key: "links", label: "Links", kind: "pairs", columns: [{ key: "label", label: "Words" }, { key: "url", label: "Address" }] }] },
  { id: "women", label: "Women of Sikh history", one: "profile", page: "/matriarchs", title: "name", canAdd: true, detail: "roleTitle", note: GURBANI, blank: { numeral: "", gurmukhiName: "", keyQuoteOrEmblem: "", region: "", historiographicalNote: "", primaryCitation: "" },
    fields: [line("name", "Name", { required: true }), line("gurmukhiName", "Name in Gurmukhi"), line("roleTitle", "Known for", { required: true }), line("era", "Dates"), line("region", "Place"), { key: "category", label: "Group", kind: "choice", required: true, options: ["Spiritual Pioneers", "Battlefield Commanders", "Scholars & Diplomats", "Martyrs of 1700s & 1984"].map((x): [string, string] => [x, x]) }, text("shortSummary", "In brief", { required: true }), text("fullBiography", "Life", { required: true }), text("historiographicalNote", "How her story has been told"), text("primaryCitation", "Sources")] },
  { id: "exhibitions", label: "Exhibitions", one: "exhibit", page: "/exhibitions", title: "item.title", canAdd: true, detail: "category", note: `${GURBANI} Add only pictures you may use, and name their licence.`, blank: { item: { kind: "manuscript", folder: "Exhibitions", summary: "", tags: [], citations: [], ocr_status: "none", source_classification: "secondary", gurmukhi_text: "", translation: "", transcription_note: "" } },
    fields: [line("item.title", "Title", { required: true }), { key: "category", label: "Group", kind: "choice", required: true, options: HERITAGE_EXHIBIT_CATEGORIES.filter((c) => c.id !== "all").map((c): [string, string] => [c.id, c.label]) }, line("dateLabel", "Date"), line("provenancePlace", "Place"), text("item.summary", "About it", { required: true }), { key: "item.image_url", label: "Picture", kind: "image" }, line("item.source_attribution", "Credit", { help: "Who made or holds it." }), line("item.copyright_status", "Licence"), { key: "item.source_url", label: "Where it comes from", kind: "link" }] },
  { id: "khoji", label: "Khoji entries", one: "entry", page: "/khoji", title: "title", canAdd: false, detail: "period", note: "Entries come from the timeline, the places and published research. New ones are added there.",
    fields: [line("title", "Title", { required: true }), text("summary", "Summary", { required: true }), line("period", "Date"), line("region", "Region"), text("note", "What is uncertain, or how accounts differ")] },
  { id: "links", label: "Section links", one: "link", page: "/explore", title: "label", canAdd: true, detail: "group", note: "The row of links under the main menu, also listed on Explore. Hiding a link does not remove its page.", blank: { blurb: "" },
    fields: [line("label", "Words", { required: true }), line("labelPa", "Words in Punjabi"), { key: "href", label: "Where it leads", kind: "link", required: true, help: "A page such as /history, or a full address starting with https://." }, { key: "group", label: "Shown under", kind: "choice", required: true, options: [["research", "Research"], ["learn", "Education"], ["publications", "Publishing"], ["sangat", "Collaboration"]] }, line("blurb", "In a few words, for Explore")] },
  { id: "topics", label: "Article categories", one: "category", page: "/articles", title: "label", canAdd: true, note: "Offered when someone writes an article. Renaming one does not change articles already published.", fields: [line("label", "Name", { required: true })] },
];
export const collectionOf = (id: string): Collection | undefined => COLLECTIONS.find((c) => c.id === id);
export const TOPIC_DEFAULTS = DEFAULT_CATEGORIES.map((label) => ({ id: label.toLowerCase().replace(/[^a-z0-9]+/g, "-"), label }));

export const recordKey = (collection: string, id: string) => `${collection}:${id}`;
const ORDER = "@order", KEY = /^([a-z]{3,20}):(@order|[A-Za-z0-9][A-Za-z0-9_-]{0,79})$/, MAX_RECORDS = 1500;
const read = (o: unknown, path: string): unknown => path.split(".").reduce<unknown>((v, k) => (v as Record<string, unknown> | undefined)?.[k], o);
const write = (o: Record<string, unknown>, path: string, value: unknown) => { const keys = path.split("."), last = keys.pop()!; let at = o; for (const k of keys) { at[k] = { ...((at[k] as object) ?? {}) }; at = at[k] as Record<string, unknown>; } at[last] = value; };
const clean = (v: unknown, max: number, lines = false) => { const s = typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, max) : ""; return lines ? s.replace(/\r\n?/g, "\n") : s.replace(/\s+/g, " "); };
const address = (v: unknown) => { const s = clean(v, 1000); return /^https:\/\/[^\s"'<>\\]+$/i.test(s) || /^\/(?!\/)[^\s"'<>\\]*$/.test(s) ? s : ""; };

/** One field, cleaned. Returns undefined when what was sent does not fit the field, so nothing odd is ever stored. */
export function cleanValue(field: CollectionField, raw: unknown): RecordValue | undefined {
  switch (field.kind) {
    case "line": return typeof raw === "string" ? clean(raw, 300) : undefined;
    case "text": return typeof raw === "string" ? clean(raw, 8000, true) : undefined;
    case "number": { const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() ? Number(raw) : NaN; return Number.isFinite(n) && Math.abs(n) < 1e6 ? n : undefined; }
    case "choice": return field.options?.some(([k]) => k === raw) ? (raw as string) : undefined;
    case "link": case "image": return raw === "" ? "" : field.kind === "image" && isLocalPicture(raw) ? (raw as string) : address(raw) || undefined;
    case "lines": case "paragraphs": return Array.isArray(raw) ? raw.map((x) => clean(x, field.kind === "lines" ? 200 : 4000, field.kind === "paragraphs")).filter(Boolean).slice(0, 60) : undefined;
    case "pairs": return Array.isArray(raw) ? raw.slice(0, 40).map((row) => Object.fromEntries((field.columns ?? []).map((c) => { const v = (row as Record<string, unknown> | null)?.[c.key]; return [c.key, c.options ? (c.options.some(([k]) => k === v) ? (v as string) : c.options[0][0]) : /^(?:href|url)$/.test(c.key) ? address(v) : clean(v, 500)]; }))).filter((row) => field.columns?.some((c) => !c.options && row[c.key])) : undefined;
  }
}
/** Keeps only known collections, known fields and safe values. */
export function sanitizeRecords(raw: unknown, actor?: string): CmsRecords {
  const out: CmsRecords = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const found = KEY.exec(key), collection = found && collectionOf(found[1]);
    if (!collection || !value || typeof value !== "object" || Object.keys(out).length >= MAX_RECORDS) continue;
    const v = value as Record<string, unknown>, stamp = { ...(typeof v.updatedAt === "string" ? { updatedAt: v.updatedAt.slice(0, 40) } : {}), ...(actor || typeof v.updatedBy === "string" ? { updatedBy: actor ?? (v.updatedBy as string).slice(0, 200) } : {}) };
    if (found[2] === ORDER) { if (Array.isArray(v.order)) out[key] = { order: [...new Set(v.order.filter((x): x is string => typeof x === "string" && x.length <= 80))].slice(0, MAX_RECORDS), ...stamp }; continue; }
    const values: Record<string, RecordValue> = {};
    for (const field of collection.fields) { const given = (v.values as Record<string, unknown> | undefined)?.[field.key]; if (given === undefined) continue; const ok = cleanValue(field, given); if (ok !== undefined) values[field.key] = ok; }
    const record: CmsRecord = { ...(Object.keys(values).length ? { values } : {}), ...(v.hidden === true ? { hidden: true } : {}), ...(v.archived === true ? { archived: true } : {}), ...(v.added === true && collection.canAdd ? { added: true } : {}) };
    if (Object.keys(record).length) out[key] = { ...record, ...stamp };
  }
  return out;
}
/** What visitors may receive: nothing of a hidden or archived entry except that it is not shown. */
export const publicRecords = (records: CmsRecords): CmsRecords => Object.fromEntries(Object.entries(records).flatMap(([key, r]): [string, CmsRecord][] => (r.hidden || r.archived ? (r.added ? [] : [[key, { hidden: true }]]) : [[key, r]])));

export type RecordState = "shown" | "hidden" | "archived";
export const stateOf = (r: CmsRecord | undefined): RecordState => (r?.archived ? "archived" : r?.hidden ? "hidden" : "shown");
/** The entries of a collection with the Founder's edits applied. The page editor also asks for hidden ones, and Admin for all. */
export function applyRecords<T extends { id: string }>(collectionId: string, defaults: readonly T[], records: CmsRecords | undefined, include: "shown" | "hidden" | "all" = "shown"): T[] {
  const collection = collectionOf(collectionId), prefix = `${collectionId}:`;
  if (!collection || !records || !Object.keys(records).some((k) => k.startsWith(prefix))) return defaults as T[];
  const merge = (base: Record<string, unknown>, r: CmsRecord | undefined) => { if (!r?.values) return base; const next = { ...base }; for (const [path, value] of Object.entries(r.values)) write(next, path, value); return next; };
  const known = new Set(defaults.map((d) => d.id));
  const list = defaults.map((d) => merge(d as Record<string, unknown>, records[prefix + d.id]) as unknown as T);
  for (const [key, r] of Object.entries(records)) {
    const id = key.slice(prefix.length);
    if (!key.startsWith(prefix) || id === ORDER || !r.added || known.has(id)) continue;
    const made = merge({ ...structuredClone(collection.blank ?? {}), id }, r) as Record<string, unknown>;
    if (made.item && typeof made.item === "object") (made.item as Record<string, unknown>).id = id;
    // An unfinished entry is shown only in the editor.
    if (include !== "shown" || collection.fields.every((f) => { const v = read(made, f.key); return !f.required || (v !== undefined && v !== ""); })) list.push(made as unknown as T);
  }
  const shown = include === "all" ? list : list.filter((x) => { const s = stateOf(records[prefix + x.id]); return s === "shown" || (include === "hidden" && s === "hidden"); });
  if (collection.sortBy) return [...shown].sort((a, b) => Number(read(a, collection.sortBy!) ?? 0) - Number(read(b, collection.sortBy!) ?? 0));
  const order = records[prefix + ORDER]?.order;
  if (!order?.length) return shown;
  const place = new Map(order.map((id, i) => [id, i])), first = new Map(shown.map((x, i) => [x.id, i]));
  return [...shown].sort((a, b) => (place.get(a.id) ?? 1e6 + first.get(a.id)!) - (place.get(b.id) ?? 1e6 + first.get(b.id)!));
}
/** Puts some entries in a new order among themselves. Every other entry keeps its place. */
export const reorder = (all: string[], moved: string[]): string[] => { const those = new Set(moved.filter((id) => all.includes(id))), next = [...those]; return all.map((id) => (those.has(id) ? next.shift()! : id)); };
export const fieldValue = (entry: unknown, field: CollectionField): RecordValue => { const v = read(entry, field.key); return v === undefined || v === null ? (field.kind === "lines" || field.kind === "paragraphs" || field.kind === "pairs" ? [] : "") : (v as RecordValue); };
export const titleOf = (collection: Collection, entry: unknown): string => String(read(entry, collection.title) || `Untitled ${collection.one}`);
export const detailOf = (collection: Collection, entry: unknown): string => { const v = collection.detail ? String(read(entry, collection.detail) ?? "") : "", field = collection.fields.find((f) => f.key === collection.detail); return field?.options?.find(([k]) => k === v)?.[1] ?? v; };
export const missingFields = (collection: Collection, entry: unknown): string[] => collection.fields.filter((f) => f.required && (fieldValue(entry, f) === "" || fieldValue(entry, f) === undefined)).map((f) => f.label);
