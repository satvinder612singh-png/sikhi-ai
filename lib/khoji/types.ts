/**
 * Khoji — shared shapes and labels. No research text lives here or anywhere else in this repository: public pages are
 * built from entries the site already publishes, and everything else is read from server-only storage.
 */
export type KhojiKind =
  | "person" | "place" | "site" | "event" | "journey" | "bani" | "manuscript" | "idea" | "tradition" | "world";
export type KhojiEvidence =
  | "documented" | "literary" | "tradition" | "disputed" | "commemorative" | "symbolic" | "context";
export type KhojiLinkClass = KhojiEvidence | "coincidence" | "thematic";
export type KhojiStatus = "draft" | "pending" | "review" | "approved" | "held" | "published";
export type KhojiCitation = { text: string; kind?: "primary" | "secondary"; url?: string | null };
export type KhojiImage = { src: string; alt: string; credit: string; page: string; licence: string };

export type KhojiRecord = {
  id: string;
  kind: KhojiKind;
  title: string;
  titlePa?: string | null;
  aka?: string[];
  period?: string | null;
  yearStart?: number | null;
  yearEnd?: number | null;
  region?: string | null;
  modern?: string | null;
  summary: string;
  evidence: KhojiEvidence;
  lat?: number | null;
  lon?: number | null;
  coordNote?: string | null;
  /** What is uncertain, or how accounts differ. */
  note?: string | null;
  why?: string | null;
  relation?: string[];
  sourceIds?: string[];
  citations?: KhojiCitation[];
  docId?: string | null;
  /** "main" when this record is the subject of its location file, so the file's reading levels open here. */
  docRole?: string | null;
  /** One of WORLD_ZONES, for events elsewhere in the world. */
  zone?: string | null;
  sameAs?: string | null;
  blockers?: string[];
  ang?: number | null;
  image?: KhojiImage | null;
  /** The page on LearnSikhi that already covers this subject. */
  href?: string | null;
  hrefLabel?: string | null;
  status: KhojiStatus;
  /** Present when a research record is shown together with a published one about the same subject. */
  research?: KhojiRecord[];
};
export type KhojiLink = {
  id: string; from: string; to: string; label: string; cls: KhojiLinkClass; cite?: string | null; note?: string | null;
  status: KhojiStatus;
};
export type KhojiSource = {
  id: string; title: string; creator?: string | null; locator?: string | null; url?: string | null;
  establishes?: string | null; limits?: string | null; inspection?: string | null; docId?: string | null;
};
export type KhojiClaim = { id: string; docId?: string | null; claim: string; basis?: string | null; classification?: string | null; assessment?: string | null };
export type KhojiCorrection = {
  id: string; docId?: string | null; where: string; original?: string | null; severity: "critical" | "high" | "medium" | "low";
  finding: string; correction: string; check?: string | null; applied?: boolean; status: "open" | "resolved";
};
export type KhojiVisual = {
  id: string; docId?: string | null; title: string; rights: string; subject?: string | null; creator?: string | null;
  page?: string | null; licence?: string | null; notes?: string | null; credit?: string | null; status: KhojiStatus;
};
export type KhojiGap = { id: string; kind: string; title: string; detail?: string | null; status: "open" | "resolved" };
export type KhojiDocument = {
  id: string; title: string; batch: string; file?: string | null; bytes?: number | null; words?: number | null;
  sha256?: string | null; corrected?: boolean; status: KhojiStatus;
};
/** The five parts of a location file that readers see. Research notes outside these parts are never sent to visitors. */
export type KhojiLevels = Partial<Record<1 | 2 | 3 | 4 | 5, string>>;

/** Published article connected to one or more Khoji entries or a research dossier. */
export type KhojiArticleRef = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category?: string;
  publication_mode?: "full" | "excerpt" | "reference";
  verification?: "unverified" | "sources_checked" | null;
  review_status?: string | null;
  khojiIds: string[];
  originDocId?: string | null;
};

export type KhojiLibrary = { records: KhojiRecord[]; links: KhojiLink[]; sources: KhojiSource[]; articles?: KhojiArticleRef[] };
export type KhojiResearch = KhojiLibrary & {
  claims: KhojiClaim[]; corrections: KhojiCorrection[]; visuals: KhojiVisual[]; gaps: KhojiGap[]; documents: KhojiDocument[];
};

type Label = { en: string; pa: string };
export const KIND_META: Record<KhojiKind, Label & { plural: string; pluralPa: string }> = {
  person: { en: "Person", pa: "ਸ਼ਖ਼ਸੀਅਤ", plural: "People", pluralPa: "ਸ਼ਖ਼ਸੀਅਤਾਂ" },
  place: { en: "Place", pa: "ਅਸਥਾਨ", plural: "Places", pluralPa: "ਅਸਥਾਨ" },
  site: { en: "Gurdwara or site", pa: "ਗੁਰਦੁਆਰਾ", plural: "Gurdwaras and sites", pluralPa: "ਗੁਰਦੁਆਰੇ" },
  event: { en: "Event", pa: "ਘਟਨਾ", plural: "Events", pluralPa: "ਘਟਨਾਵਾਂ" },
  journey: { en: "Journey", pa: "ਯਾਤਰਾ", plural: "Journeys", pluralPa: "ਯਾਤਰਾਵਾਂ" },
  bani: { en: "Gurbani", pa: "ਗੁਰਬਾਣੀ", plural: "Gurbani", pluralPa: "ਗੁਰਬਾਣੀ" },
  manuscript: { en: "Text or manuscript", pa: "ਗ੍ਰੰਥ", plural: "Texts and manuscripts", pluralPa: "ਗ੍ਰੰਥ ਤੇ ਬੀੜਾਂ" },
  idea: { en: "Teaching or idea", pa: "ਸਿੱਖਿਆ", plural: "Teachings and ideas", pluralPa: "ਸਿੱਖਿਆਵਾਂ" },
  tradition: { en: "Religious tradition", pa: "ਪਰੰਪਰਾ", plural: "Religious traditions", pluralPa: "ਪਰੰਪਰਾਵਾਂ" },
  world: { en: "World event", pa: "ਸੰਸਾਰ", plural: "World events", pluralPa: "ਸੰਸਾਰ ਦੀਆਂ ਘਟਨਾਵਾਂ" },
};
export const KIND_ORDER = Object.keys(KIND_META) as KhojiKind[];

export const EVIDENCE_META: Record<KhojiEvidence, Label & { blurb: string }> = {
  documented: { en: "Documented", pa: "ਦਸਤਾਵੇਜ਼ੀ", blurb: "Named in the historical or scriptural sources cited." },
  literary: { en: "Early literary account", pa: "ਮੁੱਢਲੀ ਲਿਖਤ", blurb: "Told in early Sikh writing, such as Bhai Gurdas Ji’s Vaaran or the Janamsakhis." },
  tradition: { en: "Traditional association", pa: "ਪਰੰਪਰਾਗਤ", blurb: "Held in Sikh or local tradition. Early written evidence is limited." },
  disputed: { en: "Disputed", pa: "ਵਿਵਾਦਿਤ", blurb: "Sources or scholars disagree." },
  commemorative: { en: "Modern commemorative site", pa: "ਯਾਦਗਾਰੀ ਅਸਥਾਨ", blurb: "A later building or shrine that remembers a visit or event." },
  symbolic: { en: "Symbolic or cosmological", pa: "ਪ੍ਰਤੀਕਾਤਮਕ", blurb: "Belongs to sacred geography. It has no confirmed position on a map." },
  context: { en: "Historical background", pa: "ਇਤਿਹਾਸਕ ਪਿਛੋਕੜ", blurb: "Part of the wider world of the time." },
};
export const LINK_CLASS_LABEL: Record<KhojiLinkClass, string> = {
  documented: "Documented link", literary: "Early literary account", tradition: "Traditional link", disputed: "Accounts differ",
  commemorative: "Later commemoration", symbolic: "Symbolic link", context: "Historical background",
  coincidence: "Same years only", thematic: "Shared theme",
};
export const STATUS_LABEL: Record<KhojiStatus, string> = {
  draft: "Draft", pending: "Pending verification", review: "Under review", approved: "Approved", held: "Held", published: "Published",
};
/** How a world event relates to Sikh history. A coincidence of dates is never presented as a connection. */
export const RELATION_META: Record<string, { label: string; blurb: string }> = {
  A: { label: "Demonstrated relationship", blurb: "The sources connect this event with Sikh history." },
  B: { label: "Wider network", blurb: "It shaped routes, rulers or places that appear in Sikh history." },
  C: { label: "Shared conditions", blurb: "It affected the same region or way of life." },
  D: { label: "Thematic comparison", blurb: "A useful comparison. No contact is claimed." },
  E: { label: "Same years only", blurb: "It happened at the same time. No connection is claimed." },
  F: { label: "Speculative", blurb: "A connection has been suggested without good evidence." },
};
export const WORLD_ZONES: [string, string][] = [
  ["punjab", "Punjab"], ["subcontinent", "Indian subcontinent"], ["himalaya", "Himalayan regions"], ["central-asia", "Central Asia"],
  ["persia", "Persia"], ["ottoman", "Ottoman territories"], ["europe", "Europe"], ["africa", "Africa"], ["china", "China"],
  ["east-asia", "East Asia"], ["southeast-asia", "Southeast Asia"], ["americas", "The Americas"],
];
