/**
 * Canonical chronological structure for studying Sri Guru Nanak Dev Ji (1469–1539 CE) in Khoji.
 *
 * This module contains ONLY public historical framing, linkages to existing published records,
 * and an honest register of missing research dossiers. It never invents narratives or stores
 * unpublished research text.
 */
import type { KhojiArticleRef, KhojiLibrary, KhojiRecord } from "./types";
import { articlesForRecord } from "./library";

export type MissingResearchGap = {
  id: string;
  batch: string;
  title: string;
  period: string;
  detail: string;
};

export type NanakChronologyStage = {
  id: string;
  order: number;
  period: string;
  periodPa: string;
  title: string;
  titlePa: string;
  summary: string;
  /** Published Khoji record IDs that anchor this chapter of Guru Nanak Dev Ji's life. */
  recordIds: string[];
  /**
   * Normalized topic slugs used to attach matching research documents (docId) and published
   * Founder articles (originDocId) without hardcoding internal filenames or unpublished content.
   */
  docKeys: string[];
  /** Optional note about historiographical caution (e.g., traditional vs. documented routes). */
  caution?: string;
  /** Present when an original research dossier for part of this stage is missing from the archive. */
  missingResearch?: MissingResearchGap;
};

export const MISSING_RESEARCH_GAPS: MissingResearchGap[] = [
  {
    id: "gap-batch-01-talwandi",
    batch: "Batch 01",
    title: "Talwandi, early life and family",
    period: "c. 1469–1485 CE",
    detail:
      "The original research dossier for Rai Bhoi Ki Talwandi, early life and family has not yet been recovered or imported. Published entries rely on existing cited records rather than generated text.",
  },
  {
    id: "gap-batch-02-sultanpur",
    batch: "Batch 02",
    title: "Sultanpur Lodhi, Kurukshetra and Bhai Mardana Ji",
    period: "c. 1485–1499 CE",
    detail:
      "The original research dossier covering Sultanpur Lodhi, the Modikhana, Kurukshetra and Bhai Mardana Ji has not yet been recovered or imported. No replacement narrative has been generated.",
  },
  {
    id: "gap-batch-03b-01-gaya",
    batch: "Batch 03B.01",
    title: "Gaya",
    period: "Eastern Udasi",
    detail:
      "The original research dossier for Gaya is missing from the archive. Other eastern stops connect when their dossiers are published.",
  },
];

export const GURU_NANAK_CHRONOLOGY: NanakChronologyStage[] = [
  {
    id: "nanak-01-talwandi",
    order: 1,
    period: "1469 – c. 1485",
    periodPa: "੧੪੬੯ – ਲਗਭਗ ੧੪੮੫",
    title: "Birth and early life at Rai Bhoi Ki Talwandi",
    titlePa: "ਰਾਏ ਭੋਇ ਕੀ ਤਲਵੰਡੀ ਵਿਖੇ ਪ੍ਰਕਾਸ਼ ਤੇ ਮੁੱਢਲਾ ਜੀਵਨ",
    summary:
      "Sri Guru Nanak Dev Ji was born at Rai Bhoi Ki Talwandi (present-day Nankana Sahib) to Mata Tripta Ji and Mehta Kalu Ji. Early Sikh tradition preserves differing birth months (Vaisakh and Katak Puranmashi), which historians discuss alongside later Janamsakhi accounts.",
    recordIds: ["hist-1469-prakash", "loc-nankana"],
    docKeys: ["talwandi", "early-life", "nankana"],
    caution: "Janamsakhi accounts preserve differing dates for the birth month; devotional commemoration and historical dating are distinguished.",
    missingResearch: MISSING_RESEARCH_GAPS[0],
  },
  {
    id: "nanak-02-sultanpur",
    order: 2,
    period: "c. 1485 – 1499",
    periodPa: "ਲਗਭਗ ੧੪੮੫ – ੧੪੯੯",
    title: "Sultanpur Lodhi, Modikhana, Kurukshetra and Bhai Mardana Ji",
    titlePa: "ਸੁਲਤਾਨਪੁਰ ਲੋਧੀ, ਮੋਦੀਖ਼ਾਨਾ, ਕੁਰੂਕਸ਼ੇਤਰ ਅਤੇ ਭਾਈ ਮਰਦਾਨਾ ਜੀ",
    summary:
      "As a young adult, Guru Nanak Dev Ji worked in Sultanpur Lodhi before beginning his extended journeys with Bhai Mardana Ji. Japji Sahib stands at the opening of Sri Guru Granth Sahib Ji as the foundational statement of his teaching.",
    recordIds: ["loc-sultanpur", "bani-japji"],
    docKeys: ["sultanpur", "kurukshetra", "mardana", "modikhana"],
    caution: "Specific episodes from Sultanpur Lodhi and Kurukshetra draw primarily on Janamsakhi literature.",
    missingResearch: MISSING_RESEARCH_GAPS[1],
  },
  {
    id: "nanak-03-udasi-east",
    order: 3,
    period: "c. 1500 – 1515",
    periodPa: "ਲਗਭਗ ੧੫੦੦ – ੧੫੧੫",
    title: "Eastern journey (First Udasi): Gaya, Jagannath Puri, Bengal and Assam",
    titlePa: "ਪੂਰਬੀ ਉਦਾਸੀ: ਗਯਾ, ਜਗਨਨਾਥ ਪੁਰੀ, ਬੰਗਾਲ ਅਤੇ ਆਸਾਮ",
    summary:
      "The traditional eastern journey links Punjab with Patna, Gaya, Jagannath Puri, Bengal and Assam. The order and exact itinerary of individual stops differ across the Janamsakhi traditions.",
    recordIds: ["route-udasi-east", "loc-patna"],
    docKeys: ["gaya", "jagannath-puri", "jagannath", "puri", "bengal", "assam"],
    caution: "Route order and individual stops vary between Janamsakhis; this stage is not plotted as a single fixed path.",
    missingResearch: MISSING_RESEARCH_GAPS[2],
  },
  {
    id: "nanak-04-udasi-himalayas",
    order: 4,
    period: "c. 1515 – 1518",
    periodPa: "ਲਗਭਗ ੧੫੧੫ – ੧੫੧੮",
    title: "Northern and Himalayan journeys",
    titlePa: "ਉੱਤਰੀ ਅਤੇ ਹਿਮਾਲਿਆਈ ਯਾਤਰਾਵਾਂ",
    summary:
      "Accounts associated with Uttarakhand (Nanakmatta, Reetha Sahib), Nepal (Kathmandu), Sikkim (Gurudongmar, Chungthang), Tibet–Ladakh (Pathar Sahib), and Mount Kailash (Sumer) reflect a mix of later historical, commemorative and traditional records.",
    recordIds: [],
    docKeys: ["uttarakhand", "nanakmatta", "reetha", "nepal", "kathmandu", "sikkim", "gurudongmar", "chungthang", "tibet-ladakh", "tibet", "ladakh", "pathar-sahib", "sumer-kailash", "kailash", "siddhas", "himalayan"],
    caution: "Several Himalayan sites rest on oral, commemorative or disputed traditions; inspect each linked dossier and source register before drawing historical conclusions.",
  },
  {
    id: "nanak-05-udasi-west",
    order: 5,
    period: "c. 1518 – 1521",
    periodPa: "ਲਗਭਗ ੧੫੧੮ – ੧੫੨੧",
    title: "Western journeys: Pakpattan, Multan, Mecca and Baghdad",
    titlePa: "ਪੱਛਮੀ ਯਾਤਰਾਵਾਂ: ਪਾਕਪਟਨ, ਮੁਲਤਾਨ, ਮੱਕਾ ਅਤੇ ਬਗ਼ਦਾਦ",
    summary:
      "The western travels connect Punjab’s Sufi centres at Pakpattan and Multan with traditions of journeys to Mecca and Baghdad, alongside Panja Sahib in Janamsakhi accounts.",
    recordIds: ["loc-panja-sahib"],
    docKeys: ["pakpattan", "ajodhan", "multan", "mecca", "baghdad"],
    caution: "Primary textual attestations and later epigraphic or travel accounts vary widely across these locations; each record marks its evidentiary basis.",
  },
  {
    id: "nanak-06-kartarpur",
    order: 6,
    period: "c. 1521 – 1539",
    periodPa: "ਲਗਭਗ ੧੫੨੧ – ੧੫੩੯",
    title: "Achal Batala and the Kartarpur Sahib community",
    titlePa: "ਅਚਲ ਬਟਾਲਾ ਅਤੇ ਕਰਤਾਰਪੁਰ ਸਾਹਿਬ ਦੀ ਸੰਗਤ",
    summary:
      "After his journeys, Guru Nanak Dev Ji settled at Kartarpur on the River Ravi, establishing daily kirtan, honest labour (kirat), shared remembrance (naam) and communal dining (pangat / langar). Bhai Gurdas Ji also recounts his dialogue with yogis at Achal Batala.",
    recordIds: ["event-kartarpur-1521", "loc-kartarpur-ravi"],
    docKeys: ["achal-batala", "batala", "kartarpur"],
  },
  {
    id: "nanak-07-guruship",
    order: 7,
    period: "1539",
    periodPa: "੧੫੩੯",
    title: "Passing on the Guruship to Guru Angad Dev Ji",
    titlePa: "ਗੁਰੂ ਅੰਗਦ ਦੇਵ ਜੀ ਨੂੰ ਗੁਰਗੱਦੀ ਸੌਂਪਣੀ",
    summary:
      "In 1539 CE, Guru Nanak Dev Ji entrusted the Guruship to Bhai Lehna Ji — Guru Angad Dev Ji — ensuring continuity of Gurbani, community leadership, Gurmukhi teaching and Guru Ka Langar at Khadur Sahib.",
    recordIds: ["hist-1539-gurumukhi-langar", "guru-angad", "pers-mata-khivi", "bani-balwand-satta"],
    docKeys: ["angad", "khadur", "guruship"],
  },
  {
    id: "nanak-08-parallel-world",
    order: 8,
    period: "1469 – 1539",
    periodPa: "੧੪੬੯ – ੧੫੩੯",
    title: "Meanwhile in the wider world",
    titlePa: "ਉਸ ਸਮੇਂ ਦਾ ਸੰਸਾਰ",
    summary:
      "Contemporary developments across South Asia, the Middle East, Central Asia, Europe, Africa, East Asia and the Americas frame Guru Nanak Dev Ji’s lifetime. Chronological coincidence does not imply historical influence unless direct contact is documented.",
    recordIds: [],
    docKeys: ["parallel-world", "world-history"],
    caution: "Events occurring in the same decades are shown strictly for historical context, never as presumed influence without documented evidence.",
  },
];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function matchesDocKey(value: string | null | undefined, keys: string[]): boolean {
  if (!value || !keys.length) return false;
  const hay = norm(value);
  return keys.some((k) => {
    const needle = norm(k);
    return needle.length >= 4 && (hay === needle || hay.includes(needle));
  });
}

export type ResolvedStage = {
  stage: NanakChronologyStage;
  records: KhojiRecord[];
  articles: KhojiArticleRef[];
  hasPublishedNarrative: boolean;
  /** True when the Founder research view contains a matching draft dossier for this stage. */
  draftDocIds: string[];
};

/**
 * Resolves a chronological stage against the live Khoji library and published Founder articles
 * so every chapter links directly to real records, narratives, places, people and journeys.
 */
export function resolveStageMatches(
  stage: NanakChronologyStage,
  library: KhojiLibrary,
  articles: KhojiArticleRef[] = library.articles ?? [],
  availableDocIds: string[] = []
): ResolvedStage {
  const byId = new Map<string, KhojiRecord>();
  for (const r of library.records) {
    byId.set(r.id, r);
    for (const sub of r.research ?? []) byId.set(sub.id, r);
  }

  const matchedRecords = new Map<string, KhojiRecord>();
  for (const id of stage.recordIds) {
    const hit = byId.get(id);
    if (hit) matchedRecords.set(hit.id, hit);
  }
  for (const r of library.records) {
    const allDocs = [r.docId, ...(r.research ?? []).map((x) => x.docId)];
    if (allDocs.some((d) => matchesDocKey(d, stage.docKeys))) {
      matchedRecords.set(r.id, r);
    }
    if (stage.id === "nanak-08-parallel-world" && r.kind === "world") {
      matchedRecords.set(r.id, r);
    }
  }

  const records = [...matchedRecords.values()].sort(
    (a, b) => (a.yearStart ?? 9999) - (b.yearStart ?? 9999) || a.title.localeCompare(b.title)
  );

  const matchedArticles = new Map<string, KhojiArticleRef>();
  for (const r of records) {
    for (const a of articlesForRecord(r, articles)) matchedArticles.set(a.id, a);
  }
  for (const a of articles) {
    if (matchesDocKey(a.originDocId, stage.docKeys) || a.khojiIds.some((id) => matchedRecords.has(id) || stage.recordIds.includes(id))) {
      matchedArticles.set(a.id, a);
    }
  }

  const draftDocIds = [...new Set(
    availableDocIds.filter((id) => matchesDocKey(id, stage.docKeys))
  )];

  const hasPublishedNarrative =
    matchedArticles.size > 0 ||
    records.some((r) => [r.docId, ...(r.research ?? []).map((x) => x.docId)].some((d) => d && availableDocIds.includes(d)));

  return {
    stage,
    records,
    articles: [...matchedArticles.values()],
    hasPublishedNarrative,
    draftDocIds,
  };
}
