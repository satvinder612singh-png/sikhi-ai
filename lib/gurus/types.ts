/** Research on each Guru. The records come from a private file that the Founder uploads. None of it is in the code. */
export const STATUSES = ["draft", "complete", "review", "approved", "published"] as const;
export type Status = (typeof STATUSES)[number];
export const STATUS_NAME: Record<Status, string> = { draft: "Draft", complete: "Research complete", review: "Awaiting review", approved: "Approved", published: "Published" };
export const KINDS = ["chapter", "story", "person", "relation", "place", "event", "gurbani", "source", "claim", "question", "picture", "paper"] as const;
export type Kind = (typeof KINDS)[number];
/** Working notes. Publishing a chapter or a whole Guru leaves these private; they can only be published one at a time. */
export const NOTES: readonly Kind[] = ["claim", "question", "picture", "paper"];
export const KIND_NAME: Record<Kind, [one: string, many: string]> = { chapter: ["Chapter", "Chapters"], story: ["Sakhi", "Sakhis"], person: ["Person", "People"], relation: ["Family tie", "Family ties"], place: ["Place", "Places"], event: ["Event", "Timeline"], gurbani: ["Gurbani", "Gurbani"], source: ["Source", "Sources"], claim: ["Claim", "Claims"], question: ["Open question", "Open questions"], picture: ["Picture", "Pictures"], paper: ["Paper idea", "Paper ideas"] };
export type Guru = { slug: string; name: string; no: number; years: string; about: string; /** Research that already has its own home on the website. */ href?: string };
export type Entry = { id: string; guru: string; kind: Kind; batch: string; n: number; title: string; text?: string; f: [label: string, value: string][]; ev?: string; date?: string; y?: number; con?: "life" | "region" | "world"; lat?: number; lon?: number; /** A known problem. Only the Founder sees it. */ warn?: string; s?: Status };
/** One question on which the sources differ. The kinds are always shown apart, so that a tradition is never read as a proven fact. */
export const VIEW_NAME = { accepted: ["The accepted date", "Used today by Sikh institutions and reference books."], established: ["Established evidence", "What can be checked directly."], tradition: ["Historical traditions", "What the older books tell. They were written long after his lifetime."], disputed: ["Disputed interpretations", "What people argue from the sources."] } as const;
export type View = { date: string; says: string; source: string; written: string; evidence: "Direct" | "Indirect"; how: string; link?: string };
export type Debate = { entry: string; title: string; label: string; statement: string; groups: { kind: keyof typeof VIEW_NAME; rows: View[] }[]; note?: string; /** What the page said before. Nothing is removed from this list. */ changes: { on: string; was: string; now: string; why: string }[] };
export type Pack = { format: string; version: number; made: string; gurus: Guru[]; entries: Entry[] };
export type Mark = { s?: Status; h?: true; /** Published with checks still open. Visitors see a label. */ d?: true };
export type Change = { at: string; field: string; before: string | null; after: string | null };
export type Edit = { id: string; set: Record<string, string>; history: Change[] };
export type Settings = { file: string | null; parts: number; entries: number; uploadedAt: string | null };
/** What a page receives. The last group is only there for the Founder. */
export type Shown = Omit<Entry, "s" | "warn"> & { draft?: true; status?: Status; hidden?: true; warn?: string; edited?: true };
export type EntryView = Shown & { history?: Change[]; labels?: string[]; original?: Record<string, string> };
export type Progress = { guru: Guru; total: number; by: Record<Status, number>; hidden: number; draftLabel: number; warnings: number; questions: number; chapters: { id: string; batch: string; title: string; status: Status; hidden: boolean; draft: boolean; warn?: string; records: number; live: number }[] };
