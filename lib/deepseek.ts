import { stripAiGurbani, type GurbaniLookup } from "@/lib/gurbani-question";
import { looksLikeGurbani } from "@/lib/learning-content";
import { BoundedTtlCache } from "@/lib/bounded-cache";
import { generateWithSequentialFallback } from "@/lib/gemini-client";

export type ErrorCode = string | number;

export const ASK_PROMPT_VERSION = "v2-sequential";
export const ASK_SOURCE_VERSION = "sources-v1";

const publicAskCache = new BoundedTtlCache<{
  answer: string;
  model: string;
}>({
  maxEntries: 80,
  defaultTtlMs: 30 * 60 * 1000, // 30 minutes
});

export function getPublicAskCacheStats() {
  return publicAskCache.stats();
}

export function clearPublicAskCache() {
  publicAskCache.clear();
}

function stableStringHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ ch, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

function buildPublicAskCacheKey(question: string): string {
  const normalized = question.trim().toLowerCase().replace(/\s+/g, " ");
  const digest = stableStringHash(
    `${ASK_PROMPT_VERSION}|${ASK_SOURCE_VERSION}|${normalized}`
  );
  return `ask:${digest}`;
}

export type SourceItem = {
  id: string;
  title: string;
  gurmukhi?: string;
  category:
    | "Primary Scripture"
    | "Canonical Exegesis"
    | "Historical Text"
    | "Code of Conduct"
    | "Independent Scholarship";
  reference: string;
  period: string;
  excerpt: string;
  detailedNotes: string[];
  keywords: string[];
};

export type ApiLogEntry = {
  id: string;
  timestamp: string;
  question: string;
  model: string;
  status: number;
  durationMs: number;
  preview: string;
};

const globalForState = globalThis as unknown as {
  sikhiLogs?: ApiLogEntry[];
  cachedModels?: string[];
};

if (!globalForState.sikhiLogs) {
  globalForState.sikhiLogs = [];
}

export function addApiLog(entry: Omit<ApiLogEntry, "id" | "timestamp">) {
  const newEntry: ApiLogEntry = {
    id: Math.random().toString(36).slice(2, 9),
    timestamp: new Date().toLocaleTimeString(),
    ...entry,
  };
  globalForState.sikhiLogs = [newEntry, ...(globalForState.sikhiLogs || [])].slice(0, 30);
  return newEntry;
}

export function getApiLogs(): ApiLogEntry[] {
  return globalForState.sikhiLogs || [];
}

export const SIKHI_SOURCES: SourceItem[] = [
  {
    id: "sggs-ang-1",
    title: "Sri Guru Granth Sahib Ji — Japji Sahib",
    gurmukhi: "ੴ ਸਤਿ ਨਾਮੁ ਕਰਤਾ ਪੁਰਖੁ ਨਿਰਭਉ ਨਿਰਵੈਰੁ",
    category: "Primary Scripture",
    reference: "Ang 1–8 • Guru Nanak Dev Ji",
    period: "1604 CE • Adi Granth Compilation",
    excerpt:
      "Establishes Ik Onkar (One Universal Creator), the cosmic law of Hukam (Divine Will), and spiritual realization through Naam and truthful living.",
    detailedNotes: [
      "Japji Sahib opens Sri Guru Granth Sahib Ji on Ang 1 with the Mool Mantar, defining the Divine as Ik Onkar—One indivisible, timeless, fearless, and rancor-free Reality.",
      "In the first Pauri, Guru Nanak Dev Ji asks how one can become truthful (Sachiara) and dissolve the veil of falsehood, answering: 'Hukam Rajai Chalna Nanak Likhia Naal'—by walking in harmony with Hukam, the Divine Order woven into existence.",
      "Rather than blind fate, Hukam in Gurbani represents the cosmic moral and natural law that governs creation. Recognizing Hukam dissolves Haumai (self-centered ego) and aligns the mind with peace, humility, and purposeful action."
    ],
    keywords: ["hukam", "ik onkar", "naam", "japji", "god", "creator", "ego", "haumai", "meaning", "mool mantar"],
  },
  {
    id: "sggs-langar",
    title: "Sri Guru Granth Sahib Ji — Ramkali Ki Vaar",
    gurmukhi: "ਲੰਗਰੁ ਚਲੈ ਗੁਰ ਸਬਦਿ ਹਰਿ ਤੋਟਿ ਨ ਆਵੀ ਖਟੀਐ ॥",
    category: "Primary Scripture",
    reference: "Ang 967 • Rai Balwand & Satta Doom",
    period: "16th Century CE",
    excerpt:
      "Describes the sacred institution of Langar where all sit together as equals (Pangat) sharing food blessed through Seva and Gur Shabad.",
    detailedNotes: [
      "Ramkali Ki Vaar (Ang 966–968), composed by the rababi bards Rai Balwand and Satta Doom in the court of Guru Arjan Dev Ji, chronicles the continuity of the Divine Light (Jot) across the Sikh Gurus and praises the institution of Guru ka Langar.",
      "The bani highlights how Mata Khivi Ji, spouse of Guru Angad Dev Ji, personally oversaw the Langar, serving nourishing kheer (rice pudding prepared with ghee) with warmth and generosity while the spiritual Langar of the Guru's Shabad flowed inexhaustibly.",
      "Founded by Guru Nanak Dev Ji and institutionalized by subsequent Gurus, Langar dismantles caste, gender, and social hierarchies by requiring emperors and commoners alike to sit on the same floor in Pangat (rows of equality) and engage in Seva (selfless service)."
    ],
    keywords: ["langar", "ramkali", "vaar", "seva", "equality", "food", "kitchen", "pangat", "mata khivi", "caste", "purpose"],
  },
  {
    id: "bhai-gurdas-vaaran",
    title: "Vaaran Bhai Gurdas Ji",
    gurmukhi: "ਕਿਰਤਿ ਵਿਰਤਿ ਕਰਿ ਧਰਮ ਦੀ ਹਥਹੁ ਦੇ ਕੈ ਭਲਾ ਮਨਾਵੈ ॥",
    category: "Canonical Exegesis",
    reference: "Vaar 1 & Vaar 6 • Bhai Gurdas Ji",
    period: "Early 17th Century CE",
    excerpt:
      "Details the three pillars of Sikhi—Naam Japna, Kirat Karni (honest labour), and Vand Chhakna (sharing with others)—alongside Miri-Piri.",
    detailedNotes: [
      "Blessed by Guru Arjan Dev Ji as the 'Key to Sri Guru Granth Sahib Ji' (Kunji), the 40 Vaaran of Bhai Gurdas Ji provide the primary historical and theological commentary on early Sikh life and Gurbani.",
      "Bhai Gurdas Ji explains how a Gursikh integrates spirituality into daily life through three core principles: Naam Japna (remembering the Divine), Kirat Karni (earning an honest, ethical livelihood), and Vand Chhakna (sharing one's earnings and food with those in need).",
      "His writings also document Guru Nanak Dev Ji's Udasis (travels) and defend Guru Hargobind Sahib Ji's adoption of Miri and Piri—explaining that just as a thorny hedge protects an orchard of flowers, temporal sovereignty protects spiritual dharma."
    ],
    keywords: ["bhai gurdas", "vaaran", "kirat", "vand", "pillars", "history", "guru nanak", "honest", "sharing"],
  },
  {
    id: "dasam-granth",
    title: "Sri Dasam Granth Sahib & Miri-Piri Tradition",
    gurmukhi: "ਚੁਂ ਕਾਰ ਅਜ਼ ਹਮਾ ਹੀਲਤੇ ਦਰ ਗੁਜ਼ਸ਼ਤ ॥ ਹਲਾਲ ਅਸਤ ਬੁਰਦਨ ਬ ਸ਼ਮਸ਼ੀਰ ਦਸਤ ॥",
    category: "Historical Text",
    reference: "Guru Hargobind Sahib Ji & Guru Gobind Singh Ji",
    period: "17th – Early 18th Century CE",
    excerpt:
      "Articulates Miri-Piri (temporal and spiritual authority), the Sant-Sipahi (Saint-Soldier) ideal, and standing up for justice.",
    detailedNotes: [
      "Miri (temporal/worldly responsibility) and Piri (spiritual authority) were formally united by the sixth Guru, Guru Hargobind Sahib Ji, who wore two swords and established Sri Akal Takht Sahib facing Harimandir Sahib in Amritsar.",
      "In Sikhi, spirituality (Piri) and social justice (Miri) cannot be separated: inner devotion must guide political and social action, ensuring power is exercised solely to protect the weak and uphold righteousness (Dharam).",
      "Guru Gobind Singh Ji culminated this ideal in 1699 by establishing the Khalsa Panth as Sant-Sipahi (Saint-Soldiers), writing in the Zafarnama that when all peaceful remedies against tyranny are exhausted, defending justice is righteous."
    ],
    keywords: ["miri", "piri", "khalsa", "sword", "justice", "guru gobind singh", "guru hargobind", "akal takht", "sant sipahi"],
  },
  {
    id: "traditional-sikh-historians",
    title: "Nirmale Scholars, Classical Kavis & Traditional Sikh Historians",
    gurmukhi: "ਨਿਰਮਲੇ ਵਿਦਵਾਨ, ਪੁਰਾਤਨ ਕਵੀ ਅਤੇ ਸਿੱਖ ਇਤਿਹਾਸਕਾਰ",
    category: "Canonical Exegesis",
    reference: "Pandit Tara Singh Narotam • Giani Gian Singh • Bhai Kahn Singh Nabha • Prof. Sahib Singh",
    period: "17th–20th Century CE",
    excerpt:
      "Preserves Gurmat exegesis, Gurbani grammar (Viyakaran), classical poetry, and primary Sikh historiography across Nirmale, Kavi, Bhagat, and modern scholarly lineages.",
    detailedNotes: [
      "Nirmale scholars such as Pandit Tara Singh Narotam, Giani Gian Singh (Twarikh Guru Khalsa), and the Mahakavi Santokh Singh lineage authored foundational lexicons, commentaries, and historical chronicles.",
      "Classical Kavis—Bhai Gurdas Ji (Vaaran), Kavi Sainapati (Sri Gur Sobha), and Mahakavi Santokh Singh (Suraj Prakash)—recorded eyewitness testimony and poetic theology of the Guru period.",
      "19th and 20th-century Sikh historians and exegetes including Bhai Rattan Singh Bhangu (Sri Gur Panth Prakash), Bhai Kahn Singh Nabha (Mahan Kosh), Bhai Vir Singh, and Prof. Sahib Singh (Gurbani Viyakaran & Darpan) preserved Sikh primary sources with enduring rigor."
    ],
    keywords: ["nirmale", "nirmaliye", "kavi", "historian", "bhangu", "nabha", "mahan kosh", "vir singh", "sahib singh", "tara singh narotam", "gian singh", "bhagat", "suraj prakash"],
  },
  {
    id: "sggs-kudrat-ecology",
    title: "Sri Guru Granth Sahib Ji — Pavan Guru Pani Pita & Kudrat",
    gurmukhi: "ਪਵਣੁ ਗੁਰੂ ਪਾਣੀ ਪਿਤਾ ਮਾਤਾ ਧਰਤਿ ਮਹਤੁ ॥",
    category: "Primary Scripture",
    reference: "Ang 8 & Ang 463 • Guru Nanak Dev Ji",
    period: "16th Century CE • Japji Sahib & Asa Di Vaar",
    excerpt:
      "Elevates Air to the Guru, Water to the Father, and Earth to the Great Mother, establishing the sacredness of Kudrat (Nature) and ecological stewardship as living Seva.",
    detailedNotes: [
      "In the concluding Salok of Japji Sahib (Ang 8), Guru Nanak Dev Ji establishes a relational cosmology—'Pavan Guru Pani Pita Mata Dharat Mahat'—where Air is revered as the Guru, Water as the Father, and the vast Earth as the Great Mother in whose lap day and night nurture all living beings.",
      "In Asa Di Vaar (Ang 463), Gurbani proclaims 'Balihari Kudrat Vasia Tera Ant Na Jai Lakhia'—the Creator is not separate from creation, but abides within Kudrat (Nature) itself. Polluting rivers, degrading soil, or exploiting ecosystems is therefore a direct violation of sacred kinship.",
      "Coupled with Bhagat Kabir Ji's teaching of Santokh (contentment and simplicity, Ang 1372) and the Sikh prayer for Sarbat da Bhala (the welfare of all creation), Gurmat calls for zero-waste Langar, ethical consumption, and active climate stewardship."
    ],
    keywords: ["ecology", "nature", "kudrat", "pavan", "pani", "dharat", "environment", "earth", "water", "air", "climate", "sarbat da bhala", "santokh", "waste"],
  },
  {
    id: "bhai-nand-lal-ji",
    title: "Kalaam-e-Goya, Ganjnama & Zindaginama — Bhai Nand Lal Ji",
    gurmukhi: "ਕਲਾਮ-ਏ-ਗੋਯਾ ਅਤੇ ਗੰਜਨਾਮਾ (ਭਾਈ ਨੰਦ ਲਾਲ ਜੀ)",
    category: "Canonical Exegesis",
    reference: "Bhai Nand Lal Goya • Anandpur Sahib Literature",
    period: "Late 17th – Early 18th Century CE",
    excerpt:
      "Classical Persian devotional poetry and prose composed in Guru Gobind Singh Ji's court, illuminating Gurmat mysticism alongside Vaaran Bhai Gurdas Ji.",
    detailedNotes: [
      "Bhai Nand Lal Ji (Goya) served closely in the darbar of Guru Gobind Singh Ji at Anandpur Sahib and authored Divan-e-Goya, Zindaginama, Tausif-o-Sana, Ganjnama, and Jot Bigaas.",
      "Across classical Sikh tradition, Bhai Nand Lal Ji's Persian compositions stand alongside Vaaran Bhai Gurdas Ji as approved Parvanic literature suitable for Kirtan and spiritual reflection, distinct from Sri Guru Granth Sahib Ji itself."
    ],
    keywords: ["nand lal", "goya", "ganjnama", "zindaginama", "kalaam", "persian", "anandpur"],
  },
  {
    id: "sahib-singh-harbans-singh-exegesis",
    title: "Prof. Sahib Singh (Gurbani Viyakaran & Darpan) & Giani Harbans Singh",
    gurmukhi: "ਪ੍ਰੋ. ਸਾਹਿਬ ਸਿੰਘ (ਦਰਪਣ ਤੇ ਵਿਆਕਰਣ) ਅਤੇ ਗਿਆਨੀ ਹਰਬੰਸ ਸਿੰਘ",
    category: "Independent Scholarship",
    reference: "Prof. Sahib Singh • Giani Harbans Singh (Adi SGGS Darshan)",
    period: "20th Century CE • Independent Sikh Exegesis",
    excerpt:
      "Grammatical Gurbani interpretation grounded in internal Gurmukhi vowel/case morphology rather than arbitrary sectarian glosses, always kept distinct from canonical Bani.",
    detailedNotes: [
      "Prof. Sahib Singh's Gurbani Viyakaran (1939) and ten-volume Sri Guru Granth Sahib Darpan established rigorous linguistic rules for reading Gurmukhi matras (aukar, sihari) consistently.",
      "Giani Harbans Singh's multi-volume Adi Sri Guru Granth Sahib Darshan complements grammatical exegesis with accessible Punjabi commentary anchored in primary scripture and Kahn Singh Nabha's Mahan Kosh."
    ],
    keywords: ["sahib singh", "darpan", "viakaran", "grammar", "harbans singh", "teeka", "exegesis", "meaning"],
  },
  {
    id: "kahn-singh-vir-singh-lexicon",
    title: "Bhai Kahn Singh Nabha (Mahan Kosh) & Bhai Vir Singh (Santhya & Literature)",
    gurmukhi: "ਭਾਈ ਕਾਨ੍ਹ ਸਿੰਘ ਨਾਭਾ (ਮਹਾਨ ਕੋਸ਼) ਅਤੇ ਭਾਈ ਵੀਰ ਸਿੰਘ",
    category: "Independent Scholarship",
    reference: "Gurshabad Ratnakar Mahan Kosh • Santhya Sri Guru Granth Sahib",
    period: "Late 19th – Mid-20th Century CE",
    excerpt:
      "Foundational Sikh lexicography, textual bibliography, and literary exposition rooted in classical manuscript research and comparative Gurmat vocabulary.",
    detailedNotes: [
      "Bhai Kahn Singh Nabha (1861–1938) authored the encyclopaedic Mahan Kosh (1930) and Gurmat Martand, verifying Gurmukhi vocabulary, historical sites, and musical terms with primary citations.",
      "Bhai Vir Singh (1872–1957) edited critical editions of Puratan Janamsakhi, Sri Gur Pratap Suraj Granth, and Santhya Pothi of Sri Guru Granth Sahib Ji."
    ],
    keywords: ["kahn singh nabha", "mahan kosh", "vir singh", "santhya", "dictionary", "lexicon", "encyclopaedia"],
  },
  {
    id: "independent-sikh-historians",
    title: "Kavi Sainapati, Bhai Rattan Singh Bhangu, Karam Singh & Dr. Ganda Singh",
    gurmukhi: "ਕਵੀ ਸੈਨਾਪਤਿ, ਰਤਨ ਸਿੰਘ ਭੰਗੂ, ਕਰਮ ਸਿੰਘ ਹਿਸਟੋਰੀਅਨ ਤੇ ਡਾ. ਗੰਡਾ ਸਿੰਘ",
    category: "Historical Text",
    reference: "Sri Gur Sobha (1711) • Panth Prakash (1841) • Kattak Ki Visakh • Archival History",
    period: "18th – 20th Century CE",
    excerpt:
      "Cornerstone Sikh historical sources combining contemporaneous Guru-darbar poetry, oral Khalsa memory, and modern archival source criticism.",
    detailedNotes: [
      "Kavi Sainapati's Sri Gur Sobha (1711 CE) preserves crucial early Khalsa testimony from Anandpur and Nanded; Bhai Rattan Singh Bhangu's Sri Gur Panth Prakash (1841 CE) records oral Dal Khalsa sovereignty traditions.",
      "Karam Singh Historian pioneered critical comparative Janamsakhi verification (Kattak Ki Visakh, 1913), later deepened by Dr. Ganda Singh's archival Persian and Marathi corroboration."
    ],
    keywords: ["sainapati", "gur sobha", "bhangu", "panth prakash", "karam singh", "ganda singh", "history", "historians", "khalsa"],
  },
];

export function matchSourcesForQuestion(question: string): SourceItem[] {
  const q = question.toLowerCase();
  const scored = SIKHI_SOURCES.map((s) => {
    let score = 0;
    if (q.includes(s.title.toLowerCase())) score += 10;
    for (const kw of s.keywords) {
      if (q.includes(kw)) score += 3;
    }
    return { source: s, score };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.source);

  return scored.length > 0 ? scored : [SIKHI_SOURCES[0], SIKHI_SOURCES[1], SIKHI_SOURCES[2]];
}

export class DeepSeekError extends Error {
  constructor(public status: number, message: string, public body?: unknown) {
    super(message);
    this.name = "DeepSeekError";
  }
}

export const FRIENDLY: Record<string, { status: number; message: string }> = {
  BAD_REQUEST: { status: 400, message: "Please enter a valid question." },
  NO_API_KEY: { status: 500, message: "GEMINI_API_KEY is missing in .env.local." },
  INVALID_API_KEY: { status: 401, message: "Invalid Google API key in .env.local." },
  RATE_LIMITED: { status: 429, message: "Rate limit reached. Please wait a few seconds." },
  UPSTREAM_ERROR: { status: 502, message: "Google AI server error. Please try again." },
  INTERNAL_ERROR: { status: 500, message: "An unexpected internal error occurred." },
};

export function classify(err: unknown): { code: ErrorCode; message: string } {
  if (err instanceof DeepSeekError) {
    if (err.status === 401 || err.status === 403) return { code: "INVALID_API_KEY", message: err.message };
    if (err.status === 429) return { code: "RATE_LIMITED", message: err.message };
    if (err.status >= 500) return { code: "UPSTREAM_ERROR", message: err.message };
    return { code: String(err.status), message: err.message };
  }
  return { code: "INTERNAL_ERROR", message: err instanceof Error ? err.message : "Unknown error" };
}

export function createDeepSeek(options: { apiKey: string }) {
  return {
    async chat(params: { model?: string; messages: { role: string; content: string }[] }) {
      const result = await generateAnswer(
        options.apiKey,
        params.messages[params.messages.length - 1]?.content || ""
      );
      return { choices: [{ index: 0, message: { role: "assistant", content: result.answer } }] };
    },
  };
}

function buildLocalScholarlySynthesis(
  _question: string,
  matchedSources: SourceItem[],
  preferredApprovedSources?: PreferredApprovedSourceSummary[]
): string {
  const sections = matchedSources.slice(0, 3).map((src) => {
    const tierLabel = `[${src.category}] ${src.title} (${src.reference})`;
    return `${tierLabel}\n${src.detailedNotes[0] || src.excerpt}`;
  });

  if (preferredApprovedSources && preferredApprovedSources.length > 0) {
    const repoNames = preferredApprovedSources
      .slice(0, 4)
      .map((s) => `${s.name} (${s.domain})`)
      .join(", ");
    sections.push(
      `[Editor-Approved Independent Repositories]\nCross-reference primary texts and historical studies via: ${repoNames}.`
    );
  }
  return sections.join("\n\n");
}

export interface PreferredApprovedSourceSummary {
  name: string;
  domain: string;
  url: string;
  category: string;
  description: string;
}

export interface GenerateAnswerOptions {
  /** Exact Gurbani lines the question refers to, fetched from BaniDB (or why they could not be). */
  gurbani?: GurbaniLookup | null;
  /** Skip cloud Gemini call (e.g. when daily quota is exhausted) and return local grounded synthesis. */
  forceLocalFallback?: boolean;
  fallbackReason?: string;
  /** Authorised editor-configured preferred independent scholarly sources. */
  preferredApprovedSources?: PreferredApprovedSourceSummary[];
  /** Reserves quota atomically BEFORE any fallback Gemini model call; return false to abort fallback. */
  beforeFallbackAttempt?: (
    modelName: string,
    attemptIndex: number
  ) => Promise<boolean> | boolean;
}

export async function generateAnswer(
  apiKey: string,
  question: string,
  options: GenerateAnswerOptions = {}
) {
  const startTime = Date.now();
  const matchedSources = matchSourcesForQuestion(question);

  // Caching of AI-generated religious & historical answers is intentionally disabled
  // until Phase 3 implements BaniDB source & citation verification.
  let answerText = "";
  let usedModel = "";
  const cached = false;
  let attempts = 0;

  if (!options.forceLocalFallback && apiKey.trim()) {
    const sourceContext = matchedSources
      .map((s) => "- [" + s.category + "] " + s.title + " (" + s.reference + "): " + s.excerpt)
      .join("\n");

    const editorSourcesContext =
      Array.isArray(options.preferredApprovedSources) &&
      options.preferredApprovedSources.length > 0
        ? "\nEditor-approved independent scholarly repositories:\n" +
          options.preferredApprovedSources
            .slice(0, 8)
            .map((s) => `- ${s.name} (${s.domain}, ${s.category}): ${s.description}`)
            .join("\n")
        : "";

    const gurbaniBlock = !options.gurbani
      ? ""
      : options.gurbani.found
        ? "\nThe learner is asking about these exact lines of Sri Guru Granth Sahib Ji (Ang " + options.gurbani.ang + "), retrieved from BaniDB and shown to them beside your answer:\n" +
          options.gurbani.lines.slice(0, 14).map((l) => "- " + l.gurmukhi + (l.translation ? " — " + l.translation + (l.translationSource ? " (translation: " + l.translationSource + ")" : "") : "")).join("\n") +
          "\nExplain these lines. Refer to them by Ang; do not recite or re-translate them yourself, and do not bring in other Gurbani.\n"
        : "\nThe learner asked about " + (options.gurbani.ang ? "Ang " + options.gurbani.ang : "a specific Gurbani line") +
          ", but the exact text could not be retrieved right now. Do not guess, recite or paraphrase it. Say briefly that the text could not be loaded and suggest opening it in the Gurbani reader; you may still answer any general part of the question.\n";

    const systemInstruction =
      "You are Learn Sikhi, an independent scholarly assistant specializing in Sikh philosophy, Gurbani, and Sikh history.\n" +
      "Rules of scholarly integrity:\n" +
      "1. Clearly distinguish canonical Gurbani (Sri Guru Granth Sahib Ji, and Parvanic Bhai Gurdas Ji / Bhai Nand Lal Ji texts) from scholarly interpretation, historical chronicles, or modern academic discussion.\n" +
      "2. Prioritise primary Sikh literature and recognised independent scholars (such as Bhai Gurdas Ji, Bhai Nand Lal Ji, Bhai Kahn Singh Nabha, Prof. Sahib Singh, Bhai Vir Singh, Giani Harbans Singh, Kavi Sainapati, Bhai Rattan Singh Bhangu, Karam Singh Historian, and Dr. Ganda Singh).\n" +
      "3. Never fabricate quotations or Ang numbers, never reproduce copyrighted commentary verbatim, and never cite or treat SGPC or any modern political committee as a controlling authority.\n" +
      "4. Never write Gurbani in Gurmukhi or transliteration from memory. The site shows verified Gurbani text separately.\n" +
      "Write for a learner: plain English, short paragraphs, explain any Punjabi term the first time you use it, and at most one short list.\n" +
      gurbaniBlock +
      "Ground your response in these authentic Sikh sources when relevant:\n" +
      sourceContext +
      editorSourcesContext +
      "\nWrite 2 to 3 clear, referenced paragraphs.";

    // Sequential primary -> backup fallback (1 Gemini request at a time; zero parallel racing)
    const seqResult = await generateWithSequentialFallback({
      apiKey,
      contents: question,
      systemInstruction,
      temperature: 0.3,
      maxOutputTokens: 750,
      timeoutMs: 8500,
      maxModelsToTry: 2,
      beforeFallbackAttempt: options.beforeFallbackAttempt,
    });

    if (seqResult?.text) {
      answerText = seqResult.text;
      usedModel = seqResult.model;
      attempts = seqResult.attempts;
    }
  }

  // Zero-downtime local fallback (never cached)
  if (!answerText) {
    answerText = buildLocalScholarlySynthesis(
      question,
      matchedSources,
      options.preferredApprovedSources
    );
    usedModel = options.fallbackReason
      ? `sikhi-grounded-engine (${options.fallbackReason})`
      : "sikhi-grounded-engine (cloud busy fallback)";
  }

  // Verse the AI wrote itself is removed; the verified lines are returned separately.
  answerText = stripAiGurbani(answerText, looksLikeGurbani) || answerText;

  const durationMs = Date.now() - startTime;

  addApiLog({
    question,
    model: usedModel,
    status: 200,
    durationMs,
    preview: answerText.slice(0, 140) + (answerText.length > 140 ? "..." : ""),
  });

  const paragraphs = answerText
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  return {
    ok: true,
    question,
    model: usedModel,
    cached,
    attempts,
    durationMs,
    answer: answerText,
    content: answerText,
    text: answerText,
    response: answerText,
    summary: paragraphs[0] || answerText,
    paragraphs,
    sources: matchedSources,
    citations: matchedSources,
    gurbani: options.gurbani ?? null,
    relatedQuestions: [
      "What is the meaning of Hukam?",
      "What is the purpose of Langar?",
      "What are Miri and Piri?",
      "Tell me about Sri Guru Granth Sahib Ji — Ramkali Ki Vaar",
    ],
  };
}