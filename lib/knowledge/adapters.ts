/**
 * Read-only adapters mapping verified existing LearnSikhi datasets into the
 * canonical `lib/knowledge/schema.ts` representation without duplicating or
 * mutating legacy modules.
 *
 * IMPORTANT: Does NOT import legacy `lib/sikhi-foundations-data.ts` (which has
 * open factual/citation errata documented in the 2026-12-06 audit).
 */

import {
  ATLAS_JOURNEY_ROUTES,
  HERITAGE_ATLAS_LOCATIONS,
} from "@/lib/sikh-heritage-atlas";
import { SIKH_HISTORY_TIMELINE } from "@/lib/sikh-history-data";
import {
  KNOWLEDGE_EDGES,
  KNOWLEDGE_NODES,
  type KnowledgeNodeType,
} from "@/lib/sikh-knowledge-graph";
import type {
  CanonicalEntity,
  CanonicalSource,
  EntityKind,
  HistoricalAtlasRoute,
  HistoricalClaim,
  KnowledgeDataset,
  KnowledgeRelation,
} from "@/lib/knowledge/schema";

function mapGraphNodeType(type: KnowledgeNodeType): EntityKind {
  switch (type) {
    case "guru":
      return "guru";
    case "personality":
      return "person";
    case "event":
      return "event";
    case "location":
      return "place";
    case "gurdwara":
      return "site";
    case "manuscript":
      return "work";
    case "publication":
      return "publication";
    case "vocabulary":
      return "term";
    case "exhibition":
      return "exhibition";
  }
}

function parseYearRange(label?: string): { start: number | null; end: number | null } {
  if (!label) return { start: null, end: null };
  const matches = label.match(/\b(1[0-9]{3}|20[0-9]{2})\b/g);
  if (!matches || matches.length === 0) return { start: null, end: null };
  const nums = matches.map(Number);
  return { start: Math.min(...nums), end: Math.max(...nums) };
}

function mapEdgePredicate(predicate: string): KnowledgeRelation["relation"] {
  const p = predicate.toLowerCase();
  if (p.includes("born")) return "born-at";
  if (p.includes("founded")) return "founded";
  if (p.includes("compiled") || p.includes("authored") || p.includes("scribe")) {
    return "documented-in";
  }
  if (p.includes("contemporary")) return "contemporary-with";
  if (p.includes("lexic")) return "defined-in";
  if (p.includes("cited") || p.includes("analysed")) return "cited-in";
  if (p.includes("succeeded")) return "succeeded-by";
  return "associated-with";
}

/**
 * Builds the clean verified public baseline dataset from existing approved
 * LearnSikhi modules (`sikh-knowledge-graph`, `sikh-heritage-atlas`,
 * `sikh-history-data`, and verified Lesson 01.1 references).
 *
 * Zero unapproved Drive drafts or private reviewer notes enter this dataset.
 */
export function buildPublicBaselineDataset(): KnowledgeDataset {
  const entityMap = new Map<string, CanonicalEntity>();
  const sourceMap = new Map<string, CanonicalSource>();
  const relations: KnowledgeRelation[] = [];
  const claims: HistoricalClaim[] = [];

  for (const node of KNOWLEDGE_NODES) {
    const { start, end } = parseYearRange(node.eraOrDate);
    const srcId = `src-kg-${node.id}`;
    if (node.primaryCitation) {
      sourceMap.set(srcId, {
        id: srcId,
        title: node.primaryCitation,
        classification: "secondary",
        provenanceNote: "Baseline reference carried over from Sikh Knowledge Graph.",
        editorialApproval: "approved",
      });
    }
    entityMap.set(node.id, {
      id: node.id,
      kind: mapGraphNodeType(node.type),
      label: node.labelEn,
      labelPa: node.labelPa,
      aliases: [],
      summary: node.summary,
      eraOrDate: node.eraOrDate ?? null,
      startYear: start,
      endYear: end,
      evidenceClassification: "later_historical_evidence",
      verificationStatus: "verified",
      editorialApproval: "approved",
      sourceIds: node.primaryCitation ? [srcId] : [],
      documentSlugs: [],
      href: node.href,
      sectionLabel: node.sectionLabel,
      tags: [...node.tags],
    });
  }

  for (const edge of KNOWLEDGE_EDGES) {
    if (!entityMap.has(edge.sourceId) || !entityMap.has(edge.targetId)) continue;
    const srcId = `src-edge-${edge.id}`;
    sourceMap.set(srcId, {
      id: srcId,
      title: edge.citation,
      classification: "secondary",
      provenanceNote: edge.disputeNote ?? "Baseline graph edge citation.",
      editorialApproval: "approved",
    });

    const relType = mapEdgePredicate(edge.predicate);
    relations.push({
      id: edge.id,
      sourceId: edge.sourceId,
      targetId: edge.targetId,
      relation: relType,
      label: edge.predicate,
      evidenceClassification:
        edge.status === "disputed" ? "disputed" : "later_historical_evidence",
      verificationStatus: edge.status === "disputed" ? "in_review" : "verified",
      editorialApproval: "approved",
      sourceIds: [srcId],
      impliesInfluence: relType !== "contemporary-with",
      disputeNote: edge.disputeNote ?? null,
    });

    if (edge.status === "disputed") {
      claims.push({
        id: `claim-kg-${edge.id}`,
        assertion: `${entityMap.get(edge.sourceId)?.label} — ${edge.predicate} — ${entityMap.get(edge.targetId)?.label}`,
        personalityIds: [edge.sourceId],
        locationIds: [],
        eventIds: [],
        entityIds: [edge.sourceId, edge.targetId],
        earliestYear: null,
        latestYear: null,
        dateLabel: entityMap.get(edge.sourceId)?.eraOrDate ?? "See source note",
        datePrecision: "disputed",
        uncertaintyNote: edge.disputeNote ?? null,
        supportingSourceIds: [srcId],
        contradictingSourceIds: [],
        evidenceClassification: "disputed",
        verificationStatus: "in_review",
        editorialApproval: "approved",
        sourceDocumentSlug: null,
        reviewerNotes: null,
        revisionHistory: [
          {
            at: "2026-12-24T00:00:00.000Z",
            actor: "adapters.ts",
            note: "Adapted disputed relation from verified baseline Knowledge Graph.",
            nextEvidenceClassification: "disputed",
            nextVerificationStatus: "in_review",
            nextEditorialApproval: "approved",
          },
        ],
        aiGeneratedCitation: false,
      });
    }
  }

  for (const loc of HERITAGE_ATLAS_LOCATIONS) {
    const id = loc.id;
    if (entityMap.has(id)) continue;
    const { start, end } = parseYearRange(loc.yearLabel);
    const locSrcIds: string[] = [];
    loc.citations.forEach((cit, idx) => {
      const sid = `src-atlas-${loc.id}-${idx + 1}`;
      locSrcIds.push(sid);
      sourceMap.set(sid, {
        id: sid,
        title: cit.title,
        author: cit.author,
        classification: cit.classification,
        editorialApproval: "approved",
      });
    });

    entityMap.set(id, {
      id,
      kind: loc.categories.includes("gurdwara") ? "site" : "place",
      label: loc.nameEn,
      labelPa: loc.namePa,
      aliases: [loc.modernRegion],
      summary: loc.summary,
      eraOrDate: loc.yearLabel,
      startYear: start,
      endYear: end,
      modernSiteName: loc.modernRegion,
      coordinates: {
        lat: loc.lat,
        lon: loc.lon,
        precision:
          loc.coordinatesPrecision === "exact_site"
            ? "exact_site"
            : "approximate_region",
        modernName: loc.modernRegion,
        uncertaintyNote: loc.disputedNote ?? null,
      },
      evidenceClassification: loc.disputedNote
        ? "disputed"
        : "later_historical_evidence",
      verificationStatus: "verified",
      editorialApproval: "approved",
      sourceIds: locSrcIds,
      documentSlugs: [],
      href: "/history",
      sectionLabel: "Sikh Heritage Atlas",
      tags: [...loc.categories],
    });

    if (
      loc.keyFigures.some((f) => f.toLowerCase().includes("nanak")) &&
      entityMap.has("guru-nanak")
    ) {
      relations.push({
        id: `rel-atlas-nanak-${loc.id}`,
        sourceId: "guru-nanak",
        targetId: id,
        relation: "associated-with",
        label: "associated with",
        evidenceClassification: loc.disputedNote
          ? "disputed"
          : "traditional_account",
        verificationStatus: "verified",
        editorialApproval: "approved",
        sourceIds: locSrcIds,
        impliesInfluence: false,
        disputeNote: loc.disputedNote ?? null,
      });
    }
  }

  for (const ev of SIKH_HISTORY_TIMELINE) {
    if (entityMap.has(ev.id)) continue;
    const evSrcIds: string[] = [];
    ev.references.forEach((ref, idx) => {
      const sid = `src-hist-${ev.id}-${idx + 1}`;
      evSrcIds.push(sid);
      sourceMap.set(sid, {
        id: sid,
        title: ref.citation,
        classification: ref.kind,
        editorialApproval: "approved",
      });
    });

    entityMap.set(ev.id, {
      id: ev.id,
      kind: "event",
      label: ev.title,
      aliases: [ev.place, ev.region],
      summary: ev.summary,
      eraOrDate: ev.dateLabel,
      startYear: ev.yearSort,
      endYear: ev.yearSort,
      modernSiteName: ev.place,
      evidenceClassification: ev.disputedNote
        ? "disputed"
        : "later_historical_evidence",
      verificationStatus: "verified",
      editorialApproval: "approved",
      sourceIds: evSrcIds,
      documentSlugs: [],
      href: "/history",
      sectionLabel: "Sikh History Timeline",
      tags: [ev.period],
    });

    if (
      ev.personalities.some((p) => p.toLowerCase().includes("nanak")) &&
      entityMap.has("guru-nanak")
    ) {
      relations.push({
        id: `rel-hist-nanak-${ev.id}`,
        sourceId: "guru-nanak",
        targetId: ev.id,
        relation: "associated-with",
        label: "linked event",
        evidenceClassification: ev.disputedNote
          ? "disputed"
          : "later_historical_evidence",
        verificationStatus: "verified",
        editorialApproval: "approved",
        sourceIds: evSrcIds,
        impliesInfluence: false,
        disputeNote: ev.disputedNote ?? null,
      });
    }
  }

  // Note: Unpublished Foundations Lesson 01.1 draft is intentionally excluded from
  // production bundles to prevent exposing unpublished material or flagged lines.
  const locLookup = new Map(HERITAGE_ATLAS_LOCATIONS.map((l) => [l.id, l]));
  const atlasRoutes: HistoricalAtlasRoute[] = ATLAS_JOURNEY_ROUTES.map((r) => {
    const yrs = parseYearRange(r.nameEn);
    return {
      id: r.id,
      name: r.nameEn,
      namePa: r.namePa,
      routeKind: r.id.includes("udasi")
        ? "udasi_schematic"
        : "guru_journey_schematic",
      periodLabel: r.nameEn.match(/\(([^)]+)\)/)?.[1] ?? r.period,
      startYear: yrs.start ?? 1500,
      endYear: yrs.end ?? 1708,
      confidence:
        r.precision === "disputed_route"
          ? "disputed_corridor"
          : "traditional_schematic",
      uncertaintyNote: r.precisionNote,
      citation: r.citation,
      waypoints: r.pointIds
        .map((pid) => {
          const loc = locLookup.get(pid);
          return loc
            ? { lat: loc.lat, lon: loc.lon, label: loc.nameEn, entityId: loc.id }
            : null;
        })
        .filter((w): w is NonNullable<typeof w> => Boolean(w)),
    };
  });

  return {
    schemaVersion: "1.0.0",
    scope: "public",
    generatedAt: new Date().toISOString(),
    entities: Array.from(entityMap.values()),
    relations,
    claims,
    sources: Array.from(sourceMap.values()),
    documents: [],
    parallelWorldHistory: [],
    atlasRoutes,
    inventoryStats: {
      draftDocuments: 0,
      draftBytes: 0,
      auditDocuments: 0,
      auditBytes: 0,
      totalWordCount: 0,
      duplicatePairs: 0,
    },
  };
}
