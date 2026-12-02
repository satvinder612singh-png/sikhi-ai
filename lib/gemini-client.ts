import { GoogleGenAI } from "@google/genai";
import { BoundedTtlCache } from "@/lib/bounded-cache";

/**
 * Standardised, sequential Google Gemini client using the official `@google/genai` SDK.
 *
 * - Dynamically verifies models actually available to the configured API key
 *   via `ai.models.list()` (cached 6 hours in a bounded cache).
 * - Never fires parallel `Promise.any` requests; calls ONE primary model first
 *   and falls back sequentially to a backup model only on failure/timeout.
 * - Reports exact attempt counts so retries/fallbacks are included in quota accounting.
 */

const PREFERRED_MODELS = [
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash",
  "gemini-2.0-flash-lite",
  "gemini-2.0-flash",
] as const;

const modelListCache = new BoundedTtlCache<string[]>({
  maxEntries: 8,
  defaultTtlMs: 6 * 60 * 60 * 1000, // 6 hours
});

function keyFingerprint(apiKey: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < apiKey.length; i += 1) {
    const ch = apiKey.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ ch, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}`;
}

function normalizeModelId(raw: string): string {
  return raw.replace(/^models\//, "").trim();
}

function isEligibleTextModel(modelId: string, supportedActions?: string[]): boolean {
  const lower = modelId.toLowerCase();
  if (!lower.includes("gemini")) return false;
  if (
    lower.includes("tts") ||
    lower.includes("image") ||
    lower.includes("vision") ||
    lower.includes("embedding") ||
    lower.includes("aqa") ||
    lower.includes("robotics") ||
    lower.includes("computer-use")
  ) {
    return false;
  }
  if (Array.isArray(supportedActions) && supportedActions.length > 0) {
    if (!supportedActions.includes("generateContent")) return false;
  }
  return true;
}

/**
 * Discovers and orders models available to the active API key.
 * Falls back to verified Gemini 2.5 / 2.0 flash defaults if model listing fails.
 */
export async function getVerifiedGeminiModels(apiKey: string): Promise<string[]> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) return [...PREFERRED_MODELS];

  const cacheKey = `models:${keyFingerprint(cleanKey)}`;
  const cached = modelListCache.get(cacheKey);
  if (cached && cached.length > 0) {
    return cached;
  }

  try {
    const ai = new GoogleGenAI({ apiKey: cleanKey });
    const discovered: string[] = [];

    const listPromise = (async () => {
      const pager = await ai.models.list();
      for await (const model of pager) {
        const name = typeof model?.name === "string" ? normalizeModelId(model.name) : "";
        const actions = Array.isArray(model?.supportedActions)
          ? model.supportedActions
          : undefined;
        if (name && isEligibleTextModel(name, actions)) {
          discovered.push(name);
        }
        if (discovered.length >= 40) break;
      }
    })();

    await Promise.race([
      listPromise,
      new Promise<void>((_, reject) =>
        setTimeout(() => reject(new Error("Model list timeout")), 3500)
      ),
    ]);

    if (discovered.length > 0) {
      // Put preferred verified models first (in exact preference order), then other flash/lite models
      const discoveredSet = new Set(discovered);
      const ordered: string[] = [];
      for (const pref of PREFERRED_MODELS) {
        if (discoveredSet.has(pref)) {
          ordered.push(pref);
        }
      }
      for (const name of discovered) {
        if (!ordered.includes(name) && (name.includes("lite") || name.includes("flash"))) {
          ordered.push(name);
        }
      }
      const finalList = ordered.slice(0, 3);
      if (finalList.length > 0) {
        modelListCache.set(cacheKey, finalList);
        return finalList;
      }
    }
  } catch {
    // Use verified static preference order if list call fails or times out
  }

  const fallback = [...PREFERRED_MODELS].slice(0, 3);
  modelListCache.set(cacheKey, fallback, 15 * 60 * 1000); // shorter TTL on fallback
  return fallback;
}

export interface SequentialGenerateOptions {
  apiKey: string;
  contents: string;
  systemInstruction?: string;
  temperature?: number;
  maxOutputTokens?: number;
  responseMimeType?: "text/plain" | "application/json";
  timeoutMs?: number;
  maxModelsToTry?: number;
  /**
   * Called BEFORE each fallback model attempt (attemptIndex >= 1).
   * Must return `true` only if quota was atomically reserved; returning `false`
   * stops further Gemini calls immediately so daily ceilings cannot be exceeded.
   */
  beforeFallbackAttempt?: (
    modelName: string,
    attemptIndex: number
  ) => Promise<boolean> | boolean;
}

export interface SequentialGenerateResult {
  text: string;
  model: string;
  attempts: number;
}

/**
 * Generates content sequentially: tries the primary verified model first, and
 * ONLY tries a backup model if the primary fails or times out.
 */
export async function generateWithSequentialFallback(
  options: SequentialGenerateOptions
): Promise<SequentialGenerateResult | null> {
  const {
    apiKey,
    contents,
    systemInstruction,
    temperature = 0.3,
    maxOutputTokens,
    responseMimeType,
    timeoutMs = 9000,
    maxModelsToTry = 2,
    beforeFallbackAttempt,
  } = options;

  const cleanKey = apiKey.trim();
  if (!cleanKey) return null;

  const models = (await getVerifiedGeminiModels(cleanKey)).slice(
    0,
    Math.max(1, maxModelsToTry)
  );
  const ai = new GoogleGenAI({ apiKey: cleanKey });

  let attempts = 0;

  for (let i = 0; i < models.length; i += 1) {
    const modelName = models[i];
    if (i > 0 && beforeFallbackAttempt) {
      const allowed = await beforeFallbackAttempt(modelName, i);
      if (!allowed) break;
    }
    attempts += 1;

    try {
      const response = await Promise.race([
        ai.models.generateContent({
          model: modelName,
          contents,
          config: {
            ...(systemInstruction ? { systemInstruction } : {}),
            temperature,
            ...(maxOutputTokens ? { maxOutputTokens } : {}),
            ...(responseMimeType ? { responseMimeType } : {}),
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error(`Gemini timeout on ${modelName}`)),
            timeoutMs
          )
        ),
      ]);

      const text = (response.text || "").trim();
      if (text) {
        return { text, model: modelName, attempts };
      }
    } catch {
      // Proceed sequentially to next verified backup model
      continue;
    }
  }

  return null;
}
