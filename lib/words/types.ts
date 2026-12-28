/** The dictionary a learner sees. The records come from a private file that the Founder uploads. None of it is in the code. */
export type Status = "computer" | "part" | "differ" | "draft";
export type WordLine = { id: number; ang: number; line: number; by: string; raag: string; /** Gurbani, letter for letter. */ t: string; b: string | null; n: string | null; /** The printed heading may name another writer. A person has to decide. */ check?: true };
export type Sense = { id: string; t?: string; x?: string; p?: string; s: Status; v: WordLine[]; why?: string };
export type Entry = {
  w: string; r: string; l: string; n: number; a: number; en: string[]; pa?: string[]; m: Sense[];
  g?: Partial<Record<"kind" | "gender" | "number" | "case" | "person" | "tense" | "made" | "note", string>>;
  read?: string; now?: string; root?: string; lang?: string; hist?: string; forms?: { w: string; how: string }[]; like?: string[]; mk?: string; cov?: string[];
  /** Notes that quote or describe other people's books. They have their own switch. */
  sch?: { t: string; x: string }[];
};
/** Every line of Sri Guru Granth Sahib Ji: number, Ang, line, writer, raag, words, and 1 where the writer is still being checked. */
export type TextLine = [id: number, ang: number, line: number, writer: number, raag: number, t: string, check?: 1];
export type Pack = { format: string; version: number; made: string; words: Entry[]; text?: { writers: string[]; raags: string[]; lines: TextLine[] } };
export type StudyNote = { slug: string; r: string; en: string; pa: string; about: string };
export type Lines = { total: number; page: number; pages: number; items: WordLine[] };

/** What people write over the uploaded record. A field that is not here shows the record's own text. */
export type SenseEdit = { t?: string; x?: string; p?: string; hide?: string };
export type WordChange = { at: string; by: string; field: string; before: string | null; after: string | null };
export type WordEdit = { word: string; en?: string; pa?: string; r?: string; read?: string; now?: string; hide?: string; /** The person who checked this word. */ checked?: string; senses?: Record<string, SenseEdit>; history: WordChange[] };

export type WordCard = { w: string; r: string; en: string; n: number; senses: number; hidden?: boolean; /** In the text, but nobody has written its meaning yet. */ plain?: boolean };
export type Hit = WordCard & { by: "spelling" | "sound" | "meaning"; line?: { t: string; ang: number } };
export type Found = { hits: Hit[]; total: number };
export type WordView = Entry & { related: { w: string; how?: string; n: number }[]; before: string | null; after: string | null; plain?: boolean; near?: WordCard[]; note?: StudyNote; lines?: Lines; checked?: string; edited?: boolean; hidden?: boolean; audio?: { by: string }; edit?: WordEdit; hiddenSenses?: Sense[]; original?: { en: string; pa: string; r: string; read: string; now: string; senses: Record<string, { t: string; x: string; p: string }> } };
export type StudyCard = { key: string; w: string; r: string; meaning: string; pa: string; line: WordLine | null; sure: boolean; audio?: boolean };
export type Letter = { id: string; letter: string; name: string; count: number };
export type HomeData = { count: number; /** Every spelling in the text, with or without a meaning. */ all: number; letters: Letter[]; often: WordCard[]; several: WordCard[]; day: WordCard | null };
export type Settings = { live: boolean; scholars: boolean; file: string | null; parts: number; words: number; meanings: number; uploadedAt: string | null };
export type Who = { founder: boolean; editor: boolean; id: string | null; name: string };
