import type { KnowledgeDataset, ParallelRelationClass, WorldHistoryDomain } from "@/lib/knowledge/schema";

export const LANES = [
  { id: "life", label: "Guru Nanak Dev Ji’s life" }, { id: "punjab", label: "Punjab" }, { id: "south-asia", label: "South Asia" }, { id: "central-asia", label: "Central Asia" }, { id: "middle-east", label: "Middle East" },
  { id: "europe", label: "Europe" }, { id: "east-asia", label: "East Asia" }, { id: "africa", label: "Africa" }, { id: "americas", label: "Americas" },
] as const;
export type LaneId = (typeof LANES)[number]["id"];
export const SUBJECTS: Record<WorldHistoryDomain | "general", string> = { religion: "Religion", philosophy: "Thought and art", science: "Science and discovery", "political-institutions": "Rule and war", "economic-systems": "Trade", "social-inequality": "Society and injustice", "human-wellbeing": "Health and wellbeing", general: "Life" };

export interface TimelineItem { id: string; recordId: string | null; title: string; start: number; end: number; yearLabel: string; lanes: LaneId[]; subject: keyof typeof SUBJECTS; summary: string; people: string[]; disputed: boolean; parallelClass: ParallelRelationClass | null; note: string | null; documentSlug: string | null; location: string | null }

const FALLBACK: Record<string, LaneId> = { "punjab-south-asia": "south-asia", europe: "europe", "middle-east-central-asia": "middle-east", "east-southeast-asia": "east-asia", africa: "africa", americas: "americas" };
const isLane = (l: string): l is LaneId => LANES.some((x) => x.id === l);

/** Every dated record from 1469 to 1539, in the columns it belongs to. Nothing is added that the research does not date. */
export function timelineItems(d: KnowledgeDataset): TimelineItem[] {
  const out: TimelineItem[] = [], entity = new Map(d.entities.map((e) => [e.id, e]));
  for (const w of d.parallelWorldHistory) {
    if (w.startYear === null) continue;
    out.push({ id: w.id, recordId: `world-ev-${w.id}`, title: w.title, start: w.startYear, end: w.endYear ?? w.startYear, yearLabel: w.yearLabel, lanes: (w.lanes ?? [FALLBACK[w.region]]).filter(isLane), subject: w.domain, summary: w.summary, people: w.keyIndividuals ?? [], disputed: false, parallelClass: w.parallelClass, note: w.disputeNote ?? null, documentSlug: w.sourceDocumentSlug, location: w.modernLocation ?? null });
  }
  for (const c of d.claims) {
    const lanes = d.timeline?.claims[c.id];
    if (!lanes || c.earliestYear === null) continue;
    out.push({ id: c.id, recordId: c.entityIds.find((x) => entity.has(x)) ?? null, title: c.assertion, start: c.earliestYear, end: c.latestYear ?? c.earliestYear, yearLabel: c.dateLabel, lanes: lanes.filter(isLane), subject: lanes.includes("life") ? "general" : "political-institutions", summary: c.uncertaintyNote ?? "", people: c.entityIds.map((x) => entity.get(x)).filter((e) => e && (e.kind === "person" || e.kind === "guru")).map((e) => e!.label), disputed: c.datePrecision === "disputed", parallelClass: null, note: null, documentSlug: c.sourceDocumentSlug ?? null, location: null });
  }
  for (const [id, lanes] of Object.entries(d.timeline?.entities ?? {})) {
    const e = entity.get(id);
    if (!e || e.startYear === null) continue;
    out.push({ id, recordId: id, title: e.label, start: e.startYear, end: e.endYear ?? e.startYear, yearLabel: e.eraOrDate ?? String(e.startYear), lanes: lanes.filter(isLane), subject: lanes.includes("life") ? "general" : "political-institutions", summary: e.summary, people: [], disputed: e.evidenceClassification === "disputed", parallelClass: null, note: null, documentSlug: e.documentSlugs[0] ?? null, location: e.modernSiteName ?? null });
  }
  return out.filter((i) => i.end >= 1469 && i.start <= 1539 && i.lanes.length).sort((a, b) => a.start - b.start || a.title.localeCompare(b.title));
}
