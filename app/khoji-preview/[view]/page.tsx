import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { KhojiAccessGate } from "@/components/khoji/khoji-access-gate";
import { DesignStudio } from "@/components/khoji/preview/design-studio";
import { Economics } from "@/components/khoji/preview/economics";
import { KhojiShell } from "@/components/khoji/preview/khoji-shell";
import { KnowledgeMap } from "@/components/khoji/preview/knowledge-map";
import { Library } from "@/components/khoji/preview/library";
import { LongTimeline } from "@/components/khoji/preview/long-timeline";
import { ParallelHistory } from "@/components/khoji/preview/parallel-history";
import { Population } from "@/components/khoji/preview/population";
import { Studio, type StudioTab } from "@/components/khoji/preview/studio";
import { WorldAtlas } from "@/components/khoji/preview/world-atlas";
import { readDesignState } from "@/lib/khoji-design/store";
import { checkKhojiPreviewAccess, isKhojiPreviewEnabled, KHOJI_PREVIEW_COOKIE_NAME } from "@/lib/khoji-preview-guard";
import { readPopulation } from "@/lib/knowledge/private-studies";
import { getPreviewKnowledgeDataset } from "@/lib/knowledge/server-repository";
import { economicsView, longEvents } from "@/lib/knowledge/study-views";
import { timelineItems } from "@/lib/knowledge/timeline";
import { mergeView } from "@/lib/knowledge/merge-view";
import { documentCard, recordData } from "@/lib/knowledge/views";

export const dynamic = "force-dynamic";

const VIEWS: Record<string, string> = { map: "Knowledge Map", atlas: "World Atlas", parallel: "Parallel History", timeline: "Timeline", economics: "Economics of Sikhi", population: "Population", library: "Library", studio: "Editorial Studio", design: "Design Studio" };
type Props = { params: Promise<{ view: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `${VIEWS[(await params).view] ?? "Khoji"} | Khoji private preview`, robots: { index: false, follow: false, nocache: true } };
}

export default async function KhojiViewPage({ params, searchParams }: Props) {
  const { view } = await params, query = await searchParams;
  if (!isKhojiPreviewEnabled() || !(view in VIEWS)) notFound();
  const store = await cookies();
  const access = await checkKhojiPreviewAccess({ khojiCookie: store.get(KHOJI_PREVIEW_COOKIE_NAME)?.value ?? null, firebaseSessionCookie: store.get("__session")?.value ?? null });
  if (!access.authorized) return <KhojiAccessGate />;

  const design = readDesignState(), data = getPreviewKnowledgeDataset(), one = (k: string) => (typeof query[k] === "string" ? (query[k] as string).slice(0, 200) : null);
  const page = () => {
    switch (view) {
      case "map": return <KnowledgeMap data={recordData(data)} initialId={one("node")} />;
      case "atlas": return <WorldAtlas data={recordData(data)} routes={data.atlasRoutes ?? []} polities={data.historicalPolities ?? []} journeys={data.journeys ?? []} initialId={one("place")} />;
      case "parallel": return <ParallelHistory items={timelineItems(data)} themes={data.comparativeThemes ?? []} />;
      case "timeline": return <LongTimeline events={longEvents(data)} last={new Date().getFullYear()} />;
      case "economics": return <Economics view={economicsView(data)} />;
      case "population": return <Population places={readPopulation()} />;
      case "library": {
        const open: Record<string, number> = {};
        for (const c of data.corrections ?? []) if (c.documentSlug && c.decision === "proposed") open[c.documentSlug] = (open[c.documentSlug] ?? 0) + 1;
        return <Library documents={data.documents.map(documentCard)} corrections={open} />;
      }
      case "studio": {
        // The Studio lists chapters but never shows their text, so the text stays on the server.
        const light = { ...data, mergeLedger: undefined, stagingCopies: undefined, documents: data.documents.map((d) => ({ ...d, fullMarkdown: "", levels: [], toc: [], evidenceRegisterMarkdown: null, sourceComparisonsMarkdown: null, footnotesMarkdown: null, relatedWorldHistory: [] })) };
        return <Studio initial={light} cards={data.documents.map(documentCard)} tab={(one("tab") ?? "corrections") as StudioTab} chapter={one("chapter")} merged={mergeView(data)} />;
      }
      default: return <DesignStudio sampleChapter={data.documents.find((d) => d.levels.length === 5 && !d.isAudit)?.slug ?? null} />;
    }
  };
  return <KhojiShell design={design}>{page()}</KhojiShell>;
}
