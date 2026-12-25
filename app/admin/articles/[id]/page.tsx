import type { Metadata } from "next";
import { ArticleEditor } from "@/components/founder/article-editor";
import { FounderGate } from "@/components/founder/gate";

export const metadata: Metadata = { title: "Edit article", robots: { index: false, follow: false } };

/** Holds no text itself. The article is requested from a route that checks the Founder on the server. */
export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  return <FounderGate><ArticleEditor id={(await params).id} /></FounderGate>;
}
