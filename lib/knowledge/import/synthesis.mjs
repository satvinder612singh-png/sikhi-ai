/**
 * Reads whole graphs, the master chronology, the consolidated correction list and the staging copies, ready for an
 * additive merge (`lib/knowledge/additive-merge.ts`).
 *
 * - The private `raw/Integration/synthesis_map.json` says which incoming record is which held record. A record in neither
 *   of its lists stops the import, so nothing is matched or added by a guess.
 * - Patches from the import manifest change the incoming copy only. The dataset files and the held records stay as they are.
 * - Staging copies are kept beside their chapters. They never replace one, and nothing in them counts as approved.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { evidenceFromScale, hasGurmukhi } from "./registers.mjs";

const readJson = (file) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null);
const REVIEW = { verificationStatus: "unreviewed", editorialApproval: "draft" };
const slugOf = (name) => name.replace(/\.md$/i, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const REGION = { life: "punjab-south-asia", punjab: "punjab-south-asia", "south-asia": "punjab-south-asia", "central-asia": "middle-east-central-asia", "middle-east": "middle-east-central-asia", europe: "europe", "east-asia": "east-southeast-asia", africa: "africa", americas: "americas" };
export const CHRONOLOGY_SLUG = "batch-06a-parallel-world-history-and-chronology", GRAPH_SLUG = "batch-06b-master-knowledge-graph-and-atlas";

/** A plain CSV with a heading row; quoted cells may hold commas, line breaks and doubled quotes. */
export function readCsvRows(text) {
  const rows = [[]];
  let cell = "", quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; } else if (ch === '"') quoted = false; else cell += ch; }
    else if (ch === '"') quoted = true;
    else if (ch === ",") { rows.at(-1).push(cell); cell = ""; }
    else if (ch === "\n") { rows.at(-1).push(cell.replace(/\r$/, "")); cell = ""; rows.push([]); }
    else cell += ch;
  }
  if (cell || rows.at(-1).length) rows.at(-1).push(cell.replace(/\r$/, ""));
  const [head, ...body] = rows.filter((r) => r.length > 1);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.replace(/^\uFEFF/, ""), r[i] ?? ""])));
}

/** The first and last year a written date names, such as “c. 1451–1489” or “1520s”. Nothing is worked out beyond the digits. */
function yearsIn(label) {
  const years = [...String(label ?? "").matchAll(/(?<!\d)(1[0-9]{3})(?!\d)/g)].map((m) => Number(m[1]));
  return years.length ? { start: Math.min(...years), end: Math.max(...years) } : { start: null, end: null };
}

const place = (lists, set, ref, title) => {
  const held = lists.match[ref], fresh = lists.new[ref];
  if (!held && !fresh) throw new Error(`${set}: “${title}” (${ref}) is not in the matching table. Say which held record it is, or that it is new.`);
  return { held: held ?? null, fresh: fresh ?? null };
};

// ---------------------------------------------------------------------------------------------------------------------
// The 242-record snapshot
// ---------------------------------------------------------------------------------------------------------------------
const CLS = {
  documented: { evidence: "later_historical_evidence" }, tradition: { evidence: "traditional_account" }, disputed: { evidence: "disputed" }, literary: { evidence: "traditional_account" }, context: { evidence: "scholarly_interpretation" },
  coincidence: { evidence: "unverified", relation: "contemporary-with", parallelClass: "E" }, thematic: { evidence: "scholarly_interpretation", relation: "related-idea", parallelClass: "D" }, symbolic: { evidence: "scholarly_interpretation" }, commemorative: { evidence: "traditional_account", relation: "commemorated-by" },
};
const RECORD_EVIDENCE = { documented: "later_historical_evidence", tradition: "traditional_account", disputed: "disputed", literary: "traditional_account" };

function snapshotSet(data, lists) {
  const kind = new Map(data.records.map((r) => [r.id, r.kind])), slug = (docId) => lists.documents[docId] ?? null;
  const nodes = data.records.map((r) => {
    const { held, fresh } = place(lists, "Snapshot", r.id, r.title), docs = [slug(r.docId)].filter(Boolean);
    const coordinates = typeof r.lat === "number" && typeof r.lon === "number" ? { lat: r.lat, lon: r.lon, precision: "approximate_region", modernName: r.modern ?? null, uncertaintyNote: `${r.coordNote ? `${r.coordNote} ` : ""}The marker shows the place, not proof of a visit.` } : null;
    return {
      ref: r.id, title: r.title, recordId: held ?? fresh.id, isNew: !held, coordinates, documentSlugs: docs,
      entity: held ? null : {
        id: fresh.id, kind: fresh.kind, label: fresh.label ?? r.title, labelPa: r.titlePa ?? null, aliases: r.aka ?? [], summary: r.summary ?? "", eraOrDate: r.period || null, startYear: r.yearStart ?? null, endYear: r.yearEnd ?? null, modernSiteName: r.modern ?? null, coordinates,
        evidenceClassification: fresh.tags?.includes("journey-claim") ? "disputed" : RECORD_EVIDENCE[r.evidence] ?? "unverified", ...REVIEW, sourceIds: [], documentSlugs: docs, href: docs[0] ? `/khoji-preview/research/${docs[0]}` : null, sectionLabel: "Khoji record (Draft)", tags: [...(fresh.tags ?? []), ...(kind.get(r.id) === "world" ? ["world"] : [])],
      },
      lanes: fresh?.lanes ?? null,
    };
  });
  const placeKinds = new Set(["place", "site"]);
  const edges = data.links.map((l) => {
    const c = CLS[l.cls] ?? { evidence: "unverified" }, a = kind.get(l.from), b = kind.get(l.to);
    // A person tied to a place only by tradition is shown as a tradition, never as a visit that is known to have happened.
    const byTradition = ["tradition", "disputed", "literary"].includes(l.cls) && ((a === "person" && placeKinds.has(b)) || (b === "person" && placeKinds.has(a)));
    return { ref: l.id, from: l.from, to: l.to, relation: c.relation ?? (byTradition ? "visited-tradition" : a === "idea" && b === "idea" ? "related-idea" : "associated-with"), label: l.label || "linked in the Khoji records", evidence: c.evidence, researchType: l.cls, sourceRef: l.cite ?? null, parallelClass: c.parallelClass ?? null };
  });
  return { id: "snapshot-242", label: "Khoji records snapshot (learnsikhi-research-files.json)", file: "learnsikhi-research-files.json", nodes, edges, patches: [] };
}

// ---------------------------------------------------------------------------------------------------------------------
// The Batch 06B graph, with its atlas
// ---------------------------------------------------------------------------------------------------------------------
const KG_RELATION = {
  "born-at": "born-at", "lived-at": "lived-at", "succeeded-by": "succeeded-by", discusses: "taught-about", challenges: "taught-about", "developed-into": "related-idea", "contemporary-with": "contemporary-with", "documented-by": "documented-in",
  "interpreted-by": "related-idea", "disputed-by": "related-idea", "commemorated-at": "commemorated-by",
};
const levelEvidence = (level, cls) => (level === "janamsakhi_tradition" ? "traditional_account" : level === "scholarly_interpretation" ? "scholarly_interpretation" : level === "documented_fact" ? (/^E1/.test(cls) ? "contemporary_evidence" : "later_historical_evidence") : evidenceFromScale(cls));

/** Applies the manifest’s own patches to a copy of the incoming graph. A patch that finds nothing to change stops the import. */
export function patchGraph(graph, manifest) {
  const g = structuredClone(graph), log = [], node = (id) => { const n = g.nodes.find((x) => x.id === id); if (!n) throw new Error(`Manifest patch: ${id} is not in the graph.`); return n; };
  for (const p of manifest?.deterministic_ingestion_patches_for_antigravity?.knowledge_graph_patches ?? []) {
    if (p.replace_substring) {
      const n = node(p.target_node), before = n[p.field];
      if (!before?.includes(p.replace_substring)) throw new Error(`Manifest patch ${p.patch_id}: the words to replace are not there.`);
      n[p.field] = before.replace(p.replace_substring, p.with_substring); log.push({ patchId: p.patch_id, ref: p.target_node, field: p.field, before, after: n[p.field] });
    } else if (p.new_value) {
      const n = node(p.target_node), before = n[p.field];
      if (before?.lat !== p.old_value.lat || before?.lng !== p.old_value.lng) throw new Error(`Manifest patch ${p.patch_id}: the old value is not what the manifest expects.`);
      n[p.field] = p.new_value; log.push({ patchId: p.patch_id, ref: p.target_node, field: p.field, before, after: p.new_value });
    } else if (p.updates) {
      for (const u of p.updates) {
        const x = u.node_id ? node(u.node_id) : g.edges.find((e) => e.sourceId === u.sourceId && e.targetId === u.targetId && e.relationType === u.relationType);
        if (!x) throw new Error(`Manifest patch ${p.patch_id}: ${u.sourceId} to ${u.targetId} is not in the graph.`);
        log.push({ patchId: p.patch_id, ref: u.node_id ?? `${u.sourceId}→${u.targetId}`, field: "evidenceLevel", before: x.evidenceLevel, after: u.evidenceLevel }); x.evidenceLevel = u.evidenceLevel;
      }
    } else log.push({ patchId: p.patch_id, ref: p.target_node, field: p.field, before: null, after: null, note: p.note });
  }
  return { graph: g, log };
}

function graphSet(graph, atlas, manifest, lists) {
  const { graph: g, log } = patchGraph(graph, manifest), at = new Map((atlas?.locations ?? []).map((l) => [l.id, l])), type = new Map(g.nodes.map((n) => [n.id, n.type]));
  const nodes = g.nodes.map((n) => {
    const { held, fresh } = place(lists, "Batch 06B graph", n.id, n.title_en), l = at.get(n.id), y = yearsIn(n.dateLabel);
    const coordinates = n.coordinates ? { lat: n.coordinates.lat, lon: n.coordinates.lng, precision: "approximate_region", modernName: l?.modern_name ?? null, uncertaintyNote: ["One marker for the whole town or region, not a shrine and not proof of a visit.", l?.tooltip_guardrail].filter(Boolean).join(" ") } : null;
    const evidence = levelEvidence(n.evidenceLevel, n.evidenceClass);
    return {
      ref: n.id, title: n.title_en, recordId: held ?? fresh.id, isNew: !held, coordinates, documentSlugs: [GRAPH_SLUG], evidence, researchClass: n.evidenceClass, dateLabel: n.dateLabel ?? null, summary: n.summary_en ?? null, routeStyle: l?.route_style ?? null, guardrail: l?.tooltip_guardrail ?? null,
      entity: held ? null : { id: fresh.id, kind: fresh.kind, label: fresh.label ?? n.title_en, labelPa: n.title_pa || null, aliases: Array.from(new Set([...(n.alternativeNames ?? []), ...(fresh.label && fresh.label !== n.title_en ? [n.title_en] : [])])), summary: n.summary_en ?? "", eraOrDate: n.dateLabel ?? null, startYear: y.start, endYear: y.end, modernSiteName: l?.modern_name ?? null, coordinates, evidenceClassification: evidence, ...REVIEW, sourceIds: [], documentSlugs: [GRAPH_SLUG], href: `/khoji-preview/research/${GRAPH_SLUG}`, sectionLabel: "Master graph (Draft)", tags: fresh.tags ?? [] },
      lanes: null,
    };
  });
  const edges = g.edges.map((e, i) => {
    const toPlace = type.get(e.targetId) === "place", isVisit = e.sourceId === "person-guru-nanak" && toPlace && /^(travelled-to|traditionally-associated-with)$/.test(e.relationType);
    const cls = e.label.match(/\bClass ([A-F])(?:\/([A-F]))?/)?.[1] ?? null;
    return { ref: `${String(i + 1).padStart(3, "0")}:${e.sourceId}→${e.targetId}`, from: e.sourceId, to: e.targetId, relation: isVisit ? "visited-tradition" : KG_RELATION[e.relationType] ?? "associated-with", label: e.label, evidence: levelEvidence(e.evidenceLevel, e.evidenceClass), researchType: e.relationType, sourceRef: e.sourceRef ?? null, parallelClass: cls && /[C-F]/.test(cls) ? cls : null, proposedClass: cls && /[AB]/.test(cls) ? cls : null };
  });
  return { id: "batch-06b", label: "Batch 06B unified knowledge graph, with the manifest v1.1 patches", file: "batch_06b_unified_knowledge_graph.json", nodes, edges, patches: log, shrineNotes: manifest?.deterministic_ingestion_patches_for_antigravity?.gis_atlas_patches?.find((p) => p.shrine_overrides_optional)?.shrine_overrides_optional ?? [] };
}

// ---------------------------------------------------------------------------------------------------------------------
// The Batch 06A chronology
// ---------------------------------------------------------------------------------------------------------------------
const CAUTIOUS = ["F", "E", "D", "C", "B", "A"];
function chronologySet(data, table) {
  const nodes = [], worldRows = [];
  for (const e of data.events) {
    const atoms = table[e.event_id];
    if (!atoms) throw new Error(`Batch 06A: ${e.event_id} is not in the matching table.`);
    const letters = (e.relation_class.match(/Class ([A-F](?:\/[A-F])*)/)?.[1] ?? "").split("/").filter(Boolean), several = atoms.length > 1;
    atoms.forEach((a, i) => {
      const ref = several ? `${e.event_id}${"abcd"[i]}` : e.event_id, code = ref.toLowerCase(), id = a.match ?? `${a.kind === "world" ? "world-ev-" : "event-"}${code}`;
      const dates = `As written in the research: ${e.julian_date} (Julian), ${e.proleptic_gregorian} (proleptic Gregorian).`, split = several ? `The research lists this in one row with ${atoms.length - 1} other ${atoms.length === 2 ? "event" : "events"}; the row’s dates and class cover all of them.` : null;
      const yearLabel = !several && a.start !== a.end ? `${a.start}–${a.end}` : a.start === a.end ? String(a.start) : `${a.start}–${a.end}`;
      nodes.push({
        ref, title: several ? a.title : e.title, recordId: id, isNew: !a.match, viaRow: !a.match && a.kind === "world", coordinates: null, documentSlugs: [CHRONOLOGY_SLUG], evidence: null, dateLabel: several ? yearLabel : e.julian_date, row: e.event_id, rowTitle: e.title, researchClass: e.relation_class,
        entity: a.match || a.kind === "world" ? null : { id, kind: "event", label: a.title, labelPa: null, aliases: [ref], summary: [split, dates].filter(Boolean).join(" "), eraOrDate: yearLabel, startYear: a.start, endYear: a.end, modernSiteName: null, coordinates: null, evidenceClassification: "unverified", ...REVIEW, sourceIds: [], documentSlugs: [CHRONOLOGY_SLUG], href: `/khoji-preview/research/${CHRONOLOGY_SLUG}`, sectionLabel: "Master chronology (Draft)", tags: ["event", "sikh-history"] },
        lanes: a.match ? null : a.lanes,
      });
      if (a.match || a.kind !== "world") return;
      // A row for several events gives one list of classes and does not say which is whose, so the most cautious one stands.
      const parallelClass = CAUTIOUS.find((l) => letters.includes(l)) ?? "E", proposed = letters.filter((l) => l === "A" || l === "B");
      worldRows.push({
        id: code, yearLabel, startYear: a.start, endYear: a.end, region: REGION[a.lanes[0]], domain: a.domain, title: a.title, summary: several ? `${split} ${dates}` : `${e.sikh_anchor}. ${dates}`, linkType: "chronological_coincidence", parallelClass, sourceNote: e.source_id, sourceDocumentSlug: CHRONOLOGY_SLUG, modernLocation: several ? null : e.region,
        periodWindow: e.window, keyIndividuals: [], sourceCodes: [e.source_id], kgTags: [], themeIds: [], lanes: a.lanes, coordinates: null, disputeNote: [`The research’s own class: ${e.relation_class}.`, proposed.length ? "A link of influence is for an editor to decide; none is claimed here." : ""].filter(Boolean).join(" "),
      });
    });
  }
  const edges = nodes.filter((n) => n.isNew && !n.viaRow).map((n) => ({ ref: `recorded:${n.ref}`, fromRecord: `doc-${CHRONOLOGY_SLUG}`, to: n.ref, relation: "documented-in", label: "recorded in this chronology", evidence: "unverified", researchType: "source-row", sourceRef: n.row, parallelClass: null }));
  return { set: { id: "batch-06a", label: "Batch 06A master chronology", file: "batch_06a_master_chronology_1400_1550.json", nodes, edges, patches: [{ patchId: "OPTB-004", ref: "batch-06a", field: "events", before: data.events.length, after: nodes.length, note: "Rows holding several events were split, one event to a record." }], rows: data.events.length }, worldRows };
}

/** Everything that came as a whole graph. Null when the matching table or the datasets are not there. */
export function readIncomingGraphs(rawDir) {
  const table = readJson(path.join(rawDir, "Integration/synthesis_map.json"));
  if (!table) return { sets: [], worldRows: [], timelineEntities: {}, manifest: null };
  const data = (f) => readJson(path.join(rawDir, "Batch_06/datasets", f)), signoff = path.join(rawDir, "Editorial_SignOff");
  const manifest = readJson(path.join(signoff, "F01_1_CLAUDE_ANTIGRAVITY_IMPORT_MANIFEST_v1_1.json")), snapshot = readJson(path.join(rawDir, "Snapshots/learnsikhi-research-files.json")), graph = data("batch_06b_unified_knowledge_graph.json"), chronology = data("batch_06a_master_chronology_1400_1550.json");
  const sets = [], worldRows = [];
  if (snapshot) sets.push(snapshotSet(snapshot, table.snapshot));
  if (chronology) { const c = chronologySet(chronology, table.chronology06a); sets.push(c.set); worldRows.push(...c.worldRows); }
  if (graph) sets.push(graphSet(graph, data("batch_06b_master_gis_atlas.json"), manifest, table.graph06b));
  const timelineEntities = {};
  for (const s of sets) for (const n of s.nodes) if (n.isNew && !n.viaRow && n.lanes) timelineEntities[n.recordId] = n.lanes;
  return { sets, worldRows, timelineEntities, manifest, snapshot };
}

// ---------------------------------------------------------------------------------------------------------------------
// Pictures and sources that only these files hold
// ---------------------------------------------------------------------------------------------------------------------
export function clearanceOf(ref, manifest, catalogue = null) {
  const f = manifest?.deterministic_ingestion_patches_for_antigravity?.visual_asset_copyright_filters;
  if (!f) return null;
  const blocked = f.hard_reject_do_not_ingest.find((x) => x.asset_id === ref);
  if (blocked) return { state: "blocked", note: blocked.reason };
  const fix = f.metadata_corrections_before_ingest.find((x) => x.asset_id === ref), fixNote = fix ? `Change before use: ${Object.entries(fix).filter(([k]) => k !== "asset_id").map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`).join("; ")}.` : null;
  if (f.hold_pending_clearance_class_d_and_e.includes(ref)) return { state: "held", note: ["Rights are not cleared yet.", fixNote].filter(Boolean).join(" ") };
  return /^H05G-V\d+$/.test(ref) || catalogue?.has(ref) ? { state: "eligible", note: ["The research rates it reusable with the right credit. Nobody has cleared it for the website yet.", fixNote].filter(Boolean).join(" ") } : null;
}

export function readExtraVisuals(rawDir, held, manifest, table = readJson(path.join(rawDir, "Integration/synthesis_map.json"))) {
  const catalogue = readJson(path.join(rawDir, "Batch_06/datasets/batch_06b_visual_asset_catalog.json")), snapshot = readJson(path.join(rawDir, "Snapshots/learnsikhi-research-files.json"));
  const refs = new Set(held.map((v) => v.ref)), pages = new Set(held.map((v) => v.pageUrl).filter(Boolean)), out = [];
  for (const a of table ? catalogue?.assets ?? [] : []) if (!refs.has(a.asset_id)) { refs.add(a.asset_id); pages.add(a.commons_url); out.push({ id: a.asset_id.toLowerCase(), ref: a.asset_id, title: a.subject, creator: [a.creator, a.date].filter(Boolean).join("; "), pageUrl: a.commons_url || null, dimensions: a.dimensions ?? "", licence: `${a.licence} (${a.copyright_class})`, limitation: a.caption_guardrail ?? "", classHeading: "Batch 06B picture catalogue", documentSlug: GRAPH_SLUG }); }
  for (const v of table ? snapshot?.visuals ?? [] : []) if (!refs.has(v.id) && !pages.has(v.page)) { refs.add(v.id); out.push({ id: v.id.toLowerCase(), ref: v.id, title: v.title, creator: v.creator ?? "", pageUrl: v.page || null, dimensions: "", licence: v.licence ?? "", limitation: v.notes ?? "", classHeading: "Khoji records snapshot", documentSlug: table.snapshot.documents[v.docId] ?? "" }); }
  const listed = new Set((catalogue?.assets ?? []).map((a) => a.asset_id));
  return { added: out, all: [...held, ...out].map((v) => { const c = clearanceOf(v.ref, manifest, listed); return c ? { ...v, clearance: c.state, clearanceNote: c.note } : v; }) };
}

const plain = (s) => String(s ?? "").toLowerCase().replace(/[^\p{L}\p{M}\d]+/gu, ""), address = (u) => String(u ?? "").replace(/^https?:\/\/(www\.)?|\/$/g, "");
export function readExtraSources(snapshot, held) {
  if (!snapshot) return [];
  const urls = new Set(held.flatMap((s) => [s.url, ...(s.citations ?? []).flatMap((c) => c.urls)]).filter(Boolean).map(address)), titles = held.flatMap((s) => [s.title, ...(s.citations ?? []).map((c) => c.title)]).map(plain).filter(Boolean);
  return snapshot.sources.filter((s) => (s.url ? !urls.has(address(s.url)) : !titles.some((t) => t.includes(plain(s.title).slice(0, 25))))).map((s) => ({
    id: `src-khoji-${s.id}`, title: s.title, author: s.creator || null, classification: s.url ? "secondary" : "primary", yearOrEdition: null, url: s.url || null, locator: s.locator || null, provenanceNote: ["Recorded by the research; not yet opened by an editor.", s.limits, s.inspection].filter(Boolean).join(" "), editorialApproval: "draft", citations: [],
  }));
}

// ---------------------------------------------------------------------------------------------------------------------
// The consolidated corrections: 111 items in 35 groups
// ---------------------------------------------------------------------------------------------------------------------
const PRIORITY = (s) => (/P0|CRITICAL/i.test(s) ? "P0" : /P1|HIGH/i.test(s) ? "P1" : /P2|MEDIUM/i.test(s) ? "P2" : "P3");
const group = (n) => `REC-${String(n).padStart(3, "0")}`;
/** “REC-002..REC-013” as the twelve groups it stands for. */
export function expandGroups(written) {
  const m = String(written).match(/^REC-(\d{3})\.\.REC-(\d{3})$/);
  if (!m) return String(written).match(/^REC-\d{3}$/) ? [written] : [];
  return Array.from({ length: Number(m[2]) - Number(m[1]) + 1 }, (_, i) => group(Number(m[1]) + i));
}

/**
 * Gives every correction its group, adds the items that had no record, and lists what stands behind each range.
 * `make` is the importer’s own correction maker, so a new item looks like every other one and arrives undecided.
 */
export function consolidateCorrections({ rawDir, held, documents, make }) {
  const dir = path.join(rawDir, "Editorial_SignOff"), read = (f) => (fs.existsSync(path.join(dir, f)) ? readCsvRows(fs.readFileSync(path.join(dir, f), "utf8")) : null);
  const mapping = read("F01_1_EXPLICIT_88_TO_35_CORRECTION_MAPPING.csv"), register = read("F01_1_MASTER_RECONCILED_CORRECTION_REGISTER.csv");
  if (!mapping || !register) return { corrections: held, groups: [], check: null };
  const errataFile = path.join(rawDir, "Batch_06/datasets/batch_06c_audit_errata_register.csv"), errata = new Map((fs.existsSync(errataFile) ? readCsvRows(fs.readFileSync(errataFile, "utf8")) : []).map((r) => [r.audit_id, r]));
  const row = new Map(register.map((r) => [r.reconciled_id, r])), byId = new Map(held.map((c) => [c.id, c])), manifest = readJson(path.join(dir, "F01_1_CLAUDE_ANTIGRAVITY_IMPORT_MANIFEST_v1_1.json")), problems = [], out = [];
  const waiting = new Map((manifest?.governance_gates.critical_gurbani_items_pending_human_approval ?? []).map((x) => [x.original_audit_id.split(" / ")[0], x]));
  const chapter = (written) => { const stem = String(written).match(/batch_\d\d[a-z]?(?:_\d\d[a-z]?)?_[a-z0-9_]+(?=\.md)/i)?.[0]; return stem ? documents.find((d) => d.filename === `${stem}.md`) ?? null : null; };

  for (const m of mapping) {
    const id = m.original_id, groupIds = expandGroups(m.mapped_consolidated_row), parts = held.filter((c) => c.id.startsWith(`${id}-`)), e = errata.get(id), r = row.get(groupIds[0]);
    if (!groupIds.length || groupIds.some((g) => !row.has(g))) problems.push(`${id}: the group “${m.mapped_consolidated_row}” is not in the register.`);
    let c = byId.get(id);
    if (!c) {
      const fromGroup = !e && groupIds.length === 1, confirmed = /VERIFIED_NO_FIX|VERIFIED_KEEP|VERIFIED_CROSS/.test(m.resolution_status);
      c = make({
        id, kind: confirmed ? "confirmation" : /INACCESSIBLE|AWAITING|SUPERSEDED/.test(m.resolution_status) ? "question" : /RECOMMENDED|DIRECTIVE/.test(m.resolution_status) ? "improvement" : "error", auditIds: [id], registerSlug: "batch-06c-independent-verification-audits", target: parts.length ? null : chapter(e?.document ?? m.target_document),
        section: e?.section ?? m.target_document, original: "", problem: e?.issue_summary ?? (fromGroup ? r.issue_summary : m.summary), replacement: e?.proposed_correction ?? (fromGroup ? r.resolution_and_action : ""), evidence: e?.verified_evidence ?? "", status: e?.classification ?? m.category, priority: PRIORITY(m.severity_or_priority),
      });
    }
    const gate = waiting.get(id);
    out.push({
      ...c, groupIds, consolidated: { status: m.resolution_status, humanApproved: /^true\b/i.test(m.human_approved), humanApproval: m.human_approved, stream: m.audit_stream, target: m.target_document, writtenGroup: m.mapped_consolidated_row, summary: m.summary },
      ...(parts.length ? { partIds: parts.map((p) => p.id) } : {}), ...(gate ? { awaitingHumanApproval: true, stagingFile: gate.staging_copy_uploaded_and_verified.split("/").pop() } : {}),
    });
    for (const p of parts) out.push({ ...p, partOf: id, groupIds });
  }
  const items = out.filter((c) => !c.partOf);
  for (const c of items) {
    if (c.groupIds.length < 2) continue;
    // The range is written out in full: every group in it, every item in each group, and the chapter each item is about.
    c.expansion = c.groupIds.map((g) => ({ groupId: g, items: items.filter((x) => x !== c && x.groupIds.includes(g)).map((x) => ({ id: x.id, documentSlug: x.documentSlug })) }));
    if (c.expansion.some((x) => !x.items.length)) problems.push(`${c.id}: a group in its range has no item.`);
  }
  for (const c of held) if (!out.some((x) => x.id === c.id)) { problems.push(`${c.id} is held here but is not in the list of 111.`); out.push(c); }
  const groups = register.map((r) => ({ id: r.reconciled_id, sourceIds: r.source_audit_ids, document: r.target_document, severity: r.severity, classification: r.classification, issue: r.issue_summary, action: r.resolution_and_action, overlap: r.cross_register_overlap, status: r.staging_status, educatorDecision: r.educator_decision || null, itemIds: items.filter((c) => c.groupIds.includes(r.reconciled_id)).map((c) => c.id) }));
  for (const g of groups) if (!g.itemIds.length) problems.push(`${g.id} has no item.`);
  return { corrections: out, groups, check: { items: items.length, parts: out.length - items.length, groups: groups.length, approved: out.filter((c) => c.consolidated?.humanApproved).length, awaitingHumanApproval: out.filter((c) => c.awaitingHumanApproval).map((c) => c.id), problems } };
}

// ---------------------------------------------------------------------------------------------------------------------
// Staging copies
// ---------------------------------------------------------------------------------------------------------------------
const sha = (t) => crypto.createHash("sha256").update(t).digest("hex");
/** Lines that differ once blank lines, trailing spaces and table rules are set aside. */
export function changedLines(original, staged) {
  const tidy = (t) => t.split(/\r?\n/).map((l) => l.trim().replace(/\s*\|\s*$/, "|").replace(/^\|(\s*:?-+:?\s*\|)+$/, "|---|")).filter(Boolean), a = tidy(original), b = tidy(staged), inA = new Map(), inB = new Map();
  for (const l of a) inA.set(l, (inA.get(l) ?? 0) + 1);
  for (const l of b) inB.set(l, (inB.get(l) ?? 0) + 1);
  const take = (list, other) => { const left = new Map(other); return list.filter((l) => { const n = left.get(l) ?? 0; if (n) { left.set(l, n - 1); return false; } return true; }); };
  return { removed: take(a, inB), added: take(b, inA) };
}

export function readStagingCopies(rawDir, documents, corrections) {
  const dir = path.join(rawDir, "Editorial_SignOff");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => /^STAGING_CORRECTED_.+\.md$/.test(f)).sort().map((filename) => {
    const markdown = fs.readFileSync(path.join(dir, filename), "utf8"), slug = slugOf(filename.replace("STAGING_CORRECTED_", "")), doc = documents.find((d) => d.slug === slug);
    if (!doc) throw new Error(`${filename}: the chapter it corrects was not found.`);
    // The note at the top of the file says what was done; it is not part of the chapter.
    const body = markdown.replace(/^\s*<!--[\s\S]*?-->\s*/, "").replace(/^>\s*\*\*STAGING NOTICE[^\n]*\n+/, ""), diff = changedLines(doc.fullMarkdown, body), named = Array.from(new Set(markdown.match(/\b(?:H08A-M\d{3}|AUD06C-\d{3})\b/g) ?? []));
    return { documentSlug: slug, filename, sha256: sha(markdown), originalSha256: doc.sha256, bytes: Buffer.byteLength(markdown), markdown: body, humanApproved: false, correctionIds: named, awaitingApproval: corrections.filter((c) => c.awaitingHumanApproval && c.stagingFile === filename).map((c) => c.id), changed: diff, touchesGurbani: [...diff.added, ...diff.removed].some(hasGurmukhi) };
  });
}
