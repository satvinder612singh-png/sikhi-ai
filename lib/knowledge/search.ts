import type { ResearchDocumentRecord } from "@/lib/knowledge/schema";
import { readingText } from "@/lib/knowledge/views";

const flat = (s: string) => s.replace(/[*`#|\uE001\uE002]/g, " ").replace(/\s+/g, " ").normalize("NFC");

/** Searches the full text of the given chapters, in English and Gurmukhi, and returns short passages only. */
export function searchChapters(documents: ResearchDocumentRecord[], query: string) {
  const q = query.trim().normalize("NFC").toLowerCase().slice(0, 120);
  if (q.length < 2) return [];
  return documents.map((d) => {
    const text = flat(d.isAudit || d.registerOnly ? d.fullMarkdown : readingText(d.fullMarkdown)), low = text.toLowerCase(), passages: { before: string; hit: string; after: string }[] = [];
    let count = 0;
    for (let i = low.indexOf(q); i !== -1; i = low.indexOf(q, i + q.length)) {
      count += 1;
      if (passages.length < 3) passages.push({ before: text.slice(Math.max(0, i - 70), i), hit: text.slice(i, i + q.length), after: text.slice(i + q.length, i + q.length + 90) });
    }
    return { slug: d.slug, count: count + (d.title.toLowerCase().includes(q) ? 100 : 0), hits: count, passages };
  }).filter((r) => r.count).sort((a, b) => b.count - a.count);
}
