import { Stacks } from "@/components/stories/stacks";

export const dynamic = "force-dynamic";

export default async function SikhStacksPage({
  searchParams,
}: {
  searchParams: Promise<{ author?: string; view?: string }>;
}) {
  const { author, view } = await searchParams;
  return <Stacks
    author={typeof author === "string" && !view ? author : undefined}
    saved={view === "saved"}
    discussions={view === "discussions"}
  />;
}
