import "server-only";

import fs from "node:fs";
import path from "node:path";
import type {
  HistoricalPeriodCoverage,
  KnowledgeDataset,
  MissingResearchRecord,
  ResearchDocumentRecord,
  SikhStacksEssayDraft,
  SourceInspectionStatus,
  SourceVerificationItem,
} from "@/lib/knowledge/schema";

/**
 * The missing-research register, open source questions and essay outlines are unpublished
 * editorial notes. They live beside the private corpus, outside Git, in `editorial-notes.json`
 * (`KHOJI_PRIVATE_CORPUS_DIR`, or `data/private/khoji-research/`). Without that file every
 * list here is empty, which is always the case on the public site.
 */
interface EditorialNotes {
  missingResearch: MissingResearchRecord[];
  verificationItems: (SourceVerificationItem & { claimsFromDocument?: string })[];
  periods: Pick<HistoricalPeriodCoverage, "id" | "periodLabel" | "years" | "statusLabel" | "openBlockers" | "summary">[];
  sikhStacksEssays: Omit<SikhStacksEssayDraft, "status">[];
}

const NO_NOTES: EditorialNotes = { missingResearch: [], verificationItems: [], periods: [], sikhStacksEssays: [] };

function loadEditorialNotes(): EditorialNotes {
  try {
    const dir = process.env.KHOJI_PRIVATE_CORPUS_DIR?.trim() || path.join(process.cwd(), "data/private/khoji-research");
    const file = path.join(dir, "editorial-notes.json");
    if (!fs.existsSync(file)) return NO_NOTES;
    const notes = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<EditorialNotes>;
    const list = <T,>(value: T[] | undefined): T[] => (Array.isArray(value) ? value : []);
    return {
      missingResearch: list(notes.missingResearch),
      verificationItems: list(notes.verificationItems),
      periods: list(notes.periods),
      sikhStacksEssays: list(notes.sikhStacksEssays),
    };
  } catch {
    return NO_NOTES;
  }
}

/** Research is missing only while none of its files is in the corpus, so an older notes file cannot report it again. */
export function buildMissingResearchRegister(documents: Pick<ResearchDocumentRecord, "filename">[] = []): MissingResearchRecord[] {
  return loadEditorialNotes().missingResearch.filter((m) => {
    const batch = m.id.match(/^missing-(batch-\d\d[a-z]?(?:-\d\d)?)(?:-|$)/)?.[1];
    return !batch || !documents.some((d) => d.filename.startsWith(`${batch.replaceAll("-", "_")}_`));
  });
}

/**
 * Builds the Independent Source Verification Queue.
 * Epistemological rule: ZERO items start as `directly_inspected`.
 */
export function buildVerificationQueue(
  dataset: KnowledgeDataset,
  importedItems: SourceVerificationItem[] = []
): SourceVerificationItem[] {
  const queue: SourceVerificationItem[] = [];

  // 1. Parallel World History sources
  for (const src of dataset.parallelSources ?? []) {
    const needsInternalCheck = /internal knowledge requiring verification|unverified/i.test(
      src.inspectionStatus
    );
    const initialStatus: SourceInspectionStatus = needsInternalCheck
      ? "not_yet_inspected"
      : "partially_inspected";

    const supportedClaimIds = dataset.parallelWorldHistory
      .filter((ev) => (ev.sourceCodes ?? []).includes(src.code.toUpperCase()))
      .map((ev) => ev.id.toUpperCase());

    queue.push({
      id: `vq-${src.code.toLowerCase()}`,
      workstream: "parallel_world_history_30",
      code: src.code,
      author: src.author,
      work: src.work,
      edition: src.edition || "Edition pending verification",
      passageOrLocator: src.locator || "Locator pending verification",
      directUrl: src.url,
      inspectionStatus: initialStatus,
      supportedClaimIds,
      remainingUncertainties: `${src.inspectionStatus}. ${src.limitations}`.trim(),
      inspectorNotes: null,
      inspectedAt: null,
      inspectedBy: null,
      revisionHistory: [],
    });
  }

  // 2. Himalayan route register
  const himalayanRoutes = (dataset.atlasRoutes ?? []).filter(
    (r) => r.routeKind === "udasi_schematic" && r.id.startsWith("route-h05f-")
  );

  for (const route of himalayanRoutes) {
    queue.push({
      id: `vq-${route.id}`,
      workstream: "himalayan_part_6_routes",
      code: route.name.split(":")[0]?.trim() || route.id.toUpperCase(),
      author: "Historical route register (draft)",
      work: route.name,
      edition: "Pending live GIS & primary itinerary verification",
      passageOrLocator: route.waypoints.map((w) => w.label).join(" → "),
      directUrl: null,
      inspectionStatus: "not_yet_inspected",
      supportedClaimIds: [route.id.toUpperCase()],
      remainingUncertainties: route.uncertaintyNote,
      inspectorNotes: null,
      inspectedAt: null,
      inspectedBy: null,
      revisionHistory: [],
    });
  }

  // 3. Open gaps recorded inside imported batches, then open questions from the private notes
  queue.push(...importedItems);
  for (const { claimsFromDocument, ...item } of loadEditorialNotes().verificationItems) {
    queue.push({
      ...item,
      supportedClaimIds: claimsFromDocument
        ? dataset.claims
            .filter((c) => c.sourceDocumentSlug === claimsFromDocument)
            .map((c) => c.sourceClaimRef || c.id)
        : item.supportedClaimIds,
    });
  }

  return queue;
}

/**
 * Real-count historical coverage dashboard.
 * Strictly ZERO fabricated completion percentages.
 */
export function buildPeriodCoverage(
  dataset: KnowledgeDataset,
  missingResearch: MissingResearchRecord[]
): HistoricalPeriodCoverage[] {
  const drafts = dataset.documents.filter((d) => !d.isAudit).length;

  return loadEditorialNotes().periods.map((p) => {
    const [from, to] = p.years.match(/\d{4}/g)?.map(Number) ?? [0, 0];
    // A dossier belongs to the period of Guru Nanak Dev Ji unless its record names another.
    const docs = dataset.documents.filter((d) => (d.periodId ?? "period-1469-1539") === p.id);
    const approved = docs.filter((d) => d.editorialApproval === "approved").length;
    const slugs = new Set(docs.map((d) => d.slug));
    const isLife = p.id === "period-1469-1539";
    const isLater = p.id === "period-1539-1708";
    const start = isLater ? from + 1 : from;
    const end = p.id === "period-1300-1469" ? to - 1 : to;
    return {
      ...p,
      summary: p.summary
        .replace("{draftDossiers}", String(drafts))
        .replace("{totalWords}", dataset.inventoryStats.totalWordCount.toLocaleString("en-GB")),
      dedicatedDossiers: docs.length,
      approvedDossiers: approved,
      draftOrHeldDossiers: docs.length - approved,
      baselineEntities: dataset.entities.filter(
        (e) => e.startYear !== null && e.startYear >= start && e.startYear <= end
      ).length,
      indexedClaims: isLater
        ? dataset.claims.filter((c) => c.sourceDocumentSlug === null).length
        : dataset.claims.filter((c) => c.sourceDocumentSlug && slugs.has(c.sourceDocumentSlug)).length,
      missingBatches: isLife ? missingResearch.map((m) => m.item) : [],
    };
  });
}

/**
 * SikhStacks essay outlines from the private notes.
 * Every essay stays blocked (`outline_blocked_pending_source_approval`) until its dossiers are approved.
 */
export function buildSikhStacksEditorialBriefs(
  dataset: KnowledgeDataset
): SikhStacksEssayDraft[] {
  const docApproved = (slug: string) =>
    dataset.documents.find((d) => d.slug === slug)?.editorialApproval === "approved";
  return loadEditorialNotes().sikhStacksEssays.map((essay) => ({
    ...essay,
    status: essay.prerequisiteDocSlugs.every(docApproved)
      ? "ready_for_drafting"
      : "outline_blocked_pending_source_approval",
  }));
}
