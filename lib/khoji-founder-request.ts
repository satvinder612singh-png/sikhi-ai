import "server-only";

import { NextResponse } from "next/server";
import { checkKhojiPreviewRequest } from "@/lib/khoji-preview-guard";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };
export const privateJson = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

/**
 * Runs one founder-only action on the private preview. The preview gate decides who the founder is; reviewers and
 * other staff cannot use these routes. A request sent from another site is refused.
 */
export async function asFounder(req: Request, action: (actor: string) => Promise<unknown> | unknown): Promise<NextResponse> {
  const access = await checkKhojiPreviewRequest(req);
  if (!access.authorized) return privateJson({ ok: false, error: "Open the private preview first." }, access.enabled ? 401 : 404);
  const site = req.headers.get("sec-fetch-site");
  if (req.method !== "GET" && site && site !== "same-origin" && site !== "none") return privateJson({ ok: false, error: "This request came from another site." }, 403);
  try {
    return privateJson({ ok: true, ...((await action(access.actor ?? "founder")) as object) });
  } catch (error) {
    return privateJson({ ok: false, error: error instanceof Error ? error.message : "That did not work." }, 422);
  }
}
