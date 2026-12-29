import type { ReactNode } from "react";
import { CmsSection } from "@/components/cms/editable-text";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { PublicKhojiFrame } from "@/components/khoji/preview/khoji-shell";
import { isClosedHref } from "@/lib/page-visibility";
import { readHiddenPages } from "@/lib/page-visibility-server";
import { livePapers } from "@/lib/papers/public";
import { publicDesign } from "@/lib/knowledge/public-khoji";

/** One public Khoji page, between the site’s own header and footer. */
export async function PublicKhojiPage({ children, chapter }: { children: ReactNode; /** One chapter in the look of the site, without the menu of the older Khoji. */ chapter?: boolean }) {
  // Approved papers are shown beside the records and chapters they belong to.
  const papers = isClosedHref("/sikhstacks", await readHiddenPages()) ? [] : (await livePapers()).map(({ slug, title, records, chapters }) => ({ slug, title, records, chapters }));
  return (
    <div className={`flex min-h-screen flex-col${chapter ? " discover-preview-root ks-sitelook" : ""}`} style={{ background: "var(--bg-primary)", color: "var(--text-primary)" }}>
      <Header solid />
      <main className="w-full flex-1">
        <CmsSection sectionKey="khoji.collection" label="Khoji research" defaultOrder={0} locked={["hide", "remove"]} protectedReason="This is the main part of the page. Visitors would find the page empty without it.">
          <PublicKhojiFrame design={publicDesign()} papers={papers} menu={!chapter}>{children}</PublicKhojiFrame>
        </CmsSection>
      </main>
      <Footer />
    </div>
  );
}
