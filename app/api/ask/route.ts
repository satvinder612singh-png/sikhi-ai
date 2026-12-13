import { NextRequest } from "next/server";
import {
  classify,
  ErrorCode,
  FRIENDLY,
  generateAnswer,
  SIKHI_SOURCES,
} from "@/lib/deepseek";
import { listApprovedSources } from "@/lib/articles-store";
import { MAX_PROMPT, MIN_PROMPT } from "@/lib/answer";
import { reserveDailyAiQuota } from "@/lib/ai-quota";
import { getVerifiedSessionUser } from "@/lib/firebase/admin";
import { getClientIp, rateLimit } from "@/lib/rate-limit";
import { lookupGurbani, parseGurbaniRequest } from "@/lib/gurbani-question";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(code: ErrorCode, detail?: string) {
  const entry = FRIENDLY[String(code)] || {
    status: 500,
    message: detail || "An unexpected error occurred.",
  };

  return Response.json(
    {
      ok: false,
      error: detail || entry.message,
      message: detail || entry.message,
      code: String(code),
    },
    { status: entry.status }
  );
}

// GET /api/ask returns independent sources only. Request logs are server-internal (they contain other users' questions) and are never returned.
export async function GET() {
  let approvedSources = [] as Array<{
    name: string;
    domain: string;
    url: string;
    category: string;
    description: string;
  }>;
  try {
    const res = await listApprovedSources();
    approvedSources = res.sources
      .filter((s) => s.is_active)
      .map((s) => ({
        name: s.name,
        domain: s.domain,
        url: s.url,
        category: s.category,
        description: s.description,
      }));
  } catch {
    // non-fatal
  }

  return Response.json({
    ok: true,
    sources: SIKHI_SOURCES,
    approvedSources,
  });
}

export async function POST(req: NextRequest) {
  const { user } = await getVerifiedSessionUser(req);
  const rlKey = user ? `ask:uid:${user.id}` : `ask:ip:${getClientIp(req)}`;
  const rlLimit = user ? 10 : 3;
  const rl = rateLimit(rlKey, rlLimit, 60_000);
  if (!rl.ok) {
    return Response.json(
      {
        ok: false,
        error: user
          ? "Rate limit reached. Please wait a few seconds before asking another question."
          : "Guest question limit reached. Sign in for higher limits or wait a moment.",
        message: "Rate limit reached. Please wait a few seconds.",
        code: "RATE_LIMITED",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfter) },
      }
    );
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return fail("BAD_REQUEST", "Request body must be valid JSON.");
  }

  const rawQuestion =
    body?.question ?? body?.query ?? body?.prompt ?? body?.text ?? "";

  if (typeof rawQuestion !== "string" || !rawQuestion.trim()) {
    return fail("BAD_REQUEST", "Please enter a question.");
  }

  const trimmedQuestion = rawQuestion.trim();
  if (trimmedQuestion.length < MIN_PROMPT || trimmedQuestion.length > MAX_PROMPT) {
    return fail(
      "BAD_REQUEST",
      `Questions must be between ${MIN_PROMPT} and ${MAX_PROMPT} characters.`
    );
  }

  const apiKey =
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.DEEPSEEK_API_KEY?.trim() ||
    "";

  if (!apiKey) {
    console.error("[/api/ask] AI provider key is not configured.");
    return fail("NO_API_KEY", "The assistant is temporarily unavailable. Please try again later.");
  }

  const clientIp = getClientIp(req);
  const quota = await reserveDailyAiQuota({
    feature: "ask",
    uid: user?.id ?? null,
    ip: clientIp,
  });

  try {
    let preferredApprovedSources = [] as Array<{
      name: string;
      domain: string;
      url: string;
      category: string;
      description: string;
    }>;
    try {
      const approved = await listApprovedSources();
      preferredApprovedSources = approved.sources
        .filter((s) => s.is_active)
        .map((s) => ({
          name: s.name,
          domain: s.domain,
          url: s.url,
          category: s.category,
          description: s.description,
        }));
    } catch {
      // non-fatal
    }

    // A question about a specific Ang or quoted line gets the exact text from BaniDB first.
    const gurbaniRequest = parseGurbaniRequest(trimmedQuestion);
    const gurbani = gurbaniRequest ? await lookupGurbani(gurbaniRequest) : null;

    // AI-generated religious & historical answers are NOT cached until Phase 3 citation verification.
    const result = await generateAnswer(apiKey, trimmedQuestion, {
      gurbani,
      forceLocalFallback: !quota.allowed,
      fallbackReason: !quota.allowed ? "daily quota reached" : undefined,
      preferredApprovedSources,
      beforeFallbackAttempt: async () => {
        const extra = await reserveDailyAiQuota({
          feature: "ask",
          uid: user?.id ?? null,
          ip: clientIp,
        });
        return extra.allowed;
      },
    });
    return Response.json(result, {
      status: 200,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    const e = classify(err);
    // Upstream/internal error text can contain provider details; log it
    // server-side and return only a generic message to the browser.
    console.error("[/api/ask] request failed:", e.code, e.message);
    const publicMessage =
      e.code === "RATE_LIMITED"
        ? "Rate limit reached. Please wait a few seconds."
        : "The assistant could not answer right now. Please try again shortly.";
    return fail(e.code, publicMessage);
  }
}

