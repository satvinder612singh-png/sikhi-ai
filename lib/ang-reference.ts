/** Direct references to an Ang of Sri Guru Granth Sahib Ji (`/ang/967`). */
export const LAST_ANG = 1430;

/** A whole Ang number from 1 to 1430, or null. */
export function parseAng(raw: unknown): number | null {
  const text = Array.isArray(raw) ? raw[0] : raw;
  if (typeof text !== "string" && typeof text !== "number") return null;
  if (!/^\d{1,4}$/.test(String(text).trim())) return null;
  const ang = Number(text);
  return ang >= 1 && ang <= LAST_ANG ? ang : null;
}

export function angHref(ang: number): string {
  return `/ang/${ang}`;
}
