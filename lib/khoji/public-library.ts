/**
 * The Khoji library every visitor can read. It is assembled only from entries LearnSikhi already publishes (the
 * knowledge graph, heritage atlas, history timeline and exhibitions), with entries about the same subject joined.
 * Nothing here is new research. Reviewed research is added at run time, once the Founder publishes it.
 */
import { HERITAGE_EXHIBITION_ITEMS } from "@/lib/heritage-exhibitions";
import { ATLAS_JOURNEY_ROUTES, HERITAGE_ATLAS_LOCATIONS, type HeritageAtlasLocation } from "@/lib/sikh-heritage-atlas";
import { SIKH_HISTORY_TIMELINE, type HistoricalEventRecord } from "@/lib/sikh-history-data";
import { KNOWLEDGE_EDGES, KNOWLEDGE_NODES, type KnowledgeNodeType } from "@/lib/sikh-knowledge-graph";
import { commonsImageSrc } from "@/lib/foundations/foundations-schema";
import type { KhojiCitation, KhojiEvidence, KhojiKind, KhojiLibrary, KhojiLink, KhojiLinkClass, KhojiRecord } from "./types";
import { angHref } from "@/lib/ang-reference";

export const KHOJI_CENTRE = "guru-nanak";

const KIND: Record<KnowledgeNodeType, KhojiKind> = {
  guru: "person", personality: "person", event: "event", location: "place", gurdwara: "site",
  manuscript: "manuscript", publication: "manuscript", vocabulary: "idea", exhibition: "manuscript",
};
/** Atlas and timeline entries that describe a subject the knowledge graph already holds. */
const SAME: Record<string, string> = {
  "loc-amritsar": "gurd-harmandir-sahib", "loc-anandpur": "gurd-anandpur-sahib", "loc-damdama": "gurd-damdama-sahib",
  "loc-nanded": "gurd-hazur-sahib", "hist-1521-kartarpur": "event-kartarpur-1521", "hist-1604-adi-granth": "event-adi-granth-1604",
  "hist-1699-khalsa": "event-khalsa-1699", "hist-1705-muktsar": "event-muktsar-1705", "hist-1708-granth-guruship": "event-nanded-1708",
};
/** Places whose link with Guru Nanak Dev Ji rests on tradition or later accounts in the entry's own wording and sources. */
const TRADITIONAL = new Set(["loc-sultanpur", "loc-panja-sahib"]);
const NANAK_PLACES: Record<string, [string, KhojiLinkClass]> = {
  "loc-nankana": ["Birthplace", "documented"], "loc-sultanpur": ["Worked here as a young man", "tradition"],
  "loc-panja-sahib": ["Visit told in Janamsakhi accounts", "tradition"], "loc-patna": ["On the traditional eastern journey", "tradition"],
};
const EVENT_PLACES: Record<string, string[]> = {
  "hist-1469-prakash": ["loc-nankana"], "event-kartarpur-1521": ["loc-kartarpur-ravi"], "hist-1606-akal-takht": ["gurd-harmandir-sahib"],
  "event-muktsar-1705": ["loc-muktsar"], "hist-1710-sirhind": ["loc-sirhind"], "hist-1737-bhai-mani-singh": ["loc-lahore"],
  "hist-1799-lahore-sarkar": ["loc-lahore"], "hist-1925-gurdwara-act": ["loc-nankana", "gurd-harmandir-sahib"],
  "hist-1947-modern-panth": ["loc-kartarpur-ravi"],
};
const PEOPLE: Record<string, string> = {
  "Guru Nanak Dev Ji": "guru-nanak", "Guru Angad Dev Ji": "guru-angad", "Guru Angad Dev Ji (Bhai Lehna)": "guru-angad",
  "Guru Arjan Dev Ji": "guru-arjan", "Guru Hargobind Sahib Ji": "guru-hargobind", "Guru Tegh Bahadur Ji": "guru-tegh-bahadur",
  "Guru Gobind Singh Ji": "guru-gobind-singh", "Bhai Gurdas Ji": "pers-bhai-gurdas", "Mata Khivi Ji": "pers-mata-khivi",
  "Mai Bhago Ji": "pers-mai-bhago", "Bhai Mani Singh Ji": "pers-bhai-mani-singh", "Bhai Kahn Singh Nabha": "pers-kahn-singh-nabha",
  "Bhai Mahan Singh": "person-bhai-mahan-singh", "Bhai Mahan Singh Ji": "person-bhai-mahan-singh",
};
const slug = (name: string) => "person-" + name.toLowerCase().replace(/\b(ji|dr\.|prof\.|sardar)\b\.?/g, "").replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
const personId = (name: string) => PEOPLE[name] ?? slug(name);
const years = (label?: string | null): [number | null, number | null] => {
  const found = (label || "").replace(/\([^)]*\bBK\)/g, "").replace(/(\d{2})(\d{2})\/(\d{2})\b/g, "$1$2").match(/\b1[3-9]\d{2}\b|\b20\d{2}\b/g)?.map(Number) ?? [];
  return found.length ? [found[0], found.length > 1 && found[found.length - 1] > found[0] ? found[found.length - 1] : null] : [null, null];
};
const list = (names: string[]) => names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

let built: KhojiLibrary | null = null;

/** The entries the site already publishes. Without arguments, as they ship with the site; otherwise with the Founder's edits. */
export function getPublicKhojiLibrary(edited?: { timeline: HistoricalEventRecord[]; places: HeritageAtlasLocation[] }): KhojiLibrary {
  if (!edited && built) return built;
  const timeline = edited?.timeline ?? SIKH_HISTORY_TIMELINE, places = edited?.places ?? HERITAGE_ATLAS_LOCATIONS;
  const records = new Map<string, KhojiRecord>();
  const links = new Map<string, KhojiLink>();
  const link = (from: string, to: string, label: string, cls: KhojiLinkClass, cite?: string | null, note?: string | null) => {
    if (from === to || !records.has(from) || !records.has(to)) return;
    if (links.has(`${from}--${to}`) || links.has(`${to}--${from}`)) return;
    links.set(`${from}--${to}`, { id: `${from}--${to}`, from, to, label, cls, cite, note, status: "published" });
  };
  const add = (record: Omit<KhojiRecord, "status">) => { records.set(record.id, { ...record, status: "published" }); };

  for (const n of KNOWLEDGE_NODES) {
    const [yearStart, yearEnd] = years(/^SGGS/.test(n.eraOrDate || "") ? null : n.eraOrDate);
    add({
      id: n.id, kind: KIND[n.type], title: n.labelEn, titlePa: n.labelPa, period: n.eraOrDate ?? null, yearStart, yearEnd,
      summary: n.summary, evidence: "documented", citations: [{ text: n.primaryCitation }],
      href: n.href, hrefLabel: n.sectionLabel,
    });
  }

  const atlas = new Map<string, HeritageAtlasLocation>();
  for (const l of places) {
    const id = SAME[l.id] ?? l.id;
    atlas.set(id, l);
    const [yearStart, yearEnd] = years(l.yearLabel);
    const evidence: KhojiEvidence = TRADITIONAL.has(l.id) ? "tradition" : "documented";
    const citations: KhojiCitation[] = l.citations.map((c) => ({ text: `${c.author}, ${c.title}`, kind: c.classification }));
    const old = records.get(id);
    add({
      ...(old ?? { id, kind: "place" as const, title: l.nameEn, titlePa: l.namePa, summary: l.summary, href: `/history?view=atlas&loc=${l.id}`, hrefLabel: "Heritage atlas" }),
      aka: old && old.title !== l.nameEn ? [l.nameEn] : [],
      period: old?.period ?? l.yearLabel, yearStart: old?.yearStart ?? yearStart, yearEnd: old?.yearEnd ?? yearEnd,
      region: l.modernRegion, evidence, lat: l.lat, lon: l.lon,
      coordNote: l.coordinatesPrecision === "exact_site" ? "Position of the present-day site" : "Approximate area",
      note: l.disputedNote ?? null, why: old && old.summary !== l.summary ? l.summary : null,
      citations: [...(old?.citations ?? []), ...citations],
    });
  }

  for (const e of timeline) {
    const id = SAME[e.id] ?? e.id;
    const old = records.get(id);
    const [, yearEnd] = years(e.dateLabel);
    add({
      ...(old ?? { id, kind: "event" as const, title: e.title, summary: e.summary, href: "/history", hrefLabel: "History timeline" }),
      aka: old && old.title !== e.title ? [e.title] : [],
      period: e.dateLabel, yearStart: e.yearSort, yearEnd, region: e.place, evidence: "documented",
      note: e.disputedNote ?? old?.note ?? null, why: old && old.summary !== e.summary ? e.summary : null,
      citations: [...(old?.citations ?? []), ...e.references.map((r) => ({ text: r.citation, kind: r.kind }))],
    });
  }

  // People named in the published entries above who have no entry of their own yet.
  const named = new Map<string, { name: string; at: Set<string> }>();
  const mention = (name: string, at: string) => {
    const id = personId(name);
    const entry = named.get(id) ?? { name, at: new Set<string>() };
    entry.at.add(at);
    named.set(id, entry);
  };
  for (const [id, l] of atlas) l.keyFigures.forEach((name) => mention(name, id));
  for (const e of timeline) e.personalities.forEach((name) => mention(name, SAME[e.id] ?? e.id));
  for (const [id, { name, at }] of named) {
    if (records.has(id)) continue;
    const places = [...at].map((x) => records.get(x)!);
    const citations = new Map(places.flatMap((p) => p.citations ?? []).map((c) => [c.text, c]));
    add({
      id, kind: "person", title: name, summary: `Named in LearnSikhi’s ${places.length > 1 ? "entries" : "entry"} for ${list(places.map((p) => p.title))}.`,
      evidence: "documented", citations: [...citations.values()].slice(0, 5),
    });
  }

  // Compositions the timeline already points readers to.
  add({
    id: "bani-japji", kind: "bani", title: "Japji Sahib", titlePa: "ਜਪੁ", ang: 1, evidence: "documented",
    summary: "The opening composition of Sri Guru Granth Sahib Ji, on Ang 1.",
    citations: [{ text: "Sri Guru Granth Sahib Ji, Ang 1", kind: "primary" }], href: angHref(1), hrefLabel: "Open Ang 1",
  });
  add({
    id: "bani-balwand-satta", kind: "bani", title: "Ramkali Ki Vaar (Balwand and Satta)", ang: 967, evidence: "documented",
    summary: "The passage on Ang 967 of Sri Guru Granth Sahib Ji that names Mata Khivi Ji and the langar.",
    citations: [{ text: "Sri Guru Granth Sahib Ji, Ang 967", kind: "primary" }], href: angHref(967), hrefLabel: "Open Ang 967",
  });

  for (const r of ATLAS_JOURNEY_ROUTES) {
    const [yearStart, yearEnd] = years(r.nameEn);
    add({
      id: r.id, kind: "journey", title: r.nameEn.replace(/\s*\([^)]*\)\s*$/, "").replace(/ -> /g, " to "), titlePa: r.namePa,
      period: r.nameEn.match(/\(([^)]*)\)\s*$/)?.[1] ?? null, yearStart, yearEnd,
      summary: r.precisionNote.replace(/ -> /g, " to "), evidence: r.precision === "disputed_route" ? "disputed" : "documented",
      note: r.precision === "disputed_route" ? "The order and the stops differ between the Janamsakhis, so this journey is not drawn as a fixed route." : "A simplified journey between recorded stops, not an exact track.",
      citations: r.citation.split("; ").map((text) => ({ text })), href: "/history?view=atlas", hrefLabel: "Heritage atlas",
    });
  }

  for (const exhibit of HERITAGE_EXHIBITION_ITEMS) {
    const record = records.get(exhibit.id);
    const src = commonsImageSrc(exhibit.item.source_url || "");
    if (!record || !src) continue;
    record.image = {
      src, alt: exhibit.item.title, credit: exhibit.item.source_attribution || "Wikimedia Commons",
      page: exhibit.item.source_url || "", licence: exhibit.item.copyright_status || "",
    };
  }

  for (const e of KNOWLEDGE_EDGES) {
    link(e.sourceId, e.targetId, e.predicate.charAt(0).toUpperCase() + e.predicate.slice(1), e.status === "disputed" ? "disputed" : "documented", e.citation, e.disputeNote);
  }
  for (const [place, [label, cls]] of Object.entries(NANAK_PLACES)) link(KHOJI_CENTRE, place, label, cls);
  link(KHOJI_CENTRE, "hist-1469-prakash", "Prakash, 1469", "documented");
  link(KHOJI_CENTRE, "bani-japji", "Opening Bani", "documented", "Sri Guru Granth Sahib Ji, Ang 1");
  link(KHOJI_CENTRE, "route-udasi-east", "Traditional eastern journey", "disputed");
  link("hist-1539-gurumukhi-langar", "bani-balwand-satta", "Primary source", "documented");
  link("pers-mata-khivi", "bani-balwand-satta", "Named on Ang 967", "documented", "Sri Guru Granth Sahib Ji, Ang 967");
  for (const [event, places] of Object.entries(EVENT_PLACES)) places.forEach((place) => link(event, place, "Where it happened", "documented"));
  for (const r of ATLAS_JOURNEY_ROUTES) r.pointIds.forEach((p) => link(r.id, SAME[p] ?? p, "Stop on this journey", r.precision === "disputed_route" ? "disputed" : "documented"));
  for (const [id, { at }] of named) at.forEach((x) => link(id, x, "Named in this entry", TRADITIONAL.has(x) ? "tradition" : "documented"));

  const library: KhojiLibrary = { records: [...records.values()], links: [...links.values()], sources: [] };
  if (!edited) built = library;
  return library;
}
