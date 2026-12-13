import { notFound } from "next/navigation";
import { PageShell } from "@/components/layout/page-shell";
import { CmsPageRenderer } from "@/components/cms/cms-page-renderer";
import { readEditorPreviewPage, readPublishedCmsState } from "@/lib/cms-server";
import { DEVICE_FRAME_PARAM } from "@/lib/visitor-preview";

// Always checked against the live published state so a missing or hidden page
// is a real HTTP 404 (not a 200 with "not found" text), and a newly published
// page is reachable immediately.
export const dynamic = "force-dynamic";

/**
 * Founder-built pages. Content comes from the validated Visual CMS state
 * (plain text blocks only; no HTML or scripts can be stored).
 */
export default async function CustomPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  // The first page of a phone/tablet visitor preview is loaded with ?cms-device=1: answer it as a visitor
  // (later pages in the frame carry the visitor-preview header, handled in the identity check itself).
  const visitorPreview = (await searchParams)?.[DEVICE_FRAME_PARAM] === "1";
  const clean = slug.toLowerCase();
  const { state, fallback } = await readPublishedCmsState().catch(() => ({ state: null, fallback: true }));
  // If the datastore cannot be read we do not claim the page is missing.
  if (state && !fallback) {
    const page = state.pages?.[clean];
    if (!page || page.hidden) {
      // Signed-in Founders / Page Editors may preview unpublished pages; everyone else gets a real 404.
      const preview = visitorPreview ? null : await readEditorPreviewPage(clean);
      if (!preview) notFound();
      return (
        <PageShell width="wide" solidHeader={false}>
          <CmsPageRenderer slug={clean} previewPage={preview} />
        </PageShell>
      );
    }
  }
  return (
    <PageShell width="wide" solidHeader={false}>
      <CmsPageRenderer slug={clean} />
    </PageShell>
  );
}
