/**
 * Read-only Google Drive folder scan for the Granth library.
 * - Only LISTS file metadata (id, name, size, modified time). Nothing is
 *   downloaded, copied, renamed, moved or deleted: original Drive files are
 *   never touched.
 * - Output rows feed the existing library importer (metadata-only, rights
 *   review required). Author and summary are intentionally left blank: the
 *   scan never invents bibliographic facts, the reviewer fills them in.
 */

export const DRIVE_FOLDER_ID_RE = /^[A-Za-z0-9_-]{8,128}$/;

export function extractDriveFolderId(raw: string): string {
  const cleaned = String(raw || "").trim().replace(/^["']|["']$/g, "").trim();
  const path = cleaned.match(/\/folders\/([A-Za-z0-9_-]{8,128})/);
  if (path) return path[1];
  const q = cleaned.match(/[?&]id=([A-Za-z0-9_-]{8,128})/);
  if (q) return q[1];
  return DRIVE_FOLDER_ID_RE.test(cleaned) ? cleaned : "";
}

export interface DriveScanFile {
  id: string;
  name: string;
  size?: number;
  modifiedTime?: string;
}

export interface DriveImportRow {
  title_english: string;
  title_gurmukhi: "";
  author: "";
  summary: "";
  source_url: string;
  source_kind: "pdf";
  licensing_status: "unknown";
  drive_file_id: string;
  drive_file_name: string;
}

/** Drive v3 files.list URL (folder children that are PDFs and not trashed). */
export function buildDriveListUrl(opts: { folderId: string; apiKey: string; pageToken?: string }): string {
  const params = new URLSearchParams({
    q: `'${opts.folderId}' in parents and mimeType = 'application/pdf' and trashed = false`,
    fields: "nextPageToken,files(id,name,size,modifiedTime)",
    pageSize: "100",
    orderBy: "name",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
    key: opts.apiKey,
  });
  if (opts.pageToken) params.set("pageToken", opts.pageToken);
  return `https://www.googleapis.com/drive/v3/files?${params.toString()}`;
}

export function titleFromFileName(name: string): string {
  return name
    .replace(/\.pdf$/i, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);
}

export function parseDriveFiles(payload: unknown): { files: DriveScanFile[]; nextPageToken?: string } {
  const rec = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  const out: DriveScanFile[] = [];
  if (Array.isArray(rec.files)) {
    for (const f of rec.files) {
      if (!f || typeof f !== "object") continue;
      const r = f as Record<string, unknown>;
      const id = typeof r.id === "string" && DRIVE_FOLDER_ID_RE.test(r.id) ? r.id : "";
      const name = typeof r.name === "string" ? r.name.slice(0, 300) : "";
      if (!id || !name) continue;
      const size = typeof r.size === "string" && /^\d+$/.test(r.size) ? Number(r.size) : undefined;
      out.push({ id, name, size, modifiedTime: typeof r.modifiedTime === "string" ? r.modifiedTime : undefined });
    }
  }
  return {
    files: out,
    nextPageToken: typeof rec.nextPageToken === "string" && rec.nextPageToken.length < 2000 ? rec.nextPageToken : undefined,
  };
}

export function driveFileToImportRow(file: DriveScanFile): DriveImportRow {
  return {
    title_english: titleFromFileName(file.name),
    title_gurmukhi: "",
    author: "",
    summary: "",
    source_url: `https://drive.google.com/file/d/${file.id}/view`,
    source_kind: "pdf",
    licensing_status: "unknown",
    drive_file_id: file.id,
    drive_file_name: file.name,
  };
}
