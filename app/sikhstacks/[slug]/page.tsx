import type { Metadata } from "next";
import { Stacks } from "@/components/stories/stacks";
import { getArticleBySlug } from "@/lib/articles-store";

export const dynamic = "force-dynamic";

/** Search engines and shared links get the article's own title. Only published articles are looked up. */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const article = await getArticleBySlug(decodeURIComponent((await params).slug)).catch(() => null);
  if (!article) return { title: "Article", robots: { index: false } };
  return { title: article.title, description: article.summary_short, openGraph: { type: "article", title: article.title, description: article.summary_short, ...(article.cover_image_url ? { images: [article.cover_image_url] } : {}) } };
}

export default async function ReadingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <Stacks key={slug} slug={slug} />;
}
