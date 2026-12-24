import "server-only";

import fs from "node:fs";
import path from "node:path";
import { buildPublicBaselineDataset } from "@/lib/knowledge/adapters";
import {
  HIMALAYAN_ROUTE_WAYPOINTS,
  HISTORICAL_POLITIES_1469_1539,
  HISTORICAL_TRADE_ROUTES,
  UDASI_HUB_COORDINATES,
} from "@/lib/knowledge/historical-atlas-data";
import {
  buildMissingResearchRegister,
  buildPeriodCoverage,
  buildSikhStacksEditorialBriefs,
  buildVerificationQueue,
} from "@/lib/knowledge/phase3-editorial-data";
import {
  applyClaimUpdate,
  applyDocumentReviewUpdate,
  applyVerificationUpdate,
  PARALLEL_RELATION_LABELS,
  WORLD_HISTORY_REGION_LABELS,
  type CanonicalEntity,
  type ClaimUpdatePatch,
  type DocumentReviewPatch,
  type HistoricalAtlasRoute,
  type HistoricalClaim,
  type KnowledgeDataset,
  type KnowledgeRelation,
  type ParallelComparativeTheme,
  type ParallelRegionalEssay,
  type ParallelSourceRecord,
  type ParallelWorldHistoryEntry,
  type ResearchDocumentRecord,
  type SourceVerificationItem,
  type VerificationUpdatePatch,
  type WorldHistoryRegion,
} from "@/lib/knowledge/schema";

interface ImportedHimalayanRouteRow {
  id: string;
  code: string;
  name: string;
  periodLabel: string;
  confidence: "traditional_schematic" | "disputed_corridor";
  uncertaintyNote: string;
  citation: string;
  sourceDocumentSlug: string;
}

interface ImportedCorpusPayload {
  schemaVersion: string;
  generatedAt: string;
  inventoryStats: KnowledgeDataset["inventoryStats"];
  documents: ResearchDocumentRecord[];
  claims: HistoricalClaim[];
  parallelWorldHistory: ParallelWorldHistoryEntry[];
  regionalEssays?: ParallelRegionalEssay[];
  comparativeThemes?: ParallelComparativeTheme[];
  parallelSources?: ParallelSourceRecord[];
  pendingVerificationFlags?: string[];
  himalayanRoutes?: ImportedHimalayanRouteRow[];
}

function resolveCorpusPath(): string | null {
  const overrideDir = process.env.KHOJI_PRIVATE_CORPUS_DIR?.trim();
  if (overrideDir) {
    return path.join(overrideDir, "imported-corpus.json");
  }
  return path.join(
    process.cwd(),
    "data/private/khoji-research/imported-corpus.json"
  );
}

// In-memory preview review overlays (strictly server preview memory; never writes to prod Firestore).
const previewClaimOverrides = new Map<string, HistoricalClaim>();
const previewDocumentOverrides = new Map<string, ResearchDocumentRecord>();
const previewVerificationOverrides = new Map<string, SourceVerificationItem>();

function loadImportedCorpus(): ImportedCorpusPayload | null {
  try {
    const corpusPath = resolveCorpusPath();
    if (!corpusPath || !fs.existsSync(corpusPath)) return null;
    const raw = fs.readFileSync(corpusPath, "utf8");
    const parsed = JSON.parse(raw) as ImportedCorpusPayload;
    if (!parsed || !Array.isArray(parsed.documents)) return null;
    return parsed;
  } catch {
    return null;
  }
}

const UDASI_DOSSIER_HUBS: {
  id: string;
  slug: string;
  label: string;
  labelPa?: string;
  evidence: CanonicalEntity["evidenceClassification"];
  relationLabel: string;
}[] = [
  { id: "udasi-achal-batala", slug: "batch-03a-01-achal-batala", label: "Achal Batala", labelPa: "ਅਚਲ ਬਟਾਲਾ", evidence: "traditional_account", relationLabel: "traditional Udasi site" },
  { id: "udasi-pakpattan", slug: "batch-03a-02-pakpattan-ajodhan", label: "Pakpattan / Ajodhan", labelPa: "ਪਾਕਪਟਨ / ਅਜੋਧਨ", evidence: "disputed", relationLabel: "Udasi research (open erratum)" },
  { id: "udasi-multan", slug: "batch-03a-03-multan", label: "Multan", labelPa: "ਮੁਲਤਾਨ", evidence: "traditional_account", relationLabel: "traditional Udasi site" },
  { id: "udasi-mecca", slug: "batch-03a-04-mecca", label: "Mecca", labelPa: "ਮੱਕਾ", evidence: "traditional_account", relationLabel: "traditional western Udasi" },
  { id: "udasi-baghdad", slug: "batch-03a-05-baghdad", label: "Baghdad", labelPa: "ਬਗ਼ਦਾਦ", evidence: "traditional_account", relationLabel: "traditional western Udasi" },
  { id: "udasi-jagannath-puri", slug: "batch-03b-02-jagannath-puri", label: "Jagannath Puri", labelPa: "ਜਗਨਨਾਥ ਪੁਰੀ", evidence: "traditional_account", relationLabel: "traditional eastern Udasi" },
  { id: "udasi-bengal", slug: "batch-03b-03-bengal", label: "Bengal", labelPa: "ਬੰਗਾਲ", evidence: "traditional_account", relationLabel: "traditional eastern Udasi" },
  { id: "udasi-assam", slug: "batch-03b-04-assam", label: "Assam (Kamrup)", labelPa: "ਆਸਾਮ", evidence: "traditional_account", relationLabel: "traditional eastern Udasi" },
  { id: "udasi-sumer-kailash", slug: "batch-03b-05a-sumer-kailash-siddhas", label: "Sumer Parbat / Mount Kailash", labelPa: "ਸੁਮੇਰ ਪਰਬਤ", evidence: "disputed", relationLabel: "debated Himalayan geography" },
  { id: "udasi-tibet-ladakh", slug: "batch-03b-05b-tibet-ladakh-pathar-sahib", label: "Tibet, Ladakh & Pathar Sahib", labelPa: "ਲਦਾਖ਼", evidence: "disputed", relationLabel: "Himalayan research (Audit 02 next)" },
  { id: "udasi-sikkim", slug: "batch-03b-05c-sikkim-gurudongmar-chungthang", label: "Sikkim & Gurudongmar", labelPa: "ਸਿੱਕਮ", evidence: "disputed", relationLabel: "Himalayan research draft" },
  { id: "udasi-nepal", slug: "batch-03b-05d-nepal-kathmandu-nanak-math", label: "Nepal & Kathmandu (Nanak Math)", labelPa: "ਨੇਪਾਲ", evidence: "traditional_account", relationLabel: "Himalayan research draft" },
  { id: "udasi-uttarakhand", slug: "batch-03b-05e-uttarakhand-nanakmatta-reetha-sahib", label: "Uttarakhand (Nanakmatta)", labelPa: "ਨਾਨਕਮੱਤਾ", evidence: "traditional_account", relationLabel: "Himalayan research draft" },
];

const UDASI_SLUG_TO_HUB_ID = new Map<string, string>(
  UDASI_DOSSIER_HUBS.map((h) => [h.slug, h.id])
);

/**
 * Returns strictly public, approved records with zero draft documents,
 * zero internal reviewer notes, and zero unpublished Phase 2/3 editorial arrays.
 */
export function getPublicKnowledgeDataset(): KnowledgeDataset {
  const base = buildPublicBaselineDataset();
  return {
    ...base,
    scope: "public",
    entities: base.entities.filter((e) => e.editorialApproval === "approved"),
    relations: base.relations.filter((r) => r.editorialApproval === "approved"),
    claims: base.claims
      .filter((c) => c.editorialApproval === "approved")
      .map((c) => ({ ...c, reviewerNotes: null })),
    sources: base.sources.filter((s) => s.editorialApproval === "approved"),
    documents: [],
    parallelWorldHistory: [],
    regionalEssays: [],
    comparativeThemes: [],
    parallelSources: [],
    pendingVerificationFlags: [],
    verificationQueue: [],
    missingResearch: [],
    periodCoverage: [],
    sikhStacksEssays: [],
  };
}

/**
 * Returns the canonical Khoji Phase 1 + 2 + 3 authorised preview dataset.
 * Callers MUST enforce `checkKhojiPreviewRequest()` or verified staff auth first.
 */
export function getPreviewKnowledgeDataset(): KnowledgeDataset {
  const base = buildPublicBaselineDataset();
  const corpus = loadImportedCorpus();
  if (!corpus) {
    return {
      ...base,
      scope: "preview",
      historicalPolities: HISTORICAL_POLITIES_1469_1539,
      missingResearch: buildMissingResearchRegister(),
    };
  }

  const mergedDocs = corpus.documents.map(
    (d) => previewDocumentOverrides.get(d.slug) ?? d
  );

  const entityMap = new Map<string, CanonicalEntity>(
    base.entities.map((e) => [e.id, { ...e, documentSlugs: [...e.documentSlugs] }])
  );
  const relations: KnowledgeRelation[] = [...base.relations];
  const relIds = new Set(relations.map((r) => r.id));

  const addRelation = (rel: KnowledgeRelation) => {
    if (relIds.has(rel.id)) return;
    if (rel.sourceId === rel.targetId) return;
    if (!entityMap.has(rel.sourceId) || !entityMap.has(rel.targetId)) return;
    relIds.add(rel.id);
    relations.push(rel);
  };

  const docBySlug = new Map(mergedDocs.map((d) => [d.slug, d]));

  for (const hub of UDASI_DOSSIER_HUBS) {
    const doc = docBySlug.get(hub.slug);
    if (!doc) continue;
    entityMap.set(hub.id, {
      id: hub.id,
      kind: "place",
      label: hub.label,
      labelPa: hub.labelPa ?? null,
      aliases: [doc.title, doc.filename],
      summary: doc.summary,
      eraOrDate: "c. 1500–1539 CE (Udasi research)",
      startYear: 1500,
      endYear: 1539,
      coordinates: UDASI_HUB_COORDINATES[hub.id] ?? null,
      evidenceClassification: hub.evidence,
      verificationStatus: doc.verificationStatus,
      editorialApproval: doc.editorialApproval,
      sourceIds: [],
      documentSlugs: [hub.slug],
      href: `/khoji-preview/research/${hub.slug}`,
      sectionLabel: `${doc.batch.replace(/_/g, " ")} Dossier`,
      tags: ["udasi-research", doc.batch.toLowerCase()],
    });

    addRelation({
      id: `rel-udasi-gn-${hub.id}`,
      sourceId: "guru-nanak",
      targetId: hub.id,
      relation: "visited-tradition",
      label: hub.relationLabel,
      evidenceClassification: hub.evidence,
      verificationStatus: doc.verificationStatus,
      editorialApproval: doc.editorialApproval,
      sourceIds: [],
      impliesInfluence: false,
    });

    for (const targetId of doc.connectedEntityIds) {
      if (targetId === "guru-nanak") continue;
      const target = entityMap.get(targetId);
      if (!target) continue;
      if (!target.documentSlugs.includes(doc.slug)) {
        target.documentSlugs.push(doc.slug);
      }
      addRelation({
        id: `rel-udasi-link-${hub.id}-${targetId}`,
        sourceId: hub.id,
        targetId,
        relation: "associated-with",
        label: "referenced in dossier",
        evidenceClassification: hub.evidence,
        verificationStatus: doc.verificationStatus,
        editorialApproval: doc.editorialApproval,
        sourceIds: [],
        impliesInfluence: false,
      });
    }
  }

  for (const doc of mergedDocs) {
    if (UDASI_SLUG_TO_HUB_ID.has(doc.slug)) continue;

    const docEntityId = `doc-${doc.slug}`;
    if (!entityMap.has(docEntityId)) {
      entityMap.set(docEntityId, {
        id: docEntityId,
        kind: "publication",
        label: doc.isAudit
          ? "Audit 01 · Sumer / Kailash & Siddhas"
          : doc.slug.includes("parallel-world-history")
          ? "Parallel World History (1469–1539)"
          : doc.slug.includes("visual-assets")
          ? "Himalayan Visual Assets & Rights"
          : "Remaining Himalayan Claims & Routes",
        aliases: [doc.title, doc.filename, doc.batch],
        summary: doc.summary,
        eraOrDate: doc.slug.includes("1469") ? "1469–1539 CE" : null,
        startYear: doc.slug.includes("1469") ? 1469 : null,
        endYear: doc.slug.includes("1539") ? 1539 : null,
        evidenceClassification: doc.isAudit ? "scholarly_interpretation" : "unverified",
        verificationStatus: doc.verificationStatus,
        editorialApproval: doc.editorialApproval,
        sourceIds: [],
        documentSlugs: [doc.slug],
        href: `/khoji-preview/research/${doc.slug}`,
        sectionLabel: doc.isAudit ? "Historical Audit (Held)" : `${doc.batch.replace(/_/g, " ")} (Draft)`,
        tags: [
          doc.batch.toLowerCase(),
          doc.isAudit ? "audit" : "draft",
          ...(doc.slug.includes("parallel-world-history")
            ? ["parallel-world-history"]
            : ["udasi-research"]),
        ],
      });
    }

    for (const targetId of doc.connectedEntityIds) {
      const target = entityMap.get(targetId);
      if (!target) continue;
      if (!target.documentSlugs.includes(doc.slug)) {
        target.documentSlugs.push(doc.slug);
      }
      addRelation({
        id: `rel-doc-${doc.slug}-${targetId}`,
        sourceId: docEntityId,
        targetId,
        relation: "documented-in",
        label: doc.isAudit ? "audited in" : "draft research link",
        evidenceClassification: doc.isAudit
          ? "scholarly_interpretation"
          : "unverified",
        verificationStatus: doc.verificationStatus,
        editorialApproval: doc.editorialApproval,
        sourceIds: [],
        impliesInfluence: false,
      });
    }
  }

  if (entityMap.has("doc-batch-03b-05i-audit-01-sumer-kailash-siddhas")) {
    addRelation({
      id: "rel-audit01-sumer-hub",
      sourceId: "doc-batch-03b-05i-audit-01-sumer-kailash-siddhas",
      targetId: "udasi-sumer-kailash",
      relation: "cited-in",
      label: "independent historical audit (12 findings + 6 assertions held)",
      evidenceClassification: "scholarly_interpretation",
      verificationStatus: "held",
      editorialApproval: "held",
      sourceIds: [],
      impliesInfluence: false,
    });
  }

  for (const hubId of ["udasi-sumer-kailash", "udasi-tibet-ladakh", "udasi-sikkim", "udasi-nepal", "udasi-uttarakhand"]) {
    if (entityMap.has("doc-batch-03b-05f-remaining-himalayan-claims-and-routes")) {
      addRelation({
        id: `rel-05f-${hubId}`,
        sourceId: "doc-batch-03b-05f-remaining-himalayan-claims-and-routes",
        targetId: hubId,
        relation: "associated-with",
        label: "Himalayan route register",
        evidenceClassification: "unverified",
        verificationStatus: "unreviewed",
        editorialApproval: "draft",
        sourceIds: [],
        impliesInfluence: false,
      });
    }
  }

  const parallelDocSlug = "batch-03b-05h-parallel-world-history-1469-1539";
  const periodAnchorId = "period-1469-1539-world";
  if (corpus.parallelWorldHistory.length > 0) {
    entityMap.set(periodAnchorId, {
      id: periodAnchorId,
      kind: "period",
      label: "Meanwhile in the World (1469–1539)",
      labelPa: "ਸਮਕਾਲੀ ਸੰਸਾਰ ਇਤਿਹਾਸ",
      aliases: ["Parallel World History", "1469–1539"],
      summary:
        "Chronological comparison window spanning Guru Nanak Dev Ji's lifetime (1469–1539) across 6 world regions. Classes C–F strictly never imply historical influence.",
      eraOrDate: "1469–1539 CE",
      startYear: 1469,
      endYear: 1539,
      evidenceClassification: "scholarly_interpretation",
      verificationStatus: "unreviewed",
      editorialApproval: "draft",
      sourceIds: [],
      documentSlugs: [parallelDocSlug],
      href: `/khoji-preview/research/${parallelDocSlug}`,
      sectionLabel: "Parallel World History (Draft)",
      tags: ["parallel-world-history", "period-1469-1539"],
    });

    addRelation({
      id: "rel-gn-period-1469-1539",
      sourceId: "guru-nanak",
      targetId: periodAnchorId,
      relation: "contemporary-with",
      label: "chronological window (1469–1539)",
      evidenceClassification: "scholarly_interpretation",
      verificationStatus: "unreviewed",
      editorialApproval: "draft",
      sourceIds: [],
      impliesInfluence: false,
      parallelClass: "E",
    });

    addRelation({
      id: "rel-doc-period-1469-1539",
      sourceId: `doc-${parallelDocSlug}`,
      targetId: periodAnchorId,
      relation: "documented-in",
      label: "46-row A–F timeline register",
      evidenceClassification: "unverified",
      verificationStatus: "unreviewed",
      editorialApproval: "draft",
      sourceIds: [],
      impliesInfluence: false,
    });

    const regionHubsAdded = new Set<WorldHistoryRegion>();
    for (const row of corpus.parallelWorldHistory) {
      const regHubId = `world-region-${row.region}`;
      if (!regionHubsAdded.has(row.region)) {
        regionHubsAdded.add(row.region);
        entityMap.set(regHubId, {
          id: regHubId,
          kind: "period",
          label: WORLD_HISTORY_REGION_LABELS[row.region],
          aliases: [row.region],
          summary: `1469–1539 parallel historical developments in ${WORLD_HISTORY_REGION_LABELS[row.region]}.`,
          eraOrDate: "1469–1539 CE",
          startYear: 1469,
          endYear: 1539,
          evidenceClassification: "unverified",
          verificationStatus: "unreviewed",
          editorialApproval: "draft",
          sourceIds: [],
          documentSlugs: [parallelDocSlug],
          href: `/khoji-preview/research/${parallelDocSlug}`,
          sectionLabel: "Parallel History Region",
          tags: ["parallel-world-history", row.region],
        });
        addRelation({
          id: `rel-period-reg-${row.region}`,
          sourceId: periodAnchorId,
          targetId: regHubId,
          relation: "contemporary-with",
          label: "same-period region",
          evidenceClassification: "scholarly_interpretation",
          verificationStatus: "unreviewed",
          editorialApproval: "draft",
          sourceIds: [],
          impliesInfluence: false,
          parallelClass: "E",
        });
      }

      const evId = `world-ev-${row.id}`;
      const pClass = row.parallelClass ?? "E";
      const isDirectOrNetwork = pClass === "A" || pClass === "B";
      entityMap.set(evId, {
        id: evId,
        kind: "event",
        label: row.title,
        aliases: [row.id.toUpperCase(), row.yearLabel, `Class ${pClass}`],
        summary: row.summary,
        eraOrDate: row.yearLabel,
        startYear: row.startYear,
        endYear: row.endYear,
        modernSiteName: row.modernLocation ?? null,
        coordinates: row.coordinates ?? null,
        evidenceClassification: isDirectOrNetwork
          ? "later_historical_evidence"
          : "unverified",
        verificationStatus: "unreviewed",
        editorialApproval: "draft",
        sourceIds: [],
        documentSlugs: [parallelDocSlug],
        href: `/khoji-preview/research/${parallelDocSlug}`,
        sectionLabel: `${WORLD_HISTORY_REGION_LABELS[row.region]} · Class ${pClass}`,
        tags: ["parallel-world-history", row.region, row.linkType, `class-${pClass.toLowerCase()}`],
      });

      addRelation({
        id: `rel-world-reg-${row.id}`,
        sourceId: regHubId,
        targetId: evId,
        relation: isDirectOrNetwork ? "associated-with" : "contemporary-with",
        label: `Class ${pClass} — ${PARALLEL_RELATION_LABELS[pClass]}`,
        evidenceClassification: isDirectOrNetwork
          ? "later_historical_evidence"
          : "unverified",
        verificationStatus: "unreviewed",
        editorialApproval: "draft",
        sourceIds: [],
        impliesInfluence: isDirectOrNetwork,
        parallelClass: pClass,
      });
    }
  }

  const himalayanAtlasRoutes: HistoricalAtlasRoute[] = (corpus.himalayanRoutes ?? [])
    .map((hr) => {
      const waypoints = HIMALAYAN_ROUTE_WAYPOINTS[hr.id] ?? [];
      if (waypoints.length < 2) return null;
      return {
        id: hr.id,
        name: hr.name,
        routeKind: "udasi_schematic" as const,
        periodLabel: hr.periodLabel,
        startYear: 1500,
        endYear: 1539,
        confidence: hr.confidence,
        uncertaintyNote: hr.uncertaintyNote,
        citation: hr.citation,
        sourceDocumentSlug: hr.sourceDocumentSlug,
        waypoints,
      };
    })
    .filter((r): r is NonNullable<typeof r> => Boolean(r));

  const atlasRoutes: HistoricalAtlasRoute[] = [
    ...(base.atlasRoutes ?? []),
    ...himalayanAtlasRoutes,
    ...HISTORICAL_TRADE_ROUTES,
  ];

  const normalizedImportedClaims = corpus.claims.map((c) => {
    const remappedIds = Array.from(
      new Set(
        c.entityIds.map((eid) => {
          if (eid.startsWith("doc-")) {
            const slug = eid.slice(4);
            const hubId = UDASI_SLUG_TO_HUB_ID.get(slug);
            if (hubId) return hubId;
          }
          return eid;
        })
      )
    );
    return { ...c, entityIds: remappedIds };
  });

  const mergedClaims = [...base.claims, ...normalizedImportedClaims].map(
    (c) => previewClaimOverrides.get(c.id) ?? c
  );

  const partialDataset: KnowledgeDataset = {
    ...base,
    scope: "preview",
    entities: Array.from(entityMap.values()),
    relations,
    claims: mergedClaims,
    documents: mergedDocs,
    parallelWorldHistory: corpus.parallelWorldHistory,
    regionalEssays: corpus.regionalEssays ?? [],
    comparativeThemes: corpus.comparativeThemes ?? [],
    parallelSources: corpus.parallelSources ?? [],
    pendingVerificationFlags: corpus.pendingVerificationFlags ?? [],
    atlasRoutes,
    historicalPolities: HISTORICAL_POLITIES_1469_1539,
    inventoryStats: corpus.inventoryStats,
  };

  const missingResearch = buildMissingResearchRegister();
  const verificationQueue = buildVerificationQueue(partialDataset).map(
    (item) => previewVerificationOverrides.get(item.id) ?? item
  );
  const periodCoverage = buildPeriodCoverage(partialDataset, missingResearch);
  const sikhStacksEssays = buildSikhStacksEditorialBriefs(partialDataset);

  return {
    ...partialDataset,
    missingResearch,
    verificationQueue,
    periodCoverage,
    sikhStacksEssays,
  };
}

export function getResearchDocumentBySlug(
  slug: string,
  allowPreview: boolean
): ResearchDocumentRecord | null {
  if (!allowPreview) {
    return null;
  }
  const corpus = loadImportedCorpus();
  if (!corpus) return null;
  const doc = corpus.documents.find((d) => d.slug === slug);
  if (!doc) return null;
  return previewDocumentOverrides.get(slug) ?? doc;
}

export function updatePreviewClaim(
  claimId: string,
  patch: ClaimUpdatePatch,
  actor: string
): HistoricalClaim | null {
  const dataset = getPreviewKnowledgeDataset();
  const existing = dataset.claims.find((c) => c.id === claimId);
  if (!existing) return null;
  const updated = applyClaimUpdate(existing, patch, actor);
  previewClaimOverrides.set(claimId, updated);
  return updated;
}

export function updatePreviewDocumentReview(
  slug: string,
  patch: DocumentReviewPatch,
  actor: string
): ResearchDocumentRecord | null {
  const dataset = getPreviewKnowledgeDataset();
  const existing = dataset.documents.find((d) => d.slug === slug);
  if (!existing) return null;
  const docClaims = dataset.claims.filter((c) => c.sourceDocumentSlug === slug);
  const updated = applyDocumentReviewUpdate(existing, docClaims, patch, actor);
  previewDocumentOverrides.set(slug, updated);
  return updated;
}

export function updatePreviewVerificationItem(
  itemId: string,
  patch: VerificationUpdatePatch,
  actor: string
): SourceVerificationItem | null {
  const dataset = getPreviewKnowledgeDataset();
  const existing = (dataset.verificationQueue ?? []).find((v) => v.id === itemId);
  if (!existing) return null;
  const updated = applyVerificationUpdate(existing, patch, actor);
  previewVerificationOverrides.set(itemId, updated);
  return updated;
}
