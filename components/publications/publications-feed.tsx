"use client";

import dynamic from "next/dynamic";

const SikhStacksHub = dynamic(() => import("@/components/sikhstacks/sikhstacks-hub").then((m) => m.SikhStacksHub), {
  ssr: false,
  loading: () => <div className="min-h-[40vh]" aria-busy="true" />,
});

/** The full article list (the homepage shows three of these). */
export function PublicationsFeed() {
  return <SikhStacksHub />;
}
