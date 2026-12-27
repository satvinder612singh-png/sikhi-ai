import type { Metadata } from "next";
import { PaperList } from "@/components/stories/papers";
import { Navigation } from "@/components/stories/stacks";
import { livePapers } from "@/lib/papers/public";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Research papers · SikhStacks", description: "Research on the history of Sikhi, approved one paper at a time, with a plain summary, references and full history.", alternates: { canonical: "/sikhstacks/papers" } };

export default async function PapersPage() {
  const papers = await livePapers();
  return <PaperList papers={papers} navigation={<Navigation papers={papers} onPapers />} />;
}
