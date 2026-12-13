/**
 * Learning progress is stored per identity on this browser. Guest progress and
 * each signed-in account have separate keys, so nothing crosses over when
 * someone signs in, signs out, or a different person uses the same browser.
 * Moving guest progress into an account only ever happens on explicit request.
 */
export type ProgressMap = Record<string, boolean>;
export const GUEST = "guest";
const PREFIX = "learn-progress:v2:";
const LEGACY_KEY = "learn-done"; // v1 shared key, treated as guest progress

export const progressKey = (identity: string) => `${PREFIX}${identity}`;

function read(key: string): ProgressMap {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed as Record<string, unknown>).filter(([, v]) => v === true)) as ProgressMap;
  } catch {
    return {};
  }
}
function write(key: string, value: ProgressMap) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable: progress simply is not remembered */
  }
}

export function loadProgress(identity: string): ProgressMap {
  if (identity === GUEST) {
    const own = read(progressKey(GUEST));
    const legacy = read(LEGACY_KEY);
    if (Object.keys(legacy).length) {
      const merged = { ...legacy, ...own };
      write(progressKey(GUEST), merged);
      try { window.localStorage.removeItem(LEGACY_KEY); } catch { /* ignore */ }
      return merged;
    }
    return own;
  }
  return read(progressKey(identity));
}
export function saveProgress(identity: string, value: ProgressMap) {
  write(progressKey(identity), value);
}
/** Steps done as a guest that this account has not recorded yet. */
export function migratableGuestSteps(identity: string): string[] {
  if (identity === GUEST) return [];
  const guest = loadProgress(GUEST);
  const mine = loadProgress(identity);
  return Object.keys(guest).filter((k) => guest[k] && !mine[k]);
}
export function migrateGuestProgress(identity: string, clearGuest: boolean) {
  const merged = { ...loadProgress(identity), ...loadProgress(GUEST) };
  saveProgress(identity, merged);
  if (clearGuest) saveProgress(GUEST, {});
}
export function dismissGuestProgress() {
  saveProgress(GUEST, {});
}
