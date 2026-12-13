import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { reserveDailyAiQuota } from "@/lib/ai-quota";
import {
  getSafeAdminDb,
  getVerifiedUserWithRole,
} from "@/lib/firebase/admin";
import { generateWithSequentialFallback } from "@/lib/gemini-client";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ModerateRequestBody {
  text?: string;
  title?: string;
  targetType?: "sikhstacks" | "comment" | "samagam_flyer" | "vichaar";
  targetId?: string;
  authorUid?: string | null;
  authorName?: string;
  autoQueue?: boolean;
}

type ModerationCategory =
  | "safe"
  | "hate_speech"
  | "gurbani_mockery"
  | "harassment"
  | "spam";

const SYSTEM_PROMPT = `You are a calm, debate-friendly community moderator for LearnSikhi (an educational Sikh history, Gurbani philosophy, and Sangat community platform).

CRITICAL POLICY — PROTECT RESPECTFUL DEBATE:
- EXPLICITLY ALLOW respectful Sikh debates, differing scholarly interpretations, historical disagreements, theological questions, honest skepticism, constructive criticism, and passionate Panthic discussion.
- NEVER flag content simply because it is controversial, asks tough questions, or disagrees with mainstream views.

ONLY FLAG ("flagged": true) when the content clearly contains:
1. "hate_speech": Hate speech, racial/religious slurs, incitement to violence, or dehumanization of any group.
2. "gurbani_mockery": Malicious mockery, profanity, or deliberate insult aimed at Sri Guru Granth Sahib Ji, Gurbani, or the Sikh Gurus.
3. "harassment": Direct personal attacks, threats, bullying, or doxxing of community members.
4. "spam": Commercial spam, phishing links, scams, or repetitive gibberish.

Return STRICT JSON only (no markdown fences):
{
  "flagged": false,
  "category": "safe" | "hate_speech" | "gurbani_mockery" | "harassment" | "spam",
  "confidence": 0.0,
  "reason": "Short 1-sentence explanation"
}`;

export async function POST(req: Request) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized: Sign in required." },
      { status: 401 }
    );
  }
  if (auth.isRestricted && !auth.isAdmin) {
    return NextResponse.json(
      { ok: false, error: "Account is currently restricted." },
      { status: 403 }
    );
  }

  const rl = rateLimit(`moderate:${auth.user.id}`, 15, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: "Too many moderation requests. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } }
    );
  }

  let body: ModerateRequestBody = {};
  try {
    body = (await req.json()) as ModerateRequestBody;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const title = typeof body.title === "string" ? body.title.trim().slice(0, 220) : "";
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 6000) : "";

  if (!title && !text) {
    return NextResponse.json({
      ok: true,
      flagged: false,
      category: "safe" as ModerationCategory,
      confidence: 1,
      reason: "Empty content.",
    });
  }

  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    return NextResponse.json({
      ok: true,
      flagged: false,
      category: "safe" as ModerationCategory,
      confidence: 0,
      reason: "AI moderation skipped (GEMINI_API_KEY not configured).",
    });
  }

  const quota = await reserveDailyAiQuota({
    feature: "moderate",
    uid: auth.user.id,
  });
  if (!quota.allowed) {
    return NextResponse.json({
      ok: true,
      flagged: false,
      category: "safe" as ModerationCategory,
      confidence: 0,
      quotaExhausted: true,
      reason:
        "AI moderation daily quota reached; human Sevadar moderation and member reporting remain active.",
    });
  }

  try {
    const seq = await generateWithSequentialFallback({
      apiKey,
      contents: `${SYSTEM_PROMPT}\n\nSubmission to evaluate:\nTitle: ${title || "(none)"}\nBody:\n${text}`,
      responseMimeType: "application/json",
      temperature: 0.1,
      timeoutMs: 6000,
      maxModelsToTry: 2,
      beforeFallbackAttempt: async () => {
        const extra = await reserveDailyAiQuota({
          feature: "moderate",
          uid: auth.user!.id,
        });
        return extra.allowed;
      },
    });

    const raw = (seq?.text || "").trim();
    if (!raw) {
      return NextResponse.json({
        ok: true,
        flagged: false,
        category: "safe" as ModerationCategory,
        confidence: 0,
        reason: "Moderation check unavailable; allowed by default with human review active.",
      });
    }
    const cleaned = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    const parsed = JSON.parse(cleaned) as {
      flagged?: unknown;
      category?: unknown;
      confidence?: unknown;
      reason?: unknown;
    };

    const flagged = Boolean(parsed.flagged);
    const validCategories: ModerationCategory[] = [
      "safe",
      "hate_speech",
      "gurbani_mockery",
      "harassment",
      "spam",
    ];
    const category: ModerationCategory =
      typeof parsed.category === "string" &&
      validCategories.includes(parsed.category as ModerationCategory)
        ? (parsed.category as ModerationCategory)
        : flagged
          ? "harassment"
          : "safe";
    const confidence =
      typeof parsed.confidence === "number" && Number.isFinite(parsed.confidence)
        ? Math.min(1, Math.max(0, parsed.confidence))
        : flagged
          ? 0.85
          : 0.95;
    const reason =
      typeof parsed.reason === "string" && parsed.reason.trim()
        ? parsed.reason.trim().slice(0, 360)
        : flagged
          ? `AI flagged for ${category}`
          : "Allowed under debate-friendly guidelines.";

    // Auto-enqueue flagged content into Firestore `moderation_reports` for Sevadar review.
    // Bind author/reporter identity to the verified caller to prevent fabricated reports against other users.
    const validTargetTypes = new Set([
      "sikhstacks",
      "comment",
      "samagam_flyer",
      "vichaar",
    ]);
    const safeTargetType =
      typeof body.targetType === "string" && validTargetTypes.has(body.targetType)
        ? body.targetType
        : "sikhstacks";
    const safeAuthorUid = auth.isModerator
      ? (typeof body.authorUid === "string" ? body.authorUid.slice(0, 128) : auth.user.id)
      : auth.user.id;

    if (flagged && body.autoQueue && body.targetId) {
      const { db } = getSafeAdminDb();
      if (db) {
        const reportId = `ai_${Date.now().toString(36)}_${Math.random()
          .toString(36)
          .slice(2, 7)}`;
        await db
          .collection("moderation_reports")
          .doc(reportId)
          .set({
            id: reportId,
            target_type: safeTargetType,
            target_id: String(body.targetId).slice(0, 140),
            target_title: (title || "Community Submission").slice(0, 200),
            content_excerpt: text.slice(0, 600),
            target_author_uid: safeAuthorUid,
            // Non-moderators can only report their OWN content, so the displayed
            // author name is derived from the verified identity, never from the
            // request body (prevents attributing fabricated reports to others).
            target_author_name: (auth.isModerator
              ? String(body.authorName || "Sangat Member")
              : auth.user.email?.split("@")[0] || "Sangat Member"
            ).slice(0, 100),
            reason,
            source: "ai",
            ai_category: category,
            ai_confidence: confidence,
            status: "pending",
            reporter_uid: auth.user.id,
            reporter_name: "LearnSikhi AI Guard",
            created_at: FieldValue.serverTimestamp(),
          })
          .catch(() => {
            // Non-fatal if queueing fails
          });
      }
    }

    return NextResponse.json(
      {
        ok: true,
        flagged,
        category,
        confidence,
        reason,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.warn("[/api/moderate] Non-fatal error:", err);
    return NextResponse.json({
      ok: true,
      flagged: false,
      category: "safe" as ModerationCategory,
      confidence: 0,
      reason: "Moderation check timed out; allowed by default.",
    });
  }
}
