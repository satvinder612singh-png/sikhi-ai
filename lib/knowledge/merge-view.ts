import { possibleDuplicates, type MergeLedger, type PossibleDuplicate } from "@/lib/knowledge/additive-merge";
import type { KnowledgeDataset } from "@/lib/knowledge/schema";

/** What the Studio shows about graphs that were added whole. The ledger itself is large, so it stays on the server. */
export interface MergeView {
  sets: Omit<MergeLedger["sets"][number], "patches">[]; patches: { patchId: string; ref: string; field: string; before: string; after: string; note: string | null }[];
  positions: { recordId: string; label: string; set: string; held: string; incoming: string; km: number }[]; evidence: number;
  duplicates: PossibleDuplicate[]; groups: { id: string; document: string; issue: string; status: string; items: number }[];
  staging: { documentSlug: string; title: string; awaiting: string[]; corrections: number; removed: number; added: number }[];
  pictures: { ref: string; title: string; state: "blocked" | "held"; note: string }[];
}
const words = (v: unknown) => (v === null || v === undefined ? "" : typeof v === "object" ? Object.values(v as object).join(", ") : String(v));

export function mergeView(d: KnowledgeDataset): MergeView | null {
  const l = d.mergeLedger;
  if (!l?.sets.length) return null;
  const label = new Map(d.entities.map((e) => [e.id, e.label])), title = new Map(d.documents.map((x) => [x.slug, x.title])), at = (v: unknown) => { const p = v as { lat: number; lon: number }; return `${p.lat}, ${p.lon}`; };
  return {
    sets: l.sets.map(({ patches: _patches, ...s }) => s), patches: l.sets.flatMap((s) => s.patches).map((p) => ({ patchId: p.patchId, ref: label.get(l.records.find((r) => r.ref === p.ref)?.recordId ?? "") ?? p.ref, field: p.field ?? "", before: words(p.before), after: words(p.after), note: p.note ?? null })),
    positions: l.differences.filter((x) => x.field === "position").map((x) => ({ recordId: x.recordId, label: label.get(x.recordId) ?? x.recordId, set: x.set, held: at(x.held), incoming: at(x.incoming), km: x.km ?? 0 })).sort((a, b) => b.km - a.km), evidence: l.differences.filter((x) => x.field === "evidence").length,
    duplicates: possibleDuplicates(d.entities), groups: (d.correctionGroups ?? []).map((g) => ({ id: g.id, document: g.document, issue: g.issue, status: g.status, items: g.itemIds.length })),
    staging: (d.stagingCopies ?? []).map((s) => ({ documentSlug: s.documentSlug, title: title.get(s.documentSlug) ?? s.documentSlug, awaiting: s.awaitingApproval, corrections: s.correctionIds.length, removed: s.changed.removed.length, added: s.changed.added.length })),
    pictures: (d.visualAssets ?? []).filter((v) => v.clearance === "blocked" || v.clearance === "held").map((v) => ({ ref: v.ref, title: v.title, state: v.clearance as "blocked" | "held", note: v.clearanceNote ?? "" })),
  };
}
