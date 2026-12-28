import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Economics } from "@/components/khoji/preview/economics";
import { KnowledgeMap } from "@/components/khoji/preview/knowledge-map";
import { Library } from "@/components/khoji/preview/library";
import { LongTimeline } from "@/components/khoji/preview/long-timeline";
import { ParallelHistory } from "@/components/khoji/preview/parallel-history";
import { Population } from "@/components/khoji/preview/population";
import { WorldAtlas } from "@/components/khoji/preview/world-atlas";
import { PublicKhojiPage } from "@/components/khoji/public-page";
import { readOne } from "@/lib/khoji-one/store";
import { readPublicKhoji } from "@/lib/knowledge/public-khoji";
import { economicsView, longEvents } from "@/lib/knowledge/study-views";
import { timelineItems } from "@/lib/knowledge/timeline";
import { documentCard, recordData } from "@/lib/knowledge/views";

const VIEWS: Record<string, [title: string, description: string]> = {
  map: ["Knowledge Map", "See how the people, places, texts and events of Sikh history connect."],
  atlas: ["World Atlas", "The places of Sikh history on a map, with the journeys that tradition remembers and the ones that are disputed."],
  timeline: ["Timeline", "Sikh history from 1469 to today, year by year."],
  parallel: ["Parallel History", "The years of Guru Nanak Dev Ji beside events across the world."],
  economics: ["Economics of Sikhi", "How work, sharing and Langar supported Kartarpur, and what the evidence cannot say."],
  population: ["Population", "Official census counts of Sikhs, with a link to each source."],
  library: ["Library", "Draft research chapters on the history of Sikhi, with their sources."],
};
type Props = { params: Promise<{ view: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { view } = await params;
  if (!Object.hasOwn(VIEWS, view)) return {};
  return { title: `${VIEWS[view][0]} | Khoji`, description: VIEWS[view][1], alternates: { canonical: `/khoji/${view}` } };
}

export default async function PublicKhojiViewPage({ params, searchParams }: Props) {
  const { view } = await params, query = await searchParams;
  if (!Object.hasOwn(VIEWS, view)) notFound();
  const { data, studies } = readPublicKhoji(), one = (k: string) => (typeof query[k] === "string" ? (query[k] as string).slice(0, 200) : null);
  // Once the new Khoji is open, the older pages lead to the same view of the shared records. The two studies keep their own pages.
  const now = ({ map: "", atlas: "atlas", timeline: "timeline", parallel: "world", library: "library" } as Record<string, string>)[view];
  if (now !== undefined && (await readOne()).open) { const id = one("node") ?? one("place"), p = new URLSearchParams({ ...(now ? { view: now } : {}), ...(id ? { id } : {}) }).toString(); redirect(`/khoji${p ? `?${p}` : ""}`); }
  const page = () => {
    switch (view) {
      case "map": return <KnowledgeMap data={recordData(data)} initialId={one("node")} />;
      case "atlas": return <WorldAtlas data={recordData(data)} routes={data.atlasRoutes ?? []} polities={data.historicalPolities ?? []} journeys={data.journeys ?? []} initialId={one("place")} />;
      case "timeline": return <LongTimeline events={longEvents(data)} last={new Date().getFullYear()} />;
      case "parallel": return <ParallelHistory items={timelineItems(data)} themes={data.comparativeThemes ?? []} />;
      case "economics": return <Economics view={economicsView(data, studies.economics)} />;
      case "population": return <Population places={studies.population} />;
      default: return <Library documents={data.documents.map(documentCard)} corrections={{}} />;
    }
  };
  return <PublicKhojiPage>{page()}</PublicKhojiPage>;
}
