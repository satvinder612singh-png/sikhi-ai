import { Timestamp } from "firebase-admin/firestore";
import { getSafeAdminDb } from "@/lib/firebase/admin";

export interface SanctionCheckResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Checks whether a signed-in user is currently banned or muted in `profiles/{uid}`.
 * Fails open only if Firestore Admin is unavailable so healthy users are never locked out.
 */
export async function checkUserPostingAllowed(
  uid: string | null | undefined
): Promise<SanctionCheckResult> {
  if (!uid) return { allowed: true };
  const { db } = getSafeAdminDb();
  if (!db) return { allowed: true };

  try {
    const snap = await db.collection("profiles").doc(uid).get();
    if (!snap.exists) return { allowed: true };
    const data = snap.data() as Record<string, unknown>;

    if (data.is_banned === true) {
      return {
        allowed: false,
        reason:
          "Your account has been restricted from posting by LearnSikhi moderation.",
      };
    }

    const mutedRaw = data.muted_until;
    let mutedMs = 0;
    if (mutedRaw instanceof Timestamp) {
      mutedMs = mutedRaw.toMillis();
    } else if (typeof mutedRaw === "string") {
      const parsed = Date.parse(mutedRaw);
      if (Number.isFinite(parsed)) mutedMs = parsed;
    }

    if (mutedMs > Date.now()) {
      const untilLabel = new Date(mutedMs).toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
      return {
        allowed: false,
        reason: `Your account is temporarily muted until ${untilLabel}.`,
      };
    }

    return { allowed: true };
  } catch {
    return { allowed: true };
  }
}
