import {
  FIVE_KS,
  GURUS,
  MATA_GUJRI,
  PANJ_PYARE,
  SAHIBZAADE,
  SHAHEEDS,
} from "@/lib/sikhi-foundations-data";
import { SGGS_31_RAAGS } from "@/lib/raags-data";
import { SIKHI_SOURCES } from "@/lib/deepseek";
import { DEFAULT_PURATAN_WORKS } from "@/lib/puratan-library";
import {
  CURATED_SIKHI_NEWS_ITEMS,
  STARTER_SAMAGAM_FLYERS,
  formatEventDateLabel,
} from "@/lib/samagam-flyers";
import { STARTER_SIKHSTACKS_ARTICLES } from "@/lib/starter-community-content";

export type UniversalSearchCategory =
  | "gurbani"
  | "history"
  | "research"
  | "kirtan"
  | "qna"
  | "news"
  | "researchers"
  | "pages";

export type SourceFilterType = "all" | "primary" | "secondary";

export interface UniversalSearchItem {
  id: string;
  category: UniversalSearchCategory;
  title: string;
  subtitle: string;
  gurmukhi?: string;
  author?: string;
  sourceType?: "primary" | "secondary" | "editorial" | "community";
  href: string;
  keywords?: string;
  badge?: string;
}

export const SEARCH_CATEGORY_LABELS: Record<
  "all" | UniversalSearchCategory,
  string
> = {
  all: "All",
  gurbani: "Gurbani & Granths",
  history: "History & Foundations",
  research: "Publications & Research",
  kirtan: "Kirtan & 31 Raags",
  qna: "Q&A",
  news: "News & Events",
  researchers: "Researchers",
  pages: "Pages",
};

export const SEARCH_SUGGESTIONS = [
  "Ang 473",
  "Japji Sahib",
  "Guru Nanak Dev Ji",
  "Mai Bhago",
  "Raag Asa",
  "Kartarpuri Bir",
  "ਸੋ ਕਿਉ ਮੰਦਾ ਆਖੀਐ",
];

const MATRIARCH_SEARCH_ENTRIES: {
  id: string;
  name: string;
  gurmukhi: string;
  role: string;
  era: string;
}[] = [
  { id: "bebe-nanaki", name: "Bebe Nanaki Ji", gurmukhi: "ਬੇਬੇ ਨਾਨਕੀ ਜੀ", role: "First Sikh & Patron of First Rabab", era: "1464 – 1518 CE" },
  { id: "mata-khivi", name: "Mata Khivi Ji", gurmukhi: "ਮਾਤਾ ਖੀਵੀ ਜੀ", role: "Architect of Guru Ka Langar (Ang 967)", era: "1506 – 1582 CE" },
  { id: "mata-gujri", name: "Mata Gujri Ji", gurmukhi: "ਮਾਤਾ ਗੁਜਰੀ ਜੀ", role: "Guardian of Three Generations of Shaheedi", era: "1624 – 1704 CE" },
  { id: "mai-bhago", name: "Mai Bhago Ji (Mata Bhag Kaur)", gurmukhi: "ਮਾਈ ਭਾਗੋ ਜੀ", role: "Commander at the Battle of Khidrana (Muktsar)", era: "c. 1666 – 1708 CE" },
  { id: "bibi-sharan-kaur", name: "Bibi Sharan Kaur Pabla", gurmukhi: "ਬੀਬੀ ਸ਼ਰਨ ਕੌਰ ਪਬਲਾ", role: "Martyr of Chamkaur Sahib", era: "1704 CE" },
  { id: "bibi-amro", name: "Bibi Amro Ji, Bibi Rup Kaur & Bibi Harsharan Kaur", gurmukhi: "ਬੀਬੀ ਅਮਰੋ ਜੀ", role: "Early Manji Parchariks & Scriptural Preservers", era: "16th–18th Century CE" },
  { id: "mata-sahib-kaur", name: "Mata Sahib Kaur Ji & Mata Sundari Ji", gurmukhi: "ਮਾਤਾ ਸਾਹਿਬ ਕੌਰ ਜੀ", role: "Spiritual Mother of the Khalsa & Hukamnama Issuers", era: "1681 – 1747 CE" },
  { id: "bibi-dalair-kaur", name: "Bibi Dalair Kaur Ji", gurmukhi: "ਬੀਬੀ ਦਲੇਰ ਕੌਰ ਜੀ", role: "Commander of 100 Armed Khalsa Women at Anandpur", era: "c. 1704 CE" },
  { id: "sada-kaur", name: "Sardarni Sada Kaur (Kanhaiya Misl)", gurmukhi: "ਸਰਦਾਰਨੀ ਸਦਾ ਕੌਰ", role: "Architect of the Unification of the Sikh Empire", era: "1762 – 1832 CE" },
  { id: "bibi-rajinder-kaur", name: "Bibi Rajinder Kaur of Patiala", gurmukhi: "ਬੀਬੀ ਰਾਜਿੰਦਰ ਕੌਰ", role: "Princess-General & Stateswoman", era: "1739 – 1791 CE" },
  { id: "maharani-jind-kaur", name: "Maharani Jind Kaur (Mai Jindan)", gurmukhi: "ਮਹਾਰਾਣੀ ਜਿੰਦ ਕੌਰ", role: "Queen Regent of Punjab", era: "1817 – 1863 CE" },
  { id: "bibi-gulab-kaur", name: "Bibi Gulab Kaur", gurmukhi: "ਬੀਬੀ ਗੁਲਾਬ ਕੌਰ", role: "Ghadar Party Revolutionary", era: "c. 1890 – 1941 CE" },
  { id: "bibi-upkar-kaur", name: "Bibi Upkar Kaur & Mothers of 1978–1984", gurmukhi: "ਬੀਬੀ ਉਪਕਾਰ ਕੌਰ", role: "Dharam Yudh Morcha & Human-Rights Witness", era: "1978 – 1984 CE" },
];

export const STATIC_PAGES_INDEX: UniversalSearchItem[] = [
  { id: "page-home", category: "pages", title: "Home — SikhStacks & SikhInterest", subtitle: "Essays, scholarly community research & visual art gallery", href: "/", sourceType: "editorial", keywords: "home sikhstacks sikhinterest sangat lounge" },
  { id: "page-workspace", category: "pages", title: "Personal User Workspace", subtitle: "Saved bookmarks, Ang references, Kirtan playlists, notes & dashboard widgets", href: "/workspace", sourceType: "editorial", keywords: "workspace dashboard bookmarks notes playlists personal privacy" },
  { id: "page-research", category: "pages", title: "Sikh Research Studio & Manuscript Commons", subtitle: "Collections, Harvard/Chicago/MLA citations, manuscript viewer & peer review", href: "/research", sourceType: "editorial", keywords: "research studio manuscript bibtex ris citations corrections orcid" },
  { id: "page-foundations", category: "pages", title: "Foundations of Sikhi", subtitle: "Ten Gurus, Five Ks, Panj Pyare, Sahibzaade & Shaheeds", href: "/foundations", sourceType: "primary", keywords: "foundations 101 ten gurus five ks panj pyare" },
  { id: "page-granths", category: "pages", title: "Granths Library & Puratan Raag Kirtan", subtitle: "Ang 1–1430 BaniDB reader, Puratan Granths & 31 Raags Kirtan", href: "/granths", sourceType: "primary", keywords: "granths gurbani kirtan darpan banidb sggs" },
  { id: "page-matriarchs", category: "pages", title: "Unsung Sikh Women (Matriarchs)", subtitle: "13 foundational Kaurs, commanders, scholars & martyrs", href: "/matriarchs", sourceType: "primary", keywords: "sikh women matriarchs kaur" },
  { id: "page-games", category: "pages", title: "Adaptive Sikhi Learning Games", subtitle: "Gurmukhi Letter Match, Sikh History Quiz & Chardi Kala Sprint", href: "/games", sourceType: "editorial", keywords: "games quiz gurmukhi vocabulary learning" },
  { id: "page-news", category: "pages", title: "Explore, News & Samagam Flyers", subtitle: "Global Kirtan Samagams, Panthic news & Nanakshahi calendar", href: "/news", sourceType: "community", keywords: "news events samagams camps rainsabai nagar kirtan" },
  { id: "page-sources", category: "pages", title: "Scriptural & Historical Sources", subtitle: "Concordance of primary texts, archival links & GurmatVeechar", href: "/sources", sourceType: "primary", keywords: "sources archive manglacharan gurmat veechar ensaaf" },
  { id: "page-qna", category: "pages", title: "Ask the Sangat (Human-Led Q&A)", subtitle: "Community & verified Scholar answers backed by citations", href: "/qna", sourceType: "community", keywords: "qna questions answers scholars sangat" },
  { id: "page-history", category: "pages", title: "Interactive Sikh History Timeline", subtitle: "Chronological eras, Guru Sahibaan, personalities, manuscripts & disputed dates", href: "/history", sourceType: "primary", keywords: "history timeline chronology events misls empire reform disputed dates" },
  { id: "page-gurmukhi", category: "pages", title: "Gurmukhi Learning Academy", subtitle: "35 Painti Akhar letters, canvas handwriting tracing, Laga Matra & reading", href: "/gurmukhi", sourceType: "editorial", keywords: "gurmukhi painti akhar alphabet tracing canvas matra vocabulary reading" },
  { id: "page-exhibitions", category: "pages", title: "Digital Heritage Exhibitions", subtitle: "Puratan manuscripts, paintings, photography, instruments, architecture & literature", href: "/exhibitions", sourceType: "primary", keywords: "exhibitions museum manuscripts paintings photography instruments architecture artefacts" },
  { id: "page-ask", category: "pages", title: "Khoj AI — Supporting Study Companion", subtitle: "Source-grounded synthesis assistant (secondary supporting tool)", href: "/ask", sourceType: "secondary", keywords: "khoj ai search question" },
  { id: "page-nitnem", category: "pages", title: "Personal Nitnem Sanctuary", subtitle: "Daily BaniDB Nitnem reader with Pad Chhed, Larivaar, translations & private resume", href: "/nitnem", sourceType: "primary", keywords: "nitnem japji jaap rehras sohila chaupai anand larivaar bani" },
  { id: "page-dictionary", category: "pages", title: "Gurbani Dictionary & Vocabulary", subtitle: "Referenced Gurmukhi lexicon (Mahan Kosh & Prof. Sahib Singh grammar) + live occurrences", href: "/dictionary", sourceType: "primary", keywords: "dictionary vocabulary gurbani kosh mahan kosh meaning grammar word" },
  { id: "page-circles", category: "pages", title: "Sangat Study Circles", subtitle: "Moderated Sikh study circles, reading lists, university societies & discussions", href: "/circles", sourceType: "community", keywords: "study circles sangat university society group discussion reading list" },
  { id: "page-knowledge-graph", category: "pages", title: "Sikh Knowledge Graph", subtitle: "Referenced links across Guru Sahibaan, personalities, events, Gurdwaras, Granths & publications", href: "/knowledge-graph", sourceType: "primary", keywords: "knowledge graph relationships citations verified disputed heritage network" },
  { id: "page-digitisation", category: "pages", title: "Manuscript Digitisation Studio", subtitle: "Side-by-side Gurmukhi transcription, rotate/crop/zoom, optional client OCR & TXT/JSON export", href: "/digitisation", sourceType: "editorial", keywords: "manuscript digitisation transcription ocr tesseract gurmukhi folio annotation" },
  { id: "page-library", category: "pages", title: "Universal Digital Sikh Library", subtitle: "Search manuscripts, Puratan Granths & external PDFs with reader, citations & study circle links", href: "/library", sourceType: "primary", keywords: "library digital books pdf google drive internet archive manuscripts citations" },
  { id: "page-studio", category: "pages", title: "Academic Publication Editor", subtitle: "Distraction-free Markdown/Gurmukhi writer & citation manager", href: "/studio", sourceType: "editorial", keywords: "write publish studio markdown essay" },
];

export function buildStaticUniversalSearchIndex(): UniversalSearchItem[] {
  const items: UniversalSearchItem[] = [...STATIC_PAGES_INDEX];

  for (const g of GURUS) {
    items.push({
      id: `guru-${g.n}`,
      category: "history",
      title: `${g.n}. ${g.name}`,
      gurmukhi: g.gurmukhi,
      subtitle: `${g.life} · ${g.place} — ${g.contribution}`,
      href: "/foundations",
      sourceType: "primary",
      keywords: `guru sikh history ${g.guruship}`,
      badge: "Foundation",
    });
  }

  for (const k of FIVE_KS) {
    items.push({
      id: `kakaar-${k.id}`,
      category: "history",
      title: `${k.name} (Five Ks / Panj Kakaar)`,
      gurmukhi: k.gurmukhi,
      subtitle: `${k.meaning} — ${k.symbolism}`,
      href: "/foundations",
      sourceType: "primary",
      keywords: "five ks panj kakaar rehat khalsa",
      badge: "Five Ks",
    });
  }

  for (const pp of PANJ_PYARE) {
    items.push({
      id: `pp-${pp.art.artKey}`,
      category: "history",
      title: pp.name,
      gurmukhi: pp.gurmukhi,
      subtitle: `${pp.from} — ${pp.note}`,
      href: "/foundations",
      sourceType: "primary",
      keywords: "panj pyare 1699 vaisakhi khalsa",
      badge: "Panj Pyare",
    });
  }

  for (const sz of SAHIBZAADE) {
    items.push({
      id: `sz-${sz.art.artKey}`,
      category: "history",
      title: sz.name,
      gurmukhi: sz.gurmukhi,
      subtitle: `${sz.age} · ${sz.place} — ${sz.note}`,
      href: "/foundations",
      sourceType: "primary",
      keywords: "sahibzaade shaheed chamkaur sirhind",
      badge: "Sahibzaade",
    });
  }

  items.push({
    id: "history-mata-gujri-foundations",
    category: "history",
    title: MATA_GUJRI.name,
    gurmukhi: MATA_GUJRI.gurmukhi,
    subtitle: MATA_GUJRI.note,
    href: "/foundations",
    sourceType: "primary",
    keywords: "thanda burj sirhind mata gujri",
  });

  for (const sh of SHAHEEDS) {
    items.push({
      id: `shaheed-${sh.art.artKey}`,
      category: "history",
      title: sh.name,
      gurmukhi: sh.gurmukhi,
      subtitle: `${sh.year} — ${sh.note}`,
      href: "/foundations",
      sourceType: "primary",
      keywords: "shaheed martyr sikh history",
      badge: "Shaheed",
    });
  }

  for (const m of MATRIARCH_SEARCH_ENTRIES) {
    items.push({
      id: `mat-${m.id}`,
      category: "history",
      title: m.name,
      gurmukhi: m.gurmukhi,
      subtitle: `${m.era} · ${m.role}`,
      href: `/matriarchs#${m.id}`,
      sourceType: "primary",
      keywords: "sikh women matriarchs kaur history",
      badge: "Matriarch",
    });
  }

  for (const raag of SGGS_31_RAAGS) {
    items.push({
      id: `raag-${raag.order}`,
      category: "kirtan",
      title: `Raag ${raag.name}`,
      gurmukhi: raag.gurmukhi,
      subtitle: `Ang ${raag.angRange} · ${raag.pehar} (${raag.timeWindow}) · ${raag.ras}`,
      href: "/granths#granths-31-raags-section",
      sourceType: "primary",
      keywords: `31 raags gurmat sangeet ${raag.gurus}`,
      badge: `Ang ${raag.angRange}`,
    });
  }

  for (const src of SIKHI_SOURCES) {
    items.push({
      id: `src-${src.id}`,
      category: "gurbani",
      title: src.title,
      gurmukhi: src.gurmukhi,
      subtitle: `${src.reference} · ${src.period} — ${src.excerpt}`,
      href: "/sources",
      sourceType: src.category === "Primary Scripture" || src.category === "Code of Conduct" ? "primary" : "secondary",
      keywords: `${src.category} ${src.keywords.join(" ")}`,
      badge: src.category,
    });
  }

  for (const work of DEFAULT_PURATAN_WORKS) {
    items.push({
      id: `lib-${work.id}`,
      category: "gurbani",
      title: work.title_english,
      gurmukhi: work.title_gurmukhi,
      author: work.author,
      subtitle: `${work.author} · ${work.composition_date} — ${work.summary}`,
      href: work.supports_live_ang_reader && work.default_ang
        ? `/granths?ang=${work.default_ang}`
        : "/granths",
      sourceType: "primary",
      keywords: `${work.category} ${work.manuscript_archive_ref} ${work.language_script}`,
      badge: "Granth / Literature",
    });
  }

  for (const starter of STARTER_SIKHSTACKS_ARTICLES) {
    items.push({
      id: `art-${starter.id}`,
      category: "research",
      title: starter.title,
      author: starter.author_name,
      subtitle: `${starter.category} · ${starter.author_name} — ${starter.summary_short}`,
      href: `/?article=${encodeURIComponent(starter.id)}`,
      sourceType: starter.publication_tier === "scholarly" ? "primary" : "secondary",
      keywords: (starter.tags || []).join(" "),
      badge: starter.category,
    });
  }

  for (const flyer of STARTER_SAMAGAM_FLYERS) {
    items.push({
      id: `flyer-${flyer.id}`,
      category: "news",
      title: flyer.title,
      subtitle: `${formatEventDateLabel(flyer.event_date)} · ${flyer.venue}, ${flyer.city}, ${flyer.country}`,
      href: `/news?flyer=${encodeURIComponent(flyer.id)}`,
      sourceType: "community",
      keywords: `${flyer.category} ${flyer.organizer_name} ${(flyer.tags || []).join(" ")}`,
      badge: "Event",
    });
  }

  for (const news of CURATED_SIKHI_NEWS_ITEMS) {
    items.push({
      id: `news-${news.id}`,
      category: "news",
      title: news.title,
      subtitle: `${news.sourceName} · ${news.summary}`,
      href: "/news#global-news",
      sourceType: "secondary",
      keywords: `${news.category} panthic news`,
      badge: "Dispatch",
    });
  }

  return items;
}

export function detectAngNavigation(rawQuery: string): UniversalSearchItem[] {
  const m = rawQuery.trim().match(/^(?:ang|sggs|ਅੰਗ|ਪੰਨਾ)?\s*[:#-]?\s*(\d{1,4})$/i);
  if (!m) return [];
  const ang = Number(m[1]);
  if (!Number.isInteger(ang) || ang < 1 || ang > 1430) return [];
  return [
    {
      id: `direct-ang-${ang}`,
      category: "gurbani",
      title: `Open Sri Guru Granth Sahib Ji — Ang ${ang}`,
      gurmukhi: `ਅੰਗ ${ang}`,
      subtitle: "Live BaniDB Gurmukhi text, transliteration & Darpan Teeka",
      href: `/granths?ang=${ang}`,
      sourceType: "primary",
      badge: `Ang ${ang}`,
    },
  ];
}

function boundedEditDistance(a: string, b: string, maxDist = 2): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxDist) return maxDist + 1;
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }
  return prev[b.length];
}

export function scoreSearchMatch(item: UniversalSearchItem, rawQuery: string): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 1;
  const titleL = item.title.toLowerCase();
  const gurmukhi = item.gurmukhi || "";
  const haystack = `${titleL} ${item.subtitle.toLowerCase()} ${item.author?.toLowerCase() || ""} ${item.keywords?.toLowerCase() || ""} ${gurmukhi}`;

  if (titleL === q || gurmukhi === rawQuery.trim()) return 200;
  if (titleL.startsWith(q)) return 140;
  if (titleL.includes(q) || gurmukhi.includes(rawQuery.trim())) return 110;
  if (haystack.includes(q)) return 85;

  const terms = q.split(/\s+/).filter(Boolean);
  if (terms.length === 0) return 0;

  const hayTokens = haystack
    .split(/[^a-z0-9\u0A00-\u0A7F]+/)
    .filter((w) => w.length >= 2);

  let totalScore = 0;
  for (const term of terms) {
    if (haystack.includes(term)) {
      totalScore += titleL.includes(term) ? 50 : 30;
      continue;
    }
    // Typo-tolerant fuzzy match on ASCII words >= 4 chars
    if (term.length >= 4 && /^[a-z0-9]+$/.test(term)) {
      const maxEdits = term.length >= 7 ? 2 : 1;
      let best = maxEdits + 1;
      for (const tok of hayTokens) {
        if (Math.abs(tok.length - term.length) > maxEdits) continue;
        const d = boundedEditDistance(term, tok, maxEdits);
        if (d < best) best = d;
        if (best === 1) break;
      }
      if (best <= maxEdits) {
        totalScore += best === 1 ? 22 : 12;
        continue;
      }
    }
    return 0;
  }

  return totalScore;
}

export function splitHighlightSegments(
  text: string,
  rawQuery: string
): { text: string; match: boolean }[] {
  const q = rawQuery.trim();
  if (!q || !text) return [{ text, match: false }];
  const terms = Array.from(
    new Set(
      q
        .split(/\s+/)
        .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .filter((t) => t.length >= 2)
    )
  );
  if (terms.length === 0) return [{ text, match: false }];
  const regex = new RegExp(`(${terms.join("|")})`, "gi");
  const parts = text.split(regex);
  return parts
    .filter((p) => p.length > 0)
    .map((part, idx) => ({
      text: part,
      match: idx % 2 === 1,
    }));
}
