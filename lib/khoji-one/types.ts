/** One Khoji: every view reads the same records and the same links. */
export const KINDS = ["guru", "topic", "person", "place", "event", "world", "gurbani", "teaching", "sakhi", "journey", "power", "community", "debate", "chapter", "work", "period"] as const;
export type Kind = (typeof KINDS)[number];
/** What a reader can switch on and off. Colour is never the only sign: every dot has its name and kind in words. */
export const GROUPS = [
  { id: "guru", label: "Gurus", kinds: ["guru"], light: "#a86700", dark: "#f3bd4e" },
  { id: "topic", label: "Topics", kinds: ["topic"], light: "#4a5375", dark: "#c3cbe4" },
  { id: "people", label: "People", kinds: ["person", "community"], light: "#1f5fd0", dark: "#7fb0ff" },
  { id: "places", label: "Places and journeys", kinds: ["place", "journey"], light: "#0b7a5b", dark: "#55cfa4" },
  { id: "events", label: "Events and rulers", kinds: ["event", "power", "period"], light: "#b3341f", dark: "#ff9a80" },
  { id: "world", label: "World history", kinds: ["world"], light: "#6d6f78", dark: "#a4a8b8" },
  { id: "teachings", label: "Gurbani and teachings", kinds: ["gurbani", "teaching"], light: "#7a3fb0", dark: "#cba0f5" },
  { id: "sakhis", label: "Sakhis and debates", kinds: ["sakhi", "debate"], light: "#a8357c", dark: "#f191c9" },
  { id: "texts", label: "Chapters and sources", kinds: ["chapter", "work"], light: "#3f6b7c", dark: "#8dc3d6" },
] as const satisfies readonly { id: string; label: string; kinds: readonly Kind[]; light: string; dark: string }[];
export type GroupId = (typeof GROUPS)[number]["id"];
const GROUP_OF = Object.fromEntries(GROUPS.flatMap((g) => g.kinds.map((k) => [k, g.id]))) as Record<Kind, GroupId>;
export const groupOf = (k: Kind): GroupId => GROUP_OF[k];
export const KIND_NAME: Record<Kind, string> = { guru: "Guru", topic: "Topic", person: "Person", place: "Place", event: "Event", world: "World history", gurbani: "Gurbani", teaching: "Teaching or institution", sakhi: "Sakhi", journey: "Journey", power: "Kingdom or empire", community: "Community", debate: "Debate", chapter: "Chapter", work: "Source or manuscript", period: "Period" };

export const EVIDENCE = {
  E1: "Document of the time", E2: "Gurbani", E3: "Near the time", E4: "Later Sikh history", E5: "Told in tradition", E6: "Modern scholarship", E7: "Disputed or not supported", E8: "Our own estimate",
} as const;
export type Ev = keyof typeof EVIDENCE;
/** The layers a reader must always be able to tell apart. Anything disputed, or dated by our own estimate, says so first. */
export const LAYERS = [{ id: "sure", label: "Established evidence", ev: ["E1", "E2", "E3"] }, { id: "told", label: "Historical tradition", ev: ["E4", "E5"] }, { id: "modern", label: "Modern scholarship", ev: ["E6"] }, { id: "open", label: "Interpretation or dispute", ev: ["E7", "E8"] }] as const;
export type LayerId = (typeof LAYERS)[number]["id"];
export const layerOf = (ev: readonly string[] | undefined): LayerId | null => (ev?.some((e) => e === "E7" || e === "E8") ? "open" : LAYERS.find((l) => ev?.some((e) => (l.ev as readonly string[]).includes(e)))?.id ?? null);

/** How two records are linked. The first form reads from the first record to the second; the other reads back. */
export const LINKS = {
  succeeded: ["was followed by", "followed"], family: ["is family of", "is family of"], served: ["served", "was served by"], taught: ["taught", "learned from"], met: ["met", "met"],
  visited: ["is said to have visited", "is linked by tradition to"], lived: ["lived at", "was home to"], born: ["was born at", "is the birthplace of"], founded: ["founded", "was founded by"], at: ["happened at", "is where this happened"],
  took_part: ["took part in", "involved"], discusses: ["discusses", "is discussed in"], part: ["has the topic", "is a topic of"], in: ["includes", "belongs to"], by: ["is by", "composed"], mentions: ["names", "is named in"],
  cites: ["uses the source", "is used in"], same_time: ["happened in the same years as", "happened in the same years as"], related: ["is linked with", "is linked with"], leads: ["led to", "grew from"], stop: ["passes through", "is on"],
} as const satisfies Record<string, readonly [string, string]>;
export type LinkType = keyof typeof LINKS;

export type Node = {
  /** The first visible record with identical text, Ang and writer. Only a presentation hint. */
  quoteGroup?: string;
  bibliography?: string[];
  id: string; kind: Kind; label: string; pa?: string; /** Other names and spellings, for search. */ alt?: string[]; sum?: string;
  y0?: number; y1?: number; /** The date as the research writes it. */ date?: string; lat?: number; lon?: number; /** How exact the position is. */ prec?: string; modern?: string;
  ev?: Ev[]; /** The Gurus this record belongs to. */ g?: string[]; /** Tracks of world history. */ tr?: string[]; /** How a world event relates to Sikh history. */ con?: Con; /** Where the full text is read. */ href?: string;
  /** A manuscript, and not a printed book or an article. */ ms?: true; /** Checks are still open. */ draft?: true; /** There is no research on this yet. */ empty?: true; /** Only for the Founder: visitors do not see it. */ priv?: true; hid?: true;
};
export type Edge = { a: string; b: string; t: LinkType; /** Words of its own, where the type alone is not enough. */ say?: string; ev?: Ev[]; dis?: true; src?: string; id?: string; /** Found by the computer in the text of a record. */ auto?: true };
export const linkKey = (e: Pick<Edge, "a" | "b" | "t">) => `${e.a}|${e.t}|${e.b}`;
export type Con = "documented" | "possible" | "same" | "compare";
export const CON_NAME: Record<Con, [string, string]> = { documented: ["Documented link", "A source connects this with Punjab or the Gurus."], possible: ["Possible influence", "Shared conditions, or a link that is suggested and not proven."], same: ["Same years only", "It happened in the same years. No link is known."], compare: ["Modern comparison", "A theme that writers compare today. It says nothing about influence."] };
export const TRACKS = [
  { id: "sikh", label: "Sikh history" }, { id: "punjab", label: "Punjab" }, { id: "india", label: "Indian subcontinent" }, { id: "mughal", label: "Mughals and Afghans" }, { id: "britain", label: "Britain" }, { id: "europe", label: "Continental Europe" }, { id: "ottoman", label: "Ottoman Empire" }, { id: "mideast", label: "Middle East" }, { id: "casia", label: "Central Asia" }, { id: "china", label: "China and East Asia" }, { id: "africa", label: "Africa" }, { id: "americas", label: "Americas" },
  { id: "trade", label: "Trade and exploration" }, { id: "science", label: "Science" }, { id: "religion", label: "Religious reform" }, { id: "politics", label: "Politics" }, { id: "economy", label: "Economic history" }, { id: "print", label: "Printing and learning" },
] as const;
export type TrackId = (typeof TRACKS)[number]["id"];
export type Route = { id: string; name: string; kind: "trade" | "journey" | "disputed"; y0: number; y1: number; note: string; cite: string; pts: [lat: number, lon: number, label: string][] };
export type Region = { id: string; name: string; y0: number; y1: number; light: string; dark: string; note: string; poly: [number, number][] };
export type Topic = { id: string; label: string; /** Which part of the Guru’s workspace it opens in. */ tab: TabId };
export const TABS = [
  { id: "life", label: "Life chapters" }, { id: "timeline", label: "Timeline" }, { id: "map", label: "Map" }, { id: "graph", label: "Connections" }, { id: "family", label: "Family" }, { id: "people", label: "People of the time" }, { id: "gurbani", label: "Gurbani and teachings" }, { id: "institutions", label: "Institutions" }, { id: "economy", label: "Social and economic history" }, { id: "politics", label: "Rulers and politics" }, { id: "world", label: "World history" }, { id: "sakhis", label: "Sakhis" }, { id: "debates", label: "Debates" }, { id: "manuscripts", label: "Manuscripts" }, { id: "sources", label: "Sources" }, { id: "related", label: "Related research" },
] as const;
export type TabId = (typeof TABS)[number]["id"];
export type Network = { rev: string; gurus: string[]; nodes: Node[]; edges: Edge[]; routes: Route[]; regions: Region[]; /** Record numbers that now belong to one shared record. */ was: Record<string, string> };
/** What a record’s own panel shows. */
export type Detail = { node: Node; text?: string; facts: [string, string][]; sources: { title: string; url?: string; note?: string }[]; debate?: import("@/lib/gurus/types").Debate; from: { id: string; title: string; words?: string }[]; claims?: { say: string; note?: string }[] };

/** What an assistant or a researcher suggests. Only the Founder sees it, and nothing happens until he says so. */
export type Advice = { a: string; b: string; say: "same" | "different"; sure: "high" | "medium" | "low"; why: string };
export type PlaceAdvice = { id: string; what: "point" | "region" | "open"; lat?: number; lon?: number; /** What stands there today. */ today?: string; /** What is known of the place in the years of the research. */ then?: string; sure?: "high" | "medium" | "low"; why: string; source?: string };
export type OpenQuestion = { what: string; why: string; next?: string; part?: string };
export type Pack = { advice: Advice[]; places: PlaceAdvice[]; open: OpenQuestion[] };
