import { asFounder } from "@/lib/khoji-founder-request";
import { chapterBlocks } from "@/lib/knowledge/chapter-blocks";
import { saveFounderEdit, type EditRequest } from "@/lib/knowledge/founder-edits";
import { getPreviewKnowledgeDataset } from "@/lib/knowledge/server-repository";
import { readingText } from "@/lib/knowledge/views";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** One chapter in pieces that can be edited, with the changes already made to it. */
export async function GET(req: Request) {
  return asFounder(req, () => {
    const slug = new URL(req.url).searchParams.get("slug"), data = getPreviewKnowledgeDataset(), doc = data.documents.find((d) => d.slug === slug);
    if (!doc) throw new Error("That chapter was not found.");
    const edits = (data.corrections ?? []).filter((c) => c.documentSlug === slug && c.decision === "accepted" && c.placeInText && c.passages.length === 1 && c.passages[0].count === 1).map((c) => ({ id: c.id, start: c.passages[0].start, end: c.passages[0].end, text: c.replacement ?? "" }));
    // The file’s own header and working notes are not part of the chapter a reader sees, so they are not offered here.
    const reading = readingText(doc.fullMarkdown);
    return { blocks: chapterBlocks(doc.fullMarkdown).filter((b) => /[\p{L}]/u.test(b.text) && reading.includes(b.text) && !/^```/.test(b.text)), edits };
  });
}

export async function POST(req: Request) {
  return asFounder(req, async (actor) => {
    const body = (await req.json()) as EditRequest, data = getPreviewKnowledgeDataset(), doc = data.documents.find((d) => d.slug === body.slug);
    if (!doc) throw new Error("That chapter was not found.");
    return { correction: await saveFounderEdit(doc, data.corrections ?? [], body, actor) };
  });
}
