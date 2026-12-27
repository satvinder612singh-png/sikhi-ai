/** A research paper is a fixed edition of one chapter, approved by the Founder. These shapes are shared with the browser. */
export type PaperSection = { id: string; heading: string; level: 1 | 2 | 3; markdown: string };
export type PaperReference = { n: number; title: string; author: string | null; locator: string | null; url: string | null };
export type RecordKind = "person" | "place" | "event" | "work" | "other";
export type PaperRecord = { id: string; label: string; kind: RecordKind; when: string | null; onAtlas: boolean; onTimeline: boolean };
/** One published version. It is never changed after it is written. */
export type PaperVersion = {
  slug: string; n: number; title: string; byline: string; approved_at: string; note: string;
  plain: PaperSection[]; academic: PaperSection[]; references: PaperReference[]; records: PaperRecord[];
  /** How many parts of the chapter were left out because they still wait to be checked. Never which, or why. */
  left_out: number;
};
export type PaperEntry = { n: number; approved_at: string; note: string; readable: boolean };
export type PaperCard = { slug: string; title: string; byline: string; summary: string; current: number; first_published: string; updated_at: string; versions: PaperEntry[]; records: string[]; chapters: string[] };

/** What is still open about a chapter. Private: it is stored where no browser can read it, and only the Founder sees it. */
export type CheckedCorrection = { id: string; gurbani: boolean; severity: string; finding: string; change: string; replacement: string | null; passages: string[]; /** One of the few that a named person has to confirm on its own. */ critical: boolean };
export type CheckedClaim = { id: string; ref: string | null; text: string; settled: boolean; held: boolean; note: string | null };
/** `withheld` holds the passages the public chapter leaves out, in the order they stand in it. */
export type ChapterChecks = { slug: string; text: string; corrections: CheckedCorrection[]; claims: CheckedClaim[]; withheld: string[] };
/**
 * A correction that belongs to no single chapter. `papers` holds every paper, `gurbani` every paper that quotes Gurbani,
 * `chapters` the named ones. `records` is about the map, the pictures or the data, so it waits for review but holds no paper.
 */
export type GeneralScope = "papers" | "gurbani" | "chapters" | "records";
export type GeneralPoint = { id: string; scope: GeneralScope; chapters: string[]; severity: string; status: string; finding: string; change: string; gurbani: boolean };
export type GeneralDecision = { digest: string; at: string; note: string; gurbani: boolean };

export type SectionDecision = { hash: string; at: string; gurbani: boolean; out: boolean };
export type PaperDecisions = {
  sections: Record<string, SectionDecision>;
  corrections: Record<string, { digest: string; choice: "keep" | "use"; at: string; gurbani: boolean; witness?: string }>;
  claims: Record<string, { digest: string; at: string; basis: string }>;
  references: { hash: string; at: string } | null;
};
export type Hold = { kind: "correction" | "claim" | "mark" | "note"; id: string; text: string; gurbani: boolean };
export type SectionState = "held" | "unread" | "ready" | "out";
export type ReviewedSection = PaperSection & { hash: string; hasGurbani: boolean; holds: Hold[]; state: SectionState };
/** A paper laid out for the Founder to review. It is a starting point only: it holds no approval of any kind. */
export type PreparedPaper = { slug: string; title: string; with: string[]; out: string[]; /** Records to connect it to, or not to. */ added: string[]; removed: string[] };
