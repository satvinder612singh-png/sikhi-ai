import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { KhojiAccessGate } from "@/components/khoji/khoji-access-gate";
import { KhojiShell } from "@/components/khoji/preview/khoji-shell";
import { Reader } from "@/components/khoji/preview/reader";
import {
  KHOJI_PREVIEW_COOKIE_NAME,
  checkKhojiPreviewAccess,
  isKhojiPreviewEnabled,
} from "@/lib/khoji-preview-guard";
import { readDesignState } from "@/lib/khoji-design/store";
import { buildReaderProps } from "@/lib/knowledge/reader-props";
import {
  getPreviewKnowledgeDataset,
  getResearchDocumentBySlug,
} from "@/lib/knowledge/server-repository";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Chapter | Khoji private preview",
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
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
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

  const { slug } = await params, query = await searchParams;
  const doc = getResearchDocumentBySlug(slug, true);
  if (!doc) {
    notFound();
  }
  const view = query.version === "reviewed" || query.version === "file" || query.version === "staged" ? query.version : "original";
  return (
    <KhojiShell design={readDesignState()}>
      <Reader {...buildReaderProps(doc, getPreviewKnowledgeDataset(), view, typeof query.find === "string" ? query.find.slice(0, 120) : null)} />
    </KhojiShell>
  );
}
