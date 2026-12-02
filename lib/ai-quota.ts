import crypto from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { getSafeAdminDb } from "@/lib/firebase/admin";
import { BoundedTtlCache } from "@/lib/bounded-cache";

/**
 * Shared daily AI usage quotas backed by atomic Firestore transactions.
 *
 * - Uses `db.runTransaction` on server-only `usage_quotas` documents so
 *   concurrent requests across multiple Cloud Run instances cannot race past
 *   per-user or global daily ceilings.
 * - Quotas are configurable per feature via environment variables.
 * - Includes retries/fallback attempts in usage accounting.
 * - Falls back to a bounded in-memory counter if Firestore is unavailable.
 */

export type AiFeatureName = "ask" | "quiz" | "moderate" | "architect";

export interface FeatureQuotaConfig {
  authDailyLimit: number;
  guestDailyLimit: number;
  globalDailyLimit: number;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export function getFeatureQuotaConfig(feature: AiFeatureName): FeatureQuotaConfig {
  switch (feature) {
    case "ask":
      return {
        authDailyLimit: parsePositiveInt(process.env.AI_QUOTA_ASK_AUTH_DAILY, 40),
        guestDailyLimit: parsePositiveInt(process.env.AI_QUOTA_ASK_GUEST_DAILY, 10),
        globalDailyLimit: parsePositiveInt(process.env.AI_QUOTA_ASK_GLOBAL_DAILY, 800),
      };
    case "quiz":
      return {
        authDailyLimit: parsePositiveInt(process.env.AI_QUOTA_QUIZ_AUTH_DAILY, 50),
        guestDailyLimit: parsePositiveInt(process.env.AI_QUOTA_QUIZ_GUEST_DAILY, 15),
        globalDailyLimit: parsePositiveInt(process.env.AI_QUOTA_QUIZ_GLOBAL_DAILY, 1000),
      };
    case "moderate":
      return {
        authDailyLimit: parsePositiveInt(process.env.AI_QUOTA_MODERATE_AUTH_DAILY, 100),
        guestDailyLimit: 0,
        globalDailyLimit: parsePositiveInt(process.env.AI_QUOTA_MODERATE_GLOBAL_DAILY, 2000),
      };
    case "architect":
      return {
        authDailyLimit: parsePositiveInt(process.env.AI_QUOTA_ARCHITECT_AUTH_DAILY, 60),
        guestDailyLimit: 0,
        globalDailyLimit: parsePositiveInt(process.env.AI_QUOTA_ARCHITECT_GLOBAL_DAILY, 200),
      };
  }
}

export interface QuotaReservationResult {
  allowed: boolean;
  reason?: "actor_daily_limit" | "global_daily_limit";
  actorUsed: number;
  actorLimit: number;
  globalUsed: number;
  globalLimit: number;
  dateKey: string;
  backend: "firestore" | "memory";
}

function getUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function hashActorId(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 24);
}

const memoryQuotaCache = new BoundedTtlCache<number>({
  maxEntries: 4000,
  defaultTtlMs: 26 * 60 * 60 * 1000, // 26h
});

function reserveInMemory(
  dateKey: string,
  feature: AiFeatureName,
  actorDocKey: string,
  actorLimit: number,
  globalLimit: number,
  units: number
): QuotaReservationResult {
  const globalKey = `${dateKey}:${feature}:global`;
  const actorUsed = memoryQuotaCache.get(actorDocKey) ?? 0;
  const globalUsed = memoryQuotaCache.get(globalKey) ?? 0;

  if (globalUsed + units > globalLimit) {
    return {
      allowed: false,
      reason: "global_daily_limit",
      actorUsed,
      actorLimit,
      globalUsed,
      globalLimit,
      dateKey,
      backend: "memory",
    };
  }
  if (actorUsed + units > actorLimit) {
    return {
      allowed: false,
      reason: "actor_daily_limit",
      actorUsed,
      actorLimit,
      globalUsed,
      globalLimit,
      dateKey,
      backend: "memory",
    };
  }

  memoryQuotaCache.set(actorDocKey, actorUsed + units);
  memoryQuotaCache.set(globalKey, globalUsed + units);
  return {
    allowed: true,
    actorUsed: actorUsed + units,
    actorLimit,
    globalUsed: globalUsed + units,
    globalLimit,
    dateKey,
    backend: "memory",
  };
}

/**
 * Atomically checks and reserves `units` (default 1) against both the caller's
 * daily feature quota and the global daily feature ceiling BEFORE making a
 * Gemini API request.
 */
export async function reserveDailyAiQuota(params: {
  feature: AiFeatureName;
  uid?: string | null;
  ip?: string | null;
  units?: number;
  configOverride?: Partial<FeatureQuotaConfig>;
}): Promise<QuotaReservationResult> {
  const { feature, uid, ip, units = 1, configOverride } = params;
  const baseCfg = getFeatureQuotaConfig(feature);
  const cfg: FeatureQuotaConfig = {
    authDailyLimit: configOverride?.authDailyLimit ?? baseCfg.authDailyLimit,
    guestDailyLimit: configOverride?.guestDailyLimit ?? baseCfg.guestDailyLimit,
    globalDailyLimit: configOverride?.globalDailyLimit ?? baseCfg.globalDailyLimit,
  };

  const isAuth = Boolean(uid && uid.trim());
  const actorLimit = isAuth ? cfg.authDailyLimit : cfg.guestDailyLimit;
  const dateKey = getUtcDateKey();

  if (actorLimit <= 0) {
    return {
      allowed: false,
      reason: "actor_daily_limit",
      actorUsed: 0,
      actorLimit: 0,
      globalUsed: 0,
      globalLimit: cfg.globalDailyLimit,
      dateKey,
      backend: "memory",
    };
  }

  const actorRaw = isAuth ? `uid:${uid!.trim()}` : `ip:${(ip || "unknown").trim()}`;
  const actorDocId = `${dateKey}_${feature}_a_${hashActorId(actorRaw)}`;
  const globalDocId = `${dateKey}_${feature}_global`;

  const { db } = getSafeAdminDb();
  if (!db) {
    return reserveInMemory(
      dateKey,
      feature,
      actorDocId,
      actorLimit,
      cfg.globalDailyLimit,
      units
    );
  }

  try {
    const actorRef = db.collection("usage_quotas").doc(actorDocId);
    const globalRef = db.collection("usage_quotas").doc(globalDocId);

    const txResult = await db.runTransaction(async (tx) => {
      const [actorSnap, globalSnap] = await Promise.all([
        tx.get(actorRef),
        tx.get(globalRef),
      ]);

      const actorUsed = Number(actorSnap.exists ? actorSnap.data()?.count ?? 0 : 0);
      const globalUsed = Number(globalSnap.exists ? globalSnap.data()?.count ?? 0 : 0);

      if (globalUsed + units > cfg.globalDailyLimit) {
        return {
          allowed: false,
          reason: "global_daily_limit" as const,
          actorUsed,
          actorLimit,
          globalUsed,
          globalLimit: cfg.globalDailyLimit,
          dateKey,
          backend: "firestore" as const,
        };
      }

      if (actorUsed + units > actorLimit) {
        return {
          allowed: false,
          reason: "actor_daily_limit" as const,
          actorUsed,
          actorLimit,
          globalUsed,
          globalLimit: cfg.globalDailyLimit,
          dateKey,
          backend: "firestore" as const,
        };
      }

      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      tx.set(
        actorRef,
        {
          date: dateKey,
          feature,
          scope: isAuth ? "uid" : "ip",
          count: actorUsed + units,
          updated_at: FieldValue.serverTimestamp(),
          expires_at: expiresAt,
        },
        { merge: true }
      );

      tx.set(
        globalRef,
        {
          date: dateKey,
          feature,
          scope: "global",
          count: globalUsed + units,
          updated_at: FieldValue.serverTimestamp(),
          expires_at: expiresAt,
        },
        { merge: true }
      );

      return {
        allowed: true,
        actorUsed: actorUsed + units,
        actorLimit,
        globalUsed: globalUsed + units,
        globalLimit: cfg.globalDailyLimit,
        dateKey,
        backend: "firestore" as const,
      };
    });

    return txResult;
  } catch {
    return reserveInMemory(
      dateKey,
      feature,
      actorDocId,
      actorLimit,
      cfg.globalDailyLimit,
      units
    );
  }
}

/**
 * Accounts for extra retry/fallback Gemini model attempts so total usage stays
 * accurate even when a primary model times out and a backup model is called.
 */
export async function recordExtraAiAttempt(params: {
  feature: AiFeatureName;
  uid?: string | null;
  ip?: string | null;
}): Promise<void> {
  const { feature, uid, ip } = params;
  const dateKey = getUtcDateKey();
  const isAuth = Boolean(uid && uid.trim());
  const actorRaw = isAuth ? `uid:${uid!.trim()}` : `ip:${(ip || "unknown").trim()}`;
  const actorDocId = `${dateKey}_${feature}_a_${hashActorId(actorRaw)}`;
  const globalDocId = `${dateKey}_${feature}_global`;

  const { db } = getSafeAdminDb();
  if (!db) {
    const prevA = memoryQuotaCache.get(actorDocId) ?? 0;
    const prevG = memoryQuotaCache.get(`${dateKey}:${feature}:global`) ?? 0;
    memoryQuotaCache.set(actorDocId, prevA + 1);
    memoryQuotaCache.set(`${dateKey}:${feature}:global`, prevG + 1);
    return;
  }

  try {
    const batch = db.batch();
    batch.set(
      db.collection("usage_quotas").doc(actorDocId),
      {
        count: FieldValue.increment(1),
        fallback_attempts: FieldValue.increment(1),
        updated_at: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    batch.set(
      db.collection("usage_quotas").doc(globalDocId),
      {
        count: FieldValue.increment(1),
        fallback_attempts: FieldValue.increment(1),
        updated_at: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    await batch.commit();
  } catch {
    // Non-fatal accounting error
  }
}

export function _resetMemoryQuotasForTests() {
  memoryQuotaCache.clear();
}
