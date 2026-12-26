import type { ReactNode } from "react";
import { CmsSection } from "@/components/cms/editable-text";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { PublicKhojiFrame } from "@/components/khoji/preview/khoji-shell";
import { publicDesign } from "@/lib/knowledge/public-khoji";

/** One public Khoji page, between the site’s own header and footer. */
export function PublicKhojiPage({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col" style={{ background: "var(--bg-primary)", color: "var(--text-primary)" }}>
      <Header solid />
      <main className="w-full flex-1">
        <CmsSection sectionKey="khoji.collection" label="Khoji research" defaultOrder={0} locked={["hide", "remove"]} protectedReason="This is the main part of the page. Visitors would find the page empty without it.">
          <PublicKhojiFrame design={publicDesign()}>{children}</PublicKhojiFrame>
        </CmsSection>
      </main>
      <Footer />
    </div>
  );
}
