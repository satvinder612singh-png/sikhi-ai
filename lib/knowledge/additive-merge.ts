import type { CanonicalEntity, EvidenceClassification, GeoCoordinate, KnowledgeRelation, RelationType } from "@/lib/knowledge/schema";

/** One record of an incoming graph, already matched to a held record or marked as new by the private matching table. */
export interface IncomingNode {
  ref: string; title: string; recordId: string; isNew: boolean; viaRow?: boolean; coordinates: GeoCoordinate | null; documentSlugs: string[]; entity: CanonicalEntity | null; evidence?: EvidenceClassification | null;
  researchClass?: string; dateLabel?: string | null; summary?: string | null; row?: string; rowTitle?: string; routeStyle?: string | null; guardrail?: string | null;
}
export interface IncomingEdge { ref: string; from?: string; to: string; fromRecord?: string; relation: RelationType; label: string; evidence: EvidenceClassification; researchType: string; sourceRef: string | null; parallelClass: "C" | "D" | "E" | "F" | null; proposedClass?: string | null }
export interface IncomingPatch { patchId: string; ref: string; field?: string; before?: unknown; after?: unknown; note?: string }
export interface IncomingGraph { id: string; label: string; file: string; nodes: IncomingNode[]; edges: IncomingEdge[]; patches: IncomingPatch[]; rows?: number; shrineNotes?: unknown[] }

export type NodeOutcome = "added" | "matched" | "gained-position";
export type EdgeOutcome = "added" | "already-held" | "inside-one-record";
export interface MergeLedger {
  sets: { id: string; label: string; file: string; records: Record<NodeOutcome, number>; links: Record<EdgeOutcome, number>; patches: IncomingPatch[]; rows?: number }[];
  records: { set: string; ref: string; title: string; recordId: string; outcome: NodeOutcome }[];
  links: { set: string; ref: string; sourceId: string; targetId: string; label: string; researchType: string; sourceRef: string | null; outcome: EdgeOutcome; relationId: string | null }[];
  /** Where the incoming graph says something else than the held record. The held value stays; an editor decides. */
  differences: { set: string; ref: string; recordId: string; field: "position" | "evidence"; held: unknown; incoming: unknown; km?: number }[];
}

export function kilometres(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = Math.PI / 180, h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
/** Lines the importer writes itself, such as “Cited in 3 chapters”. They grow with the research and are nobody’s words. */
const counted = (s: unknown) => typeof s === "string" && /^Named in |Cited in \d+ chapters?\./.test(s);
const pair = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const idPart = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * Adds whole graphs to the held records. It only ever adds.
 *
 * - A held record keeps every value it has. It can gain another name’s chapter and, when it has no position, a position.
 * - A link is added when the two records are not yet joined, or are not yet joined in that specific way. A link that only
 *   says “associated with” is not added beside one that already joins the two.
 * - Everything added stays a draft, and nothing here claims an influence.
 */
export function additiveMerge(held: { entities: CanonicalEntity[]; relations: KnowledgeRelation[] }, graphs: IncomingGraph[]): { entities: CanonicalEntity[]; relations: KnowledgeRelation[]; ledger: MergeLedger } {
  const entities = new Map(held.entities.map((e) => [e.id, e])), relations = [...held.relations], ids = new Set(relations.map((r) => r.id)), joined = new Map<string, KnowledgeRelation[]>();
  const join = (r: KnowledgeRelation) => { const k = pair(r.sourceId, r.targetId), list = joined.get(k); if (list) list.push(r); else joined.set(k, [r]); };
  relations.forEach(join);
  const ledger: MergeLedger = { sets: [], records: [], links: [], differences: [] };
  for (const g of graphs) {
    const set: MergeLedger["sets"][number] = { id: g.id, label: g.label, file: g.file, records: { added: 0, matched: 0, "gained-position": 0 }, links: { added: 0, "already-held": 0, "inside-one-record": 0 }, patches: g.patches, ...(g.rows ? { rows: g.rows } : {}) };
    const recordOf = new Map(g.nodes.map((n) => [n.ref, n.recordId]));
    for (const n of g.nodes) {
      const e = entities.get(n.recordId);
      let outcome: NodeOutcome = "matched";
      if (!e) {
        if (!n.entity) throw new Error(`${g.id}: “${n.title}” is matched to ${n.recordId}, which does not exist.`);
        entities.set(n.recordId, { ...n.entity, verificationStatus: "unreviewed", editorialApproval: "draft" }); outcome = "added";
      } else if (n.viaRow) outcome = "added";
      else {
        const slugs = n.documentSlugs.filter((s) => !e.documentSlugs.includes(s)), gains = !e.coordinates && n.coordinates;
        if (slugs.length || gains) entities.set(e.id, { ...e, documentSlugs: [...e.documentSlugs, ...slugs], coordinates: e.coordinates ?? n.coordinates });
        if (gains) outcome = "gained-position";
        if (e.coordinates && n.coordinates) { const km = kilometres(e.coordinates, n.coordinates); if (km > 2) ledger.differences.push({ set: g.id, ref: n.ref, recordId: e.id, field: "position", held: { lat: e.coordinates.lat, lon: e.coordinates.lon }, incoming: { lat: n.coordinates.lat, lon: n.coordinates.lon }, km: Math.round(km * 10) / 10 }); }
        if (n.evidence && n.evidence !== e.evidenceClassification) ledger.differences.push({ set: g.id, ref: n.ref, recordId: e.id, field: "evidence", held: e.evidenceClassification, incoming: n.evidence });
      }
      set.records[outcome] += 1; ledger.records.push({ set: g.id, ref: n.ref, title: n.title, recordId: n.recordId, outcome });
    }
    for (const x of g.edges) {
      const sourceId = x.fromRecord ?? recordOf.get(x.from ?? ""), targetId = recordOf.get(x.to);
      if (!sourceId || !targetId || !entities.has(sourceId) || !entities.has(targetId)) throw new Error(`${g.id}: the link ${x.ref} names a record that is not there.`);
      const there = joined.get(pair(sourceId, targetId)) ?? [], same = there.find((r) => r.relation === x.relation) ?? (x.relation === "associated-with" ? there[0] : undefined);
      let outcome: EdgeOutcome = "added", relationId: string | null = null;
      if (sourceId === targetId) outcome = "inside-one-record";
      else if (same) { outcome = "already-held"; relationId = same.id; }
      else {
        const base = `rel-${g.id}-${idPart(x.ref)}`; relationId = base;
        for (let i = 2; ids.has(relationId); i += 1) relationId = `${base}-${i}`;
        const added: KnowledgeRelation = {
          id: relationId, sourceId, targetId, relation: x.relation, label: x.label, evidenceClassification: x.evidence, verificationStatus: "unreviewed", editorialApproval: "draft", sourceIds: [], impliesInfluence: false,
          ...(x.parallelClass ? { parallelClass: x.parallelClass } : {}), disputeNote: x.proposedClass ? `The research proposes class ${x.proposedClass}. An editor decides whether that stands.` : null, origin: g.id, researchType: x.researchType, sourceRef: x.sourceRef,
        };
        ids.add(relationId); relations.push(added); join(added);
      }
      set.links[outcome] += 1; ledger.links.push({ set: g.id, ref: x.ref, sourceId, targetId, label: x.label, researchType: x.researchType, sourceRef: x.sourceRef, outcome, relationId });
    }
    ledger.sets.push(set);
  }
  return { entities: [...entities.values()], relations, ledger };
}

/** What a merge must never do to what was there before. An empty list means nothing was lost or changed. */
export function notPreserved(before: { entities: CanonicalEntity[]; relations: KnowledgeRelation[] }, after: { entities: CanonicalEntity[]; relations: KnowledgeRelation[] }): string[] {
  const out: string[] = [], e2 = new Map(after.entities.map((e) => [e.id, e])), r2 = new Map(after.relations.map((r) => [r.id, r]));
  for (const e of before.entities) {
    const n = e2.get(e.id);
    if (!n) { out.push(`record ${e.id} is missing`); continue; }
    for (const k of ["kind", "label", "labelPa", "summary", "eraOrDate", "startYear", "endYear", "evidenceClassification", "editorialApproval"] as const) if ((e[k] ?? null) !== null && !(k === "summary" && counted(e[k]) && counted(n[k])) && JSON.stringify(e[k]) !== JSON.stringify(n[k])) out.push(`record ${e.id}: ${k} changed`);
    if (e.coordinates && (e.coordinates.lat !== n.coordinates?.lat || e.coordinates.lon !== n.coordinates?.lon || e.coordinates.precision !== n.coordinates?.precision)) out.push(`record ${e.id}: position changed`);
    for (const s of e.documentSlugs) if (!n.documentSlugs.includes(s)) out.push(`record ${e.id}: lost chapter ${s}`);
    for (const a of e.aliases) if (!n.aliases.includes(a) && a !== n.label) out.push(`record ${e.id}: lost name ${a}`);
  }
  for (const r of before.relations) {
    const n = r2.get(r.id);
    if (!n) out.push(`link ${r.id} is missing`);
    else if (r.sourceId !== n.sourceId || r.targetId !== n.targetId || r.relation !== n.relation || r.label !== n.label || r.evidenceClassification !== n.evidenceClassification) out.push(`link ${r.id} changed`);
  }
  return out;
}

const plain = (s: string) => s.toLowerCase().normalize("NFKD").replace(/\([^)]*\)/g, "").replace(/\b(sri|ji|gurdwara|the|dev|sahib)\b/g, "").replace(/[^\p{L}\p{M}\d]+/gu, "");
export interface PossibleDuplicate { a: string; b: string; labels: [string, string]; why: string }
/** Pairs an editor should look at. Being on this list does not mean two records are the same. */
export function possibleDuplicates(entities: CanonicalEntity[]): PossibleDuplicate[] {
  const out: PossibleDuplicate[] = [], list = entities.filter((e) => !e.id.startsWith("doc-")), place = (e: CanonicalEntity) => e.kind === "place" || e.kind === "site", family = (e: CanonicalEntity) => (place(e) ? "place" : e.kind === "guru" ? "person" : e.kind);
  const names = list.map((e) => plain(e.label));
  for (let i = 0; i < list.length; i += 1) for (let j = i + 1; j < list.length; j += 1) {
    const a = list[i], b = list[j];
    if (names[i].length > 3 && names[i] === names[j] && family(a) === family(b)) out.push({ a: a.id, b: b.id, labels: [a.label, b.label], why: "the same name" });
    else if (place(a) && place(b) && a.coordinates && b.coordinates && kilometres(a.coordinates, b.coordinates) < 0.2) out.push({ a: a.id, b: b.id, labels: [a.label, b.label], why: "the same position" });
  }
  return out;
}

/** The same link written twice by one chapter. Harmless, and kept because the chapter says it twice. */
export function repeatedLinks(relations: KnowledgeRelation[]): string[] {
  const said = new Set<string>();
  return relations.filter((r) => { const k = `${r.sourceId}|${r.targetId}|${r.relation}|${r.label}`, twice = said.has(k); said.add(k); return twice; }).map((r) => r.id);
}

/** Faults that would break a page: links to nothing, repeated ids, impossible positions or years. */
export function integrityFaults(d: { entities: CanonicalEntity[]; relations: KnowledgeRelation[] }): string[] {
  const out: string[] = [], ids = new Set<string>(), rel = new Set<string>();
  for (const e of d.entities) {
    if (ids.has(e.id)) out.push(`record id twice: ${e.id}`); ids.add(e.id);
    if (!e.label.trim()) out.push(`no name: ${e.id}`);
    if (e.coordinates && !(Math.abs(e.coordinates.lat) <= 90 && Math.abs(e.coordinates.lon) <= 180)) out.push(`position off the map: ${e.id}`);
    if (e.startYear !== null && e.endYear !== null && e.startYear > e.endYear) out.push(`ends before it starts: ${e.id}`);
  }
  for (const r of d.relations) {
    if (rel.has(r.id)) out.push(`link id twice: ${r.id}`); rel.add(r.id);
    if (!ids.has(r.sourceId) || !ids.has(r.targetId)) out.push(`link to nothing: ${r.id}`);
    if (r.sourceId === r.targetId) out.push(`link to itself: ${r.id}`);
    if (r.impliesInfluence && r.parallelClass && !/[AB]/.test(r.parallelClass)) out.push(`influence claimed for class ${r.parallelClass}: ${r.id}`);
  }
  return out;
}
