/**
 * Short-lived server memory of the public learning catalogue. It changes only
 * when the Founder acts, and every Founder action through /api/learning clears it.
 */
export const PUBLIC_TTL_MS = 60_000;
let entry: { at: number; body: unknown } | null = null;

export function readLearningCache(now = Date.now()): unknown | null {
  return entry && now - entry.at < PUBLIC_TTL_MS ? entry.body : null;
}
export function writeLearningCache(body: unknown, now = Date.now()) { entry = { at: now, body }; }
export function clearLearningCache() { entry = null; }
