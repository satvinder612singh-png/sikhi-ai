"use client";

import dynamic from "next/dynamic";

/** Article text. The renderer loads with the first article shown, so pages without one stay light. */
const RichText = dynamic(() => import("@/components/rich-text/rich-text").then((m) => m.RichText), { loading: () => <div className="min-h-[8rem]" aria-busy="true" /> });

export function ArticleMarkdownRenderer({ content, contents }: { content: string; contents?: boolean }) {
  return <RichText source={content} contents={contents} />;
}
