import { Stacks } from "@/components/stories/stacks";

export const dynamic = "force-dynamic";

export default async function ReadingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <Stacks key={slug} slug={slug} />;
}
