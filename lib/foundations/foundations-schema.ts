/**
 * Format, checks and link helpers for Foundations records (UTF-8 JSON).
 *
 * This file holds rules only. It must not name, quote or list any record that a human
 * editor has not approved.
 */

export type ReviewStatus = "draft" | "held" | "approved";

export type EvidenceLevel =
  | "documented"
  | "attributed-tradition"
  | "disputed"
  | "unresolved";

export type NodeType =
  | "idea"
  | "person"
  | "place"
  | "event"
  | "site"
  | "work"
  | "period";

export type EdgeRelation =
  | "born-at"
  | "lived-at"
  | "associated-with"
  | "commemorated-by"
  | "succeeded-by"
  | "taught-about"
  | "contemporary-with"
  | "related-idea";

export interface KhojiNode {
  id: string;
  type: NodeType;
  title: string;
  aliases: string[];
  periodLabel: string | null;
  startYear: number | null;
  endYear: number | null;
  summary: string;
  modernName: string | null;
  location: string | null;
  evidence: EvidenceLevel;
  sourceIds: string[];
  imageId: string | null;
  review: ReviewStatus;
}

export interface KhojiEdge {
  id: string;
  from: string;
  to: string;
  relation: EdgeRelation;
  label: string;
  evidence: EvidenceLevel;
  sourceIds: string[];
  review: ReviewStatus;
}

export interface KhojiSource {
  id: string;
  creator: string | null;
  title: string;
  publisher: string | null;
  date: string | null;
  locator: string | null;
  url: string | null;
  sourceType: string;
  limitations: string | null;
}

export interface KhojiImage {
  id: string;
  subjectId: string;
  caption: string;
  creator: string | null;
  sourcePage: string;
  licence: string;
  licenceUrl: string | null;
  credit: string;
  modifications: string | null;
  review: ReviewStatus;
}

export interface KhojiGraphFile {
  nodes: KhojiNode[];
  edges: KhojiEdge[];
  sources: KhojiSource[];
  images: KhojiImage[];
}

export interface KhojiNodeMeta {
  gurmukhi?: string;
  nextQuestion?: string;
  legacyGuruId?: string;
  legacyMilestoneId?: string;
  categories?: KhojiFilterKey[];
  buildingNote?: string;
}

export interface KhojiTopicRecord {
  label: string;
  pa: string;
  intro: string;
  detail: string;
  question: string;
  source: string;
  url: string;
}

export interface KhojiMilestoneRecord {
  id: string;
  context: string;
  date: string;
  title: string;
  story: string;
  significance: string;
  question: string;
  topic: string;
  source: string;
  url: string;
}

export interface KhojiQuizQuestion {
  question: string;
  options: string[];
  correct: number;
  explanation: string;
}

export interface KhojiComparisonRecord {
  title: string;
  reading: string;
  eventId: string;
  question: string;
}

export interface KhojiServiceStep {
  id: string;
  label: string;
  prompt: string;
}

export interface KhojiSupplement {
  topics: Record<string, KhojiTopicRecord>;
  quiz: KhojiQuizQuestion[];
  milestones: KhojiMilestoneRecord[];
  comparisons: Record<string, KhojiComparisonRecord>;
  service: KhojiServiceStep[];
  nodeMeta: Record<string, KhojiNodeMeta>;
}

export type KhojiFilterKey =
  | "gurus"
  | "bhagats"
  | "kavis"
  | "mughal"
  | "world";

export const REVIEW_STATUSES: readonly ReviewStatus[] = [
  "draft",
  "held",
  "approved",
];

export const EVIDENCE_LEVELS: readonly EvidenceLevel[] = [
  "documented",
  "attributed-tradition",
  "disputed",
  "unresolved",
];

export const NODE_TYPES: readonly NodeType[] = [
  "idea",
  "person",
  "place",
  "event",
  "site",
  "work",
  "period",
];

export const EDGE_RELATIONS: readonly EdgeRelation[] = [
  "born-at",
  "lived-at",
  "associated-with",
  "commemorated-by",
  "succeeded-by",
  "taught-about",
  "contemporary-with",
  "related-idea",
];

export const APPROVED_IMAGE_HOSTS: ReadonlySet<string> = new Set([
  "commons.wikimedia.org",
  "upload.wikimedia.org",
]);

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TRACKING_PARAMETER = /^(?:utm_.*|fbclid|gclid|dclid|msclkid|mc_[ce]id|igshid|uid|user_?id|session_?id)$/i;

export function isValidId(id: unknown): id is string {
  return typeof id === "string" && ID_PATTERN.test(id);
}

export function isSafeHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== "string" || !raw.trim()) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    // Reader-tracking parameters have no place in a citation.
    for (const key of parsed.searchParams.keys()) {
      if (TRACKING_PARAMETER.test(key)) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * A Commons `sourcePage` is an HTML page, not an image. This returns the address of
 * the image file itself, using the same pattern as components/sikhi-foundations-deck.tsx.
 */
export function commonsImageSrc(sourcePage: string, width = 1200): string | null {
  try {
    const url = new URL(sourcePage);
    if (url.protocol !== "https:" || url.hostname !== "commons.wikimedia.org") return null;
    const file = /^\/wiki\/File:(.+)$/.exec(url.pathname)?.[1];
    if (!file) return null;
    return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(
      decodeURIComponent(file)
    )}?width=${width}`;
  } catch {
    return null;
  }
}

export function isApprovedImageUrl(
  raw: unknown,
  allowLocalTestFixture = false
): raw is string {
  if (typeof raw !== "string" || !raw.trim()) return false;
  if (allowLocalTestFixture && raw.startsWith("/__test-fixtures__/")) {
    return !raw.includes("..") && !raw.includes("\\");
  }
  if (!isSafeHttpsUrl(raw)) return false;
  try {
    const parsed = new URL(raw);
    return APPROVED_IMAGE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function asNullableString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asNullableYear(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "number" || !Number.isInteger(value)) return null;
  return value;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

export interface ValidateGraphOptions {
  includeDrafts?: boolean;
  allowLocalTestFixture?: boolean;
}

export interface ValidationResult {
  graph: KhojiGraphFile;
  errors: string[];
  droppedIds: string[];
}

export function emptyKhojiGraph(): KhojiGraphFile {
  return { nodes: [], edges: [], sources: [], images: [] };
}

/**
 * Validates structure, enforces globally unique IDs across all collections,
 * removes held items always, removes drafts unless `includeDrafts` is true,
 * rejects orphan edges/self-loops, checks URL schemes & image hosts, and drops
 * unreferenced sources so private draft citations never leak into production.
 * Never auto-approves any record.
 */
export function validateAndFilterGraph(
  raw: unknown,
  options: ValidateGraphOptions = {}
): ValidationResult {
  const { includeDrafts = false, allowLocalTestFixture = false } = options;
  const errors: string[] = [];
  const droppedIds: string[] = [];

  if (!raw || typeof raw !== "object") {
    return {
      graph: emptyKhojiGraph(),
      errors: ["Graph payload must be a JSON object."],
      droppedIds,
    };
  }

  const input = raw as Partial<Record<keyof KhojiGraphFile, unknown>>;
  const rawSources = Array.isArray(input.sources) ? input.sources : [];
  const rawImages = Array.isArray(input.images) ? input.images : [];
  const rawNodes = Array.isArray(input.nodes) ? input.nodes : [];
  const rawEdges = Array.isArray(input.edges) ? input.edges : [];

  const seenGlobalIds = new Set<string>();
  const registerId = (id: unknown, kind: string): id is string => {
    if (!isValidId(id)) {
      errors.push(`Invalid ${kind} id: ${String(id)}`);
      return false;
    }
    if (seenGlobalIds.has(id)) {
      errors.push(`Duplicate id across graph file: ${id} (${kind})`);
      return false;
    }
    seenGlobalIds.add(id);
    return true;
  };

  const isReviewVisible = (review: unknown): review is ReviewStatus => {
    if (review === "approved") return true;
    if (review === "draft") return includeDrafts;
    return false; // "held" or invalid review status is never shown
  };

  const sourceMap = new Map<string, KhojiSource>();
  for (const item of rawSources) {
    if (!item || typeof item !== "object") {
      errors.push("Invalid source entry.");
      continue;
    }
    const s = item as Record<string, unknown>;
    if (!registerId(s.id, "source")) continue;
    if (typeof s.title !== "string" || !s.title.trim()) {
      errors.push(`Source ${s.id} is missing a title.`);
      droppedIds.push(s.id);
      continue;
    }
    if (typeof s.sourceType !== "string" || !s.sourceType.trim()) {
      errors.push(`Source ${s.id} is missing sourceType.`);
      droppedIds.push(s.id);
      continue;
    }
    let url: string | null = null;
    if (s.url !== null && s.url !== undefined) {
      if (isSafeHttpsUrl(s.url)) {
        url = s.url;
      } else {
        errors.push(`Source ${s.id} has unsafe or invalid URL scheme.`);
      }
    }
    sourceMap.set(s.id, {
      id: s.id,
      creator: asNullableString(s.creator),
      title: s.title.trim(),
      publisher: asNullableString(s.publisher),
      date: asNullableString(s.date),
      locator: asNullableString(s.locator),
      url,
      sourceType: s.sourceType.trim(),
      limitations: asNullableString(s.limitations),
    });
  }

  const imageMap = new Map<string, KhojiImage>();
  for (const item of rawImages) {
    if (!item || typeof item !== "object") {
      errors.push("Invalid image entry.");
      continue;
    }
    const img = item as Record<string, unknown>;
    if (!registerId(img.id, "image")) continue;
    if (!REVIEW_STATUSES.includes(img.review as ReviewStatus)) {
      errors.push(`Image ${img.id} has invalid review status.`);
      droppedIds.push(img.id);
      continue;
    }
    if (!isReviewVisible(img.review)) {
      droppedIds.push(img.id);
      continue;
    }
    if (!isValidId(img.subjectId)) {
      errors.push(`Image ${img.id} has invalid subjectId.`);
      droppedIds.push(img.id);
      continue;
    }
    if (typeof img.caption !== "string" || !img.caption.trim()) {
      errors.push(`Image ${img.id} is missing caption.`);
      droppedIds.push(img.id);
      continue;
    }
    if (!isApprovedImageUrl(img.sourcePage, allowLocalTestFixture)) {
      errors.push(`Image ${img.id} sourcePage is not an approved host/URL.`);
      droppedIds.push(img.id);
      continue;
    }
    if (typeof img.licence !== "string" || !img.licence.trim()) {
      errors.push(`Image ${img.id} is missing licence.`);
      droppedIds.push(img.id);
      continue;
    }
    if (typeof img.credit !== "string" || !img.credit.trim()) {
      errors.push(`Image ${img.id} is missing credit.`);
      droppedIds.push(img.id);
      continue;
    }
    const licenceUrl =
      img.licenceUrl !== null && img.licenceUrl !== undefined
        ? isSafeHttpsUrl(img.licenceUrl)
          ? img.licenceUrl
          : null
        : null;
    if (img.licenceUrl !== null && img.licenceUrl !== undefined && !licenceUrl) {
      errors.push(`Image ${img.id} licenceUrl has unsafe URL scheme.`);
    }

    imageMap.set(img.id, {
      id: img.id,
      subjectId: img.subjectId,
      caption: img.caption.trim(),
      creator: asNullableString(img.creator),
      sourcePage: img.sourcePage,
      licence: img.licence.trim(),
      licenceUrl,
      credit: img.credit.trim(),
      modifications: asNullableString(img.modifications),
      review: img.review,
    });
  }

  const nodeMap = new Map<string, KhojiNode>();
  const usedSourceIds = new Set<string>();
  const usedImageIds = new Set<string>();

  for (const item of rawNodes) {
    if (!item || typeof item !== "object") {
      errors.push("Invalid node entry.");
      continue;
    }
    const n = item as Record<string, unknown>;
    if (!registerId(n.id, "node")) continue;
    if (!NODE_TYPES.includes(n.type as NodeType)) {
      errors.push(`Node ${n.id} has invalid type: ${String(n.type)}`);
      droppedIds.push(n.id);
      continue;
    }
    if (!EVIDENCE_LEVELS.includes(n.evidence as EvidenceLevel)) {
      errors.push(`Node ${n.id} has invalid evidence: ${String(n.evidence)}`);
      droppedIds.push(n.id);
      continue;
    }
    if (!REVIEW_STATUSES.includes(n.review as ReviewStatus)) {
      errors.push(`Node ${n.id} has invalid review status: ${String(n.review)}`);
      droppedIds.push(n.id);
      continue;
    }
    if (typeof n.title !== "string" || !n.title.trim()) {
      errors.push(`Node ${n.id} is missing title.`);
      droppedIds.push(n.id);
      continue;
    }
    if (typeof n.summary !== "string" || !n.summary.trim()) {
      errors.push(`Node ${n.id} is missing summary.`);
      droppedIds.push(n.id);
      continue;
    }
    if (!isReviewVisible(n.review)) {
      droppedIds.push(n.id);
      continue;
    }

    const validSources = asStringArray(n.sourceIds).filter((sid) => {
      const ok = sourceMap.has(sid);
      if (!ok) errors.push(`Node ${n.id} references missing source ${sid}.`);
      return ok;
    });
    if (n.review === "approved" && validSources.length === 0) {
      errors.push(`Node ${n.id} is approved but has no valid source.`);
      droppedIds.push(n.id);
      continue;
    }
    for (const sid of validSources) usedSourceIds.add(sid);

    let imageId: string | null = null;
    if (n.imageId !== null && n.imageId !== undefined) {
      if (typeof n.imageId === "string" && imageMap.has(n.imageId)) {
        const img = imageMap.get(n.imageId)!;
        if (img.subjectId === n.id) {
          imageId = img.id;
          usedImageIds.add(img.id);
        } else {
          errors.push(`Image ${img.id} subjectId (${img.subjectId}) does not match node ${n.id}.`);
        }
      } else {
        errors.push(`Node ${n.id} references unavailable image ${String(n.imageId)}.`);
      }
    }

    nodeMap.set(n.id, {
      id: n.id,
      type: n.type as NodeType,
      title: n.title.trim(),
      aliases: asStringArray(n.aliases),
      periodLabel: asNullableString(n.periodLabel),
      startYear: asNullableYear(n.startYear),
      endYear: asNullableYear(n.endYear),
      summary: n.summary.trim(),
      modernName: asNullableString(n.modernName),
      location: asNullableString(n.location),
      evidence: n.evidence as EvidenceLevel,
      sourceIds: Array.from(new Set(validSources)),
      imageId,
      review: n.review,
    });
  }

  const edges: KhojiEdge[] = [];
  for (const item of rawEdges) {
    if (!item || typeof item !== "object") {
      errors.push("Invalid edge entry.");
      continue;
    }
    const e = item as Record<string, unknown>;
    if (!registerId(e.id, "edge")) continue;
    if (!EDGE_RELATIONS.includes(e.relation as EdgeRelation)) {
      errors.push(`Edge ${e.id} has invalid relation: ${String(e.relation)}`);
      droppedIds.push(e.id);
      continue;
    }
    if (!EVIDENCE_LEVELS.includes(e.evidence as EvidenceLevel)) {
      errors.push(`Edge ${e.id} has invalid evidence: ${String(e.evidence)}`);
      droppedIds.push(e.id);
      continue;
    }
    if (!REVIEW_STATUSES.includes(e.review as ReviewStatus)) {
      errors.push(`Edge ${e.id} has invalid review status: ${String(e.review)}`);
      droppedIds.push(e.id);
      continue;
    }
    if (typeof e.label !== "string" || !e.label.trim()) {
      errors.push(`Edge ${e.id} is missing label.`);
      droppedIds.push(e.id);
      continue;
    }
    if (!isReviewVisible(e.review)) {
      droppedIds.push(e.id);
      continue;
    }
    if (
      typeof e.from !== "string" ||
      typeof e.to !== "string" ||
      e.from === e.to ||
      !nodeMap.has(e.from) ||
      !nodeMap.has(e.to)
    ) {
      errors.push(
        `Edge ${e.id} is orphaned or self-looping (${String(e.from)} -> ${String(e.to)}).`
      );
      droppedIds.push(e.id);
      continue;
    }

    const validSources = asStringArray(e.sourceIds).filter((sid) => {
      const ok = sourceMap.has(sid);
      if (!ok) errors.push(`Edge ${e.id} references missing source ${sid}.`);
      return ok;
    });
    if (e.review === "approved" && validSources.length === 0) {
      errors.push(`Edge ${e.id} is approved but has no valid source.`);
      droppedIds.push(e.id);
      continue;
    }
    for (const sid of validSources) usedSourceIds.add(sid);

    edges.push({
      id: e.id,
      from: e.from,
      to: e.to,
      relation: e.relation as EdgeRelation,
      label: e.label.trim(),
      evidence: e.evidence as EvidenceLevel,
      sourceIds: Array.from(new Set(validSources)),
      review: e.review,
    });
  }

  const images = Array.from(imageMap.values()).filter((img) =>
    usedImageIds.has(img.id)
  );
  const sources = Array.from(sourceMap.values()).filter((src) =>
    usedSourceIds.has(src.id)
  );

  return {
    graph: {
      nodes: Array.from(nodeMap.values()),
      edges,
      sources,
      images,
    },
    errors,
    droppedIds,
  };
}

/**
 * The supplement (topics, quiz, extra details) is sent to the browser with the graph.
 * Drop any per-record entry whose record is not visible, so a held record cannot appear
 * through it.
 */
export function supplementForGraph(supplement: KhojiSupplement, graph: KhojiGraphFile): KhojiSupplement {
  const visible = new Set(graph.nodes.map((node) => node.id));
  return {
    ...supplement,
    nodeMeta: Object.fromEntries(Object.entries(supplement.nodeMeta).filter(([id]) => visible.has(id))),
  };
}

export interface NeighbourhoodLink {
  edge: KhojiEdge;
  node: KhojiNode;
  direction: "outgoing" | "incoming";
}

export interface NodeNeighbourhood {
  historical: NeighbourhoodLink[];
  comparisons: NeighbourhoodLink[];
  totalHistorical: number;
}

/**
 * Returns direct neighbours split strictly into historical links and
 * same-period (`contemporary-with`) comparisons. Cycle-safe and bounded.
 */
export function getNeighbourhood(
  graph: KhojiGraphFile,
  nodeId: string,
  options: { maxNeighbours?: number; filterType?: NodeType | "all" } = {}
): NodeNeighbourhood {
  const { maxNeighbours = 6, filterType = "all" } = options;
  const cappedMax = Math.max(1, Math.min(12, Math.floor(maxNeighbours)));
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  if (!nodeMap.has(nodeId)) {
    return { historical: [], comparisons: [], totalHistorical: 0 };
  }

  const seenHistorical = new Set<string>([nodeId]);
  const seenComparisons = new Set<string>([nodeId]);
  const historicalAll: NeighbourhoodLink[] = [];
  const comparisons: NeighbourhoodLink[] = [];

  for (const edge of graph.edges) {
    let otherId: string | null = null;
    let direction: "outgoing" | "incoming" = "outgoing";
    if (edge.from === nodeId) {
      otherId = edge.to;
      direction = "outgoing";
    } else if (edge.to === nodeId) {
      otherId = edge.from;
      direction = "incoming";
    }
    if (!otherId) continue;
    const other = nodeMap.get(otherId);
    if (!other) continue;

    if (edge.relation === "contemporary-with") {
      if (seenComparisons.has(otherId)) continue;
      seenComparisons.add(otherId);
      comparisons.push({ edge, node: other, direction });
    } else {
      if (seenHistorical.has(otherId)) continue;
      seenHistorical.add(otherId);
      historicalAll.push({ edge, node: other, direction });
    }
  }

  const filtered =
    filterType === "all"
      ? historicalAll
      : historicalAll.filter((link) => link.node.type === filterType);

  return {
    historical: filtered.slice(0, cappedMax),
    comparisons: comparisons.slice(0, cappedMax),
    totalHistorical: historicalAll.length,
  };
}

export const EVIDENCE_LABELS: Record<EvidenceLevel, string> = {
  documented: "Documented",
  "attributed-tradition": "Attributed tradition",
  disputed: "Disputed",
  unresolved: "Unresolved",
};

export const NODE_TYPE_LABELS: Record<NodeType, string> = {
  idea: "Idea",
  person: "Person",
  place: "Place",
  event: "Event",
  site: "Present-day site",
  work: "Work",
  period: "Period",
};

export function formatSourceLine(source: KhojiSource): string {
  const parts = [source.creator, source.title, source.publisher].filter(Boolean);
  return parts.join(" · ");
}
