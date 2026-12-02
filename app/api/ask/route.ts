import { NextRequest } from "next/server";
import {
  classify,
  ErrorCode,
  FRIENDLY,
  generateAnswer,
  getApiLogs,
  SIKHI_SOURCES,
} from "@/lib/deepseek";
import { MAX_PROMPT, MIN_PROMPT } from "@/lib/answer";
import { reserveDailyAiQuota } from "@/lib/ai-quota";
import { getVerifiedSessionUser } from "@/lib/firebase/admin";
import { getClientIp, rateLimit } from "@/lib/rate-limit";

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
      logs: getApiLogs(),
    },
    { status: entry.status }
  );
}

// GET /api/ask returns live logs and sources for the Front Page & Logs Drawer
export async function GET() {
  return Response.json({
    ok: true,
    logs: getApiLogs(),
    sources: SIKHI_SOURCES,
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
        logs: getApiLogs(),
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
    return fail("NO_API_KEY", "Add GEMINI_API_KEY to your .env.local file.");
  }

  const clientIp = getClientIp(req);
  const quota = await reserveDailyAiQuota({
    feature: "ask",
    uid: user?.id ?? null,
    ip: clientIp,
  });

  try {
    // AI-generated religious & historical answers are NOT cached until Phase 3 citation verification.
    const result = await generateAnswer(apiKey, trimmedQuestion, {
      forceLocalFallback: !quota.allowed,
      fallbackReason: !quota.allowed ? "daily quota reached" : undefined,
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
    return fail(e.code, e.message);
  }
}

