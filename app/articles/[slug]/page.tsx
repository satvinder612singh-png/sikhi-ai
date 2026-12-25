import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ArticleReaderPage } from "@/components/articles/article-reader";
import { getArticleBySlug } from "@/lib/articles-store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Article", robots: { index: false } };

/** Published articles are read in one place, SikhStacks. This address stays for writers looking at their own drafts. */
export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const article = await getArticleBySlug(decodeURIComponent((await params).slug)).catch(() => null);
  if (article) redirect(`/sikhstacks/${encodeURIComponent(article.slug)}`);
  return <ArticleReaderPage />;
}
