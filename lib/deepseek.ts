import { stripAiGurbani, type GurbaniLookup } from "@/lib/gurbani-question";
import { looksLikeGurbani } from "@/lib/learning-content";
import { BoundedTtlCache } from "@/lib/bounded-cache";
import { generateWithSequentialFallback } from "@/lib/gemini-client";
import { SIKHI_SOURCES, type SourceItem } from "@/lib/sikhi-sources";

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

export { SIKHI_SOURCES, type SourceItem } from "@/lib/sikhi-sources";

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