import { plainAddresses, type PublicKhoji } from "@/lib/knowledge/public-export";
import type { EditionNotes } from "@/lib/knowledge/public-findings";
import type { KnowledgeDataset } from "@/lib/knowledge/schema";
import { digest } from "./rules";
import type { ChapterChecks, CheckedClaim, GeneralPoint, PreparedPaper } from "./types";

export type ChecksPackage = { format: "learnsikhi-paper-checks"; version: 2; made: string; chapters: ChapterChecks[]; general: GeneralPoint[]; claims: CheckedClaim[]; prepared: PreparedPaper[] };
/** What a general correction is about. One that is not named here holds every paper, so nothing slips through. */
const ABOUT: Record<string, Pick<GeneralPoint, "scope" | "chapters">> = {
  "AUD06C-007": { scope: "chapters", chapters: ["sumer-kailash-siddhas", "tibet-ladakh-pathar-sahib", "sikkim-gurudongmar-chungthang", "nepal-kathmandu-nanak-math", "uttarakhand-nanakmatta-reetha-sahib", "remaining-himalayan-claims-and-routes", "parallel-world-history-1469-1539"] },
  "AUD06C-012": { scope: "records", chapters: [] }, "AUD06C-013": { scope: "gurbani", chapters: [] }, "AUD06C-016": { scope: "records", chapters: [] },
  "AUD06C-017": { scope: "chapters", chapters: ["jyoti-jot-1539", "textual-manuscript-history"] }, "AUD06C-018": { scope: "papers", chapters: [] },
  "OPTB-001": { scope: "records", chapters: [] }, "OPTB-002": { scope: "records", chapters: [] }, "OPTB-003": { scope: "records", chapters: [] }, "OPTB-004": { scope: "records", chapters: [] },
};

/**
 * Makes the private list the website needs before a paper can be approved: every open correction and every claim, for
 * each public chapter, the passages the public chapters leave out, and everything that belongs to no single chapter. It
 * is made on a machine that has the private research and is added by the Founder in Admin. It must never be put into the
 * website's own files.
 */
export function makeChecks(data: KnowledgeDataset, edition: PublicKhoji, notes: EditionNotes, withheld: Record<string, string[]>, prepared: PreparedPaper[] = []): ChecksPackage {
  const raw = data.documents.filter((d) => !d.isAudit && !d.registerOnly), address = plainAddresses(raw.map((d) => d.slug)), audits = new Map(data.documents.filter((d) => d.auditsSlug).map((d) => [d.slug, d.auditsSlug!]));
  const claimOf = (c: KnowledgeDataset["claims"][number]): CheckedClaim => ({ id: c.id, ref: c.sourceClaimRef ?? null, text: c.assertion, settled: c.editorialApproval === "approved", held: c.editorialApproval === "held", note: c.uncertaintyNote ?? null });
  const placed = new Set<string>();
  const chapters = raw.flatMap((doc): ChapterChecks[] => {
    const slug = address.get(doc.slug)!, shown = edition.data.documents.find((d) => d.slug === slug);
    if (!shown) return [];
    const corrections = (data.corrections ?? []).filter((c) => c.documentSlug === doc.slug), claims = data.claims.filter((c) => c.sourceDocumentSlug === doc.slug || audits.get(c.sourceDocumentSlug ?? "") === doc.slug);
    for (const x of [...corrections, ...claims]) placed.add(x.id);
    return [{
      slug, text: digest(shown.fullMarkdown), withheld: withheld[doc.slug] ?? [], claims: claims.map(claimOf),
      corrections: corrections.map((c) => ({
        id: c.id, gurbani: Boolean(c.touchesGurbani), critical: Boolean(c.awaitingHumanApproval), severity: c.priority ?? c.registerStatus ?? "", finding: c.problem ?? c.originalPassage ?? "See the register", change: c.replacement ?? c.proposedReplacement ?? "", replacement: c.replacementIsText ? c.replacement ?? c.proposedReplacement ?? null : null,
        // A bare register code is not a passage a reader can see, so such a correction holds the whole paper instead.
        passages: [...new Set([...c.passages.map((p) => p.text), ...(notes.foundAt[c.id] ?? []), ...(notes.placedAt?.[c.id] ?? [])])].filter((p) => !/^[A-Z][A-Z0-9]*-[A-Z]+\d+$/.test(p.trim())),
      })),
    }];
  });
  const general = (data.corrections ?? []).filter((c) => !placed.has(c.id)).map((c): GeneralPoint => ({ id: c.id, ...(c.documentSlug ? { scope: "records" as const, chapters: [] } : ABOUT[c.id] ?? { scope: "papers" as const, chapters: [] }), severity: c.priority ?? "", status: c.consolidated?.status ?? c.registerStatus ?? "", finding: [c.section, c.problem ?? c.originalPassage].filter(Boolean).join(": "), change: c.replacement ?? c.proposedReplacement ?? "", gurbani: Boolean(c.touchesGurbani) }));
  return { format: "learnsikhi-paper-checks", version: 2, made: new Date().toISOString(), chapters, general, claims: data.claims.filter((c) => !placed.has(c.id)).map(claimOf), prepared };
}
