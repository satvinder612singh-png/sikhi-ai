import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { KhojiAccessGate } from "@/components/khoji/khoji-access-gate";
import { KhojiResearchReader } from "@/components/khoji/khoji-research-reader";
import {
  KHOJI_PREVIEW_COOKIE_NAME,
  checkKhojiPreviewAccess,
  isKhojiPreviewEnabled,
} from "@/lib/khoji-preview-guard";
import {
  getPreviewKnowledgeDataset,
  getResearchDocumentBySlug,
} from "@/lib/knowledge/server-repository";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Research Dossier (Private Preview) | LearnSikhi Khoji",
  description: "Full research dossier preview inside LearnSikhi Khoji.",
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

export default async function KhojiResearchReaderPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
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

  const { slug } = await params;
  const doc = getResearchDocumentBySlug(slug, true);
  if (!doc) {
    notFound();
  }

  const dataset = getPreviewKnowledgeDataset();
  const docClaims = dataset.claims.filter(
    (c) => c.sourceDocumentSlug === doc.slug
  );
  const connectedEntities = dataset.entities.filter(
    (e) => doc.connectedEntityIds.includes(e.id) || e.documentSlugs.includes(doc.slug)
  );

  // Connected research recommendations sharing the same batch or overlapping entities
  const relatedDocuments = dataset.documents
    .filter((other) => other.slug !== doc.slug)
    .map((other) => {
      let score = 0;
      if (other.batch === doc.batch) score += 2;
      if (doc.slug.includes("sumer") && other.isAudit) score += 10;
      if (doc.isAudit && other.slug.includes("sumer")) score += 10;
      if (other.slug.includes("parallel-world-history")) score += 1;
      for (const eid of other.connectedEntityIds) {
        if (doc.connectedEntityIds.includes(eid)) score += 1;
      }
      return {
        score,
        doc: {
          slug: other.slug,
          title: other.title,
          batch: other.batch,
          wordCount: other.wordCount,
          isAudit: other.isAudit,
          hasErratum: other.hasErratum,
          summary: other.summary,
        },
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.doc);

  return (
    <KhojiResearchReader
      document={doc}
      initialClaims={docClaims}
      connectedEntities={connectedEntities}
      relatedDocuments={relatedDocuments}
    />
  );
}
