/**
 * Canonical normalized schema for LearnSikhi's Khoji Research Platform & Foundations bridge.
 *
 * Epistemological & editorial discipline:
 * - Editorial approval (`draft` | `held` | `approved`) is strictly separated from
 *   historical certainty (`EvidenceClassification`) and audit state (`VerificationStatus`).
 * - An approved essay may discuss traditional or disputed accounts as long as their
 *   uncertainty classification and source caveats remain visible.
 * - AI-generated citations are never automatically promoted to verified historical evidence.
 * - Chronological coincidence (`contemporary-with`) never implies documented influence.
 */

export type CanonicalId = string;

export type EditorialApproval = "draft" | "held" | "approved";

export type ParallelRelationClass = "A" | "B" | "C" | "D" | "E" | "F";

export const PARALLEL_RELATION_LABELS: Record<ParallelRelationClass, string> = {
  A: "Documented direct historical connection",
  B: "Documented wider historical network",
  C: "Shared historical conditions",
  D: "Thematic comparison (not direct influence)",
  E: "Chronological coincidence (not historical influence)",
  F: "Speculative or unsupported connection",
};

export type ClaimAuditStatus =
  | "unaudited"
  | "verified"
  | "held-for-review"
  | "correction-proposed";

export type EvidenceClassification =
  | "contemporary_evidence"
  | "later_historical_evidence"
  | "traditional_account"
  | "scholarly_interpretation"
  | "disputed"
  | "unverified";

export type VerificationStatus =
  | "unreviewed"
  | "in_review"
  | "verified"
  | "flagged_erratum"
  | "held";

export type DatePrecision =
  | "exact_date"
  | "exact_year"
  | "decade"
  | "century"
  | "approximate"
  | "disputed"
  | "undated";

export type EntityKind =
  | "guru"
  | "person"
  | "place"
  | "site"
  | "event"
  | "period"
  | "work"
  | "concept"
  | "term"
  | "exhibition"
  | "publication";

export type RelationType =
  | "born-at"
  | "lived-at"
  | "founded"
  | "visited-tradition"
  | "associated-with"
  | "commemorated-by"
  | "succeeded-by"
  | "taught-about"
  | "defined-in"
  | "cited-in"
  | "documented-in"
  | "contemporary-with"
  | "related-idea";

export type WorldHistoryRegion =
  | "punjab-south-asia"
  | "europe"
  | "middle-east-central-asia"
  | "east-southeast-asia"
  | "africa"
  | "americas";

export type WorldHistoryDomain =
  | "religion"
  | "philosophy"
  | "science"
  | "political-institutions"
  | "economic-systems"
  | "social-inequality"
  | "human-wellbeing";

export type ClaimRevisionEntry = {
  at: string;
  actor: string;
  note: string;
  previousVerificationStatus?: VerificationStatus;
  nextVerificationStatus?: VerificationStatus;
  previousEvidenceClassification?: EvidenceClassification;
  nextEvidenceClassification?: EvidenceClassification;
  previousEditorialApproval?: EditorialApproval;
  nextEditorialApproval?: EditorialApproval;
};

export interface HistoricalClaim {
  id: CanonicalId;
  assertion: string;
  personalityIds: CanonicalId[];
  locationIds: CanonicalId[];
  eventIds: CanonicalId[];
  entityIds: CanonicalId[];
  earliestYear: number | null;
  latestYear: number | null;
  dateLabel: string;
  datePrecision: DatePrecision;
  uncertaintyNote?: string | null;
  supportingSourceIds: CanonicalId[];
  contradictingSourceIds: CanonicalId[];
  evidenceClassification: EvidenceClassification;
  verificationStatus: VerificationStatus;
  editorialApproval: EditorialApproval;
  sourceDocumentSlug?: string | null;
  sourceClaimRef?: string | null;
  auditStatus?: ClaimAuditStatus;
  reviewerNotes?: string | null;
  revisionHistory: ClaimRevisionEntry[];
  aiGeneratedCitation: boolean;
}

export type CoordinatePrecision =
  | "exact_site"
  | "approximate_region"
  | "disputed_location"
  | "symbolic_geography";

export interface GeoCoordinate {
  lat: number;
  lon: number;
  precision: CoordinatePrecision;
  modernName?: string | null;
  uncertaintyNote?: string | null;
}

export interface CanonicalEntity {
  /** Set in the public edition, where a chapter’s address no longer says which topic it belongs to. */
  topicId?: string;
  id: CanonicalId;
  kind: EntityKind;
  label: string;
  labelPa?: string | null;
  aliases: string[];
  summary: string;
  eraOrDate?: string | null;
  startYear: number | null;
  endYear: number | null;
  modernSiteName?: string | null;
  coordinates?: GeoCoordinate | null;
  evidenceClassification: EvidenceClassification;
  verificationStatus: VerificationStatus;
  editorialApproval: EditorialApproval;
  sourceIds: CanonicalId[];
  documentSlugs: string[];
  href?: string | null;
  sectionLabel?: string | null;
  tags: string[];
}

export interface KnowledgeRelation {
  id: CanonicalId;
  sourceId: CanonicalId;
  targetId: CanonicalId;
  relation: RelationType;
  label: string;
  evidenceClassification: EvidenceClassification;
  verificationStatus: VerificationStatus;
  editorialApproval: EditorialApproval;
  sourceIds: CanonicalId[];
  /** Strictly false for temporal coincidence or thematic parallel edges (`contemporary-with`, `D`, `E`, `F`). */
  impliesInfluence: boolean;
  parallelClass?: ParallelRelationClass | null;
  disputeNote?: string | null;
  /** The incoming graph this link was added from, the research's own word for it, and the source it names. */
  origin?: string;
  researchType?: string;
  sourceRef?: string | null;
}

export interface CanonicalSource {
  id: CanonicalId;
  title: string;
  author?: string | null;
  classification: "primary" | "secondary" | "tertiary" | "web-locator";
  yearOrEdition?: string | null;
  url?: string | null;
  locator?: string | null;
  provenanceNote?: string | null;
  editorialApproval: EditorialApproval;
  /** Every place the chapters cite this work. One work is one source, however often it is cited. */
  citations?: SourceCitation[];
}

/** A flow that came as a dataset beside a chapter. It never holds an amount: the importer refuses one that does. */
export interface ResearchDiagram {
  id: string;
  documentSlug: string;
  file: string;
  order: number;
  name: string;
  nodes: { id: string; label: string; category: string; layer: string }[];
  edges: { source: string; target: string; relation: string; layer: string }[];
  layers: Record<string, string>;
}

export interface SourceCitation {
  ref: string;
  /** The work as this chapter’s own register writes it. */
  title?: string;
  author?: string | null;
  documentSlug: string;
  locator: string | null;
  urls: string[];
  inspection: string | null;
  establishes: string | null;
}

export type CorrectionDecision = "proposed" | "accepted" | "rejected" | "needs_investigation" | "awaiting_verification";

export interface CorrectionPassage {
  text: string;
  /** How often the words stand in the chapter. Only a passage found exactly once can be replaced. */
  count: number;
  start: number;
  end: number;
}

export interface CorrectionHistoryEntry {
  at: string;
  actor: string;
  action: string;
  decision: CorrectionDecision;
  replacement: string | null;
  note: string | null;
}

/** A correction proposed by an audit. It never changes the original chapter. */
export interface EditorialCorrection {
  id: string;
  /** “confirmation”: an audit checked this and found nothing to change. */
  kind: "error" | "question" | "improvement" | "confirmation";
  auditIds: string[];
  registerSlug: string;
  auditSlug: string | null;
  documentSlug: string | null;
  section: string | null;
  originalPassage: string | null;
  passages: CorrectionPassage[];
  problem: string | null;
  proposedReplacement: string | null;
  /** True when the replacement is the new wording itself, not an instruction to an editor. */
  replacementIsText: boolean;
  evidence: string | null;
  evidenceUrls: string[];
  evidenceAvailability: "linked" | "partly" | "not-available" | "none-given";
  evidenceBarrier: string | null;
  closureAction: string | null;
  outstandingId: string | null;
  priority: "P0" | "P1" | "P2" | "P3";
  registerStatus: string | null;
  claimIds: string[];
  claimRefs: string[];
  touchesGurbani: boolean;
  /** Set by the founder's decisions; an import never sets these. */
  decision?: CorrectionDecision;
  replacement?: string | null;
  placeInText?: boolean;
  decisionNote?: string | null;
  history?: CorrectionHistoryEntry[];
  proposalChanged?: boolean;
  /** The consolidated groups (REC-001 to REC-035) this item belongs to, and what the consolidated list says of it. */
  groupIds?: string[];
  consolidated?: { status: string; humanApproved: boolean; humanApproval: string; stream: string; target: string; writtenGroup: string; summary: string };
  /** A range written out: every group in it, and every item in each group. */
  expansion?: { groupId: string; items: { id: string; documentSlug: string | null }[] }[];
  /** One item that covers several chapters has a part for each; a part names its item. */
  partIds?: string[];
  partOf?: string;
  /** Gurbani that a person must check and approve before anything may use it. */
  awaitingHumanApproval?: boolean;
  stagingFile?: string;
}

export interface CorrectionGroup {
  id: string; sourceIds: string; document: string; severity: string; classification: string; issue: string; action: string; overlap: string; status: string; educatorDecision: string | null; itemIds: string[];
}

/** A corrected copy someone prepared for a person to approve. It stands beside the chapter and never replaces it. */
export interface StagingCopy {
  documentSlug: string; filename: string; sha256: string; originalSha256: string; bytes: number; markdown: string; humanApproved: false; correctionIds: string[]; awaitingApproval: string[]; changed: { removed: string[]; added: string[] }; touchesGurbani: boolean;
}

export interface ResearchVisualAsset {
  id: string;
  ref: string;
  title: string;
  creator: string;
  pageUrl: string | null;
  dimensions: string;
  licence: string;
  limitation: string;
  classHeading: string;
  documentSlug: string;
  /** “blocked”: never to be used. “held”: rights not cleared. “eligible”: rated reusable by the research, cleared by nobody yet. */
  clearance?: "blocked" | "held" | "eligible";
  clearanceNote?: string;
}

export interface ResearchLevelSection {
  level: 1 | 2 | 3 | 4 | 5;
  title: string;
  markdown: string;
  wordCount: number;
}

export interface ResearchGurbaniRef {
  id: string;
  ang?: number | null;
  locator: string;
  excerpt: string;
  note?: string | null;
}

export interface ResearchTocItem {
  id: string;
  level: 1 | 2 | 3;
  title: string;
}

export interface ParallelWorldHistoryEntry {
  id: string;
  yearLabel: string;
  startYear: number | null;
  endYear: number | null;
  region: WorldHistoryRegion;
  domain: WorldHistoryDomain | "general";
  title: string;
  summary: string;
  linkType: "chronological_coincidence" | "documented_influence";
  parallelClass: ParallelRelationClass;
  sourceNote?: string | null;
  sourceDocumentSlug: string;
  modernLocation?: string | null;
  periodWindow?: string | null;
  keyIndividuals?: string[];
  sourceCodes?: string[];
  disputeNote?: string | null;
  kgTags?: string[];
  themeIds?: string[];
  /** The columns of the comparison this event belongs to; one event can touch two regions. */
  lanes?: string[];
  coordinates?: GeoCoordinate | null;
}

export interface ParallelRegionalEssay {
  id: string;
  index: number;
  title: string;
  region: WorldHistoryRegion | "global";
  summary: string;
  markdown: string;
  wordCount: number;
  sourceDocumentSlug: string;
}

export interface ParallelComparativeTheme {
  id: string;
  code: string;
  title: string;
  sikhContext: string;
  globalParallels: string;
  parallelClasses: ParallelRelationClass[];
  classificationRaw: string;
  explanation: string;
  relatedEventIds: string[];
}

export interface ParallelSourceRecord {
  id: string;
  code: string;
  author: string;
  work: string;
  edition: string;
  locator: string;
  url: string | null;
  inspectionStatus: string;
  establishes: string;
  limitations: string;
}

export interface AtlasRouteWaypoint {
  lat: number;
  lon: number;
  label: string;
  entityId?: string | null;
}

export interface HistoricalAtlasRoute {
  id: string;
  name: string;
  namePa?: string | null;
  routeKind: "udasi_schematic" | "guru_journey_schematic" | "historical_trade_route";
  periodLabel: string;
  startYear: number;
  endYear: number;
  confidence: "documented_corridor" | "traditional_schematic" | "disputed_corridor";
  uncertaintyNote: string;
  citation: string;
  sourceDocumentSlug?: string | null;
  waypoints: AtlasRouteWaypoint[];
}

/** A journey as a tradition tells it, for study. Its places are records of the research; the order is one telling. */
export interface StudyJourney {
  id: string;
  name: string;
  namePa?: string | null;
  /** “tradition”: told in the Janamsakhis. “disputed”: shown place by place, with no line between. */
  standing: "tradition" | "disputed";
  caution: string;
  /** Record ids, in the order one tradition gives. */
  stops: { id: string; note?: string | null }[];
  otherTellings?: { source: string; text: string }[];
}

export interface HistoricalPolityZone {
  id: string;
  name: string;
  namePa?: string | null;
  region: WorldHistoryRegion;
  startYear: number;
  endYear: number;
  periodLabel: string;
  summary: string;
  uncertaintyNote: string;
  sourceNote: string;
  colorLight: string;
  colorDark: string;
  /** Approximate c. 1469–1539 sphere ring as [lat, lon] pairs — never modern borders. */
  polygon: [number, number][];
}

export interface DocumentReviewHistoryEntry {
  at: string;
  actor: string;
  note: string;
  previousApproval: EditorialApproval;
  nextApproval: EditorialApproval;
  previousVerification: VerificationStatus;
  nextVerification: VerificationStatus;
}

export type SourceInspectionStatus =
  | "not_yet_inspected"
  | "partially_inspected"
  | "directly_inspected"
  | "erratum_confirmed"
  | "unresolved";

export type VerificationQueueWorkstream =
  | "parallel_world_history_30"
  | "himalayan_audit_02"
  | "himalayan_part_6_routes"
  | "pakpattan_ang_1384"
  | "foundations_gurbani_6"
  | "bhai_gurdas_kabitt_100"
  | "batches_01_02_open_gaps"
  | "himalayan_outstanding_evidence"
  | "dossier_open_questions";

export interface SourceVerificationItem {
  id: string;
  workstream: VerificationQueueWorkstream;
  code: string;
  author: string;
  work: string;
  edition: string;
  passageOrLocator: string;
  directUrl: string | null;
  inspectionStatus: SourceInspectionStatus;
  supportedClaimIds: string[];
  remainingUncertainties: string;
  inspectorNotes: string | null;
  inspectedAt: string | null;
  inspectedBy: string | null;
  revisionHistory: {
    at: string;
    actor: string;
    status: SourceInspectionStatus;
    note: string;
  }[];
}

export interface MissingResearchRecord {
  id: string;
  item: string;
  scope: string;
  status: "missing";
  locationsSearched: string[];
  excludedUnrelatedArtefacts: string[];
  supportingArtefactsFound: string[];
  guidance: string;
}

export interface HistoricalPeriodCoverage {
  id: string;
  periodLabel: string;
  years: string;
  statusLabel: string;
  dedicatedDossiers: number;
  approvedDossiers: number;
  draftOrHeldDossiers: number;
  baselineEntities: number;
  indexedClaims: number;
  missingBatches: string[];
  openBlockers: string[];
  summary: string;
}

export interface SikhStacksEssayDraft {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  status:
    | "outline_blocked_pending_source_approval"
    | "ready_for_drafting"
    | "editorial_review";
  prerequisiteDocSlugs: string[];
  prerequisiteVerificationIds: string[];
  linkedEntityIds: string[];
  linkedThemeCodes: string[];
  sections: {
    establishedEvidence: string;
    sikhTeachingsAndGurbani: string;
    historicalContext: string;
    comparativeInterpretation: string;
    chronologicalCoincidence: string;
    documentedInfluence: string;
    modernRelevance: string;
  };
  antiSuperiorityGuardrail: string;
  reviewerNotes: string | null;
}

export const SOURCE_INSPECTION_META: Record<
  SourceInspectionStatus,
  { label: string; shortLabel: string }
> = {
  not_yet_inspected: { label: "Not Yet Inspected", shortLabel: "Not Inspected" },
  partially_inspected: { label: "Partially Inspected", shortLabel: "Partial" },
  directly_inspected: { label: "Directly Inspected", shortLabel: "Inspected" },
  erratum_confirmed: { label: "Erratum Confirmed", shortLabel: "Erratum" },
  unresolved: { label: "Unresolved — Check Required", shortLabel: "Unresolved" },
};

export const VERIFICATION_WORKSTREAM_META: Record<
  VerificationQueueWorkstream,
  { label: string; shortLabel: string }
> = {
  parallel_world_history_30: {
    label: "30 Parallel World History Sources (05h)",
    shortLabel: "05h Sources",
  },
  himalayan_audit_02: {
    label: "Himalayan Audit 02 — Tibet, Ladakh & Pathar Sahib",
    shortLabel: "Audit 02 (Ladakh)",
  },
  himalayan_part_6_routes: {
    label: "Himalayan Part 6 Routes & Geographical Claims",
    shortLabel: "Part 6 Routes",
  },
  pakpattan_ang_1384: {
    label: "Pakpattan Ang 1384 Erratum",
    shortLabel: "Ang 1384 Erratum",
  },
  foundations_gurbani_6: {
    label: "Flagged Foundations SGGS Gurbani Lines (5)",
    shortLabel: "Foundations SGGS",
  },
  bhai_gurdas_kabitt_100: {
    label: "Bhai Gurdas Kabitt 100 (Kabitt Savaiye)",
    shortLabel: "Kabitt 100",
  },
  batches_01_02_open_gaps: {
    label: "Open gaps recorded in Batches 01 and 02",
    shortLabel: "Batches 01–02 Gaps",
  },
  himalayan_outstanding_evidence: {
    label: "Himalayan audits: evidence still to be found or opened",
    shortLabel: "Outstanding evidence",
  },
  dossier_open_questions: {
    label: "Open questions recorded in the chapters",
    shortLabel: "Chapter questions",
  },
};

export interface DocumentReviewPatch {
  editorialApproval?: EditorialApproval;
  verificationStatus?: VerificationStatus;
  reviewerNotes?: string | null;
}

export interface VerificationUpdatePatch {
  inspectionStatus?: SourceInspectionStatus;
  edition?: string;
  passageOrLocator?: string;
  inspectorNotes?: string | null;
}

export interface ResearchDocumentRecord {
  topicId?: string;
  slug: string;
  filename: string;
  driveFileId?: string | null;
  batch: `Batch_${string}` | "Historical_Audit" | "Local_Report";
  /** The coverage period this dossier belongs to. Without one it counts towards 1469–1539. */
  periodId?: string;
  title: string;
  subtitle?: string | null;
  byteCount: number;
  wordCount: number;
  whitespaceWordCount?: number;
  hyphenSplitWordCount?: number;
  sha256: string;
  editorialApproval: EditorialApproval;
  verificationStatus: VerificationStatus;
  isAudit: boolean;
  openFlags: string[];
  hasErratum: boolean;
  summary: string;
  fullMarkdown: string;
  toc?: ResearchTocItem[];
  levels: ResearchLevelSection[];
  evidenceRegisterMarkdown?: string | null;
  gurbaniReferences: ResearchGurbaniRef[];
  sourceComparisonsMarkdown?: string | null;
  footnotesMarkdown?: string | null;
  investigationQuestions: string[];
  relatedWorldHistory: ParallelWorldHistoryEntry[];
  connectedEntityIds: CanonicalId[];
  claimIds: CanonicalId[];
  sourceIds: CanonicalId[];
  duplicateMatches: string[];
  revisionHistory: { at: string; actor: string; note: string }[];
  reviewerNotes?: string | null;
  approvalHistory?: DocumentReviewHistoryEntry[];
  importedAt: string;
  /** When this file first came in. A later import does not change it. */
  addedAt?: string;
  /** How this text came to exist, when that matters to a reader, such as a reconstruction. */
  provenanceNote?: string | null;
  /** The heading inside the file, when readers see a shorter title. */
  originalTitle?: string;
  /** A register or other working text, not a chapter to read. */
  registerOnly?: boolean;
  /** The chapters an expansion adds to, and the expansions a chapter has. */
  extendsSlugs?: string[];
  expansionSlugs?: string[];
  /** The chapter an audit checks, and the audits a chapter has. */
  auditsSlug?: string | null;
  auditSlugs?: string[];
  supersededBy?: string | null;
}

export interface KnowledgeDataset {
  schemaVersion: "1.0.0";
  scope: "public" | "preview";
  generatedAt: string;
  entities: CanonicalEntity[];
  relations: KnowledgeRelation[];
  claims: HistoricalClaim[];
  sources: CanonicalSource[];
  documents: ResearchDocumentRecord[];
  parallelWorldHistory: ParallelWorldHistoryEntry[];
  regionalEssays?: ParallelRegionalEssay[];
  comparativeThemes?: ParallelComparativeTheme[];
  parallelSources?: ParallelSourceRecord[];
  pendingVerificationFlags?: string[];
  atlasRoutes?: HistoricalAtlasRoute[];
  historicalPolities?: HistoricalPolityZone[];
  verificationQueue?: SourceVerificationItem[];
  missingResearch?: MissingResearchRecord[];
  periodCoverage?: HistoricalPeriodCoverage[];
  sikhStacksEssays?: SikhStacksEssayDraft[];
  corrections?: EditorialCorrection[];
  correctionGroups?: CorrectionGroup[];
  stagingCopies?: StagingCopy[];
  mergeLedger?: import("@/lib/knowledge/additive-merge").MergeLedger;
  visualAssets?: ResearchVisualAsset[];
  /** Dated claims and records that stand beside the world events, with their columns. */
  diagrams?: ResearchDiagram[];
  journeys?: StudyJourney[];
  timeline?: { claims: Record<string, string[]>; entities: Record<string, string[]> };
  inventoryStats: {
    draftDocuments: number;
    draftBytes: number;
    auditDocuments: number;
    auditBytes: number;
    totalWordCount: number;
    whitespaceWordCount?: number;
    hyphenSplitWordCount?: number;
    duplicatePairs: number;
  };
}

export const EVIDENCE_CLASSIFICATION_META: Record<
  EvidenceClassification,
  { label: string; shortLabel: string; description: string }
> = {
  contemporary_evidence: {
    label: "Contemporary Evidence",
    shortLabel: "Contemporary",
    description: "Attested in records produced during or immediately after the period.",
  },
  later_historical_evidence: {
    label: "Later Historical Evidence",
    shortLabel: "Later Historical",
    description: "Recorded in chronicles, inscriptions, or documents produced after the period.",
  },
  traditional_account: {
    label: "Traditional Account",
    shortLabel: "Tradition",
    description: "Preserved in Janamsakhi, oral, or community devotional traditions.",
  },
  scholarly_interpretation: {
    label: "Scholarly Interpretation",
    shortLabel: "Interpretation",
    description: "Analytical synthesis or hypothesis proposed by historians.",
  },
  disputed: {
    label: "Disputed",
    shortLabel: "Disputed",
    description: "Significant chronological, textual, or historical disagreement across sources.",
  },
  unverified: {
    label: "Unverified",
    shortLabel: "Unverified",
    description: "Draft assertion awaiting primary source inspection or independent review.",
  },
};

export const VERIFICATION_STATUS_META: Record<
  VerificationStatus,
  { label: string; shortLabel: string }
> = {
  unreviewed: { label: "Unreviewed Draft", shortLabel: "Unreviewed" },
  in_review: { label: "In Review", shortLabel: "In Review" },
  verified: { label: "Verified by Reviewer", shortLabel: "Verified" },
  flagged_erratum: { label: "Erratum Flagged", shortLabel: "Erratum" },
  held: { label: "Held for Review", shortLabel: "Held" },
};

export const EDITORIAL_APPROVAL_META: Record<
  EditorialApproval,
  { label: string; shortLabel: string }
> = {
  draft: { label: "Draft — Unpublished", shortLabel: "Draft" },
  held: { label: "Held — Pending Audit", shortLabel: "Held" },
  approved: { label: "Approved for Public Reading", shortLabel: "Approved" },
};

/** Warm gold-anchored constellation palette inspired by Manglacharan & Obsidian Graph View. */
export const ENTITY_KIND_META: Record<
  EntityKind,
  { label: string; shortLabel: string; colorLight: string; colorDark: string }
> = {
  guru: { label: "Guru Sahibaan", shortLabel: "Gurus", colorLight: "#B5840E", colorDark: "#F2C94C" },
  person: { label: "Personalities", shortLabel: "People", colorLight: "#C49228", colorDark: "#E5B84B" },
  place: { label: "Historical Places", shortLabel: "Places", colorLight: "#9E8242", colorDark: "#D1B46C" },
  site: { label: "Gurdwaras & Sites", shortLabel: "Sites", colorLight: "#6E7E5F", colorDark: "#A3B891" },
  event: { label: "Historical Events", shortLabel: "Events", colorLight: "#4C6B8A", colorDark: "#88A9CC" },
  period: { label: "Periods & Context", shortLabel: "Periods", colorLight: "#6D6885", colorDark: "#AAA4C4" },
  work: { label: "Granths & Sources", shortLabel: "Works", colorLight: "#8C6A4A", colorDark: "#C4A07B" },
  concept: { label: "Core Concepts", shortLabel: "Concepts", colorLight: "#B07C2E", colorDark: "#DFAB5B" },
  term: { label: "Gurbani Terms", shortLabel: "Terms", colorLight: "#A36B42", colorDark: "#D49B6E" },
  exhibition: { label: "Exhibits & Media", shortLabel: "Exhibits", colorLight: "#9C7A3C", colorDark: "#CFAF6E" },
  publication: { label: "Research & Audits", shortLabel: "Research", colorLight: "#5B6E8C", colorDark: "#93A8CC" },
};

export const WORLD_HISTORY_REGION_LABELS: Record<WorldHistoryRegion, string> = {
  "punjab-south-asia": "Punjab & South Asia",
  europe: "Europe",
  "middle-east-central-asia": "Middle East & Central Asia",
  "east-southeast-asia": "East & Southeast Asia",
  africa: "Africa",
  americas: "The Americas",
};

export const VALID_EVIDENCE_CLASSIFICATIONS = new Set<EvidenceClassification>([
  "contemporary_evidence",
  "later_historical_evidence",
  "traditional_account",
  "scholarly_interpretation",
  "disputed",
  "unverified",
]);

export const VALID_VERIFICATION_STATUSES = new Set<VerificationStatus>([
  "unreviewed",
  "in_review",
  "verified",
  "flagged_erratum",
  "held",
]);

export const VALID_EDITORIAL_APPROVALS = new Set<EditorialApproval>([
  "draft",
  "held",
  "approved",
]);

export const VALID_RELATION_TYPES = new Set<RelationType>([
  "born-at",
  "lived-at",
  "founded",
  "visited-tradition",
  "associated-with",
  "commemorated-by",
  "succeeded-by",
  "taught-about",
  "defined-in",
  "cited-in",
  "documented-in",
  "contemporary-with",
  "related-idea",
]);

export interface ClaimUpdatePatch {
  evidenceClassification?: EvidenceClassification;
  verificationStatus?: VerificationStatus;
  editorialApproval?: EditorialApproval;
  reviewerNotes?: string | null;
  uncertaintyNote?: string | null;
  supportingSourceIds?: CanonicalId[];
  contradictingSourceIds?: CanonicalId[];
}

export function canPromoteCitation(
  claim: HistoricalClaim,
  nextVerificationStatus: VerificationStatus,
  actor: string
): { allowed: boolean; reason?: string } {
  if (nextVerificationStatus !== "verified") {
    return { allowed: true };
  }
  if (!actor || !actor.trim()) {
    return {
      allowed: false,
      reason: "Human reviewer identity is required to mark a claim verified.",
    };
  }
  if (claim.aiGeneratedCitation) {
    return {
      allowed: false,
      reason:
        "AI-generated citations cannot be automatically promoted to verified historical evidence without replacing them with human-inspected sources.",
    };
  }
  if (claim.supportingSourceIds.length === 0) {
    return {
      allowed: false,
      reason: "At least one supporting historical source is required before verification.",
    };
  }
  return { allowed: true };
}

export function applyClaimUpdate(
  claim: HistoricalClaim,
  patch: ClaimUpdatePatch,
  actor: string,
  timestamp = new Date().toISOString()
): HistoricalClaim {
  const cleanActor = actor.trim() || "preview-reviewer";
  if (
    patch.evidenceClassification &&
    !VALID_EVIDENCE_CLASSIFICATIONS.has(patch.evidenceClassification)
  ) {
    throw new Error(`Invalid evidence classification: ${patch.evidenceClassification}`);
  }
  if (
    patch.verificationStatus &&
    !VALID_VERIFICATION_STATUSES.has(patch.verificationStatus)
  ) {
    throw new Error(`Invalid verification status: ${patch.verificationStatus}`);
  }
  if (
    patch.editorialApproval &&
    !VALID_EDITORIAL_APPROVALS.has(patch.editorialApproval)
  ) {
    throw new Error(`Invalid editorial approval: ${patch.editorialApproval}`);
  }

  const candidate: HistoricalClaim = {
    ...claim,
    supportingSourceIds: patch.supportingSourceIds ?? claim.supportingSourceIds,
    contradictingSourceIds: patch.contradictingSourceIds ?? claim.contradictingSourceIds,
    evidenceClassification: patch.evidenceClassification ?? claim.evidenceClassification,
    verificationStatus: patch.verificationStatus ?? claim.verificationStatus,
    editorialApproval: patch.editorialApproval ?? claim.editorialApproval,
    reviewerNotes:
      patch.reviewerNotes !== undefined ? patch.reviewerNotes : claim.reviewerNotes,
    uncertaintyNote:
      patch.uncertaintyNote !== undefined ? patch.uncertaintyNote : claim.uncertaintyNote,
  };

  if (patch.verificationStatus === "verified") {
    const check = canPromoteCitation(candidate, "verified", cleanActor);
    if (!check.allowed) {
      throw new Error(check.reason || "Claim cannot be verified.");
    }
  }

  const changes: string[] = [];
  if (
    patch.evidenceClassification &&
    patch.evidenceClassification !== claim.evidenceClassification
  ) {
    changes.push(
      `evidence ${claim.evidenceClassification} -> ${patch.evidenceClassification}`
    );
  }
  if (
    patch.verificationStatus &&
    patch.verificationStatus !== claim.verificationStatus
  ) {
    changes.push(
      `verification ${claim.verificationStatus} -> ${patch.verificationStatus}`
    );
  }
  if (
    patch.editorialApproval &&
    patch.editorialApproval !== claim.editorialApproval
  ) {
    changes.push(
      `editorial ${claim.editorialApproval} -> ${patch.editorialApproval}`
    );
  }
  if (
    patch.reviewerNotes !== undefined &&
    patch.reviewerNotes !== claim.reviewerNotes
  ) {
    changes.push("updated reviewer note");
  }
  if (
    patch.uncertaintyNote !== undefined &&
    patch.uncertaintyNote !== claim.uncertaintyNote
  ) {
    changes.push("updated uncertainty note");
  }

  return {
    ...candidate,
    revisionHistory: [
      ...claim.revisionHistory,
      {
        at: timestamp,
        actor: cleanActor,
        note: changes.length > 0 ? changes.join("; ") : "No-op review check",
        previousVerificationStatus: claim.verificationStatus,
        nextVerificationStatus: candidate.verificationStatus,
        previousEvidenceClassification: claim.evidenceClassification,
        nextEvidenceClassification: candidate.evidenceClassification,
        previousEditorialApproval: claim.editorialApproval,
        nextEditorialApproval: candidate.editorialApproval,
      },
    ],
  };
}

export function canApproveDocument(
  doc: ResearchDocumentRecord,
  docClaims: HistoricalClaim[],
  actor: string,
  note: string | null | undefined
): { allowed: boolean; reason?: string } {
  if (!actor || !actor.trim()) {
    return { allowed: false, reason: "Verified reviewer identity is required to approve a document." };
  }
  if (!note || note.trim().length < 10) {
    return {
      allowed: false,
      reason: "A substantive reviewer note (at least 10 characters) is required for editorial approval.",
    };
  }
  if (doc.hasErratum) {
    return {
      allowed: false,
      reason: "Documents with an open erratum flag cannot be approved until the erratum is formally resolved.",
    };
  }
  if (docClaims.some((c) => c.verificationStatus === "flagged_erratum")) {
    return {
      allowed: false,
      reason: "Linked historical claim carries an open erratum flag — resolve before document approval.",
    };
  }
  if (docClaims.some((c) => c.aiGeneratedCitation && c.verificationStatus !== "verified")) {
    return {
      allowed: false,
      reason: "Document contains unverified AI-generated citations — replace or inspect sources before approval.",
    };
  }
  return { allowed: true };
}

export function applyDocumentReviewUpdate(
  doc: ResearchDocumentRecord,
  docClaims: HistoricalClaim[],
  patch: DocumentReviewPatch,
  actor: string,
  timestamp = new Date().toISOString()
): ResearchDocumentRecord {
  const cleanActor = actor.trim();
  if (!cleanActor) throw new Error("Reviewer identity is required.");
  const nextApproval = patch.editorialApproval ?? doc.editorialApproval;
  const nextVerification = patch.verificationStatus ?? doc.verificationStatus;
  const nextNote =
    patch.reviewerNotes !== undefined ? patch.reviewerNotes : doc.reviewerNotes ?? null;

  if (!VALID_EDITORIAL_APPROVALS.has(nextApproval)) {
    throw new Error(`Invalid editorial approval: ${nextApproval}`);
  }
  if (!VALID_VERIFICATION_STATUSES.has(nextVerification)) {
    throw new Error(`Invalid verification status: ${nextVerification}`);
  }

  if (nextApproval === "approved") {
    const check = canApproveDocument(doc, docClaims, cleanActor, nextNote);
    if (!check.allowed) {
      throw new Error(check.reason || "Document cannot be approved.");
    }
  }

  const entry: DocumentReviewHistoryEntry = {
    at: timestamp,
    actor: cleanActor,
    note: nextNote?.trim() || `Updated review state (${doc.editorialApproval} → ${nextApproval})`,
    previousApproval: doc.editorialApproval,
    nextApproval,
    previousVerification: doc.verificationStatus,
    nextVerification,
  };

  return {
    ...doc,
    editorialApproval: nextApproval,
    verificationStatus: nextVerification,
    reviewerNotes: nextNote,
    approvalHistory: [...(doc.approvalHistory ?? []), entry],
  };
}

export function applyVerificationUpdate(
  item: SourceVerificationItem,
  patch: VerificationUpdatePatch,
  actor: string,
  timestamp = new Date().toISOString()
): SourceVerificationItem {
  const cleanActor = actor.trim();
  if (!cleanActor) throw new Error("Inspector identity is required.");

  const nextStatus = patch.inspectionStatus ?? item.inspectionStatus;
  const nextEdition = (patch.edition ?? item.edition).trim();
  const nextPassage = (patch.passageOrLocator ?? item.passageOrLocator).trim();
  const nextNotes =
    patch.inspectorNotes !== undefined
      ? patch.inspectorNotes
      : item.inspectorNotes;

  if (nextStatus === "directly_inspected") {
    if (!nextEdition || /pending|unknown|not yet|unverified/i.test(nextEdition)) {
      throw new Error(
        "Marking a source 'directly_inspected' requires a concrete examined edition or custodian."
      );
    }
    if (!nextPassage || /pending|tbd|not yet/i.test(nextPassage)) {
      throw new Error(
        "Marking a source 'directly_inspected' requires a specific page, folio, Ang, or passage locator."
      );
    }
    if (!nextNotes || nextNotes.trim().length < 12) {
      throw new Error(
        "Marking a source 'directly_inspected' requires inspector notes documenting what was examined (at least 12 characters)."
      );
    }
  }

  return {
    ...item,
    inspectionStatus: nextStatus,
    edition: nextEdition,
    passageOrLocator: nextPassage,
    inspectorNotes: nextNotes,
    inspectedAt: nextStatus === "directly_inspected" ? timestamp : item.inspectedAt,
    inspectedBy: nextStatus === "directly_inspected" ? cleanActor : item.inspectedBy,
    revisionHistory: [
      ...item.revisionHistory,
      {
        at: timestamp,
        actor: cleanActor,
        status: nextStatus,
        note: nextNotes?.trim() || `Updated status to ${nextStatus}`,
      },
    ],
  };
}

export function validateKnowledgeDataset(dataset: KnowledgeDataset): {
  ok: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  const entityIds = new Set<string>();
  const relationIds = new Set<string>();
  const claimIds = new Set<string>();
  const sourceIds = new Set<string>();
  const docSlugs = new Set<string>();

  for (const e of dataset.entities) {
    if (!e.id || entityIds.has(e.id)) errors.push(`Duplicate or empty entity ID: ${e.id}`);
    entityIds.add(e.id);
    if (!VALID_EVIDENCE_CLASSIFICATIONS.has(e.evidenceClassification)) {
      errors.push(`Invalid entity evidenceClassification on ${e.id}`);
    }
    if (!VALID_VERIFICATION_STATUSES.has(e.verificationStatus)) {
      errors.push(`Invalid entity verificationStatus on ${e.id}`);
    }
    if (!VALID_EDITORIAL_APPROVALS.has(e.editorialApproval)) {
      errors.push(`Invalid entity editorialApproval on ${e.id}`);
    }
  }

  for (const s of dataset.sources) {
    if (!s.id || sourceIds.has(s.id)) errors.push(`Duplicate or empty source ID: ${s.id}`);
    sourceIds.add(s.id);
  }

  for (const r of dataset.relations) {
    if (!r.id || relationIds.has(r.id)) errors.push(`Duplicate or empty relation ID: ${r.id}`);
    relationIds.add(r.id);
    if (r.sourceId === r.targetId) errors.push(`Self-loop relation ${r.id} on ${r.sourceId}`);
    if (!entityIds.has(r.sourceId)) errors.push(`Relation ${r.id} missing source entity ${r.sourceId}`);
    if (!entityIds.has(r.targetId)) errors.push(`Relation ${r.id} missing target entity ${r.targetId}`);
    if (!VALID_RELATION_TYPES.has(r.relation)) errors.push(`Invalid relation type on ${r.id}: ${r.relation}`);
    if (r.relation === "contemporary-with" && r.impliesInfluence) {
      errors.push(`Temporal coincidence relation ${r.id} must not imply influence`);
    }
    if (
      (r.parallelClass === "D" || r.parallelClass === "E" || r.parallelClass === "F") &&
      r.impliesInfluence
    ) {
      errors.push(`Parallel class ${r.parallelClass} relation ${r.id} must not imply influence`);
    }
  }

  for (const w of dataset.parallelWorldHistory) {
    if (
      (w.parallelClass === "D" || w.parallelClass === "E" || w.parallelClass === "F") &&
      w.linkType === "documented_influence"
    ) {
      errors.push(`Parallel world history entry ${w.id} (class ${w.parallelClass}) must not claim documented_influence`);
    }
  }

  for (const route of dataset.atlasRoutes ?? []) {
    if (route.routeKind === "udasi_schematic" && route.confidence === "documented_corridor") {
      errors.push(`Udasi schematic route ${route.id} must never claim documented_corridor confidence`);
    }
    if (!route.uncertaintyNote?.trim()) {
      errors.push(`Atlas route ${route.id} requires an explicit uncertaintyNote`);
    }
  }

  for (const polity of dataset.historicalPolities ?? []) {
    if (!polity.uncertaintyNote?.trim()) {
      errors.push(`Historical polity ${polity.id} requires an explicit uncertaintyNote`);
    }
    if (polity.startYear > polity.endYear) {
      errors.push(`Historical polity ${polity.id} has startYear > endYear`);
    }
  }

  for (const vi of dataset.verificationQueue ?? []) {
    if (vi.inspectionStatus === "directly_inspected") {
      if (!vi.inspectedBy?.trim() || !vi.inspectorNotes?.trim()) {
        errors.push(
          `Verification item ${vi.id} marked directly_inspected without inspectedBy and inspectorNotes`
        );
      }
    }
  }

  for (const essay of dataset.sikhStacksEssays ?? []) {
    const hasUnapprovedPrereq = essay.prerequisiteDocSlugs.some((slug) => {
      const doc = dataset.documents.find((d) => d.slug === slug);
      return doc && doc.editorialApproval !== "approved";
    });
    if (hasUnapprovedPrereq && essay.status === "editorial_review") {
      errors.push(
        `SikhStacks essay ${essay.id} cannot enter editorial_review while prerequisite dossiers remain unapproved`
      );
    }
  }

  if (dataset.scope === "public") {
    if (dataset.documents.length > 0) {
      errors.push("Public dataset scope must never include unpublished draft documents");
    }
    if (dataset.claims.some((c) => c.editorialApproval !== "approved")) {
      errors.push("Public dataset scope must not include unapproved claims");
    }
    if (dataset.claims.some((c) => c.reviewerNotes !== null && c.reviewerNotes !== undefined)) {
      errors.push("Public dataset scope must strip internal reviewerNotes");
    }
    if (
      (dataset.regionalEssays?.length ?? 0) > 0 ||
      (dataset.comparativeThemes?.length ?? 0) > 0 ||
      (dataset.parallelSources?.length ?? 0) > 0 ||
      (dataset.pendingVerificationFlags?.length ?? 0) > 0 ||
      (dataset.verificationQueue?.length ?? 0) > 0 ||
      (dataset.missingResearch?.length ?? 0) > 0 ||
      (dataset.periodCoverage?.length ?? 0) > 0 ||
      (dataset.sikhStacksEssays?.length ?? 0) > 0 ||
      (dataset.corrections?.length ?? 0) > 0 ||
      (dataset.visualAssets?.length ?? 0) > 0 ||
      (dataset.diagrams?.length ?? 0) > 0 ||
      Object.keys(dataset.timeline?.claims ?? {}).length > 0
    ) {
      errors.push("Public dataset scope must never include unpublished Phase 2/3 draft research arrays");
    }
  }

  for (const c of dataset.claims) {
    if (!c.id || claimIds.has(c.id)) errors.push(`Duplicate or empty claim ID: ${c.id}`);
    claimIds.add(c.id);
    if (!c.assertion.trim()) errors.push(`Claim ${c.id} has empty assertion`);
    if (c.aiGeneratedCitation && c.verificationStatus === "verified") {
      errors.push(`AI-generated citation claim ${c.id} cannot be marked verified`);
    }
    if (
      c.earliestYear !== null &&
      c.latestYear !== null &&
      c.earliestYear > c.latestYear
    ) {
      errors.push(`Claim ${c.id} has earliestYear > latestYear`);
    }
  }

  for (const d of dataset.documents) {
    if (!d.slug || docSlugs.has(d.slug)) errors.push(`Duplicate or empty document slug: ${d.slug}`);
    docSlugs.add(d.slug);
    if (!Number.isFinite(d.wordCount) || d.wordCount <= 0) {
      errors.push(`Document ${d.slug} must have a positive recorded wordCount`);
    }
    if (!d.fullMarkdown.trim()) {
      errors.push(`Document ${d.slug} is missing full original markdown`);
    }
  }

  return { ok: errors.length === 0, errors };
}

/** Propagates a single updated claim across every dependent view payload consistently. */
export function replaceClaimInDataset(
  dataset: KnowledgeDataset,
  updatedClaim: HistoricalClaim
): KnowledgeDataset {
  const exists = dataset.claims.some((c) => c.id === updatedClaim.id);
  const claims = exists
    ? dataset.claims.map((c) => (c.id === updatedClaim.id ? updatedClaim : c))
    : [...dataset.claims, updatedClaim];
  return {
    ...dataset,
    claims,
  };
}
