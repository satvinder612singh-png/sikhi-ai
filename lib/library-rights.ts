export const LIBRARY_PERMISSION_KEYS = [
  "read", "embed", "render", "transcribe", "modify", "export",
] as const;

export type LibraryPermission = typeof LIBRARY_PERMISSION_KEYS[number];

export interface LibraryEditionRights {
  source_url: string;
  evidence_url: string;
  evidence_note: string;
  permissions: Record<LibraryPermission, boolean>;
  reviewed_by_uid: string;
  reviewed_at: string;
  expires_at: string;
  folio_url?: string;
}

function httpsUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 1500) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function validateEditionRights(
  value: unknown,
  source: string,
  now = Date.now()
): LibraryEditionRights | undefined {
  if (!value || typeof value !== "object") return;
  const row = value as Record<string, unknown>;
  const sourceUrl = httpsUrl(source);
  const evidenceUrl = httpsUrl(row.evidence_url);
  if (!sourceUrl || httpsUrl(row.source_url) !== sourceUrl || !evidenceUrl ||
      typeof row.evidence_note !== "string" || row.evidence_note.trim().length < 12 ||
      typeof row.reviewed_by_uid !== "string" || !row.reviewed_by_uid ||
      typeof row.reviewed_at !== "string" || !Number.isFinite(Date.parse(row.reviewed_at)) ||
      Date.parse(row.reviewed_at) > now ||
      typeof row.expires_at !== "string" || !(Date.parse(row.expires_at) > now) ||
      !row.permissions || typeof row.permissions !== "object") return;
  const declared = row.permissions as Record<string, unknown>;
  const permissions = Object.fromEntries(LIBRARY_PERMISSION_KEYS.map(key => [key, declared[key] === true])) as LibraryEditionRights["permissions"];
  if (!permissions.read) return;
  const folioUrl = httpsUrl(row.folio_url);
  return {
    source_url: sourceUrl, evidence_url: evidenceUrl, evidence_note: row.evidence_note.trim().slice(0, 500),
    reviewed_by_uid: row.reviewed_by_uid, reviewed_at: row.reviewed_at,
    expires_at: row.expires_at, permissions,
    ...(folioUrl ? { folio_url: folioUrl } : {}),
  };
}

export function permitsEdition(
  edition: { source_url: string; rights?: LibraryEditionRights } | null | undefined,
  permission: LibraryPermission
): boolean {
  return Boolean(edition && validateEditionRights(edition.rights, edition.source_url)?.permissions[permission]);
}
