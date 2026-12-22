import published from "@/data/foundations/published.json";
import { validateAndFilterGraph, type KhojiGraphFile } from "./foundations-schema";

/**
 * Foundations records that a human editor has approved for the public site.
 *
 * data/foundations/published.json holds approved records only. Drafts, held records and
 * editorial notes are kept outside this repository. Anything not marked "approved", and
 * any approved record without a source, is dropped here as well, so an editing mistake
 * cannot publish it. The file is empty until the first records are approved; until then
 * /foundations shows the existing introduction and Learning Pathways.
 */
export function getPublishedFoundations(raw: unknown = published): {
  graph: KhojiGraphFile;
  hasContent: boolean;
} {
  const { graph } = validateAndFilterGraph(raw, { includeDrafts: false });
  return { graph, hasContent: graph.nodes.length > 0 };
}
