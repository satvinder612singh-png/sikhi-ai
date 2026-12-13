import { NextRequest, NextResponse } from "next/server";
import { getVerifiedUserWithRole } from "@/lib/firebase/admin";
import { rateLimit } from "@/lib/rate-limit";
import {
  buildDriveListUrl,
  driveFileToImportRow,
  extractDriveFolderId,
  parseDriveFiles,
} from "@/lib/drive-scan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/library/drive-scan?folder=<id or folder URL>&pageToken=...
 * Read-only: lists PDF metadata in a Google Drive folder so the Founder or a
 * reviewer can turn it into import rows. Never downloads, writes, moves or
 * deletes anything in Drive. The API key stays on the server and is never
 * returned or echoed in errors.
 */
export async function GET(req: NextRequest) {
  const auth = await getVerifiedUserWithRole(req, true);
  if (!auth.user) {
    return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401 });
  }
  if (!auth.user.emailVerified || auth.isRestricted || (!auth.isAdmin && !auth.isModerator && !auth.isScholar)) {
    return NextResponse.json({ ok: false, error: "Only the Founder, moderators or verified scholars can scan a Drive folder." }, { status: 403 });
  }
  const rl = rateLimit(`library_drive_scan:${auth.user.id}`, 10, 60_000);
  if (!rl.ok) {
    return NextResponse.json({ ok: false, error: "Too many scans. Please wait a moment." }, { status: 429, headers: { "Retry-After": String(rl.retryAfter) } });
  }

  const apiKey = process.env.GOOGLE_DRIVE_API_KEY || "";
  const requested = req.nextUrl.searchParams.get("folder") || "";
  const folderId = extractDriveFolderId(requested || process.env.LIBRARY_DRIVE_FOLDER_ID || process.env.GOOGLE_DRIVE_FOLDER_ID || "");
  if (!apiKey) {
    return NextResponse.json({ ok: false, error: "Google Drive is not configured on the server (missing GOOGLE_DRIVE_API_KEY)." }, { status: 503 });
  }
  if (!folderId) {
    return NextResponse.json({ ok: false, error: "Provide a Drive folder link or id." }, { status: 400 });
  }
  const pageToken = (req.nextUrl.searchParams.get("pageToken") || "").slice(0, 2000) || undefined;

  let res: Response;
  try {
    res = await fetch(buildDriveListUrl({ folderId, apiKey, pageToken }), { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  } catch {
    return NextResponse.json({ ok: false, error: "Could not reach Google Drive." }, { status: 502 });
  }
  if (!res.ok) {
    const hint = res.status === 404 || res.status === 403
      ? "The folder was not found or is not shared as 'anyone with the link can view'."
      : "Google Drive returned an error.";
    return NextResponse.json({ ok: false, error: hint }, { status: 502 });
  }
  const { files, nextPageToken } = parseDriveFiles(await res.json().catch(() => null));
  return NextResponse.json({
    ok: true,
    folderId,
    count: files.length,
    nextPageToken: nextPageToken || null,
    rows: files.map(driveFileToImportRow),
    notice: "Metadata only. Fill in author and summary, then run a dry run before importing. Nothing in Drive was changed.",
  });
}
