import { asFounder } from "@/lib/khoji-founder-request";
import { searchChapters } from "@/lib/knowledge/search";
import { getPreviewKnowledgeDataset } from "@/lib/knowledge/server-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Searches the full text of every private chapter. The text itself stays on the server. */
export async function GET(req: Request) {
  return asFounder(req, () => ({ results: searchChapters(getPreviewKnowledgeDataset().documents, new URL(req.url).searchParams.get("q") ?? "") }));
}
