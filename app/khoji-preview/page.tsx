import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { KhojiAccessGate } from "@/components/khoji/khoji-access-gate";
import { KhojiWorkspaceClient } from "@/components/khoji/khoji-workspace-client";
import {
  KHOJI_PREVIEW_COOKIE_NAME,
  checkKhojiPreviewAccess,
  isKhojiPreviewEnabled,
} from "@/lib/khoji-preview-guard";
import { getPreviewKnowledgeDataset } from "@/lib/knowledge/server-repository";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Khoji Research & Knowledge Map (Phase 1 Canonical Preview) | LearnSikhi",
  description:
    "Private Phase 1 canonical preview of the normalized Khoji Knowledge Map, HistoricalClaim register, and imported research library.",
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

export default async function KhojiPreviewPage() {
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

  const dataset = getPreviewKnowledgeDataset();
  return <KhojiWorkspaceClient initialDataset={dataset} />;
}
