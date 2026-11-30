import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface TranslateRequestBody {
  articleId?: string;
  title?: string;
  summary?: string;
  takeaways?: string[];
  contentMarkdown?: string;
  targetLang?: string;
}

const MAX_CONTENT_CHARS = 18_000;

export async function POST(req: Request) {
  let body: TranslateRequestBody = {};
  try {
    body = (await req.json()) as TranslateRequestBody;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const title = typeof body.title === "string" ? body.title.trim().slice(0, 300) : "";
  const summary =
    typeof body.summary === "string" ? body.summary.trim().slice(0, 1200) : "";
  const takeaways = Array.isArray(body.takeaways)
    ? body.takeaways
        .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
        .map((t) => t.trim().slice(0, 500))
        .slice(0, 6)
    : [];
  const contentMarkdown =
    typeof body.contentMarkdown === "string"
      ? body.contentMarkdown.trim().slice(0, MAX_CONTENT_CHARS)
      : "";

  if (!title && !summary && !contentMarkdown) {
    return NextResponse.json(
      { ok: false, error: "Nothing to translate." },
      { status: 400 }
    );
  }

  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        ok: false,
        error: "Translation service is not configured (missing GEMINI_API_KEY).",
      },
      { status: 503 }
    );
  }

  const prompt = `You are a respectful, scholarly Sikh translator fluent in English and Gurmukhi Punjabi (ਪੰਜਾਬੀ).
Translate the following SikhStacks article fields into accurate, natural, modern Gurmukhi Punjabi.

Strict rules:
1. Preserve all Markdown syntax intact (# headings, **bold**, _italic_, > blockquotes, bullet lists, numbered lists, and [links](url)). Do NOT alter URLs.
2. Keep any existing Gurmukhi Gurbani panktis or Sri Guru Granth Sahib Ji quotes completely untouched and accurate.
3. Use respectful Sikh terminology (e.g., ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ, ਗੁਰਬਾਣੀ, ਸੰਗਤ, ਸੇਵਾ, ਸਿਮਰਨ, ਖ਼ਾਲਸਾ, ਵਿਰਾਸਤ).
4. Return STRICT JSON matching this exact shape with no extra keys or markdown fences:
{
  "title": "Gurmukhi Punjabi title",
  "summary": "Gurmukhi Punjabi summary",
  "takeaways": ["Gurmukhi takeaway 1", "..."],
  "contentMarkdown": "Full Gurmukhi Punjabi markdown article"
}

Input JSON:
${JSON.stringify({ title, summary, takeaways, contentMarkdown })}`;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await Promise.race([
      ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          temperature: 0.2,
        },
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Translation timed out")), 20_000)
      ),
    ]);

    const raw = (response.text || "").trim();
    const cleaned = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    const parsed = JSON.parse(cleaned) as {
      title?: unknown;
      summary?: unknown;
      takeaways?: unknown;
      contentMarkdown?: unknown;
    };

    const translatedTitle =
      typeof parsed.title === "string" && parsed.title.trim()
        ? parsed.title.trim()
        : title;
    const translatedSummary =
      typeof parsed.summary === "string" && parsed.summary.trim()
        ? parsed.summary.trim()
        : summary;
    const translatedTakeaways = Array.isArray(parsed.takeaways)
      ? parsed.takeaways
          .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
          .map((t) => t.trim())
      : takeaways;
    const translatedContent =
      typeof parsed.contentMarkdown === "string" && parsed.contentMarkdown.trim()
        ? parsed.contentMarkdown.trim()
        : contentMarkdown;

    return NextResponse.json(
      {
        ok: true,
        articleId: body.articleId || null,
        lang: "pa",
        title: translatedTitle,
        summary: translatedSummary,
        takeaways: translatedTakeaways,
        contentMarkdown: translatedContent,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err) {
    console.warn("[/api/translate] Gemini translation error:", err);
    return NextResponse.json(
      {
        ok: false,
        error: "Unable to translate article right now. Please try again.",
      },
      { status: 502 }
    );
  }
}
