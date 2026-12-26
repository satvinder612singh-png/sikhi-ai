import { asFounder } from "@/lib/khoji-founder-request";
import { CORRECTION_ACTIONS, decideCorrection, type CorrectionRequest } from "@/lib/knowledge/editorial-state";
import { checkGurbani } from "@/lib/knowledge/founder-edits";
import { getPreviewKnowledgeDataset } from "@/lib/knowledge/server-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(req: Request) {
  return asFounder(req, async (actor) => {
    const body = (await req.json()) as { id?: string; shabads?: number[] } & CorrectionRequest;
    if (!CORRECTION_ACTIONS.includes(body.action)) throw new Error("Choose an action.");
    const correction = getPreviewKnowledgeDataset().corrections?.find((c) => c.id === body.id);
    if (!correction) throw new Error("That correction was not found.");
    // New Gurbani never comes in by typing: only words already in the passage or in the audit’s own proposal may stand.
    if (body.action === "edit") await checkGurbani(`${correction.originalPassage ?? ""} ${correction.proposedReplacement ?? ""}`, body.replacement ?? "", body.shabads ?? []);
    return { correction: decideCorrection(correction, body, actor) };
  });
}
