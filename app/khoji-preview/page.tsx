import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { KhojiAccessGate } from "@/components/khoji/khoji-access-gate";
import { KhojiShell } from "@/components/khoji/preview/khoji-shell";
import { Overview } from "@/components/khoji/preview/overview";
import {
  KHOJI_PREVIEW_COOKIE_NAME,
  checkKhojiPreviewAccess,
  isKhojiPreviewEnabled,
} from "@/lib/khoji-preview-guard";
import { readDesignState } from "@/lib/khoji-design/store";
import { collectionTotals } from "@/lib/knowledge/totals";
import { getPreviewKnowledgeDataset } from "@/lib/knowledge/server-repository";
import { documentCard } from "@/lib/knowledge/views";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Khoji private preview | LearnSikhi",
  description:
    "Private preview of unpublished Khoji research.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default async function KhojiPreviewPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!isKhojiPreviewEnabled()) {
    notFound();
  }

  const cookieStore = await cookies();
  const access = await checkKhojiPreviewAccess({
    khojiCookie: cookieStore.get(KHOJI_PREVIEW_COOKIE_NAME)?.value ?? null,
    firebaseSessionCookie: cookieStore.get("__session")?.value ?? null,
  });

  if (!access.authorized) {
    return <KhojiAccessGate />;
  }

  // Links from before the pages had their own addresses.
  const old = (await searchParams).view;
  if (typeof old === "string" && ["map", "atlas", "parallel", "library", "studio"].includes(old)) redirect(`/khoji-preview/${old}`);

  const dataset = getPreviewKnowledgeDataset();
  const newest = dataset.documents.filter((d) => !d.isAudit && !d.registerOnly).sort((a, b) => (b.addedAt ?? "").localeCompare(a.addedAt ?? "") || b.slug.localeCompare(a.slug)).slice(0, 6);
  return (
    <KhojiShell design={readDesignState()}>
      <Overview
        totals={collectionTotals(dataset)}
        latest={newest.map(documentCard)}
        waiting={(dataset.corrections ?? []).filter((c) => c.decision === "proposed" && !c.partOf).length}
      />
    </KhojiShell>
  );
}
