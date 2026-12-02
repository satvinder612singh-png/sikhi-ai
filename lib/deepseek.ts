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
  category: "Primary Scripture" | "Canonical Exegesis" | "Historical Text" | "Code of Conduct";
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
    gurmukhi: "ਲੰਗਰੁ ਚਲੈ ਗੁਰ ਸਬਦਿ ਹਰਿ ਤੋਟਿ ਨ ਆਵਈ ਖਟੀਐ ॥",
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
    gurmukhi: "ਚੂੰ ਕਾਰ ਅਜ਼ ਹਮਹ ਹੀਲਤੇ ਦਰ ਗੁਜ਼ਸ਼ਤ ॥ ਹਲਾਲ ਅਸਤ ਬੁਰਦਨ ਬ ਸ਼ਮਸ਼ੀਰ ਦਸਤ ॥",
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

function buildLocalScholarlySynthesis(question: string, matchedSources: SourceItem[]): string {
  const primary = matchedSources[0];
  const secondary = matchedSources[1];

  const paragraphs = [...primary.detailedNotes];
  if (secondary && paragraphs.length < 3) {
    paragraphs.push(
      "Furthermore, in " +
        secondary.title +
        " (" +
        secondary.reference +
        "), Sikh tradition emphasizes: " +
        secondary.excerpt
    );
  }
  return paragraphs.join("\n\n");
}

export interface GenerateAnswerOptions {
  /** Only true for unauthenticated/public canonical queries — never cache personal authenticated queries. */
  allowPublicCache?: boolean;
  /** Skip cloud Gemini call (e.g. when daily quota is exhausted) and return local grounded synthesis. */
  forceLocalFallback?: boolean;
  fallbackReason?: string;
  onFallbackAttempt?: (modelName: string, attemptIndex: number) => Promise<void> | void;
}

export async function generateAnswer(
  apiKey: string,
  question: string,
  options: GenerateAnswerOptions = {}
) {
  const startTime = Date.now();
  const matchedSources = matchSourcesForQuestion(question);
  const cacheKey = options.allowPublicCache ? buildPublicAskCacheKey(question) : null;

  let answerText = "";
  let usedModel = "";
  let cached = false;
  let attempts = 0;

  if (cacheKey) {
    const hit = publicAskCache.get(cacheKey);
    if (hit) {
      answerText = hit.answer;
      usedModel = `${hit.model} (cached)`;
      cached = true;
    }
  }

  if (!answerText && !options.forceLocalFallback && apiKey.trim()) {
    const sourceContext = matchedSources
      .map((s) => "- " + s.title + " (" + s.reference + "): " + s.excerpt)
      .join("\n");

    const systemInstruction =
      "You are Learn Sikhi, a scholarly and accurate assistant specializing in Sikh philosophy, Gurbani, and history, while also answering general questions clearly.\n" +
      "Ground your response in these authentic Sikh sources when relevant:\n" +
      sourceContext +
      "\nWrite 2 to 3 clear, insightful paragraphs.";

    // Sequential primary -> backup fallback (1 Gemini request at a time; zero parallel racing)
    const seqResult = await generateWithSequentialFallback({
      apiKey,
      contents: question,
      systemInstruction,
      temperature: 0.3,
      maxOutputTokens: 750,
      timeoutMs: 8500,
      maxModelsToTry: 2,
      onFallbackAttempt: options.onFallbackAttempt,
    });

    if (seqResult?.text) {
      answerText = seqResult.text;
      usedModel = seqResult.model;
      attempts = seqResult.attempts;
      // Only cache successful, verified cloud responses for eligible public queries
      if (cacheKey) {
        publicAskCache.set(cacheKey, { answer: answerText, model: usedModel });
      }
    }
  }

  // Zero-downtime local fallback (never cached)
  if (!answerText) {
    answerText = buildLocalScholarlySynthesis(question, matchedSources);
    usedModel = options.fallbackReason
      ? `sikhi-grounded-engine (${options.fallbackReason})`
      : "sikhi-grounded-engine (cloud busy fallback)";
  }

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
    logs: getApiLogs(),
    relatedQuestions: [
      "What is the meaning of Hukam?",
      "What is the purpose of Langar?",
      "What are Miri and Piri?",
      "Tell me about Sri Guru Granth Sahib Ji — Ramkali Ki Vaar",
    ],
  };
}