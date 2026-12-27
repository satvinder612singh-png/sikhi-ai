import { Stacks } from "@/components/stories/stacks";
import { livePapers } from "@/lib/papers/public";

export const dynamic = "force-dynamic";

export default async function SikhStacksPage({
  searchParams,
}: {
  searchParams: Promise<{ author?: string; view?: string }>;
}) {
  const { author, view } = await searchParams;
  const papers = await livePapers();
  return <Stacks
    papers={papers}
    author={typeof author === "string" && !view ? author : undefined}
    saved={view === "saved"}
    discussions={view === "discussions"}
  />;
}
