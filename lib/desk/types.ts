/** My Research Desk: the Founder's private workspace. Nothing in it is ever sent to a visitor. */
export const GURUS: [slug: string, name: string][] = [["guru-nanak", "Guru Nanak Dev Ji"], ["guru-angad", "Guru Angad Dev Ji"], ["guru-amar-das", "Guru Amar Das Ji"], ["guru-ram-das", "Guru Ram Das Ji"], ["guru-arjan", "Guru Arjan Dev Ji"], ["guru-hargobind", "Guru Hargobind Sahib Ji"], ["guru-har-rai", "Guru Har Rai Ji"], ["guru-har-krishan", "Guru Har Krishan Ji"], ["guru-tegh-bahadur", "Guru Tegh Bahadur Ji"], ["guru-gobind-singh", "Guru Gobind Singh Ji"], ["general", "All other research"]];
export const guruName = (slug: string) => GURUS.find(([s]) => s === slug)?.[1] ?? "All other research";

export const KINDS = { chapter: "Chapter", document: "Document", paper: "Paper", claim: "Claim", person: "Person", place: "Place", event: "Event", world: "World history", sakhi: "Sakhi", gurbani: "Gurbani reference", question: "Open question", debate: "Disputed point", picture: "Picture or map", source: "Source", register: "List to check", data: "Data", note: "Note", file: "File" } as const;
export type Kind = keyof typeof KINDS;

/** The steps of the work, in order. “Published” is never set by hand: it is only true when the page is really open on the website. */
export const STATES = { draft: "Private draft", progress: "Research in progress", completed: "Research completed", verify: "Needs checking", review: "Independent review", approved: "Founder approved", archived: "Archived" } as const;
export type State = keyof typeof STATES;
/** A file can never say that a person has checked or approved something. */
export const IMPORT_STATES: State[] = ["draft", "progress", "completed", "verify", "archived"];
export const safeState = (s: unknown): State => (IMPORT_STATES.includes(s as State) ? (s as State) : s === "review" || s === "approved" || s === "published" ? "verify" : "draft");

export type FileInfo = { sha: string; name: string; type: string; size: number };
export type Item = {
  /** The permanent number. It never changes. */ id: string; kind: Kind; t: string; g: string; b?: string; s: State;
  /** Subject, source, researcher, folder. */ sub?: string; src?: string; by?: string; dir?: string; /** Years it is about. */ y?: [number, number];
  /** The checksum of its words, and which version this is. */ sha: string; n: number; w: number; at: string;
  /** The Founder changed it here, so no upload may replace it. */ me?: true; file?: FileInfo; /** Where it stood before it was archived. */ was?: State;
  /** A different text that came with an upload and waits for an answer. */ ask?: { sha: string; at: string; from: string; t?: string }; /** Its page on the website. */ kh?: string; /** Other numbers under which the same words arrived. */ also?: string[];
};
export type Fact = [string, string];
export type Content = { text: string; facts?: Fact[]; data?: unknown };
export type Version = { n: number; sha: string; at: string; by: "you" | "upload"; say: string; t: string };

/** One record as it is announced before an upload. The words follow only when they are not here yet. */
export type Told = Omit<Item, "n" | "at" | "me" | "ask" | "kh" | "was"> & { /** The same words, without spaces and signs. */ tn: string; old?: { sha: string; at?: string; say?: string }[] };
export type Fate = "new" | "changed" | "ask" | "same" | "older" | "twice" | "answered" | "web" | "history";
export const FATES: Record<Fate, string> = { new: "New", changed: "Changed, the old version is kept", ask: "Needs your decision", same: "Already here, nothing to do", older: "An older version that you already have", twice: "The same words are here under another number", answered: "You already kept your own version", web: "Already on your website, word for word", history: "Older versions added" };
export type Line = { id: string; t: string; g: string; b?: string; fate: Fate; with?: string };
export type Report = { id: string; name: string; at: string; by?: string; state: "open" | "done"; counts: Partial<Record<Fate, number>>; files: number; lines?: Line[] };
export type Desk = { items: Item[]; v: number; uploads: Report[]; backup: string | null; plans: Record<string, number>; tidy: boolean };
export type WebPage = { id: string; t: string; kind: string; g: string[]; priv?: true };
export const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{2,99}$/;

async function hex(data: Uint8Array): Promise<string> { const d = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", data as Uint8Array<ArrayBuffer>)); let s = ""; for (const b of d) s += b.toString(16).padStart(2, "0"); return s; }
export const shaOf = (x: string | Uint8Array) => hex(typeof x === "string" ? new TextEncoder().encode(x) : x);
/** Plain words have the checksum of the file they came from. Anything more has the checksum of all its parts. */
export const contentSha = (c: Content) => shaOf(!c.facts?.length && c.data === undefined ? c.text : JSON.stringify([c.text, c.facts ?? [], c.data ?? null]));
/** Tells whether two texts say the same, whatever their spaces and signs. */
export const sameWords = async (s: string) => (await shaOf(s.normalize("NFC").replace(/[^\p{L}\p{M}\p{N}]+/gu, "").toLowerCase())).slice(0, 20);
export const countWords = (s: string) => s.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’-]*/gu)?.length ?? 0;
export const century = (y?: [number, number]) => (y ? [...new Set([Math.floor(y[0] / 100) + 1, Math.floor(y[1] / 100) + 1])] : []);
/** A small line diff: what stayed, what went and what came. */
export function compare<T>(a: T[], b: T[], key: (x: T) => string = String): { how: "same" | "gone" | "came"; x: T }[] {
  let from = 0, endA = a.length, endB = b.length; const ka = a.map(key), kb = b.map(key), out: { how: "same" | "gone" | "came"; x: T }[] = [];
  while (from < endA && from < endB && ka[from] === kb[from]) from += 1;
  while (endA > from && endB > from && ka[endA - 1] === kb[endB - 1]) { endA -= 1; endB -= 1; }
  for (let i = 0; i < from; i += 1) out.push({ how: "same", x: b[i] });
  const n = endA - from, m = endB - from;
  if (n * m > 4_000_000) { for (let i = from; i < endA; i += 1) out.push({ how: "gone", x: a[i] }); for (let j = from; j < endB; j += 1) out.push({ how: "came", x: b[j] }); }
  else {
    const w = m + 1, t = new Uint32Array((n + 1) * w); for (let i = n - 1; i >= 0; i -= 1) for (let j = m - 1; j >= 0; j -= 1) t[i * w + j] = ka[from + i] === kb[from + j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
    let i = 0, j = 0; while (i < n || j < m) { if (i < n && j < m && ka[from + i] === kb[from + j]) { out.push({ how: "same", x: b[from + j] }); i += 1; j += 1; } else if (i < n && (j >= m || t[(i + 1) * w + j] >= t[i * w + j + 1])) { out.push({ how: "gone", x: a[from + i] }); i += 1; } else { out.push({ how: "came", x: b[from + j] }); j += 1; } }
  }
  for (let k = endB; k < b.length; k += 1) out.push({ how: "same", x: b[k] });
  return out;
}
